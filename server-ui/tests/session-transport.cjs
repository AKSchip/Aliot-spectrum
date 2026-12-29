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
const sandbox={document,fetch:(url,opts)=>{requests.push({url,opts});return handler(url,opts)},AbortController,DOMException,setTimeout,clearTimeout,location:{origin:'https://akschip.github.io'},console,drawStub:()=>drawCalls++,renderStub:()=>renderCalls++};
vm.createContext(sandbox);
function run(s){return vm.runInContext(s,sandbox)}
run(script);
run('draw=drawStub;renderResult=renderStub;closePNG=()=>{};');
const token='unit_only_0123456789abcdefghijklmnopqrstuvwxyz';
const reply=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const apiOrigin='https://179.254.92.102/beta/api/v1/';
(async()=>{
 assert.equal(requests.length,0);
 assert.equal(document.querySelector('#betaActions').hidden,true);
 assert.ok(document.querySelector('main').innerHTML.includes('type="password"'));
 assert.ok(document.querySelector('main').innerHTML.includes('autocomplete="current-password"'));
 assert.ok(document.querySelector('main').innerHTML.includes('autocomplete="username"'));
 assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(script));
 assert.match(html,/connect-src https:\/\/179\.254\.92\.102;/);
 assert.ok(!/new URLSearchParams|location\.search/.test(script));
 let callCount=requests.length;
 await run("connect('bad key')");
 assert.equal(requests.length,callCount,'invalid token rejected locally');
 sandbox.location.origin='https://evil.invalid';await run('connect('+JSON.stringify(token)+')');assert.equal(requests.length,callCount,'wrong origin rejected before request');sandbox.location.origin='https://akschip.github.io';
 // Successful connect.
 handler=async()=>reply({version:'4.0.0',apiVersion:1});
 await run('connect('+JSON.stringify(token)+')');
 assert.equal(drawCalls,1);assert.equal(run('betaToken')===token,true);
 assert.equal(requests[0].url,apiOrigin+'catalog');
 assert.equal(requests[0].opts.headers.Authorization==='Bearer '+token,true);
 assert.equal(requests[0].opts.credentials,'omit');
 assert.equal(requests[0].opts.redirect,'error');
 assert.equal(requests[0].opts.referrerPolicy,'no-referrer');
 assert.equal(requests[0].opts.cache,'no-store');
 assert.equal(requests[0].opts.method,'GET');
 await assert.rejects(run("api('https://evil.invalid/')"),{name:'AbortError'});
 assert.equal(requests.length,1,'unknown routes cannot exfiltrate the key');
 // POST uses JSON and token solely in authorization header.
 handler=async()=>reply({levels:[1,2,3]});
 const result=await run("api('calculate',{request:{source:'aliot'}})");
 assert.equal(result.levels.length,3);
 assert.equal(requests[1].url,apiOrigin+'calculate');
 assert.equal(requests[1].opts.method,'POST');
 assert.equal(requests[1].opts.headers['Content-Type'],'application/json');
 assert.equal(requests[1].opts.body.includes(token),false);
 // Disconnect cancels all in-flight work, invalidates the session and clears data.
 let resolveResponse;
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const delayed=run("api('calculate',{request:{source:'aliot'}})");
 run("disconnect()");
 assert.equal(run('betaToken'), '');assert.ok(requests[2].opts.signal.aborted);
 assert.equal(run('catalog'),null);
 resolveResponse(reply({levels:[9,8,7]}));await assert.rejects(delayed,{name:'AbortError'});
 await assert.rejects(run("api('catalog')"),{name:'AbortError'});
 assert.equal(requests.length,3);
 // Failed key clears token and reports safe status instead of untrusted API text.
 handler=async()=>reply({error:'secret in error '+token},401);
 await run('connect('+JSON.stringify(token)+')');
 assert.equal(run('betaToken'),'');assert.match(document.querySelector('#betaStatus').textContent,/Неверный или просроченный/);
 assert.equal(document.querySelector('#betaStatus').textContent.includes(token),false);
 // Stale catalog response, even if transport ignores abort, cannot redraw.
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const connecting=run('connect('+JSON.stringify(token)+')');run('disconnect()');
 resolveResponse(reply({apiVersion:1,version:'4.0.0'}));await connecting;
 assert.equal(drawCalls,1);assert.equal(run('catalog'),null);
 // Old job cannot render after disconnect, even after reconnect to another session.
 handler=async()=>reply({apiVersion:1,version:'4.0.0'});
 await run('connect('+JSON.stringify(token)+')');
 handler=()=>new Promise(resolve=>resolveResponse=resolve);
 const pumping=run("pending={id:latest,body:{request:{source:'aliot'}}};pump()");
 run('disconnect()');resolveResponse(reply({levels:[1,2,3]}));await pumping;
 assert.equal(renderCalls,0);assert.equal(run('inFlight'),false);assert.equal(run('betaToken'),'');
 // An expired key in the middle of an authenticated calculation returns to login.
 handler=async()=>reply({apiVersion:1,version:'4.0.0'});await run('connect('+JSON.stringify(token)+')');
 handler=async()=>reply({},401);await run("pending={id:latest,body:{request:{source:'aliot'}}};pump()");
 assert.equal(run('betaToken'),'');assert.match(document.querySelector('#betaStatus').textContent,/Неверный или просроченный/);
 console.log('transport, authentication, fixed destination, rejection, abort, stale responses and token cleanup OK');
})().catch(e=>{console.error(e.message);process.exitCode=1});
