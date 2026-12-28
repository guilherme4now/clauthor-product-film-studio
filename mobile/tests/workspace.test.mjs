import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { WORKSPACES, workspaceUrl, workspaceKeyForUrl, isTrustedWorkspaceUrl, parseWorkspaceMessage, createDraftInjection, navigateWorkspaceInjection } from '../src/workspace.ts';
test('all tools point to their real first-party routes', () => {
  for (const key of Object.keys(WORKSPACES)) assert.equal(isTrustedWorkspaceUrl(workspaceUrl(key)), true);
  assert.match(workspaceUrl('posts'), /tool=posts$/);
  for (const key of Object.keys(WORKSPACES)) assert.equal(workspaceKeyForUrl(workspaceUrl(key)), key);
  assert.equal(workspaceKeyForUrl('https://clauthor.com.evil.example/space?view=home'),null);
  assert.match(workspaceUrl('site'), /tool=website$/);
  assert.match(workspaceUrl('influencer'), /tool=influencer$/);
  assert.throws(() => workspaceUrl('https://malicious.example/'));
});
test('origin checks reject spoofed hosts, credentials and insecure URLs', () => {
  for (const url of ['https://clauthor.com.evil.example/space','https://clauthor.com@evil.example/space','http://clauthor.com/space','https://abc@clauthor.com/space','https://clauthor.com:444/space','javascript:alert(1)','file:///etc/passwd','data:text/plain,hello']) {
    assert.equal(isTrustedWorkspaceUrl(url), false, url);
  }
});
test('bridged replies must come from the workspace and match the protocol', () => {
  const msg=JSON.stringify({type:'clauthor:draft-result',version:1,id:'native_1',status:'accepted'});
  assert.equal(parseWorkspaceMessage(msg,workspaceUrl('chat'))?.status,'accepted');
  assert.equal(parseWorkspaceMessage(msg,'https://clauthor.com.evil.example/space'),null);
  assert.equal(parseWorkspaceMessage(msg,'https://clauthor.com/'),null);
  assert.equal(parseWorkspaceMessage(msg,workspaceUrl('account')),null);
  assert.equal(parseWorkspaceMessage('{"type":"purchase","version":1}',workspaceUrl('chat')),null);
  assert.equal(parseWorkspaceMessage('{"type":"clauthor:draft-result","version":1,"id":"x","status":"payment"}',workspaceUrl('chat')),null);
});
test('draft injection dispatches plain text only; payload cannot execute scripts', () => {
  let detail; let count=0;
  const text='Crie uma marca árabe </script> "; window.alert("bad"); \nFamília';
  const script=createDraftInjection({id:'native_1',text});
  const context={URL,window:{location:{origin:'https://clauthor.com',pathname:'/space',href:workspaceUrl('chat')},dispatchEvent:(event)=>{count++;detail=event.detail;}}, CustomEvent: class {constructor(name,options){this.name=name;this.detail=options.detail;}}};
  vm.runInNewContext(script,context);
  assert.equal(count,1);
  assert.equal(detail.text,text);
  context.window.location.origin='https://clauthor.com.evil.example';
  vm.runInNewContext(script,context);
  assert.equal(count,1);
  assert.throws(()=>createDraftInjection({id:'x',text:'a'.repeat(2001)}));
  assert.throws(()=>createDraftInjection({id:'x',text:' '}));
});
test('native navigation only accepts catalog keys', () => {
  assert.match(navigateWorkspaceInjection('posts'),/tool=posts/);
  assert.throws(()=>navigateWorkspaceInjection('__proto__'));
});
