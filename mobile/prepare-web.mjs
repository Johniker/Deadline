// Stage only the runtime and mobile-quality resources, never a remote site.
import {mkdir,readFile,copyFile,readdir,rm,writeFile,access} from 'node:fs/promises';
import {dirname,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
const source=join(here,'..','dist'),web=join(here,'www');
await access(join(source,'index.html'));
await access(join(source,'assets/models/mobile/overalls.glb'));
const version=JSON.parse(await readFile(join(here,'..','package.json'),'utf8')).version;

// Only clean the dedicated output folder next to this script.
await rm(web,{recursive:true,force:true});
let count=0;
async function copy(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,entry.name),key=relative(source,path).split(sep).join('/');
    if(entry.isDirectory()){
      if(key!=='assets/models/fast')await copy(path);
      continue;
    }
    if(!entry.isFile()||entry.name.startsWith('.')||key.endsWith('.prompt.md'))continue;
    if(key==='studio.html'||key==='studio.js')continue;
    if(/^assets\/models\/[^/]+\.(?:png|glb)$/.test(key)&&
        !['assets/models/rifle.glb','assets/models/fire-rate.glb'].includes(key))continue;
    if(!/\.(?:html|css|js|json|webp|svg|glb|mp3|wav|ogg|md|txt)$/i.test(key))continue;
    const dest=join(web,key);
    await mkdir(dirname(dest),{recursive:true});
    await copyFile(path,dest);
    count++;
  }
}
await copy(source);
// Keep hardware back handling out of the web distribution.
const html=join(web,'index.html');
const page=await readFile(html,'utf8');
if(!page.includes('</head>'))throw Error('Missing document head');
await copyFile(join(here,'native.js'),join(web,'native.js'));
await writeFile(html,page.replace('</head>','  <script defer src="./native.js"></script>\n</head>'));
for(const file of ['index.html','main.js','scene.js','vendor/three.module.js',
  'assets/sfx/medal.mp3','assets/models/mobile/terrain-atlas-v24.webp','assets/music/the-rush-classic.mp3']){
  await access(join(web,file));
}
// Validate deferred bosses, clips and both offline soundtrack banks before syncing.
const {BOSSES}=await import('../dist/bosses.js');
const {MUSIC_TRACKS}=await import('../dist/music.js');
for(const boss of BOSSES){
  await access(join(web,'assets','dance',boss.model+'.webp'));
  await access(join(web,'assets','models','mobile',boss.model+'.glb'));
}
for(const {file} of Object.values(MUSIC_TRACKS))await access(join(web,'assets','music',file));
console.log('DEADLANE '+version+' — '+count+' local files');
