// scripts/player.js
// Optional: move advanced sync logic here when you split code into modules.
// For now it's a placeholder exported as UMD-style functions if needed.

export function computeTargetTime(state, serverTs){
  const now = Date.now();
  const elapsed = Math.max(0, (now - (serverTs || state.updatedAt || Date.now())) / 1000);
  return (state.time || 0) + (state.playing ? elapsed : 0);
}

export function needsSeek(localTime, targetTime, threshold = 1.0){
  return Math.abs(localTime - targetTime) > threshold;
}
