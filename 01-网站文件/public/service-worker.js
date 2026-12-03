/* Offline assets only. Conversation requests, text and passphrases are never cached. */
'use strict';
const BUILD = '5cf9019dff0d7f75';
const MEDIA_BUILD = '40b90757241bf24e';
const SCOPE = self.registration.scope;
const PREFIX = 'mindguard:' + encodeURIComponent(SCOPE) + ':';
const SHELL = PREFIX + BUILD + ':shell';
const MEDIA = PREFIX + MEDIA_BUILD + ':media';
const localURL = name => new URL(name, SCOPE).href;
const manifestURL = localURL('precache.json');
let manifestPromise;

function safePath(value) {
  return typeof value === 'string' && value.length > 0 && !value.startsWith('/') &&
    !value.includes('\\') && !value.includes('?') && !value.includes('#') &&
    !value.split('/').some(part => part === '..' || part === '.') &&
    !/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^api(?:\/|$)/i.test(value);
}
function validateManifest(data) {
  if (!data || data.version !== BUILD || data.mediaVersion !== MEDIA_BUILD || !Array.isArray(data.assets) || !Array.isArray(data.media) ||
      !data.assets.every(safePath) || !data.media.every(item => safePath(item.path) && Number.isSafeInteger(item.bytes) && item.bytes > 0 && /^[a-f0-9]{64}$/.test(item.sha256))) {
    throw new Error('Invalid offline asset manifest.');
  }
  return data;
}
async function manifest() {
  if (!manifestPromise) manifestPromise = (async () => {
    const cache = await caches.open(SHELL);
    const response = await cache.match(manifestURL);
    if (!response) throw new Error('Offline manifest unavailable.');
    return validateManifest(await response.json());
  })().catch(error => { manifestPromise = null; throw error; });
  return manifestPromise;
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const response = await fetch(manifestURL, {cache:'no-store', credentials:'omit'});
  if (!response.ok) throw new Error('Cannot load offline manifest.');
  const data = validateManifest(await response.clone().json());
  const cache = await caches.open(SHELL);
  try {
    await cache.put(manifestURL, response);
    await cache.addAll(data.assets.filter(name => name !== 'precache.json').map(name => new Request(localURL(name), {cache:'reload', credentials:'omit'})));
  } catch (error) {
    await caches.delete(SHELL);
    throw error;
  }
  await self.skipWaiting();
})()));
async function verifiedMedia(response,item) {
  if (!response || response.status !== 200) return null;
  try {
    const buffer=await response.arrayBuffer();
    if(buffer.byteLength!==item.bytes)return null;
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),byte=>byte.toString(16).padStart(2,'0')).join('');
    if(digest!==item.sha256)return null;
    const headers=new Headers(response.headers);
    headers.delete('Content-Encoding');headers.set('Content-Length',String(buffer.byteLength));
    headers.set('Accept-Ranges','bytes');headers.set('X-MindGuard-Media-SHA256',item.sha256);
    return new Response(buffer,{status:200,headers});
  }catch{return null;}
}
async function preserveSavedMedia(oldKeys) {
  if(!oldKeys.length)return true;
  const data=await manifest(),target=await caches.open(MEDIA);
  let copied=true;
  for(const item of data.media){
    const url=localURL(item.path);
    if(await target.match(url))continue;
    // Older packages put videos in media/. Recover only known same-scope paths.
    const candidates=[url];
    if(/^[^/]+\.mp4$/i.test(item.path))candidates.push(localURL('media/'+item.path));
    let valid;
    for(const key of oldKeys){
      const old=await caches.open(key);
      for(const candidate of candidates){valid=await verifiedMedia(await old.match(candidate),item);if(valid)break;}
      if(valid)break;
    }
    if(valid){try{await target.put(url,valid);}catch{copied=false;}}
  }
  return copied;
}
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys=await caches.keys(),oldMedia=keys.filter(key=>key.startsWith(PREFIX)&&key.endsWith(':media')&&key!==MEDIA);
  let mediaPreserved=false;
  try{mediaPreserved=await preserveSavedMedia(oldMedia);}catch{}
  for (const key of keys) {
    if (key.startsWith(PREFIX) && key !== SHELL && key !== MEDIA && (!key.endsWith(':media')||mediaPreserved)) await caches.delete(key);
  }
  await self.clients.claim();
})()));

function offlineAPI() {
  return new Response(JSON.stringify({error:{code:'OFFLINE',message:'LongCat chat needs internet. Your draft stays in this tab. / 龙猫对话需要联网，草稿保留在本标签页。'}}), {
    status:503, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
  });
}
async function byteRange(response, range, head = false) {
  const buffer = await response.arrayBuffer();
  const size = buffer.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges','bytes');
  headers.delete('Content-Encoding');
  let start, end;
  if (match && (match[1] || match[2])) {
    if (!match[1]) {
      const count = Number(match[2]);
      if (Number.isSafeInteger(count) && count > 0) { start = Math.max(0,size-count); end = size-1; }
    } else {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]),size-1) : size-1;
    }
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || start > end) {
    headers.set('Content-Range','bytes */'+size); headers.set('Content-Length','0');
    return new Response(null,{status:416,headers});
  }
  headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  headers.set('Content-Length',String(end-start+1));
  return new Response(head ? null : buffer.slice(start,end+1),{status:206,headers});
}
async function localAsset(request, url) {
  const shell = await caches.open(SHELL), media = await caches.open(MEDIA);
  let key = url.origin + url.pathname;
  if (key === SCOPE || key === SCOPE.replace(/\/$/,'')) key = localURL('index.html');
  let cached = await shell.match(key) || await media.match(key);
  if (!cached && request.mode === 'navigate') cached = await shell.match(localURL('index.html'));
  if (cached) {
    if (request.headers.has('Range')) return byteRange(cached,request.headers.get('Range'),request.method === 'HEAD');
    if (request.method === 'HEAD') return new Response(null,{status:cached.status,headers:cached.headers});
    return cached;
  }
  // New media is never downloaded into Cache Storage automatically.
  try { return await fetch(request); }
  catch { return new Response('This file is not saved offline. / 此文件尚未保存到离线缓存。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}); }
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url), scope = new URL(SCOPE);
  if (url.origin !== scope.origin) return;
  const relative = url.pathname.startsWith(scope.pathname) ? url.pathname.slice(scope.pathname.length) : '';
  if (/^api(?:\/|$)/i.test(relative) || /^\/api(?:\/|$)/i.test(url.pathname)) {
    event.respondWith(fetch(event.request).catch(offlineAPI));
    return;
  }
  if (!['GET','HEAD'].includes(event.request.method) || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(localAsset(event.request,url));
});

async function mediaStatus() {
  const data = await manifest(), cache = await caches.open(MEDIA);
  let completed = 0, bytes = 0;
  for (const item of data.media) {
    const stored = await cache.match(localURL(item.path));
    if (stored && Number(stored.headers.get('Content-Length')) === item.bytes && stored.status === 200) { completed++; bytes += item.bytes; }
  }
  return {type:'media-status',completed,total:data.media.length,bytes,complete:completed===data.media.length};
}
let mediaJob;
async function saveMedia(port) {
  if (mediaJob) { port.postMessage({type:'media-error',message:'Another media download is already running. / 音视频正在下载，请稍后查看。'}); return; }
  mediaJob = true;
  try {
    const data = await manifest(), cache = await caches.open(MEDIA);
    let completed = 0, bytes = 0;
    for (const item of data.media) {
      const url = localURL(item.path);
      const existing = await cache.match(url);
      if (existing && Number(existing.headers.get('Content-Length')) === item.bytes && existing.status === 200) {
        completed++; bytes += item.bytes; port.postMessage({type:'media-progress',completed,total:data.media.length,bytes}); continue;
      }
      const response = await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(120000)});
      if (!response.ok || response.status !== 200 || !/^(?:audio|video)\//i.test(response.headers.get('Content-Type')||'')) throw new Error('A media file could not be downloaded.');
      const checked=await verifiedMedia(response,item);
      if(!checked)throw new Error('A media file failed verification.');
      await cache.put(url,checked);
      completed++; bytes += item.bytes;
      port.postMessage({type:'media-progress',completed,total:data.media.length,bytes});
    }
    const status = await mediaStatus();
    if (!status.complete) throw new Error('Offline media verification is incomplete.');
    port.postMessage({...status,type:'media-complete'});
  } catch (error) {
    port.postMessage({type:'media-error',message:'Media was not fully saved. Keep this page online and try again. / 音视频尚未全部保存，请联网后重试。'});
  } finally { mediaJob = null; }
}
self.addEventListener('message', event => {
  const port = event.ports?.[0];
  if (!port) return;
  if (event.data?.type === 'cache-media') event.waitUntil(saveMedia(port));
  else if (event.data?.type === 'media-status') event.waitUntil(mediaStatus().then(status=>port.postMessage(status)).catch(()=>port.postMessage({type:'media-error',message:'Offline cache is not ready. / 离线缓存尚未就绪。'})));
});
