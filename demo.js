'use strict';
// A synthetic four-frame texture. Adjacent environments have contrasting
// tints, so the corners are useful even when no user image is available.
(function(root) {
  const palettes = [
    [[4,32,52],[8,119,147],[92,252,211],[213,255,240]],
    [[52,15,47],[163,48,74],[255,119,71],[255,236,164]],
    [[53,26,40],[173,86,35],[255,190,66],[255,253,194]],
    [[25,17,62],[75,49,170],[176,116,255],[248,219,255]]
  ];
  function mix(a,b,t) {
    t = Math.max(0,Math.min(1,t));
    return a.map((c,i)=>c*(1-t)+b[i]*t);
  }
  function sample(x,y,phase) {
    const [night,mid,light,white] = palettes[phase];
    const theta = -0.53+phase*0.32;
    const u = Math.cos(theta)*x+Math.sin(theta)*y;
    const v = Math.cos(theta)*y-Math.sin(theta)*x;
    const r = Math.hypot(u,v);
    const a = Math.atan2(v,u);
    const orbit = Math.hypot(u,v*3.2);
    const sky = 0.16 + 0.18*Math.cos(4*a+6*r+phase) + 0.68*(1-r);
    let colour = mix(night,mid,sky);
    colour = mix(colour,light,0.56*Math.exp(-7*Math.abs(r-.56)));
    const grain = Math.sin((x+3)*165.23+(y+2)*766.77+phase)*12897.455;
    if (Math.max(Math.abs(x),Math.abs(y))<.94 && grain-Math.floor(grain)>.979) colour = mix(colour,white,0.69);
    if (Math.abs(orbit-.89)<.043 && v<0) colour = light;
    if (r<.58) {
      const z = Math.sqrt(1-(r/.58)**2);
      const lambert = .32*z - .62*u - 1.21*v;
      const bands = Math.sin(27*v+2*Math.sin(7*u+phase)+phase*2+z*4);
      const field = lambert+.11*bands+.04*Math.sin(50*v+9*u);
      colour = field<.35 ? mix(night,mid,(field+.23)*1.8)
        : field<.77 ? mix(mid,light,(field-.35)*2.4) : mix(light,white,(field-.77)*3);
      colour = mix(colour,light,Math.pow(1-z,2.1));
    }
    if (v>=0 && orbit<.98 && orbit>.71)
      colour = mix(colour,orbit>.92||orbit<.77 ? light : white,orbit>.80 && orbit<.85 ? .12 : .94);
    for(const [sx,sy,scale] of [[.56,-.63,.15],[-.63,.58,.1],[-.7,-.59,.06]]) {
      const dx=Math.abs(x-sx),dy=Math.abs(y-sy);
      if((Math.sqrt(dx)+Math.sqrt(dy))**2<scale) colour=white;
    }
    return [...colour.map(Math.round),255];
  }
  function demo() {
    const bytes = new Uint8Array(120*120*4);
    for(let y=0;y<120;y++) for(let x=0;x<120;x++) {
      const phase = Math.floor(y/60)*2+Math.floor(x/60);
      bytes.set(sample((x%60-29.5)/30,(y%60-29.5)/30,phase),4*(y*120+x));
    }
    return {width:120,height:120,bytes};
  }
  if(typeof module!=='undefined' && module.exports) module.exports=demo;
  else root.makeAtlasDemo=demo;
})(globalThis);
