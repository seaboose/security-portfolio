// A transparent density plate, composited under the document. The two volumes
// use the same fluid as the opening, with different depths and scroll speeds.
window.createReadingField = function (canvas) {
  'use strict';
  const g = canvas.getContext('2d'),
    sheet = document.createElement('canvas'),
    ctx = sheet.getContext('2d');
  const { min, max, cos, sin, atan2, PI, exp, sqrt } = Math;
  const clamp = v => max(0, min(1, v)),
    mix = (a, b, t) => a + (b - a) * t;
  const smooth = v => {
    v = clamp(v);
    return v * v * (3 - 2 * v);
  };
  let volume = null,
    frame = null,
    scale = 1,
    tint,
    dirty = false;
  let panX = 0,
    panY = 0,
    scroll = 0;
  window.airflow?.then(data => {
    volume = data;
  });
  function density(x, y) {
    x += 8192;
    y += 8192;
    const i = x | 0,
      j = y | 0,
      u = i & 1023,
      v = (i + 1) & 1023,
      r = (j & 1023) << 10,
      b = ((j + 1) & 1023) << 10;
    const a = x - i,
      t = y - j;
    return (
      ((volume[r + u] * (1 - a) + volume[r + v] * a) * (1 - t) +
        (volume[b + u] * (1 - a) + volume[b + v] * a) * t) /
      255
    );
  }
  function size(w, h) {
    scale = min(devicePixelRatio || 1, 1.6, 2120 / max(w, h));
    const W = Math.round(w * scale),
      H = Math.round(h * scale);
    if (canvas.width !== W || canvas.height !== H || !frame) {
      canvas.width = W;
      canvas.height = H;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      const ratio = min(1, sqrt(144000 / (w * h)), 729 / max(w, h));
      sheet.width = max(1, Math.ceil(w * ratio));
      sheet.height = max(1, Math.ceil(h * ratio));
      frame = ctx.createImageData(sheet.width, sheet.height);
      tint = null;
    }
  }
  function clear() {
    if (!dirty) return;
    g.clearRect(0, 0, canvas.width / scale + 1, canvas.height / scale + 1);
    dirty = false;
  }
  function clouds(s) {
    const { settings: o, w, h, bounds: b, time, dark, focus, scroll: motion } = s;
    if (!volume || !b || o.margins === 0) return;
    const about = s.phase === 'about',
      eye = about ? null : s.eye;
    const W = sheet.width,
      H = sheet.height,
      L = min(w, h);
    const pixels = frame.data;
    if (tint !== dark) {
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = pixels[i + 1] = dark ? 224 : 15;
        pixels[i + 2] = dark ? 229 : 19;
      }
      tint = dark;
    }
    const dx = w / W,
      dy = h / H,
      z = 486 / L;
    const rate = 1 - exp(-s.dt * 7);
    panX = mix(panX, s.offset.x, rate);
    panY = mix(panY, s.offset.y, rate);
    scroll = mix(scroll, motion.top, rate);
    const px = panX * o.parallax,
      py = panY * o.parallax;
    const recoil = motion.velocity * o.parallax;
    const u0 = 324 + ((time * 3.95) % 1024) + px * 36;
    const v0 = 80 + ((time * 5.15) % 1024) + py * 28 + scroll * 0.054 * o.parallax;
    const u1 = 42 - ((time * 4.9) % 1024) - px * 63;
    const v1 = 396 + ((time * 7.1) % 1024) - py * 57 + scroll * 0.136 * o.parallax;
    const gap = 16 + L * (0.031 + 0.078 * o.sanctuary);
    const cloud = clamp(o.margins * 1.28),
      light = (dark ? 0.78 : 1) * (about ? 0.56 : 1) * (s.detail ? 0.84 : 1);
    const radius = eye?.r || 0,
      ex = eye?.x || 0,
      ey = eye?.y || 0;
    const width = L * (0.149 + 0.12 * cloud);
    const band = L * (s.detail ? 0.106 : 0.145) + 16;
    const fWidth = max(74, 0.34 * L);
    for (let row = 0, k = 3; row < H; row++) {
      const y = (row + 0.5) * dy;
      const borderY = min(y, h - y),
        dyEye = y - ey;
      const ySpace = max(0, b.t - y, y - b.b);
      const fy = (y - focus.y) / fWidth;
      const bend = 12 * sin(0.006 * y + time * 0.21) + 16 * recoil;
      const v = z * y;
      for (let col = 0; col < W; col++, k += 4) {
        const x = (col + 0.5) * dx;
        const xSpace = max(0, b.l - x, x - b.r);
        const textDistance = sqrt(xSpace * xSpace + ySpace * ySpace);
        // The inner safe area remains legible even with sanctuary at zero.
        const room = smooth((textDistance - 4) / gap);
        const shield = room + (1 - room) * 0.139 * (1 - o.sanctuary);
        if (shield <= 0.001) {
          pixels[k] = 0;
          continue;
        }
        const dxEye = x - ex;
        const edge = sqrt(dxEye * dxEye + dyEye * dyEye) - radius;
        const outside = about ? 1 : smooth((edge - radius * 0.026) / max(14, L * 0.042));
        if (outside <= 0.001) {
          pixels[k] = 0;
          continue;
        }
        const fringe = about ? 0 : 1 - smooth((edge - 6) / band);
        const border = min(x, w - x, borderY * 1.33);
        const page = 1 - smooth(border / width);
        if (fringe + page < 0.001) {
          pixels[k] = 0;
          continue;
        }
        // Use the same pressure front on both layers but move them at different speeds.
        const u = x * z;
        const long = density(u * 0.85 + u0 + bend, v * 0.79 + v0);
        const curl = density(v * 1.6 + u1 + long * 17, u * 1.76 + v1 - long * 8);
        const tone = clamp(0.93 * long + 0.69 * curl - 0.16);
        const scattered = 0.17 + 0.78 * tone + 0.34 * tone * tone;
        const fluid = max(0.7 * page, fringe * (0.52 + 0.32 * page)) + 0.07 * page;
        const fx = (x - focus.x) / fWidth;
        const pool = 1 - focus.a * o.sanctuary * 0.82 * max(0, 1 - fx * fx - fy * fy);
        // Keep the permanent corner controls clear, independent of the mix.
        let header = 1;
        if (y < 94) header = max(smooth((y - 37) / 57), smooth((min(x, w - x) - min(217, 0.37 * w)) / 110));
        if (y > h - 93 && x < 115) header *= max(smooth((h - y - 21) / 68), smooth((x - 40) / 75));
        const ink =
          light * shield * outside * header * pool * scattered * fluid * (0.35 + o.margins * 0.65) * cloud;
        pixels[k] = 255 * min(0.74, ink);
      }
    }
    ctx.putImageData(frame, 0, 0);
    g.drawImage(sheet, 0, 0, w, h);
  }
  // Like the moving index on the home aperture, a fine arc follows the
  // real angle from the iris to the chosen label. Older angles dry in place.
  function bearing(s, point, alpha, live) {
    if (alpha < 0.003 || s.phase === 'about') return;
    const { eye: e, time } = s;
    if (e.r < 32) return;
    const angle = atan2(point.y - e.y, point.x - e.x);
    const r = e.r * 1.081;
    const span = min(0.38, 100 / r),
      ink = s.dark ? '#f9f7f4' : '#1a1715';
    g.save();
    g.translate(e.x, e.y);
    g.rotate(angle);
    g.lineCap = 'round';
    g.strokeStyle = ink;
    function arc(radius, a, b, width, strength) {
      g.lineWidth = width;
      g.globalAlpha = s.entry * alpha * strength;
      g.beginPath();
      g.arc(0, 0, radius, a, b);
      g.stroke();
    }
    if (live) {
      const beat = s.reaction,
        breath = 0.9 + sin(time * 1.53) * 0.1;
      const wave = r + min(54, e.r * 0.21) * (1 - beat);
      arc(wave, -span * 0.83, span * 0.83, 1.8 * beat + 0.33, beat * 0.58);
      arc(r, -span * breath, span * breath, 0.85, 0.52);
      arc(r + 3.7, -span * 0.53, span * 0.53, 1.52, 0.93);
      for (let i = -3; i <= 3; i++) {
        const t = i * span * 0.104;
        g.globalAlpha = s.entry * alpha * (i ? 0.46 : 0.9);
        g.beginPath();
        g.moveTo((r + 6) * cos(t), (r + 6) * sin(t));
        g.lineTo((r + (i ? 8 : 13)) * cos(t), (r + (i ? 8 : 13)) * sin(t));
        g.lineWidth = i ? 0.7 : 1.2;
        g.stroke();
      }
    } else {
      arc(r + 2, -span * 0.31, span * 0.31, 1, 0.88);
      g.globalAlpha = s.entry * alpha;
      g.fillStyle = ink;
      g.beginPath();
      g.arc(r + 5, 0, 1.9, 0, 2 * PI);
      g.fill();
    }
    g.restore();
  }
  function draw(s) {
    clear();
    if (s.entry < 0.001 || !s.enabled) return;
    size(s.w, s.h);
    dirty = true;
    g.save();
    g.globalAlpha = s.entry;
    clouds(s);
    // Keep the index away from copy even on the cropped phone camera.
    if (s.bounds) {
      const { l, t, b, r } = s.bounds;
      g.beginPath();
      g.rect(0, 0, s.w, s.h);
      g.rect(l - 4, t - 3, r - l + 8, b - t + 6);
      g.clip('evenodd');
    }
    for (const mark of s.history) bearing(s, mark, mark.alpha, false);
    if (s.focus.a > 0.002) bearing(s, s.focus, s.attention, true);
    g.restore();
  }
  return { draw, clear };
};
