// Validate unchanged other-source outputs versus the 1.3.0 release baseline,
// and exhaustive five-lamp ATI mixes through the actual embedded SDK+UI.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto'),path=require('path');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const nodes=new Map(),body={append(e){if(e.id)nodes.set('#'+e.id,e)},remove(){}};
function node(){return {value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:'',hidden:true,naturalWidth:0,complete:false,setAttribute(){},addEventListener(){},querySelector(){return node()},focus(){},click(){this.clicked=true},remove(){},classList:{toggle(){}}}}
const document={body,createElement(){return node()},querySelector(q){if(q==='#pngPreview'&&!nodes.has(q))return null;if(!nodes.has(q))nodes.set(q,node());return nodes.get(q)}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,matchMedia:()=>({matches:true}),navigator:{share:()=>Promise.resolve(),canShare:()=>true}});
vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),get=code=>JSON.parse(run('JSON.stringify('+code+')'));
const snapshot=run(`(()=>{
 const outputs=[];
 const save=()=>outputs.push({src,model,levels:displayedLevels(),request:request(),result:state().result,graph:graphData(),bands:bandData(),axis:displayAxis(graphData())});
 for(const [tab,m] of [[0,0],[1,0],[1,1],[1,2],[1,3],[2,0]]){
  src=tab;model=m;visible=[true,true];delete states[key()];
  const s=state(),initial=s.source.slice();
  if(tab===0){
   for(const h of [s.levels.slice(),Array(13).fill(0),Array.from({length:13},(_,i)=>i===6?100:0),sdk.limitLevels(Array(13).fill(100),100)]){s.levels=h;save()}
   continue;
  }
  const variants=[initial,initial.map((_,i)=>i===0?73:0),initial.map((_,i)=>(i*13+37)%101),initial.map(()=>0)];
  if(tab===2)variants.push([35,55,75,90,65,40,1,2]);
  for(const values of variants)for(const adapt of [0,100]){
   s.source=values;s.adapt=adapt;s.manual=false;s.result=sdk.calculate(request());save();
   if(values.some(Boolean)){s.manual=true;s.levels=sdk.limitLevels(Array.from({length:13},(_,i)=>i*3+10),100);s.result=sdk.evaluateRequest(request(),s.levels);save()}
  }
 }
 return JSON.stringify(outputs);
})()`);
const digest=crypto.createHash('sha256').update(snapshot).digest('hex'),count=JSON.parse(snapshot).length,baseline=path.join(__dirname,'ati-audit-non-ati-v1.3.0.json');
if(process.argv.includes('--record'))fs.writeFileSync(baseline,JSON.stringify({release:'1.3.0',count,sha256:digest},null,2)+'\n');
else {const expected=JSON.parse(fs.readFileSync(baseline,'utf8'));assert.equal(count,expected.count);assert.equal(digest,expected.sha256,'Non-ATI outputs differ from UI 1.3.0 release baseline');}
console.log('PASS '+count+' exact non-ATI output snapshots (source, fit, manual, power, graph, bands, axis)',digest);
const values=get(`(()=>{
 src=3;visible=[true,true];delete states[key()];const s=state(),r=[];
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const sum=a=>a.reduce((p,x)=>p+x,0);
 const approx=(a,b,eps=1e-8)=>Math.abs(a-b)<=eps*Math.max(1,Math.abs(a),Math.abs(b));
 for(let mask=1;mask<32;mask++){
  const counts=Array.from({length:5},(_,i)=>mask>>i&1),q={source:'ati',counts,balance:0,requestedW:100};
  s.source=counts;s.adapt=0;s.manual=false;s.result=sdk.calculate(request());
  const result=s.result,g=graphData(),b=bandData(),axis=displayAxis(g),label='ATI '+counts.join('/');
  check(result.modelW>0&&result.modelW<=98+1e-10&&result.tableW<=98+1e-10,label+' power');
  check(result.levels.length===13&&result.levels.every(v=>Number.isInteger(v)&&v>=0&&v<=100),label+' levels');
  check(g.wavelengthNm.length===351&&g.wavelengthNm[0]===350&&g.wavelengthNm[350]===700,label+' native grid');
  check(g.target.every(Number.isFinite)&&g.aliot.every(Number.isFinite),label+' finite physical curves');
  check(b.targetActive&&b.aliotActive&&approx(sum(b.target),100)&&approx(sum(b.aliot),100),label+' band sum');
  check(plottedMax(g.wavelengthNm,g.target)<=axis&&plottedMax(g.wavelengthNm,g.aliot)<=axis,label+' no clipping');
  const oldResult=JSON.stringify(result),oldCurve=g.target.slice(),oldAxis=axis;
  s.source=counts.map(x=>x*2);s.result=sdk.calculate(request());const doubled=graphData();
  check(approx(sdk.getSourceReferenceFraction(request()),2*sdk.getSourceReferenceFraction(q)),label+' source reference linear');
  check(doubled.target.every((v,i)=>approx(v,oldCurve[i])),label+' doubled quantity preserves normalized density');
  check(JSON.stringify(s.result.levels)===JSON.stringify(result.levels),label+' doubled shape fit unchanged');
  for(const adapt of [40,100]){
   s.source=counts;s.adapt=adapt;s.result=sdk.calculate(request());
   check(s.result.modelW<=98+1e-10&&s.result.tableW<=98+1e-10,label+' balance power');
   check(approx(sum(bandData().target),100),label+' balance bands');
  }
  if(counts.filter(Boolean).length===1)r.push({counts,modelW:result.modelW,levels:result.levels,targetBands:b.target,aliotBands:b.aliot});
 }
 return r;
})()`);
console.log('PASS all 31 nonempty ATI combinations, at 0/40/100 balance, doubled quantity, physical curves/bands and cap');
console.log('Individual lamp model benchmarks',JSON.stringify(values));
