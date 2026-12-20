'use strict';

// RGBA data must survive an unassociated-alpha round trip. Canvas alone
// loses transparent RGB. Only the visual preview goes through a canvas.
(function(root) {
  const atlas = typeof module === 'undefined' ? root.Atlas : require('./atlas.js');
  const sig = Uint8Array.of(137,80,78,71,13,10,26,10);
  const keep = new Set(['cHRM','gAMA','sRGB','cICP','mDCV','cLLI','pHYs']);
  const table = Uint32Array.from({length:256}, (_,i) => {
    let c = i;
    for(let j=0;j<8;j++) c = (c>>>1) ^ ((c&1) ? 0xedb88320 : 0);
    return c>>>0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i=0;i<bytes.length;i++) c = (c>>>8) ^ table[(c^bytes[i])&255];
    return (c^0xffffffff)>>>0;
  }
  function requirePng(ok, why) {
    if (!ok) throw new Error('PNG: ' + why);
  }
  function concat(chunks) {
    const bytes=new Uint8Array(chunks.reduce((total,x)=>total+x.length,0));
    let pos=0;
    for (const c of chunks) { bytes.set(c,pos); pos+=c.length; }
    return bytes;
  }
  function chunk(name,data) {
    const out = new Uint8Array(data.length+12);
    const view = new DataView(out.buffer);
    view.setUint32(0,data.length);
    out.set(Uint8Array.from(name, c=>c.charCodeAt(0)),4);
    out.set(data,8);
    view.setUint32(data.length+8, crc32(out.subarray(4,data.length+8)));
    return out;
  }
  async function expand(src,len) {
    const buf=new Uint8Array(len);
    const source=new Blob(src).stream().pipeThrough(new DecompressionStream('deflate'));
    const reader=source.getReader();
    let total=0;
    try {
      while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        if(total+value.length>len) {
          await reader.cancel();
          throw new Error('too many pixels');
        }
        buf.set(value,total);
        total+=value.length;
      }
    } catch {
      throw new Error('PNG: invalid or excessive decompressed data');
    }
    requirePng(total===len,'truncated pixel data');
    return buf;
  }
  function paeth(a,b,c) {
    const p=a+b-c;
    const x=Math.abs(p-a),y=Math.abs(p-b),z=Math.abs(p-c);
    return x<=y && x<=z ? a : y<=z ? b : c;
  }

  async function decode(data) {
    requirePng(data instanceof Uint8Array && data.length<=80*1024*1024 &&
      sig.every((x,i)=>data[i]===x),'expected a PNG file under 80 MiB');
    const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
    let width,height,type,palette,key,ended=false;
    const z=[],meta=[];
    let i=8, chunks=0;
    while (i+12<=data.length) {
      const len=view.getUint32(i);
      requirePng(++chunks<=8192 && i+12+len<=data.length, 'invalid chunk layout');
      const name = String.fromCharCode(...data.subarray(i+4,i+8));
      const part=data.subarray(i+8,i+8+len);
      requirePng(crc32(data.subarray(i+4,i+8+len))===view.getUint32(i+len+8),'chunk checksum');
      requirePng(name==='IHDR' || width,'missing header');
      if(name==='IHDR') {
        requirePng(i===8 && part.length===13,'invalid header');
        width=view.getUint32(i+8);
        height=view.getUint32(i+12);
        try { atlas.checkSize(width,height); } catch(e) { throw new Error('PNG: '+e.message); }
        type=part[9];
        requirePng(part[8]===8 && [0,2,3,4,6].includes(type) &&
          part[10]===0 && part[11]===0 && part[12]===0,'use non-interlaced 8-bit PNG');
      } else if(name==='IDAT') z.push(part);
      else if(name==='IEND') {
        requirePng(!len && i+12===data.length, 'trailing data');
        ended=true;
        break;
      } else if(name==='PLTE') {
        requirePng(len>0 && !(len%3) && len<=768,'invalid palette');
        palette=part;
      } else if(name==='tRNS') {
        requirePng((type===3 && palette && len<=palette.length/3) ||
          (type===2 && len===6) || (type===0 && len===2),'invalid transparency');
        key=part;
      } else if(name==='acTL') throw new Error('PNG: export animation as a flat sheet first');
      else if(name==='iCCP') throw new Error('PNG: convert ICC input to sRGB first');
      else if(keep.has(name)) {
        requirePng(len<=64 && !meta.some(m=>m.name===name),'invalid colour or scale metadata');
        meta.push({name,data:Uint8Array.from(part)});
      } else requirePng(/^[a-z][a-zA-Z]{3}$/.test(name),'unknown critical chunk');
      i+=len+12;
    }
    requirePng(ended && z.length,'missing pixels or end chunk');
    const n=({0:1,2:3,3:1,4:2,6:4})[type];
    const stride=n*width+1;
    const raw=await expand(z,stride*height);
    const bytes=new Uint8Array(width*height*4);
    let dst=0;
    for (let y=0;y<height;y++) {
      const filter=raw[y*stride];
      requirePng(filter<=4,'unknown filter');
      let k=y*stride+1;
      for(let x=0;x<width;x++,k+=n) {
        for(let t=k;t<k+n;t++) {
          const a=x ? raw[t-n] : 0, b=y ? raw[t-stride] : 0;
          const c=x&&y ? raw[t-stride-n] : 0;
          raw[t]+=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>>1:paeth(a,b,c);
        }
        if(type===3) {
          const row=raw[k]*3;
          requirePng(palette && row+2<palette.length,'palette entry out of range');
          bytes[dst++]=palette[row]; bytes[dst++]=palette[row+1]; bytes[dst++]=palette[row+2];
          bytes[dst++]=key?.[raw[k]]??255;
        } else {
          const gray = type===0||type===4;
          const r=raw[k], g=gray?r:raw[k+1], b=gray?r:raw[k+2];
          const match = key && r===key[1]+key[0]*256 && (gray ||
            (g===key[3]+key[2]*256 && b===key[5]+key[4]*256));
          bytes[dst++]=r; bytes[dst++]=g; bytes[dst++]=b;
          bytes[dst++]=type===4||type===6?raw[k+n-1]:match?0:255;
        }
      }
    }
    return {width,height,bytes,meta};
  }

  async function encode({width,height,bytes,meta=[]}) {
    atlas.checkSize(width,height);
    requirePng(bytes instanceof Uint8Array && bytes.length===width*height*4,'wrong RGBA length');
    const h=new Uint8Array(13), header=new DataView(h.buffer);
    header.setUint32(0,width); header.setUint32(4,height); h[8]=8; h[9]=6;
    const raw=new Uint8Array((width*4+1)*height);
    for (let y=0;y<height;y++)
      raw.set(bytes.subarray(y*width*4,(y+1)*width*4), (width*4+1)*y+1);
    const compressed = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    const body=new Uint8Array(await new Response(compressed).arrayBuffer());
    const preserved=meta.filter(m=>keep.has(m.name)).map(m=>chunk(m.name,m.data));
    return concat([sig,chunk('IHDR',h),...preserved,chunk('IDAT',body),chunk('IEND',[])]);
  }

  const api=Object.freeze({decode,encode});
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else root.AtlasPNG=api;
})(globalThis);
