import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync(new URL('../src/lib/assetLibrary.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
);
const { assetCaption, assetLink, collections, contactPngs, matchesAsset, toggleAssets } =
  await import('data:text/javascript,' + encodeURIComponent(outputText));

test('TIGAR-sized library keeps every file once and retains custom collections', () => {
  const counts = { icon: 4, shape: 3, social: 5, contact: 4, banner: 6, divider: 3, animation: 5 };
  const assets = Object.entries(counts).flatMap(([type, count]) =>
    Array.from({ length: count }, (_, i) => ({ id: type + i, element_type: type })));
  const groups = collections(assets);
  assert.equal(new Set(groups.flatMap(group => group.items.map(item => item.id))).size, 30);
  assert.deepEqual(Object.fromEntries(groups.map(group => [group.type, group.items.length])), counts);
  const extra = { id: 'custom', element_type: 'summer_camp' };
  assert.deepEqual(collections([extra, ...assets]).at(-1).items, [extra]);
  assert.deepEqual(collections([]), []);
});

test('selecting and clearing a filtered group preserves picks in other groups', () => {
  const picks = new Set(['phone', 'facebook']);
  const social = [{ id: 'facebook' }, { id: 'instagram' }];
  const more = toggleAssets(picks, social);
  assert.deepEqual([...more], ['phone', 'facebook', 'instagram']);
  assert.deepEqual([...toggleAssets(more, social)], ['phone']);
  assert.deepEqual([...picks], ['phone', 'facebook']);
});

test('short labels keep the original name and category searchable', () => {
  const graphic = { element_type: 'animation', display_name: 'Level Pass · 6 stars (5 + gold) · Animated' };
  assert.equal(assetCaption(graphic), '6 stars');
  assert.ok(matchesAsset(graphic, '  ANIMATION  gold  pass '));
  assert.equal(matchesAsset(graphic, '4 stars'), false);
  assert.equal(graphic.display_name, 'Level Pass · 6 stars (5 + gold) · Animated');
});

test('TIGAR contact artwork has both sizes locally and copies portable public links', () => {
  for (const icon of ['phone', 'maps', 'email', 'address']) {
    const path = '/brand-elements/TIG/TIG_contact-' + icon;
    const item = { svg_data: path + '.svg', display_name: icon };
    const pngs = contactPngs(item);
    assert.deepEqual(pngs.map(png => png.svg_data), [path + '-240.png', path + '-1024.png']);
    for (const file of [item, ...pngs]) {
      assert.ok(existsSync(new URL('../public' + file.svg_data, import.meta.url)));
      assert.equal(assetLink(file.svg_data), 'https://brandkits.mygymtools.com' + file.svg_data);
    }
  }
  assert.deepEqual(contactPngs({ svg_data: '/brand-elements/TIG/TIG_other.svg' }), []);
  const remote = 'https://example.org/images/test.png';
  assert.equal(assetLink(remote), remote);
});
