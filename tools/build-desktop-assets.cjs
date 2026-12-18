// Run from the repository root with Node 22+ and sharp.
// Keep desktop geometry, skinning, animations, PBR channels and full atlas sizes.
const sharp=require('sharp');
const {readFile,mkdir,writeFile}=require('node:fs/promises');
const {gzipSync}=require('node:zlib');
const source='dist/assets/models/',out=source+'fast/';
const pad4=n=>(n+3)&~3;

async function packModel(name){
  const input=await readFile(source+name+'.glb');
  const end=20+input.readUInt32LE(12);
  const doc=JSON.parse(input.toString('utf8',20,end)),bin=input.subarray(end+8);
  const images=new Map(doc.images.map(image=>[image.bufferView,image]));
  const parts=[];
  let length=0;
  for(const [index,view] of doc.bufferViews.entries()){
    const offset=view.byteOffset||0;
    let data=bin.subarray(offset,offset+view.byteLength);
    const image=images.get(index);
    if(image){
      const texture=sharp(data);
      if(image.mimeType==='image/png'){
        if(!(await texture.stats()).isOpaque)throw Error('Alpha in '+name);
        data=await texture.jpeg({quality:91,chromaSubsampling:'4:4:4',mozjpeg:true}).toBuffer();
        image.mimeType='image/jpeg';
      }else if(name==='palm-tree'){
        // The game already caps palm maps at 1024 after download.
        data=await texture.resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true})
          .jpeg({quality:92,chromaSubsampling:'4:4:4',mozjpeg:true}).toBuffer();
      }
    }
    view.byteOffset=length;
    view.byteLength=data.length;
    parts.push(data,Buffer.alloc(pad4(data.length)-data.length));
    length+=pad4(data.length);
  }
  doc.buffers[0].byteLength=length;
  const json=Buffer.from(JSON.stringify(doc));
  const size=pad4(json.length);
  const header=Buffer.alloc(28+size,32);
  input.copy(header,0,0,20);
  header.writeUInt32LE(header.length+length,8);
  header.writeUInt32LE(size,12);
  json.copy(header,20);
  header.writeUInt32LE(length,20+size);
  header.writeUInt32LE(0x004e4942,24+size);
  const packed=gzipSync(Buffer.concat([header,...parts]),{level:9,mtime:0});
  await writeFile(out+name+'.glb.gz',packed);
  console.log(name,input.length,'->',packed.length);
}

async function build(){
  await mkdir(out,{recursive:true});
  for(const name of ['terrain-atlas-v24','architecture-atlas-v29','foliage-atlas-v23','winter-boughs-v24']){
    const data=await sharp(source+name+'.png').webp({quality:93,alphaQuality:100,effort:5}).toBuffer();
    await writeFile(out+name+'.webp',data);
    console.log(name,data.length);
  }
  for(const name of ['survivor','overalls','runner','bloater','butcher','rotten-suit','palm-tree','cop','chef','brute'])await packModel(name);
}
build().catch(error=>{console.error(error);process.exitCode=1;});
