'use strict';
// 4.4.0: the editor sets the card size, its look and tap actions on Home Assistant's
// ha-form (shared card layout schema) and keeps the YAML minimal.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');

function env(config={type:'custom:ha-purge-cache'},language='en'){
  const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'https://local.invalid/',pretendToBeVisual:true,virtualConsole:new VirtualConsole()});
  dom.window.eval(fs.readFileSync('ha-purge-cache.js','utf8'));
  const editor=dom.window.document.createElement('ha-purge-cache-editor');
  editor.hass={language,locale:{language},states:{}};
  editor.setConfig(config);dom.window.document.body.append(editor);
  const events=[];editor.addEventListener('config-changed',e=>events.push(e.detail.config));
  const form=()=>editor.shadowRoot.querySelector('ha-form[data-pc-layout-form]');
  const pick=value=>form().dispatchEvent(new dom.window.CustomEvent('value-changed',{detail:{value}}));
  return {dom,editor,events,form,pick,last:()=>events.at(-1),close(){dom.window.close();}};
}

test('the size field is on ha-form; full shows only the size, small sizes add appearance and tap actions',()=>{
  const e=env();try{
    const names=()=>Array.from(e.form().schema,item=>item.name);
    assert.deepEqual(names(),['variant']);
    assert.equal(e.form().data.variant,'full');
    e.pick({...e.form().data,variant:'button'});
    assert.equal(e.last().variant,'button');
    assert.deepEqual(names(),['variant','appearance_group','interactions_group']);
    const interactions=Array.from(e.form().schema.find(item=>item.name==='interactions_group').schema,f=>f.name);
    assert.ok(interactions.includes('hold_action'),'button offers hold and double tap');
  }finally{e.close();}
});

test('choosing Full removes variant; existing keys are kept; an invalid value shows a message and dispatches nothing',()=>{
  const e=env({type:'custom:ha-purge-cache',variant:'tile',show_help:false,inspect_cache_entries:false});try{
    e.pick({...e.form().data,variant:'full'});
    assert.equal('variant' in e.last(),false);
    assert.equal(e.last().show_help,false);assert.equal(e.last().inspect_cache_entries,false);
    const count=e.events.length;
    e.pick({...e.form().data,variant:'tile',appearance:'round'});
    assert.equal(e.events.length,count);
    assert.match(e.editor.shadowRoot.querySelector('[data-pc-layout-error]').textContent,/appearance/);
  }finally{e.close();}
});

test('labels follow the Home Assistant language',()=>{
  const e=env({type:'custom:ha-purge-cache'},'pl');try{
    assert.equal(e.form().computeLabel({name:'variant'}),'Rozmiar karty');
  }finally{e.close();}
});
