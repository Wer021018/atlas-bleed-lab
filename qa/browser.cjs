'use strict';
// Optional smoke test. Bring Playwright with a Chromium browser or set ATLAS_CHROME.
const { chromium } = require('playwright');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { readFile } = require('node:fs/promises');
const assert = require('node:assert/strict');
const { decode, encode } = require('../png.js');

async function check(browser) {
  const page = await browser.newPage({viewport:{width:1360,height:940},acceptDownloads:true});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  const external = [];
  await page.route(/^https?:/,route=>{external.push(route.request().url());return route.abort();});
  page.setDefaultTimeout(5000);
  const url = pathToFileURL(join(__dirname,'..','index.html'));
  await page.goto(url.href);
  const read = sel=>page.locator(sel).textContent();
  const input = (sel,v)=>page.locator(sel).fill(String(v));
  const capture = async name=>{
    if (process.env.ATLAS_PREVIEWS)
      await page.screenshot({path:resolve(process.env.ATLAS_PREVIEWS,name+'.png'),fullPage:true});
  };
  const download = async selector=>{
    const [d] = await Promise.all([page.waitForEvent('download'),page.click(selector)]);
    assert.equal(await d.failure(),null);
    return readFile(await d.path());
  };
  const widthOK = ()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  assert.equal(await page.title(),'Atlas Bleed Lab');
  assert.equal(await read('#number'),'38.96%');
  assert.equal(await read('#fixedNumber'),'0.00%');
  assert.equal(await page.locator('#chain button').count(),4);
  assert(await widthOK());
  await capture('lab');
  const report = JSON.parse(await download('#uv'));
  assert.equal(report.candidate.maxForeign,399/1024);
  assert.equal(report.output.width,144);
  await page.check('#pot');
  assert.equal(await read('#outSize'),'256 × 256');
  await input('#cols',3);
  assert(await page.isDisabled('#save'));
  assert.match(await read('#error'),/power of two/);
  await page.click('#reset');
  assert(!(await page.isChecked('#pot')));
  const p = await decode(await download('#save'));
  assert.equal(p.bytes.length,144*144*4);
  await input('#guard',6);
  assert.equal(await read('#number'),'0.00%');
  await input('#guard',4);
  await page.click('#chain button:nth-child(2)');
  assert.match(await read('#inspect'),/M1/);
  await input('#cols',7);
  assert(await page.isDisabled('#save'));
  assert(await page.isDisabled('#uv'));
  assert.match(await read('#error'),/divisib/);
  await page.click('#reset');
  await page.click('#edges');
  assert.notEqual(await read('#number'),'38.96%');
  await page.click('#reset');
  const bytes=Uint8Array.from({length:126*72*4},(_,i)=>i%4===3?0:i%173);
  const png = await encode({width:126,height:72,bytes});
  const file = page.locator('#file');
  await file.setInputFiles({name:'a&b.png',mimeType:'image/png',buffer:Buffer.from(png)});
  await page.locator('#source').filter({hasText:'a&b.png'}).waitFor();
  assert.equal(await read('#number'),'—');
  assert.match(await read('#inspect'),/M3/);
  const data=JSON.parse(await download('#uv'));
  assert.equal(data.candidate.firstUnknown,2);
  const fixed=await decode(await download('#save'));
  for (const {index,rect:[x,y,w,h]} of data.frames) {
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      const src=(Math.floor(index/2)*h+j)*126+(index%2*w+i);
      const dst=(y+j)*fixed.width+x+i;
      for(let k=0;k<4;k++) assert.equal(bytes[4*src+k],fixed.bytes[4*dst+k]);
    }
  }
  await file.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
  await page.locator('#error').filter({hasText:/PNG/}).waitFor();
  assert(await page.isDisabled('#save'));
  const tiny=await encode({width:4,height:4,bytes:new Uint8Array(64)});
  await file.setInputFiles({name:'tiny.png',mimeType:'image/png',buffer:Buffer.from(tiny)});
  await page.locator('#source').filter({hasText:'tiny.png'}).waitFor();
  await input('#cols',4);
  await input('#rows',1);
  await input('#last',1);
  await input('#guard',0);
  const witness=await read('#inspect');
  assert(witness.includes('[0, 2)') && witness.includes('[2, 4)'),witness);
  assert.equal(await read('#number'),'62.50%');
  await page.click('#after');
  assert(await page.isHidden('#location'));
  await page.click('#before');
  assert(await page.isVisible('#location'));
  await page.click('#reset');
  await page.click('#lang');
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
  assert.match(await read('#save'),/导出|下载/);
  await capture('lab-zh');
  for (const width of [1180,990,800,650,425,360,320]) {
    await page.setViewportSize({width,height:820});
    assert(await widthOK(),'overflow at '+width);
    if (width===390 || width===360) await capture('mobile-zh');
  }
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('Browser OK: no HTTP, exact JSON, transparent RGB preserved, invalid files blocked, EN/中文, 8 widths.');
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.ATLAS_CHROME});
  try { await check(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
