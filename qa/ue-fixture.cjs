'use strict';
const fs = require('node:fs');
const path = require('node:path');
const model = require('../atlas.js');
const job = require('../job.js');
const png = require('../png.js');
const demo = require('../demo.js');
async function write(dir) {
  if (!dir) throw Error('Provide a scratch .uproject directory');
  const out=path.join(dir,'SheetProbe');
  fs.mkdirSync(out);
  const source=demo();
  const plan=job.plan(source.width, source.height,{columns:2,rows:2,mip:3,guard:4});
  const pot=job.plan(source.width,source.height,{columns:2,rows:2,mip:3,guard:2,sizing:'power2'});
  for (const [name,info] of Object.entries({T_Orbit:source,T_Trial:plan.candidate,T_Aligned:plan.output,
    T_PotTrial:pot.candidate,T_PotAligned:pot.output})) {
    const {width,height}=info;
    const bytes=info.spec?model.extrude(source.bytes,info.spec):source.bytes;
    fs.writeFileSync(path.join(out,name+'.png'),await png.encode({width,height,bytes}),{flag:'wx'});
  }
}
write(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1;});
