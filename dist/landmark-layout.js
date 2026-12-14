export const OASIS=Object.freeze({x:-24,z:-114,rx:7.8,rz:10,seed:17});
export const FROZEN_POND=Object.freeze({x:25,z:-113,rx:7.5,rz:10,seed:23});
export const CAMP=Object.freeze({kind:'desert',x:26,z:-110,rx:13,rz:18});
export const LODGE=Object.freeze({kind:'snow',x:-17.1,z:-138,rx:6.55,rz:13});
export const CART=Object.freeze({kind:'desert',x:13.6,z:-134,rx:3.8,rz:6.5});
export const SLEDS=Object.freeze([
  {kind:'snow',x:13.5,z:-98,rx:3.7,rz:4.7},
  {kind:'snow',x:39,z:-121,rx:3.8,rz:4.7}
].map(Object.freeze));
export const CLEARINGS=Object.freeze([CAMP,LODGE,CART,...SLEDS]);

export function landmarkPlantings(kind) {
  // Cluster palms around three banks, with a clear view of the water from the road.
  if(kind==='desert')return [
    [11,-16,6.3],[6,-20,8.6],[1,-21,6.1],
    [-11,-16,7],[-15,-10,8.4],
    [7,18,6.2],[11,15,6.7]
  ].map(([dx,dz,size],i)=>({type:'palm',x:OASIS.x+dx,z:OASIS.z+dz,seed:9300+i*13,size}));
  if(kind==='snow')return [
    [-16,-74,4.2],[-20,-78,6],[-22,-73,3.8],
    [-31,-130,8.6],[-25,-114,7],[-22,-111,5.5],[-18,-106,3.2],
    [18,-77,4.3],[15,-81,5.3],[19,-83,3.1],
    [14,-129,5.7],[20,-135,8.3],[29,-134,7.2],[32,-132,4.5]
  ].map(([x,z,size],i)=>({type:size<4?'sapling':'pine',x,z,seed:9800+i*17,size}));
  return [];
}

// Soft contact shading baked into the terrain's existing vertex colours at build time.
// The shadow camera only covers the playable lanes and nearby scenery.
const patches={
  desert:[
    [CAMP.x-3,CAMP.z+5,6.6,5.9],[CAMP.x+6,CAMP.z-6,5.8,5.4],
    [CAMP.x-3,CAMP.z-9,4.7,3.8],[CAMP.x-7,CAMP.z-3,4,4],
    [CART.x,CART.z,3.5,5]
  ],
  snow:[[LODGE.x,LODGE.z,6.3,5.6],...SLEDS.map(p=>[p.x,p.z,3.7,4.3])]
};
export function groundContact(kind,x,z) {
  if(!patches[kind]||Math.abs(x)>39||Math.abs(x)<9||z< -142||z> -90)return 1;
  let shade=0;
  for(const [cx,cz,rx,rz] of patches[kind]) {
    const d=((x-cx)/rx)**2+((z-cz)/rz)**2;
    shade=Math.max(shade,1-d);
  }
  return 1-.42*shade*shade;
}
