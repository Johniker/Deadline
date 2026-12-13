import {JOURNEY} from './journey.js?v=0.21';
export const TRACK=Object.freeze({spawnZ:-208,roadStart:-420,bossEntryZ:-24,bossGap:40,initialBossZ:-58,bossCount:4,maxEnemies:360});
// Perspective approach: fast at the horizon, continuously slowing to battle pace.
export const marchSpeed=(z,speed,entry=-33)=>speed+Math.max(0,entry-z)*.7;

// Reserve a traversable stretch after each world's final boss.
export const worldGap=wave=>wave%3===0?JOURNEY.distance:0;
export const bossGap=wave=>TRACK.bossGap+worldGap(wave);
