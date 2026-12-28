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
 const card=run('spectrumCard()');assert(card.name.includes(run('versionLabel()')));
 const decoded=PNG.sync.read(card.canvas.toBuffer('image/png'));assert.equal(decoded.width,1800);assert(decoded.height>1800);
 run('savePNG()');assert(run("document.querySelector('#pngPreview')")!==null, run("document.querySelector('.toast').textContent"));assert(!run("document.querySelector('#pngPreview').hidden"));assert(run("document.querySelector('#pngDownload').href").startsWith('blob:'));
 const data=run("document.querySelector('#pngImage').src");assert(data.startsWith('data:image/png;'));
 const d=PNG.sync.read(Buffer.from(data.split(',')[1],'base64'));assert.equal(d.width,1800);assert(d.height>1800);assert(run("pngFile.size")>10000);
 run('closePNG()');assert(run("document.querySelector('#pngPreview').hidden"));assert.equal(run('pngObjectURL'),null);
}
(async()=>{
 run('src=2;reset()');const r=await wait();const old=[7,37,62,98,45,38,11,44,81,32,33,17,1],settings=[35,55,75,90,65,40,0,0];
 assert.deepEqual(r.levels,old);assert(Math.abs(r.modelW-61.361300399)<.0001);assert.deepEqual(get('state().source'),settings);
 assert(run('sourcePanel().includes("CH1") && !sourcePanel().includes("Sunrise & Sunset")'));assert(run('shapeComparison()'));assert.equal(run('displayAxis(graphData())'),2);
 const peak=run('Math.max(...graphData().aliot)');assert(peak>1.5&&peak<1.8,peak);
 assert(run('resultPanel().includes("61,36 Вт")'));png();
 console.log('PASS Orphek V1 exact',r.levels,r.modelW,'peak',peak,'graph maximum',run('displayAxis(graphData())'),'PNG');
 run('selectVersion(1)');const n=await wait();assert.deepEqual(get('state().source'),settings);assert(Math.abs(n.modelW-80.63000508985643)<.001);assert.deepEqual(n.levels,[0,73,100,100,92,35,22,35,95,41,34,16,27]);assert(run('resultPanel().includes("80,63 Вт")'));png();
 run('selectVersion(0);selectVersion(1);selectVersion(0)');assert.deepEqual((await wait()).levels,old);
 console.log('PASS Orphek V2.5 exact + V1/V2.5 race protection',n.levels,n.modelW);
 run('src=0;reset()');await wait();for(const v of [0,1]){
  run('selectVersion('+v+')');
  const p=get(`(()=>{let highest=0,index=0;for(let i=0;i<13;i++){const h=Array(13).fill(0);h[i]=100;state().levels=h;const a=graphData(),peak=plottedMax(a.wavelengthNm,a.aliot);if(peak>highest){highest=peak;index=i}}const h=Array(13).fill(0);h[index]=100;state().levels=h;const a=graphData(),max=displayAxis(a);h[index]=10;const b=graphData();return {top:highest/max,low:plottedMax(b.wavelengthNm,b.aliot)/displayAxis(b),fixed:displayAxis(b)===max}})()`);
  assert(Math.abs(p.top-.75)<1e-9 && p.low<.1 && p.fixed,JSON.stringify(p));png();
 }console.log('PASS Aliot fixed strongest channel amplitude V1/V2.5');
 run('src=3;reset()');await wait();assert.deepEqual(get('domain()'),[350,700]);png();run('selectVersion(1)');await wait();png();console.log('PASS ATI V1 & V2.5 both PNG');
 run('src=1;model=0;reset()');await wait();assert(!run('sourcePanel().includes("Опорный спектр")'));png();run('selectVersion(1)');await wait();png();console.log('PASS Radion both versions and PNG');
 // Force logo draw failure; preview should still have real native PNG and explicit blob link.
 nodes.set('.brand',{complete:true,naturalWidth:80});png();console.log('PASS SVG/logo draw error fallback');
})().catch(e=>{console.error(e);process.exit(1)});
