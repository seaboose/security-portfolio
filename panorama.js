// Radius 0 is the landing page. A bearing of one unit is a quarter turn.
// One damped motion drives the eye, panels, parallax and stereo position.
function createPanorama(orbit, scene, peek) {
  const axis = () => ({ value: 0, goal: 0, speed: 0 });
  const radius = axis();
  const bearing = axis();
  const panels = new Set();
  const stream = createCodeArc(scene);
  let last = null,
    response,
    sound;

  // The exact critically damped solution. Keep momentum on retarget, but
  // don't let a fast drag carry through a stop or skid far on reversal.
  function advance(axis, dt) {
    const gap = axis.value - axis.goal;
    const toward = -response * gap;
    let speed = axis.speed;
    if (speed * gap > 0) {
      // The extra travel from velocity peaks at |speed| / (response * e).
      // Leave less room for tiny adjustments and near the radial limits.
      let room = Math.min(0.06, Math.abs(gap));
      if (axis === radius) room = Math.min(room, speed > 0 ? 1 - axis.value : axis.value);
      speed = Math.sign(speed) * Math.min(Math.abs(speed), room * response * Math.E);
    } else if (Math.abs(speed) > Math.abs(toward)) speed = toward;
    const slope = speed - toward;
    const decay = Math.exp(-response * dt);
    const next = (gap + slope * dt) * decay;
    if (gap * next <= 0 || Math.abs(next) < 0.00035) {
      axis.value = axis.goal;
      axis.speed = 0;
    } else {
      axis.value = axis.goal + next;
      axis.speed = (speed - response * slope * dt) * decay;
    }
  }

  // The eye is the pole. The four articles sit 60 degrees away from it.
  // Rotate each surface into the camera's frame without rolling the text.
  const arc = Math.PI / 3;
  const quarter = Math.PI / 2;
  const ring = Math.sin(arc);
  const pole = Math.cos(arc);

  function draw() {
    const r = radius.value;
    const q = bearing.value;
    const dx = -Math.cos(q * quarter);
    const dy = -Math.sin(q * quarter);
    const sin = Math.sin(r * arc);
    const cos = Math.cos(r * arc);
    const reach = sin / ring;
    const radial = (radius.speed * arc * cos) / ring;
    const tangent = bearing.speed * quarter * reach;
    const vx = dx * radial - dy * tangent;
    const vy = dy * radial + dx * tangent;
    const speed = Math.hypot(vx, vy);
    const x = dx * reach;
    const y = dy * reach;
    // Radius up to peek belongs to the orbit. Only the final stretch
    // moves the eye aside to make room for the full reading surface.
    const t = Math.max(0, (r - peek) / (1 - peek));
    scene.style.setProperty('--open', t * t * (3 - 2 * t));
    scene.style.setProperty('--amount', r);
    scene.style.setProperty('--pan-x', x);
    scene.style.setProperty('--pan-y', y);
    eye.motion(x, y, vx, vy);
    cue.move(x, y, speed);

    orbit.forEach((side, i) => {
      const { panel, x, y } = side;
      const slide = i - q - 4 * Math.round((i - q) / 4);
      const dot = x * dx + y * dy;
      // A fast reversal can put the eye in the incoming title's space.
      // Fade with the actual projection toward that side, not a timer.
      if (!side.teaser.hidden) {
        const clearance = Math.min(1, Math.max(0, (reach * dot - 0.73) / 0.075));
        side.teaser.style.setProperty('--clearance', clearance);
      }
      if (panel.inert || Math.abs(slide) >= 1 || !r) {
        if (panels.delete(panel)) panel.classList.remove('present', 'receding');
        return;
      }
      if (!panels.has(panel)) {
        panels.add(panel);
        panel.classList.add('present');
      }
      const z = pole * cos + ring * sin * dot;
      const shift = (1 - cos) * dot + pole * reach;
      // Separate the displacement along the page from the displacement
      // across it. Compress the former to keep the reading margin in view.
      const sweep = shift * (1 + (1 - z) * 0.55);
      panel.style.setProperty('--reveal', r);
      // The index fades out halfway between stops. Its links must stop
      // intercepting clicks at the same point on the way in and out.
      panel.classList.toggle('receding', Math.abs(slide) >= 0.5);
      panel.style.setProperty('--distance', Math.abs(slide));
      panel.style.setProperty('--slide', slide);
      panel.style.setProperty('--depth', 1 - z);
      panel.style.setProperty('--out', 1 - shift * dot);
      panel.style.setProperty('--sweep-x', (x * dot - dx) * sweep);
      panel.style.setProperty('--sweep-y', (y * dot - dy) * sweep);
      panel.style.setProperty('--defocus', Math.min(1, speed / 6) * (1 - z));
    });
  }

  // The eye owns the frame clock. Update the panels and the gaze input
  // together, including the last sample with zero velocity.
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = Math.max(last, now);
    advance(radius, dt);
    advance(bearing, dt);
    if (radius.value === radius.goal && bearing.value === bearing.goal) {
      const arrival = sound;
      stop();
      if (arrival) cue(arrival);
    } else {
      draw();
      stream.paint(dt);
    }
    return true;
  }

  function stop() {
    stream.clear();
    eye.beforePaint(null);
    last = null;
    radius.value = radius.goal;
    bearing.value = bearing.goal;
    radius.speed = bearing.speed = 0;
    sound = null;
    draw();
  }

  function move(q, r, rate, arrival) {
    radius.goal = r;
    bearing.goal = q;
    response = rate;
    sound = arrival;
    if (document.body.classList.contains('paused') || document.hidden) return stop();
    if (last === null) {
      last = performance.now();
      eye.beforePaint(tick);
    }
  }

  // Unwrap the angle across the 360-degree seam.
  function nearest(q) {
    // For an almost exact half-turn, favor the direction already in motion.
    const lead = Math.max(-0.06, Math.min(0.06, bearing.speed * 0.03));
    return q + 4 * Math.round((bearing.value + lead - q) / 4);
  }

  function face(side, distance, arrival, rate = 14, offset = 0) {
    const q = side ? nearest(orbit.indexOf(side) + offset) : bearing.value;
    if (radius.value < 0.025) {
      bearing.value = q;
      bearing.speed = 0;
    }
    move(q, distance, rate, arrival);
  }

  return {
    face,
    stop,
    changeLabel(from, to) {
      stream.clear();
      if (!to || document.hidden || document.body.classList.contains('paused')) return;
      const end = nearest(orbit.indexOf(to));
      stream.start(from, to, radius.value < 0.38 ? end - 0.42 : bearing.value, end);
    },
    get moving() {
      return last !== null;
    },
    get radius() {
      return radius.value;
    },
  };
}

// Use the greeting's digit atlas. Sample points on the actual letter
// strokes once, then move those bytes around the projected eye on the
// panorama clock. No second frame loop or permanent full-screen texture.
function createCodeArc(scene) {
  const camera = scene.querySelector('.camera');
  const canvas = document.createElement('canvas');
  canvas.id = 'turn-code';
  const ctx = canvas.getContext('2d');
  const stencil = document.createElement('canvas');
  const ink = stencil.getContext('2d', { willReadFrequently: true });
  const smooth = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  };
  let arc;

  function strokes(side) {
    const box = side.bounds;
    if (!box.width || !box.height) return [];
    const style = getComputedStyle(side.teaser.firstElementChild);
    const size = parseFloat(style.fontSize);
    const width = (stencil.width = Math.ceil(box.width));
    const height = (stencil.height = Math.ceil(size));
    ink.font = style.fontWeight + ' ' + size + 'px ' + style.fontFamily;
    ink.letterSpacing = style.letterSpacing;
    ink.textBaseline = 'middle';
    ink.fillStyle = '#e1faff';
    ink.fillText(side.heading.textContent, 0, height / 2, width);
    const pixels = ink.getImageData(0, 0, width, height).data;
    const points = [];
    const step = Math.max(2, Math.round(height / 11));
    for (let x = 1; x < width; x += step) {
      for (let y = 1; y < height; y += step) {
        if (pixels[4 * (y * width + x) + 3] > 80) points.push([box.left + x, box.top + y]);
      }
    }
    return points;
  }

  function start(from, to, begin, end) {
    if (!ctx || !ink || !window.DOMMatrixReadOnly || matchMedia('(forced-colors: active)').matches) return;
    const dest = strokes(to);
    if (!dest.length) return;
    const outgoing = Math.abs(end - begin) > 0.45 && from?.bounds;
    const source = outgoing ? strokes(from) : [];
    const width = innerWidth,
      height = innerHeight;
    const density = Math.min(devicePixelRatio, 1.5, 1920 / Math.max(width, height));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    ctx.scale(density, density);
    scene.append(canvas);
    const count = Math.min(86, Math.max(24, Math.round(to.bounds.width * 0.24)));
    const reverse = end < begin;
    const bytes = Array.from({ length: count }, (_, i) => {
      const order = (i + 0.5) / count;
      const u = reverse ? 1 - order : order;
      return {
        start: source[Math.floor(u * source.length)],
        end: dest[Math.floor(u * dest.length)],
        lag: 0.19 * order + 0.065 * Math.random(),
        ring: 0.482 + 0.059 * Math.random(),
        index: ((2 * i) % codeStream.length) + (i % 6 ? 0 : codeStream.length),
      };
    });
    arc = {
      width,
      height,
      begin,
      end,
      bytes,
      to,
      outgoing,
      reverse,
      elapsed: 0,
      diameter: camera.offsetWidth,
      perspective: parseFloat(getComputedStyle(scene).perspective),
      size: Math.min(15, Math.max(9, to.bounds.height * 0.16)),
    };
    to.teaser.style.setProperty('--formed', 0);
  }

  function clear() {
    if (!arc) return;
    arc.to.teaser.style.removeProperty('--formed');
    arc = null;
    canvas.remove();
    canvas.width = canvas.height = 1;
  }

  function paint(dt) {
    if (!arc) return;
    arc.elapsed += dt;
    const { width, height, begin, end, bytes, to, diameter, size, outgoing, reverse, perspective } = arc;
    const time = arc.elapsed / 0.57;
    if (time >= 1) return clear();
    ctx.clearRect(0, 0, width, height);
    // The last stencil is the departing word. Dissolve each narrow strip
    // as the bytes sampled from that part of the word start to travel.
    if (outgoing && time < 0.31) {
      for (let x = 0; x < stencil.width; x += 3) {
        const u = x / stencil.width;
        const lag = 0.19 * (reverse ? 1 - u : u) + 0.025 * (1 + Math.sin(x * 3.71));
        ctx.globalAlpha = 1 - smooth((time - lag) / 0.07);
        if (ctx.globalAlpha)
          ctx.drawImage(stencil, x, 0, 3, stencil.height, outgoing.left + x, outgoing.top, 3, stencil.height);
      }
    }
    // Project points on the tilted rim with the very same transform and
    // perspective as the lens. The trail stays attached through a turn.
    const m = new DOMMatrixReadOnly(getComputedStyle(camera).transform);
    for (const byte of bytes) {
      const t = (time - byte.lag) / 0.75;
      if (t <= 0 || t >= 1) continue;
      const angle = Math.PI + (Math.PI / 2) * (begin + (end - begin) * smooth((t - 0.09) / 0.74));
      const u = Math.cos(angle) * diameter * byte.ring,
        v = Math.sin(angle) * diameter * byte.ring;
      const depth = perspective / (perspective - m.m13 * u - m.m23 * v);
      const x = width / 2 + (m.m41 + m.m11 * u + m.m21 * v) * depth;
      const y = height / 2 + (m.m42 + m.m12 * u + m.m22 * v) * depth;
      const origin = t < 0.5;
      const point = origin ? byte.start : byte.end;
      const mix = origin ? (point ? 1 - smooth(t / 0.32) : 0) : smooth((t - 0.6) / 0.31);
      const px = point ? x + mix * (point[0] - x) : x;
      const py = point ? y + mix * (point[1] - y) : y;
      ctx.globalAlpha = 0.75 * smooth(t / 0.07) * smooth((1 - t) / 0.17);
      ctx.drawImage(glyphs, byte.index * 32, 0, 64, 48, px - size * 0.65, py - size / 2, size * 1.3, size);
    }
    to.teaser.style.setProperty('--formed', smooth((time - 0.52) / 0.41));
  }
  return { start, paint, clear };
}
