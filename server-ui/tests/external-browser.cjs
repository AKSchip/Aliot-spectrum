#!/usr/bin/env node
// Test-only fixture: exact loopback origin, no live endpoint and no production build override.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit,devices}=require('playwright');
const baseText=process.env.ALIOT_API_TEST_BASE||'http://127.0.0.1:8102/api/v1/';
const base=new URL(baseText);
if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||base.username||base.password||base.search||base.hash||
   !['/api/v1/','/beta/api/v1/'].includes(base.pathname)||!base.port)throw Error('API test target must be explicit HTTP loopback only.');
const uiOrigin='http://127.0.0.1:18483',prefix='/Aliot-spectrum/beta/';
let html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function replaceOnce(s,a,b){assert.equal(s.split(a).length,2,'exactly one fixture replacement');return s.replace(a,b)}
html=replaceOnce(html,"const API_BASE='https://179.254.92.102/beta/api/v1/';","const API_BASE='"+base.href+"';");
html=replaceOnce(html,'connect-src https://179.254.92.102','connect-src '+base.origin);
html=replaceOnce(html,"const UI_ORIGIN='https://akschip.github.io';","const UI_ORIGIN='"+uiOrigin+"';");
const source=fs.readFileSync(path.join(__dirname,'..','sources.html'),'utf8');
const server=http.createServer((q,r)=>{
 const pathname=new URL(q.url,uiOrigin).pathname;
 if(pathname!==prefix+'index.html'&&pathname!==prefix+'sources.html'){r.writeHead(404);r.end();return}
 r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 r.end(pathname.endsWith('index.html')?html:source);
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const apiPath=p=>new URL(p).pathname.startsWith(base.pathname)&&new URL(p).origin===base.origin;
async function ready(page){
 await page.waitForFunction(()=>document.querySelector('#aliotLine')?.getAttribute('d')?.length>5&&document.querySelector('.png')&&!document.querySelector('.png').disabled,{},{timeout:45000});
 assert.ok(await page.locator('#bandsSlot tbody tr').count()>0,'spectral bands rendered');
 assert.ok(await page.locator('#chartStatus').isHidden(),'no permanent text below graph');
 assert.ok(await page.locator('#retryCalc').isHidden(),'retry only on actual error');
 assert.match(await page.locator('#chartUnits').innerText(),/%\/нм|Отн\. интенсивность/);
 assert.equal(await page.locator('.source-panel input[data-limit]').count(),0,'source slider not capped');
}
async function retry(page){await page.getByRole('button',{name:'Подключиться',exact:true}).click();}
async function noPersistence(page){
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).length+Object.keys(sessionStorage).length),0);
 assert.equal(await page.locator('input[type=password]').count(),0,'no key input');
}
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18483,'127.0.0.1',resolve)});
 const engines=(process.env.ALIOT_TEST_BROWSER||'chromium,webkit').split(',');
 try{
  for(const engine of engines){
   assert.ok(['chromium','webkit'].includes(engine),'unknown test engine');
   const browser=await (engine==='chromium'?chromium:webkit).launch({headless:true});
   try{
    const context=await browser.newContext(engine==='webkit'?{...devices['iPhone 13'],acceptDownloads:true}:{viewport:{width:1280,height:960},acceptDownloads:true});
    const page=await context.newPage(),requests=[],pageErrors=[],successful=new Set();
    page.on('request',r=>{if(apiPath(r.url()))requests.push({request:r,url:r.url(),method:r.method(),headers:r.allHeaders().catch(()=>({}))})});
    page.on('pageerror',e=>pageErrors.push(e.message));
    page.on('response',r=>{if(r.ok()&&apiPath(r.url()))successful.add(r.request())});
    // Simulate the original protected server returning 401; the UI retries without a key.
    await page.route(base.href+'catalog',route=>route.fulfill({status:401,headers:{'access-control-allow-origin':uiOrigin},contentType:'application/json',body:'{}'}),{times:1});
    await page.goto(uiOrigin+prefix+'index.html');
    await page.waitForFunction(()=>document.querySelector('#betaStatus')?.textContent.includes('ещё не обновлён'));
    assert.equal(await page.locator('a:has-text("Источники и методика")').getAttribute('href'),'./sources.html');
    assert.equal(await page.locator('meta[name=aliot-release]').getAttribute('content'),'4.0.0-beta.4');
    await retry(page);await ready(page);await noPersistence(page);

    // Keep last confirmed spectrum and all channel levels during a slow request.
    const oldPath=await page.locator('#aliotLine').getAttribute('d');
    const oldTarget=await page.locator('#targetLine').getAttribute('d');
    const oldLevels=await page.locator('[id^="lvl"]').allTextContents();
    const oldBands=await page.locator('#bandsSlot tbody').innerText();
    let sawRequest, releaseRequest;
    const seen=new Promise(resolve=>{sawRequest=resolve});
    const release=new Promise(resolve=>{releaseRequest=resolve});
    await page.route(base.href+'calculate',async route=>{sawRequest();await release;try{await route.continue()}catch{}});
    try{
      await page.locator('.source-panel input[type=range]').first().fill('10');
      await Promise.race([seen,sleep(12000).then(()=>{throw Error('slow calculate not reached')})]);
      assert.equal(await page.locator('#aliotLine').getAttribute('d'),oldPath,'spectrum retained while calculating');
      assert.deepEqual(await page.locator('[id^="lvl"]').allTextContents(),oldLevels,'channel values retained');
      assert.equal(await page.locator('#bandsSlot tbody').innerText(),oldBands,'bands retained');
      assert.ok(await page.locator('.png').isDisabled(),'cannot export previous result as new');
      assert.match(await page.locator('#chartStatus').innerText(),/Пересчёт.*предыдущий результат/);
    }finally{releaseRequest();await page.unroute(base.href+'calculate')}
    await ready(page);
    assert.notEqual(await page.locator('#targetLine').getAttribute('d'),oldTarget,'new target spectrum eventually rendered');
    await page.locator('.source-panel input[type=range]').first().fill('100');
    await ready(page);
    const tabs=page.locator('.source-panel > .tabs');
    const models=page.locator('.source-panel .group .tabs');
    for(const model of ['G6 Pro','G5 Blue','G5 Pro','G6 Blue']){
     await models.getByRole('button',{name:model,exact:true}).click();
     await ready(page);
    }
    for(const light of ['Orphek','ATI T5','Aliot']){
     await tabs.getByRole('button',{name:light,exact:true}).click();
     await ready(page);
    }
    // Standalone manual slider goes through the external calculate endpoint.
    const manual=page.getByRole('slider',{name:'Aliot K1',exact:true});
    await manual.waitFor({state:'visible'});
    const manualOldPath=await page.locator('#aliotLine').getAttribute('d');
    const oldCaps=await page.locator('.manual input[type=range]').evaluateAll(els=>els.map(el=>el.dataset.limit));
    await page.evaluate(()=>{window.heldK1=document.querySelector('[aria-label="Aliot K1"]')});
    let manualSeen,manualRelease;
    const manualStart=new Promise(resolve=>{manualSeen=resolve}),manualGate=new Promise(resolve=>{manualRelease=resolve});
    await page.route(base.href+'calculate',async route=>{manualSeen();await manualGate;try{await route.continue()}catch{}});
    const edited=page.waitForResponse(r=>apiPath(r.url())&&r.url().endsWith('/calculate')&&r.request().method()==='POST'&&r.ok()&&(r.request().postDataJSON()?.edits?.length===3));
    await manual.evaluate(el=>{el.value='5';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});
    try{
     await Promise.race([manualStart,sleep(12000).then(()=>{throw Error('manual request not reached')})]);
     assert.equal(await page.locator('#aliotLine').getAttribute('d'),manualOldPath,'manual spectrum retained');
     assert.equal(await manual.inputValue(),'5','requested handle remains in place');
     assert.ok(await manual.isEnabled(),'manual slider is not blocked by the first request');
     assert.ok(await page.locator('.png').isDisabled());
     const other=page.getByRole('slider',{name:'Aliot K2',exact:true});
     assert.ok(await other.isEnabled(),'other channel is available during in-flight request');
     await other.evaluate(el=>{el.value='18';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});
     await manual.evaluate(el=>{el.value='7';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});
     assert.equal(await manual.inputValue(),'7','newest requested K1 kept visible');
     assert.deepEqual(await page.locator('.manual input[type=range]').evaluateAll(els=>els.map(el=>el.dataset.limit)),oldCaps,'pending red caps remain confirmed');
     assert.equal(await other.inputValue(),'18','requested K2 kept visible');
     assert.equal(await page.evaluate(()=>window.heldK1===document.querySelector('[aria-label="Aliot K1"]')),true,'input DOM not replaced');
     assert.ok(await page.locator('.png').isDisabled());
    }finally{manualRelease();await page.unroute(base.href+'calculate')}
    const finalResponse=await edited;await ready(page);
    assert.deepEqual(finalResponse.request().postDataJSON().edits,[[0,5],[1,18],[0,7]],'all edits replayed in original order');
    const finalData=await finalResponse.json();
    assert.ok(finalData.power.modelW<=98.000001&&finalData.power.tableW<=98.000001,'server power constraints unchanged');
    const confirmed=await page.locator('.manual input[type=range]').evaluateAll(els=>els.map(el=>Number(el.value)));
    assert.deepEqual(confirmed,finalData.levels,'UI reflects authoritative final result');
    assert.deepEqual(await page.locator('.manual input[type=range]').evaluateAll(els=>els.map(el=>Number(el.dataset.limit))),finalData.channelLimits,'caps exactly match server response');
    // Existing preview works and exposes a real PNG, including on mobile.
    await page.getByRole('button',{name:'Сохранить PNG'}).click();
    await page.locator('#pngPreview').waitFor({state:'visible'});
    assert.ok((await page.locator('#pngImage').getAttribute('src')).startsWith('data:image/png;base64,'));
    await page.getByRole('button',{name:'Закрыть',exact:true}).click();
    await noPersistence(page);
    // Saturation creates red zones; zeroing the channels releases them. Every
    // request still passes through the real ordered manual edit queue.
    async function setAll(v){
     const response=page.waitForResponse(r=>apiPath(r.url())&&r.url().endsWith('/calculate')&&r.ok()&&r.request().postDataJSON()?.edits?.length===13);
     await page.locator('.manual input[type=range]').evaluateAll((els,v)=>els.forEach(el=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}),v);
     const result=await (await response).json();await ready(page);
     const visual=await page.locator('.manual input[type=range]').evaluateAll(els=>els.map(el=>({cap:Number(el.dataset.limit),style:getComputedStyle(el).backgroundImage,within:el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth+1})));
     assert.deepEqual(visual.map(x=>x.cap),result.channelLimits);
     assert.ok(visual.every(x=>x.within),'slider rails remain inside viewport');
     for(const el of visual){const red=/rgb\(226, 81, 94\)|#e2515e/.test(el.style);assert.equal(red,el.cap<100,'red gradient only for cap below 100');if(red)assert.ok(el.style.includes(el.cap+'%'),'red starts at server cap')}
     return result.channelLimits;
    }
    const saturated=await setAll(100);
    assert.ok(saturated.some(v=>v<100),'power budget creates unavailable red zone');
    const released=await setAll(0);
    assert.notDeepEqual(released,saturated,'red caps update after server-confirmed edits');
    assert.ok(released.every(v=>v===100),'all-off leaves full available channel caps');
    // Abort an obsolete calculation at disconnect, then reauthenticate without reload.
    let intercepted;
    const held=new Promise(resolve=>{intercepted=resolve});
    let continueRequest;
    const gate=new Promise(resolve=>{continueRequest=resolve});
    await page.route(base.href+'calculate',async route=>{intercepted();await gate;try{await route.continue()}catch{}});
    await tabs.getByRole('button',{name:'Radion',exact:true}).click();
    await Promise.race([held,sleep(12000).then(()=>{throw Error('calculate route was not reached')})]);
    await page.getByRole('button',{name:'Отключиться',exact:true}).click();
    continueRequest();await page.unroute(base.href+'calculate');
    await sleep(300);
    assert.ok(await page.locator('#betaRetry').isVisible(),'stale response did not redraw calculator');
    assert.equal(await page.locator('#aliotLine').count(),0);
    const before=requests.length;await sleep(250);assert.equal(requests.length,before,'no request while disconnected');
    await noPersistence(page);
    await retry(page);await ready(page);
    // Reload automatically starts a new anonymous session.
    const prior=requests.length;
    await page.reload();await ready(page);
    assert.ok(requests.length>prior,'reload automatically connects');
    await noPersistence(page);
    const authorized=await Promise.all(requests.filter(r=>successful.has(r.request)&&(r.method==='GET'||r.method==='POST')).map(r=>r.headers));
    assert.ok(authorized.length>=10);
    for(const h of authorized)assert.equal(h.authorization,undefined,'no bearer header');
    assert.equal(pageErrors.length,0,'no uncaught browser exceptions');
    console.log(engine+': anonymous cross-origin access, all models/tabs, slider, PNG, disconnect/abort, reload and no persistence OK');
   }finally{await browser.close()}
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e.message);process.exitCode=1});
