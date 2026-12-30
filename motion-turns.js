// Every stroke is a function of the transition clock. The same paths can run
// back into the iris without a recording, a second timer or a particle reset.
window.createTurn = function createTurn(ctx, width, height, dark, side, layout, settings = {}) {
  const pi = Math.PI,
    tau = 2 * pi;
  const { sin, cos, hypot, atan2, min, max, abs, floor } = Math;
  const unit = max(0.6, min(1.55, min(width, height) / 760));
  const clamp = x => min(1, max(0, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, t) => {
    const q = clamp((t - a) / (b - a));
    return q * q * (3 - 2 * q);
  };
  const envelope = (t, a, b, c, d) => ease(a, b, t) * ease(d, c, t);
  const ink = dark ? '#f8f7f4' : '#121212';
  const paper = dark ? '#111112' : '#f5f4f1';
  const metal = dark ? '#c0bfb9' : '#69665f';
  const white = '#fffef8';
  const title = layout.heading;
  const rows = layout.allRows
    .map((row, i, all) => ({
      ...row,
      order: side === 'experience' ? all.length - i - 1 : i,
    }))
    .filter(
      row => row.w > 0 && row.y >= layout.clip.y - 1 && row.y < min(height, layout.clip.y + layout.clip.h)
    );
  let bend, power, detail;
  const west = side === 'software',
    east = side === 'academics';
  const thin = width <= 650 || width <= height * 0.8;
  // Stable seeds preserve individual filaments when an example is replayed.
  let seed = 1757 + side.charCodeAt(0) * 419;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const signed = () => 2 * random() - 1;
  const gaussian = () => (signed() + signed() + signed()) * 0.72;
  const alpha = a => {
    ctx.globalAlpha = clamp(a);
  };
  function stroke(color, weight, opacity) {
    if (opacity <= 0.003) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = max(0.18, weight);
    alpha(opacity);
    ctx.stroke();
  }
  function dot(x, y, r, color, opacity) {
    if (opacity <= 0.003) return;
    ctx.fillStyle = color;
    alpha(opacity);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function line(x, y, X, Y, color, weight, opacity) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    stroke(color, weight, opacity);
  }

  // Rasterize the actual serif heading once. Use its ink coverage both as
  // a destination for airborne grains and as the surface under the lens.
  const size = title.size,
    dpr = min(1.65, max(1, ctx.getTransform().a));
  const plate = document.createElement('canvas');
  const pen = plate.getContext('2d', { willReadFrequently: true });
  function type() {
    pen.font = '400 ' + size + 'px "Times New Roman",Times,serif';
    if ('letterSpacing' in pen) pen.letterSpacing = title.spacing + 'px';
    pen.fillStyle = ink;
  }
  type();
  const metrics = pen.measureText(title.text);
  const tw = metrics.width,
    pad = Math.ceil(size * 0.3 + 2);
  const base =
    size * 0.48 +
    ((metrics.fontBoundingBoxAscent || 0.89 * size) - (metrics.fontBoundingBoxDescent || 0.22 * size)) * 0.5;
  plate.width = Math.ceil((tw + 2 * pad) * dpr);
  plate.height = Math.ceil((1.08 * size + 2 * pad) * dpr);
  pen.scale(dpr, dpr);
  type();
  pen.fillText(title.text, pad, pad + base);
  const px = title.x - pad,
    py = title.y - pad;
  const pw = plate.width / dpr,
    ph = plate.height / dpr;
  const tx = title.x + tw * 0.5,
    ty = title.y + 0.48 * size;
  const step = max(1.05, min(2.95, size / 39));
  const grains = [];
  {
    const W = plate.width,
      H = plate.height;
    const pixels = pen.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y += step * dpr)
      for (let x = 0; x < W; x += step * dpr) {
        const X = floor(x + step * dpr * random()),
          Y = floor(y + step * dpr * random());
        if (X >= W || Y >= H) continue;
        const density = pixels[(Y * W + X) * 4 + 3] / 255;
        if (density < 0.12) continue;
        const u = clamp((X / dpr - pad) / tw),
          v = clamp((Y / dpr - pad) / size);
        grains.push({
          x: px + X / dpr,
          y: py + Y / dpr,
          u,
          v,
          density,
          phase: random() * tau,
          lag: random(),
          spread: gaussian(),
          rise: gaussian(),
          shade: random(),
          loose: random(),
        });
      }
  }
  function impression(amount) {
    if (amount <= 0.003) return;
    alpha(amount);
    ctx.drawImage(plate, px, py, pw, ph);
  }
  // Treat the selected link as the point of incidence. Its bearing can differ
  // sharply from the reading position, particularly on a narrow screen.
  const source = layout.origin;
  const start =
    source?.w && source.h
      ? {
          x: source.x + source.w * 0.5,
          y: source.y + source.h * 0.5,
          size: source.size,
          angle: source.h > source.w && west ? -pi * 0.5 : source.h > source.w && east ? pi * 0.5 : 0,
        }
      : { x: tx, y: ty, size, angle: 0 };
  const cx = width * 0.5,
    cy = height * 0.5;
  const bearing = atan2(start.y - cy, start.x - cx),
    dx = cos(bearing),
    dy = sin(bearing);
  const distance = max(1, hypot(start.x - cx, start.y - cy));
  const launch = 0.11,
    contact = 0.258,
    rest = 0.57;
  // Feed the same progress back into the gaze, aperture and camera. On the
  // return trip the eye holds the selected bearing until the light recedes.
  function pose(t, item, from) {
    const intensity = clamp(settings.pulse ?? 0.61);
    const lock = ease(0, 0.082, t);
    const squeeze = envelope(t, 0, 0.081, launch, 0.268);
    const settle = envelope(t, 0.16, 0.294, 0.33, 0.53);
    const gaze = 1 - 0.15 * ease(0.25, 0.54, t) - 0.25 * ease(0.62, 0.97, t);
    const travel = ease(0.245, 0.76, t);
    return {
      travel,
      gazeX: mix(from?.x ?? 0, item.x * gaze, lock),
      gazeY: mix(from?.y ?? 0, item.y * gaze, lock),
      pupil: -(13 + 47 * intensity) * squeeze + (5 + 13 * intensity) * settle,
    };
  }
  // Start at the shifted pupil. The center advances a fraction of each
  // increment in radius so the selected side clears first and stays clear.
  const span = min(width, height),
    aim = min(distance * 0.16, span * 0.055);
  const shift = distance * 0.41,
    hitR = distance - shift;
  const startR = min(hitR * 0.29, span * 0.101);
  const originX = cx + dx * shift,
    originY = cy + dy * shift;
  const endR = hypot(max(originX, width - originX), max(originY, height - originY)) + 55 * unit;
  const slopeA = (hitR - startR) / (contact - launch),
    slopeB = (endR - hitR) / (0.89 - contact);
  const speed = (2 * slopeA * slopeB) / (slopeA + slopeB);
  function front(t) {
    if (t < launch) return null;
    let r;
    if (t < contact) {
      const p = clamp((t - launch) / (contact - launch));
      r = mix(startR, hitR, p * p * (3 - 2 * p)) + (contact - launch) * speed * p * p * (p - 1);
    } else {
      const p = clamp((t - contact) / (0.89 - contact));
      r = mix(hitR, endR, p * p * (3 - 2 * p)) + (0.89 - contact) * speed * p * (1 - p) * (1 - p);
    }
    const step = clamp((r - startR) / (hitR - startR));
    // Ease out the offset without letting the back edge fold over itself.
    const along = mix(aim, shift, step + step ** 3 * (1 - step));
    return { x: cx + dx * along, y: cy + dy * along, r };
  }
  function arc(q, off, from, to, color, weight, amt) {
    if (q.r + off <= 1 || amt < 0.004) return;
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.r + off, bearing + from, bearing + to);
    stroke(color, weight, amt);
  }
  function glassFront(q, t, amt) {
    const R = q.r;
    const band = min(R * 0.71, (17 + 52 * bend) * unit);
    if (band < 1) return;
    const open = ease(0.21, 0.62, t);
    const spread = 0.86 + 1.85 * open;
    const fade = ctx.createRadialGradient(q.x, q.y, R - band, q.x, q.y, R + band * 0.47);
    fade.addColorStop(0, '#81817f00');
    fade.addColorStop(0.33, dark ? '#e4ddd922' : '#99978d34');
    fade.addColorStop(0.58, dark ? '#0a0a0b48' : '#65625c40');
    fade.addColorStop(0.64, '#fffefdbc');
    fade.addColorStop(0.683, white);
    fade.addColorStop(0.719, dark ? '#a1a29945' : '#29292170');
    fade.addColorStop(0.95, '#88858000');
    ctx.beginPath();
    ctx.arc(q.x, q.y, R + band * 0.47, 0, tau);
    ctx.arc(q.x, q.y, R - band, 0, tau, true);
    ctx.fillStyle = fade;
    alpha(amt * (0.29 + 0.26 * open));
    ctx.fill();
    // A tapered crescent carries the pulse along the selected axis.
    const vx = dx * R,
      vy = dy * R;
    const sheen = ctx.createLinearGradient(q.x - vx, q.y - vy, q.x + vx, q.y + vy);
    sheen.addColorStop(0, white + '00');
    sheen.addColorStop(0.5 + 0.5 * cos(spread), white + '00');
    sheen.addColorStop(1, white);
    arc(q, -1.6 * unit, -spread, spread, sheen, unit * (2.6 + 1.8 * power), amt);
    arc(q, 1 * unit, 0, tau, ink, 1 * unit, 0.32 * amt);
    arc(q, -(6 + 14 * bend) * unit, -spread, spread, sheen, 1.13 * unit, 0.76 * amt);
    for (let i = 0; i < 6; i++) {
      const h = sin(7 * i + 4 * t) * 0.76;
      arc(q, -(8 + i * 1.36) * unit, h - 0.15, h + 0.1, white, 0.97 * unit, 0.65 * amt * detail);
    }
  }

  // Cubic strands grow from an embedded root. Subdivision keeps the
  // illuminated tip, the ink and the carrier on the same geometric path.
  function cubic(a, b, c, d, t) {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  }
  function point(c, t) {
    return [cubic(c[0], c[2], c[4], c[6], t), cubic(c[1], c[3], c[5], c[7], t)];
  }
  function prefix(c, t) {
    const [x, y, a, b, p, q, X, Y] = c,
      u = 1 - t;
    const ex = cubic(x, a, p, X, t),
      ey = cubic(y, b, q, Y, t);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      mix(x, a, t),
      mix(y, b, t),
      u * u * x + 2 * u * t * a + t * t * p,
      u * u * y + 2 * u * t * b + t * t * q,
      ex,
      ey
    );
    return [ex, ey];
  }
  function dye(e, x, y, X, Y) {
    if (dark) return ink;
    const len = max(1, hypot(X - x, Y - y));
    const rim = clamp((e.r * 0.9 - hypot(x - e.x, y - e.y)) / len);
    const gradient = ctx.createLinearGradient(x, y, X, Y);
    gradient.addColorStop(0, '#fffdf5');
    gradient.addColorStop(max(0, rim - 0.055), '#f0efea');
    gradient.addColorStop(min(1, rim + 0.06), '#4c4b47');
    gradient.addColorStop(1, ink);
    return gradient;
  }
  const bundles = Array.from({ length: 10 }, (_, i) => {
    const u = (i + 0.5) / 10;
    // Sample the visible strokes instead of the gaps between glyphs.
    const zone = grains.filter(g => abs(g.u - u) < 0.074);
    const tip = zone[floor(random() * zone.length)] || { x: title.x + u * tw, y: ty };
    const count = thin ? 4 : 7;
    const threads = Array.from({ length: count }, (_, j) => ({
      split: gaussian(),
      width: (j === 0 ? 1.85 : 0.34 + random() ** 3 * 1.04) * unit,
      fray: signed(),
      delay: random() * 0.062,
      phase: random() * tau,
    }));
    return { u, tip, threads, coil: signed(), phase: random() * tau, delay: random() * 0.12 };
  });
  function fibers(t, e, print, factor) {
    if (!print || t <= 0.147 || t >= 0.61 || factor <= 0.003) return;
    // Strands resolve onto the moving stroke itself. No strand can point
    // at the final text while that text is still travelling.
    const { x: ax, y: ay, c, s, scale } = print;
    for (let i = 0; i < bundles.length; i++) {
      if (i % 2 === 1) continue;
      const b = bundles[i],
        d = t - b.delay * 0.45;
      const amount = envelope(d, 0.147, 0.25, 0.394, 0.545) * factor;
      if (!amount) continue;
      const u = b.tip.x - sx,
        v = b.tip.y - ty;
      const end = { x: ax + scale * (c * u - s * v), y: ay + scale * (s * u + c * v) };
      const theta = atan2(end.y - e.y, end.x - e.x);
      const radius = e.r * (0.738 + 0.102 * sin(b.phase));
      const fan = (b.u - 0.5) * 0.95 + 0.135 * b.coil;
      const a = theta + fan;
      const x = e.x + cos(a) * radius,
        y = e.y + sin(a) * radius;
      const dx = end.x - x,
        dy = end.y - y,
        len = max(1, hypot(dx, dy));
      const nx = -dy / len,
        ny = dx / len;
      const bend = min(len * 0.36, 150 * unit);
      const body = bend * (b.coil * 0.75 + 0.38 * sin(b.phase + 7 * d));
      const tension = 1 - 0.64 * ease(0.22, 0.63, d);
      const radius2 = radius + min(e.r * 0.52, len * 0.36);
      const paint = dye(e, x, y, end.x, end.y);
      for (let j = 0; j < b.threads.length; j++) {
        const thread = b.threads[j],
          z = d - thread.delay;
        const p = ease(0.141, 0.318, z);
        if (p <= 0.005) continue;
        const spread = thread.split * (0.18 + 0.65 * tension);
        const split = a + 0.038 * spread;
        const sway = (body + spread * bend * 0.31 + sin(thread.phase + z * 11) * bend * 0.11) * tension;
        const curl = (body * 0.35 - bend * 0.4 * spread + thread.fray * bend * 0.32) * tension;
        const c = [
          e.x + cos(split) * radius,
          e.y + sin(split) * radius,
          e.x + cos(split) * radius2 + nx * sway,
          e.y + sin(split) * radius2 + ny * sway,
          x + dx * 0.66 + nx * curl,
          y + dy * 0.66 + ny * curl,
          end.x + thread.fray * size * 0.072 * scale,
          end.y + spread * size * 0.13 * scale,
        ];
        const [ex, ey] = prefix(c, p);
        if (j === 0) stroke(paint, thread.width * 4.8, amount * 0.075);
        stroke(paint, thread.width, amount * (j === 0 ? 0.87 : 0.42));
        if (j === 0) {
          const [lx, ly] = point(c, p * 0.95);
          line(lx, ly, ex, ey, white, 0.85, amount * 0.88);
        } else if (p < 0.95) dot(ex, ey, unit * 0.87, paint, amount * 0.7);
      }
    }
  }
  // These cubic centerlines start as an arc of the iris. The tip travels
  // first, the root follows it, and at rest both lie on the real one-pixel rule.
  function dividers(t, e) {
    if (t < 0.362 || t > 0.985 || !detail) return;
    rows.forEach((row, i) => {
      const s = t - min(row.order * 0.038, 0.152);
      const opacity = envelope(s, thin ? 0.46 : 0.365, 0.533, 0.619, 0.743) * detail;
      if (!opacity) return;
      const sign = row.x + row.w * 0.5 > layout.eye.x ? 1 : -1;
      const x0 = row.x + (sign < 0 ? row.w : 0),
        x1 = row.x + (sign < 0 ? 0 : row.w);
      const y0 = row.y + 0.5;
      const mid = (x0 + x1) * 0.5;
      const theta = atan2(y0 - e.y, mid - e.x);
      const drift = (i - (rows.length - 1) * 0.5) * 0.15;
      const a = theta + drift;
      // In portrait the eye slides behind the text column. Draw the wave
      // parallel to each rule there, so it never cuts across another row.
      const grow = thin ? ease(0.481, 0.664, s) : ease(0.368, 0.583, t - 0.012 * row.order);
      const release = thin ? 1 : ease(0.433, 0.591, t - 0.009 * row.order);
      const taut = thin ? 1 - grow : 1 - release;
      const nx = sin(a),
        ny = -cos(a);
      const fan = thin ? 8 * unit : min(e.r * 0.224, 87 * unit);
      const X = mix(e.x + e.r * 0.732 * cos(a), x0, release);
      const Y = mix(e.y + e.r * 0.732 * sin(a), y0, release);
      const Z = mix(thin ? x0 : e.x + e.r * 0.95 * cos(a + 0.17 * sign), x1, grow);
      const V = mix(thin ? y0 : e.y + e.r * 0.95 * sin(a + 0.17 * sign), y0, grow);
      const dX = Z - X,
        dY = V - Y;
      const dyeColor = dye(e, X, Y, Z, V);
      const count = thin ? 3 : 5;
      for (let j = 0; j < count; j++) {
        const phase = (i + 1) * 7.47 + j * 2.37;
        const branch = j ? sin(phase + 1) : 0;
        const wobble = taut * fan * (0.63 * branch + 0.16 * sin(phase + s * 10) + 0.32 * sign);
        const wave = taut * fan * (0.15 + 0.48 * sin(phase * 4 + 3 * t));
        const c = [
          X + nx * branch * fan * 0.26 * taut,
          Y + ny * branch * fan * 0.26 * taut,
          X + dX * 0.38 + nx * wobble,
          Y + dY * 0.38 + ny * wobble,
          X + dX * 0.72 + nx * wave,
          Y + dY * 0.72 + ny * wave,
          Z + nx * branch * fan * 0.19 * taut,
          V + ny * branch * fan * 0.19 * taut,
        ];
        prefix(c, 1);
        stroke(release > 0.93 ? ink : dyeColor, j ? 0.65 : 1.12, opacity * (j ? 0.29 * taut : 0.46));
        if (!j) {
          const P = point(c, thin ? 1 : ease(0.397, 0.619, s));
          dot(P[0], P[1], 1.65 * unit, ink, opacity * (1 - ease(0.553, 0.637, s)));
        }
      }
    });
  }

  function deposits(q, t, opacity) {
    if (opacity <= 0 || !grains.length) return;
    const v = atan2(ty - q.y, tx - q.x),
      co = cos(v),
      si = sin(v);
    for (let j = 0; j < grains.length; j += 2) {
      const g = grains[j];
      const dist = hypot(g.x - q.x, g.y - q.y);
      const rho = dist - q.r;
      const x = (rho - 8 * unit) / (220 * unit) + 0.16 * g.lag;
      const travel = ease(-0.27, 0.79, x);
      const fade = ease(-0.86, -0.24, x);
      if (fade <= 0) continue;
      const arc = sin(t * 9 + g.u * 10 + g.phase * 0.27);
      const swirl = (arc * 0.55 + g.rise * 0.39) * travel * (14 + 83 * bend) * unit;
      const d = travel * (rho + g.spread * (15 + 58 * bend) * unit);
      const R = dist - d,
        phi = atan2(g.y - q.y, g.x - q.x);
      const X = q.x + R * cos(phi) - si * swirl,
        Y = q.y + R * sin(phi) + co * swirl;
      const r = step * (0.46 + g.shade * 0.48);
      ctx.fillStyle = g.shade < 0.26 ? metal : g.shade > 0.85 ? white : ink;
      alpha(g.density * fade * opacity * (0.26 + g.shade * 0.73));
      ctx.fillRect(X - r * 0.5, Y - r * 0.5, r, r);
    }
  }

  // Resample real typographic coverage along each local surface normal. A
  // dispersion pair narrows to zero as the boundary leaves the image plate.
  const plane = document.createElement('canvas');
  plane.width = plate.width;
  plane.height = plate.height;
  const glass = plane.getContext('2d');
  const W = plate.width,
    H = plate.height;
  const screen = glass.createImageData(W, H);
  const coverage = pen.getImageData(0, 0, W, H).data;
  const data = screen.data;
  const rgb = dark ? [248, 247, 244] : [18, 18, 18];
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
  }
  function refraction(q, t, a) {
    if (!a) return;
    const R = q.r * dpr,
      reach = (0.85 + 0.63 * bend) * size * dpr;
    const enter = hypot(tx - q.x, ty - q.y);
    if (q.r < enter - 0.6 * tw - size) return impression(a);
    if (q.r > enter + 0.6 * tw + size * 1.6) return impression(a);
    const ox = (px - q.x) * dpr,
      oy = (py - q.y) * dpr;
    for (let j = 0; j < H; j++) {
      const gy = oy + j;
      for (let i = 0; i < W; i++) {
        const gx = ox + i,
          r = Math.sqrt(gx * gx + gy * gy);
        const k = (j * W + i) * 4 + 3,
          w = (R - r) / reach;
        if (w < -0.24) {
          data[k] = coverage[k];
          continue;
        }
        if (w > 1.05) {
          data[k] = coverage[k];
          continue;
        }
        const swell = ease(-0.24, 0.12, w) * ease(1.05, 0.08, w);
        const drag = 0.247 * bend;
        const displacement = (reach * swell * drag) / max(1, r);
        const X = i - gx * displacement;
        const Y = j - gy * displacement + swell * reach * 0.086 * bend * sin((i / W) * 4.5 + t * 6);
        const x = floor(X),
          y = floor(Y);
        if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) {
          data[k] = 0;
          continue;
        }
        const idx = (y * W + x) * 4 + 3,
          offset = idx + 4 * W;
        const A = mix(coverage[idx], coverage[idx + 4], X - x);
        const B = mix(coverage[offset], coverage[offset + 4], X - x);
        data[k] = mix(A, B, Y - y) * (1 - 0.18 * bend * swell);
      }
    }
    glass.putImageData(screen, 0, 0);
    const fade = envelope(t, 0.189, 0.25, 0.317, 0.45);
    const d = fade * unit * 6.4 * bend;
    if (d > 0.04) {
      alpha(fade * 0.31 * a * bend);
      ctx.drawImage(glass.canvas, px + dx * d, py + dy * d, pw, ph);
      alpha(fade * 0.22 * a * bend);
      ctx.drawImage(glass.canvas, px - dx * d, py - dy * d, pw, ph);
    }
    alpha(a);
    ctx.drawImage(glass.canvas, px, py, pw, ph);
  }
  // Carry the original lettering through the wave. Keep the print and
  // the ray in the same local coordinates as the mobile label rotates.
  const bare = pen.measureText(title.text.replace(/\.$/, '')).width;
  const sx = title.x + bare * 0.5;
  function soften(x, y, w, h, strength) {
    if (strength <= 0.002) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(0.5, w * 0.9), Math.max(0.5, h * 1.46));
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, paper);
    light.addColorStop(0.43, paper + 'd5');
    light.addColorStop(1, paper + '00');
    ctx.fillStyle = light;
    alpha(strength);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const track = t => {
    const move = ease(0.235, rest, t);
    const rotate = ease(0.235, 0.52, t);
    const angle = start.angle * (1 - rotate);
    const c = cos(angle),
      s = sin(angle),
      scale = mix(start.size / size, 1, move);
    const arc = sin(pi * move);
    const boundX = (abs(c) * bare + abs(s) * size) * scale * 0.51;
    const boundY = (abs(s) * bare + abs(c) * size) * scale * 0.51;
    const x = mix(start.x, sx, move);
    const y = mix(start.y, ty, move);
    const ax =
      move === 1 ? x : min(width - boundX, max(boundX, x + (sx < cx ? -1 : 1) * 0.023 * width * arc));
    const ay = move === 1 ? y : min(height - boundY, max(boundY, y - (height - y) * 0.055 * arc));
    return { x: ax, y: ay, w: bare * scale, h: size * scale, c, s, scale, angle };
  };
  function flight(t, wave, print, a, e) {
    if (!print || a <= 0.001) return;
    const { x: ax, y: ay, c, s, scale, angle } = print;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.translate(-sx, -ty);
    const strength = 1 - ease(0.53, 0.742, t);
    const overIris = 1 - ease(e.r * 0.77, e.r + bare * scale * 0.43, hypot(e.x - ax, e.y - ay));
    const backing = max(0.08 + 0.32 * clamp(settings.density ?? 0.68) ** 2, 0.61 * overIris);
    soften(sx, ty, bare, size, backing * strength);
    if (t < rest) {
      // Bring in the period as the link becomes the printed heading.
      ctx.beginPath();
      ctx.rect(px, py, bare + pad + (tw - bare + pad) * ease(0.47, rest, t), ph);
      ctx.clip();
    }
    ctx.shadowColor = paper;
    ctx.shadowBlur = unit * 9 * strength;
    if (wave && bend > 0.002) {
      const u = (wave.x - ax) / scale,
        v = (wave.y - ay) / scale;
      refraction({ x: sx + c * u + s * v, y: ty + c * v - s * u, r: wave.r / scale }, t, a);
    } else impression(a);
    ctx.restore();
    return print;
  }
  function draw(t, eye) {
    const wave = front(t);
    if (t >= 1) return { title: 1, copy: 1, blur: 0, wave };
    bend = clamp(settings.refraction ?? 0.62);
    power = clamp(settings.pulse ?? 0.61);
    detail = clamp(settings.detail ?? 0.49);
    const e = eye || layout.eye;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const titleAlpha = ease(0.699, 0.789, t);
    const print = titleAlpha < 1 ? track(t) : null;
    const vis = envelope(t, launch, 0.155, 0.465, 0.772);
    if (wave && vis > 0.001) {
      glassFront(wave, t, vis * (0.15 + 0.52 * bend + 0.33 * power));
      deposits(wave, t, envelope(t, 0.31, 0.421, 0.507, 0.691) * detail * (0.1 + 0.37 * bend));
    }
    fibers(t, e, print, 0.59 * detail);
    dividers(t, e);
    const focus = flight(t, wave, print, 1 - titleAlpha, e);
    ctx.restore();
    return {
      title: titleAlpha,
      copy: ease(0.56, 0.91, t),
      blur: unit * 0.78 * ease(0.76, 0.63, t) * bend,
      wave,
      focus,
    };
  }
  // Hold attention on the departing section through the first wisps.
  // The aperture opens in shade and refocuses once the eye is centered.
  draw.returnPose = (t, item, from, cursor) => {
    const release = ease(0.155, 0.855, t);
    // Keep travelling until the smoke reaches the rim. If the visitor
    // has moved the pointer, follow it as the camera comes to rest.
    const follow = ease(0.66, 0.97, t);
    const focus = envelope(t, 0.62, 0.79, 0.825, 1);
    const shade = envelope(t, 0.06, 0.34, 0.415, 0.72);
    return {
      travel: 1 - ease(0.17, 0.925, t),
      gazeX: mix(mix(from.x, item.x * 0.04, release), cursor?.x ?? 0, follow),
      gazeY: mix(mix(from.y, item.y * 0.04, release), cursor?.y ?? 0, follow),
      pupil: (from.pupil - 191) * (1 - ease(0, 0.23, t)) + settings.pulse * (13 * shade - 10 * focus),
    };
  };
  draw.pose = pose;
  return draw;
};
