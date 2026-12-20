'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {spawnSync}=require('node:child_process');
const job=require('../job.js');
const png=require('../png.js');
const spec={columns:2,rows:2,guard:4,mip:3,mode:'centers'};

test('never rounds away an input column or hides an invalid grid',()=>{
  assert.throws(()=>job.plan(119,120,spec),/divisib/);
  assert.throws(()=>job.plan(120,120,{...spec,guard:-1}),RangeError);
  assert.throws(()=>job.plan(120,120,{...spec,rows:0}),RangeError);
  assert.throws(()=>job.plan(120,120,{...spec,mip:NaN}),RangeError);
  const result=job.plan(120,120,spec);
  assert.equal(result.candidate.maxForeign,399/1024);
  assert.equal(result.output.maxForeign,0);
  assert.equal(result.output.width,144);
  assert.equal(result.output.height,144);
  assert.equal(result.frames.length,4);
  assert.deepEqual(result.frames[1].rect,[78,6,60,60]);
  assert.deepEqual(result.frames[1].uv,[78.5/144,6.5/144,137.5/144,65.5/144]);
});

test('linked CLI audit and repair keep colours, use matching UVs, and refuse overwrites', async (t)=>{
  const dir=mkdtempSync(join(tmpdir(),'atlas-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'图 集.png');
  const bytes=Uint8Array.from({length:120*120*4},(_,i)=>i%251);
  await png.encode({width:120,height:120,bytes}).then(buf=>writeFileSync(file,buf));
  const run=(...args)=>spawnSync(process.execPath,[join(__dirname,'../bin/atlas.cjs'),file,...args],
    {encoding:'utf8',cwd:dir,timeout:15000});
  const audit=run('2','2','3','4');
  assert.equal(audit.status,1,audit.stderr);
  assert.equal(JSON.parse(audit.stdout).candidate.maxForeign,399/1024);
  assert.equal(run('2','2','3','6').status,0);
  assert.equal(run('2','2','3','5').status,3);
  const power=run('2','2','3','4','--pot');
  assert.equal(power.status,1);
  assert.equal(JSON.parse(power.stdout).output.width,256);
  assert.equal(run('2','2','3','4','--edges').status,1);
  assert.equal(run('2','2','3','4','--edegs').status,2);
  assert.equal(run('7','2','3','4').status,2);
  assert.equal(run('2','2','3','4','--out').status,2);
  assert.equal(existsSync(join(dir,'fixed.png')),false);
  const built=run('2','2','3','4','--out','fixed');
  assert.equal(built.status,0,built.stderr);
  const report=JSON.parse(readFileSync(join(dir,'fixed.json'),'utf8'));
  const out=await png.decode(readFileSync(join(dir,'fixed.png')));
  assert.deepEqual([out.width,out.height],[144,144]);
  for(const [i,frame] of report.frames.entries()) {
    const [x,y,w,h]=frame.rect;
    for(let dy=-6;dy<h+6;dy++) for(let dx=-6;dx<w+6;dx++){
      const sx=i%2*60+Math.min(59,Math.max(0,dx)),sy=Math.floor(i/2)*60+Math.min(59,Math.max(0,dy));
      const si=(sx+sy*120)*4,di=((y+dy)*144+x+dx)*4;
      for(let c=0;c<4;c++) assert.equal(out.bytes[di+c],bytes[si+c]);
    }
  }
  assert.equal(run('2','2','1','4','--out','fixed').status,2);
  writeFileSync(join(dir,'held.json'),'keep');
  assert.equal(run('2','2','3','4','--out','held').status,2);
  assert.equal(readFileSync(join(dir,'held.json'),'utf8'),'keep');
  assert.equal(existsSync(join(dir,'held.png')),false);
  assert.equal(run('2','2','3','4','--out','图 集').status,2);
  assert.deepEqual([...(await png.decode(readFileSync(file))).bytes],[...bytes]);
});
