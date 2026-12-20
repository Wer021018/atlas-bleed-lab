import assert from 'node:assert/strict';
import job from '../job.js';

// Independent pixel experiment. Paint the top-left cell (with its guards)
// white. Paint all other cells black. No reuse of the analytical tap code.
function measure(side,margin) {
  let n=(side+2*margin)*2;
  let img=Float64Array.from({length:n*n},(_,i)=>Number(i%n<n/2 && i/n<n/2));
  const centre=margin+side-.5;
  const owned=[];
  for(let mip=0;mip<=3;mip++) {
    const texel=centre/(2**mip)-.5;
    const i=Math.floor(texel), w=texel-i;
    const row=y=>img[y*n+i]*(1-w)+img[y*n+i+1]*w;
    owned.push(row(i)*(1-w)+row(i+1)*w);
    if(mip===3 || n%2) break;
    const next=new Float64Array(n*n/4);
    for(let y=0;y<n;y+=2) for(let x=0;x<n;x+=2) {
      const k=y*n+x;
      next[y*n/4+x/2]=(img[k]+img[k+1]+img[k+n]+img[k+n+1])/4;
    }
    img=next;
    n/=2;
  }
  return owned;
}
function compare(side,guard,sizing='compact') {
  const {candidate,output}=job.plan(2*side,2*side,{columns:2,rows:2,mip:3,guard,sizing});
  const trial=measure(side,guard), fixed=measure(side,output.spec.left);
  assert.deepEqual(trial,candidate.levels.filter(l=>l.status!=='unknown').map(l=>1-l.foreign));
  assert.deepEqual(fixed,[1,1,1,1]);
  assert.equal(output.maxForeign,0);
  return {trial,output:1-fixed[3],m3:trial.length<4?null:1-trial[3]};
}

export function evaluate() {
  const original=compare(60,4), pot=compare(60,2,'power2');
  const sourceWeight=original.m3;
  assert.equal(sourceWeight,399/1024);
  return {
    scope:'2 x 2, centres, M0 through M3. Independently reduced binary ownership masks.',
    known:{frame:0,xy:[63.5,63.5],ownedTexels:original.trial,sourceWeight},
    control:{aligned64:compare(64,4).m3,compact:original.output,power2:pot.output,
      power2Trial:pot.m3,odd:compare(60,5).m3},
    assertions:[
      {reading:'Four copied pixels always isolate this 60 px frame through M3.',agrees:sourceWeight===0},
      {reading:'The M3 contribution of other frames is 399/1024 at the witness.',agrees:sourceWeight===399/1024}
    ]
  };
}
