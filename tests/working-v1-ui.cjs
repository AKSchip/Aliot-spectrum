const fs=require('fs'),vm=require('vm'),assert=require('assert');
const {createCanvas}=require('@napi-rs/canvas');
const {PNG}=require('pngjs');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const nodes=new Map(),body={append(e){if(e.id)nodes.set('#'+e.id,e)},remove(){}};
function node(){return {value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:'',hidden:true,naturalWidth:0,complete:false,setAttribute(){},addEventListener(){},querySelector(){return node()},focus(){},click(){this.clicked=true},remove(){},classList:{toggle(){}}}}
const document={body,createElement(tag){return tag==='canvas'?createCanvas(2,2):node()},querySelector(q){if(q==='#pngPreview'&&!nodes.has(q))return null;if(!nodes.has(q))nodes.set(q,node());return nodes.get(q)}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,matchMedia:()=>({matches:true}),navigator:{share:()=>Promise.resolve(),canShare:()=>true}});
vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),get=code=>JSON.parse(run('JSON.stringify('+code+')'));
const wait=async()=>{while(run('inFlight'))await new Promise(r=>setTimeout(r,5));const e=run('state().error');assert(!e,e);return get('state().result')};
function png(){
 const card=run('spectrumCard()');assert(card.name.includes('-V1-B'));
 const decoded=PNG.sync.read(card.canvas.toBuffer('image/png'));assert.equal(decoded.width,1800);assert(decoded.height>1800);
 run('savePNG()');assert(run("document.querySelector('#pngPreview')")!==null, run("document.querySelector('.toast').textContent"));assert(!run("document.querySelector('#pngPreview').hidden"));assert(run("document.querySelector('#pngDownload').href").startsWith('blob:'));
 const data=run("document.querySelector('#pngImage').src");assert(data.startsWith('data:image/png;'));
 const d=PNG.sync.read(Buffer.from(data.split(',')[1],'base64'));assert.equal(d.width,1800);assert(d.height>1800);assert(run("pngFile.size")>10000);
 run('closePNG()');assert(run("document.querySelector('#pngPreview').hidden"));assert.equal(run('pngObjectURL'),null);
}
function safe(r){assert(r.modelW<=98+1e-10 && r.tableW<=98+1e-10)}
function off(r){assert(r.off);assert(r.levels.every(v=>v===0));assert.equal(r.modelW,0);assert.equal(r.tableW,0);assert(!run('bandData().aliotActive'));assert(!run('bandData().targetActive'));assert(run('plottedMax(graphData().wavelengthNm,graphData().target)===0'));assert(run('plottedMax(graphData().wavelengthNm,graphData().aliot)===0'))}
(async()=>{
 const html=fs.readFileSync(process.argv[2]||'index.html','utf8');
 const ui=scripts[1];for(const marker of ['selectVersion','selectGraphMode','calculateVersion','evaluateVersion','getVersion','V2.5','37,7'])assert(!ui.includes(marker),marker);
 run('src=2;reset()');const orphek=await wait(),expected=[7,37,62,98,45,38,11,44,81,32,33,17,1],settings=[35,55,75,90,65,40,0,0];
 assert.deepEqual(orphek.levels,expected);assert(Math.abs(orphek.modelW-61.361300399)<1e-8);safe(orphek);assert.deepEqual(get('state().source'),settings);
 const sourceHTML=run('sourcePanel()');assert(sourceHTML.includes("Расчётная модель OR3 · 90 см"));assert(!sourceHTML.includes('aria-label="Длина баров"'));assert.equal(run('request().barLengthCm'),90);assert(sourceHTML.includes("CH1")&&sourceHTML.includes("CH6")&&sourceHTML.includes("OR3 Blue Sky"));assert(!sourceHTML.includes("V2.5"));assert(!run('chartPanel().includes("Визуальный")'));assert(run('resultPanel().includes("61,36 Вт")'));png();
 const prior=get('bandData()');run('toggleManual()');const man=await wait();assert.deepEqual(man.levels,expected);
 assert.deepEqual(get('bandData()'),prior);run('toggleManual()');assert.deepEqual((await wait()).levels,expected);
 run('step(6,1)');const withBar=await wait();safe(withBar);assert.equal(run('state().source[6]'),1);
 run('reset()');assert.deepEqual((await wait()).levels,expected);
 run('state().source=Array(8).fill(0);compute()');off(await wait());png();
 console.log('PASS exact V1 Orphek, manual round trip, OR3 bar, dark source, PNG');
 // Stale results from quick source edits cannot overwrite latest state.
 run('reset();state().source[0]=12;compute();state().source[0]=53;compute();state().source[0]=35;compute()');
 assert.deepEqual((await wait()).levels,expected);
 for(let m=0;m<4;m++){
  run('src=1;model='+m+';reset()');const full=await wait();safe(full);const controls=get('request().channels');
  assert(Object.values(controls).every(v=>v===100));assert.equal(full.sourceInfo.referenceType,'manual');
  assert(!run('sourcePanel().includes("Опорный спектр")'));assert(run('sourcePanel().includes("Данные и ограничения")'));
  for(const value of [93,99,100,0,100]){
    run('slide({value:'+value+',style:{setProperty(){}},nextElementSibling:{}},0)');
    const r=await wait();safe(r);assert.equal(r.sourceInfo.referenceType,'manual');assert.equal(r.sourceInfo.channels.UV,value);
    if(value===100)assert.deepEqual(r.levels,full.levels);
  }
  run('adaptTo({value:100,style:{setProperty(){}}})');const balanced=await wait();safe(balanced);assert.equal(balanced.balance,100);
  run('adaptTo({value:0,style:{setProperty(){}}})');assert.deepEqual((await wait()).levels,full.levels);
  png();run('state().source.fill(0);compute()');off(await wait());run('reset()');assert.deepEqual((await wait()).levels,full.levels);
  console.log('PASS Radion model',m,'deterministic return, balance, off, PNG');
 }
 run('src=3;reset()');const mix=await wait();safe(mix);assert.deepEqual(mix.levels,[0,5,14,77,100,50,18,94,100,75,48,43,26]);assert(Math.abs(mix.modelW-94.5737259488184)<1e-9);assert.deepEqual(get('domain()'),[350,700]);assert(run('sourcePanel().includes("Aquablue Special")&&!sourcePanel().includes("Недоступно")'));assert.deepEqual(get("state().source"),[2,1,1,0,0]);assert(run('sourcePanel().includes("Данные и ограничения ATI")'));assert.equal(get("catalog.ati.lamps.filter(l=>l.available&&l.sourceUrl).length"),5);png();
 for(const [count,expected,watts] of [
 [[0,0,0,1,0],[2,2,100,61,38,1,0,2,8,14,4,0,0],21.57263978262677],
 [[1,1,1,1,0],[1,5,100,100,100,40,10,65,88,57,47,42,24],85.50492005561345],
 [[4,0,0,0,0],[2,6,12,74,99,54,25,100,100,90,13,0,0],95.6869327243981],
 [[0,4,0,0,0],[0,1,10,83,99,44,12,86,100,100,79,96,0],95.80785487770757],
 [[0,0,4,0,0],[0,2,12,91,100,52,12,86,96,44,53,87,78],94.81860116042378]
 ]){run('state().source='+JSON.stringify(count)+';compute()');const prior=await wait();safe(prior);assert.deepEqual(prior.levels,expected);assert(Math.abs(prior.modelW-watts)<1e-9);}
 png();
 run('state().source.fill(0);compute()');off(await wait());
 run('step(4,1)');const abs=await wait();safe(abs);assert(!abs.off);assert(Math.abs(abs.modelW-73.8449)<.0001);assert.deepEqual(abs.levels,[0,0,11,52,80,27,12,48,100,100,100,74,0]);assert.deepEqual(get('request().counts'),[0,0,0,0,1]);assert(run('atiFixture().includes("Aquablue Special")&&atiFixture().includes("#f4f3df")'));png();
 run('step(4,1)');const double=await wait();safe(double);assert.deepEqual(get('request().counts'),[0,0,0,0,2]);assert.deepEqual(abs.levels,double.levels);
 run('step(1,1)');const mixed=await wait();safe(mixed);assert.notDeepEqual(mixed.comparison.target,abs.comparison.target);assert(run('atiFixture().includes("Coral Plus")&&atiFixture().includes("Aquablue Special")'));png();
 run('step(4,-1);step(4,-1)');safe(await wait());assert.deepEqual(get('request().counts'),[0,1,0,0,0]);run('reset()');assert.deepEqual((await wait()).levels,mix.levels);
 run('src=0;reset()');await wait();assert.deepEqual(get('domain()'),[380,780]);assert(run('state().manual'));png();
 run('state().levels=Array(13).fill(0);for(let i=0;i<13;i++)state().levels=sdk.setChannel(state().levels,i,100,100)');
 assert(run('sdk.isSafe(state().levels,100)'));assert(run('sdk.power(state().levels).modelW<=98 && sdk.power(state().levels).tableW<=98'));
 const own=get('bandData()');assert(Math.abs(own.aliot.reduce((a,b)=>a+b,0)-100)<1e-7);
 png();run('state().levels=Array(13).fill(0)');assert(!run('bandData().aliotActive'));assert(run('plottedMax(graphData().wavelengthNm,graphData().aliot)===0'));
 nodes.set('.brand',{complete:true,naturalWidth:80});png();console.log('PASS ATI 5 lamp availability, ABS count/mix/PNG, Aliot power cap and physical band percentages, PNG fallback');
})().catch(e=>{console.error(e);process.exit(1)});
