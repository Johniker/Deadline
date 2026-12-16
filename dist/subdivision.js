// Catmull-Clark on a closed control cage. Interpolate the paint and joint
// coordinates along with the surface so that pose weights follow the knuckles.
export function refine(vertices,faces){
  const n=vertices.length,points=[],polygons=[],edges=new Map();
  const neighbors=vertices.map(()=>[]),incident=vertices.map(()=>[]);
  function average(ids){
    const value=vertices[ids[0]].map(()=>0);
    for(const id of ids)for(let k=0;k<value.length;k++)value[k]+=vertices[id][k]/ids.length;
    return value;
  }
  const centroids=faces.map(average);
  for(const [i,face] of faces.entries()){
    const sides=[];
    for(const [j,a] of face.entries()){
      const b=face[(j+1)%face.length],key=Math.max(a,b)*n+Math.min(a,b);
      let edge=edges.get(key);
      if(!edge){
        edge={a,b,faces:[],point:n+faces.length+edges.size};
        edges.set(key,edge);neighbors[a].push(b);neighbors[b].push(a);
      }else if(edge.a!==b||edge.b!==a)throw Error('Inconsistent cage winding');
      incident[a].push(i);
      edge.faces.push(i);
      sides.push(edge.point);
    }
    for(const [j,v] of face.entries())polygons.push([v,sides[j],n+i,sides[(j+face.length-1)%face.length]]);
  }
  for(const [i,p] of vertices.entries()){
    const count=neighbors[i].length,adjacent=average(neighbors[i]);
    points.push(p.map((value,k)=>{
      let f=0;
      for(const j of incident[i])f+=centroids[j][k]/count;
      return (f+adjacent[k]+(count-2)*value)/count;
    }));
  }
  for(const p of centroids)points.push(p);
  for(const {a,b,faces:[f,g,...more]} of edges.values()){
    if(g===undefined||more.length)throw Error('Open or nonmanifold cage');
    points.push(vertices[a].map((v,k)=>(v+vertices[b][k]+centroids[f][k]+centroids[g][k])*.25));
  }
  return {vertices:points,faces:polygons};
}
