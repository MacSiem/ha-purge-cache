'use strict';
// 4.4.1 kit fixes (classes found in Device Health 5.4.3 and Energy Optimizer 4.1.2 QA): each test fails on b2080a3.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const { createCardLayoutV1 } = require('../shared/ha-tools-card-layout.js');
const SOURCE = readFileSync(join(__dirname, '..', 'ha-purge-cache.js'), 'utf8');

function fixture(hass) {
  const dom = new JSDOM('', { runScripts: 'dangerously', url: 'http://localhost/' });
  const w = dom.window;
  w.eval(SOURCE);
  const card = w.document.createElement('ha-purge-cache');
  card.setConfig({});
  card.hass = { user: { is_admin: true }, states: {}, ...hass };
  card._collectStats = () => {};
  w.document.body.append(card);
  return { dom, card, root: card.shadowRoot };
}

for (const [language, expected] of [['en', 'No data'], ['pl', 'Brak danych']])
  test(`K1: an unsupported browser API shows "${expected}", never a raw "unavailable"`, () => {
    const f = fixture({ language });
    try {
      f.card._stats = { localStorage: { count: 0, sizeKB: '0' }, serviceWorkers: { unavailable: true }, cacheStorage: { unavailable: true } };
      f.card._updateDisplay();
      assert.equal(f.root.querySelector('#stat-sw [data-locale-text]').textContent, expected);
      assert.doesNotMatch(f.root.querySelector('#stat-sw').textContent, /unavailable|niedostępne/);
    } finally { f.dom.window.close(); }
  });

test('K2: log times follow the Home Assistant clock: "9:00:05 PM" on 12 hours, "09:00:05" on 24 hours', () => {
  const at = new Date(2026, 0, 1, 21, 0, 5), morning = new Date(2026, 0, 1, 9, 0, 5);
  for (const [language, time_format, date, expected] of [
    ['en', '12', at, /^9:00:05\sPM$/u], ['en', '24', morning, /^09:00:05$/], ['en', 'language', at, /^9:00:05\sPM$/u], ['pl', 'language', morning, /^09:00:05$/], ['pl', '12', at, /^9:00:05\s?PM$/iu]]) {
    const f = fixture({ language, locale: { language, time_format } });
    try { assert.match(f.card._logTime(date), expected, `${language} ${time_format}`); } finally { f.dom.window.close(); }
  }
  assert.doesNotMatch(SOURCE, /toLocaleTimeString\(this\._lang === 'pl' \? 'pl-PL' : 'en-US'\)/);
});

test('K5: a button or tile name that is cut off has the full name in its title', () => {
  const layout = createCardLayoutV1();
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  for (const variant of ['button', 'tile']) {
    const html = layout.renderSummary({ variant }, { icon: 'mdi:broom', name: 'Pamięć "Tablet"', value: '1 MB', state: 'idle', actions: [] }, esc);
    assert.match(html, /<span class="hat-l-name" title="Pamięć &quot;Tablet&quot;">/, variant);
  }
  assert.ok(SOURCE.includes('<span class="hat-l-name" title="${esc(name)}">'));
});
