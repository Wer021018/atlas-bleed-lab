import { buildBox, exportBox, boxPolicy } from '@knolo/box';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export const root = fileURLToPath(new URL('../',import.meta.url));
export const articles = Object.freeze([
  'alpha-triage','guard-phase','import-contract','layout-repair','odd-reduction','uv-seam'
]);
export const json = data=>JSON.stringify(data,null,2)+'\n';
export const write = (file,data)=>writeFile(file,data,{flag:'wx'});

export async function pack(dir) {
  const source = join(dir,'staging');
  const noteDir = join(source,'notes');
  const share = join(dir,'share');
  await mkdir(dir);
  for (const key of articles) {
    const article = (await readFile(join(root,'notes',key+'.md'),'utf8')).replace(/\r\n/g,'\n');
    await mkdir(join(noteDir,key),{recursive:true});
    await write(join(noteDir,key,'SKILL.md'),article);
  }
  // Intentionally ignore installed agents, home directories and user input files.
  const config = {
    output:join(dir,'box'),grokHome:source,agents:['publisher'],agentId:'publisher',
    autoRebuild:false,scopes:{
      skills:{roots:[noteDir]},files:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}
    }
  };
  const pins = await buildBox(config);
  assert.deepEqual(Object.keys(pins.scopes),['skills']);
  assert.deepEqual(pins.skipped,[]);
  const result = await exportBox({config,out:share,license:'Apache-2.0',scopes:['skills']});
  assert(result.ok,'Knolo export checks failed');
  assert.deepEqual(result.findings,[]);
  assert.deepEqual(result.overrides,[]);
  assert.equal(result.images.length,1);
  const {sha256,stateRoot,chunks} = result.images[0];
  const pin={sha256,stateRoot};
  assert.equal(sha256,pins.scopes.skills.sha256);
  assert.equal(stateRoot,pins.scopes.skills.stateRoot);
  const policy=join(dir,'policy.json');
  await write(policy,json(boxPolicy()));
  return {image:join(share,'skills.v5'),policy,pin,chunkCount:chunks};
}
