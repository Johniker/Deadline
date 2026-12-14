// Compact GPU instance buffers only when a region boundary changes.
// Keep original transforms and colours so a recycled region restores exactly.
export function cullRegion(group,plane){group.traverse(mesh=>{if(!mesh.isInstancedMesh)return;let source=mesh.userData.regionInstances;if(!source){source=mesh.userData.regionInstances={count:mesh.count,matrices:mesh.instanceMatrix.array.slice(),colors:mesh.instanceColor?.array.slice(),key:null};mesh.geometry.computeBoundingBox();}const planes=plane?(Array.isArray(plane)?plane:[plane]):[],key=planes.length?planes.map(p=>[p.normal.z,p.constant,group.position.z].join(':')).join('|'):'all';if(source.key===key)return;source.key=key;const box=mesh.geometry.boundingBox,matrix=mesh.instanceMatrix.array,colors=mesh.instanceColor?.array,whole=!!mesh.material.userData.natureBounds,rock=!!mesh.material.userData.rockSurface;let count=0;
for(let i=0;i<source.count;i++){const n=i*16,e=source.matrices;let visible=true;if(planes.length){let min=e[n+14]+group.position.z,max=min;for(const[index,lo,hi]of [[2,box.min.x,box.max.x],[6,box.min.y,box.max.y],[10,box.min.z,box.max.z]]){const a=e[n+index]*lo,b=e[n+index]*hi;min+=Math.min(a,b);max+=Math.max(a,b);}visible=planes.every(p=>{const z=whole?(min+max)*.5:rock?(p.normal.z>0?min:max):p.normal.z>0?max:min;return z*p.normal.z+p.constant-(rock?20:0)>=-1e-5;});}if(!visible)continue;matrix.set(e.subarray(n,n+16),count*16);if(colors&&source.colors)colors.set(source.colors.subarray(i*3,i*3+3),count*3);count++;}mesh.count=count;mesh.boundingSphere=null;mesh.boundingBox=null;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;});}


// Keep distant landscape silhouettes; tiny windows, grass and trim return well before arrival.
export function setRegionDetail(group,far){
 if(group.userData.detailFar===far)return;group.userData.detailFar=far;
 group.traverse(mesh=>{if(!mesh.isMesh)return;if(mesh.userData.regionVisible===undefined)mesh.userData.regionVisible=mesh.visible;if(!far){mesh.visible=mesh.userData.regionVisible;return;}
  if(mesh.userData.regionDetailLarge===undefined){const m=mesh.material;let large=!!(mesh.userData.regionSurface||m?.userData.terrainKind||m?.userData.basinSurface||m?.userData.natureBounds);mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox,dx=b.max.x-b.min.x,dy=b.max.y-b.min.y,dz=b.max.z-b.min.z;
   if(mesh.isInstancedMesh){const a=mesh.userData.regionInstances?.matrices||mesh.instanceMatrix.array;for(let i=0;i<a.length;i+=16){const h=Math.abs(a[i+1])*dx+Math.abs(a[i+5])*dy+Math.abs(a[i+9])*dz,w=Math.abs(a[i])*dx+Math.abs(a[i+4])*dy+Math.abs(a[i+8])*dz;if(h>=3&&w>=1.8){large=true;break;}}}else large||=dy*mesh.scale.y>=3&&dx*mesh.scale.x>=1.8;
   mesh.userData.regionDetailLarge=large;
  }mesh.visible=mesh.userData.regionVisible&&mesh.userData.regionDetailLarge;
 });
}
