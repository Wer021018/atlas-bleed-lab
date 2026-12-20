import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { mkdir, readFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { root,write,json } from './pack.mjs';

export const questions = [
  {note:'guard-phase',query:'four guard pixels still bleed third mip',expect:'399/1024'},
  {note:'import-contract',query:'Unreal imported texture settings',expect:'TMGS_NO_MIPMAPS'},
  {note:'odd-reduction',query:'uneven odd reduction unknown',expect:'140 by 140'},
  {note:'layout-repair',query:'repair extrusion spare texels',expect:'78.5/144'},
  {note:'uv-seam',query:'base seam exact shared edge',expect:'75 percent'},
  {note:'alpha-triage',query:'transparent fringe magenta',expect:'40,180,220,0'}
];
const bin = (pkg,name) => join(root,'node_modules','@knolo',pkg,'bin',name+'.mjs');
const cli = bin('cli','knolo');
const mcp = bin('mcp','knolo-mcp');

function isolated(cwd) {
  const env = {HOME:cwd,USERPROFILE:cwd,TMPDIR:cwd,TMP:cwd,TEMP:cwd,NO_COLOR:'1'};
  for (const name of ['PATH','SystemRoot','WINDIR','COMSPEC','PATHEXT','LANG'])
    if (process.env[name]) env[name]=process.env[name];
  return {cwd,env,windowsHide:true};
}
export async function receipt(cwd,...args) {
  const {stdout}=await promisify(execFile)(process.execPath,[cli,'receipt',...args],
    {...isolated(cwd),encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
  return stdout.replace(/\r\n/g,'\n');
}

// One request in flight. Read by JSON-RPC id, ignoring notifications.
async function stdio(config,dir,visit) {
  const child=spawn(process.execPath,[mcp,'--config',config],isolated(dir));
  const stopped=once(child,'exit');
  const rl=createInterface({input:child.stdout,crlfDelay:Infinity});
  const lines=rl[Symbol.asyncIterator]();
  let seq=0, stderr='';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data',s=>{stderr=(stderr+s).slice(-1024);});
  const send=msg=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n');
  async function request(method,params={}) {
    const id=++seq;
    const timer=setTimeout(()=>child.kill(),20000);
    try {
      send({method,id,params});
      for (;;) {
        const line=await lines.next();
        assert(!line.done,'Knolo MCP closed during '+method+' '+stderr);
        const msg=JSON.parse(line.value);
        if(msg.id!==id) continue;
        assert(!msg.error,JSON.stringify(msg.error));
        return msg.result;
      }
    } finally {clearTimeout(timer);}
  }
  try {
    const init=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'atlas-lab-replay',version:'1.0.0'}});
    assert(init.capabilities.tools);
    send({method:'notifications/initialized'});
    const {tools}=await request('tools/list');
    for (const name of ['knolo_search','knolo_get','knolo_verify','knolo_status'])
      assert(tools.some(t=>t.name===name),'Missing '+name);
    return await visit(async (name,args)=>{
      const res=await request('tools/call',{name,arguments:args});
      assert(!res.isError,JSON.stringify(res.content).slice(0,400));
      assert(res.structuredContent,'Missing structured '+name+' result');
      return res.structuredContent;
    });
  } finally {
    child.stdin.end();
    await Promise.race([stopped,delay(1500,null,{ref:false})]);
    if(child.exitCode===null && child.signalCode===null) child.kill();
    rl.close();
    await stopped;
  }
}

export async function run({image,policy,pin},dir) {
  await mkdir(dir);
  const audit=join(dir,'audit'), config=join(dir,'reader.json');
  const localImage=join(dir,'skills.v5'), localPolicy=join(dir,'policy.json');
  await copyFile(image,localImage);
  await copyFile(policy,localPolicy);
  await write(config,json({
    agentId:'reader',auditDir:audit,maxExcerptBytes:8192,
    mounts:[{id:'skills',agents:['reader'],principal:'box:reader',
      path:localImage,policyPath:localPolicy,sha256:pin.sha256,stateRoot:pin.stateRoot}]
  }));
  const hits=[];
  let id;
  await stdio(config,dir,async call=>{
    const status=await call('knolo_status',{});
    assert.equal(status.mounts.length,1);
    assert.equal(status.mounts[0].stateRoot,pin.stateRoot);
    const check=await call('knolo_verify',{imageId:'skills'});
    assert.equal(check.results[0].valid,true);
    assert.equal(check.results[0].stateRoot,pin.stateRoot);
    for(const {note,query,expect} of questions) {
      const search=await call('knolo_search',{query,imageIds:['skills']});
      const hit=search.hits[0];
      assert(hit,'No hit for '+query);
      assert.equal(hit.imageId,'skills');
      assert.equal(hit.stateRoot,pin.stateRoot);
      const objectId=hit.objectId;
      const result=await call('knolo_get',{imageId:hit.imageId,objectId,stateRoot:hit.stateRoot});
      assert(result.content.includes(expect),query+' resolved to '+result.content.slice(0,80));
      const original=(await readFile(join(root,'notes',note+'.md'),'utf8')).replace(/\r\n/g,'\n');
      const [source,locator,blank,...body]=result.content.split('\n');
      assert.equal(source,'source: notes/'+note+'/SKILL.md');
      assert.match(locator,/^locator: lines 1-\d+$/);
      assert.equal(blank,'');
      assert.equal(body.join('\n').trim(),original.trim());
      hits.push({query,note,objectId});
      const qr=search.receipts[0].receiptId;
      assert.match(qr,/^qr_/);
      const record=JSON.parse(await readFile(join(audit,qr+'.json'),'utf8'));
      assert.equal(record.version,'openclaw-knolo-query-v1');
      id??=qr;
    }
  });
  const bundle=join(dir,'mip.receipt.json');
  await receipt(dir,'export',id,'--config',config,'--out',bundle,'--redact');
  const verify=await receipt(dir,'verify',bundle,'--pack',localImage);
  const cite=await receipt(dir,'cite',bundle,'--pack',localImage);
  return {bundle,verify,cite,hits};
}
