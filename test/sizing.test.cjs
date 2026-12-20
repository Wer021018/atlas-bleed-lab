'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {plan}=require('../job.js');

test('power-of-two mode preserves a regular grid and the source texels',()=>{
  const options={mip:3,columns:2,rows:2,guard:2,sizing:'power2'};
  const p=plan(120,120,options);
  assert.equal(p.candidate.width,128);
  assert.equal(p.candidate.maxForeign,87/256);
  assert.equal(p.output.maxForeign,0);
  assert.equal(p.sizing,'power2');
  assert.equal(p.output.width,256);
  assert.equal(p.output.height,256);
  assert.deepEqual(p.frames[3].rect,[162,162,60,60]);
  const edge=plan(61,54,{...options,columns:1,rows:2,mode:'edges'});
  assert.deepEqual(edge.output.pitch,[64,64]);
  assert.deepEqual(edge.frames[0].rect,[1,18,61,27]);
  assert.equal(edge.output.maxForeign,0);
  assert.throws(()=>plan(120,120,{...options,columns:3}),/power of two/);
  assert.throws(()=>plan(120,120,{...options,sizing:'medical'}),/sizing/);
  assert.throws(()=>plan(4096,4096,options),/exceeds/);
});

test('alignment and containment across rectangular power-of-two grids',()=>{
  for (const mode of ['centers','edges']) for (const n of [1,2,4,8]) for (const mip of [0,1,2,3,4,5,6,7,8]) {
    const p=plan(39*n,84,{columns:n,rows:4,mip,mode,guard:2,sizing:'power2'});
    assert.equal(p.output.maxForeign,0);
    for(const size of [p.output.width,p.output.height]){
      assert.equal(size&(size-1),0);
      assert.equal(size%(2**mip),0);
    }
  }
});
