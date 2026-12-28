const fs=require('fs'),vm=require('vm'),assert=require('assert'),{createCanvas}=require('@napi-rs/canvas');
const file='index.html', html=fs.readFileSync(file,'utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const elements=new Map();
function el(){return {value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:'',hidden:true,naturalWidth:0,complete:false,setAttribute(k,v){this[k]=v},addEventListener(){},querySelector(){return el()},focus(){},click(){},remove(){},classList:{toggle(){}}}}
const document={body:{append(e){if(e.id)elements.set('#'+e.id,e)}},createElement(t){return t==='canvas'?createCanvas(1,1):el()},querySelector(q){if(!elements.has(q))elements.set(q,el());return elements.get(q)}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,matchMedia:()=>({matches:true}),navigator:{share:()=>Promise.resolve(),canShare:()=>true}});
vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),rows=[];

async function wait(){for(let i=0;i<500;i++){if(run("state().result!==null"))return;await new Promise(r=>setTimeout(r,10))}throw Error("no result")}
(async()=>{
 run("change(4)");await wait();
 assert.equal(run("state().source.length"),14);
 assert.equal(run("sourcePanel().match(/data-channel=/g).length"),14);
 assert(run("sourcePanel().includes('BEAMS 2 MAX')"));
 assert(!run("sourcePanel().includes('30 см')"));
 assert(!run("beamsFixture().includes('R-2')"));
 const initial=JSON.parse(run("JSON.stringify(state().result)"));
 const area=(a)=>a.reduce((x,y)=>x+y,0)-0.5*(a[0]+a.at(-1));
 for(const curve of ["target","aliot"])assert(Math.abs(area(JSON.parse(run("JSON.stringify(graphData()."+curve+")")))-100)<1e-8);
 assert.equal(run("state().source[0]"),56.9);
 assert(run("sdk.beamsPower(request()).demandW<=90"));
 run("beamsSlide({value:100,style:{setProperty(){}},nextElementSibling:{}},0)");await wait();
 assert(run("state().source[0]<100"));
 assert(run("sdk.beamsPower(request()).demandW<=90"));
 run("beamsSlide({value:0,style:{setProperty(){}},nextElementSibling:{}},0)");await wait();
 run("beamsSlide({value:100,style:{setProperty(){}},nextElementSibling:{}},1)");await wait();
 assert.equal(run("state().source[1]"),100);assert(run("sdk.beamsPower(request()).demandW<=90"));
 const edited=run("JSON.stringify(state().source)");
 run("change(1)");await wait();run("change(4)");await wait();assert.equal(run("JSON.stringify(state().source)"),edited);
 run("reset()");await wait();assert.deepStrictEqual(JSON.parse(run("JSON.stringify(state().result)")),initial);
 run("toggleManual()");await wait();run("editLevel({value:100},0)");assert(run("sdk.isSafe(state().result.levels,100)"));
 run("toggleManual()");await wait();assert.deepStrictEqual(JSON.parse(run("JSON.stringify(state().result)")),initial);
 run("state().source.fill(0);compute()");await wait();assert(run("state().result.off"));assert.equal(run("Math.max(...graphData().target)"),0);
 run("reset()");await wait();
 const png=run('spectrumCard(false).canvas.toBuffer("image/png")');assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert(run("spectrumCard(false).name.includes('BEAMS-2-MAX')"));
 // the original separate model must be used byte-equivalently.
 const standalone=fs.readFileSync("beams.html","utf8").match(/<script id="sdk-bundle">([\s\S]*?)<\/script>/)[1];
 const r=vm.runInNewContext(standalone+"\nJSON.stringify(sdk.calculate({source:'beams',modelId:'R-2',channels:sdk.beamsDefaultLevels('R-2'),requestedW:100,balance:0}))");
 assert.deepStrictEqual(JSON.parse(r),initial);
 console.log("PASS: live calculation fallback, 14 capped sliders, off/reset, manual, tab switch, PNG and identical standalone result");
})().catch(e=>{console.error(e);process.exit(1)});
