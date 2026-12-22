// 4.4.1: Home Assistant and other tools write to this page's storage without an event the card could hear.
// The question must describe what is there now, and never remove data it said was not there.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '..', 'ha-purge-cache.js'), 'utf8');
const tick = async () => { for (let i = 0; i < 12; i++) await new Promise(resolve => setImmediate(resolve)); };

async function setup(language) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/', runScripts: 'outside-only' });
  const w = dom.window, cacheNames = [];
  Object.defineProperty(w, 'caches', { configurable: true, value: {
    keys: async () => [...cacheNames], open: async () => ({ keys: async () => [1, 2] }),
    delete: async name => { const i = cacheNames.indexOf(name); if (i >= 0) cacheNames.splice(i, 1); return i >= 0; } } });
  Object.defineProperty(w.navigator, 'serviceWorker', { configurable: true, value: { getRegistrations: async () => [] } });
  w.eval(source);
  const card = w.document.createElement('ha-purge-cache');
  card.setConfig({});
  card.hass = { language, locale: { language }, user: { id: 'u', is_admin: true }, connected: true, states: {} };
  w.document.body.append(card);
  await tick();
  const root = card.shadowRoot, $ = id => root.getElementById(id);
  return { dom, w, card, $, cacheNames, text: () => $('confirm-msg').textContent, button: () => $('confirm-ok').textContent, open: () => $('confirm-overlay').style.display === 'flex' };
}

for (const [language, login, undo, removeTwo, again] of [
  ['en', /your Home Assistant login/, /cannot be undone/, 'Remove 2 keys', /^New data appeared here after this question opened/],
  ['pl', /logowanie do Home Assistant w tej przeglądarce/, /nie można cofnąć/, 'Usuń 2 klucze', /^Od otwarcia tego pytania pojawiły się tu nowe dane/],
]) {
  test(`data written after the last read is in the question (${language})`, async () => {
    const f = await setup(language);
    try {
      f.w.localStorage.setItem('hassTokens', 'x'); f.w.localStorage.setItem('baby', 'x');
      f.$('btn-purge-ls').click(); f.$('confirm-ok').click(); await tick();
      assert.equal(f.w.localStorage.getItem('hassTokens'), null);
      // the page signs in again and a tool saves its data; this window gets no storage event
      f.w.localStorage.setItem('hassTokens', 'y'); f.w.localStorage.setItem('baby', 'y'); f.w.sessionStorage.setItem('form', 'y');
      f.$('btn-purge-ls').click();
      assert.match(f.text(), login); assert.match(f.text(), undo); assert.equal(f.button(), removeTwo);
      f.$('confirm-cancel').click();
      f.$('btn-purge-ss').click(); assert.match(f.button(), /1/); f.$('confirm-cancel').click();
      f.$('btn-purge-all').click();
      assert.match(f.text(), login); assert.match(f.text(), undo); assert.match(f.text(), /localStorage.*sessionStorage/s);
    } finally { f.dom.window.close(); }
  });

  test(`data written while the question is open: the card asks again and removes nothing (${language})`, async () => {
    const f = await setup(language);
    try {
      f.w.localStorage.clear();
      for (const id of ['btn-purge-ls', 'btn-purge-all']) {
        f.$(id).click();
        assert.doesNotMatch(f.text(), login);
        f.w.localStorage.setItem('hassTokens', 'y');
        f.$('confirm-ok').click(); f.$('confirm-ok').click(); await tick(); // a double tap must not skip the new question
        assert.equal(f.w.localStorage.getItem('hassTokens'), 'y');
        assert.equal(f.open(), true);
        assert.match(f.text(), again); assert.match(f.text(), login); assert.match(f.text(), undo);
        assert.equal(f.$('confirm-ok').disabled, true);
        assert.equal(f.card.shadowRoot.activeElement.id, 'confirm-cancel');
        await new Promise(resolve => setTimeout(resolve, 1050));
        f.$('confirm-ok').click(); await tick();
        assert.equal(f.w.localStorage.getItem('hassTokens'), null, 'confirmed after reading the new question');
        assert.equal(f.open(), false);
      }
    } finally { f.dom.window.close(); }
  });
}

test('a cancelled second question leaves the next question active', async () => {
  const f = await setup('en');
  try {
    f.w.localStorage.clear();
    f.$('btn-purge-ls').click(); f.w.localStorage.setItem('data', 'y'); f.$('confirm-ok').click();
    f.$('confirm-cancel').click();
    f.$('btn-purge-ls').click();
    assert.equal(f.$('confirm-ok').disabled, false); assert.doesNotMatch(f.text(), /^New data/);
  } finally { f.dom.window.close(); }
});

test('Cache Storage is read again while the question is open; one confirmation is enough', async () => {
  const f = await setup('en');
  try {
    f.cacheNames.push('app');
    f.$('btn-purge-cs').click(); await tick();
    assert.match(f.text(), /^Removes 2 entries in 1 cache/); assert.equal(f.button(), 'Remove 2 entries'); assert.match(f.text(), /cannot be undone/);
    f.$('confirm-ok').click(); await tick();
    assert.deepEqual(f.cacheNames, []); assert.equal(f.open(), false);
  } finally { f.dom.window.close(); }
});
