import {JOURNEY} from './journey.js?v=0.29';
import {biomeForWave} from './biomes.js?v=0.39';
// Five consecutive segments cover the full visible road, including upcoming gates beyond the action.
// A completed run advances exactly one segment; promoted segments keep their world transforms.
export function regionRoute(fromWave,worldOffset=0){
 const index=Math.floor((Math.max(1,fromWave)-1)/3),edge=JOURNEY.boundary-worldOffset;
 return Array.from({length:5},(_,i)=>({index:index+i,biome:biomeForWave((index+i)*3+1),offset:i?edge-(i-1)*JOURNEY.regionLength-JOURNEY.regionAnchor:index?JOURNEY.regionLength+JOURNEY.boundary-JOURNEY.regionAnchor-worldOffset:0,upper:i?edge-(i-1)*JOURNEY.regionLength:index?-JOURNEY.regionAnchor-worldOffset:Infinity,lower:i<4?edge-i*JOURNEY.regionLength:-Infinity}));
}

// Retain the seam just crossed until it is completely behind the camera, including raised hills.
export function trailingRegion(fromWave,worldOffset=0){const index=Math.floor((Math.max(1,fromWave)-1)/3);return index?{index:index-1,biome:biomeForWave((index-1)*3+1),offset:index===1?JOURNEY.regionLength:2*JOURNEY.regionLength+JOURNEY.boundary-JOURNEY.regionAnchor-worldOffset,upper:index===1?Infinity:JOURNEY.regionLength-JOURNEY.regionAnchor-worldOffset,lower:-JOURNEY.regionAnchor-worldOffset}:null;}
