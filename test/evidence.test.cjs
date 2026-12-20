'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

test('a valid citation cannot turn an incorrect reading into a correct result',async()=>{
  const {evaluate}=await import('../replay/evaluate.mjs');
  const packet=evaluate();
  assert.equal(packet.known.sourceWeight,399/1024);
  assert.equal(packet.known.ownedTexels[3],625/1024);
  assert.equal(packet.assertions[0].agrees,false);
  assert.equal(packet.assertions[1].agrees,true);
  assert.equal(packet.control.aligned64,0);
  assert.equal(packet.control.compact,0);
  assert.equal(packet.control.power2,0);
  assert.equal(packet.control.power2Trial,87/256);
  assert.equal(packet.control.odd,null);
});
