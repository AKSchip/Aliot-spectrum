const fs=require('fs'),vm=require('vm'),assert=require('assert'),{createCanvas}=require('@napi-rs/canvas');
const file=process.argv[2]||'index.html', html=fs.readFileSync(file,'utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const elements=new Map();
function el(){return {value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:'',hidden:true,naturalWidth:0,complete:false,setAttribute(k,v){this[k]=v},addEventListener(){},querySelector(){return el()},focus(){},click(){},remove(){},classList:{toggle(){}}}}
const document={body:{append(e){if(e.id)elements.set('#'+e.id,e)}},createElement(t){return t==='canvas'?createCanvas(1,1):el()},querySelector(q){if(!elements.has(q))elements.set(q,el());return elements.get(q)}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,matchMedia:()=>({matches:true}),navigator:{share:()=>Promise.resolve(),canShare:()=>true}});
vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),rows=[];
for(const [tab,model] of [[1,0],[1,1],[1,2],[1,3],[2,0],[3,0],[4,0]]){
 run('src='+tab+';model='+model+';visible=[true,true];state().result=sdk.calculate(request());updateGraph()');
 const out=JSON.parse(run('JSON.stringify(({peak:plottedMax(graphData().wavelengthNm,graphData().aliot),target:plottedMax(graphData().wavelengthNm,graphData().target),axis:displayAxis(graphData()),power:sdk.power(state().result.levels).modelW,window:bandData().window}))'));
 assert(out.axis>=Math.max(out.peak,out.target));
 assert(document.querySelector('#axisNote').textContent.includes('одинаковая площадь'));
 assert(document.querySelector('#aliotLine').d.length>10);
 assert(document.querySelector('#targetLine').d.length>10);
 const png=run('spectrumCard(false).canvas.toBuffer("image/png")');
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert(png.length>10000);
 for(const name of ['aliot','target']){const v=JSON.parse(run('JSON.stringify(graphData().'+name+')'));const area=v.reduce((x,y)=>x+y,0)-([2,4].includes(tab)?0.5*(v[0]+v.at(-1)):0);assert(Math.abs(area-100)<1e-8);}
 rows.push({tab,model,...out});
}
console.log(rows);
run('src=0;state().levels=Array(13).fill(0);state().levels[2]=10');const small=run('plottedMax(graphData().wavelengthNm,graphData().aliot)');run('state().levels[2]=100');assert(run('plottedMax(graphData().wavelengthNm,graphData().aliot)')>small);console.log('PASS normalized curves, common axis, PNG; own Aliot varies with power');
