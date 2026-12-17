// The layered scores share this grid. The media clock already accounts for
// playbackRate. Only the time until a future audio cue needs rate correction.
export const BATTLE_BPM=110;
export const BEAT_SECONDS=60/BATTLE_BPM;

export function beatAt(seconds,rate=1,bpm=BATTLE_BPM){
  const period=60/bpm,beats=seconds/period;
  const phase=beats-Math.floor(beats);
  const eighth=Math.floor(beats*2);
  const until=(Math.ceil(beats*2)-beats*2)*period/(2*rate);
  const sixteenth=(Math.ceil(beats*4)-beats*4)*period/(4*rate);
  return {phase,eighth,until,sixteenth,pulse:Math.exp(-phase*7)};
}
