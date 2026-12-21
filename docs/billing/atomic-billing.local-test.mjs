// Isolated PostgreSQL integration test. Never accepts a remote database or real credentials.
// Run with temporary embedded-postgres and pg packages; see README.md.
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.env.BILLING_TEST_MODULES || process.cwd(), 'package.json'));
const { default: EmbeddedPostgres } = await import(pathToFileURL(require.resolve('embedded-postgres')).href);
const guard = createServer();
await new Promise(resolve => guard.listen(0, '127.0.0.1', resolve));
const port = guard.address().port;
await new Promise(resolve => guard.close(resolve));
const dir = await mkdtemp(join(tmpdir(), 'clauthor-billing-test-'));
const pg = new EmbeddedPostgres({
  databaseDir:join(dir,'db'),port,user:'postgres',password:randomUUID(),persistent:false,
  autoRehydrateSymlinks:true, postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='], onLog:line=>{if(process.env.BILLING_TEST_VERBOSE) console.error(line);}, onError:console.error,
});
let db;
let count=0;
let completed=false;
process.on("beforeExit",()=>{if(!completed)process.exitCode=1;});
const clients=[];
const test = async (name, fn) => { await fn(); count++; console.log('PASS',name); };
const a='10000000-0000-0000-0000-000000000001', b='10000000-0000-0000-0000-000000000002';
try {
  await pg.initialise(); await pg.start(); console.log('PostgreSQL started in disposable local cluster');
  db=pg.getPgClient(); await db.connect(); clients.push(db);
  const q=(sql,args=[])=>db.query(sql,args);
  const value=async (sql,args=[])=>Object.values((await q(sql,args)).rows[0])[0];
  const profile=async u=>(await q('select * from public.company_profiles where id=$1',[u])).rows[0];
  const delta=(c,u,event,detail,tokens=0,credits=0)=>c.query('select public.billing_apply_delta($1,$1,$2,$3,$4,$5) as result',[u,event,detail,tokens,credits]).then(r=>r.rows[0].result);
  const parallel=async jobs=>Promise.allSettled(jobs.map(async fn=>{
    const c=pg.getPgClient(); await c.connect();
    try{return await fn(c);} finally{await c.end();}
  }));
  // Minimal fixture mimics the relevant column types and existing unique index only.
  await q(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table public.company_profiles(id uuid primary key, tokens_limit bigint not null default 100000,
      tokens_used bigint not null default 0, tokens_reserved bigint not null default 0, credits integer not null default 5,
      plan text default 'essential',payment_provider text,payment_customer_id text,
      subscription_status text default 'active',cycle_started_at timestamptz default now());
    create table public.subscription_events(id uuid primary key default gen_random_uuid(),profile_id uuid not null references company_profiles(id),
      actor_id uuid,event text not null, detail text,created_at timestamptz default now());
    create unique index subscription_events_mp_store_once on subscription_events(event,detail)
      where event in ('mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription');
    create table public.audit_logs(id uuid primary key default gen_random_uuid(), user_id uuid,event_type text, metadata jsonb default '{}');
    create table public.video_generations(id uuid primary key default gen_random_uuid(),user_id uuid, campaign_id uuid,
      provider_operation text,duration_seconds integer default 6,credits_cost integer,status text,video_url text,error_message text,
      created_at timestamptz default now(),updated_at timestamptz default now());
    grant usage on schema public to service_role,anon,authenticated;
    grant select,insert,update on company_profiles, subscription_events, audit_logs, video_generations to service_role;
    insert into company_profiles(id) values ('${a}'),('${b}');
  `);
  const sql=await readFile(new URL('./atomic-billing.deploy.sql',import.meta.url),'utf8');
  await test('migration transactional, repeatable and leaves existing balances unchanged',async()=>{
    const before=await profile(a); await q('begin;'+sql+'commit;'); await q('begin;'+sql+'commit;');
    assert.deepEqual(await profile(a),before);
  });
  // Verified provider fixtures: payment ids deliberately synthetic; no network calls.
  const makeReceipt=async(id,u,status='approved')=>value("select billing_upsert_payment('mercadopago',$1,$2)",[String(id),JSON.stringify({id:String(id),userId:u,status,providerConfirmed:status==='approved',paidAt:'2026-12-18T15:00:00Z',amountBrl:50,createdAt:'2026-12-18T15:00:00Z',history:[]})]);
  for(const id of [100,200,201,202,203,204,205,206,207,300,400,500,600,700,701,702]) await makeReceipt(id,a);
  await test('original staging SQL rolls back all changes',async()=>{
    const before=await profile(a);
    const script=(await readFile(new URL('./atomic-billing.staging-test.sql',import.meta.url),'utf8')).replace('00000000-0000-0000-0000-000000000000',a);
    await q(script);
    assert.deepEqual(await profile(a),before);
  });
  await test('anon/authenticated cannot execute billing RPCs or read ledgers',async()=>{
    for (const role of ['anon','authenticated']) {
      assert.equal(await value("select has_table_privilege($1,'public.billing_payment_records','select')",[role]),false);
      assert.equal(await value("select has_function_privilege($1,'public.billing_reserve_ai(uuid,uuid,text,bigint)','execute')",[role]),false);
      assert.equal(await value("select has_function_privilege($1,'public.billing_apply_delta(uuid,uuid,text,text,bigint,integer,text,text,text,boolean,text,bigint,text)','execute')",[role]),false);
    }
    await q('set role service_role');
    try {assert.equal((await delta(db,a,'mp_token_purchase','mp:100',1000)).verified,true);} finally {await q('reset role');}
  });
  await test('eight concurrent distinct payments add all credits',async()=>{
    const before=BigInt((await profile(a)).tokens_limit);
    const r=await parallel(Array.from({length:8},(_,i)=>c=>delta(c,a,'mp_token_purchase','mp:'+String(200+i),1000)));
    assert(r.every(x=>x.status==='fulfilled'&&x.value.verified));
    assert.equal(BigInt((await profile(a)).tokens_limit),before+8000n);
  });
  await test('eight concurrent callbacks for same captured payment grant only once',async()=>{
    const before=BigInt((await profile(a)).tokens_limit);
    const r=await parallel(Array.from({length:8},()=>c=>delta(c,a,'mp_plan_subscription','mp:300',1000)));
    assert(r.every(x=>x.status==='fulfilled'&&x.value.verified));
    assert.equal(r.filter(x=>!x.value.duplicate).length,1);
    assert.equal(BigInt((await profile(a)).tokens_limit),before+1000n);
  });
  await test('same receipt cannot credit another account or product',async()=>{
    await assert.rejects(delta(db,b,'mp_token_purchase','mp:300',1000),/billing_payment_identity_conflict/);
    await assert.rejects(delta(db,a,'mp_token_purchase','mp:300',1000),/billing_payment_identity_conflict/);
    await assert.rejects(delta(db,a,'mp_plan_subscription','mp:300',2000),/billing_grant_payload_conflict/);
    await assert.rejects(delta(db,a,'mp_plan_subscription','mp-sub-pay:300',1000),/invalid_mp_payment_identity/);
  });
  await test('cross-account concurrent claim has only one winner',async()=>{
    const r=await parallel([c=>delta(c,a,'mp_credit_purchase','mp:400',0,3),c=>delta(c,b,'mp_plan_subscription','mp:400',0,3)]);
    assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(r.filter(x=>x.status==='rejected').length,1);
    assert.equal(Number(await value("select count(*) from billing_credit_operations where detail='mp:400'")),1);
  });
  await test('missing, refunded or unconfirmed receipts cannot create a credit grant',async()=>{
    await assert.rejects(delta(db,a,'mp_token_purchase','mp:899',1000),/billing_receipt_not_confirmed/);
    await makeReceipt(900,a,'refunded');
    await makeReceipt(900,a,'approved');
    await assert.rejects(delta(db,a,'mp_token_purchase','mp:900',1000),/billing_receipt_not_confirmed/);
    await makeReceipt(901,a,'pending');
    await assert.rejects(delta(db,a,'mp_token_purchase','mp:901',1000),/billing_receipt_not_confirmed/);
  });
  await test('failed journal insert rolls back balance and does not mark grant successful',async()=>{
    await q("create function reject_test_event() returns trigger language plpgsql as $$begin if new.detail='mp:500' then raise exception 'test_rollback'; end if; return new; end$$; create trigger reject_test_event before insert on subscription_events for each row execute function reject_test_event();");
    const before=await profile(a);
    await assert.rejects(delta(db,a,'mp_token_purchase','mp:500',1000),/test_rollback/);
    assert.deepEqual(await profile(a),before);
    assert.equal(Number(await value("select count(*) from billing_credit_operations where detail='mp:500'")),0);
    await q('drop trigger reject_test_event on subscription_events; drop function reject_test_event()');
  });
  await test('one-off plan cannot replace an existing recurring plan',async()=>{
    await q("update company_profiles set payment_provider='mercadopago_subscription',payment_customer_id='mp-sub:real',subscription_status='active',plan='scale' where id=$1",[a]);
    await q("select billing_apply_delta($1,$1,'mp_plan_pix','mp:600',1000,2,'essential','mercadopago',null,false,null,0,'paid')",[a]);
    const p=await profile(a);
    assert.equal(p.payment_provider,'mercadopago_subscription');assert.equal(p.payment_customer_id,'mp-sub:real');assert.equal(p.plan,'scale');assert.equal(p.subscription_status,'active');
  });
  await test('late charge or cancellation from an older subscription cannot overwrite the current plan',async()=>{
    const grant=(id,sub,time,plan)=>q("select billing_apply_delta($1,$1,'mp_plan_subscription',$2,1000,1,$3,'mercadopago_subscription',$4,true,$4,$5)",[a,id,plan,sub,time]);
    await grant('mp:700','mp-sub:old',100,'essential');
    await grant('mp:701','mp-sub:new',200,'scale');
    await grant('mp:702','mp-sub:old',100,'essential');
    await q("select billing_apply_delta($1,$1,'mp_subscription_state','old-cancel',0,0,null,null,'mp-sub:old',false,null,$2,'canceled')",[a,Math.floor(Date.now()/1000)+10]);
    let p=await profile(a);assert.equal(p.payment_customer_id,'mp-sub:new');assert.equal(p.plan,'scale');assert.equal(p.subscription_status,'active');
    await q("select billing_apply_delta($1,$1,'mp_subscription_state','new-cancel',0,0,null,null,'mp-sub:new',false,null,$2,'canceled')",[a,Math.floor(Date.now()/1000)+10]);
    p=await profile(a);assert.equal(p.subscription_status,'canceled');
  });
  const reserve=(c,u,id,amount)=>c.query("select billing_reserve_ai($1,$2,'scene_swap',$3) as result",[u,id,amount]).then(r=>r.rows[0].result.status);
  const finish=(c,u,id,act,n)=>c.query('select billing_finish_ai($1,$2,$3,$4) as result',[u,id,act,n]).then(r=>r.rows[0].result.status);
  await test('new album customer: failed preview, simultaneous payment, 15 photos, block 16th, second purchase',async()=>{
    const u=randomUUID();
    await q("insert into company_profiles(id,tokens_limit,tokens_used,tokens_reserved,subscription_status) values($1,0,0,0,'trial')",[u]);
    const preview=randomUUID();
    assert.equal(await reserve(db,u,preview,50000),'reserved');
    await makeReceipt(2100,u,'approved');
    assert.equal((await delta(db,u,'mercadopago_pix_album_paid','mp:2100',750000)).verified,true);
    // Refunding the failed free preview during a paid grant cannot create a 16th paid photo.
    assert.equal(await finish(db,u,preview,'release',0),'released');
    assert.equal(await finish(db,u,preview,'release',0),'released');
    assert.equal(Number((await profile(u)).tokens_limit),750000);
    for(let i=0;i<15;i++){
      const id=randomUUID();
      assert.equal(await reserve(db,u,id,50000),'reserved');
      assert.equal(await finish(db,u,id,'settle',50000),'settled');
    }
    assert.equal(await reserve(db,u,randomUUID(),50000),'insufficient');
    await makeReceipt(2101,u,'pending');
    await assert.rejects(delta(db,u,'mercadopago_pix_album_paid','mp:2101',750000),/billing_receipt_not_confirmed/);
    await makeReceipt(2101,u,'approved');
    assert.equal((await delta(db,u,'mercadopago_pix_album_paid','mp:2101',750000)).verified,true);
    assert.equal((await delta(db,u,'mercadopago_pix_album_paid','mp:2101',750000)).duplicate,true);
    const p=await profile(u);
    assert.equal(Number(p.tokens_limit)-Number(p.tokens_used)-Number(p.tokens_reserved),750000);
    const failure=randomUUID();
    assert.equal(await reserve(db,u,failure,50000),'reserved');
    assert.equal(await finish(db,u,failure,'release',0),'released');
    const after=await profile(u);
    assert.equal(Number(after.tokens_limit)-Number(after.tokens_used)-Number(after.tokens_reserved),750000);
  });
  await test('new account can retry a failed free preview but cannot generate two successful ones',async()=>{
    const u=randomUUID();
    await q("insert into company_profiles(id,tokens_limit,tokens_used,tokens_reserved,subscription_status) values($1,0,0,0,'trial')",[u]);
    const failed=randomUUID();
    assert.equal(await reserve(db,u,failed,50000),'reserved');
    assert.equal(await reserve(db,u,randomUUID(),50000),'busy');
    assert.equal(await finish(db,u,failed,'release',0),'released');
    assert.equal(Number((await profile(u)).tokens_limit),0);
    const preview=randomUUID();
    assert.equal(await reserve(db,u,preview,50000),'reserved');
    assert.equal(await finish(db,u,preview,'settle',50000),'settled');
    assert.equal(await reserve(db,u,randomUUID(),50000),'insufficient');
    await makeReceipt(2102,u,'approved');
    assert.equal((await delta(db,u,'mercadopago_pix_album_paid','mp:2102',750000)).verified,true);
    for(let i=0;i<15;i++){
      const id=randomUUID();
      assert.equal(await reserve(db,u,id,50000),'reserved');
      assert.equal(await finish(db,u,id,'settle',50000),'settled');
    }
    assert.equal(await reserve(db,u,randomUUID(),50000),'insufficient');
  });
  await test('concurrent AI reservations cannot overspend; release is idempotent',async()=>{
    await q("update company_profiles set tokens_limit=50000,tokens_used=0,tokens_reserved=0,subscription_status='active' where id=$1",[b]);
    const ids=[randomUUID(),randomUUID()];
    const results=await parallel(ids.map(id=>c=>reserve(c,b,id,50000)));
    assert.equal(results.filter(x=>x.status==='fulfilled'&&x.value==='reserved').length,1);
    assert.equal(results.filter(x=>x.status==='fulfilled'&&x.value==='busy').length,1);
    const id=ids[results.findIndex(x=>x.value==='reserved')];
    assert.equal(await reserve(db,b,id,50000),'reserved');
    const settled=await parallel([c=>finish(c,b,id,'release',0),c=>finish(c,b,id,'release',0)]);
    assert(settled.every(x=>x.status==='fulfilled'&&x.value==='released'));
    const p=await profile(b);assert.equal(Number(p.tokens_reserved),0);assert.equal(Number(p.tokens_used),0);
  });
  await test('settlement charges once, opposite action and changed actual usage are rejected',async()=>{
    const id=randomUUID();await reserve(db,b,id,50000);
    assert.equal(await finish(db,b,id,'settle',45000),'settled');
    assert.equal(await finish(db,b,id,'settle',45000),'settled');
    await assert.rejects(finish(db,b,id,'release',0),/reservation_finish_conflict/);
    await assert.rejects(finish(db,b,id,'settle',40000),/reservation_finish_conflict/);
    const p=await profile(b);assert.equal(Number(p.tokens_used),45000);assert.equal(Number(p.tokens_reserved),0);
  });
  await test('video debit and competing refunds cannot overspend or double refund',async()=>{
    await q('update company_profiles set credits=2 where id=$1',[b]);
    const ids=[randomUUID(),randomUUID()];
    const r=await parallel(ids.map(id=>c=>delta(c,b,'album_video_credit_debit',id,0,-2)));
    assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
    const id=ids[r.findIndex(x=>x.status==='fulfilled')];
    assert.equal((await profile(b)).credits,0);
    await q("insert into video_generations(id,user_id,provider_operation,credits_cost,status) values ($1,$2,'video-test',2,'processing')",[id,b]);
    const refund=c=>c.query("select billing_fail_album_video($1,'video-test','test failure') as result",[b]).then(r=>r.rows[0].result.status);
    const rr=await parallel([refund,refund]);
    assert(rr.every(x=>x.status==='fulfilled'&&x.value==='refunded'));
    assert.equal((await profile(b)).credits,2);
    await assert.rejects(delta(db,b,'album_video_start_refund',id,0,2),/video_refund_requires_job_reconciliation/);
  });
  await test('unproven legacy video and influencer video never trigger album refund',async()=>{
    await q("insert into video_generations(user_id,provider_operation,credits_cost,status) values ($1,'old-job',2,'processing')",[b]);
    await q("insert into video_generations(user_id,campaign_id,provider_operation,credits_cost,status) values ($1,$2,'influencer-job',2,'processing')",[b,randomUUID()]);
    for(const id of ['old-job','influencer-job']) assert.equal((await value('select billing_fail_album_video($1,$2,$3)',[b,id,'test'])).status,'review');
    assert.equal((await profile(b)).credits,2);
  });
  await test('ledger retains approval and refund against out-of-order callbacks',async()=>{
    const record=status=>({id:'one',userId:a,status,providerConfirmed:status==='approved',createdAt:'2026-01-01',history:[]});
    const up=async status=>value("select billing_upsert_payment('mercadopago','1000',$1)",[JSON.stringify(record(status))]);
    await up('approved');assert.equal((await up('pending')).status,'approved');
    assert.equal((await up('rejected')).status,'approved');
    await up('refunded');assert.equal((await up('approved')).status,'refunded');
    await assert.rejects(value("select billing_upsert_payment('mercadopago','1000',$1)",[JSON.stringify({...record('approved'),userId:b})]),/billing_payment_owner_conflict/);
  });
  // Stress fixtures use a disposable local database and synthetic receipts only.
  // Bound concurrency so the CI runner itself is not overloaded.
  const batched = async (jobs, concurrency=20) => {
    const result=[];
    for(let i=0;i<jobs.length;i+=concurrency) result.push(...await parallel(jobs.slice(i,i+concurrency)));
    return result;
  };
  const requireAll = (results) => {
    const errors=results.filter(r=>r.status==='rejected');
    assert.equal(errors.length,0,errors.slice(0,3).map(e=>String(e.reason)).join('; '));
    return results.map(r=>r.value);
  };
  const stressProfiles=Array.from({length:100},(_,i)=>({u:randomUUID(),pay:10000+i}));
  await test('stress: 100 isolated customers, 300 payment callbacks, exactly 100 grants',async()=>{
    const start=performance.now();
    for(const {u,pay} of stressProfiles) {
      await q("insert into company_profiles(id,tokens_limit,tokens_used,tokens_reserved,subscription_status) values($1,0,0,0,'trial')",[u]);
      await makeReceipt(pay,u);
    }
    const callbacks=stressProfiles.flatMap(({u,pay})=>Array.from({length:3},()=>c=>delta(c,u,'mercadopago_pix_album_paid','mp:'+pay,750000)));
    const results=requireAll(await batched(callbacks));
    assert.equal(results.filter(r=>r.verified && !r.duplicate).length,100);
    assert.equal(results.filter(r=>r.verified && r.duplicate).length,200);
    const rows=(await q('select tokens_limit,tokens_used,tokens_reserved from company_profiles where id=any($1::uuid[])',[stressProfiles.map(x=>x.u)])).rows;
    assert.equal(rows.length,100);
    assert(rows.every(p=>Number(p.tokens_limit)===750000&&Number(p.tokens_used)===0&&Number(p.tokens_reserved)===0));
    console.log(`STRESS payment: 300 callbacks, 100 grants, 200 duplicates suppressed, ${Math.round(performance.now()-start)} ms (local synthetic)`);
  });
  await test('stress: 100 customers, 1500 photo settlements, 100 failed reservations released, 100 sixteenth photos denied',async()=>{
    const start=performance.now();
    const jobs=stressProfiles.map(({u})=>async c=>{
      const failed=randomUUID();
      assert.equal(await reserve(c,u,failed,50000),'reserved');
      assert.equal(await finish(c,u,failed,'release',0),'released');
      assert.equal(await finish(c,u,failed,'release',0),'released');
      for(let i=0;i<15;i++){
        const id=randomUUID();
        assert.equal(await reserve(c,u,id,50000),'reserved');
        assert.equal(await finish(c,u,id,'settle',50000),'settled');
      }
      assert.equal(await reserve(c,u,randomUUID(),50000),'insufficient');
      return true;
    });
    assert.equal(requireAll(await batched(jobs)).length,100);
    const rows=(await q('select tokens_limit,tokens_used,tokens_reserved from company_profiles where id=any($1::uuid[])',[stressProfiles.map(x=>x.u)])).rows;
    assert(rows.every(p=>Number(p.tokens_limit)===750000&&Number(p.tokens_used)===750000&&Number(p.tokens_reserved)===0));
    console.log(`STRESS album: 1500 settled photo reservations, 100 failed reservations released exactly once, 100 sixteenth photos blocked, ${Math.round(performance.now()-start)} ms (no AI provider called)`);
  });
  await test('stress: 32 simultaneous duplicate callbacks and 32 contenders for last photo',async()=>{
    const u=randomUUID();
    await q("insert into company_profiles(id,tokens_limit,tokens_used,tokens_reserved,subscription_status) values($1,0,0,0,'trial')",[u]);
    await makeReceipt(20000,u);
    const r=requireAll(await parallel(Array.from({length:32},()=>c=>delta(c,u,'mercadopago_pix_album_paid','mp:20000',750000))));
    assert.equal(r.filter(x=>x.verified&&!x.duplicate).length,1);
    assert.equal(r.filter(x=>x.verified&&x.duplicate).length,31);
    for(let i=0;i<14;i++){
      const id=randomUUID();assert.equal(await reserve(db,u,id,50000),'reserved');assert.equal(await finish(db,u,id,'settle',50000),'settled');
    }
    const ids=Array.from({length:32},()=>randomUUID());
    const rr=requireAll(await parallel(ids.map(id=>c=>reserve(c,u,id,50000))));
    assert.equal(rr.filter(x=>x==='reserved').length,1);
    assert.equal(rr.filter(x=>x==='busy'||x==='insufficient').length,31);
    const winner=ids[rr.indexOf('reserved')];
    assert.equal(await finish(db,u,winner,'settle',50000),'settled');
    assert.equal(await reserve(db,u,randomUUID(),50000),'insufficient');
    assert.equal(Number((await profile(u)).tokens_used),750000);
    console.log('STRESS last photo: 32 simultaneous payment callbacks, 1 grant; 32 simultaneous contenders, 1 accepted, 31 blocked');
  });
  // Proposed isolated Mastra schema: no photo credit or payment mutation.
  await q(await readFile('docs/agents/mastra-demo.deploy.sql','utf8'));
  await test('Mastra demo atomic reservations, isolated context and provider-reported usage',async()=>{
    const u=randomUUID(), other=randomUUID(), thread=randomUUID(), otherThread=randomUUID();
    const begin=(c,user,id,t)=>c.query('select public.mastra_demo_begin($1,$2,$3) as result',[user,id,t]).then(r=>r.rows[0].result);
    const finish=(user,id,input,output,prompt,reply,ok)=>value('select public.mastra_demo_finish($1,$2,$3,$4,$5,$6,$7)',[user,id,input,output,prompt,reply,ok]);
    assert.equal(await value("select has_function_privilege('authenticated','public.mastra_demo_begin(uuid,uuid,uuid)','EXECUTE')"),false);
    assert.equal(await value("select has_function_privilege('anon','public.mastra_demo_finish(uuid,uuid,bigint,bigint,text,text,boolean)','EXECUTE')"),false);
    assert.equal(await value("select has_function_privilege('service_role','public.mastra_demo_begin(uuid,uuid,uuid)','EXECUTE')"),true);
    const ids=Array.from({length:12},()=>randomUUID());
    const r=requireAll(await parallel(ids.map(id=>c=>begin(c,u,id,thread))));
    assert.equal(r.filter(x=>x.allowed).length,1);
    const winner=ids[r.findIndex(x=>x.allowed)];
    assert.equal(await finish(other,winner,1,1,'X','Y',true),false);
    assert.equal(await finish(u,winner,40,10,'Meu produto é verde','Entendido',true),true);
    assert.equal(await finish(u,winner,99,99,'fake','fake',true),false);
    const second=randomUUID();
    assert.deepEqual((await begin(db,u,second,thread)).history,[{role:'user',content:'Meu produto é verde'},{role:'assistant',content:'Entendido'}]);
    assert.equal(await finish(u,second,null,null,null,null,false),true);
    const isolated=randomUUID();
    assert.deepEqual((await begin(db,other,isolated,thread)).history,[]);
    await finish(other,isolated,1,1,null,null,true);
    const third=randomUUID();
    assert.deepEqual((await begin(db,u,third,otherThread)).history,[]);
    await finish(u,third,5,2,null,null,true);
    for(let i=3;i<10;i++){const id=randomUUID();assert.equal((await begin(db,u,id,null)).allowed,true);await finish(u,id,null,null,null,null,false);}
    assert.equal((await begin(db,u,randomUUID(),thread)).allowed,false);
    assert.equal(Number(await value('select count(*) from mastra_demo_requests where user_id=$1',[u])),10);
    assert.equal(Number(await value('select input_tokens from mastra_demo_requests where user_id=$1 and request_id=$2',[u,winner])),40);
    assert.equal(await value('select input_tokens from mastra_demo_requests where user_id=$1 and request_id=$2',[u,second]),null);
  });
  console.log(`PASS ${count} PostgreSQL integration scenarios (separate connections; synthetic fixture)`);
  completed=true;
} catch (error) {
  console.error('Billing integration failed:',error);process.exitCode=1;
} finally {
  for(const c of clients) await c.end().catch(()=>{});
  await pg.stop().catch(()=>{});
  await rm(dir,{recursive:true,force:true});
}

