export const TRACK=Object.freeze({spawnZ:-208,roadStart:-420,bossEntryZ:-24,bossGap:40,initialBossZ:-65,bossCount:4,maxEnemies:360});
// Perspective approach: fast at the horizon, continuously slowing to battle pace.
export const marchSpeed=(z,speed,entry=-33)=>speed+Math.max(0,entry-z)*.7;
