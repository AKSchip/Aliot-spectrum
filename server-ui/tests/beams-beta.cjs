#!/usr/bin/env node
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit,devices}=require('playwright');
const origin='http://127.0.0.1:18483',base='http://127.0.0.1:8102/api/v1/',prefix='/beta/';
let html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
for(const [a,b] of [["const API_BASE='https://179.254.92.102/beta/api/v1/';","const API_BASE='"+base+"';"],["connect-src https://179.254.92.102","connect-src http://127.0.0.1:8102"],["const UI_ORIGIN='https://akschip.github.io';","const UI_ORIGIN='"+origin+"';"]]){
 assert.equal(html.split(a).length,2);html=html.replace(a,b);
}
const server=http.createServer((q,r)=>{if(q.url!==prefix+'index.html'){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(html)});
async function ready(page){await page.waitForFunction(()=>document.querySelector('.png')&&!document.querySelector('.png').disabled&&document.querySelector('#aliotLine')?.getAttribute('d')?.length>5,{},{timeout:45000})}
const response=page=>page.waitForResponse(r=>r.url()===base+'calculate'&&r.ok()&&r.request().method()==='POST'&&r.request().postDataJSON()?.sourceEdits?.length,{timeout:45000});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(18483,'127.0.0.1',r));
 try{for(const [name,browserType] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await browserType.launch({headless:true});
  try{
   const context=await browser.newContext(name==='webkit'?{...devices['iPhone 13'],acceptDownloads:true}:{viewport:{width:1280,height:960},acceptDownloads:true});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+prefix+'index.html');await ready(page);
   const tabs=page.locator('.source-panel > .tabs > button');
   assert.equal(await tabs.count(),5);await page.locator('.source-panel > .tabs').getByRole('button',{name:'BEAMS 2 MAX',exact:true}).click();await ready(page);
   assert.equal(await page.locator('.source-panel input[type=range]').count(),14);
   assert.match(await page.locator('.source-panel').innerText(),/экспериментальная/);
   assert.ok(!(await page.locator('.source-panel').innerText()).includes('R-2'));
   const ranges=page.locator('.source-panel input[type=range]');
   assert.deepEqual(await ranges.evaluateAll(els=>els.map(e=>Number(e.value))),Array(14).fill(56.9));
   const before=await ranges.evaluateAll(els=>els.map(e=>Number(e.dataset.beamLimit)));
   assert.ok(before.some(v=>v<100));
   assert.ok(await ranges.evaluateAll(els=>els.every(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().left>=0)));
   const a=page.getByRole('slider',{name:'BEAMS CH1',exact:true}),b=page.getByRole('slider',{name:'BEAMS CH2',exact:true});
   const first=response(page);first.catch(()=>{});await a.evaluate(el=>{el.value='10.1';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});const r=await first,data=await r.json();await ready(page);
   assert.deepEqual(r.request().postDataJSON().sourceEdits,[[0,10.1]]);
   assert.equal(data.sourceInfo.beams.levels[0],10.1);assert.ok(data.power.modelW<=98&&data.power.tableW<=98);
   assert.deepEqual(await ranges.evaluateAll(els=>els.map(e=>Number(e.dataset.beamLimit))),data.sourceInfo.beams.estimatedChannelLimits);
   assert.notDeepEqual(before,data.sourceInfo.beams.estimatedChannelLimits);
   // An obsolete response must not block later cumulative source edits.
   let seen,release;const obsolete=new Promise(r=>{seen=r}),gate=new Promise(r=>{release=r});
   await page.route(base+'calculate',async route=>{if(route.request().postDataJSON()?.sourceEdits?.length===1){seen();await gate}try{await route.continue()}catch{}});
   const newest=page.waitForResponse(r=>r.url()===base+'calculate'&&r.ok()&&r.request().postDataJSON()?.sourceEdits?.length===2,{timeout:45000});
   try{
    await a.evaluate(el=>{el.value='1.2';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});await Promise.race([obsolete,sleep(12000).then(()=>{throw Error('held source request missing')})]);
    await b.evaluate(el=>{el.value='20.3';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});const response=await newest,final=await response.json();await ready(page);
    assert.deepEqual(response.request().postDataJSON().sourceEdits,[[0,1.2],[1,20.3]]);
    assert.deepEqual(await ranges.evaluateAll(els=>els.map(e=>Number(e.value))),final.sourceInfo.beams.levels);
    assert.deepEqual(await ranges.evaluateAll(els=>els.map(e=>Number(e.dataset.beamLimit))),final.sourceInfo.beams.estimatedChannelLimits);
    release();await sleep(400);assert.deepEqual(await ranges.evaluateAll(els=>els.map(e=>Number(e.value))),final.sourceInfo.beams.levels);
   }finally{release();await page.unroute(base+'calculate')}
   const red=await ranges.evaluateAll(els=>els.map(e=>({cap:Number(e.dataset.beamLimit),value:Number(e.value),bg:getComputedStyle(e).backgroundImage})));
   for(const e of red){assert.ok(e.cap>=e.value);assert.equal(/rgb\(226,\s*81,\s*94\)|#e2515e/.test(e.bg),e.cap<100)}
   await page.getByRole('button',{name:'Сохранить PNG',exact:true}).click();await page.locator('#pngPreview').waitFor({state:'visible'});
   assert.ok((await page.locator('#pngImage').getAttribute('src')).startsWith('data:image/png;base64,'));
   await page.getByRole('button',{name:'Закрыть',exact:true}).click();
   for(const label of ['Aliot','Radion','Orphek','ATI T5','BEAMS 2 MAX']){await page.locator('.source-panel > .tabs').getByRole('button',{name:label,exact:true}).click();await ready(page)}
   assert.equal(errors.length,0,errors.join(';'));await context.close();console.log(name+' BEAMS Beta interaction, cap, latest-response, PNG, five tabs passed');
  }finally{await browser.close()}
 }}finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
