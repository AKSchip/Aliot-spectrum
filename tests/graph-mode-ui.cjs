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
 const card=run('spectrumCard()');assert(card.name.includes(run('versionLabel()')) && card.name.includes(run('graphMode()')));
 const decoded=PNG.sync.read(card.canvas.toBuffer('image/png'));assert.equal(decoded.width,1800);assert(decoded.height>1800);
 run('savePNG()');assert(run("document.querySelector('#pngPreview')")!==null, run("document.querySelector('.toast').textContent"));assert(!run("document.querySelector('#pngPreview').hidden"));assert(run("document.querySelector('#pngDownload').href").startsWith('blob:'));
 const data=run("document.querySelector('#pngImage').src");assert(data.startsWith('data:image/png;'));
 const d=PNG.sync.read(Buffer.from(data.split(',')[1],'base64'));assert.equal(d.width,1800);assert(d.height>1800);assert(run("pngFile.size")>10000);
 run('closePNG()');assert(run("document.querySelector('#pngPreview').hidden"));assert.equal(run('pngObjectURL'),null);
}
(async()=>{
 run('const graphStateResult=()=>state().result');
 for(const tab of [0,1,2,3]){
  run('src='+tab+';reset()');await wait();
  assert(run('chartPanel().includes("Физический") && chartPanel().includes("Визуальный")'));
  assert.equal(run('graphMode()'),'visual');const v1=get('graphData()'),b1=get('bandData()');
  const id=run('latest'),levels=get('displayedLevels()'),ref=run('graphStateResult()'),source=get('state().source'),adapt=run('state().adapt');
  run('selectGraphMode(0)');const v1p=get('graphData()');
  assert.notDeepEqual(v1.aliot,v1p.aliot);assert.deepEqual(v1.target,v1p.target);assert.deepEqual(b1,get('bandData()'));
  assert.equal(run('latest'),id);assert.strictEqual(run('graphStateResult()'),ref);assert.deepEqual(get('displayedLevels()'),levels);
  run('selectGraphMode(1);selectVersion(1)');await wait();
  const visual=get('graphData()'),b=get('bandData()'),stateId=run('latest'),stateResult=run('graphStateResult()'),before=get('displayedLevels()');
  const oldPath=run('path(graphData().wavelengthNm,graphData().aliot,displayAxis(graphData()))');
  run('selectGraphMode(0)');const physical=get('graphData()');
  assert.notDeepEqual(physical.aliot,visual.aliot);
  assert.deepEqual(physical.target,visual.target);assert.deepEqual(get('bandData()'),b);assert.deepEqual(get('displayedLevels()'),before);assert.deepEqual(get('state().source'),source);assert.equal(run('state().adapt'),adapt);
  assert.equal(run('latest'),stateId);assert.strictEqual(run('graphStateResult()'),stateResult);assert.notEqual(run('path(graphData().wavelengthNm,graphData().aliot,displayAxis(graphData()))'),oldPath);
  png();const physPNG=run('spectrumCard().canvas.toBuffer("image/png")');run('selectGraphMode(1)');png();const visPNG=run('spectrumCard().canvas.toBuffer("image/png")');assert(!physPNG.equals(visPNG));
  assert.deepEqual(get('graphData().aliot'),visual.aliot);
  if(tab===0){
    for(const display of [0,1]){
      run('selectGraphMode('+display+')');const p=get(`(()=>{let highest=0,index=0;for(let i=0;i<13;i++){const h=Array(13).fill(0);h[i]=100;state().levels=h;const a=graphData(),peak=plottedMax(a.wavelengthNm,a.aliot);if(peak>highest){highest=peak;index=i}}const h=Array(13).fill(0);h[index]=100;state().levels=h;const a=graphData(),max=displayAxis(a);h[index]=10;const b=graphData();return {top:highest/max,low:plottedMax(b.wavelengthNm,b.aliot)/displayAxis(b),fixed:displayAxis(b)===max}})()`);assert(Math.abs(p.top-.75)<1e-9&&p.low<.1&&p.fixed,JSON.stringify(p));
    }
  }
  console.log('PASS tab',tab,'both versions distinct, source/levels/balance/bands unchanged, both PNGs');
  // Remove const binding before next loop? VM function declaration can be reused.
 }
 run('src=2;selectGraphMode(0);src=3');assert.equal(run('graphMode()'),'visual');run('src=2');assert.equal(run('graphMode()'),'physical');
 console.log('PASS per-tab display selection');
})().catch(e=>{console.error(e);process.exit(1)});
