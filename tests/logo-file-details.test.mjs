import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/logoFileDetails.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { parseLogoHeader, readLogoFileFacts, logoFileSummary } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const png = () => {
  const b = new Uint8Array(32); b.set([137,80,78,71,13,10,26,10]);
  const v = new DataView(b.buffer); v.setUint32(16,1945); v.setUint32(20,809); return b;
};

test('uses actual PNG and GIF dimensions, not a saved thumbnail size', () => {
  assert.deepEqual(parseLogoHeader(png()), {format:'PNG',width:1945,height:809});
  const b = new Uint8Array([71,73,70,56,57,97,0,5,227,1]);
  assert.deepEqual(parseLogoHeader(b), {format:'GIF',width:1280,height:483});
});
test('reads progressive JPEG after metadata and WebP extended dimensions', () => {
  const b = new Uint8Array([255,216,255,225,0,4,0,0,255,194,0,8,8,3,32,7,128,0]);
  assert.deepEqual(parseLogoHeader(b), {format:'JPG',width:1920,height:800});
  const w = new Uint8Array(30); w.set(new TextEncoder().encode('RIFF0000WEBPVP8X')); w[24]=255;w[25]=3;w[27]=255;w[28]=1;
  assert.deepEqual(parseLogoHeader(w), {format:'WebP',width:1024,height:512});
});
test('does not treat an SVG containing an embedded PNG as certified scalable vector artwork', () => {
  const facts = parseLogoHeader(new TextEncoder().encode('<svg width="500"><image href="data:image/png;base64,abc" /></svg>'));
  assert.deepEqual(facts,{format:'SVG'});
  assert.equal(logoFileSummary(facts),'SVG');
});
test('rejects an HTML fallback or truncated PNG instead of inventing dimensions', () => {
  assert.throws(()=>parseLogoHeader(new TextEncoder().encode('<!doctype html><html>Not found</html>')));
  assert.throws(()=>parseLogoHeader(png().slice(0,16)));
});
test('partial response reports total original bytes, not the header length', async () => {
  const previous=global.fetch;
  try {
    global.fetch=async (_url, options)=>{
      assert.equal(options.headers.Range,'bytes=0-262143');
      return new Response(png(),{status:206,headers:{'Content-Range':'bytes 0-31/1359907','Content-Length':'32'}});
    };
    const facts=await readLogoFileFacts('https://example.test/wrong-name.jpg',new AbortController().signal);
    assert.equal(facts.format,'PNG');assert.equal(facts.bytes,1359907);
    assert.equal(logoFileSummary(facts),'PNG · 1945 × 809 px · 1.3 MB');
  } finally {global.fetch=previous;}
});
test('stops a server that ignores Range after the bounded header',async()=>{
  const previous=global.fetch;let cancelled=false;let chunks=0;
  try {
    global.fetch=async()=>new Response(new ReadableStream({pull(controller){const b=new Uint8Array(65536);if(!chunks)b.set(png());chunks++;controller.enqueue(b);},cancel(){cancelled=true;}}),{headers:{'Content-Length':'16759999'}});
    const facts=await readLogoFileFacts('https://example.test/large.png',new AbortController().signal);
    assert.equal(facts.width,1945);assert.equal(facts.bytes,16759999);assert.equal(cancelled,true);assert.ok(chunks<=5);
  } finally {global.fetch=previous;}
});
