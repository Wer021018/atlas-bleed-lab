import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pack, root } from '../replay/pack.mjs';

test('two clean roots yield identical skills-only bytes and a portable policy', async t=>{
  await mkdir(join(root,'.scratch'),{recursive:true});
  const scratch=await mkdtemp(join(root,'.scratch','atlas-check-'));
  t.after(()=>rm(scratch,{recursive:true,force:true}));
  const a=await pack(join(scratch,'root with spaces'));
  const b=await pack(join(scratch,'第二次打包'));
  assert.deepEqual(a.pin,b.pin);
  assert.match(a.pin.sha256,/^[a-f0-9]{64}$/);
  assert.match(a.pin.stateRoot,/^sha256-[a-f0-9]{64}$/);
  const bytes=await readFile(a.image);
  assert.deepEqual(bytes,await readFile(b.image));
  assert(!bytes.includes(Buffer.from(scratch)));
  const policy=JSON.parse(await readFile(a.policy,'utf8'));
  assert.equal(policy.default,'deny');
  assert(policy.rules.length>0 && policy.rules.every(r=>r.principal==='box:reader'));
  assert(a.chunkCount>=5);
  assert(!JSON.stringify(a.pin).includes(scratch));
});
