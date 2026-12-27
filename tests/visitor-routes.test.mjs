import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';


// Render the actual route tree, isolating page bodies and service calls.
const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  .replaceAll('import.meta.env.DEV', 'development')
  .replace(/lazy\(\(\) => import\("([^"]+)"\)\)/g, 'require("$1").default');
const { outputText } = ts.transpileModule(source, {compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}});
function render(path, state = {}, development = false) {
  const exports = {};
  function dependency(name) {
    if (name === 'react-router-dom') return {
      ...require(name),
      BrowserRouter: ({ children }) => React.createElement(require(name).StaticRouter, {location: path}, children),
      Navigate: ({ to }) => 'redirect ' + to,
    };
    if (name.endsWith('/useSecretTap')) return {useSecretTap: () => ({onTap: () => {}})};
    if (name.endsWith('/useAuth')) return {useAuth: () => state};
    if (name.endsWith('/useGyms')) return {useGyms: () => ({data: [{id: '1', code: 'TEST', name: 'Test', logos: []}]})};
    if (name.startsWith('@/components/')) return {
      Toaster: () => null, AccountBar: () => null, PageBoundary: React.Fragment, TooltipProvider: React.Fragment,
    };
    if (name.startsWith('./pages/')) return {default: ({solo,readOnly,assetsPage,library}) =>
      (solo || readOnly ? 'public ' : '') + name + (library ? ' library' : '') + (assetsPage ? ' assets' : '')};
    return require(name);
  }
  new Function('exports','require','development',outputText)(exports,dependency,development);
  return renderToStaticMarkup(React.createElement(exports.default)).replace(/<[^>]+>/g, '');
}

test('all working gym links land in the library and shared kits stay focused', () => {
  for (const state of [{}, { isAdmin: true }]) {
    assert.equal(render('/gym/CRR', state), 'public ./pages/GymProfile library');
    assert.equal(render('/gym/CRR#logo-gallery', state), render('/library/CRR#logo-gallery', state));
    assert.equal(render('/library/CRR/assets', state), 'public ./pages/GymProfile library assets');
    assert.equal(render('/library/TIG#across-gyms/matrix', state), 'public ./pages/GymProfile library');
    assert.equal(render('/kit/TEST/assets', state, true), 'public ./pages/GymProfile assets');
    assert.equal(render('/kit/TEST', state, true), 'public ./pages/GymProfile');
    assert.equal(render('/kit/TEST/assets', state), 'public ./pages/GymProfile assets');
    assert.equal(render('/kit/TEST#across-gyms', state), 'public ./pages/GymProfile');
  }
  assert.match(render('/assets', {}, true), /NotFound/);
  assert.equal(render('/assets', {isAdmin: true}, true), './pages/Themes');
});

test('production visitors and ordinary accounts see only public routes', () => {
  for (const state of [{}, {user: {id: 'ordinary'}, isAdmin: false}]) {
    const home = render('/',state);
    assert.equal(home, './pages/Index');
    assert.equal(render('/kits',state), 'public ./pages/Index');
    assert.equal(render('/auth?next=/gym/TEST',state), './pages/Auth');
    for (const path of ['/admin','/review','/my-brand','/assets','/themes','/themes/id','/manage/TEST','/manage/TEST/variations','/manage/TEST/variations/sample']) {
      assert.match(render(path,state),/NotFound/);
    }
    for (const suffix of ['', '/variations', '/variations/sample']) {
      assert.equal(render('/gym/TEST'+suffix,state),suffix ? 'public ./pages/VariationGallery' : 'public ./pages/GymProfile library');
      assert.match(render('/kit/TEST'+suffix,state),/^public /);
    }
  }
});

test('workspace waits for the role check and share pages stay read-only for admins', () => {
  assert.match(render('/admin',{loading:true,isAdmin:true}),/Loading page/);
  assert.match(render('/admin',{isAdmin:true}),/pages\/Admin/);
  assert.match(render('/kit/TEST',{isAdmin:true}),/^public /);
  assert.equal(render('/kits',{isAdmin:true}), 'public ./pages/Index');
  assert.equal(render('/auth',{isAdmin:true}), './pages/Auth');
});

test('only explicit management routes mount the editor, including old admin tool bookmarks', () => {
  const admin = {user:{id:'admin'},isAdmin:true};
  assert.equal(render('/manage/CRR',admin),'./pages/GymProfile');
  assert.equal(render('/manage/CRR/variations/sample',admin),'./pages/VariationGallery');
  assert.match(render('/manage/CRR',{loading:true}),/Loading page/);
  for(const tool of ['upload-logo','reorder-logos']){
    assert.equal(render('/gym/CRR#'+tool, admin), 'redirect /manage/CRR#'+tool);
    assert.equal(render('/gym/CRR#'+tool), 'public ./pages/GymProfile library');
  }
});

test('Manage gym is the single admin entry, and logo tools and the return link live inside it', () => {
  const code = readFileSync(new URL('../src/components/AccountBar.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(code, {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }});
  function bar(path, auth) {
    const exports = {};
    new Function('exports', 'require', compiled.outputText)(exports, name => {
      if (name.endsWith('/useAuth')) return {useAuth: () => auth};
      if (name.endsWith('/SignOutButton')) return {SignOutButton: () => null};
      return require(name);
    });
    return renderToStaticMarkup(React.createElement(require('react-router-dom').StaticRouter,
      {location: path}, React.createElement(exports.AccountBar)));
  }
  const admin = {user: {id: 'admin'}, isAdmin: true, loading: false};
  for (const path of ['/kit/TEST','/kit/TEST/assets','/gym/TEST','/library/TEST','/library/TEST/assets']) {
    for (const state of [{}, {user: {id: 'ordinary'}}, {...admin, loading: true}, {...admin, user: null}]) {
      assert.doesNotMatch(bar(path, state), /Manage gym|#upload-logo|#reorder-logos/);
    }
    const tools = bar(path, admin);
    assert.match(tools, /href="\/manage\/TEST".*Manage gym/);
    assert.doesNotMatch(tools, /Upload logo|Reorder logos/);
  }
  const editor = bar('/manage/TEST',admin);
  assert.match(editor, /href="\/library\/TEST".*Back to kit/);
  assert.match(editor, /href="\/manage\/TEST#upload-logo"/);
  assert.match(editor, /href="\/manage\/TEST#reorder-logos"/);
  assert.match(bar('/kit/TEST/variations/sample',admin), /href="\/manage\/TEST\/variations\/sample"/);
  for (const path of ['/kits', '/admin', '/library/TEST#across-gyms/matrix']) {
    assert.doesNotMatch(bar(path, admin), /Manage gym|#upload-logo|#reorder-logos/);
  }
});
