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
 const result=run(`(()=>{
  let checks=0;
  const approx=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
  function check(ok,label){if(!ok)throw Error(label);checks++}
  function inspect(srcIndex,v,mode){
   src=srcIndex;selectedVersions[sources[src]]=v;graphModes[sources[src]]=mode;model=0;visible=[true,false];
   state().result=null;state().manual=false;state().adapt=0;
  }
  function sourceCurve(values){
   state().source=values.slice();
   state().result=sdk.evaluateVersionRequest(request(),Array(13).fill(0),version());
   return graphData();
  }
  function checkScaled(a,b,ratio,label){
   let maxError=0;let count=0;
   for(let i=0;i<a.target.length;i++)if(Number.isFinite(a.target[i])&&Number.isFinite(b.target[i])){
    check(approx(b.target[i],a.target[i]*ratio),label+' sample '+i);
    maxError=Math.max(maxError,Math.abs(b.target[i]-a.target[i]*ratio));count++;
   }
   check(count>10,label+' finite samples');
   check(approx(plottedMax(b.wavelengthNm,b.target),plottedMax(a.wavelengthNm,a.target)*ratio),label+' peak scales');
   return maxError;
  }
  for(const v of ['1','2.5'])for(const mode of ['physical','visual']){
   inspect(0,v,mode);visible=[true,true];let greatest=0;
   for(let i=0;i<13;i++){
    const h=Array(13).fill(0);h[i]=10;state().levels=h.slice();const a=graphData(),lowAxis=displayAxis(a),w0=sdk.power(h).modelW;
    h[i]=100;state().levels=h.slice();const b=graphData(),highAxis=displayAxis(b),w1=sdk.power(h).modelW;
    check(approx(plottedMax(b.wavelengthNm,b.aliot),plottedMax(a.wavelengthNm,a.aliot)*w1/w0),'Aliot single channel power ratio '+i);
    check(approx(lowAxis,highAxis),'Aliot fixed axis '+i);greatest=Math.max(greatest,plottedMax(b.wavelengthNm,b.aliot)/highAxis);
   }
   check(approx(greatest,.75),'Aliot strongest 100% reaches 3/4');
   const h=Array(13).fill(0);h[3]=10;h[4]=10;state().levels=h.slice();const a=graphData(),w0=sdk.power(h).modelW;
   h[3]=100;h[4]=100;state().levels=h.slice();const b=graphData(),w1=sdk.power(h).modelW;
   const area=(g)=>{const x=g.aliot;return sumCurve(x)-(v==='1'?.5*(x[0]+x.at(-1)):0)};
   check(approx(area(a),w0)&&approx(area(b),w1),'Aliot mixture area proportional to actual modeled watts');
   for(const tab of [1,2,3]){
    inspect(tab,v,mode);const n=state().source.length;
    const count=tab===3?4:tab===2?6:n,lo=tab===3?1:10,hi=tab===3?10:100;let strongest=0;
    for(let i=0;i<count;i++){
     const values=Array(n).fill(0);values[i]=lo;const a=sourceCurve(values),axis0=displayAxis(a);
     values[i]=hi;const b=sourceCurve(values),axis1=displayAxis(b);
     checkScaled(a,b,hi/lo,'source single '+tab+' '+i);
     if(tab===3){ // ATI has whole tubes, no percentage control: one tube = single reference.
      values[i]=1;const single=sourceCurve(values);
      strongest=Math.max(strongest,plottedMax(single.wavelengthNm,single.target)/displayAxis(single));
     }else{
      check(approx(axis0,axis1),'source fixed scale '+tab+' '+i);
      strongest=Math.max(strongest,plottedMax(b.wavelengthNm,b.target)/axis1);
     }
    }
    check(approx(strongest,.75),'source strongest reaches 3/4 '+tab);
    const mix=Array(n).fill(0);mix[0]=lo;mix[1]=lo;const a=sourceCurve(mix),base=axisBase();
    mix[0]=hi;mix[1]=hi;const b=sourceCurve(mix),peak=plottedMax(b.wavelengthNm,b.target);
    checkScaled(a,b,hi/lo,'source two-channel '+tab);
    check(displayAxis(b)>=base&&displayAxis(b)>=peak,'source mixture no clipping');
    if(peak<=base)check(approx(displayAxis(b),base),'no expansion without clipping');
    // Source zero: must be dark, not a normalized peak.
    const zero=sourceCurve(Array(n).fill(0));check(plottedMax(zero.wavelengthNm,zero.target)===0,'source zero');
    // Single Orphek bar intensity scaling uses its own measured relative basis.
    if(tab===2){for(let i=6;i<8;i++){let q=Array(n).fill(0);q[i]=1;const a=sourceCurve(q);q[i]=2;const b=sourceCurve(q);checkScaled(a,b,2,'OR3 bars');}}
   }
  }
  return checks;
 })()`);
 console.log('PASS '+result+' sampled power/scale assertions across all 4 tabs, 2 versions and modes');
})().catch(e=>{console.error(e);process.exit(1)});
