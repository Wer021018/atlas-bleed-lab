'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {deflateSync, inflateSync, crc32} = require('node:zlib');
const png = require('../png.js');

function chunk(tag, content) {
  const data = Buffer.from(content), h = Buffer.alloc(8), c = Buffer.alloc(4);
  h.writeUInt32BE(data.length);
  h.write(tag,4);
  c.writeUInt32BE(crc32(Buffer.concat([Buffer.from(tag),data])));
  return Buffer.concat([h,data,c]);
}
function fixture(width,height,type,rows,extras = [], depth = 8) {
  const h = Buffer.alloc(13);
  h.writeUInt32BE(width);
  h.writeUInt32BE(height,4);
  h[8]=depth;
  h[9]=type;
  const z=deflateSync(Buffer.from(rows));
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),
    ...extras,chunk('IDAT',z.subarray(0,3)),chunk('IDAT',z.subarray(3)),chunk('IEND',[])]);
}

test('each row filter decodes, including arithmetic wrap and Paeth', async () => {
  // Each pixel is grayscale. Decoded rows are identical after the first.
  const bytes=fixture(3,5,0,[0,20,50,10, 1,20,30,216, 2,0,0,0,
    3,10,15,236, 4,0,0,0]);
  const out = await png.decode(bytes);
  assert.equal(out.width,3);
  assert.equal(out.height,5);
  assert.deepEqual([...out.bytes],Array(5).fill([20,20,20,255,50,50,50,255,10,10,10,255]).flat());
});

test('RGB color key, gray+alpha and indexed transparency expand to RGBA8', async () => {
  const rgb = await png.decode(fixture(2,1,2,[0,9,5,6,6,5,9],[chunk('tRNS',[0,9,0,5,0,6])]));
  assert.deepEqual([...rgb.bytes],[9,5,6,0,6,5,9,255]);
  const ga = await png.decode(fixture(1,1,4,[0,90,8]));
  assert.deepEqual([...ga.bytes],[90,90,90,8]);
  const pal = await png.decode(fixture(2,1,3,[0,0,1],[chunk('PLTE',[1,2,3,4,5,6]),chunk('tRNS',[0])]));
  assert.deepEqual([...pal.bytes],[1,2,3,0,4,5,6,255]);
});

test('output encoded bytes have standard CRC, inflate with native zlib and preserve transparent RGB', async () => {
  const bytes = [17,43,243,0,55,11,1,99,7,6,5,3,4,5,6,255];
  const source = fixture(2,2,6,[0,...bytes.slice(0,8),0,...bytes.slice(8)],
    [chunk('sRGB',[0]),chunk('tEXt',Buffer.from('Name\x00dummy'))]);
  const src=await png.decode(source);
  const encoded=Buffer.from(await png.encode(src));
  assert.equal(encoded.includes(Buffer.from('dummy')),false);
  assert.equal(encoded.includes(chunk('sRGB',[0])),true);
  let i=8; const parts=[];
  while (i < encoded.length) {
    const length = encoded.readUInt32BE(i);
    assert.equal(crc32(encoded.subarray(i+4,i+8+length)),encoded.readUInt32BE(i+8+length));
    if (encoded.toString('ascii',i+4,i+8)==='IDAT') parts.push(encoded.subarray(i+8,i+8+length));
    i+=length+12;
  }
  assert.equal(i,encoded.length);
  assert.deepEqual([...inflateSync(Buffer.concat(parts))],[0,...bytes.slice(0,8),0,...bytes.slice(8)]);
  assert.deepEqual([...(await png.decode(encoded)).bytes],bytes);
});

test('rejects malformed input, bad CRC, palette gaps, animated data and excess output', async () => {
  const small = fixture(1,1,0,[0,1]);
  const bad = Buffer.from(small);
  bad[20] ^= 1;
  for (const bytes of [bad, small.slice(0,-1), Buffer.alloc(50), fixture(1,1,0,[5,0]),
    fixture(1,1,3,[0,1],[chunk('PLTE',[11,12,13])]),fixture(1,1,6,[0,1]),
    fixture(1,1,0,[0,1],[chunk('acTL',Buffer.alloc(8))]),
    fixture(1,1,0,[0,0,1],[],16),fixture(1,1,0,Buffer.alloc(90000)),
    fixture(100000,40000,0,[0,1])]) {
    await assert.rejects(png.decode(bytes), /PNG/);
  }
  await assert.rejects(png.encode({width:3,height:3,bytes:new Uint8Array(8)}),/RGBA/);
});
