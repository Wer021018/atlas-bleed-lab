'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const set = (id,value) => { $(id).textContent = value; };
  let zh = new URLSearchParams(location.search).get('lang')==='zh';
  const tr = (en,cn) => zh ? cn : en;
  const paint = {risk:'var(--amber)', clear:'var(--mint)', unknown:'var(--blue)'};
  const pct = v => v===null ? '—' : v>0 && v<.0001 ? '<0.01%' : (v*100).toFixed(2)+'%';
  const size = (w,h) => w+' × '+h;
  const raw = document.createElement('canvas');
  let source, name, mode, report, selected, outputView, request=0, busy=false, problem='';

  function setup(image,fileName) {
    source=image;
    name=fileName;
    raw.width=source.width;
    raw.height=source.height;
    const pixels = new Uint8ClampedArray(source.bytes.buffer,source.bytes.byteOffset,source.bytes.length);
    raw.getContext('2d').putImageData(new ImageData(pixels,raw.width,raw.height),0,0);
    outputView=false;
    problem='';
  }

  function reset() {
    request++;
    busy=false;
    for(const [id,value] of Object.entries({cols:2,rows:2,last:3,guard:4})) $(id).value=value;
    mode='centers';
    $('pot').checked=false;
    setup(makeAtlasDemo(),'orbit.png');
    render();
  }

  function translate() {
    document.documentElement.lang=tr('en','zh-CN');
    document.querySelectorAll('[data-zh]').forEach(el=>{
      el.dataset.en??=el.textContent;
      el.textContent=tr(el.dataset.en,el.dataset.zh);
    });
    $('lang').lang=tr('zh-CN','en');
    set('lang',tr('中文','English'));
    render(false);
  }

  function buttons() {
    for(const id of ['save','uv']) $(id).disabled=busy||!report;
    for(const id of ['before','after','centers','edges']) {
      const on = id===mode || id===(outputView?'after':'before');
      $(id).setAttribute('aria-pressed',String(on));
    }
  }
  function fail(message) {
    report=null;
    $('cost').hidden=true;
    for(const id of ['number','outSize','pitch','pad','fixedNumber','status','dims']) set(id,'—');
    for(const id of ['chain','inspect','explain']) set(id,'');
    $('error').hidden=false;
    set('error',message);
    $('canvas').width=1;
    $('location').hidden=true;
    buttons();
  }

  function render(reselect=true) {
    set('source',name+'  ·  '+size(source.width,source.height));
    set('modeNote',mode==='centers'?
      tr('Half a base pixel inside each frame.','各边向内收半个原图像素。'):
      tr('Sample the full frame, including its outer edges.','采样到每帧内容区的外边缘。'));
    if (problem) return fail(problem);
    try {
      report = AtlasJob.plan(source.width,source.height,{
        columns:$('cols').valueAsNumber, rows:$('rows').valueAsNumber,
        guard:$('guard').valueAsNumber, mip:$('last').valueAsNumber, mode, sizing:$('pot').checked?'power2':'compact'
      });
    } catch(e) {
      if(zh && e.message.includes('power of two')) return fail('该模式要求列数、行数都是 2 的幂次，如 1、2、4、8。');
      return fail(zh ? (e.message.includes('divisible')?'原图宽高需要能被列数和行数分别整除。':'请检查输入范围与图像尺寸。 ') + ' '+e.message : e.message);
    }
    $('error').hidden=true;
    const {candidate:c,output:o}=report;
    if (reselect) selected=c.firstUnknown!==null?c.mip:c.peakKnownLevel;
    const s=o.spec;
    document.querySelector('.result').style.setProperty('--tint',paint[c.status]);
    set('status',{clear:tr('Clear','通过'),risk:tr('Bleed risk','有风险'),unknown:tr('Unknown','未知')}[c.status]);
    set('number',pct(c.maxForeign));
    const risk = c.firstRisk!==null;
    set('explain',c.firstUnknown!==null?
      tr('Uneven mip from M'+c.firstUnknown+'. '+(risk?'Risk already at M'+c.firstRisk+'.':'Full bound unknown.'),
         '从 M'+c.firstUnknown+' 开始无法等分。'+(risk?'M'+c.firstRisk+' 已出现跨帧采样。':'无法给出完整上界。')):
      risk?tr('Peak at M'+c.peakKnownLevel+'. First cross-frame sample at M'+c.firstRisk+'.',
        '峰值在 M'+c.peakKnownLevel+'，首次跨帧采样在 M'+c.firstRisk+'。'):
        tr('No cross-frame weight through M'+c.mip+' in this model.','此模型下至 M'+c.mip+' 均无跨帧采样。'));
    set('outSize',size(o.width,o.height));
    $('cost').hidden=!$('pot').checked;
    if ($('pot').checked) {
      const q=Atlas.recommend(c.spec,c.mip,mode);
      const area=q.columns*q.rows*(q.left+q.width+q.right)*(q.top+q.height+q.bottom);
      set('cost',(o.width*o.height/area).toFixed(2)+tr('× the compact pixel count. Check mip settings.',' 倍紧凑方案像素数。请检查 Mip 设置。'));
    }
    set('pitch',size(...o.pitch));
    set('pad',[s.left,s.right,s.top,s.bottom].join(' · '));
    set('fixedNumber',pct(o.maxForeign));
    buttons();
    $('chain').replaceChildren();
    for (const l of c.levels) {
      const btn=document.createElement('button');
      btn.style.setProperty('--tint',paint[l.status]);
      const head=document.createElement('span');
      head.className='stageLabel';
      const weight=document.createElement('b');
      weight.textContent=pct(l.foreign);
      head.append('M'+l.level,weight);
      const bar=document.createElement('span');
      bar.className='bar';
      const fill=document.createElement('span');
      fill.style.width=(l.foreign||0)*100+'%';
      bar.append(fill);
      btn.append(head,bar);
      btn.addEventListener('click',()=>{selected=l.level;outputView=false;inspect();});
      $('chain').append(btn);
    }
    inspect();
  }

  function inspect(){
    buttons();
    if (!report) return;
    Array.from($('chain').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
    const c=report.candidate, l=c.levels[selected];
    const a=document.createElement('b');
    a.textContent='M'+selected+'  ·  ';
    let note;
    if (l.status==='unknown') {
      note=tr('The sheet is not divisible by '+2**selected+' in both axes. Check the actual mip generator.',
        '整图宽高不能同时被 '+2**selected+' 整除，请核对实际的 Mip 生成方式。');
    } else {
      const tap = axis => {
        const spans = new Set(l[axis].taps.filter(t=>t.owned<t.end-t.start)
          .map(t=>'['+t.start+', '+t.end+')'));
        if (!spans.size) return '';
        return axis.toUpperCase()+' '+[...spans].join(' + ')+' → '+pct(l[axis].foreign);
      };
      const desc = [tap('x'),tap('y')].filter(Boolean);
      a.textContent+=tr('Frame ','帧 ')+l.frame+'  @  ('+l.x.at+', '+l.y.at+')  ';
      note=l.foreign===0?tr('All contributing texels belong to this frame or its own guard.',
        '本帧及其扩边以外的像素权重为零。'):desc.join('  ·  ')+tr('. Combined weight ', '，合计 ')+pct(l.foreign)+tr('.','。');
    }
    $('inspect').replaceChildren(a,note);
    draw();
  }
  // Draw the content plus up to eight stretched edge strips per frame.
  // A very large *hypothetical* guard never allocates a full trial atlas.
  function draw() {
    if(!report) return;
    const can=$('canvas'), rect=can.getBoundingClientRect(), ctx=can.getContext('2d');
    const w=rect.width, h=rect.height;
    if(w<=0||h<=0) return;
    const dpr=Math.min(3,window.devicePixelRatio||1);
    can.width=Math.round(w*dpr); can.height=Math.round(h*dpr);
    ctx.scale(dpr,dpr);
    const a=outputView?report.output:report.candidate;
    const p=a.spec, [dx,dy]=a.pitch, level=a.levels[selected];
    const k=Math.min((w-30)/a.width,(h-30)/a.height);
    ctx.translate((w-k*a.width)/2,(h-k*a.height)/2);
    ctx.imageSmoothingEnabled=false;
    const parts=(n,l,r)=>[[0,1,0,l],[0,n,l,n],[n-1,1,l+n,r]].filter(chunk=>chunk[3]);
    const xs=parts(p.width,p.left,p.right),ys=parts(p.height,p.top,p.bottom);
    const rr=v=>Math.round(v*k*dpr)/dpr;
    for(let row=0;row<p.rows;row++) for(let col=0;col<p.columns;col++) {
      const x0=col*dx,y0=row*dy;
      for(const [sx,sw,x,cw] of xs) for(const [sy,sh,y,ch] of ys) {
        const x1=rr(x0+x),y1=rr(y0+y),x2=rr(x0+x+cw),y2=rr(y0+y+ch);
        if(x2===x1||y2===y1) continue;
        ctx.drawImage(raw,col*p.width+sx,row*p.height+sy,sw,sh,x1,y1,x2-x1,y2-y1);
      }
    }
    if (Math.min(p.width,p.height)*k>8) {
      ctx.strokeStyle='#f4fffeac'; ctx.setLineDash([4,4]);ctx.lineWidth=1;
      for(let row=0;row<p.rows;row++) for(let col=0;col<p.columns;col++)
        ctx.strokeRect((col*dx+p.left)*k,(row*dy+p.top)*k,p.width*k,p.height*k);
    }
    const mark=!outputView && level.status!=='unknown';
    $('location').hidden=!mark;
    if(mark) {
      ctx.setLineDash([]);
      const x=level.x.at*k,y=level.y.at*k;
      for(const u of level.x.taps) for(const v of level.y.taps){
        const box=[u.start*k,v.start*k,(u.end-u.start)*k,(v.end-v.start)*k];
        ctx.strokeStyle='#ffe7c7a0';
        ctx.fillStyle='rgba(255,161,82,'+(.06+.27*Math.sqrt(u.weight*v.weight))+')';
        ctx.fillRect(...box);ctx.strokeRect(...box);
      }
      ctx.beginPath();ctx.arc(x,y,6,0,2*Math.PI);
      ctx.lineWidth=4;ctx.strokeStyle='#150d11';ctx.stroke();
      ctx.lineWidth=2;ctx.strokeStyle='#ffb57d';ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,1.8,0,2*Math.PI);ctx.fillStyle='white';ctx.fill();
    }
    set('dims',size(a.width,a.height)+' px');
    can.setAttribute('aria-label',tr('Sheet with ','图集 ')+p.columns+' × '+p.rows+
      tr(' frames, ',' 帧，')+size(a.width,a.height)+' px');
  }

  async function load(file){
    if (!file) return;
    const token=++request;
    busy=true; buttons();
    set('source',tr('Opening…','正在打开…'));
    try {
      if (file.size>80*1024*1024) throw new Error(tr('PNG exceeds 80 MiB','PNG 超过 80 MiB'));
      const image=await AtlasPNG.decode(new Uint8Array(await file.arrayBuffer()));
      if(request!==token) return;
      setup(image,file.name);
    } catch(e) {
      if(request!==token) return;
      problem=e.message;
      name=file.name;
    } finally {
      if (request===token) {
        busy=false;
        render();
        if (problem) set('source',name);
      }
    }
  }

  async function save(png) {
    if(busy||!report) return;
    const token=request, data=report;
    const file=name.replace(/\.png$/i,'')+'-aligned.'+(png?'png':'json');
    busy=true;buttons();
    try {
      const {spec,width,height}=data.output;
      const blob = png ? new Blob([await AtlasPNG.encode({width,height,
        bytes:Atlas.extrude(source.bytes,spec),meta:source.meta})],{type:'image/png'}):
        new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
      if(token!==request || data!==report) return;
      const link=document.createElement('a');
      const url=URL.createObjectURL(blob);
      link.download=file;link.href=url;
      link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    } catch(e) {
      if(token===request) { $('error').hidden=false;set('error',e.message); }
    } finally { if(token===request){busy=false;buttons();} }
  }

  for (const id of ['cols','rows','last','guard']) $(id).oninput=()=>render();
  for (const id of ['centers','edges']) $(id).onclick=()=>{mode=id;render();};
  for (const id of ['before','after']) $(id).onclick=()=>{outputView=id==='after';buttons();draw();};
  $('reset').onclick=reset;
  $('pot').onchange=()=>render();
  $('lang').onclick=()=>{zh=!zh;translate();};
  $('pick').onclick=()=>$('file').click();
  $('file').onchange=()=>{load($('file').files[0]);$('file').value='';};
  $('save').onclick=()=>save(true);
  $('uv').onclick=()=>save(false);
  window.addEventListener('dragover',e=>{e.preventDefault();$('pick').classList.add('drag');});
  window.addEventListener('dragleave',()=> $('pick').classList.remove('drag'));
  window.addEventListener('drop',e=>{
    e.preventDefault();$('pick').classList.remove('drag');load(e.dataTransfer.files[0]);
  });
  new ResizeObserver(draw).observe($('visual'));
  reset(); translate();
})();
