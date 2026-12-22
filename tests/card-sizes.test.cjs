'use strict';
// 4.4.0 (DB1 plan: "Purge Cache: variant"; KONTRAKT: shared card layout 1.0.3 for
// HACS plugin cards; K1 small sizes work right after install; no flicker).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {JSDOM,VirtualConsole}=require('jsdom');
const SOURCE=fs.readFileSync('ha-purge-cache.js','utf8');
const wait=(ms=20)=>new Promise(r=>setTimeout(r,ms));

function env({caches=['workbox-precache','ha-tools'],workers=1,opens}={}){
  const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(String(e?.message||e)));
  const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'https://local.invalid/lovelace/0',pretendToBeVisual:true,virtualConsole:vc});
  const w=dom.window;
  if(w.HTMLDialogElement&&!w.HTMLDialogElement.prototype.showModal)w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  if(w.HTMLDialogElement&&!w.HTMLDialogElement.prototype.close)w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.matchMedia=()=>({matches:false});
  const counter={opens:0,keys:0,regs:0};
  w.caches={keys:async()=>{counter.keys++;return [...caches];},open:async()=>{counter.opens++;return {keys:async()=>[]};},delete:async()=>true};
  Object.defineProperty(w.navigator,'serviceWorker',{configurable:true,value:{getRegistrations:async()=>{counter.regs++;return Array.from({length:workers},()=>({unregister:async()=>true}));}}});
  w.localStorage.setItem('synthetic-a','1');w.localStorage.setItem('synthetic-b','2');
  w.eval(SOURCE);
  const connection={connected:true,addEventListener(){},removeEventListener(){}};
  const hass=(extra={})=>({language:'en',locale:{language:'en'},config:{time_zone:'UTC',version:'2026.12.0'},themes:{darkMode:false},user:{id:'u1',is_admin:false},connection,states:{},...extra});
  const make=(config,{order='hass-first',h=hass()}={})=>{
    const card=w.document.createElement('ha-purge-cache');card.setConfig(config);
    if(order==='hass-first'){card.hass=h;w.document.body.append(card);}else{w.document.body.append(card);card.hass=h;}
    return card;
  };
  return {dom,w,errors,hass,make,counter,close(){dom.window.close();}};
}
const text=card=>card.shadowRoot.textContent.replace(/\s+/g,' ').trim();

test('without variant the card and its grid are exactly the full Purge Cache of 4.3.2',async()=>{
  const e=env();try{
    const card=e.make({});
    assert.deepEqual({...card.getGridOptions()},{columns:12,min_columns:6},'content-driven height, no rows');
    assert.equal(card.getCardSize(),6);
    assert.ok(card.shadowRoot.querySelector('#btn-purge-caches'));
    assert.equal(card.shadowRoot.querySelector('.hat-l'),null);
    assert.equal(card.shadowRoot.querySelector('.card-title').hidden,false,'title shown outside the dialog');
    const full=e.make({variant:'full'});
    assert.deepEqual({...full.getGridOptions()},{columns:12,min_columns:6});
    assert.ok(full.shadowRoot.querySelector('#btn-purge-all'));
    await wait();assert.deepEqual(e.errors,[]);
  }finally{e.close();}
});

for(const variant of ['button','tile','compact']){
  for(const order of ['hass-first','connect-first']){
    test(`${variant} renders a summary in either order (K1, ${order})`,async()=>{
      const e=env();try{
        const card=e.make({variant},{order});
        assert.ok(card.shadowRoot.querySelector('[data-hat-open]'),'small surface rendered at once');
        assert.equal(card.shadowRoot.querySelector('.hat-l').dataset.variant,variant);
        assert.match(text(card),/Purge Cache/);
        await wait();
        assert.match(text(card),/2 caches/);
        const secondary=card.shadowRoot.querySelector(variant==='compact'?'.hat-l-summary':'.hat-l-secondary').textContent;
        assert.match(secondary,/localStorage 2 keys/);assert.match(secondary,/Service Workers 1/);
        assert.equal(card.shadowRoot.querySelector('.hat-l').dataset.state,'ok');
        assert.equal(card.shadowRoot.querySelector('.action-btn'),null,'no purge buttons on the small card');
        assert.equal(card.getGridOptions().columns,variant==='compact'?12:6);
        assert.equal(card.getCardSize(),variant==='compact'?3:1);
        assert.deepEqual(e.errors,[]);
      }finally{e.close();}
    });
  }
}

test('a small card renders before Home Assistant connects and after being moved',async()=>{
  const e=env();try{
    const card=e.w.document.createElement('ha-purge-cache');card.setConfig({variant:'tile'});e.w.document.body.append(card);
    assert.match(text(card),/Purge Cache/);assert.match(text(card),/—/);
    assert.equal(card.shadowRoot.querySelector('.hat-l').dataset.state,'idle','not read yet: idle');
    card.hass=e.hass();card.remove();e.w.document.body.append(card);await wait();
    assert.match(text(card),/2 caches/);
  }finally{e.close();}
});

test('the small card never opens a cache and never polls',async()=>{
  const e=env();try{
    let intervals=0;e.w.setInterval=()=>{intervals++;return 1;};
    const card=e.make({variant:'compact',inspect_cache_entries:true});await wait();
    for(let i=0;i<50;i++)card.hass=e.hass({states:{[`sensor.s${i}`]:{}}});
    await wait(60);
    assert.equal(e.counter.opens,0,'Cache Storage is counted with keys() only');
    assert.equal(intervals,0);
    const reads=e.counter.keys;
    e.w.dispatchEvent(new e.w.Event('focus'));await wait();
    assert.equal(e.counter.keys,reads+1,'focus refreshes the counts once');
  }finally{e.close();}
});

test('Polish summary uses the localized name and units',async()=>{
  const e=env();try{
    const card=e.make({variant:'button'},{h:e.hass({language:'pl',locale:{language:'pl'}})});await wait();
    assert.match(text(card),/Wyczyść Cache/);assert.match(text(card),/2 cache(?!')/);assert.match(text(card),/localStorage 2 klucze/);
    for(let i=0;i<3;i++)e.w.localStorage.setItem('synthetic-p'+i,'1');e.w.dispatchEvent(new e.w.StorageEvent('storage'));await wait();
    assert.match(text(card),/localStorage 5 kluczy/);
  }finally{e.close();}
});

test('English singular for one cache and one key',async()=>{
  const e=env({caches:['only']});try{
    e.w.localStorage.removeItem('synthetic-b');
    const card=e.make({variant:'tile'});await wait();
    assert.match(text(card),/1 cache(?!s)/);assert.match(text(card),/localStorage 1 key(?!s)/);
  }finally{e.close();}
});

test('count changes update text in place: the icon element and focus stay (no flicker)',async()=>{
  const e=env();try{
    const card=e.make({variant:'tile'});
    const icon=card.shadowRoot.querySelector('ha-icon'),main=card.shadowRoot.querySelector('[data-hat-open]');main.focus();
    await wait();
    assert.equal(card.shadowRoot.querySelector('ha-icon'),icon,'first read: nothing re-created');
    e.w.localStorage.setItem('synthetic-c','3');e.w.dispatchEvent(new e.w.StorageEvent('storage'));await wait();
    assert.equal(card.shadowRoot.querySelector('ha-icon'),icon,'new count: icon kept');
    assert.match(card.shadowRoot.querySelector('.hat-l-secondary').textContent,/localStorage 3 keys/);
    assert.match(card.shadowRoot.querySelector('[data-hat-open]').getAttribute('aria-label'),/localStorage 3 keys/);
    assert.equal(card.shadowRoot.activeElement,main);
  }finally{e.close();}
});

test('tap opens the full card in a dialog with the same settings, its own title hidden and live hass',async()=>{
  const e=env();try{
    const card=e.make({variant:'button',name:'Cache',show_help:false,inspect_cache_entries:false});
    card.shadowRoot.querySelector('[data-hat-open]').click();await wait();
    const dialog=card._fullDialog;
    assert.ok(dialog&&dialog.isConnected,'dialog mounted');
    const full=dialog.card;
    assert.equal(full.localName,'ha-purge-cache');
    const cfg=full._rawConfig;
    assert.equal(cfg.variant,'full');assert.equal(cfg.show_title,false);assert.equal(cfg.show_help,false);assert.equal(cfg.inspect_cache_entries,false);
    assert.equal(cfg.name,undefined,'small-card keys are not passed on');
    assert.ok(full.shadowRoot.querySelector('#btn-purge-caches'),'full Purge Cache inside the dialog');
    assert.equal(full.shadowRoot.querySelector('.card-title').hidden,true,'title shown once, by the dialog');
    assert.equal(dialog.shadowRoot.querySelector('h2').textContent,'Cache','dialog titled after the small card');
    const next=e.hass({states:{'sensor.z':{}}});
    card.hass=next;assert.equal(full._hass,next,'hass forwarded to the full card');
    // A clean-up in the dialog changes the counts: closing the dialog reads them again.
    e.w.caches.keys=async()=>[];
    dialog.close();await wait();
    assert.match(card.shadowRoot.querySelector('.hat-l-value').textContent,/^0 caches$/);
  }finally{e.close();}
});

test('tap target more-info and navigate fire Home Assistant events; invalid new keys throw, old keys stay lenient',async()=>{
  const e=env();try{
    const card=e.make({variant:'tile',tap_target:'more-info',tap_entity:'sensor.a'});
    let detail=null;card.addEventListener('hass-more-info',ev=>{detail=ev.detail;});
    card.shadowRoot.querySelector('[data-hat-open]').click();
    assert.deepEqual({...detail},{entityId:'sensor.a'});
    const nav=e.make({variant:'tile',tap_target:'navigate',navigation_path:'/lovelace/1'});
    nav.shadowRoot.querySelector('[data-hat-open]').click();
    assert.equal(e.w.location.pathname,'/lovelace/1');
    const fresh=e.w.document.createElement('ha-purge-cache');
    assert.throws(()=>fresh.setConfig({variant:'huge'}),/variant/);
    assert.throws(()=>fresh.setConfig({variant:'tile',appearance:'round'}),/appearance/);
    assert.doesNotThrow(()=>fresh.setConfig({show_help:'no',show_support:1,show_tips:'x',inspect_cache_entries:'x',title:'Old'}));
    await wait();
  }finally{e.close();}
});

test('switching size: small to full renders Purge Cache with counts, full to small removes it',async()=>{
  const e=env();try{
    const card=e.make({variant:'tile'});await wait();
    card.setConfig({});await wait();
    assert.ok(card.shadowRoot.querySelector('#btn-purge-caches'),'full card after clearing the size');
    assert.equal(card.shadowRoot.querySelector('.hat-l'),null);
    assert.match(card.shadowRoot.querySelector('#stat-cs').textContent,/2/);
    card.setConfig({variant:'compact'});
    assert.ok(card.shadowRoot.querySelector('.hat-l'));
    assert.equal(card.shadowRoot.querySelector('#btn-purge-caches'),null);
    await wait();assert.deepEqual(e.errors,[]);
  }finally{e.close();}
});

test('legacy compact: true without variant keeps the full card and grid; only variant: compact gives the compact size',async()=>{
  const e=env();try{
    const legacy=e.make({compact:true});
    assert.equal(legacy.shadowRoot.querySelector('.hat-l'),null);
    assert.ok(legacy.shadowRoot.querySelector('#btn-purge-caches'),'full card as before 4.4.0');
    assert.deepEqual({...legacy.getGridOptions()},{columns:12,min_columns:6});
    assert.equal(legacy.getCardSize(),6);
    const compact=e.make({variant:'compact'});
    assert.equal(compact.shadowRoot.querySelector('.hat-l').dataset.variant,'compact');
    assert.equal(compact.getGridOptions().rows,'auto');
    const tile=e.make({variant:'tile',compact:true});
    assert.equal(tile.shadowRoot.querySelector('.hat-l').dataset.variant,'tile','an explicit size wins');
    await wait();
  }finally{e.close();}
});

test('vendored card layout is the canonical 1.0.3 module, once, inside the closure, without a VERSION constant',()=>{
  const raw=fs.readFileSync('shared/ha-tools-card-layout.js');
  // d057bff plus the full name in the title of a cut-off button/tile name (Energy Optimizer 4.1.2 copy; goes to ha-tools-shared 1.0.4).
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'45e4c96468c05c4225e7baae58ec27b3c5b5a34ce98ee563c569f4849acfed14');
  assert.match(SOURCE,/\/\/ Provenance: ha-tools-shared shared\/ha-tools-card-layout\.js 1\.0\.3 SHA256 45e4c96468c05c4225e7baae58ec27b3c5b5a34ce98ee563c569f4849acfed14\n\/\/ BEGIN VENDORED ha-tools-card-layout\.js\n/);
  assert.equal(SOURCE.split('function createCardLayoutV1(').length,2);
  assert.doesNotMatch(SOURCE,/const VERSION\s*=\s*['"]\d+\.\d+\.\d+/);
  const e=env();try{assert.equal(typeof e.w.createCardLayoutV1,'undefined');}finally{e.close();}
});

test('customCards links the documentation',()=>{
  const e=env();try{
    const entry=e.w.customCards.find(c=>c.type==='ha-purge-cache');
    assert.equal(entry.documentationURL,'https://github.com/MacSiem/ha-purge-cache');
  }finally{e.close();}
});
