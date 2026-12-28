const fs=require('fs'),vm=require('vm'),assert=require('assert');
for(const file of ['index.html','Aliot-UI-Public-Preview.html']){
 const html=fs.readFileSync(file,'utf8'),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 assert(!/beams/i.test(html),'No hidden module, data or route in public HTML');
 const nodes=new Map(),document={body:{append(){}},querySelector(k){if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',style:{setProperty(){}},setAttribute(){},querySelector(){return null}});return nodes.get(k)}};
 const ctx=vm.createContext({console,setTimeout,clearTimeout,document,Blob,File,URL,atob,Uint8Array,location:{search:'?source=beams'},URLSearchParams,navigator:{}});
 const run=c=>vm.runInContext(c,ctx);
 vm.runInContext(scripts[0]+'\n'+scripts[1].replace(/draw\(\);\s*$/,'')+'\ndraw=()=>{};',ctx);
 assert.equal(run('src'),1);
 assert.deepStrictEqual(JSON.parse(run('JSON.stringify(sources)')),['Aliot','Radion','Orphek','ATI T5']);
 assert(!run('sourcePanel().includes("BEAMS")'));
 run('change(4)');assert.equal(run('src'),1);
 assert.equal(run('sdk.getSourceCatalog().beams'),undefined);
 assert.throws(()=>run("sdk.calculate({source:'beams',modelId:'R-2',channels:Array(14).fill(0)})"),/Unsupported source/);
}
for(const p of ['README.md','sources.html'])assert(!/beams/i.test(fs.readFileSync(p,'utf8')),p);
const notice=fs.readFileSync('beams.html','utf8');
assert(notice.includes('Раздел временно недоступен'));assert(notice.includes('href="./"'));assert(!/<script/i.test(notice));
console.log('PASS: 4 tabs, route ignored, previous direct tab blocked, public model absent, safe legacy URL');
