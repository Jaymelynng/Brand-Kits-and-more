import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function loadPureModule(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { fetchAssetFile, assetFilename, uniqueAssetPath } = await loadPureModule('../src/lib/assetFiles.ts');
const { readAllPages } = await loadPureModule('../src/lib/queryPages.ts');
const { publicGraphics, socialDestination } = await loadPureModule('../src/lib/publicGraphics.ts');

async function loadWithAssetFiles(path) {
  const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const dataUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  const assets = dataUrl(compile(await readFile(new URL('../src/lib/assetFiles.ts', import.meta.url), 'utf8')));
  const source = compile(await readFile(new URL(path, import.meta.url), 'utf8')).replace("'./assetFiles'", JSON.stringify(assets));
  return import(dataUrl(source));
}

test('contact downloads and ZIPs use the same two transparent PNGs and original SVG for each gym', async t => {
  const { elementFilename, contactFiles, loadElementFile, graphicCompanions } = await loadWithAssetFiles('../src/lib/brandElements.ts');
  const readAsset = url => readFile(new URL('../public' + url, import.meta.url));
  t.mock.method(globalThis, 'fetch', async url => new Response(await readAsset(url)));
  for (const code of 'AGA CCP CPF CRR EAG EST HGA MGC OAS PLG RBA RBK SGT TIG'.split(' ')) {
    for (const slug of ['phone', 'email', 'maps', 'address']) {
      const stem = code + '_contact-' + slug;
      const svg_data = '/brand-elements/' + code + '/' + stem + '.svg';
      const element = { svg_data, display_name: 'Renamed' };
      const files = contactFiles(element);
      assert.equal(files.original.name, stem + '.svg');
      assert.equal(elementFilename(element), files.original.name);
      const svg = await loadElementFile(element);
      assert.equal(svg.type, 'image/svg+xml');
      assert.match(await svg.text(), /<svg .*viewBox="0 0 1024 1024"/);
      const extras = await graphicCompanions(element, files.original.name, svg);
      assert.equal(extras.length, 2);
      for (const [i, size] of [240, 1024].entries()) {
        assert.equal(extras[i].name, stem + '-' + size + '.png');
        const bytes = Buffer.from(await extras[i].blob.arrayBuffer());
        assert.deepEqual(bytes, await readAsset(files.pngs[i].url));
        assert.equal(bytes.readUInt32BE(16), size);
        assert.equal(bytes.readUInt32BE(20), size);
        assert.equal(bytes[25], 6, 'RGBA');
      }
    }
  }
  for (const svg_data of ['/uploads/phone.svg', '/brand-elements/TIG/MGC_contact-email.svg', '/brand-elements/TIG/TIG_social-facebook.svg']) {
    assert.equal(contactFiles({ element_type: 'contact', svg_data }), undefined);
  }
});

test('base logo downloads retain verified bytes and reject a changed file', async () => {
  const { loadBaseLogoFiles } = await loadWithAssetFiles('../src/lib/baseLogoPackage.ts');
  const bytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L1 1"/></svg>');
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
  const pkg = { files: [{ label: 'SVG', filename: 'logo.svg', url: '/logo.svg', bytes: bytes.length, sha256: digest }] };
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(bytes);
    const [file] = await loadBaseLogoFiles(pkg);
    assert.deepEqual(Buffer.from(await file.blob.arrayBuffer()), bytes);
    globalThis.fetch = async () => new Response(bytes.toString().replace('L1 1', 'L2 2'));
    await assert.rejects(loadBaseLogoFiles(pkg), /could not be verified/);
    globalThis.fetch = async () => new Response('<html>not found</html>');
    await assert.rejects(loadBaseLogoFiles(pkg), /did not return a supported/);
  } finally { globalThis.fetch = original; }
});

test('show the seven essentials first and omit unnamed legacy banner uploads', () => {
  const old = { element_type: 'icon', svg_data: '/gym-logos/abc-012-banner-0.123.png' };
  const named = { ...old, display_name: 'Saved banner' };
  const items = ['Messenger', 'Instagram', 'Facebook', 'Floor', 'Beam', 'Bars', 'Vault']
    .map(display_name => ({ element_type: 'icon', display_name }));
  assert.deepEqual(publicGraphics([old, named, ...items]), [...items.reverse(), named]);
});

test('social links follow the saved gym, including numeric Facebook page IDs', () => {
  const gym = { facebook_url: 'https://www.facebook.com/profile.php?id=1234', instagram_url: 'https://www.instagram.com/gym.example/' };
  assert.equal(socialDestination(gym, 'Facebook'), gym.facebook_url);
  assert.equal(socialDestination(gym, 'Instagram'), gym.instagram_url);
  assert.equal(socialDestination(gym, 'Messenger'), 'https://m.me/1234');
  assert.equal(socialDestination({ facebook_url: 'https://facebook.com/Gym/' }, 'Messenger'), 'https://m.me/Gym');
  assert.equal(socialDestination({ facebook_url: 'https://facebook.com.example.org/Gym/' }, 'Facebook'), undefined);
  assert.equal(socialDestination({}, 'Messenger'), undefined);
});

test('older records retain the previous visitor selection before publication is saved', () => {
  const elements = ['icon', 'divider', 'social', 'shape', 'banner', ' Divider ', 'background', 'other']
    .map(element_type => Object.freeze({ element_type, display_name: 'Wave' }));
  const kept = publicGraphics(Object.freeze(elements));
  assert.deepEqual(kept, [elements[0], elements[2], elements[3], elements[4], elements[6], elements[7]]);
  assert.deepEqual(publicGraphics([elements[1]]), []);
  assert.deepEqual(publicGraphics(kept), kept);
});

test('approved waves are published while archived graphics stay out of pages and exports', () => {
  const wave = Object.freeze({ element_type: 'divider', display_name: 'Wave divider', is_public: true });
  const archived = Object.freeze({ element_type: 'banner', display_name: 'Old campaign', is_public: false });
  const gif = Object.freeze({ element_type: 'animation', display_name: 'Confetti header', is_public: true });
  assert.deepEqual(publicGraphics(Object.freeze([wave, archived, gif])), [wave, gif]);
  assert.deepEqual(publicGraphics(publicGraphics([wave, archived, gif])), [wave, gif]);
});

test('rejects missing files and HTML disguised as a successful image response', async () => {
  const original = globalThis.fetch;
  try {
    for (const [body, status, type] of [['Missing', 404, 'text/html'], ['<!DOCTYPE html><h1>Error</h1>', 200, 'image/png'], ['', 200, 'image/png'], ['{"error":"denied"}', 200, 'application/json']]) {
      globalThis.fetch = async () => new Response(body, { status, headers: { 'Content-Type': type } });
      await assert.rejects(fetchAssetFile('https://example.test/logo.png', 'Logo'));
    }
  } finally { globalThis.fetch = original; }
});

test('keeps source bytes and corrects an extension that disagrees with the actual format', async () => {
  const original = globalThis.fetch;
  const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  try {
    globalThis.fetch = async () => new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
    const blob = await fetchAssetFile('https://example.test/logo.png', 'Logo');
    assert.equal(blob.type, 'image/gif');
    assert.deepEqual(Buffer.from(await blob.arrayBuffer()), bytes);
    assert.equal(assetFilename('Holiday.png', blob), 'Holiday.gif');
  } finally { globalThis.fetch = original; }
});

test('same-name assets cannot overwrite one another in a ZIP', () => {
  const used = new Set();
  assert.equal(uniqueAssetPath('Email logos/Logo.png', used), 'Email logos/Logo.png');
  assert.equal(uniqueAssetPath('Email logos/logo.png', used), 'Email logos/logo-2.png');
  assert.equal(uniqueAssetPath('Email logos/Logo.png', used), 'Email logos/Logo-3.png');
  assert.equal(uniqueAssetPath('Primary logos/Logo.png', used), 'Primary logos/Logo.png');
});

test('reads beyond the server page limit and preserves the returned order', async () => {
  const records = Array.from({ length: 2101 }, (_, id) => ({ id }));
  const calls = [];
  const actual = await readAllPages(async (from, to) => { calls.push([from, to]); return { data: records.slice(from, to + 1), error: null }; });
  assert.deepEqual(actual, records);
  assert.deepEqual(calls, [[0, 999], [1000, 1999], [2000, 2999]]);
});

test('a later-page failure never becomes a successful partial inventory', async () => {
  await assert.rejects(readAllPages(async from => from === 0 ? { data: Array(1000).fill({}), error: null }
    : { data: null, error: { message: 'Network unavailable' } }), /Network unavailable/);
  await assert.rejects(readAllPages(async () => ({ data: null, error: null })), /returned no data/);
});

const { csvCell, gymDataCsv } = await loadPureModule('../src/lib/adminData.ts');

test('gym CSV preserves commas, quotes, multiline addresses and empty contact fields', () => {
  const csv = gymDataCsv([{ name: 'Sample "A", Gym', code: 'TEST', address: 'First floor\nSecond room', phone: null, email: '', website: 'https://example.test', colors: [{color_hex:'#123456'}, {color_hex:'#ffffff'}] }]);
  assert.equal(csv, '"Name","Code","Address","Phone","Email","Website","Colors"\r\n"Sample ""A"", Gym","TEST","First floor\nSecond room","","","https://example.test","#123456;#ffffff"');
  assert.equal(gymDataCsv([]), '"Name","Code","Address","Phone","Email","Website","Colors"');
});

test('gym CSV prevents spreadsheet formula execution without changing ordinary text', () => {
  for (const cell of ['=HYPERLINK("https://example.test")', '+123', '-123', '@SUM(A1)', '\t=1+1', '  +1']) {
    assert.ok(csvCell(cell).startsWith('"\''), cell);
  }
  assert.equal(csvCell('Sample Gym'), '"Sample Gym"');
  assert.equal(csvCell('123-456-7890'), '"123-456-7890"');
  assert.equal(csvCell(null), '""');
});

async function loadGymHooks(db) {
  const source = await readFile(new URL('../src/hooks/useGyms.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  const exports = {};
  const require = name => name === '@tanstack/react-query' ? { useMutation: config => config, useQueryClient: () => ({ invalidateQueries: () => {} }) } : name === '@/integrations/supabase/client' ? { supabase: db } : {};
  new Function('require', 'exports', outputText)(require, exports);
  return exports;
}

test('gym edits reject denied writes and a zero-row update rather than reporting a save', async () => {
  for (const failure of ['Permission denied', 'Expected one updated row, received zero']) {
    const db = { from: () => ({ update: () => ({ eq: () => ({ select: () => ({ single: async () => ({error:new Error(failure),data:null}) }) }) }) }) };
    const hooks = await loadGymHooks(db);
    await assert.rejects(hooks.useUpdateGymInfo().mutationFn({gymId:'test-gym',updates:{phone:'123'}}), new RegExp(failure));
  }
});

test('gym contact edits send only the requested fields to the selected gym', async () => {
  const calls = [];
  const db = { from: table => { calls.push(table); return { update: fields => { calls.push(fields); return { eq: (field,id) => { calls.push([field,id]); return { select: () => ({single: async () => ({data:{id},error:null})}) }; } }; } }; } };
  const hooks = await loadGymHooks(db);
  await hooks.useUpdateGymInfo().mutationFn({gymId:'test-gym',updates:{email:'test@example.test'}});
  assert.deepEqual(calls, ['gyms',{email:'test@example.test'},['id','test-gym']]);
});
