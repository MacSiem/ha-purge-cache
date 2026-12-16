'use strict';
// 4.4.0: one version in the file header, the console banner and the CHANGELOG.
// 4.4.1: an unreleased version carries (Unreleased) in both instead of a date.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
test('header, console banner and newest CHANGELOG entry carry the same version',()=>{
  const card=fs.readFileSync('ha-purge-cache.js','utf8');
  const header=card.split('\n')[0].match(/ha-purge-cache v(\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2}|Unreleased)\)/);
  const banner=card.match(/HA-PURGE-CACHE  %c v(\d+\.\d+\.\d+) /);
  const log=fs.readFileSync('CHANGELOG.md','utf8').match(/^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2}|Unreleased)\)/m);
  assert.ok(header&&banner&&log);
  assert.equal(banner[1],header[1]);assert.equal(log[1],header[1]);assert.equal(log[2],header[2]);
  assert.equal(header[1],'4.4.1');
  assert.equal((card.match(/HA-PURGE-CACHE  %c v/g)||[]).length,1,'one banner');
});
