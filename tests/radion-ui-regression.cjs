const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8');
const js=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const nodes=new Map(),ctx=vm.createContext({console,setTimeout,clearTimeout,document:{querySelector(q){if(!nodes.has(q))nodes.set(q,{value:0,style:{setProperty(){}},textContent:'',nextElementSibling:{},innerHTML:''});return nodes.get(q)}}});
vm.runInContext(js[0]+'\n'+js[1].replace(/draw\(\);\s*$/,'')+'\nrenderResult=()=>{};draw=()=>compute();',ctx);
const run=code=>vm.runInContext(code,ctx),get=code=>JSON.parse(run('JSON.stringify('+code+')'));
const wait=async()=>{while(run('inFlight'))await new Promise(r=>setTimeout(r,5));const e=run('state().error');assert(!e,e);return get('state().result')};
(async()=>{
 for(let m=0;m<4;m++){
  run(`src=1;model=${m};selectVersion(1);reset()`);
  const full=await wait(),settings=get('request().channels');assert(Object.values(settings).every(v=>v===100));assert.equal(full.sourceInfo.referenceType,'manual');
  assert(!run('sourcePanel().includes("Опорный спектр")'));assert(run('sourcePanel().includes("Данные и ограничения")'));assert(run('sourcePanel().includes(evidence().badge)'));assert(run('sourcePanel().includes("type=\\"range\\"")'));
  const results=[];
  for(const value of [93,99,100,0,100]){
    run(`slide({value:${value},style:{setProperty(){}},nextElementSibling:{}},0)`);
    const r=await wait();assert.equal(r.sourceInfo.referenceType,'manual');assert.equal(r.sourceInfo.channels.UV,value);assert(r.tableW<=98&&r.modelW<=98);results.push(r.levels);
  }
  assert.deepEqual(full.levels,results[2]);assert.deepEqual(full.levels,results[4]);
  run('selectVersion(0)');const legacy=await wait();assert.equal(legacy.sourceInfo.referenceType,'manual');assert.deepEqual(get('request().channels'),settings);assert(legacy.modelW<=98&&legacy.tableW<=98);assert(run('versionNote().includes("источник Radion из V2.5")'));
  run('selectVersion(1)');assert.deepEqual((await wait()).levels,full.levels);
  run('adaptTo({value:100,style:{setProperty(){}}})');let balanced=await wait();assert(balanced.tableW<=98&&balanced.modelW<=98);assert.equal(balanced.sourceInfo.referenceType,'manual');assert.equal(balanced.balance,100);
  run('adaptTo({value:0,style:{setProperty(){}}})');assert.deepEqual((await wait()).levels,full.levels);
  console.log('PASS',m,full.levels,legacy.levels,results.map(r=>r[1]));
 }
 console.log('UI Radion regression: four models, exact reset, version switching, no reference button');
})().catch(e=>{console.error(e);process.exit(1)});
