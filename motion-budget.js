// Measure actual frame intervals, independent of playback speed and screen size.
// Keep the eye, text and input at their normal resolution on every tier.
function createMotionBudget() {
  const levels = [
    { quality: 1, interval: 32 },
    { quality: 0.8, interval: 42 },
    { quality: 0.62, interval: 58 },
    { quality: 0.48, interval: 115 },
  ];
  let tier = 0;
  let warmup = 4,
    slowStreak = 0;
  let elapsed = 0,
    fast = 0;
  const times = [];
  function reset() {
    warmup = 4;
    times.length = 0;
    slowStreak = elapsed = fast = 0;
  }
  // Exclude tab suspensions, first-frame decoding and isolated long tasks.
  // Restore detail cautiously after several seconds of sustained headroom.
  function sample(ms, stable) {
    if (ms < 2 || ms > 650 || document.hidden) return;
    // Three consecutive very long frames need immediate relief. A few
    // texture uploads on a cold WebGL context should not lower quality.
    slowStreak = ms > 155 ? slowStreak + 1 : 0;
    if (slowStreak >= 3) tier = 3;
    if (warmup > 0) {
      warmup--;
      return;
    }
    times.push(ms);
    elapsed += ms;
    if (times.length < 10 || (times.length < 22 && elapsed < 720)) return;
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    const target = median > 92 ? 3 : median > 53 ? 2 : median > 37 ? 1 : 0;
    fast = target < tier && median < [0, 23, 29, 36][tier] && stable ? fast + elapsed : 0;
    if (target > tier) tier = Math.min(tier + 1, target);
    else if (fast > (tier > 1 ? 1050 : 2700)) {
      tier--;
      fast = 0;
    }
    times.length = 0;
    elapsed = 0;
  }
  return {
    sample,
    reset,
    get current() {
      return levels[tier];
    },
  };
}
