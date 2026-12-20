#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const {decode,encode} = require('../png.js');
const {plan} = require('../job.js');
const {extrude} = require('../atlas.js');
const usage = 'node bin/atlas.cjs input.png columns rows lastMip guardPx [--edges] [--pot] [--out prefix]';

function parse(args) {
  const [input,...rest] = args;
  const numbers = rest.splice(0,4);
  if (!input || numbers.length !== 4 || !numbers.every(v => /^\d+$/.test(v)))
    throw new Error(usage);
  const [columns, rows, mip, guard] = numbers.map(Number);
  let mode = 'centers', sizing='compact', out;
  while (rest.length) {
    const arg = rest.shift();
    if (arg === '--edges' && mode === 'centers') mode = 'edges';
    else if (arg === '--pot' && sizing==='compact') sizing='power2';
    else if (arg === '--out' && !out && rest[0] && !rest[0].startsWith('--')) out = rest.shift();
    else throw new Error(usage);
  }
  return {input,options:{columns,rows,mip,guard,mode,sizing},out};
}

function saveNewPair(prefix, png, report) {
  const paths = [prefix+'.png',prefix+'.json'];
  if (paths.some(p=>fs.existsSync(p))) throw new Error('Output already exists; choose a new prefix');
  const files = [];
  try {
    for (const path of paths) files.push(fs.openSync(path,'wx'));
    fs.writeFileSync(files[0],png);
    fs.writeFileSync(files[1],report);
  } catch (e) {
    for (const [i,fd] of files.entries()) {
      fs.closeSync(fd);
      fs.unlinkSync(paths[i]);
    }
    throw e;
  }
  for (const fd of files) fs.closeSync(fd);
}

async function main(args) {
  if (args.length===1 && args[0]==='--help') { console.log(usage); return; }
  const {input,options,out} = parse(args);
  const stat = fs.statSync(input);
  if (!stat.isFile() || stat.size > 80*1024*1024) throw new Error('Expected a PNG file of up to 80 MiB');
  const image = await decode(fs.readFileSync(input));
  const result = plan(image.width,image.height,options);
  const json = JSON.stringify(result,null,2)+'\n';
  if (out) {
    const {spec,width,height} = result.output;
    const bytes = extrude(image.bytes,spec);
    saveNewPair(out,await encode({width,height,bytes,meta:image.meta}),json);
  } else process.exitCode = {clear:0,risk:1,unknown:3}[result.candidate.status];
  process.stdout.write(json);
}

main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode=2; });
