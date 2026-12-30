#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=html.slice(html.indexOf("let sessionController=null"),html.indexOf("const esc=s=>",html.indexOf("let sessionController=null")));

async function run(core,opts={}){
 let now=0,id=0,timers=new Map(),requests=[],rendered=[],disconnected=[],s={manual:true,levels:Array(13).fill(0),queuedEdits:[],result:{levels:Array(13).fill(0)},loading:false,error:''},req={source:'aliot',requestedW:100,balance:0};
 const set=(cb,ms)=>{const n=++id;timers.set(n,{at:now+ms,cb});return n};
 const clear=n=>timers.delete(n);
 class Sig{aborted=false;listeners=new Set();addEventListener(n,f){this.listeners.add(f)}removeEventListener(n,f){this.listeners.delete(f)}}
 class Ctrl{signal=new Sig();abort(){if(this.signal.aborted)return;this.signal.aborted=true;for(const f of this.signal.listeners)f()}}
 class AbortErr extends Error{constructor(m,n){super(m);this.name=n}}
 const mkFetch=(url,options)=>new Promise((resolve,reject)=>{
  const body=JSON.parse(options.body),entry={start:now,body,aborted:false,index:requests.length};requests.push(entry);
  const status=opts.statuses?.[entry.index]??200,lat=opts.latencies?.[entry.index]??500;
  set(()=>{const levels=body.levels?.slice()??Array(13).fill(0);for(const [i,v] of body.edits??[])levels[i]=v;const datum={levels,channelLimits:Array(13).fill(100),request:body.request};resolve({ok:status===200,status,json:async()=>datum})},lat);
  options.signal.addEventListener('abort',()=>{entry.aborted=true;if(!opts.ignoreAbort)reject(new AbortErr('aborted','AbortError'))})
 });
 const fn=new Function('AbortController','DOMException','performance','setTimeout','clearTimeout','fetch','API_BASE','state','request','renderResult','disconnect','src',core+'\nsessionController=new AbortController();return {compute,api,stop:()=>{sessionId++;sessionController.abort();latest++;clearTimeout(delay);pending=null;}};');
 const api=fn(Ctrl,AbortErr,{now:()=>now},set,clear,mkFetch,'https://example.test/',()=>s,()=>({...req}),()=>{if(!s.loading&&s.result)rendered.push({at:now,levels:s.result.levels.slice(),error:s.error,source:s.result.request?.source})},m=>{disconnected.push(m)},1);
 async function flush(){for(let i=0;i<12;i++)await Promise.resolve()}
 async function advance(to){while(true){const events=[...timers.entries()].filter(([,e])=>e.at<=to).sort((x,y)=>x[1].at-y[1].at||x[0]-y[0]);if(!events.length)break;const [k,e]=events[0];timers.delete(k);now=e.at;e.cb();await flush()}now=to;await flush()}
 for(const [at,edit,source] of opts.events??[[0,[0,10]],[120,[1,20]],[250,[2,30]],[600,[3,40]]]){await advance(at);if(source)req={...req,source};api.compute(edit?[edit]:undefined);await flush()}
 await advance(3000);
 return {requests,rendered,disconnected,state:s}
}

(async()=>{
 const candidate=await run(core),late=await run(core,{ignoreAbort:true,latencies:[1500,1200,500,500]});
 assert.deepEqual(candidate.state.levels.slice(0,4),[10,20,30,40]);
 assert.equal(candidate.state.queuedEdits.length,0);assert.equal(candidate.state.loading,false);
 assert.deepEqual(late.state.levels.slice(0,4),[10,20,30,40]);
 assert.ok(candidate.requests.every((v,i)=>i===0||v.start-candidate.requests[i-1].start>=250));
 assert.deepEqual(candidate.requests.at(-1).body.edits,[[0,10],[1,20],[2,30],[3,40]]);
 assert.equal(candidate.rendered.at(-1).at,1250);
 const error=await run(core,{events:[[0,[0,10]],[300,[1,20]]],statuses:[200,429]});assert.match(error.state.error,/Слишком много/);
 const stale=await run(core,{events:[[0,[0,10]],[300,[1,20]]],statuses:[401,200],ignoreAbort:true});assert.equal(stale.disconnected.length,0);
 const final401=await run(core,{events:[[0,[0,10]]],statuses:[401]});assert.equal(final401.disconnected.length,1);
 const source=await run(core,{events:[[0,null,'radion'],[50,null,'orphek'],[100,null,'ati']]});assert.equal(source.requests.length,1);assert.equal(source.requests[0].body.request.source,'ati');
 console.log('latest-only cumulative edits, stale responses, 429/401 and source debounce OK');
})().catch(e=>{console.error(e);process.exitCode=1});
