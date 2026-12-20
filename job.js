'use strict';

(function(root) {
  const model = typeof module === 'undefined' ? root.Atlas : require('./atlas.js');

  function plan(w, h, {columns, rows, mip, guard, mode='centers', sizing='compact'}) {
    model.checkSize(w,h);
    if (![columns,rows].every(n => Number.isInteger(n) && n >= 1 && n <= 128))
      throw new RangeError('Grid dimensions must be integers from 1 to 128');
    if (w % columns || h % rows)
      throw new RangeError('Source size must be divisible by the grid dimensions');
    if (!Number.isInteger(guard)) throw new RangeError('Missing or non-integer guard');
    const spec = {width:w/columns,height:h/rows,columns,rows,
      left:guard,right:guard,top:guard,bottom:guard};
    const candidate = model.audit(spec,mip,mode);
    const best = model.recommend(spec,mip,mode);
    if (sizing==='power2') {
      if (![columns,rows].every(n=>(n&(n-1))===0))
        throw new RangeError('For an equal grid, each axis count must be a power of two');
      function expand(size,extra) {
        const total = 2**Math.ceil(Math.log2(size+extra))-size;
        return [Math.floor(total/2),Math.ceil(total/2)];
      }
      [best.left,best.right] = expand(best.width,best.left+best.right);
      [best.top,best.bottom] = expand(best.height,best.top+best.bottom);
    } else if (sizing!=='compact') throw new RangeError('Unknown sizing mode');
    const output = model.audit(best,mip,mode);
    model.checkSize(output.width,output.height);
    if (output.status !== 'clear') throw new Error('Unable to verify aligned pitch');
    return {
      schema:'atlas-bleed-lab/v1', sizing, source:{width:w,height:h},
      coordinates:'top-left origin, rows first; rect = x,y,width,height in pixels; uv = u0,v0,u1,v1 on output',
      filter:'whole-sheet 2x2 box chain, bilinear clamp; foreign is source weight, not colour error',
      candidate, output, frames:model.frames(output.spec,mode)
    };
  }

  const api = Object.freeze({plan});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AtlasJob = api;
})(globalThis);
