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
        assert.equal(f.$('confirm-ok').getAttribute('aria-disabled'), 'true');
        const press = new f.w.MouseEvent('mousedown', { bubbles: true, cancelable: true });
        f.$('confirm-msg').dispatchEvent(press); assert.equal(press.defaultPrevented, true, 'focus stays on Cancel');
        assert.equal(f.card.shadowRoot.activeElement.id, 'confirm-cancel');
        await new Promise(resolve => setTimeout(resolve, 1050));
        f.$('confirm-ok').click(); await tick();
        assert.equal(f.w.localStorage.getItem('hassTokens'), null, 'confirmed after reading the new question');
        assert.equal(f.open(), false);
        await new Promise(resolve => setTimeout(resolve, 650)); // the next question is not part of a click series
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
    assert.equal(f.$('confirm-ok').hasAttribute('aria-disabled'), false); assert.doesNotMatch(f.text(), /^New data/);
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

test('confirming while Cache Storage is still being read runs the action after that read', async () => {
  for (const id of ['btn-purge-cs', 'btn-purge-caches', 'btn-purge-all']) {
    const f = await setup('en');
    try {
      f.cacheNames.push('app', 'map'); f.w.localStorage.setItem('data', 'y');
      let release; const order = [];
      f.w.caches.open = name => new Promise(resolve => { order.push('open ' + name); release = () => resolve({ keys: async () => [1] }); });
      const remove = f.w.caches.delete; f.w.caches.delete = name => { order.push('delete ' + name); return remove(name); };
      f.$(id).click(); await tick();
      assert.deepEqual(order, ['open app']);
      f.$('confirm-ok').click(); await tick();
      assert.equal(f.open(), false); assert.deepEqual(order, ['open app'], 'nothing is deleted while a cache is being opened');
      release(); await tick();
      assert.deepEqual(f.cacheNames, []); assert.equal(f.w.localStorage.getItem('data'), id === 'btn-purge-all' ? null : 'y');
      assert.ok(f.$('purge-result').textContent.length > 20, 'the result is shown');
    } finally { f.dom.window.close(); }
  }
});

test('a question opens while Cache Storage is still being read', async () => {
  const f = await setup('en');
  try {
    f.cacheNames.push('app');
    f.w.caches.open = () => new Promise(() => {});
    f.$('btn-purge-cs').click(); await tick(); f.$('confirm-cancel').click();
    f.$('btn-purge-ls').click(); assert.equal(f.open(), true);
  } finally { f.dom.window.close(); }
});

test('clicking the text of an open question keeps the keyboard inside it', async () => {
  const f = await setup('en');
  try {
    f.$('btn-purge-ls').focus(); f.$('btn-purge-ls').click();
    assert.equal(f.$('confirm-overlay').getAttribute('tabindex'), '-1');
    const press = new f.w.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    f.$('confirm-msg').dispatchEvent(press); assert.equal(press.defaultPrevented, false, 'the text can be selected');
    f.$('confirm-overlay').focus();
    f.$('confirm-overlay').dispatchEvent(new f.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(f.open(), false); assert.equal(f.card.shadowRoot.activeElement.id, 'btn-purge-ls');
  } finally { f.dom.window.close(); }
});

test('the login warning reads correctly for one key and for many', async () => {
  const f = await setup('pl');
  try {
    f.w.localStorage.clear(); f.w.localStorage.setItem('hassTokens', '{}');
    f.$('btn-purge-ls').click();
    assert.match(f.$('confirm-msg').textContent, /Usunie 1 klucz z localStorage[^]*Znika też logowanie do Home Assistant/);
    assert.doesNotMatch(f.$('confirm-msg').textContent, /Razem z nimi/);
  } finally { f.dom.window.close(); }
});

// A pointer click. jsdom counts timeStamp from another zero than performance.now(); browsers use the same one.
const pointer = f => (id, x = 100, y = 100) => {
  const event = new f.w.MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1, clientX: x, clientY: y });
  Object.defineProperty(event, 'timeStamp', { value: f.w.performance.now() });
  f.$(id).dispatchEvent(event);
};

test('a double click that opens a question does not confirm it', async () => {
  const f = await setup('en');
  const tap = pointer(f), wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    f.w.localStorage.setItem('data', 'x');
    for (const opener of ['btn-purge-all', 'btn-purge-ls']) {
      tap(opener); assert.equal(f.open(), true);
      await wait(150); tap('confirm-ok', 110, 95); await tick();
      assert.equal(f.w.localStorage.getItem('data'), 'x', opener); assert.equal(f.open(), true);
      f.$('confirm-overlay').dispatchEvent(new f.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.equal(f.open(), false);
    }
    const key = [...f.card.shadowRoot.querySelectorAll('button[data-key]')].find(b => b.dataset.key === 'data'); key.id = 'one-key';
    tap('one-key'); assert.equal(f.open(), true); tap('confirm-ok'); await tick();
    assert.equal(f.w.localStorage.getItem('data'), 'x', 'one key');
    tap('confirm-cancel', 200, 200); assert.equal(f.open(), false, 'a click elsewhere works at once');
    tap('btn-purge-ls'); tap('confirm-ok', 100, 160); await tick();
    assert.equal(f.w.localStorage.getItem('data'), null, 'a deliberate click elsewhere confirms at once');
  } finally { f.dom.window.close(); }
});

test('the second press of a double click leaves the focus on Cancel', async () => {
  const f = await setup('en');
  const tap = pointer(f);
  const press = (id, x, y) => {
    const event = new f.w.MouseEvent('mousedown', { bubbles: true, cancelable: true, composed: true, detail: 2, clientX: x, clientY: y });
    Object.defineProperty(event, 'timeStamp', { value: f.w.performance.now() });
    f.$(id).dispatchEvent(event); return event.defaultPrevented;
  };
  try {
    tap('btn-purge-all'); assert.equal(f.open(), true);
    assert.equal(f.card.shadowRoot.activeElement?.id, 'confirm-cancel');
    assert.equal(press('confirm-overlay', 105, 100), true, 'same place: the focus stays');
    assert.equal(press('confirm-overlay', 200, 200), false, 'elsewhere: a normal press');
  } finally { f.dom.window.close(); }
});

test('a series of quick clicks on confirm presses nothing else', async () => {
  const f = await setup('en');
  const tap = pointer(f);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    f.w.localStorage.setItem('data', 'x'); f.w.sessionStorage.setItem('form', 'y');
    f.$('btn-purge-ls').click(); tap('confirm-ok'); await tick();
    assert.equal(f.w.localStorage.getItem('data'), null);
    // The series lasts longer than any fixed pause: each click is less than a second after the one before.
    for (const gap of [150, 700, 700, 700]) { await wait(gap); tap('btn-purge-ss', 104, 98); assert.equal(f.open(), false, 'no question opens under the finger'); }
    await wait(1050);
    tap('btn-purge-ss'); assert.equal(f.open(), true, 'the same place works again after a pause');
    tap('confirm-ok', 300, 300); await tick();
    assert.equal(f.w.sessionStorage.getItem('form'), null);
    f.w.sessionStorage.setItem('form', 'z');
    tap('btn-purge-ss', 100, 200); assert.equal(f.open(), true, 'a click elsewhere works at once');
    tap('confirm-ok', 300, 300); await tick(); f.w.sessionStorage.setItem('form', 'k');
    f.$('btn-purge-ss').click(); assert.equal(f.open(), true, 'the keyboard is not affected');
  } finally { f.dom.window.close(); }
});

test('a series of clicks that goes on during a slow clean-up presses nothing when it ends', async () => {
  const f = await setup('en');
  const tap = pointer(f);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    f.cacheNames.push('app'); f.w.sessionStorage.setItem('form', 'y');
    const remove = f.w.caches.delete.bind(f.w.caches);
    f.w.caches.delete = async name => { await wait(1300); return remove(name); };
    f.$('btn-purge-cs').click(); await wait(20); tap('confirm-ok'); await tick();
    assert.equal(f.$('btn-purge-ss').disabled, true, 'no click event reaches the card while buttons are disabled');
    for (let i = 0; i < 300 && f.$('btn-purge-ss').disabled; i++) await wait(10);
    assert.equal(f.$('btn-purge-ss').disabled, false);
    tap('btn-purge-ss'); assert.equal(f.open(), false); await wait(300); tap('btn-purge-ss'); assert.equal(f.open(), false);
    await wait(1050); tap('btn-purge-ss'); assert.equal(f.open(), true);
    assert.equal(f.w.sessionStorage.getItem('form'), 'y');
  } finally { f.dom.window.close(); }
});

test('clicks during the pause of a question asked again keep the pause going', async () => {
  const f = await setup('en');
  try {
    f.w.sessionStorage.clear(); f.$('btn-purge-ss').click();
    f.w.sessionStorage.setItem('form', 'y');
    for (let i = 0; i < 5; i++) { f.$('confirm-ok').click(); await new Promise(resolve => setTimeout(resolve, 400)); }
    assert.equal(f.w.sessionStorage.getItem('form'), 'y'); assert.equal(f.open(), true);
    await new Promise(resolve => setTimeout(resolve, 1050));
    f.$('confirm-ok').click(); await tick();
    assert.equal(f.w.sessionStorage.getItem('form'), null);
  } finally { f.dom.window.close(); }
});
