import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist'),qaRoot=path.resolve('tests');
const mime={'.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    let pathname=url.pathname==='/'?'/index.html':url.pathname;
    const base=pathname.startsWith('/__qa/')?qaRoot:root;
    if(base===qaRoot)pathname=pathname.slice('/__qa'.length);else if(pathname.startsWith('/dist/'))pathname=pathname.slice('/dist'.length);
    const file=path.resolve(base,'.'+decodeURIComponent(pathname));
    if(!file.startsWith(base+path.sep)){res.writeHead(403).end();return;}
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404).end('Not found');}
});
server.listen(4173,'0.0.0.0',()=>console.log('Local: http://localhost:4173'));
