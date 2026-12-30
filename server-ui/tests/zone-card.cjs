#!/usr/bin/env node
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit,devices}=require('playwright');
const origin='http://127.0.0.1:18483',base='http://127.0.0.1:8102/api/v1/';
const common=process.env.ZONE_COMMON==='1';
let html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
for(const [a,b] of [["const API_BASE='https://179.254.92.102/beta/api/v1/';","const API_BASE='"+base+"';"],["connect-src https://179.254.92.102","connect-src http://127.0.0.1:8102"],["const UI_ORIGIN='https://akschip.github.io';","const UI_ORIGIN='"+origin+"';"]]){
 assert.equal(html.split(a).length,2);html=html.replace(a,b);
}
const server=http.createServer((q,r)=>{if(q.url!=='/beta/index.html'){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(html)});
const fmt=v=>(Math.abs(v)<.05?0:v).toFixed(1)+'%',pct=v=>(Math.abs(v)<.00001?0:v).toFixed(2).replace('.',',')+'%';
const zone=hi=>hi<=400?'УФ':hi<=430?'Фиолетовый':hi<=490?'Синий':hi<=600?'Зелёно-жёлтый':hi<=700?'Красный':'Дальний красный';
async function ready(page){await page.waitForFunction(()=>document.querySelector('.png')&&!document.querySelector('.png').disabled&&document.querySelector('#aliotLine')?.getAttribute('d')?.length>5,{},{timeout:45000})}
(async()=>{
 await new Promise(r=>server.listen(18483,'127.0.0.1',r));
 try{for(const [engine,bt,opt] of [['android',chromium,{viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2}],['iphone',webkit,{...devices['iPhone 13']}]]){
  const browser=await bt.launch({headless:true});
  try{
   const page=await browser.newPage({...opt,acceptDownloads:true});
   await page.addInitScript(()=>{window.pngLabels=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...args){window.pngLabels.push({text:String(s),fill:this.fillStyle});return f.call(this,s,...args)}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/beta/index.html');await ready(page);
   assert.equal(await page.locator('.source-panel > .tabs > button').count(),common?5:4);
   const cases=[['Aliot','aliot'],['Radion','radion'],['Orphek','orphek'],['ATI T5','ati'],...(common?[['BEAMS 2 MAX','beams']]:[])];
   for(const [label,source] of cases){
    const wait=page.waitForResponse(r=>r.url()===base+'calculate'&&r.ok()&&r.request().postDataJSON()?.request?.source===source,{timeout:45000});wait.catch(()=>{});
    await page.locator('.source-panel > .tabs').getByRole('button',{name:label,exact:true}).click();
    const raw=await wait,r=await raw.json(),b=common?r.common.bands:r.bands;await ready(page);
    const own=source==='aliot',table=page.locator('#bandsSlot .zone-table'),rows=table.locator('tbody tr');
    assert.equal(await table.count(),1);assert.equal(await rows.count(),b.edges.length-1);
    if(common)assert.deepEqual(b.edges,[380,400,430,490,600,700]);
    assert.match(await table.getAttribute('aria-label'),new RegExp(b.window));
    assert.equal(await table.locator('thead th').count(),own?2:3);assert.match(await table.locator('thead th').first().innerText(),/Доли по зонам/);
    assert.ok(!(await table.innerText()).includes('Δ'));
    for(let i=0;i<b.edges.length-1;i++){
     const row=rows.nth(i);assert.equal(await row.locator('td').count(),own?2:3);
     assert.equal(await row.locator('.zone-name').innerText(),zone(b.edges[i+1]));
     assert.equal(await row.locator('.zone-range').innerText(),b.edges[i]+'–'+b.edges[i+1]+' нм');
     assert.equal(await row.locator('.aliot').innerText(),b.aliotActive?fmt(b.aliot[i]):'—');
     assert.equal(await row.locator('.aliot').evaluate(el=>getComputedStyle(el).color),'rgb(101, 227, 218)');
     assert.equal(await row.locator('.zone-dot').count(),1);
     if(!own){assert.equal(await row.locator('.target').innerText(),b.targetActive?fmt(b.target[i]):'—');assert.equal(await row.locator('.target').evaluate(el=>getComputedStyle(el).color),'rgb(255, 202, 146)')}
    }
    const layout=await table.evaluate(t=>({viewport:innerWidth,width:t.getBoundingClientRect().width,right:t.getBoundingClientRect().right,overflow:t.scrollWidth>t.clientWidth+1,rows:[...t.querySelectorAll('tbody tr')].every(row=>{const a=row.querySelector('.zone-name').getBoundingClientRect(),b=row.querySelector('.zone-range').getBoundingClientRect();return a.bottom<=b.top+1&&row.getBoundingClientRect().right<=innerWidth+1})}));
    assert.ok(!layout.overflow&&layout.rows&&layout.right<=layout.viewport+1,'card fits narrow mobile screen without overlapping labels');
    assert.ok(r.power.modelW<=98&&r.power.tableW<=98);assert.equal(await page.locator('#aliotPowerNote').innerText(),'Мощность Aliot: '+r.power.modelW.toFixed(2).replace('.',',')+' Вт');
    assert.ok(!(await page.locator('#aliotPowerNote').innerText()).includes('причина'));
    if(common){
     const tail=page.locator('#bandsSlot .zone-tail');assert.equal(await tail.count(),1);assert.equal(await tail.evaluate(d=>d.open),false);
     if(process.env.ZONE_SCREENSHOTS&&source==='radion'){fs.mkdirSync(process.env.ZONE_SCREENSHOTS,{recursive:true});await page.locator('#bandsSlot').screenshot({path:path.join(process.env.ZONE_SCREENSHOTS,engine+'-zones.png')})}
     await tail.locator('summary').click();assert.equal(await tail.evaluate(d=>d.open),true);assert.match(await tail.innerText(),/100% площади общего окна/);
     if(source==='radion')assert.match(await tail.innerText(),/700–729 нм/);
     if(source==='ati')assert.match(await tail.innerText(),/Нет данных/);
     await tail.locator('summary').click();
     if(!own){assert.match(await page.locator('#chartUnits').innerText(),/380–700/);assert.equal((await page.locator('svg.chart text[y="238"]').allTextContents()).at(-1),'700')}
    }else assert.equal(await page.locator('#bandsSlot .zone-tail').count(),0);
    await page.evaluate(()=>{window.pngLabels=[]});
    await page.getByRole('button',{name:'Сохранить PNG',exact:true}).click();await page.locator('#pngPreview').waitFor({state:'visible'});
    const labels=await page.evaluate(()=>window.pngLabels),texts=labels.map(x=>x.text);
    assert.ok(texts.includes('Доли по зонам')&&texts.includes('Энергия, % · '+b.window+' нм'));assert.ok(!texts.includes('Δ, п. п.'));
    for(let i=0;i<b.edges.length-1;i++){assert.ok(texts.includes(zone(b.edges[i+1]))&&texts.includes(b.edges[i]+'–'+b.edges[i+1]+' нм'));if(b.aliotActive)assert.ok(labels.some(x=>x.text===pct(b.aliot[i])&&x.fill==='#78e5ef'));if(!own&&b.targetActive)assert.ok(labels.some(x=>x.text===pct(b.target[i])&&x.fill==='#ffca92'))}
    assert.ok((await page.locator('#pngImage').getAttribute('src')).startsWith('data:image/png;base64,'));
    await page.getByRole('button',{name:'Закрыть',exact:true}).click();
   }
   if(engine==='android'){await page.setViewportSize({width:320,height:700});const t=page.locator('.zone-table');assert.ok(await t.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1),'320px card width fits')}
   assert.equal(errors.length,0,errors.join(';'));console.log(engine+' '+(common?'Beta.5 common':'Beta.4 fallback')+' compact zones, exact values, colors, PNG and dimensions passed');
  }finally{await browser.close()}
 }}finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
