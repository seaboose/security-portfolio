// Map actual link bounds into the optical field. The letters remain accessible anchors.
window.createCompass = function (canvas) {
  const g = canvas.getContext('2d'),
    points = new Map();
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x));
  const opposite = { west: 'east', east: 'west', north: 'south', south: 'north' };
  const labels = [...document.querySelectorAll('#directions [data-edge]')];
  for (const el of labels) {
    const span = document.createElement('span');
    span.className = 'latent';
    span.textContent = el.textContent;
    el.replaceChildren(span);
  }
  let drawn = false;
  function layout() {
    const scale = Math.min(devicePixelRatio || 1, 1.65, 2200 / Math.max(innerWidth, innerHeight));
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      drawn = false;
    }
    for (const el of labels) {
      const label = el.firstElementChild,
        style = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(label);
      const b = range.getBoundingClientRect();
      if (!b.width) continue;
      const x = b.left + b.width / 2,
        y = b.top + b.height / 2;
      const name = el.dataset.edge;
      const origin = { x: b.left, y: b.top, w: b.width, h: b.height, size: parseFloat(style.fontSize) };
      points.set(name, { el, label, origin, x, y, name, w: b.width, h: b.height });
    }
  }
  // A narrow moving caustic and a softer second edge. The cursor has no visible border.
  function refocus(s, p, amount) {
    if (amount < 0.025 || s.settings.refraction < 0.001) return;
    const { w, h, eye: e, settings: o } = s;
    const dx = p.x - e.x,
      dy = p.y - e.y,
      d = Math.max(Math.hypot(dx, dy), 1);
    const u = Math.max(0.65, Math.min(w, h) / 800);
    const k = smooth(amount * 1.42);
    const radius = e.r * 0.95 + (d + Math.max(12, p.w * 0.47) - e.r * 0.95) * k;
    const opening = Math.min(0.41, 0.1 + (Math.min(w, h) * 0.084) / d + 0.145 * k);
    g.save();
    g.translate(e.x, e.y);
    g.rotate(Math.atan2(dy, dx));
    const arcOpacity = Math.min(1, amount * 2) * (1 - 0.43 * k) * o.refraction;
    for (let j = 0; j < 3; j++) {
      const r = radius + (j === 1 ? -2 : j === 2 ? -9 : 0) * u;
      const gradient = g.createLinearGradient(0, -r * opening, 0, r * opening);
      const a = j === 0 ? '#ffffff' : s.dark ? '#f7f5ec' : '#121213';
      gradient.addColorStop(0, a + '00');
      gradient.addColorStop(0.52, a);
      gradient.addColorStop(1, a + '00');
      g.globalAlpha = arcOpacity * (j === 0 ? 1 : j === 1 ? 0.82 : 0.42);
      g.strokeStyle = gradient;
      g.lineWidth = (j === 0 ? 2.6 : j === 1 ? 1 : 0.65) * u;
      g.beginPath();
      g.arc(0, 0, Math.max(1, r), -opening, opening);
      g.stroke();
    }
    g.restore();
    drawn = true;
  }
  // A visited bearing leaves a pair of short impressions in the existing scale.
  // Both are tied to the actual heading, even when narrow layouts rotate it.
  function trace(s, p, amount) {
    const e = s.eye;
    if (amount < 0.015 || !e || e.r < 4) return;
    const r = e.r * 1.027;
    const half = 0.048 + 0.18 * amount;
    const width = Math.max(0.85, Math.min(r * 0.004, 1.7));
    const ink = s.dark ? '#f7f6f0' : '#131313';
    g.save();
    g.translate(e.x, e.y);
    g.rotate(Math.atan2(p.y - e.y, p.x - e.x));
    const gradient = g.createLinearGradient(0, -r * half, 0, r * half);
    gradient.addColorStop(0, ink + '00');
    gradient.addColorStop(0.46, ink);
    gradient.addColorStop(0.54, ink);
    gradient.addColorStop(1, ink + '00');
    g.globalAlpha = amount;
    g.strokeStyle = gradient;
    g.lineWidth = width * 1.7;
    g.beginPath();
    g.arc(0, 0, r, -half, half);
    g.stroke();
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, r + 3 * width, -half * 0.51, half * 0.51);
    g.stroke();
    g.restore();
    drawn = true;
  }
  function paint(s) {
    if (drawn) g.clearRect(0, 0, s.w, s.h);
    drawn = false;
    if (!['home', 'intro', 'turn'].includes(s.phase)) return;
    const { settings: o, phase, t } = s;
    const inactive = phase === 'turn' || document.body.hasAttribute('data-preview');
    const paused = document.body.classList.contains('paused');
    const recall = phase === 'home' && !inactive ? 1 : phase === 'turn' ? 1 - smooth(t / 0.17) : 0;
    const falloff =
      phase === 'home' && !inactive && !paused && s.hit
        ? smooth(s.aim.strength) * clamp(o.peripheral ?? 0)
        : 0;
    for (const p of points.values()) {
      const selected = s.hit?.name === p.name;
      const strength = selected ? s.aim.strength : 0;
      const reading = paused || p.el.matches(':focus-visible');
      // Dim the opposite bearing first. An index is visible only when
      // its heading has developed enough to read.
      const away = reading || selected ? 0 : falloff * (opposite[p.name] === s.hit?.name ? 1 : 0.84);
      const m = (s.memory.find(a => a.name === p.name)?.strength || 0) * recall * (1 - away * 0.86);
      const scan = s.revealAll || 0;
      const suggestion = s.hint?.name === p.name ? s.hint.reveal : 0;
      const lock = reading ? 1 : Math.max(strength, scan, m * 0.61, suggestion);
      const tremor = Math.sin(s.time * 0.7 + p.x * 0.014) * 0.037 * o.motion;
      const haze = clamp(o.conceal * (1 - lock) * (1 + tremor));
      const a = (1 - 0.94 * Math.pow(haze, 1.24)) * (1 - 0.92 * away);
      const blur =
        Math.pow(haze, 1.9) * Math.min(6.1, p.origin.size * 0.14) * (1 - 0.63 * m) +
        away * Math.min(5.4, p.origin.size * 0.16);
      const shift = (1 - lock) * strength * o.refraction * 4;
      const style = p.label.style;
      style.setProperty('--veil-alpha', a.toFixed(3));
      style.setProperty('--veil-blur', blur.toFixed(2) + 'px');
      style.setProperty('--echo', shift.toFixed(2) + 'px');
      style.setProperty('--seal', (1 - haze * 0.68).toFixed(3));
      p.el.style.setProperty('--index-visibility', smooth((a - 0.48) / 0.42).toFixed(3));
      if (m > 0) trace(s, p, m * (1 - strength));
      if (!inactive && selected && phase === 'home' && !paused && a > 0.4)
        refocus(s, p, strength * smooth((a - 0.4) / 0.45));
    }
  }
  return { layout, paint, point: edge => points.get(edge), all: () => Array.from(points.values()) };
};

// One first-visit cue, in the same smoke and lettering as a deliberate hover.
// It never changes history, focus, the pointer target or the selection.
function createDiscovery() {
  let since = performance.now(),
    shown = false,
    visible = '';
  function reset() {
    since = performance.now();
    visible = '';
  }
  for (const event of ['pointermove', 'keydown', 'pointerdown', 'wheel', 'blur'])
    window.addEventListener(event, reset, { passive: true });
  function read(allowed, compass) {
    if (shown) return null;
    if (!allowed) {
      reset();
      return null;
    }
    const seconds = (performance.now() - since) / 1000;
    if (seconds < 3) return null;
    const p = compass.point('west');
    if (!p) return null;
    const curve = x => {
      const t = Math.max(0, Math.min(1, x));
      return t * t * (3 - 2 * t);
    };
    const ripple = curve((seconds - 3) / 0.78) * (1 - curve((seconds - 3.85) / 1.1));
    const reveal = curve((seconds - 5.38) / 0.71) * (1 - curve((seconds - 7.2) / 0.97));
    shown = seconds >= 8.2;
    visible = reveal > 0.55 ? p.name : '';
    return { name: p.name, x: p.x, y: p.y, clear: ripple * 0.29 + reveal * 0.97, reveal };
  }
  return {
    read,
    reset,
    get visible() {
      return visible;
    },
  };
}
