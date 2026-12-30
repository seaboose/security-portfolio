// Small ink studies sit in unused space. The original links, diagrams, events
// and quiz controls remain the source of their text and the only hit targets.
window.createTraces = function createTraces() {
  'use strict';
  const { min, max, sin, cos, exp, PI } = Math;
  const tau = PI * 2;
  const clamp = x => min(1, max(0, x));
  const ramp = x => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
  const q = (el, sel) => el.querySelector(sel);
  const all = (el, sel) => Array.from(el.querySelectorAll(sel));
  const tracks = new Map(),
    studies = new Map(),
    recalled = new Map();
  let surface,
    clock = 0,
    dt = 0,
    mode,
    ink,
    target,
    paper;
  let dev,
    fibre,
    imprint,
    visits = 0;
  const impression = name => imprint * clamp(1 - (visits - (recalled.get(name) ?? -Infinity)) / 32);
  const resizer = new ResizeObserver(entries => {
    for (const entry of entries) {
      const mark = tracks.get(entry.target);
      if (mark) mark.dirty = true;
    }
  });
  // Defer the first development until the visitor can actually see the
  // study, even when it sits several screens below the article title.
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) tracks.get(entry.target).visible = entry.isIntersecting;
  });
  const invalidate = () => {
    for (const r of tracks.values()) r.dirty = true;
  };
  document.fonts?.ready.then(invalidate);
  window.addEventListener('resize', invalidate, { passive: true });

  function mount(host, draw, type, measure) {
    const cv = document.createElement('canvas');
    cv.className = 'proof-ink proof-' + type;
    cv.setAttribute('aria-hidden', 'true');
    cv.hidden = true;
    host.classList.add('proof-ground');
    host.append(cv);
    const sheet = host.closest('article,section');
    const r = { host, draw, measure, cv, g: cv.getContext('2d'), dirty: true, age: 0 };
    tracks.set(host, r);
    if (!studies.has(sheet)) studies.set(sheet, []);
    studies.get(sheet).push(r);
    resizer.observe(host);
    observer.observe(host);
  }
  function size(r) {
    const { host, cv, g } = r;
    const w = host.clientWidth,
      h = host.clientHeight + (host === trial ? 11 : 0);
    if (!w || !h) return false;
    const d = min(2, window.devicePixelRatio || 1);
    r.w = w;
    r.h = h;
    cv.width = Math.ceil(w * d);
    cv.height = Math.ceil(h * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.lineCap = g.lineJoin = 'round';
    r.measure?.(r);
    r.dirty = false;
    return true;
  }
  function stroke(g, alpha, width = 1) {
    g.lineWidth = width;
    g.globalAlpha = clamp(alpha);
    g.stroke();
  }
  function line(g, x, y, u, v, a, b = 1) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    stroke(g, a, b);
  }
  function spot(g, x, y, rad, a, ring = false) {
    g.beginPath();
    g.arc(x, y, rad, 0, tau);
    if (ring) stroke(g, a, 0.85);
    else {
      g.globalAlpha = clamp(a);
      g.fill();
    }
  }
  function fiber(g, x, y, X, Y, bow, a, b = 0.76) {
    const dx = X - x,
      dy = Y - y;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(
      x + dx * 0.36 + (dx ? 0 : bow),
      y + dy * 0.08 + (dx ? bow : 0),
      x + dx * 0.65 - (dx ? 0 : bow),
      Y - dy * 0.08 - (dx ? bow : 0),
      X,
      Y
    );
    stroke(g, a, b);
  }
  // The axis runs through the original gap above the buttons. We never add
  // children to a choice group, replace its output, or score an answer.
  function exerciseLayout(r) {
    r.buttons = all(r.host, '.choices button');
    r.coords = r.buttons.map(b => b.offsetLeft + b.offsetWidth / 2);
    r.axis = r.buttons[0].offsetTop - 7;
    r.name = r.host.closest('article').getAttribute('aria-labelledby');
    if (r.host.id === 'trace') {
      const svg = q(r.host, 'svg').getBoundingClientRect();
      const box = r.host.getBoundingClientRect();
      r.start = svg.left - box.left + svg.width / 12;
      r.end = svg.right - box.left - svg.width / 12;
      r.axis = svg.top - box.top + (svg.height * 50) / 86;
    }
  }
  function exercise(r) {
    const { g, coords, buttons, axis: y, name } = r;
    const selected = buttons.findIndex(b => b.matches('[aria-pressed=true]'));
    const hover = buttons.findIndex(b => b.contains(target));
    const active = selected >= 0 ? selected : hover;
    if (selected !== r.selected) {
      if (r.selected >= 0) r.last = r.selected;
      r.selected = selected;
      r.age = 0;
    }
    r.age += dt;
    const p = ramp(r.age / 0.83);
    if (r.host.id === 'trace') {
      const a = r.start,
        b = r.end,
        limit = a + (b - a) * 0.80835;
      const x = a + (b - a) * (selected === 0 ? 1 - p : p);
      const rad = min(12, (b - a) * 0.035);
      line(g, a, y, x, y, dev * 0.85, 1.2);
      line(g, limit, y, b, y, dev, 2.45);
      spot(g, x, y, rad * (0.85 + 0.3 * sin(p * PI)), dev * (0.68 + 0.32 * sin(p * PI)), true);
      if (r.last != null) spot(g, r.last ? b : a, y, rad, imprint * 0.75, true);
      return;
    }

    const l = coords[0],
      last = coords.length - 1,
      right = coords[last];
    line(g, l, y, right, y, dev * 0.37);
    const middle = last === 2 ? coords[1] : (l + right) / 2;
    if (last === 2) {
      // Two different exercises share one boundary, with the acceptance
      // direction reversed between the dash example and the race example.
      line(g, middle, y - 5, middle, y + 5, dev * 0.84);
      const sign = name === 'insight' ? 1 : -1;
      if (active >= 0) fiber(g, l, y + sign * 3, right, y - sign * 3, 2, fibre * 0.73);
    }
    if (active >= 0) {
      const x = coords[active];
      const origin = coords[r.last] ?? middle;
      const t = selected === active ? p : 1;
      const tip = origin + (x - origin) * t;
      line(g, middle, y, tip, y, dev, 0.95);
      spot(g, tip, y, 4.35, dev * (0.75 + 0.25 * sin(PI * t)), true);
    }
    coords.forEach((x, i) => {
      spot(g, x, y, i === selected ? 2.55 : 1.8, dev * (i === active ? 1 : 0.59), i !== selected);
      if (i === r.last) spot(g, x, y, 3.75, imprint * 0.81, true);
      if (i !== active && i === hover) spot(g, x, y, 3.75, dev * 0.42, true);
    });
  }
  for (const el of all(
    document,
    '#reading .work-sample .trial .demo:not(.dns), #academics .race .demo, #trace'
  )) {
    mount(el, exercise, 'exercise', exerciseLayout);
  }

  // Extend the recorded movement through the allowance boundary and stop
  // at the measured position. Keep both original lengths and values legible.
  const distance = q(document, '#investigations .distance');
  mount(
    distance,
    r => {
      const {
        g,
        bars: [recorded, allowed],
      } = r;
      const source = q(r.host.parentNode, '.choices [aria-pressed=true]');
      if (source !== r.selected) {
        r.selected = source;
        r.age = 0;
      }
      r.age += dt;
      const a = allowed.offsetWidth,
        b = recorded.offsetWidth;
      const y = recorded.offsetTop + recorded.offsetHeight / 2;
      const t = ramp(r.age / 1.04),
        x = t * b;
      const end = allowed.offsetTop + allowed.offsetHeight / 2;
      line(g, a, y - 6, a, y + 6, dev);
      line(g, a, end - 6, a, end + 6, dev);
      if (x > a) line(g, a, y, x, y, dev, 10);
      spot(g, x, y, 6, dev, true);
      // Hatch just the excess in paper color, leaving the allowed portion solid.
      g.save();
      g.strokeStyle = paper;
      for (let l = a + 6; l < min(x, b) - 1; l += 7) line(g, l, y - 3, l - 3, y + 3, dev, 0.92);
      g.restore();
    },
    'movement',
    r => {
      r.bars = all(r.host, 'i');
    }
  );

  // The folder's existing eye-to-arrow branches stay intact. A short
  // afterimage now links visited entries along the outer margin.
  for (const list of all(document, '#investigations .evidence-list')) {
    mount(
      list,
      r => {
        const { g, items } = r;
        const active = items.findIndex(i => i.link.contains(target));
        let previous = null;
        items.forEach(({ x, y, rad, link }, i) => {
          const seen = impression(link.hash.slice(1));
          const select = active === i;
          if (!seen && !select) return;
          if (previous) {
            for (const side of [-1, 1]) {
              fiber(
                g,
                x,
                previous.y + previous.rad + 2,
                x,
                y - rad - 2,
                17 * side,
                fibre * (0.28 + 0.52 * imprint)
              );
            }
          }
          if (seen) spot(g, x, y, rad + 3.5, seen * 0.87, true);
          if (select) {
            const turn = sin(clock * 0.95) * 1.8 + i;
            g.beginPath();
            g.arc(x, y, rad + 5.4, turn, turn + PI * 0.71);
            stroke(g, dev, 0.95);
          }
          previous = { y, rad };
        });
      },
      'folder',
      r => {
        r.items = all(r.host, 'a').map(link => {
          const icon = q(link, 'i'),
            rad = icon.offsetWidth / 2;
          return { x: icon.offsetLeft + rad, y: icon.offsetTop + rad, rad, link };
        });
      }
    );
  }

  // Feed the same measured times used by timing.js into this overlay. A new
  // repetition replaces the event nodes. The identities also distinguish two
  // trials whose rounded timestamps might be identical.
  const plot = q(document, '#trial-events');
  const trial = q(document, '.trial-clock');
  const answer = q(document, '#trial-answer');
  function timeline(r) {
    const { g, w } = r;
    if (r.answer !== answer.textContent) {
      r.answer = answer.textContent;
      r.age = 0;
    }
    if (r.first !== plot.firstElementChild || !r.rows) {
      r.first = plot.firstElementChild;
      r.age = 0;
      r.rows = all(plot, ':scope > div').map(el => ({
        name: el.firstChild.nodeValue.trim(),
        x: (parseFloat(el.style.getPropertyValue('--at')) / 100) * w,
        y: plot.offsetTop + el.offsetTop + el.offsetHeight,
      }));
      r.scan = r.rows.find(e => e.name.startsWith('Scan ended'));
      r.got = r.rows.find(e => e.name === 'Game got the result');
      r.score = r.rows.find(e => e.name === 'Score settled');
    }
    const { scan, got, score, rows } = r;
    if (!scan || !got || !score) return;
    r.age += dt;
    const now = min(1, r.age / 0.96) * w; // Original replay spans 320 ms at 3x duration.
    const gap = got.x - scan.x;
    const p = clamp((now - scan.x) / max(0.01, gap));
    const late = score.x > scan.x && score.x < got.x;
    const y0 = plot.offsetTop,
      y1 = rows.at(-1).y;
    const visible = ramp(r.age / 0.12);
    const pulse = sin(PI * p);
    // A suspended band dissipates from the actual end of scan to the instant
    // the game received the decision. Event labels sit on a higher layer.
    if (gap > 1) {
      g.save();
      g.beginPath();
      g.rect(scan.x, y0, gap, y1 - y0);
      g.clip();
      if (p < 1)
        for (let i = 0; i < 13; i++) {
          const u = (i + 0.5) / 13;
          const opacity = clamp((u - p) * 9);
          const x = scan.x + gap * u,
            y = y0 + (y1 - y0) * (0.55 + 0.4 * sin(i * 2.37 + clock));
          const radius = min(gap * 0.32, (y1 - y0) * 0.62) * (0.68 + 0.21 * cos(i * 1.13 + clock));
          const f = g.createRadialGradient(x, y, 0, x, y, radius);
          f.addColorStop(0, ink);
          f.addColorStop(1, 'transparent');
          g.globalAlpha = dev * opacity * visible * 0.19;
          g.fillStyle = f;
          g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
          fiber(g, x, y0, x, y1, 27 * sin(2 * i + clock), dev * visible * opacity * 0.13, 0.63);
        }
      g.restore();
      if (p > 0) {
        const x = scan.x + gap * p;
        const y = scan.y + (got.y - scan.y) * ramp(p);
        for (let i = -1; i <= 1; i++) {
          g.beginPath();
          g.moveTo(scan.x, scan.y);
          g.bezierCurveTo(scan.x + gap * p * 0.4, scan.y + i * 7, x - gap * p * 0.4, y - i * 7, x, y);
          stroke(g, fibre * (i ? 0.23 : 0.49) * (1 - 0.25 * ramp(r.age - 1)), i ? 0.66 : 1);
        }
        if (p < 1) spot(g, x, y, 3.3, dev * pulse);
      }
    }
    for (const e of rows) {
      const delta = (now - e.x) / max(w * 0.084, 1);
      const flash = exp(-delta * delta) * (1 - ramp((r.age - 0.96) / 0.27));
      const retain = e === score && late ? 0.9 : 0.56;
      const alpha = dev * flash + imprint * retain * clamp(delta * 6);
      const R = 5.4 + flash * 4;
      spot(g, e.x, e.y, R, alpha, true);
      if (e === score && late) spot(g, e.x, e.y, 8.7, alpha * 0.67, true);
    }
    if (now < w) line(g, now, y0, now, y1, dev * (0.31 + 0.49 * pulse), 1);
  }
  mount(trial, timeline, 'clock', r => {
    r.rows = null;
  });
  // A soft photographic front clears only the image, never the caption,
  // control labels or enlarged evidence. Ink follows the actual inspect box.
  for (const frame of all(document, '#reading .work-sample .frame, #investigations .puzzle-log figure a')) {
    mount(
      frame,
      r => {
        const { g, w, h } = r;
        const box = q(frame, '.mark');
        const label = box?.style.cssText || '';
        if (r.label !== label) {
          r.label = label;
          r.age = 0;
        }
        r.age += dt;
        const p = ramp(r.age / 1.12);
        if (p >= 1) return;
        g.save();
        const x = (p * 1.6 - 0.34) * w;
        const wash = g.createLinearGradient(x - w * 0.16, 0, x + w * 0.44, h * 0.08);
        wash.addColorStop(0, 'transparent');
        wash.addColorStop(0.32, paper);
        wash.addColorStop(1, paper);
        g.fillStyle = wash;
        g.globalAlpha = dev * 0.32 * (1 - p);
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#faf9f4';
        for (let i = 0; i < 9; i++) {
          const shift = 5 * sin(i * 5.357 + clock) + i * 1.9;
          fiber(
            g,
            x + shift,
            0,
            x + shift,
            h,
            sin(i * 1.72) * w * 0.085,
            sin(p * PI) * dev * (i === 3 ? 0.73 : 0.14),
            i === 3 ? 1.16 : 0.78
          );
        }
        g.restore();
      },
      'plate'
    );
  }
  // Pulse once across a finding on open. These are only the fine rules at
  // each summary's upper edge. Notes, controls and image viewers stay clear.
  for (const el of all(document, '#reading .journal details > summary')) {
    mount(
      el,
      r => {
        const open = el.parentElement.open;
        if (open !== r.open) {
          r.open = open;
          r.age = 0;
          if (open) r.visited = true;
        }
        r.age += dt;
        const p = ramp(r.age / 0.81);
        const x = r.w * (open ? p : 1 - p);
        if (open || r.visited) {
          line(r.g, 0, 1, r.w, 1, imprint * 0.4);
          if (open) {
            line(r.g, 0, 1, x, 1, fibre * 0.81);
            if (p < 1) spot(r.g, x, 1, 3.8, dev);
          }
          spot(r.g, 3, 3, 2.05, open ? dev : imprint);
        }
      },
      'finding'
    );
  }

  function hideSheet(sheet) {
    for (const r of studies.get(sheet) || []) r.cv.hidden = true;
  }
  let previousToken, lastReplay;
  return function update(s) {
    visits += s.dt || 0;
    if (previousToken !== s.clearToken) {
      previousToken = s.clearToken;
      recalled.clear();
      for (const r of tracks.values()) {
        r.last = undefined;
        r.visited = false;
      }
    }
    const current = s.phase === 'read' && s.enabled && studies.has(s.surface) ? s.surface : null;
    if (surface !== current) {
      hideSheet(surface);
      surface = current;
      if (surface) {
        const article = surface.getAttribute('aria-labelledby');
        if (surface.matches('article') && s.settings.imprint) recalled.set(article, visits);
        for (const r of studies.get(surface)) {
          r.age = 0;
          r.dirty = true;
        }
      }
    }
    if (!surface) return;
    if (s.replay !== lastReplay) {
      lastReplay = s.replay;
      for (const r of studies.get(surface)) r.age = 0;
    }
    const settings = s.settings;
    dev = settings.development;
    fibre = settings.connections;
    imprint = settings.imprint;
    if (!imprint && recalled.size) recalled.clear();
    if (dev + fibre + imprint <= 0) {
      hideSheet(surface);
      return;
    }
    target = s.target instanceof Node ? s.target : null;
    dt = min(0.2, max(0, s.dt || 0));
    clock += dt * (1 - s.quiet);
    const theme = document.documentElement.dataset.silver;
    if (mode !== theme || !ink) {
      const style = getComputedStyle(surface);
      mode = theme;
      ink = style.getPropertyValue('--ink').trim() || '#161616';
      paper = style.getPropertyValue('--paper').trim() || '#f5f4f1';
    }
    for (const r of studies.get(surface)) {
      if (r.visible === false) continue;
      if (r.dirty && !size(r)) continue;
      r.cv.hidden = false;
      r.g.clearRect(0, 0, r.w, r.h);
      r.g.fillStyle = r.g.strokeStyle = ink;
      r.draw(r);
    }
  };
};
