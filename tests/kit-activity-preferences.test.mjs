import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import ts from 'typescript';

async function handler({ user = { id: 'verified-admin' }, role = { role: 'admin' }, fail = false } = {}) {
  let call, saved;
  const db = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role, error: null }) }) }) }) }),
    rpc: async (name, args) => { saved = { name, args }; return { data: !fail, error: fail ? new Error('Unavailable') : null }; },
  };
  const source = (await readFile(new URL('../supabase/functions/kit-activity-preferences/index.ts', import.meta.url), 'utf8')).replace(/^import .*;\r?\n/gm, '');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('Deno', 'createClient', 'isIP', js)({ env: { get: () => 'test-key' }, serve: fn => { call = fn; } }, () => db, isIP);
  return { call, saved: () => saved };
}
const request = (headers = {}) => new Request('https://example.test', { method: 'POST', headers: {
  origin: 'https://brandkits.mygymtools.com', authorization: 'Bearer session', 'cf-connecting-ip': '192.0.2.1', ...headers,
}, body: JSON.stringify({ user_id: 'another-user', ip: '203.0.113.1' }) });

test('own-network filter uses verified identity and gateway address, ignoring client overrides', async () => {
  const h = await handler();
  assert.equal((await h.call(request())).status, 200);
  assert.deepEqual(h.saved(), { name: 'remember_kit_activity_address', args: { p_user_id: 'verified-admin', p_ip: '192.0.2.1' } });
});
test('visitors, non-admins and unrelated origins cannot change own-network filters', async () => {
  for (const [options, headers, status] of [[{ user: null }, {}, 401], [{ role: null }, {}, 403], [{}, { origin: 'https://other.test' }, 403]]) {
    const h = await handler(options);
    assert.equal((await h.call(request(headers))).status, status);
    assert.equal(h.saved(), undefined);
  }
});
test('missing trusted IP or failed persistence is an explicit failure', async () => {
  const h = await handler();
  assert.equal((await h.call(request({ 'cf-connecting-ip': '', 'x-forwarded-for': '192.0.2.99' }))).status, 503);
  assert.equal(h.saved(), undefined);
  assert.equal((await (await handler({ fail: true })).call(request())).status, 503);
});
