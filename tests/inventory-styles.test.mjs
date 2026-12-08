import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/lib/inventoryStyles.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { groupInventoryStyles, styleCell, toggleInventoryBatch, styleCoverageCsv, UNASSIGNED_STYLE } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const logo = (key, gymId, treatment, group = 'Variations') => ({ key, kind: 'Logos', gymIds: [gymId], treatment, group, filename: 'misleading-v16-circle.png', allGyms: false });
const rows = [logo('a','one','16 Circle + ring'), logo('b','one','16 Circle + ring'), logo('c','two','16 Circle + ring','Retired'), logo('d','three',''), {...logo('graphic','two','16 Circle + ring'),kind:'Graphics'}];

test('one style groups brands and color versions using saved assignments, never similar filenames', () => {
  const groups = groupInventoryStyles(rows);
  assert.equal(groups.length,2);
  assert.equal(groups[0].label,'Circle + ring');
  assert.equal(groups[0].items.length,3);
  assert.deepEqual([...groups[0].activeGymIds],['one']);
  assert.equal(groups[1].key,UNASSIGNED_STYLE);
});
test('coverage distinguishes active, archive-only and newly added gyms without treating duplicates as more gyms', () => {
  const [group] = groupInventoryStyles(rows);
  assert.equal(styleCell(group,'one').active.length,2);
  assert.equal(styleCell(group,'two').state,'archived');
  assert.equal(styleCell(group,'new-gym').state,'unassigned');
  assert.equal(styleCell(group,'new-gym').items.length,0);
});
test('row and column batch selection retains other views selections and can be toggled off', () => {
  const selected=toggleInventoryBatch(new Set(['outside']), rows.slice(0,2));
  assert.deepEqual([...selected],['outside','a','b']);
  assert.deepEqual([...toggleInventoryBatch(selected,rows.slice(0,2))],['outside']);
});
test('matrix exports all chosen gyms, archive counts and spreadsheet-safe names', () => {
  const groups=groupInventoryStyles([...rows,logo('unsafe','one','=CMD')]);
  const csv=styleCoverageCsv(groups,[{id:'one',code:'A'},{id:'two',code:'B'},{id:'new-gym',code:'NEW'}]);
  assert.ok(csv.includes('"Style","A","B","NEW"'));
  assert.ok(csv.includes('2 active; 0 retired/review'));
  assert.ok(csv.includes('0 active; 1 retired/review'));
  assert.ok(csv.includes("'=CMD"));
});
