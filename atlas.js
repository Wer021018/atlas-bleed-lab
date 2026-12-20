'use strict';

// Standalone in a browser or Node. Pixel coordinates use the top-left *edge*
// of the whole atlas as (0,0). A base pixel centre is at (i + 0.5,j + 0.5).
(function (root) {
  function integer(n, low, high, name) {
    if (!Number.isInteger(n) || n < low || n > high)
      throw new RangeError(name + ' must be an integer in ' + low + '…' + high);
    return n;
  }

  function layout(spec, mip, mode) {
    const p = {};
    integer(mip, 0, 8, 'mip');
    if (mode !== 'edges' && mode !== 'centers') throw new RangeError('Unknown UV mode');
    for (const name of ['width','height']) p[name] = integer(spec[name], 1, 8192, name);
    for (const name of ['columns','rows']) p[name] = integer(spec[name], 1, 128, name);
    if (p.columns * p.rows > 4096) throw new RangeError('Maximum 4096 frames');
    for (const name of ['left','right','top','bottom'])
      p[name] = integer(spec[name] === undefined ? 0 : spec[name], 0, 2048, name);
    const dx = p.width + p.left + p.right;
    const dy = p.height + p.top + p.bottom;
    return { p, dx, dy, width: p.columns * dx, height: p.rows * dy, inset: mode === 'centers' ? 0.5 : 0 };
  }

  // A box-filtered indicator for ownership of one frame rises, plateaus and
  // falls. Linear interpolation keeps this shape. Its minimum on a subinterval
  // occurs at an endpoint. X and Y ownership multiply for a rectangular frame.
  function axis(n, pitch, padding, size, s, inset) {
    let worst;
    for (let cell = 0; cell < n; cell++) {
      const begin = cell * pitch;
      for (const at of [begin + padding + inset, begin + padding + size - inset]) {
        const m = at / s - 0.5;
        const i = Math.floor(m);
        const f = m - i;
        let own = 0;
        const taps = [];
        for (const [j, weight] of [[i,1 - f],[i + 1,f]]) {
          if (!weight) continue;
          const start = Math.min(n * pitch - s, Math.max(0, j * s));
          const end = start + s;
          const owned = Math.max(0, Math.min(end, begin + pitch) - Math.max(start, begin));
          own += weight * owned / s;
          taps.push({ start, end, weight, owned });
        }
        if (!worst || 1 - own > worst.foreign) worst = { cell, at, foreign: 1 - own, taps };
      }
    }
    return worst;
  }

  function audit(spec, mip, mode = 'centers') {
    const {p, dx, dy, width, height, inset} = layout(spec, mip, mode);
    const levels = [];
    let firstRisk = null, firstUnknown = null, peak = 0;
    for (let level = 0; level <= mip; level++) {
      const s = 2 ** level;
      if (width % s || height % s) {
        firstUnknown ??= level;
        levels.push({level, status:'unknown', foreign:null});
        continue;
      }
      const x = axis(p.columns, dx, p.left, p.width, s, inset);
      const y = axis(p.rows, dy, p.top, p.height, s, inset);
      const foreign = 1 - (1 - x.foreign) * (1 - y.foreign);
      if (foreign > 0) firstRisk ??= level;
      if (foreign > (levels[peak]?.foreign ?? 0)) peak = level;
      levels.push({level, status:foreign > 0 ? 'risk' : 'clear', foreign,
        frame:y.cell * p.columns + x.cell, x, y});
    }
    return { spec:p, mode, mip, width, height, pitch:[dx,dy], firstRisk, firstUnknown,
      status:firstRisk !== null ? 'risk' : firstUnknown !== null ? 'unknown' : 'clear',
      maxForeign:firstUnknown === null ? levels[peak].foreign : null, peakKnownLevel:peak, levels };
  }

  // The leanest *aligned* pitch with a half-footprint on each internal
  // border. Unused odd texels go on the right/bottom. Clamp handles outer edges.
  function recommend(spec, mip, mode = 'centers') {
    const {p, inset} = layout(spec, mip, mode);
    const s = 2 ** mip;
    function pads(size, n) {
      const margin = n > 1 ? Math.ceil(s / 2 - inset) : 0;
      const extra = Math.ceil((size + 2 * margin) / s) * s - size;
      return [Math.floor(extra/2), Math.ceil(extra/2)];
    }
    [p.left,p.right] = pads(p.width,p.columns);
    [p.top,p.bottom] = pads(p.height,p.rows);
    return p;
  }

  function frames(spec, mode = 'centers') {
    const {p, dx, dy, width, height, inset} = layout(spec, 0, mode);
    return Array.from({length:p.columns*p.rows}, (_,index) => {
      const x = index % p.columns * dx + p.left;
      const y = Math.floor(index / p.columns) * dy + p.top;
      return {index, rect:[x,y,p.width,p.height], uv:[(x+inset)/width,(y+inset)/height,
        (x+p.width-inset)/width,(y+p.height-inset)/height]};
    });
  }

  function checkSize(w, h) {
    integer(w, 1, 8192, 'Image width');
    integer(h, 1, 8192, 'Image height');
    if (w * h > 16777216) throw new RangeError('Image exceeds 16,777,216 pixels');
  }

  function extrude(bytes, spec) {
    const {p,dx,dy,width,height} = layout(spec, 0, 'centers');
    checkSize(width,height);
    const inputWidth = p.width * p.columns;
    if (!(bytes instanceof Uint8Array) || bytes.length !== 4 * inputWidth * p.height * p.rows)
      throw new RangeError('Expected a tight row-major RGBA8 grid');
    const out = new Uint8Array(width*height*4);
    for (let y = 0; y < height; y++) {
      const sy = Math.floor(y/dy)*p.height + Math.max(0,Math.min(p.height-1,y%dy-p.top));
      for (let col = 0; col < p.columns; col++) {
        const src = (sy * inputWidth + col * p.width)*4;
        const dest = (y * width + col * dx)*4;
        const limit = dest + p.left*4;
        out.set(bytes.subarray(src, src+4*p.width),limit);
        for (let i = dest; i < limit; i+=4) out.copyWithin(i,limit,limit+4);
        const last = limit + (p.width-1)*4;
        for (let i = last+4; i < dest+dx*4; i+=4) out.copyWithin(i,last,last+4);
      }
    }
    return out;
  }

  const api = Object.freeze({audit,recommend,frames,extrude,checkSize});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Atlas = api;
})(globalThis);
