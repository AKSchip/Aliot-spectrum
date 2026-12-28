const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const nodes=new Map(),body={append(e){if(e.id)nodes.set('#'+e.id,e)},remove(){}};
function node(){return {value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:'',hidden:true,naturalWidth:0,complete:false,setAttribute(){},addEventListener(){},querySelector(){return node()},focus(){},click(){this.clicked=true},remove(){},classList:{toggle(){}}}}
const document={body,createElement(){return node()},querySelector(q){if(q==='#pngPreview'&&!nodes.has(q))return null;if(!nodes.has(q))nodes.set(q,node());return nodes.get(q)}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,matchMedia:()=>({matches:true}),navigator:{share:()=>Promise.resolve(),canShare:()=>true}});
vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),get=code=>JSON.parse(run('JSON.stringify('+code+')'));
(async()=>{
 const result=run(`(()=>{
  let checks=0;
  const approx=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
  function check(ok,label){if(!ok)throw Error(label);checks++}
  function inspect(srcIndex,modelIndex=0){
   src=srcIndex;model=modelIndex;visible=[true,false];
   state().result=null;state().manual=false;state().adapt=0;
  }
  function sourceCurve(values){
   state().source=values.slice();
   state().result=sdk.evaluateRequest(request(),Array(13).fill(0));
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
  {
   inspect(0);visible=[true,true];let greatest=0;
   for(let i=0;i<13;i++){
    const h=Array(13).fill(0);h[i]=10;state().levels=h.slice();const a=graphData(),lowAxis=displayAxis(a),w0=sdk.power(h).modelW;
    h[i]=100;state().levels=h.slice();const b=graphData(),highAxis=displayAxis(b),w1=sdk.power(h).modelW;
    check(approx(plottedMax(b.wavelengthNm,b.aliot),plottedMax(a.wavelengthNm,a.aliot)*w1/w0),'Aliot single channel power ratio '+i);
    check(approx(lowAxis,highAxis),'Aliot fixed axis '+i);const fill=plottedMax(b.wavelengthNm,b.aliot)/highAxis;check(fill>=.73&&fill<=.85,'Aliot active single full peak fill '+i+' '+fill);greatest=Math.max(greatest,fill);
   }
   check(greatest>=.75&&greatest<=.85,'Aliot full single occupies requested headroom');
   const h=Array(13).fill(0);h[3]=10;h[4]=10;state().levels=h.slice();const a=graphData(),w0=sdk.power(h).modelW,axis0=displayAxis(a);
   h[3]=100;h[4]=100;state().levels=h.slice();const b=graphData(),w1=sdk.power(h).modelW,axis1=displayAxis(b);
   check(Math.abs(axis1/axis0-1)<.15,'Aliot two identical slider proportions: only small physical composition drift allowed');
   const area=(g)=>{const x=g.aliot;return x.reduce((a,b)=>a+b,0)-.5*(x[0]+x.at(-1))};
   check(approx(area(a),w0)&&approx(area(b),w1),'Aliot mixture area proportional to actual modeled watts');
   for(const [tab,radionModel] of [[1,0],[1,1],[1,2],[1,3],[2,0],[3,0]]){
    inspect(tab,radionModel);const n=state().source.length;
    const count=tab===3?n:tab===2?6:n,lo=tab===3?1:10,hi=tab===3?10:100;let strongest=0;
    for(let i=0;i<count;i++){
     const values=Array(n).fill(0);values[i]=lo;const a=sourceCurve(values),axis0=displayAxis(a);
     values[i]=hi;const b=sourceCurve(values),axis1=displayAxis(b);
     checkScaled(a,b,hi/lo,'source single '+tab+' '+i);
     if(tab===3){ // A four-tube ratio at full nominal lamp count is the reference.
      values[i]=4;const nominal=sourceCurve(values),nominalAxis=displayAxis(nominal),fill=plottedMax(nominal.wavelengthNm,nominal.target)/nominalAxis;
      check(approx(axis0,nominalAxis),'ATI same axis from one to four identical tubes');
      check(fill>=.73&&fill<=.85,'ATI nominal active peak fill '+i+' '+fill);strongest=Math.max(strongest,fill);
      check(axis1>axis0,'ATI excessive count expands to avoid clipping');
     }else{
      check(approx(axis0,axis1),'source fixed scale '+tab+' '+i);
      const fill=plottedMax(b.wavelengthNm,b.target)/axis1;check(fill>=.73&&fill<=.85,'source full active peak fill '+tab+' '+i+' '+fill);strongest=Math.max(strongest,fill);
     }
    }
    check(strongest>=.75&&strongest<=.85,'source full active peak occupies headroom '+tab);
    const mix=Array(n).fill(0);mix[0]=lo;mix[1]=lo;const a=sourceCurve(mix),base=axisBase();
    mix[0]=hi;mix[1]=hi;const b=sourceCurve(mix),peak=plottedMax(b.wavelengthNm,b.target);
    checkScaled(a,b,hi/lo,'source two-channel '+tab);
    check(displayAxis(b)>=base-1e-9&&displayAxis(b)>=peak,'source mixture no clipping');
    if(peak<=base)check(approx(displayAxis(b),base),'no expansion without clipping');
    if(tab===3){
      const a=sourceCurve([0,1,0,0,1]),axis0=displayAxis(a);
      const b=sourceCurve([0,2,0,0,2]),axis1=displayAxis(b);
      checkScaled(a,b,2,'ATI ABS+CP mixture');
      check(approx(axis0,axis1),'ABS mixed proportional scale stable at four lamps');
    }
    // Source zero: must be dark, not a normalized peak.
    const zero=sourceCurve(Array(n).fill(0));check(plottedMax(zero.wavelengthNm,zero.target)===0,'source zero');check(approx(displayAxis(zero),1),'dark mixture sane scale');
    // Single Orphek bar intensity scaling uses its own measured relative basis.
    if(tab===2){for(let i=6;i<8;i++){let q=Array(n).fill(0);q[i]=1;const a=sourceCurve(q);q[i]=2;const b=sourceCurve(q);checkScaled(a,b,2,'OR3 bars');}}
   }
  }
  // Both lines visible: proportional source dimming must keep the shared axis,
  // even if the fitted D18 remains at its shape-matching power.
  for(const tab of [1,2,3]){
   inspect(tab,0);visible=[true,true];
   const n=state().source.length,low=Array(n).fill(0),high=Array(n).fill(0);
   low[0]=tab===3?1:10;low[1]=tab===3?1:20;
   high[0]=tab===3?2:50;high[1]=tab===3?2:100;
   state().source=low;state().result=sdk.calculate(request());const a=graphData(),axis0=displayAxis(a);
   state().source=high;state().result=sdk.calculate(request());const b=graphData(),axis1=displayAxis(b);
   checkScaled(a,b,tab===3?2:5,'shared-axis source dimming '+tab);
   check(approx(axis0,axis1),'shared axis is unchanged for proportional dimming with both curves '+tab);
  }
  // Screenshot-like all-channel Radion G6 Blue should use 75–85% of plot,
  // not the former hardware-wide 3.61 reference.
  const defaultsReport=[];
  for(const [tab,m] of [[0,0],[1,0],[1,1],[1,2],[1,3],[2,0],[3,0]]){
   src=tab;model=m;visible=[true,true];delete states[key()];const st=state();if(tab)st.result=sdk.calculate(request());
   const before=JSON.stringify(st),a=graphData(),max=displayAxis(a),peak=Math.max(plottedMax(a.wavelengthNm,a.target),plottedMax(a.wavelengthNm,a.aliot)),fill=peak/max;
   check(fill>=.70&&fill<=.85,'default active spectrum fill '+tab+'/'+m+' '+fill);
   check(before===JSON.stringify(st),'axis did not mutate calculation or level state');
   if(tab===1&&m===0){check(max<3.61*.85&&fill>=.75,'screenshot G6 Blue headroom improved from 3.61');}
   defaultsReport.push({tab,m,peak,max,fill});
  }
  return {checks,defaultsReport};
 })()`);
 console.log('PASS '+result.checks+' sampled power/scale assertions across all 4 tabs and 4 Radion models, physical V1',result.defaultsReport);
})().catch(e=>{console.error(e);process.exit(1)});
