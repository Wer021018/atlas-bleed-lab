'use strict';
// Check a local Unreal probe report or the published JSON snapshot.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {plan} = require('../job.js');
const p = plan(120,120,{columns:2,rows:2,mip:3,guard:4});
const file=process.argv[2]||join(__dirname,'../proof/ue-import.json');
const report=JSON.parse(readFileSync(file,'utf8'));
assert.match(report.engine,/^5\.\d+\.\d+/);
const p2=plan(120,120,{columns:2,rows:2,mip:3,guard:2,sizing:'power2'});
const variants = {T_Orbit:p.source,T_Trial:p.candidate,T_Aligned:p.output,
  T_PotTrial:p2.candidate,T_PotAligned:p2.output};
assert.deepEqual(Object.keys(report.results).sort(),Object.keys(variants).sort());
for (const [name,layout] of Object.entries(variants)) {
  const row=report.results[name];
  assert.equal(row.class,'Texture2D');
  assert.deepEqual(row.imported,[layout.width,layout.height]);
  assert.equal(typeof row.srgb,'boolean');
  assert(row.mipSetting && row.uAddress && row.vAddress);
}
console.log('UE '+report.engine+' dimensions and import metadata checked. No rendered or cooked mip claim.');
