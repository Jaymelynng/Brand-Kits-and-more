import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/logoGallery.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
} });
const { galleryCategories, logoTitles, toggleGalleryCategory } = await import('data:text/javascript,' + encodeURIComponent(outputText));

const orderSource = readFileSync(new URL('../src/lib/logoOrder.ts', import.meta.url), 'utf8');
const orderModule = ts.transpileModule(orderSource, { compilerOptions: {
  module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
} });
const { logosForGallery, logoCategoryLabel, logoOrderViews, mergeLogoOrder, isActiveLogo } = await import('data:text/javascript,' + encodeURIComponent(orderModule.outputText));

const studio = {};
const studioCode = ts.transpileModule(readFileSync(new URL('../src/lib/logoStudio.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
new Function('exports', 'require', studioCode.outputText)(studio, name => {
  if (name === './logoOrder') return { isActiveLogo };
  if (name === './logoGallery') return { logoTitles };
  throw new Error('Unexpected studio dependency ' + name);
});

test('logo sheets fit TIG on a laptop, preserve touch targets and adapt to category size', () => {
  const cols = studio.logoColumns(43, 1140, 395, 9);
  assert.equal(cols, 9);
  assert.equal(Math.ceil(43 / cols), 5);
  assert.equal(studio.logoColumns(10, 1140, 395, 9), 5);
  assert.equal(studio.logoColumns(43, 350, 420, 6), 6);
  assert.equal(studio.logoColumns(1, 800, 600, 8), 1);
  assert.equal(studio.logoColumns(43, 0, 0, 0), 1);
});

test('style stacks preserve the original filing, unique artwork and saved order', () => {
  const titles = ['Raised circle badge', 'Brush lettering on navy', 'Thin outline', 'Blue glow',
    'Textured block on navy', 'Circle plus ring', 'Shadow sticker', 'Claw strike', 'White vector'];
  const items = titles.map((title, i) => ({
    key:String(i), title, logo:{}, tags:[], groups:[i===7?'Animation':'Variations'], format:i===8?'SVG':'PNG',
  }));
  const unchanged = JSON.stringify(items);
  const shelves = studio.styleShelves(items);
  const inShelf = name => shelves.find(s=>s.name===name).files.map(f=>f.key);
  assert.deepEqual(inShelf('Raised & layered'), ['0','4']);
  assert.deepEqual(inShelf('Glow & shadow'), ['3','6']);
  assert.deepEqual(inShelf('Themes & motion'), ['7']);
  assert.deepEqual(inShelf('Vectors'), ['8']);
  assert.deepEqual(inShelf('Lettering'), ['1']);
  assert.deepEqual(shelves.flatMap(s=>s.files.map(a=>a.key)).sort(), items.map(a=>a.key));
  assert.equal(JSON.stringify(items),unchanged);
});

test('bulk picks can add several files per gym, then deselect only the filtered files', () => {
  const a = {key:'TIG|brush'}, b = {key:'TIG|circle'}, c = {key:'PLG|circle'};
  const first = studio.toggleArtwork([], [a,b]);
  const both = studio.toggleArtwork(first, [b,c,c]);
  assert.deepEqual(both,[a.key,b.key,c.key]);
  assert.deepEqual(studio.toggleArtwork(both,[b,c]),[a.key]);
  assert.deepEqual(studio.toggleArtwork(both,[]),both);
  assert.deepEqual(first,[a.key,b.key]);
});

test('all logos keeps primary files first, category order stable and email as a filter', () => {
  const items = [
    {key:'a',groups:['Animation']}, {key:'b',groups:['Variations','Email logos']},
    {key:'c',groups:['Variations','Primary logos']}, {key:'d',groups:['Variations']},
  ];
  const ordered = studio.byCollection(items, ['Primary logos','Variations','Email logos','Animation']);
  assert.deepEqual(ordered.map(a => a.key), ['c','b','d','a']);
  assert.deepEqual(items.map(a => a.key), ['a','b','c','d']);
});

test('email browsing uses the saved tag, preserving original groups and unique active files', () => {
  const file = (id, variant, tags = []) => ({ id, variant, tags, filename: id + '.png', file_url: id + '.png' });
  const items = studio.activeArtwork({id:'example',code:'TEST',logos:[
    file('one','Primary logos',['Email size']), file('two','Variations',['Email size']),
    file('two','Variations',['Email size']), file('email-1200x400','Variations'),
    file('old','Retired',['Email size']), file('private','Needs review',['Email size']),
  ]});
  assert.deepEqual(items.filter(a => studio.inGroup(a, studio.EMAIL, [])).map(a => a.logo.id), ['one', 'two']);
  assert.equal(items.length, 3);
  assert.ok(studio.inGroup(items[0], studio.PRIMARY, []));
  assert.ok(studio.inGroup(items[1], 'Variations', []));
  assert.equal(items[1].groups.filter(g => g === studio.EMAIL).length, 1);
});

test('the artwork name and the recommended background stay separate for each exact file', () => {
  const gym = { id: 'sample', code: 'EX', logos: [
    { id: '1', variant: 'Primary logos', filename: 'EX - Dark backgrounds - Transparent.png', file_url: 'first.png' },
    { id: '2', variant: 'Primary logos', filename: 'EX - Light backgrounds - Transparent.png', file_url: 'second.png' },
    { id: '3', variant: 'Primary logos', filename: 'EX - Circle.png', file_url: 'third.png' },
  ] };
  const presentation = {
    logoRoles: { dark: 'first.png', light: 'second.png' },
    logoLabels: { dark: 'Orange lettering', light: 'Navy lettering' },
  };
  const items = studio.activeArtwork(gym, presentation);
  assert.deepEqual(items.map(a => a.title), ['Orange lettering', 'Navy lettering', 'Circle']);
  assert.ok(studio.matchesArt(items[0], 'orange lettering', ''));
  assert.ok(studio.matchesArt(items[0], 'dark backgrounds', ''));
  assert.equal(items[0].logo.filename, 'EX - Dark backgrounds - Transparent.png');
  assert.equal(studio.activeArtwork(gym)[0].title, 'Dark backgrounds · Transparent');
});

test('studio keeps active categories and order while grouping shared originals within each gym', () => {
  const logos = ['Primary logos', 'Variations', 'Retired', 'Needs review', 'Variations'].map((variant, i) => ({
    id: String(i), variant, filename: 'Sample ' + i + '.png', file_url: (i === 1 ? '0' : i) + '.png',
    tags: i === 1 ? ['Wide', 'Raised'] : [], has_alpha: false,
  }));
  const items = studio.activeArtwork({ id: 'left', code: 'TEST', logos });
  const other = studio.activeArtwork({ id: 'right', code: 'TEST', logos });
  assert.deepEqual(items.map(a => a.logo.id), ['0', '4']);
  assert.deepEqual(items[0].groups, ['Primary logos', 'Variations']);
  assert.equal(items.filter(a => studio.inGroup(a, studio.ALL, [])).length, 2);
  assert.ok(studio.matchesArt(items[0], 'raised sample', 'Wide'));
  assert.ok(!studio.matchesArt(items[0], '', 'Transparent'));
  assert.ok(studio.inGroup(items[0], studio.FAVORITES, [items[0].key]));
  assert.ok(!studio.inGroup(other[0], studio.FAVORITES, [items[0].key]));
  assert.equal(studio.stepArt(items, items[0].key, -1), items[1]);
  assert.equal(studio.stepArt(items, items[1].key, 1), items[0]);
  assert.deepEqual(logos[0].tags, []);
});

test('studio exports fit each preset without cropping or stretching and reject invalid sizes', () => {
  for (const size of Object.values(studio.sizes)) {
    assert.equal(studio.validation(size), '');
    for (const align of ['Left', 'Center', 'Right']) {
      for (const [w, h] of [[4000, 200], [300, 300], [770, 1420]]) {
        const box = studio.placement({ ...size, align }, w, h);
        assert.ok(Math.abs(box.w / box.h - w / h) < 1e-6);
        assert.ok(box.x >= size.padding - 1e-6 && box.y >= size.padding - 1e-6);
        assert.ok(box.x + box.w <= size.width - size.padding + 1e-6);
        assert.ok(box.y + box.h <= size.height - size.padding + 1e-6);
      }
    }
  }
  for (const patch of [{width: 0}, {width: NaN}, {height: 4097}, {padding: -1}, {padding: 150}]) {
    assert.ok(studio.validation({ width: 500, height: 300, padding: 0, ...patch }));
  }
});

test('logo tools open on primary, uploaded category, or the exact gallery results in saved order', () => {
  const all = ['Primary logos', 'Variations', 'Retired', 'Primary logos', 'Variations', 'Needs review']
    .map((variant, i) => ({ id: String(i), variant }));
  const ids = views => views.map(view => view.logos.map(logo => logo.id).join(''));
  const primary = logoOrderViews(all, 'Primary logos');
  assert.deepEqual(ids(primary), ['03', '0134']);
  assert.deepEqual(ids(logoOrderViews(all, 'Variations')), ['14', '03', '0134']);
  const gallery = logoOrderViews(all, 'Primary logos', { ids: ['4', 'other gym', '0'], label: 'All active logos' });
  assert.deepEqual(ids(gallery), ['04', '03', '0134']);
  assert.equal(gallery[0].label, 'Filtered gallery');
  assert.equal(mergeLogoOrder(all, gallery[0].logos.slice().reverse()).join(''), '412305');
  assert.deepEqual(ids(logoOrderViews(all, 'Primary logos', { ids: [], label: 'All active logos' })), ['', '03', '0134']);
  assert.deepEqual(ids(logoOrderViews(all, 'Primary logos', { ids: ['2'], label: 'Retired' })), ['2', '03', '0134']);
});

test('All logos includes only active files, including after leaving Retired / Inactive', () => {
  const logos = [
    { id: 'primary', variant: 'Primary logos' },
    { id: 'alternative', variant: 'Variations' },
    { id: 'unfiled', variant: null },
    { id: 'old', variant: 'Retired' },
    { id: 'set-aside', variant: 'Retired' },
    { id: 'review', variant: 'Needs review' },
  ].map(Object.freeze);
  const ids = (categories, admin) => logosForGallery(logos, categories, admin).map(l => l.id);
  for (const admin of [false, true]) {
    assert.deepEqual(ids([], admin), ['primary', 'alternative', 'unfiled']);
    assert.deepEqual(ids(['Variations', 'Retired'], admin), ['alternative']);
    assert.deepEqual(ids(toggleGalleryCategory(['Retired'], 'Retired'), admin), ['primary', 'alternative', 'unfiled']);
  }
  assert.deepEqual(ids(['Retired'], true), ['old', 'set-aside']);
  assert.deepEqual(ids(['Retired'], false), []);
  assert.deepEqual(ids(toggleGalleryCategory(['Retired'], 'Variations'), true), ['alternative']);
  assert.deepEqual(ids(['Needs review'], true), ['review']);
  assert.equal(logos.length, 6);
});

test('Retired / Inactive labels the existing saved category without changing other labels', () => {
  assert.equal(logoCategoryLabel('Retired'), 'Retired / Inactive');
  assert.equal(logoCategoryLabel('Variations'), 'Variations');
  assert.equal(logoCategoryLabel(null), 'Uncategorized');
});

test('Retired opens alone and cannot mix retired logos into active category filters', () => {
  assert.deepEqual(toggleGalleryCategory(['Primary logos', 'Variations'], 'Retired'), ['Retired']);
  assert.deepEqual(toggleGalleryCategory(['Retired'], 'Animation'), ['Animation']);
  assert.deepEqual(toggleGalleryCategory(['Retired'], 'Retired'), []);
  assert.deepEqual(toggleGalleryCategory(['Primary logos'], 'Variations'), ['Primary logos', 'Variations']);
});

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

function categoryMutation(row, error = null) {
  const source = readFileSync(new URL('../src/hooks/useLogoCategories.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } });
  const supabase = { from: table => {
    assert.equal(table, 'gym_logos');
    let updates;
    const filters = [];
    const query = {
      update: values => { updates = values; return query; },
      eq: (key, value) => { filters.push([key, value]); return query; },
      is: (key, value) => { filters.push([key, value]); return query; },
      select: () => query,
      maybeSingle: async () => {
        if (error) return { error, data: null };
        if (!filters.every(([key, value]) => row[key] === value)) return { error: null, data: null };
        Object.assign(row, updates);
        return { error: null, data: { ...row } };
      },
    };
    return query;
  } };
  const exports = {};
  const require = name => name === '@tanstack/react-query'
    ? { useMutation: config => config, useQueryClient: () => ({ invalidateQueries() {} }) }
    : { supabase };
  new Function('require', 'exports', outputText)(require, exports);
  return exports.useSetLogoCategory().mutationFn;
}

test('category changes preserve the file and undo restores an originally unassigned logo', async () => {
  const row = { id: 'logo', variant: null, file_url: '/original.svg', is_main_logo: false };
  const change = categoryMutation(row);
  await change({ logoId: 'logo', expected: null, name: 'Retired' });
  assert.equal(row.variant, 'Retired');
  assert.equal(row.file_url, '/original.svg');
  await change({ logoId: 'logo', expected: 'Retired', name: null });
  assert.equal(row.variant, null);
});

test('stale edits, stale undo, featured retirement and denied writes cannot report a saved category', async () => {
  const row = { id: 'logo', variant: 'Themed', is_main_logo: false };
  const change = categoryMutation(row);
  await assert.rejects(change({ logoId: 'logo', expected: 'Variations', name: 'Animation' }), /changed/);
  await assert.rejects(change({ logoId: 'logo', expected: 'Retired', name: 'Variations' }), /changed/);
  row.is_main_logo = true;
  await assert.rejects(change({ logoId: 'logo', expected: 'Themed', name: 'Retired' }), /display logo/);
  await assert.rejects(categoryMutation(row, new Error('Permission denied'))({ logoId: 'logo', expected: 'Themed', name: 'Animation' }), /Permission denied/);
  assert.deepEqual(row, { id: 'logo', variant: 'Themed', is_main_logo: true });
});
