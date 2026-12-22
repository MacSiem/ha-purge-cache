// 4.4.1: questions and results when a store is empty or the browser does not offer it (Home Assistant on http).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '..', 'ha-purge-cache.js'), 'utf8');
const tick = async () => { for (let i = 0; i < 12; i++) await new Promise(resolve => setImmediate(resolve)); };

async function setup(language, { offered = false, workers = 0 } = {}) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/', runScripts: 'outside-only' });
  const w = dom.window;
  if (offered) {
    const regs = Array.from({ length: workers }, (_, i) => ({ scope: `http://localhost/${i}/`, unregister: async () => true }));
    Object.defineProperty(w, 'caches', { configurable: true, value: { keys: async () => [], delete: async () => true, open: async () => ({ keys: async () => [] }) } });
    Object.defineProperty(w.navigator, 'serviceWorker', { configurable: true, value: { getRegistrations: async () => regs } });
  }
  w.eval(source);
  const card = w.document.createElement('ha-purge-cache');
  card.setConfig({});
  card.hass = { language, locale: { language }, user: { id: 'u', is_admin: true }, connected: true, states: {} };
  w.document.body.append(card);
  await tick();
  return { dom, w, card, root: card.shadowRoot };
}
const ask = (f, id) => { f.root.getElementById(id).click(); return [f.root.querySelector('#confirm-msg').textContent, f.root.querySelector('#confirm-ok').textContent]; };

for (const [language, missing, never, reload] of [
  ['en', /This browser does not offer Service Workers at this address \(https is needed\)/, /no Service Workers|cannot be undone|not available/, 'Reload'],
  ['pl', /Ta przeglądarka nie udostępnia Service Workers pod tym adresem \(potrzebne jest https\)/, /brak Service|Przestan|zwalnia miejsce|cofnąć|niedostępne/, 'Przeładuj'],
]) test(`http address (${language}): the question says what the browser does not offer; the result does not block the reload`, async () => {
  const f = await setup(language);
  try {
    f.root.getElementById('btn-hard-reload').click();
    assert.equal(f.root.querySelector('#confirm-ok').textContent, reload, 'also as the first question after opening the card');
    f.root.getElementById('confirm-cancel').click();
    const [text] = ask(f, 'btn-purge-sw');
    assert.match(text, missing); assert.doesNotMatch(text, never);
    f.root.getElementById('confirm-cancel').click();
    f.w.localStorage.setItem('data', 'x'); f.card._stats.localStorage = f.card._readLocalStats();
    const [all] = ask(f, 'btn-purge-all');
    assert.doesNotMatch(all, /Service Work|Cache Storage/, 'only what is there is listed');
    f.root.getElementById('confirm-ok').click();
    await tick();
    assert.equal(f.w.localStorage.getItem('data'), null);
    assert.equal(f.card._actionResult.status, 'success');
    const reloadButton = f.root.getElementById('btn-hard-reload');
    assert.equal(reloadButton.disabled, false);
    for (const id of ['stat-sw', 'stat-cs']) assert.match(f.root.getElementById(id).textContent, language === 'pl' ? /Brak danych/ : /No data/, `${id} after the clean-up`);
    assert.equal(f.root.getElementById('ls-keys').textContent.trim(), language === 'pl' ? 'Brak kluczy do usunięcia.' : 'No keys to remove.');
    assert.doesNotMatch(f.root.querySelector('#purge-result').textContent, /Other stores|Pozostałe magazyny/, 'everything was selected');
    f.w.localStorage.setItem('later', 'x'); f.card._stats.localStorage = f.card._readLocalStats(); f.card._renderLsKeys();
    assert.equal(f.root.querySelectorAll('#ls-keys .key-row').length, 1); assert.equal(f.root.querySelector('.ls-empty'), null);
    f.w.localStorage.clear();
    const [again] = ask(f, 'btn-purge-sw');
    assert.match(again, missing); assert.doesNotMatch(again, never);
    f.root.getElementById('confirm-cancel').click();
    reloadButton.click();
    assert.equal(f.root.querySelector('#confirm-ok').textContent, reload);
  } finally { f.dom.window.close(); }
});

test('an empty store says so, one Service Worker takes the singular, and kept card settings are not counted', async () => {
  const f = await setup('en', { offered: true, workers: 1 });
  try {
    let [text, button] = ask(f, 'btn-purge-sw');
    assert.match(text, /^Unregisters 1 Service Worker of this site\. It stops after the page is reloaded/); assert.equal(button, 'Unregister 1 Service Worker');
    f.root.getElementById('confirm-cancel').click();
    [text, button] = ask(f, 'btn-purge-cs');
    assert.match(text, /^Cache Storage: there is nothing to remove right now\./); assert.equal(button, 'Delete Cache Storage'); assert.doesNotMatch(text, /cannot be undone/);
    f.root.getElementById('confirm-cancel').click();
    f.w.localStorage.clear();
    f.w.localStorage.setItem('purge-cache-tips-v1.0.0', 'dismissed'); f.w.localStorage.setItem('data', 'x');
    f.card._stats.localStorage = f.card._readLocalStats();
    [text, button] = ask(f, 'btn-purge-ls');
    const excluded = f.card._stats.localStorage.count - f.card._stats.localStorage.removable;
    assert.equal(excluded, 1); assert.equal(button, 'Remove 1 key');
    f.root.getElementById('confirm-ok').click(); await tick();
    assert.equal(f.card._actionResult.components[0].removed, 1, 'the question and the result agree');
  } finally { f.dom.window.close(); }
});

test('a browser that throws on Service Workers or Cache Storage leaves the other results intact', async () => {
  const f = await setup('en');
  try {
    // jsdom's Window proxy hides exceptions from own getters; its prototype behaves like a browser.
    Object.defineProperty(Object.getPrototypeOf(f.w), 'caches', { configurable: true, get() { throw new f.w.DOMException('denied', 'SecurityError'); } });
    f.w.localStorage.setItem('data', 'x');
    await f.card._purgeAll();
    const rows = Object.fromEntries(f.card._actionResult.components.map(row => [row.store, row.status]));
    assert.equal(rows.localStorage, 'success'); assert.equal(rows.cacheStorage, 'unconfirmed');
    assert.equal(f.card._actionResult.status, 'partial');
  } finally { f.dom.window.close(); }
});
