import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { root,pack } from './pack.mjs';
import { questions,receipt,run } from './session.mjs';
import { evaluate } from './evaluate.mjs';
import { boxPolicy } from '@knolo/box';

export async function scratch() {
  const parent=join(root,'.scratch');
  await mkdir(parent,{recursive:true});
  return mkdtemp(join(parent,'replay-'));
}

export async function check(folder,work,rebuild=false) {
  const file=name=>join(folder,name), load=async name=>JSON.parse(await readFile(file(name),'utf8'));
  const image=file('skills.v5'),policy=file('policy.json'),bundle=file('mip.receipt.json');
  const pin=await load('pin.json');
  assert.deepEqual(await load('policy.json'),boxPolicy());
  const verified=JSON.parse(await receipt(work,'verify',bundle,'--pack',image));
  const citation=JSON.parse(await receipt(work,'cite',bundle,'--pack',image));
  assert.deepEqual(verified,await load('verify.json'));
  assert.deepEqual(citation,await load('cite.json'));
  assert.deepEqual({sha256:verified.byteSha256,stateRoot:verified.stateRoot},pin);
  assert.deepEqual(citation.pack,{byteSha256:pin.sha256,stateRoot:pin.stateRoot});
  assert.equal(citation.version,'knolo-verified-answer-v1');
  assert.equal(verified.principal,'box:reader');
  assert.equal(verified.redactedCaller,true);
  assert.equal(verified.integrity,'record-and-replay');
  assert.equal(verified.decision,'allow');
  assert.equal(verified.ok,true);
  const r=await load('mip.receipt.json');
  assert.deepEqual(r.redacted,{caller:true});
  assert.deepEqual(r.policy,boxPolicy());
  assert.equal(r.receipt.query,questions[0].query);
  assert.equal(r.receipt.receiptId,verified.receiptId);
  assert.equal(r.receipt.hitCount,1);
  const hits=await load('queries.json');
  assert.equal(r.receipt.returned[0].objectId,hits[0].objectId);
  console.log('Verified '+verified.receiptId+' with '+verified.integrity+' and matching cite.');
  assert.deepEqual(await load('measurement.json'),evaluate());
  console.log('Independent weight at (63.5, 63.5) = 399/1024. A zero-weight reading fails.');
  if (rebuild) {
    const fresh=await pack(join(work,'new'));
    assert.deepEqual(fresh.pin,pin);
    assert.deepEqual(await readFile(fresh.image),await readFile(image));
    const result=await run({image,policy,pin},join(work,'reader'));
    assert.deepEqual(result.hits,hits);
    const replay=JSON.parse(result.verify);
    assert(replay.ok && replay.redactedCaller && replay.stateRoot===pin.stateRoot);
    assert.deepEqual(JSON.parse(result.cite).pack,citation.pack);
    console.log('Rebuild byte-identical. All '+hits.length+' MCP searches and full text reads match.');
  }
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const dir=await scratch();
  try { await check(join(root,'proof','pack'),dir,process.argv.includes('--rebuild')); }
  finally { await rm(dir,{recursive:true,force:true}); }
}
