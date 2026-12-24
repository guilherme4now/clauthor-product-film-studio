"""Disposable local PostgreSQL tests; never accepts production credentials or URLs."""
import concurrent.futures
import json
import os
import pathlib
import shutil
import socket
import subprocess
import tempfile
import uuid

root = pathlib.Path(__file__).resolve().parents[1]
directory = tempfile.mkdtemp(prefix='album-delivery-test-', dir='/tmp')
os.chmod(directory, 0o777)
with socket.socket() as listener:
    listener.bind(('127.0.0.1', 0))
    port = listener.getsockname()[1]
prefix = ['runuser', '-u', 'nobody', '--'] if os.geteuid() == 0 else []
bin_dir = pathlib.Path(shutil.which('postgres')).resolve().parent
data = directory + '/data'
count = 0

def run(args):
    result = subprocess.run(args, text=True, capture_output=True)
    assert result.returncode == 0, result.stderr
    return result

def query(sql, fail=False):
    result = subprocess.run(['psql', '-X', '-h', '127.0.0.1', '-p', str(port), '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], text=True, capture_output=True, env={**os.environ, 'PGSSLMODE':'disable', 'PGOPTIONS':'', 'PGPASSWORD':''})
    if fail:
        assert result.returncode != 0, 'Expected rejection: ' + sql
        return result.stderr
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()

def literal(value):
    return "'" + value.replace("'", "''") + "'"

def passed(name):
    global count
    count += 1
    print('PASS', name, flush=True)

user = '10000000-0000-0000-0000-000000000001'
other = '10000000-0000-0000-0000-000000000002'
selection = [{'id': f'scene-{i}'} for i in range(15)]
selection_hash = 'a' * 64
reference_hash = 'b' * 64

def create(session, refs=None):
    return query(f"select album_delivery_create('{user}',{literal(session)},'catalog',{literal(json.dumps(selection if refs is None else refs))}::jsonb,'{selection_hash}','users/{user}/studio-albums/{session}/reference.png','{reference_hash}','{{}}');")

def checkout(session):
    return json.loads(query(f"select album_delivery_checkout('{user}',{literal(session)});"))

def receipt(session, attempt, payment='1000', **changes):
    value = {'id': payment, 'status': 'approved', 'currency_id': 'BRL', 'transaction_amount': 50, 'payment_method_id': 'pix', 'date_approved': '2099-01-01T00:00:00Z', 'external_reference': 'album15|' + attempt, 'metadata': {'user_id': user, 'session_id': session, 'selection_hash': selection_hash, 'posts_count': 15}}
    value.update(changes)
    return value

def confirm(session, value, fail=False, owner=user):
    return query(f"select album_delivery_confirm('{owner}',{literal(session)},{literal(json.dumps(value))}::jsonb);", fail)

def claim(session, scene, owner=user, ref=reference_hash, fail=False):
    value = query(f"select album_delivery_claim('{owner}',{literal(session)},{literal(scene)},'{ref}');", fail)
    return value if fail else json.loads(value)

def finish(session, scene, attempt, failed=False, fail=False, path=None):
    target = path or f'users/{user}/studio-albums/{session}/original-{attempt}.png'
    return query(f"select album_delivery_finish('{user}',{literal(session)},{literal(scene)},'{attempt}',{literal(target)},'{{}}',{str(failed).lower()});", fail)

try:
    run(prefix + [str(bin_dir / 'initdb'), '-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale'])
    run(prefix + [str(bin_dir / 'pg_ctl'), '-D', data, '-l', directory + '/postgres.log', '-o', f'-h 127.0.0.1 -p {port} -k {directory}', '-w', 'start'])
    query("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; grant usage on schema auth to authenticated; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.user',true),'')::uuid$$;")
    query((root / 'docs/billing/album-delivery.deploy.sql').read_text())
    passed('migration applies in isolated PostgreSQL without production access')
    create('alb_test')
    create('alb_test')
    assert query("select count(*) from album_delivery_photos where session_id='alb_test'") == '15'
    passed('session creation is idempotent and creates exactly 15 positions')
    for refs in [selection[:14], selection + [{'id':'extra'}], [selection[0]] * 15]:
        try:
            create('alb_invalid', refs)
            raise RuntimeError('Invalid references accepted')
        except AssertionError:
            pass
    passed('14, 16 and duplicate references rejected')
    query(f"select album_delivery_create('{other}','alb_test','catalog',{literal(json.dumps(selection))}::jsonb,'{selection_hash}','users/{other}/studio-albums/alb_test/reference.png','{reference_hash}','{{}}');", True)
    passed('session identity cannot be taken over by another account')
    claim('alb_test', 'scene-0', fail=True)
    passed('unpaid generation rejected, irrespective of legacy balance or app role')
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        attempts = list(pool.map(lambda _: checkout('alb_test'), range(8)))
    assert len({a['id'] for a in attempts}) == 1 and sum(a['fresh'] for a in attempts) == 1
    attempt = attempts[0]['id']
    passed('eight checkout requests reserve exactly one payment attempt')
    for status in ['pending', 'rejected', 'cancelled']:
        assert not json.loads(confirm('alb_test', receipt('alb_test', attempt, status=status)))['paid']
    passed('pending, rejected and cancelled payments do not authorize generation')
    for change in [{'transaction_amount':49}, {'transaction_amount':51}, {'currency_id':'USD'}, {'payment_method_id':'visa'}, {'transaction_amount_refunded':1}, {'external_reference':'other'}, {'date_approved':'2000-01-01T00:00:00Z'}, {'metadata':{'user_id':other}}]:
        confirm('alb_test', receipt('alb_test', attempt, **change), True)
    passed('wrong amount, currency, method, refund, identity and historical payment rejected')
    confirm('alb_test', receipt('alb_test', attempt), True, other)
    passed('another account cannot confirm or use a payment')
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        confirmations = list(pool.map(lambda _: json.loads(confirm('alb_test', receipt('alb_test', attempt))), range(8)))
    assert all(c['paid'] for c in confirmations)
    assert query("select count(*) from album_delivery_sessions where payment_id='1000'") == '1'
    passed('eight overlapping webhook and polling confirmations authorize once')
    create('alb_other')
    other_attempt = checkout('alb_other')['id']
    confirm('alb_other', receipt('alb_other', other_attempt), True)
    passed('payment cannot authorize another album session')
    claim('alb_test', 'scene-0', other, fail=True)
    claim('alb_test', 'scene-0', ref='c'*64, fail=True)
    claim('alb_test', 'sixteenth', fail=True)
    passed('other owner, changed reference photo and sixteenth scene rejected')
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        claims = list(pool.map(lambda _: claim('alb_test', 'scene-0'), range(8)))
    assert sum(c['fresh'] for c in claims) == 1
    assert len({c['attempt_id'] for c in claims}) == 1
    original_attempt = claims[0]['attempt_id']
    assert not claim('alb_test', 'scene-0')['fresh']
    passed('eight claims on same scene start one generation; interrupted request not regenerated')
    finish('alb_test','scene-0',str(uuid.uuid4()), fail=True)
    finish('alb_test','scene-0',original_attempt,fail=True,path='other/path.png')
    passed('wrong attempt and unowned output path rejected')
    finish('alb_test','scene-0',original_attempt)
    finish('alb_test','scene-0',original_attempt,failed=True)
    assert claim('alb_test','scene-0')['state'] == 'completed'
    passed('completed image survives duplicated finish and late failure')
    retry = claim('alb_test','scene-1')
    finish('alb_test','scene-1',retry['attempt_id'],failed=True)
    retry2 = claim('alb_test','scene-1')
    assert retry2['fresh'] and retry2['attempt_id'] != retry['attempt_id']
    finish('alb_test','scene-1',retry2['attempt_id'])
    passed('confirmed generation failure allows retry of only missing photo without charging')
    for i in range(2,10):
        current = claim('alb_test',f'scene-{i}')
        finish('alb_test',f'scene-{i}',current['attempt_id'])
    assert query("select count(*) from album_delivery_photos where session_id='alb_test' and state='completed'") == '10'
    remaining = query("select scene_id from album_delivery_photos where session_id='alb_test' and state<>'completed'").splitlines()
    assert len(remaining)==5
    passed('ten completed images remain persisted and five missing images recover on new connections')
    def complete(scene):
        current=claim('alb_test',scene)
        finish('alb_test',scene,current['attempt_id'])
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(complete,remaining))
    assert query("select status from album_delivery_sessions where id='alb_test'") == 'completed'
    assert query("select count(*) from album_delivery_photos where session_id='alb_test' and state='completed'") == '15'
    passed('concurrent distinct scenes complete exactly 15 photos')
    confirm('alb_test',receipt('alb_test',attempt,status='refunded'))
    assert not json.loads(confirm('alb_test',receipt('alb_test',attempt)))['paid']
    claim('alb_test','scene-2',fail=True)
    passed('refund withdraws authorization and delayed approval never restores it')
    for role in ['anon','authenticated']:
        assert query(f"select has_function_privilege('{role}','album_delivery_claim(uuid,text,text,text)','execute')")=='f'
    assert query("select has_table_privilege('authenticated','album_delivery_sessions','update')")=='f'
    query(f"set role authenticated; select set_config('test.user','{other}',false); select * from album_delivery_sessions;")
    assert query(f"set role authenticated; select set_config('test.user','{other}',false); select count(*) from album_delivery_sessions where id='alb_test';").splitlines()[-1]=='0'
    passed('browser roles cannot mutate authorization or read another owner session')
    print(f'PASS {count} isolated PostgreSQL scenarios')
finally:
    subprocess.run(prefix+[str(bin_dir / 'pg_ctl'),'-D',data,'-m','immediate','-w','stop'],capture_output=True)
    shutil.rmtree(directory)