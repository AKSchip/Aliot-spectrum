#!/usr/bin/env node
// Verify the original inline browser transport/session functions with a deliberately minimal DOM.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const nodes=new Map();
class Node {
 constructor(){this.hidden=false;this.textContent='';this.innerHTML='';this.value=''}
 addEventListener(event,fn){this[event]=fn}
 focus(){} remove(){}
}
const document={querySelector(sel){if(sel==='#pngPreview'||sel==='.toast')return null;if(!nodes.has(sel))nodes.set(sel,new Node);return nodes.get(sel)}};
let handler,requests=[];
let drawCalls=0,renderCalls=0;
const sandbox={document,fetch:(url,opts)=>{requests.push({url,opts});return handler(url,opts)},AbortController,DOMException,setTimeout,clearTimeout,performance,location:{origin:'https://evil.invalid'},console,drawStub:()=>drawCalls++,renderStub:()=>renderCalls++};
vm.createContext(sandbox);
function run(s){return vm.runInContext(s,sandbox)}
run(script);
run('draw=drawStub;renderResult=renderStub;closePNG=()=>{};');
const reply=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const apiOrigin='https://179.254.92.102/beta/api/v1/';
(async()=>{
 assert.equal(requests.length,0);
 assert.equal(run("channelCap({result:null},0)"),null);
 assert.equal(run("channelCap({result:{channelLimits:Array(13).fill(0)}},0)"),0);
 assert.equal(run("channelCap({result:{channelLimits:Array(13).fill(100)}},0)"),100);
 assert.equal(run("channelCap({result:{channelLimits:Array(13).fill(101)}},0)"),null);
 assert.equal(run("capGradient(20,null)"),'');
 assert.equal(run("capGradient(20,100)"),'');
 assert.match(run("capGradient(95,22)"),/#e2515e 22%/);
 assert.match(run("capGradient(0,0)"),/#e2515e 0%/);
 assert.equal(run("clampLevel(97,0)"),0);
 assert.equal(run("clampLevel(97,100)"),97);
 assert.equal(run("clampLevel(97,null)"),97);
 assert.equal(run("clampLevel(97,22)"),22);
 assert.equal(run("clampLevel(4,22)"),4);
 // The actual input handler must clamp the native handle immediately.
 const input={value:'95',dataset:{limit:'22'},style:{setProperty(){},removeProperty(){}},nextElementSibling:{}};
 sandbox.input=input;run('previewLevel(input)');assert.equal(input.value,'22');assert.equal(input.nextElementSibling.textContent,'22%');
 input.value='99';input.dataset.limit='0';run('previewLevel(input)');assert.equal(input.value,'0');
 input.value='99';input.dataset.limit='100';run('previewLevel(input)');assert.equal(input.value,'99');
 input.value='85';delete input.dataset.limit;run('previewLevel(input)');assert.equal(input.value,'85');
 // Reproduce the reported near-limit configuration: K7=60, K8=34 are their
 // confirmed caps and repeated attempts to drag either to 100 are no-ops.
 sandbox.packed=[8,58,66,100,17,36,60,34,100,87,55,38,12];
 sandbox.edits=[];
 run('const oldState=state, oldDisplayed=displayedLevels, oldCompute=compute, oldRender=renderResult;state=()=>({manual:true,result:{channelLimits:packed},queuedEdits:[]});displayedLevels=()=>packed;compute=xs=>edits.push(...xs);renderResult=()=>{}');
 for(const i of [6,7]){
  input.dataset.limit=String(sandbox.packed[i]);input.value='100';
  run('previewLevel(input)');assert.equal(Number(input.value),sandbox.packed[i]);
  input.value='100';run('editLevel(input,'+i+')');assert.equal(Number(input.value),sandbox.packed[i]);
 }
 assert.equal(sandbox.edits.length,0,'attempted over-limit movement does not enqueue a request');
 input.value='30';run('editLevel(input,7)');assert.equal(JSON.stringify(sandbox.edits),'[[7,30]]','reducing power is still allowed');
 // A later result may tighten the cap while the same node is being dragged.
 input.value='30';run('syncRange(input,12)');assert.equal(input.value,'12');
 run('state=oldState;displayedLevels=oldDisplayed;compute=oldCompute;renderResult=oldRender');

 
 assert.equal(document.querySelector('#betaActions').hidden,true);
 assert.ok(!document.querySelector('main').innerHTML.includes('type="password"'));
 assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB|Authorization|betaToken/.test(script));
 assert.match(html,/connect-src https:\/\/179\.254\.92\.102;/);
 assert.ok(!/new URLSearchParams|location\.search/.test(script));
 await run('connect()');assert.equal(requests.length,0,'wrong origin rejected before request');sandbox.location.origin='https://akschip.github.io';
 // Successful connect.
 handler=async()=>reply({version:'4.0.0',apiVersion:1});
 await run('connect()');
 assert.equal(drawCalls,1);assert.ok(run('sessionController'));
 assert.equal(requests[0].url,apiOrigin+'catalog');
 assert.equal(requests[0].opts.headers.Authorization,undefined);
 assert.equal(requests[0].opts.credentials,'omit');
 assert.equal(requests[0].opts.redirect,'error');
 assert.equal(requests[0].opts.referrerPolicy,'no-referrer');
 assert.equal(requests[0].opts.cache,'no-store');
 assert.equal(requests[0].opts.method,'GET');
 await assert.rejects(run("api('https://evil.invalid/')"),{name:'AbortError'});
 assert.equal(requests.length,1,'unknown routes cannot make a request');
 // POST uses JSON without Authorization.
 handler=async()=>reply({levels:[1,2,3]});
 const result=await run("api('calculate',{request:{source:'aliot'}})");
 assert.equal(result.levels.length,3);
 assert.equal(requests[1].url,apiOrigin+'calculate');
 assert.equal(requests[1].opts.method,'POST');
 assert.equal(requests[1].opts.headers['Content-Type'],'application/json');
 assert.equal(requests[1].opts.headers.Authorization,undefined);
 // Disconnect cancels all in-flight work, invalidates the session and clears data.
 let resolveResponse;
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const delayed=run("api('calculate',{request:{source:'aliot'}})");
 run("disconnect()");
 assert.equal(run('sessionController'),null);assert.ok(requests[2].opts.signal.aborted);
 assert.equal(run('catalog'),null);
 resolveResponse(reply({levels:[9,8,7]}));await assert.rejects(delayed,{name:'AbortError'});
 await assert.rejects(run("api('catalog')"),{name:'AbortError'});
 assert.equal(requests.length,3);
 // An old protected server returns 401; report a safe retry message.
 handler=async()=>reply({error:'untrusted server error'},401);
 await run('connect()');
 assert.equal(run('sessionController'),null);assert.match(document.querySelector('#betaStatus').textContent,/ещё не обновлён/);
 assert.equal(document.querySelector('#betaStatus').textContent.includes('untrusted server error'),false);
 // Stale catalog response, even if transport ignores abort, cannot redraw.
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const connecting=run('connect()');run('disconnect()');
 resolveResponse(reply({apiVersion:1,version:'4.0.0'}));await connecting;
 assert.equal(drawCalls,1);assert.equal(run('catalog'),null);
 // Old job cannot render after disconnect, even after reconnect to another session.
 handler=async()=>reply({apiVersion:1,version:'4.0.0'});
 await run('connect()');
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const pumping=run("pending={id:latest,body:{request:{source:'aliot'}}};pump()");
 run('disconnect()');resolveResponse(reply({levels:[1,2,3]}));await pumping;
 assert.equal(renderCalls,0);assert.equal(run('active'),null);assert.equal(run('sessionController'),null);
 // An incompatible server in mid-calculation returns to retry screen.
 handler=async()=>reply({apiVersion:1,version:'4.0.0'});await run('connect()');
 handler=async()=>reply({},401);await run("pending={id:latest,body:{request:{source:'aliot'}}};pump()");
 assert.equal(run('sessionController'),null);assert.match(document.querySelector('#betaStatus').textContent,/ещё не обновлён/);
 // Release contract: older API without new capabilities stays usable, future/mismatched releases do not.
 for(const data of [{version:'4.0.0',apiVersion:1,releaseVersion:'4.0.0-beta.6'},{version:'4.0.0',apiVersion:1,releaseVersion:'4.0.0-beta.5'},{version:'4.0.0',apiVersion:1,commonMetrics:'equal-area-common-v1'}]){
  handler=async()=>reply(data);await run('connect()');assert.equal(run('sessionController'),null);assert.match(document.querySelector('#betaStatus').textContent,/Несовместимый выпуск/);
 }
 handler=async()=>reply({version:'4.0.0',apiVersion:1,releaseVersion:'4.0.0-beta.4'});
 await run('connect()');assert.ok(run('sessionController'));assert.match(document.querySelector('#betaActions .hint').textContent,/совместимость Beta.4/);run('disconnect()');
 handler=async()=>reply({version:'4.0.0',apiVersion:1,releaseVersion:'4.0.0-beta.5',commonMetrics:'equal-area-common-v1',beams:{id:'MAX'}});
 await run('connect()');assert.ok(run('sessionController'));assert.match(document.querySelector('#betaActions .hint').textContent,/4.0.0-beta.5/);assert.equal(run('availableSources().length'),5);run('disconnect()');
 console.log('anonymous transport, fixed destination, release compatibility, rejection, abort, stale responses, retry OK');
})().catch(e=>{console.error(e.message);process.exitCode=1});
