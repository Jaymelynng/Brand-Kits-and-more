import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync(new URL('../src/lib/raisedMatrix.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
);
const { raisedMatrix, matrixFiles, finishOf, lettering, darkSurface } =
  await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const gym = code => ({ code, id: 'id-' + code });
const file = (code, treatment, colorway) => ({
  gym: gym(code), key: [code, treatment, colorway].join('|'),
  logo: { treatment, colorway, has_alpha: true, filename: 'raised-pill-athletic-cream.png' },
});
const collection = (code, items) => ({ gym: gym(code), items });
const tig = lettering.map(s => file('TIG', s.treatment));

test('six distinct TIGAR references stay separate from generic raised artwork and misleading names', () => {
  const other = file('AGA', '12 Asymmetric pill');
  const base = file('AGA', 'Textured raised');
  const matrix = raisedMatrix([
    collection('AGA', [other, base, file('AGA', '05 Chunky 3D tile')]),
    collection('TIG', tig),
  ]);
  assert.equal(matrix.columns[0].gym.code, 'TIG');
  assert.equal(matrix.samples.length, 6);
  assert.deepEqual(matrix.samples.map(s => s.file), tig);
  assert.deepEqual(matrix.related, [base]);
  assert.equal(finishOf(other), undefined);
  assert.equal(finishOf(base), 'brand');
  assert.deepEqual(matrixFiles(matrix, { reference: 0 }), [tig[0], base]);
  assert.deepEqual(matrix.columns[1].references[0], []);
  assert.equal(darkSurface(tig[1]), true);
});

test('matches take precedence, empty gyms stay empty and missing TIGAR data cannot substitute a reference', () => {
  const exact = file('MGC', '  ' + lettering[2].treatment.toUpperCase().replaceAll(' ', '   '));
  const gyms = [
    collection('MGC', [file('MGC', 'Textured raised'), exact]),
    collection('PLG', []),
  ];
  const matrix = raisedMatrix([...gyms, collection('TIG', tig)]);
  assert.deepEqual(matrixFiles(matrix, { reference: 2 }), [tig[2], exact]);
  assert.deepEqual(matrixFiles(matrix, { gymId: gym('PLG').id }), []);
  assert.equal(raisedMatrix(gyms).samples[2].file, undefined);
});

test('two light designs count as one covered gym and remain independently accessible', () => {
  const light = file('HGA', 'Textured raised', 'White gymnasts and lettering with red flame');
  const other = file('HGA', 'Textured raised', 'White lettering with red and silver torch');
  const cream = file('HGA', 'Textured raised', 'Cream and silver');
  const badge = file('HGA', 'Textured raised circle badge');
  const matrix = raisedMatrix([collection('HGA', [light, other, badge, cream]), collection('TIG', tig)]);
  assert.equal(matrix.rows.find(r => r.id === 'light').coverage, 1);
  assert.deepEqual(matrixFiles(matrix, { finish: 'light' }), [light, other]);
  assert.deepEqual(matrixFiles(matrix, { gymId: gym('HGA').id }), [cream, light, other, badge]);
  assert.equal(finishOf(file('AGA', 'Textured raised', 'Dark backgrounds')), 'light');
  assert.equal(darkSurface(light), true);
  assert.equal(darkSurface(cream), true);
  assert.equal(darkSurface(badge), false);
});
