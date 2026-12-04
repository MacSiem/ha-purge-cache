const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {JSDOM} = require('jsdom');
const code = readFileSync('ha-purge-cache.js', 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 20));
function fixture(config = {}) {
  const dom = new JSDOM('', {runScripts:'dangerously', url:'http://localhost/', pretendToBeVisual:true});
  const w = dom.window; w.matchMedia = () => ({matches:true}); w.eval(code);
  const card = w.document.createElement('ha-purge-cache'); card.setConfig(config);
  w.document.body.append(card); card.hass = {user:{id:'u',is_admin:true}, language:'en', states:{}, config:{}, connection:{}};
  return {dom,w,card,root:card.shadowRoot};
}
test('groups, legacy help precedence, narrow default, and explicit confirmations', async () => {
  const f=fixture({show_tips:false, show_help:true, show_support:false}); await tick();
  const {root,card}=f; assert.equal(root.querySelector('#help-details').hidden,false); assert.equal(root.querySelector('#help-details').open,false);
  assert.equal(root.querySelectorAll('.action-group-title').length,2);
  for(const id of ['btn-purge-ls','btn-purge-ss','btn-purge-all']) assert.ok(root.getElementById(id).classList.contains('danger'));
  root.getElementById('btn-purge-ls').click(); assert.equal(root.getElementById('confirm-overlay').style.display,'flex');
  card.setConfig({show_tips:false}); assert.equal(root.querySelector('#help-details').hidden,true);
  f.dom.window.close();
});
test('storage and normal HA refresh update counts without replacing controls or closing a dialog', async () => {
  const f=fixture(); await tick(); const {w,card,root}=f; await card._collectStats();
  const button=root.getElementById('btn-purge-ls'), number=root.querySelector('#stat-ls .stat-num'); button.click();
  const cancel=root.getElementById('confirm-cancel'); assert.equal(root.activeElement,cancel);
  w.localStorage.setItem('synthetic','test'); w.dispatchEvent(new w.StorageEvent('storage')); await tick();
  assert.equal(root.getElementById('btn-purge-ls'),button); assert.equal(root.querySelector('#stat-ls .stat-num'),number);
  assert.equal(root.activeElement,cancel); assert.equal(root.getElementById('confirm-overlay').style.display,'flex');
  assert.equal(Number(number.textContent),w.localStorage.length);
  cancel.click(); const keyButton=root.querySelector('button[data-key=synthetic]'); keyButton.focus();
  w.localStorage.setItem('new-key','value'); w.dispatchEvent(new w.StorageEvent('storage')); await tick();
  assert.equal(root.querySelector('button[data-key=synthetic]'),keyButton); assert.equal(root.activeElement,keyButton);
  for(let i=0;i<4;i++) card.hass={...card._hass,states:{i}};
  assert.equal(root.activeElement,keyButton); card.remove(); const count=number.textContent;
  w.localStorage.setItem('another','test'); w.dispatchEvent(new w.StorageEvent('storage')); await tick(); assert.equal(number.textContent,count);
  f.dom.window.close();
});
test('mobile help keeps an explicit open or closed choice across mounts', async () => {
  const f=fixture(); await tick(); const {w,card,root}=f;
  const summary=root.querySelector('#help-details summary'); summary.focus(); assert.equal(root.activeElement,summary);
  summary.click(); await tick(); assert.equal(root.getElementById('help-details').open,true);
  assert.equal(w.localStorage.getItem('purge-cache-help-open-v1'),'1');
  card.setConfig({title:'new'}); await tick(); assert.equal(root.getElementById('help-details').open,true);
  root.querySelector('#help-details summary').click(); await tick(); assert.equal(w.localStorage.getItem('purge-cache-help-open-v1'),'0');
  card.setConfig({title:'again'}); await tick(); assert.equal(root.getElementById('help-details').open,false);
  f.dom.window.close();
});
test('idle card does not poll; focus and visibility refresh same-document data', async () => {
  const dom = new JSDOM('', {runScripts:'dangerously', url:'http://localhost/', pretendToBeVisual:true});
  const w=dom.window; let hidden=false, intervals=0, opens=0, styles=0;
  Object.defineProperty(w.document,'hidden',{get:()=>hidden});
  w.setInterval=()=>{ intervals++; return 7; };
  w.caches={keys:async()=>['test'],open:async()=>{opens++;return {keys:async()=>[]};}};
  w.eval(code); const card=w.document.createElement('ha-purge-cache'); card.setConfig({});
  w.document.body.append(card); const hass={user:{id:'u'},connection:{},states:{},themes:{darkMode:false},config:{components:['a','b']}};
  card.hass=hass; await tick(); const baseline=opens;
  const realStyle=w.getComputedStyle; w.getComputedStyle=(...args)=>{ styles++; return realStyle(...args); };
  for (let i=0;i<100;i++) card.hass={...hass,states:{[`sensor.s${i}`]:{}}};
  await tick(); assert.equal(intervals,0); assert.equal(opens,baseline); assert.equal(styles,0);
  w.localStorage.setItem('same-document','abc'); w.sessionStorage.setItem('session','abc');
  w.dispatchEvent(new w.Event('focus')); await tick();
  assert.equal(Number(card.shadowRoot.querySelector('#stat-ls .stat-num').textContent),w.localStorage.length);
  assert.equal(Number(card.shadowRoot.querySelector('#stat-ss .stat-num').textContent),1);
  hidden=true; const hiddenOpens=opens; w.document.dispatchEvent(new w.Event('visibilitychange')); await tick(); assert.equal(opens,hiddenOpens);
  hidden=false; w.document.dispatchEvent(new w.Event('visibilitychange')); await tick(); assert.ok(opens>hiddenOpens);
  card.remove(); dom.window.close();
});
test('changing sizes reorders key rows while retaining focused control', async () => {
  const f=fixture(); const {w,card,root}=f; w.localStorage.setItem('small','a'); w.localStorage.setItem('big','x'.repeat(2048)); await card._collectStats();
  const small=root.querySelector('button[data-key=small]'); small.focus();
  w.localStorage.setItem('small','x'.repeat(4096)); await card._collectStats();
  const rows=[...root.querySelectorAll('#ls-keys button[data-key]')];
  assert.ok(rows.indexOf(small)<rows.findIndex(button=>button.dataset.key==='big')); assert.equal(root.activeElement,small);
  f.dom.window.close();
});
test('result comparisons share a scale and do not invent bars for unknown measurements', async () => {
  const f=fixture(); await tick(); const {card,root}=f;
  const row = {store:'localStorage', unit:'keys', status:'partial', before:8, after:2, removed:6, failed:0, unknown:0, untouched:null, removedNames:[], failedNames:[]};
  card._actionResult={status:'partial',components:[row]}; card._renderResult();
  let rows=root.querySelectorAll('.comparison-row');
  assert.match(rows[0].textContent,/Before: 8 keys/); assert.match(rows[1].textContent,/After: 2 keys/);
  assert.equal(rows[0].querySelector('.comparison-fill').style.width,'100%'); assert.equal(rows[1].querySelector('.comparison-fill').style.width,'25%');
  assert.equal(rows[0].querySelector('.comparison-track').getAttribute('aria-hidden'),'true');
  row.before=null; row.after=0; card._renderResult(); rows=root.querySelectorAll('.comparison-row');
  assert.match(rows[0].textContent,/unknown/); assert.equal(rows[0].querySelector('.comparison-track'),null);
  assert.match(rows[1].textContent,/0 keys/); assert.equal(rows[1].querySelector('.comparison-fill').style.width,'0%');
  for(const [store,unit] of [['sessionStorage','keys'],['cacheStorage','caches'],['serviceWorkers','registrations'],['toolScripts','refetches']]) {
    row.store=store; row.unit=unit; card._renderResult(); assert.equal(root.querySelectorAll('.comparison-row').length,2);
  }
  f.dom.window.close();
});
test('first hass and reconnect queue an overview while an earlier context read is pending', async () => {
  const dom=new JSDOM('',{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true}); const w=dom.window;
  let release, calls=0; Object.defineProperty(w.navigator,'serviceWorker',{value:{getRegistrations(){calls++;return calls===1?new Promise(r=>release=r):Promise.resolve([]);}}});
  w.eval(code); const card=w.document.createElement('ha-purge-cache'); card.setConfig({inspect_cache_entries:false});
  w.document.body.append(card); assert.ok(release); card.hass={user:{id:'u'},connection:{},states:{}};
  card.setConfig({inspect_cache_entries:false,title:'late config'});
  card._contextEvent(); card.remove(); w.document.body.append(card); card.remove(); w.document.body.append(card); release([]); await tick(); await tick(); assert.ok(card._stats.localStorage); assert.ok(card.shadowRoot.querySelector('#stat-ls .stat-num'));
  card.remove(); w.localStorage.setItem('after-reconnect','x'); w.document.body.append(card); await tick();
  assert.equal(Number(card.shadowRoot.querySelector('#stat-ls .stat-num').textContent),w.localStorage.length);
  dom.window.close();
});
test('single-key cleanup immediately reads whole localStorage count without replacing focus or selected result', async () => {
  const f=fixture(); await tick(); const {w,card,root}=f; w.localStorage.setItem('keep','v'); w.localStorage.setItem('delete','v'); await card._collectStats();
  const button=root.querySelector('button[data-key=delete]'); button.focus(); button.click(); root.getElementById('confirm-ok').click(); await tick();
  assert.equal(Number(root.querySelector('#stat-ls .stat-num').textContent),w.localStorage.length);
  assert.equal(root.getElementById('stat-ls').hasAttribute('data-selected-scope'),false);
  assert.equal(card._actionResult.action,'deleteKey'); assert.equal(root.activeElement,root.getElementById('keys-toggle'));
  f.dom.window.close();
});
