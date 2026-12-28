// Disposable, loopback-only PostgreSQL test. No Mercado Pago requests or real balances.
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
await new Promise(resolve => guard.listen(0,'127.0.0.1',resolve));
const port = guard.address().port;
await new Promise(resolve => guard.close(resolve));
const dir=await mkdtemp(join(tmpdir(),'brand-complete-test-'));
const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),port,user:'postgres',password:randomUUID(),persistent:false,
  autoRehydrateSymlinks:true,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],
  onLog:line=>{if(process.env.BILLING_TEST_VERBOSE) console.error(line);},onError:console.error});
let db, count=0, completed=false;
process.on('beforeExit',()=>{if(!completed) process.exitCode=1;});
const test=async(name,fn)=>{await fn();count++;console.log('PASS',name);};
const owner=randomUUID(), other=randomUUID(), project=randomUUID(), name=randomUUID(), digest='a'.repeat(64);
try {
  await pg.initialise(); await pg.start();
  db=pg.getPgClient(); await db.connect();
  const q=(sql,args=[])=>db.query(sql,args);
  const call=async(client,fn,args)=> (await client.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result;
  const parallel=jobs=>Promise.allSettled(jobs.map(async job=>{const c=pg.getPgClient();await c.connect();try{return await job(c);}finally{await c.end();}}));
  await q('create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to service_role,anon,authenticated;');
  const sql=await readFile(new URL('./brand-complete-commerce.proposal.sql',import.meta.url),'utf8');
  await test('proposal applies twice in a disposable database and denies direct client access',async()=>{
    await q('begin;'+sql+'commit;'); await q('begin;'+sql+'commit;');
    for(const role of ['anon','authenticated']){
      assert.equal((await q("select has_table_privilege($1,'public.brand_complete_orders','select') as ok",[role])).rows[0].ok,false);
      for(const signature of ['brand_complete_create_order(uuid,uuid,uuid)','brand_complete_begin_checkout(uuid,uuid,text,uuid)','brand_complete_attach_checkout(uuid,uuid,uuid,text)','brand_complete_apply_receipt(uuid,uuid,jsonb)','brand_complete_reserve_art(uuid,uuid,integer,uuid,text)','brand_complete_finish_art(uuid,uuid,uuid,text)','brand_complete_delivery(uuid,uuid)']){
        assert.equal((await q('select has_function_privilege($1,$2,\'execute\') as ok',[role,'public.'+signature])).rows[0].ok,false);
      }
    }
    await q('set role service_role');
    try{assert.equal((await call(db,'brand_complete_create_order',[owner,randomUUID(),name])).status,'awaiting_payment');}
    finally{await q('reset role');}
  });
  let order;
  await test('concurrent order creation freezes one owner/project/name and exact terms',async()=>{
    const r=await parallel(Array.from({length:8},()=>c=>call(c,'brand_complete_create_order',[owner,project,name])));
    assert(r.every(x=>x.status==='fulfilled'));
    order=r[0].value;assert(r.every(x=>x.value.id===order.id));
    assert.equal(order.amount_cents,8990);assert.equal(order.art_count,15);
    await assert.rejects(call(db,'brand_complete_create_order',[owner,project,randomUUID()]),/brand_order_scope_conflict/);
  });
  const receipt=(patch={})=>({...{id:'12345',status:'approved',currency_id:'BRL',transaction_amount:89.90,payment_method_id:'pix',external_reference:'brand-complete-v1|'+order.id},...patch});
  const apply=(c= db,patch={})=>call(c,'brand_complete_apply_receipt',[owner,order.id,JSON.stringify(receipt(patch))]);
  const reserve=(c,pos,attempt,d=digest)=>call(c,'brand_complete_reserve_art',[owner,order.id,pos,attempt,d]);
  const finish=(attempt,asset)=>call(db,'brand_complete_finish_art',[owner,order.id,attempt,asset]);
  const delivery=()=>call(db,'brand_complete_delivery',[owner,order.id]);
  await test('checkout intent is claimed once and can be resumed after a disconnect',async()=>{
    await assert.rejects(apply(),/brand_checkout_required/);
    const r=await parallel(Array.from({length:8},()=>c=>call(c,'brand_complete_begin_checkout',[owner,order.id,'pix',randomUUID()])));
    assert(r.every(x=>x.status==='fulfilled'));
    const start=r.filter(x=>x.value.action==='start');assert.equal(start.length,1);
    const intent=start[0].value.order.checkout_request_id;
    assert.equal(r.filter(x=>x.value.action==='in_flight').length,7);
    await assert.rejects(call(db,'brand_complete_attach_checkout',[owner,order.id,randomUUID(),'12345']),/brand_checkout_conflict/);
    assert.equal((await call(db,'brand_complete_attach_checkout',[owner,order.id,intent,'12345'])).payment_id,'12345');
    assert.equal((await call(db,'brand_complete_attach_checkout',[owner,order.id,intent,'12345'])).checkout_state,'created');
    // Existing payment identity means review/resume, never start a second checkout.
    assert.equal((await call(db,'brand_complete_begin_checkout',[owner,order.id,'checkout',randomUUID()])).action,'resume');
  });
  await test('pending and forged receipts cannot grant generation or export',async()=>{
    for(const patch of [{transaction_amount:89.89},{currency_id:'USD'},{external_reference:'other'},{payment_method_id:'ticket'}])
      await assert.rejects(apply(db,patch),/brand_receipt_mismatch/);
    assert.equal((await apply(db,{status:'pending'})).status,'awaiting_payment');
    await assert.rejects(reserve(db,1,randomUUID()),/brand_entitlement_required/);
    assert.equal((await delivery()).complete,false);
    await assert.rejects(call(db,'brand_complete_apply_receipt',[other,order.id,JSON.stringify(receipt())]),/brand_order_not_found/);
  });
  await test('eight callbacks grant exactly fifteen positions and payment cannot be reused',async()=>{
    const r=await parallel(Array.from({length:8},()=>c=>apply(c)));
    assert(r.every(x=>x.status==='fulfilled'&&x.value.status==='paid'));
    const n=(await q('select count(*)::integer as n from brand_complete_art_slots where order_id=$1',[order.id])).rows[0].n;
    assert.equal(n,15);
    await assert.rejects(apply(db,{id:'999'}),/brand_payment_identity_conflict/);
    const second=await call(db,'brand_complete_create_order',[other,randomUUID(),randomUUID()]);
    await call(db,'brand_complete_begin_checkout',[other,second.id,'pix',randomUUID()]);
    await assert.rejects(call(db,'brand_complete_apply_receipt',[other,second.id,JSON.stringify(receipt({external_reference:'brand-complete-v1|'+second.id}))]),/unique|duplicate/i);
    assert.equal((await apply(db,{status:'pending'})).status,'paid');
  });
  await test('concurrent art requests reserve one position once, and freeze the briefing',async()=>{
    const attempts=Array.from({length:8},()=>randomUUID());
    const r=await parallel(attempts.map(a=>c=>reserve(c,1,a)));
    assert(r.every(x=>x.status==='fulfilled'));
    const start=r.filter(x=>x.value.action==='start');
    assert.equal(start.length,1);const active=start[0].value.attempt_id;
    assert.equal((await reserve(db,1,active)).action,'in_flight');
    await assert.rejects(reserve(db,1,randomUUID(),'b'.repeat(64)),/brand_brief_conflict/);
    await assert.rejects(reserve(db,16,randomUUID()),/invalid_brand_art_request/);
    await assert.rejects(call(db,'brand_complete_reserve_art',[other,order.id,1,randomUUID(),digest]),/brand_entitlement_required/);
    assert.equal((await finish(active,null)).action,'failed');
    assert.equal((await reserve(db,1,active)).action,'failed');
    const retry=randomUUID();assert.equal((await reserve(db,1,retry)).action,'start');
    await assert.rejects(finish(active,'late-art'),/brand_attempt_conflict/);
    assert.equal((await finish(retry,'asset-1')).action,'ready');
    assert.equal((await finish(retry,'asset-1')).action,'ready');
    await assert.rejects(finish(retry,'different-asset'),/brand_attempt_conflict/);
    assert.equal((await reserve(db,1,randomUUID())).asset_id,'asset-1');
  });
  await test('export stays locked until all fifteen distinct assets exist; resumes without replacement',async()=>{
    const d1=await delivery();assert.equal(d1.ready_count,1);assert.equal(d1.complete,false);assert.deepEqual(d1.assets,[]);
    for(let pos=2;pos<=15;pos++){
      const a=randomUUID();assert.equal((await reserve(db,pos,a)).action,'start');
      if(pos===2) await assert.rejects(finish(a,'asset-1'),/unique|duplicate/i);
      assert.equal((await finish(a,'asset-'+pos)).action,'ready');
    }
    const d=await delivery();assert.equal(d.complete,true);assert.equal(d.ready_count,15);
    assert.equal(new Set(d.assets.map(a=>a.asset_id)).size,15);
    assert.deepEqual(d.assets.map(a=>a.position),Array.from({length:15},(_,i)=>i+1));
    await assert.rejects(call(db,'brand_complete_delivery',[other,order.id]),/brand_order_not_found/);
  });
  await test('partial refund locks delivery and stale approval cannot reopen order',async()=>{
    assert.equal((await apply(db,{transaction_amount_refunded:.01})).status,'revoked');
    assert.equal((await apply()).status,'revoked');
    const d=await delivery();assert.equal(d.complete,false);assert.deepEqual(d.assets,[]);
    await assert.rejects(reserve(db,1,randomUUID()),/brand_entitlement_required/);
  });
  completed=true;console.log('Brand Complete isolated PostgreSQL checks:',count,'groups passed');
}finally{
  if(db) await db.end().catch(()=>{});
  await pg.stop().catch(()=>{});
  await rm(dir,{recursive:true,force:true}).catch(()=>{});
}
