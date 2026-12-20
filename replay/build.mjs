import { readFile, mkdir, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { root,pack,write,json } from './pack.mjs';
import { run } from './session.mjs';
import { scratch,check } from './check.mjs';
import { evaluate } from './evaluate.mjs';
import assert from 'node:assert/strict';

const dir=await scratch();
const build=join(dir,'build');
const proofs=join(dir,'pack');
await mkdir(build);
const p=await pack(join(build,'publisher'));
const result=await run(p,join(build,'reader'));
const files={
  'skills.v5':await readFile(p.image),
  'policy.json':await readFile(p.policy),
  'pin.json':json(p.pin),
  'mip.receipt.json':await readFile(result.bundle),
  'verify.json':result.verify,
  'cite.json':result.cite,
  'queries.json':json(result.hits),
  'measurement.json':json(evaluate())
};
await mkdir(proofs);
for(const [name,bytes] of Object.entries(files)) {
  const str=bytes.toString();
  assert(!/(?:[A-Z]:[\\/]|\/Users\/|\/home\/|file:\/\/|\.scratch[\\/]|"recordDigest"\s*:)/i.test(str),
    'Unexpected private location or audit field in '+name);
  await write(join(proofs,name),bytes);
}
await check(proofs,dir);
await rm(build,{recursive:true,force:true});
console.log('Independent output at '+relative(root,proofs));
console.log(json(p.pin));
