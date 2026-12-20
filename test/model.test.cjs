'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const lab = require('../atlas.js');

const square = (side, guard = 4) => ({
  width: side, height: side, columns: 2, rows: 2,
  left: guard, right: guard, top: guard, bottom: guard
});

test('the first two reductions can hide a mixed block at the third', () => {
  const a = lab.audit(square(60), 3);
  assert.equal(a.status, 'risk');
  assert.equal(a.firstRisk, 3);
  assert.deepEqual(a.levels.map(row => row.foreign), [0, 0, 0, 399 / 1024]);
  const m = a.levels[3];
  assert.equal(m.x.foreign, 7 / 32);
  assert.equal(m.x.at, 63.5);
  assert.equal(m.y.at, 63.5);
  assert.deepEqual(m.x.taps.map(t => [t.start, t.end, t.weight, t.owned]),
    [[56, 64, 9 / 16, 8], [64, 72, 7 / 16, 4]]);
  assert.equal(m.frame, 0);
});

test('same 4 px padding and mip cap, but the 72 px pitch aligns', () => {
  const a = lab.audit(square(64), 3);
  assert.equal(a.status, 'clear');
  assert.equal(a.firstRisk, null);
  assert.equal(a.maxForeign, 0);
  assert.equal(a.width, 144);
});

test('edge coordinates can already mix four owners at level zero', () => {
  assert.equal(lab.audit(square(12, 0), 0).status, 'clear');
  assert.equal(lab.audit(square(12, 0), 0, 'edges').maxForeign, 0.75);
  assert.equal(lab.audit(square(12, 0), 1).maxForeign, 7 / 16);
});

test('unsupported odd reductions stay undecided unless a leak is already known', () => {
  const unclear = lab.audit(square(61), 3);
  assert.equal(unclear.status, 'unknown');
  assert.equal(unclear.levels[2].foreign, null);
  assert.equal(unclear.maxForeign, null);
  assert.equal(lab.audit(square(61, 0), 3).status, 'risk');
  assert.equal(lab.audit(square(61, 0), 3).firstRisk, 1);
});

test('clamping at the outer atlas edge cannot invent a neighbouring frame', () => {
  const one = {width: 8, height: 8, columns: 1, rows: 1};
  assert.equal(lab.audit(one, 3, 'edges').maxForeign, 0);
  assert.equal(lab.audit({...one, columns: 2}, 3).maxForeign, 7 / 16);
  assert.equal(lab.audit({...one, rows: 2}, 3).maxForeign, 7 / 16);
});

test('recommended pitch covers all requested mips and retains content resolution', () => {
  assert.deepEqual(lab.recommend(square(60), 3), square(60, 6));
  assert.deepEqual(lab.recommend(square(64), 3), square(64, 4));
  assert.deepEqual(lab.recommend(square(19), 0), square(19, 0));
  assert.deepEqual(lab.recommend(square(19), 0, 'edges'), square(19, 1));
  const tall = {width: 9, height: 11, columns: 4, rows: 1};
  assert.deepEqual(lab.recommend(tall, 2), {...tall, left: 3, right: 4, top: 0, bottom: 1});
  for (const mode of ['centers', 'edges']) {
    for (let n = 1; n <= 61; n++) {
      for (let level = 0; level <= 6; level++) {
        const plan = lab.recommend({width:n, height:62-n, columns:1+n%5, rows:3},level,mode);
        assert.equal(lab.audit(plan, level, mode).status, 'clear');
      }
    }
  }
});

test('metadata maps row-major frames to the correct texel centres and pixel edges', () => {
  const def = {width: 2, height: 1, columns: 3, rows: 2, left: 1, right: 1, top: 1, bottom: 0};
  const all = lab.frames(def);
  assert.equal(all.length, 6);
  assert.deepEqual(all[4].rect, [5,3,2,1]);
  assert.deepEqual(all[4].uv, [5.5/12, 3.5/4, 6.5/12, 3.5/4]);
  assert.deepEqual(lab.frames(def, 'edges')[4].uv, [5/12, 3/4, 7/12, 4/4]);
});

test('a transparent coloured texel keeps its invisible RGB in the extruded corners', () => {
  const input = Uint8Array.from([1,2,3,0, 4,5,6,128, 7,8,9,255, 10,11,12,55]);
  const out = lab.extrude(input, square(1,1));
  assert.equal(out.length, 6*6*4);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    const base = 4 * (Number(x>=3) + 2*Number(y>=3));
    const pos = 4*(x+6*y);
    assert.deepEqual([...out.slice(pos, pos+4)], [...input.slice(base, base+4)]);
  }
  assert.throws(() => lab.extrude(input.subarray(0,12), square(1,1)));
});

test('reject malformed grid, excess allocation, unsupported mode and fractional mip', () => {
  for (const x of [{columns:0}, {height:2.5}, {top:-1}, {right:NaN}, {width:'60'}, {rows:50000}]) {
    assert.throws(() => lab.audit({...square(60),...x},3), RangeError);
  }
  for (const x of [2.5, -1, 9, null, Infinity]) assert.throws(() => lab.audit(square(16),x), RangeError);
  assert.throws(() => lab.audit(square(16),2,'bad'), RangeError);
  assert.throws(() => lab.extrude(new Uint8Array(4), {...square(1), columns:1, rows:1,
    top:2048,bottom:2048,left:2048,right:2048}), RangeError);
});
