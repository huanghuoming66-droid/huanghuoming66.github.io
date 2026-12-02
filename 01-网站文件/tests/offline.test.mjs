import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const scope='https://example.test/mindguard/';
const manifest=JSON.parse(fs.readFileSync(path.join(root,'precache.json'),'utf8'));
const mime={'.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.mp3':'audio/mpeg','.mp4':'video/mp4'};
function harness(){
  const stores=new Map(),listeners=new Map();
  let offline=false;
  const key=value=>typeof value==='string'?value:value.url;
  async function fetchMock(input){
    if(offline)throw new Error('offline');
    const url=new URL(key(input));
    if(url.pathname.includes('/api/'))return Response.json({ready:true,secret:'must not cache'});
    const relative=decodeURIComponent(url.pathname.slice(new URL(scope).pathname.length));
    const full=path.join(root,relative||'index.html');
    if(!fs.existsSync(full)||!fs.statSync(full).isFile())return new Response('Not found',{status:404});
    const bytes=fs.readFileSync(full);
    return new Response(bytes,{headers:{'Content-Type':mime[path.extname(full)]||'application/octet-stream','Content-Length':String(bytes.length)}});
  }
  const caches={
    async open(name){if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return {
      async match(input){return store.get(key(input))?.clone();},
      async put(input,response){store.set(key(input),response.clone());},
      async addAll(inputs){for(const input of inputs){const response=await fetchMock(input);if(!response.ok)throw new Error('download failed');store.set(key(input),response);}}
    };},
    async keys(){return [...stores.keys()];},
    async delete(name){return stores.delete(name);}
  };
  const self={registration:{scope},clients:{async claim(){}},async skipWaiting(){},addEventListener(name,callback){listeners.set(name,callback);}};
  const context={self,caches,fetch:fetchMock,URL,Request,Response,Headers,AbortSignal,crypto:webcrypto,TextEncoder,Uint8Array,ArrayBuffer,console};
  vm.runInNewContext(fs.readFileSync(path.join(root,'service-worker.js'),'utf8'),context);
  async function event(name,extra={}){const pending=[];let response;listeners.get(name)({...extra,waitUntil(value){pending.push(value);},respondWith(value){response=value;}});await Promise.all(pending);return await response;}
  async function request(relative,init){return event('fetch',{request:new Request(new URL(relative,scope),init)});}
  return {stores,event,request,offline(value){offline=value;}};
}
test('manifest assets exist, use relative safe paths, and installable icons have correct PNG size',()=>{
  for(const file of manifest.assets){assert(!file.startsWith('/')&&!file.includes('..')&&!file.startsWith('api/'));assert(fs.existsSync(path.join(root,file)),file);}
  for(const size of [192,512]){const png=fs.readFileSync(path.join(root,`icons/icon-${size}.png`));assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);}
});
test('shell works under a GitHub subpath offline while API is never cached',async()=>{
  const h=harness();await h.event('install');await h.event('activate');
  let response=await h.request('api/config');assert.equal(response.status,200);
  h.offline(true);
  response=await h.request('index.html');assert.equal(response.status,200);assert.match(await response.text(),/MindGuard/);
  response=await h.request('./');assert.equal(response.status,200);
  response=await h.request('api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-MindGuard-Access':'private'},body:JSON.stringify({messages:[{role:'user',content:'private text'}]})});
  assert.equal(response.status,503);assert.equal((await response.json()).error.code,'OFFLINE');
  for(const store of h.stores.values())for(const key of store.keys())assert(!key.includes('/api/'));
});
test('media is saved only by explicit command; cached range playback and seek work offline',async()=>{
  const h=harness();await h.event('install');await h.event('activate');h.offline(true);
  assert.equal((await h.request('media/relex.mp4')).status,503);
  h.offline(false);const messages=[];
  await h.event('message',{data:{type:'cache-media'},ports:[{postMessage(value){messages.push(value);}}]});
  assert.equal(messages.at(-1).type,'media-complete');assert.equal(messages.at(-1).completed,6);
  h.offline(true);
  const file='media/relex.mp4',original=fs.readFileSync(path.join(root,file));
  let response=await h.request(file,{headers:{Range:'bytes=32-63'}});assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),`bytes 32-63/${original.length}`);assert.deepEqual(Buffer.from(await response.arrayBuffer()),original.subarray(32,64));
  response=await h.request(file,{headers:{Range:'bytes=-16'}});assert.deepEqual(Buffer.from(await response.arrayBuffer()),original.subarray(-16));
  response=await h.request(file,{headers:{Range:`bytes=${original.length}-`}});assert.equal(response.status,416);
  response=await h.request('audio/chopin-nocturne.mp3');assert.equal(response.status,200);
});
test('failed media saving reports failure rather than completed download',async()=>{
  const h=harness();await h.event('install');h.offline(true);const messages=[];
  await h.event('message',{data:{type:'cache-media'},ports:[{postMessage(value){messages.push(value);}}]});
  assert.equal(messages.at(-1).type,'media-error');assert(!messages.some(value=>value.type==='media-complete'));
});
