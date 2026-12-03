import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/logoGallery.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
} });
const { galleryCategories, logoTitles } = await import('data:text/javascript,' + encodeURIComponent(outputText));

test('only the unfiltered visitor opening defaults to primaries', () => {
  assert.deepEqual(galleryCategories(null, false, true, false), ['Primary logos']);
  assert.deepEqual(galleryCategories(null, false, false, false), []);
  assert.deepEqual(galleryCategories(null, true, true, false), []);
  assert.deepEqual(galleryCategories(null, false, true, true), []);
  assert.deepEqual(galleryCategories([], false, true, false), []);
  assert.deepEqual(galleryCategories(['Themed'], false, true, true), ['Themed']);
});

test('short display names preserve downloadable filenames and distinguish sizes', () => {
  const assets = [
    'EX - Circle - Navy with shadow.png',
    'EX - Horizontal - Orange on navy - 500x300.png',
    'EX - Horizontal - Orange on navy - 1983x793.png',
    'EX_v05_chunky-3d-tile__c1.png',
  ].map((filename, id) => Object.freeze({ filename, id, colorway: '#228833' }));
  assert.deepEqual([...logoTitles('EX', assets).values()], [
    'Navy circle with shadow', 'Orange on navy · Horizontal · 500x300',
    'Orange on navy · Horizontal · 1983x793', 'Chunky 3D tile · #228833',
  ]);
  assert.equal(logoTitles('EX', [{ id: 'a', filename: 'uuid.png', variant: 'Primary logos' }]).get('a'), 'Primary logo');
});
