'use strict';
// 4.4.1: every irreversible clean-up asks first with a summary in words (what
// is removed with counts, what is not affected, that it cannot be undone), the
// confirm button names the action, a double tap runs it once and Cancel leaves
// everything as it was. Synthetic browser stores only.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const source = readFileSync(join(__dirname, '..', 'ha-purge-cache.js'), 'utf8');
const tick = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };

async function setup({ language = 'en', admin = true, entries = 1240 } = {}) {
  const dom = new JSDOM('', { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.eval(source);
  // Two caches with 1,240 entries in total and two Service Workers.
  const live = new Map([['synthetic-a', entries - 40], ['synthetic-b', 40]]);
  const calls = { cacheDelete: 0, unregister: 0 };
  w.caches = {
    keys: async () => [...live.keys()],
    open: async name => ({ keys: async () => Array.from({ length: live.get(name) || 0 }, (_, i) => i) }),
    delete: async name => { calls.cacheDelete++; return live.delete(name); },
  };
  const regs = new Set([1, 2].map(id => ({ id, unregister: async () => { calls.unregister++; regs.delete(regs_[id]); return true; } })));
  const regs_ = Object.fromEntries([...regs].map(reg => [reg.id, reg]));
  Object.defineProperty(w.navigator, 'serviceWorker', { value: { getRegistrations: async () => [...regs] }, configurable: true });
  for (let i = 0; i < 12; i++) w.localStorage.setItem(`synthetic-key-${i}`, 'x'.repeat(100));
  w.sessionStorage.setItem('synthetic-session', 'y');
  const card = w.document.createElement('ha-purge-cache');
  card.hass = { language, user: { id: admin ? 'a' : 'm', is_admin: admin, is_active: true }, connection: { connected: true }, config: {}, states: {} };
  w.document.body.append(card);
  await card._collectStats();
  return { dom, w, card, root: card.shadowRoot, live, regs, calls };
}

const message = root => root.querySelector('#confirm-msg').textContent;
const okLabel = root => root.querySelector('#confirm-ok').textContent;
const open = root => root.querySelector('#confirm-overlay').style.display === 'flex';

test('every irreversible action asks first; the summary names what goes, what stays and that it cannot be undone', async () => {
  const f = await setup();
  try {
    const cases = [
      ['btn-purge-ls', /^Removes 12 keys from localStorage in this browser \(about [\d.]+\sKB\)\./, /Not affected: sessionStorage, Service Workers, Cache Storage/, 'Remove 12 keys'],
      ['btn-purge-ss', /^Removes 1 key of this session's data/, /Not affected: your login normally stays/, 'Remove 1 key'],
      ['btn-purge-sw', /^Unregisters 2 Service Workers of this site\./, /Not affected: your login, localStorage, sessionStorage/, 'Unregister 2 Service Workers'],
      ['btn-purge-cs', /^Removes 1,240 entries in 2 caches of Cache Storage\./, /Not affected: your login, localStorage, sessionStorage, Service Workers/, 'Remove 1,240 entries'],
      ['btn-purge-caches', /^Unregisters 2 Service Workers and removes 1,240 entries in 2 caches of Cache Storage\./, /Not affected: your login, localStorage, sessionStorage, HA Tools data/, 'Clear caches only'],
      ['btn-purge-all', /^Removes everything this site keeps in this browser: 12 keys from localStorage .*, 1 key from sessionStorage, 2 Service Workers and 1,240 entries in 2 caches of Cache Storage\./, /Not affected: data stored in Home Assistant itself/, 'Clear everything'],
    ];
    for (const [id, what, keep, label] of cases) {
      f.root.getElementById(id).click();
      assert.ok(open(f.root), `${id}: asks first`);
      assert.match(message(f.root), what, id);
      assert.match(message(f.root), keep, id);
      assert.match(message(f.root), /This cannot be undone\.$/, id);
      assert.equal(okLabel(f.root), label, id);
      f.root.getElementById('confirm-cancel').click();
      assert.equal(okLabel(f.root), 'Confirm', `${id}: the label resets on cancel`);
    }
    for (let i = 0; i < 12; i++) assert.equal(f.w.localStorage.getItem(`synthetic-key-${i}`), 'x'.repeat(100));
    assert.equal(f.w.sessionStorage.getItem('synthetic-session'), 'y');
    assert.deepEqual([f.live.size, f.regs.size, f.calls.cacheDelete, f.calls.unregister], [2, 2, 0, 0], 'Cancel removed nothing');
  } finally { f.dom.window.close(); }
});

test('Polish: grouped numbers, plural forms and a button that names the action', async () => {
  const f = await setup({ language: 'pl-PL' });
  try {
    f.root.getElementById('btn-purge-cs').click();
    assert.match(message(f.root), /^Usunie 1\s240 wpisów w 2 cache \(Cache Storage\)\./);
    assert.match(message(f.root), /Bez zmian: logowanie, localStorage, sessionStorage, Service Workers i dane w Home Assistant\./);
    assert.match(message(f.root), /Tego nie można cofnąć\.$/);
    assert.match(okLabel(f.root), /^Usuń 1\s240 wpisów$/);
    f.root.getElementById('confirm-cancel').click();
    f.root.getElementById('btn-purge-ls').click();
    assert.equal(okLabel(f.root), 'Usuń 12 kluczy');
    f.root.getElementById('confirm-cancel').click();
    f.root.getElementById('btn-purge-sw').click();
    assert.equal(okLabel(f.root), 'Wyrejestruj 2 Service Workery');
  } finally { f.dom.window.close(); }
});

test('a language change while asking translates the summary and the button without running anything', async () => {
  const f = await setup();
  try {
    f.root.getElementById('btn-purge-cs').click();
    f.card.hass = { ...f.card._hass, language: 'pl' };
    assert.match(message(f.root), /^Usunie 1\s240 wpisów/);
    assert.match(okLabel(f.root), /^Usuń 1\s240 wpisów$/);
    assert.equal(f.calls.cacheDelete, 0);
  } finally { f.dom.window.close(); }
});

test('a double tap on the confirm button runs the clean-up once', async () => {
  const f = await setup();
  try {
    f.root.getElementById('btn-purge-cs').click();
    const ok = f.root.getElementById('confirm-ok');
    ok.click();
    ok.click();
    f.root.getElementById('btn-purge-cs').click();
    ok.click();
    await tick();
    assert.equal(f.calls.cacheDelete, 2, 'each of the two caches deleted once');
    assert.equal(f.live.size, 0);
  } finally { f.dom.window.close(); }
});

test('Cancel and Escape return focus to the button and leave every store as it was', async () => {
  const f = await setup();
  try {
    const before = JSON.stringify(f.card._stats);
    const trigger = f.root.getElementById('btn-purge-all');
    trigger.focus();
    trigger.click();
    f.root.getElementById('confirm-cancel').click();
    assert.equal(open(f.root), false);
    assert.equal(f.root.activeElement, trigger);
    trigger.click();
    f.root.getElementById('confirm-overlay').dispatchEvent(new f.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(open(f.root), false);
    await f.card._collectStats();
    assert.equal(JSON.stringify(f.card._stats), before);
    assert.equal(f.card._actionResult, null);
    assert.deepEqual([f.calls.cacheDelete, f.calls.unregister], [0, 0]);
  } finally { f.dom.window.close(); }
});

test('a single localStorage key asks with its name and removes only that key', async () => {
  const f = await setup();
  try {
    f.root.querySelector('[data-key="synthetic-key-3"]').click();
    assert.match(message(f.root), /^Removes the key “synthetic-key-3” from localStorage\./);
    assert.match(message(f.root), /Not affected: the other keys/);
    assert.equal(okLabel(f.root), 'Remove key');
    f.root.getElementById('confirm-ok').click();
    await tick();
    assert.equal(f.w.localStorage.getItem('synthetic-key-3'), null);
    assert.equal(f.w.localStorage.getItem('synthetic-key-4'), 'x'.repeat(100));
  } finally { f.dom.window.close(); }
});

test('unknown counts are said plainly instead of a number', async () => {
  const f = await setup();
  try {
    f.card._stats = {};
    f.root.getElementById('btn-purge-cs').click();
    assert.match(message(f.root), /^Removes all of Cache Storage\./);
    assert.equal(okLabel(f.root), 'Delete Cache Storage');
  } finally { f.dom.window.close(); }
});

test('household members use the card on their own browser: actions stay enabled (H0)', async () => {
  const f = await setup({ admin: false });
  try {
    for (const id of ['btn-purge-ls', 'btn-purge-ss', 'btn-purge-sw', 'btn-purge-cs', 'btn-purge-caches', 'btn-purge-all']) {
      assert.equal(f.root.getElementById(id).disabled, false, id);
    }
    f.root.getElementById('btn-purge-ls').click();
    assert.ok(open(f.root), 'the same confirmation');
  } finally { f.dom.window.close(); }
});
