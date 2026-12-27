import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function moduleUrl(file) {
  const source = readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {
    compilerOptions:{module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022},
  });
  const code = outputText.replace(/from '\.\/(\w+)'/g, (_, name) => "from '" + moduleUrl(name) + "'");
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
const {assetTopics,publicEntries,searchEntry,sharedSource,visibleTopics} = await import(moduleUrl('acrossGyms'));
const graphic = (id,display_name,element_type='contact',is_public=true)=>({
  id, display_name, element_type, is_public, svg_data:'/brand-elements/AAA/AAA_contact-phone.svg',
});
const records = [
  {id:'a',code:'AAA',name:'First Gym',elements:[
    graphic('1','Phone'), graphic('2','Phone '), graphic('3','Email'), graphic('4','Wave · Email','divider'),
    graphic('5','Private','icon',false),graphic('6','Open Gym Fun','shape'),
  ]},
  {id:'b',code:'BBB',name:'Second Gym',elements:[graphic('7','PHONE'),graphic('8','Email')]},
  {id:'c',code:'CCC',name:'Third Gym',elements:[]},
];
const entries=publicEntries(records);
const topics=assetTopics(entries);
test('shows only public originals, preserves multiple versions and counts each gym once',()=>{
  assert.equal(entries.length,7);
  assert.equal(topics.length,4);
  assert.equal(topics.find(t=>t.label==='Phone').coverage,2);
  assert.deepEqual(topics.find(t=>t.label==='Phone').entries.map(e=>e.item.id),['1','2','7']);
  assert.equal(topics.find(t=>t.label==='Open Gym Fun').coverage,1);
  assert.equal(topics.flatMap(t=>t.entries).length,entries.length);
  assert.equal(records[0].elements.length,6);
});
test('email artwork and email contact icons stay distinct even with identical captions',()=>{
  assert.deepEqual(topics.filter(t=>t.label.endsWith('Email')).map(t=>t.coverage),[2,1]);
  assert.equal(entries.filter(e=>searchEntry(e,'second phone')).length,1);
  assert.equal(entries.filter(e=>searchEntry(e,'AAA email divider')).length,1);
  assert.equal(entries.filter(e=>searchEntry(e,'private')).length,0);
});
test('filtering preserves folder labels and only counts gyms in the results',()=>{
  const filtered=visibleTopics(topics,entries.filter(entry=>searchEntry(entry,'BBB')));
  assert.deepEqual(filtered.map(t=>t.label),['Phone','Contact · Email']);
  assert.ok(filtered.every(t=>t.coverage===1&&t.face.gym.code==='BBB'));
  assert.equal(topics.find(t=>t.label==='Phone').coverage,2);
  assert.equal(visibleTopics(topics,[]).length,0);
});
test('contact icons resolve to published originals without modifying local files or saved URLs',()=>{
  assert.equal(sharedSource(entries[0].item),'https://brandkits.mygymtools.com/brand-elements/AAA/AAA_contact-phone.svg');
  assert.equal(sharedSource(entries.find(e=>e.item.element_type==='divider').item),'/brand-elements/AAA/AAA_contact-phone.svg');
  const remote='https://example.org/phone.svg';
  assert.equal(sharedSource({...entries[0].item,svg_data:remote}),remote);
});
