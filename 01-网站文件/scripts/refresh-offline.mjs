import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const files=[];
function visit(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory())visit(full);else files.push(path.relative(root,full).replaceAll('\\','/'));}}
visit(root);files.sort();
const media=files.filter(name=>/\.(mp3|mp4|ogg|wav)$/i.test(name)).map(name=>{const data=fs.readFileSync(path.join(root,name));return {path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};});
const assets=files.filter(name=>!['precache.json','service-worker.js'].includes(name)&&!media.some(item=>item.path===name));
const digest=createHash('sha256');
for(const name of assets){digest.update(name);digest.update(fs.readFileSync(path.join(root,name)));}
digest.update(JSON.stringify(media));
const version=digest.digest('hex').slice(0,16);
fs.writeFileSync(path.join(root,'precache.json'),JSON.stringify({version,assets:[...assets,'precache.json'],media},null,2)+'\n');
const sw=path.join(root,'service-worker.js');
fs.writeFileSync(sw,fs.readFileSync(sw,'utf8').replace(/const BUILD = '[^']*';/,`const BUILD = '${version}';`));
console.log(JSON.stringify({version,shellFiles:assets.length+1,mediaFiles:media.length,mediaBytes:media.reduce((n,item)=>n+item.bytes,0)}));
