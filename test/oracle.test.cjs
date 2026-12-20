'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const lab = require('../atlas.js');

// Different oracle: physically mark every foreign texel as 1, box-reduce
// the arrays, then sample the full rectangle on a half-pixel lattice.
// This lattice contains all bilinear breakpoints and all input endpoints.
function measured(plan, mip, edges) {
  const {columns, rows, left, top, right, bottom, width, height} = plan;
  const sx = width+left+right, sy = height+top+bottom;
  let max = 0;
  for (let cell = 0; cell < columns*rows; cell++) {
    const cx = cell%columns, cy = Math.floor(cell/columns);
    let image = Array.from({length:rows*sy}, (_, y) =>
      Float64Array.from({length:columns*sx}, (_, x) =>
        Math.floor(x/sx)===cx && Math.floor(y/sy)===cy ? 0 : 1));
    for (let i=0;i<mip;i++) {
      image = Array.from({length:image.length/2}, (_,y) =>
        Float64Array.from({length:image[0].length/2}, (_,x) =>
          (image[y*2][x*2]+image[y*2][x*2+1]+image[y*2+1][x*2]+image[y*2+1][x*2+1])/4));
    }
    const read = (x,y) => image[Math.max(0,Math.min(y,image.length-1))]
                               [Math.max(0,Math.min(x,image[0].length-1))];
    const first = edges ? 0 : 0.5;
    for (let y=first;y<=height-first;y+=0.5) for (let x=first;x<=width-first;x+=0.5) {
      const u = (cx*sx+left+x)/2**mip-0.5, v = (cy*sy+top+y)/2**mip-0.5;
      const i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j;
      const above = (1-a)*read(i,j)+a*read(i+1,j);
      const below = (1-a)*read(i,j+1)+a*read(i+1,j+1);
      max = Math.max(max, (1-b)*above+b*below);
    }
  }
  return max;
}

test('analytic bound equals full raster reductions even when the worst cell is internal', () => {
  let checks = 0;
  for (const columns of [1,2,3,4]) for (const rows of [1,2,4]) {
    for(let n=1;n<=12;n++) for(const edges of [true,false]) {
      const p = {width:n%5+1,height:n%4+1,columns,rows,left:n%3,right:(n+1)%4,top:n%2,bottom:(n+1)%3};
      const a = lab.audit(p,3,edges?'edges':'centers');
      for (const rec of a.levels) {
        const s = 2**rec.level;
        if (columns*(p.width+p.left+p.right)%s || rows*(p.height+p.top+p.bottom)%s) {
          assert.equal(rec.status,'unknown');
        } else {
          assert.equal(rec.foreign,measured(p,rec.level,edges),JSON.stringify({p,edges,rec}));
          checks++;
        }
      }
    }
  }
  assert.ok(checks >= 400);
});
