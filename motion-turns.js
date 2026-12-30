// Keep Refraction in the existing atmosphere pass. Only the eye moves.
// A turn never measures, clones or draws the heading or individual links.
window.createTurn = function createTurn(width, height, item, settings) {
  const x = width * (0.5 + 0.12 * item.x);
  const y = height * (0.5 + 0.12 * item.y);
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const mix = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - (1 - t) ** 3;

  function draw(t) {
    return { x, y, r: radius * (0.06 + 0.96 * easeOut(t)) };
  }
  function gaze(t, from, targetX, targetY, reverse) {
    const travel = easeOut(t);
    const pulse = settings.pulse * Math.sin(Math.PI * t) * (1 - t);
    return {
      travel: reverse ? 1 - travel : travel,
      gazeX: mix(from.x, targetX, travel),
      gazeY: mix(from.y, targetY, travel),
      pupil: (from.pupil - 191) * (1 - travel) + (reverse ? 13 : -22) * pulse,
    };
  }
  draw.pose = (t, side, from) => gaze(t, from, side.x * 0.6, side.y * 0.6, false);
  draw.returnPose = (t, side, from, cursor) => gaze(t, from, cursor?.x ?? 0, cursor?.y ?? 0, true);
  return draw;
};
