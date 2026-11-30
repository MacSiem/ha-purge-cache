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
