'use strict';
// S2 (ha-tools-shared): the card layout module embedded in ha-purge-cache.js must be
// byte-equal to the reviewed shared/ source; CI runs the same check.
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');

test('vendored shared blocks match shared/ sources and provenance (sync_shared --check)',()=>{
  const out=execFileSync('python3',['scripts/sync_shared.py','--check'],{encoding:'utf8'});
  assert.match(out,/match/);
});

test('CI runs the vendored-module check',()=>{
  assert.match(fs.readFileSync('.github/workflows/validate.yml','utf8'),/sync_shared\.py --check/);
});
