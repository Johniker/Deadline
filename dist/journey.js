import {BEAT_SECONDS} from './rhythm.js?v=0.44';
// Three bars at the base tempo for a standard crossing. Never time the
// simulation from audio playback, which can stall or be disabled.
// The road and regions are anchored in world space throughout all three waves.
const REGION_LENGTH=126;
export const JOURNEY=Object.freeze({duration:12*BEAT_SECONDS,distance:56,boundary:-84,landing:REGION_LENGTH,regionLength:REGION_LENGTH,marchLimit:70,marchSpeed:.74,regionAnchor:-42});
const clamp=v=>Math.max(0,Math.min(1,v));const smooth=v=>{const t=clamp(v);return t*t*(3-2*t);};
export const marchPace=wave=>Math.min(.95,JOURNEY.marchSpeed+Math.floor((Math.max(1,wave)-1)/3)*.12);
export const remainingRun=march=>Math.max(JOURNEY.distance,JOURNEY.regionLength-march);
export function approachPose(march=0,worldOffset=0){const boundary=JOURNEY.boundary-worldOffset;return{progress:0,boundary,destinationOffset:boundary-JOURNEY.regionAnchor,locationBlend:smooth((march-69)/42),gateFade:smooth((march-87)/24)};}
export function makeJourney(completedWave,march=0,worldOffset=0,fromSpeed=0){const distance=remainingRun(march);return{id:completedWave,fromWave:completedWave,toWave:completedWave+1,elapsed:0,distance,duration:JOURNEY.duration*distance/JOURNEY.distance,fromDistance:worldOffset+march,march,worldOffset,fromSpeed};}
export function travelDistanceAt(journey,elapsed){const p=clamp(elapsed/journey.duration),ramp=.14,position=p<ramp?p*p/(2*ramp*(1-ramp)):p>1-ramp?1-(1-p)**2/(2*ramp*(1-ramp)):(p-ramp/2)/(1-ramp),base=Math.min(.95,journey.fromSpeed||0);return base*clamp(p)*journey.duration+(journey.distance-base*journey.duration)*position;}
export function journeyPose(journey){if(!journey)return{progress:0,runProgress:0,distance:0,offset:0,combatOffset:0,run:0,combatAlpha:1,locationBlend:0,cameraArc:0,cameraDip:0,cameraLag:0,lookY:0,center:0,...approachPose()};const p=clamp(journey.elapsed/journey.duration),distance=travelDistanceAt(journey,journey.elapsed),swing=Math.sin(p*Math.PI)**2;return{...approachPose(journey.march+distance,journey.worldOffset),progress:p,runProgress:p,distance,offset:journey.fromDistance+distance,combatOffset:journey.fromDistance,run:smooth(Math.min(journey.elapsed,journey.duration-journey.elapsed)/.5),combatAlpha:1,cameraArc:swing*1.8,cameraDip:swing*4.2,cameraLag:swing*7,lookY:swing*.6,center:smooth(journey.elapsed/.85)*(1-smooth((p-.87)/.13))};}
export function routePose(game){if(game?.journey)return journeyPose(game.journey);const march=game?.mode==='menu'?0:game?.marchDistance||0,worldOffset=game?.worldOffset||0;return{...journeyPose(null),...approachPose(march,worldOffset),offset:worldOffset+march,combatOffset:worldOffset+march};}
