'use strict';
// 4.3.2: log lines use theme-mixed text colours and the picker entry is registered once.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const src = readFileSync(join(__dirname, '../ha-purge-cache.js'), 'utf8');

test('log lines mix the status colour with the theme text colour', () => {
  for (const kind of ['success', 'error']) {
    assert.match(src, new RegExp(`\\.log-${kind} \\{ background: var\\(--bento-${kind}-light\\); color: color-mix\\(in srgb, var\\(--bento-${kind}\\) 55%, var\\(--primary-text-color`));
  }
  assert.match(src, /\.log-info \{ background: var\(--bento-primary-light\); color: color-mix\(in srgb, var\(--bento-primary\) 55%, var\(--primary-text-color/);
});

test('card picker registration is guarded against a second module load', () => {
  assert.match(src, /if \(!window\.customCards\.some\(\(c\) => c && c\.type === 'ha-purge-cache'\)\)/);
});

test('an empty actions log is hidden instead of showing an empty frame', () => {
  assert.match(src, /\.log-section:has\(#action-log:empty\) \{ display: none; \}/);
});
