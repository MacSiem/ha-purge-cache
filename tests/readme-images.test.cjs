'use strict';
// 4.4.0: every image the README shows exists, stays small, and the size captures
// match their provenance record.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
test('README images exist and are under 300 KB',()=>{
  const readme=fs.readFileSync('README.md','utf8');
  const images=[...readme.matchAll(/!\[[^\]]*\]\(([^)]+\.png)\)/g)].map(m=>m[1]);
  assert.ok(images.includes('docs/screenshots/card-sizes-4.4-dark-390.png'));
  for(const image of images){assert.ok(fs.existsSync(image),image);assert.ok(fs.statSync(image).size<300*1024,image);}
});
test('size captures match their provenance',()=>{
  const record=JSON.parse(fs.readFileSync('docs/screenshots/card-sizes-4.4-provenance.json','utf8'));
  assert.equal(record.synthetic,true);assert.equal(record.version,'4.4.0');
  for(const item of record.images)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(item.image)).digest('hex'),item.sha256);
});
