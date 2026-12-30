// The section layer lives inside its scroll container. It never participates in
// hit testing or drives a second clock. Geometry comes from the actual links.
window.createChapters = function createChapters() {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const degrees = $('#academics .chapter-index');
  const practice = $('#experience > .chapter-index');
  const report = $('#academics .timeline .course-paper');
  const lab = $('.lab-map');
  const map = $('#neurons');
  const about = $('#about');
  const groups = new Map([degrees, practice].map(el => [el, [...el.querySelectorAll('a')]]));
  const audit = [...report.querySelectorAll('.project-links a[href*="#page="]')];
  const guests = [...lab.querySelectorAll('button.guest')];
  const hub = lab.querySelector('.lab-switch');
  const clone = lab.querySelector('.lab-clone');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const { min, max, sin, cos, PI, exp } = Math;
  const tau = 2 * PI;
  const clamp = n => max(0, min(1, n));
  const ease = x => ((x = clamp(x)), x * x * (3 - 2 * x));
  const inkOf = () => (document.documentElement.dataset.silver === 'dark' ? '#f7f6f3' : '#131311');
  const inView = (node, parent) => {
    if (!node?.offsetWidth) return false;
    const box = node.getBoundingClientRect();
    const frame = parent.getBoundingClientRect();
    return box.bottom > frame.top && box.top < frame.bottom;
  };
  let seen = new WeakMap();
  let host = null,
    target = null,
    clock = 0,
    wave = 0,
    age = 0,
    elapsed = 0,
    opacity = 1,
    ink = '';
  let previousScroll = 0,
    tilt = 0,
    center = null;
  let w = 0,
    h = 0,
    left = 0,
    base;
  function mount(next, name) {
    if (next === host) return;
    attend(null);
    host?.classList.remove('chapter-plate', 'chapter-cables');
    canvas.remove();
    host = next;
    age = 0;
    wave = 0;
    target = null;
    center = null;
    tilt = 0;
    delete canvas.dataset.route;
    if (!host) return;
    canvas.dataset.chapterLayer = name;
    host.classList.add('chapter-plate');
    // Behind the existing, focusable biography controls. Keep the lab's
    // button group and the audit's project links completely untouched.
    if (host === map) host.prepend(canvas);
    else host.append(canvas);
  }
  function prepare() {
    base = host.getBoundingClientRect();
    left =
      host === map
        ? max(0, Math.floor(min(...[...map.querySelectorAll('button')].map(b => b.offsetLeft)) - 146))
        : 0;
    if (host === degrees) left = -min(35, Math.floor(innerWidth * 0.052));
    w = host.clientWidth - left;
    h = host.clientHeight;
    if (w <= 1 || h <= 1) return false;
    const scale = min(2, max(1, devicePixelRatio || 1), 2048 / max(w, h));
    const cw = Math.round(w * scale),
      ch = Math.round(h * scale);
    if (canvas.width !== cw || canvas.height !== ch || canvas.offsetLeft !== left) {
      canvas.style.left = left + 'px';
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      canvas.width = cw;
      canvas.height = ch;
    }
    ctx.setTransform(cw / w, 0, 0, ch / h, (-left * cw) / w, 0);
    ctx.clearRect(left, 0, w, h);
    ink = inkOf();
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineCap = ctx.lineJoin = 'round';
    return true;
  }
  function rect(el) {
    const r = el.getBoundingClientRect();
    const x = r.left - base.left - host.clientLeft,
      y = r.top - base.top - host.clientTop;
    return { x, y, cx: x + r.width / 2, cy: y + r.height / 2, r: x + r.width, b: y + r.height };
  }
  function stroke(alpha, width = 0.85) {
    ctx.lineWidth = width;
    ctx.globalAlpha = clamp(alpha * opacity);
    ctx.stroke();
  }
  function dot(x, y, r, alpha, ring = 0) {
    if (r <= 0 || alpha <= 0.001) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    if (ring) stroke(alpha, ring);
    else {
      ctx.globalAlpha = clamp(alpha * opacity);
      ctx.fill();
    }
  }
  function pool(x, y, r, alpha) {
    if (alpha <= 0.001) return;
    const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, ink + 'db');
    wash.addColorStop(0.34, ink + '70');
    wash.addColorStop(1, ink + '00');
    ctx.globalAlpha = clamp(alpha * opacity);
    ctx.fillStyle = wash;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = ink;
  }
  function curve(x, y, u, v, a, b, X, Y, alpha, width) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(u, v, a, b, X, Y);
    stroke(alpha, width);
  }
  function ping(x, y, p, alpha, r = 10) {
    if (p >= 1 || p < 0) return;
    dot(x, y, 2 + r * ease(p), alpha * (1 - p), 0.85);
  }
  function memory(el, s) {
    const at = seen.get(el);
    return at == null ? 0 : s.settings.imprint * clamp(1 - (elapsed - at) / 34);
  }
  function attend(next) {
    if (next !== target) {
      if (target) seen.set(target, elapsed);
      target = next;
      wave = 0;
    }
  }
  // Measure the title's ink, not its full-width grid track. A wrapped title
  // never shares a line with an illustration.
  const range = document.createRange();
  function gap(row) {
    const label = row.querySelector('strong');
    range.selectNodeContents(label);
    const text = range.getBoundingClientRect();
    const scale = parseFloat(getComputedStyle(label).fontSize);
    const wrapped = text.height > scale * 1.6;
    const edge = row.getBoundingClientRect().right - base.left - scale * 2.05;
    const width = wrapped ? 0 : min(136, edge - (text.right - base.left) - scale * 0.84);
    const height = min(29, scale * 0.98);
    if (host === degrees && width < 49) {
      const note = row.querySelector('small');
      range.selectNodeContents(note);
      const stamp = range.getBoundingClientRect();
      const available = min(92, row.getBoundingClientRect().right - stamp.right - 21);
      if (available > 48 && stamp.height < 1.6 * parseFloat(getComputedStyle(note).fontSize)) {
        return {
          x: row.getBoundingClientRect().right - base.left - 6 - available,
          y: stamp.top - base.top + stamp.height / 2,
          width: available,
          height: 14,
        };
      }
    }
    return width < 49 ? null : { x: edge - width, y: text.top - base.top + text.height / 2, width, height };
  }
  // Folios seen edge-on. Closed stacks are still. The open graduate folio
  // is the only one that continues to lift while a visitor is exploring.
  function folio({ x, y, width: w, height: h }, i, focus, level) {
    const open = i === 0,
      notes = open ? 6 : i === 1 ? 5 : 4;
    for (let j = 0; j < notes; j++) {
      const t = j / (notes - 1),
        dy = (t - 0.5) * h * 0.58;
      const lift = (open ? 0.64 + 0.16 * sin(clock * 1.8) : 0.07) + focus * 0.25;
      const offset = lift * (1 - t) ** 2 * h * 0.39;
      const arm = (0.2 + 0.055 * j) * w;
      const tip = x + w - (i + 1) * (j % 2) * 1.7;
      curve(
        x + 2,
        y + dy * 0.19,
        x + arm,
        y + dy * 0.3,
        x + w * 0.54,
        y + dy - offset * 1.8,
        tip,
        y + dy - offset,
        level * (0.38 + 0.47 * t),
        j === notes - 1 ? 1.2 : 0.78
      );
      if (j === 0 || j === notes - 1) dot(tip, y + dy - offset, 1.5, level * 0.88);
    }
    dot(x + 2, y, 1.8, level);
    if (open) ping(x + 2, y, (clock * 0.43) % 1, level * 0.72, 7);
  }
  function overview(s) {
    const { connections, development } = s.settings;
    const rows = groups.get(host);
    attend(rows.find(el => el.contains(s.target)) || null);
    const line = [];
    rows.forEach((row, i) => {
      const focus = target === row ? ease(wave / 0.3) : 0;
      const trace = memory(row, s);
      const intensity = development * (0.77 + 0.57 * focus + 0.34 * trace);
      if (host === degrees && !row.querySelector("[data-program]")) {
        const space = gap(row);
        if (space) folio(space, i, focus, intensity);
      }
      const box = rect(row);
      if (trace > 0.02 || focus > 0.02) {
        const level = max(trace * 0.42, focus * 0.83),
          width = box.r - box.x;
        const anchor = host === degrees ? 23 : 1;
        const tip = anchor + width * (0.18 + 0.66 * focus + 0.08 * trace);
        curve(
          anchor,
          box.y,
          anchor + width * 0.24,
          box.y + 1.9,
          tip - width * 0.09,
          box.y - 1.7,
          tip,
          box.y,
          level * connections,
          0.95
        );
        dot(tip, box.y, 1.5, level * connections);
      }
      if (host === degrees) {
        const marker = parseFloat(getComputedStyle(row, '::before').top) + 5 + row.clientTop;
        const y = box.y + marker;
        const prev = line.at(-1);
        if (prev !== undefined) {
          const len = y - prev;
          for (let j = 0; j < 5; j++) {
            const swing = (j + 1) * (0.95 + 0.11 * sin(clock * 0.88 + j)) * (1 + 0.18 * focus);
            curve(
              4,
              prev,
              4 - swing * 3,
              prev + len * 0.29,
              4 - swing,
              y - len * 0.3,
              4,
              y,
              connections * (0.48 - 0.063 * j + 0.14 * focus)
            );
          }
        }
        line.push(y);
        if (!i) {
          ctx.beginPath();
          const start = clock * 0.71;
          ctx.arc(4, y, 8, start, start + tau * 0.73);
          stroke(connections * 0.97, 0.92);
          dot(4 + 8 * cos(start), y + 8 * sin(start), 1.55, connections);
        } else dot(4, y, 6.7, connections * 0.66, 0.81);
        if (focus || trace > 0.02) pool(4, y, 15, connections * (focus * 0.39 + trace * 0.2));
      }
    });
    if (host !== degrees) return;
    const index = target ? rows.indexOf(target) : 0;
    const destination = line[index],
      start = line.at(-1);
    const p = ease((target ? wave : age) / 1.24);
    if (p < 1 && start !== destination) {
      const y = start + (destination - start) * p;
      dot(4, y, 1.9, connections);
      pool(4, y, 11, connections * 0.43);
    } else ping(4, destination, (target ? wave : age) - 1.24, connections);
  }
  function auditTrail(s) {
    const { connections, development } = s.settings;
    const links = audit.map(rect);
    const focus = audit.find(a => a.contains(s.target)) || null;
    attend(focus);
    const t = focus ? wave : age;
    const points = [];
    const push = (x, y) => {
      const prev = points.at(-1);
      const distance = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
      points.push({ x, y, distance, total: distance + (prev?.total || 0) });
    };
    // Each new line starts back at the left margin. Route around the ink
    // using the built-in vertical link padding, even with enlarged type.
    for (const [i, link] of links.entries()) {
      const prev = links[i - 1];
      if (prev && link.y > prev.b - 2) {
        push(prev.cx + 7, prev.b - 4);
        push(prev.cx + 7, link.y + 3);
        push(link.x - 8, link.y + 3);
        push(link.x - 8, link.b - 4);
      }
      push(link.cx, link.b - 4);
      link.length = points.at(-1).total;
    }
    const length = points.at(-1).total,
      tip = length * ease(t / 1.7);
    let pulse = points[0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        p = clamp((tip - a.total) / max(0.01, b.distance));
      const x = a.x + (b.x - a.x) * p,
        y = a.y + (b.y - a.y) * p;
      if (p > 0) pulse = { x, y };
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      stroke(connections * (0.27 + 0.26 * development), 0.88);
      if (p > 0 && t < 2.4) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(x, y);
        stroke(connections * (1 - ease((t - 1.7) / 0.7)), 1);
      }
    }
    if (t < 1.7) {
      pool(pulse.x, pulse.y, 12, connections * 0.64);
      dot(pulse.x, pulse.y, 2.3, connections);
    }
    for (const [i, b] of links.entries()) {
      const active = audit[i] === focus;
      const y = b.b - 4;
      const level = development * (0.5 + 0.44 * ease((tip - b.length + 9) / 12));
      const depth = active ? 1 : memory(audit[i], s);
      pool(b.cx, y, 12, 0.42 * depth);
      dot(b.cx, y, active ? 3.2 : 2.1, level);
      dot(b.cx, y, 4.4, level * 0.55, 0.7);
    }
  }
  function network(s) {
    const { connections, development } = s.settings;
    const selected = lab.querySelector('button[aria-pressed="true"]') || hub;
    const near = s.target?.closest('button');
    const focus = near && lab.contains(near) ? near : selected;
    attend(focus);
    const bridge = rect(hub);
    const offline = focus === clone;
    host.classList.toggle('chapter-cables', connections > 0);
    canvas.dataset.route = offline ? 'isolated' : focus === hub ? 'switch' : String(guests.indexOf(focus));
    for (const [i, guest] of guests.entries()) {
      const { cx, y, b } = rect(guest);
      const from = y < bridge.y ? b : y,
        to = y < bridge.y ? bridge.y : bridge.b;
      const x = cx + (bridge.cx - cx) * 0.3;
      const lit = !offline && (focus === hub || focus === guest);
      const flip = focus === hub;
      const level = lit ? 1 : 0.34;
      const hint = memory(guest, s);
      for (let j = -2; j <= 2; j++) {
        const dx = j * (1.84 + (lit ? 0.5 * sin(clock * 1.1 + i) : 0));
        curve(
          cx,
          from,
          cx + dx,
          to + (from - to) * 0.39,
          x + dx,
          from + (to - from) * 0.46,
          x,
          to,
          connections * level * (j === 0 ? 1 : 0.32),
          j === 0 ? 1.15 : 0.72
        );
      }
      dot(cx, from, 2.6, development * level);
      dot(x, to, 2.2, development * level);
      pool(cx, from, 13, (lit ? 0.26 : 0.02) * development + 0.28 * hint);
      if (!lit) continue;
      const u = (wave - (flip ? i * 0.14 : 0)) / 0.86;
      if (u >= 0 && u < 1) {
        const p = flip ? 1 - u : u;
        const X = cx + (x - cx) * ease(p),
          q = 1 - p;
        const Y = from + (to - from) * (3 * 0.61 * q * q * p + 3 * 0.46 * q * p * p + p * p * p);
        pool(X, Y, 12, connections * 0.74);
        dot(X, Y, 2.2, connections);
      }
      ping(flip ? cx : x, flip ? from : to, u - 1, connections * 0.83);
    }
    // No route exists for the recovery clone. Provide a local response only.
    if (offline) {
      const box = rect(clone.querySelector('svg'));
      ping(box.cx, box.cy, wave * 0.85, development, 15);
      pool(box.cx, box.cy, 17, development * 0.27);
    }
  }
  function biography(s) {
    const { connections, development } = s.settings;
    const nodes = [...map.querySelectorAll('button')];
    const point = s.target?.closest('#neurons button');
    const active = point || map.querySelector('[aria-current]') || nodes[0];
    if (!active) return;
    attend(active);
    const aim = { x: active.offsetLeft, y: active.offsetTop };
    if (!center) {
      center = { ...aim };
      previousScroll = about.scrollTop;
    }
    const dy = about.scrollTop - previousScroll;
    previousScroll = about.scrollTop;
    tilt = max(-1, min(1, tilt * exp(-s.dt * 4.5) + dy / 175));
    const amount = 1 - exp(-s.dt * 8);
    center.x += (aim.x - center.x) * amount;
    center.y += (aim.y - center.y) * amount;
    const span = min(110, innerHeight * 0.13, innerWidth * 0.11);
    const attention = s.settings.attention;
    const pulse = 1 + 0.056 * sin(clock * 1.1) + 0.26 * Math.abs(tilt) + 0.38 * attention * exp(-wave * 2.7);
    const radius = span * pulse;
    // A lifted patch of paper surrounded by soft graphite. This is confined
    // to the map, away from the biography column on narrow screens.
    const { x, y } = center;
    const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const night = document.documentElement.dataset.silver === 'dark';
    wash.addColorStop(0, night ? '#fafaf877' : '#ffffff');
    wash.addColorStop(0.31, night ? '#f4f4f227' : '#ffffff65');
    wash.addColorStop(0.51, ink + '20');
    wash.addColorStop(1, ink + '00');
    ctx.fillStyle = wash;
    ctx.globalAlpha = opacity * development;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.fillStyle = ink;
    dot(x, y, 16 + tilt * 3, 0.62 * development, 0.8);
    if (point) ping(x, y, wave / 0.72, attention, radius * 0.79);
    ping(x, y, wave / 1.28, development * 0.72, radius * 0.58);
    for (const [i, node] of nodes.entries()) {
      const u = node.offsetLeft,
        v = node.offsetTop;
      const trace = memory(node, s);
      if (trace > 0) dot(u, v, 14, trace * 0.66, 0.84);
      const distance = Math.hypot(x - u, y - v);
      const weight = clamp(1 - distance / (innerHeight * 0.32));
      const bend = (i % 2 ? 1 : -1) * (span * (0.38 + weight * 0.3)) + tilt * span * 0.65;
      const end = innerWidth - u;
      for (let j = -2; j <= 2; j++) {
        const flutter = j * (3 + 1.2 * cos(clock * 0.6 + i)) * (1 + Math.abs(tilt));
        curve(
          u,
          v,
          u + end * 0.28,
          v + flutter,
          u + end * 0.72,
          v + bend + flutter,
          innerWidth + 4,
          v + bend + flutter * 1.9,
          connections * (0.08 + 0.43 * weight + 0.06 * trace) * (j === 0 ? 1 : 0.52),
          0.77
        );
      }
      if (!i) continue;
      const prev = nodes[i - 1],
        a = prev.offsetLeft,
        b = prev.offsetTop;
      const gap = v - b;
      for (let j = -2; j <= 2; j++) {
        const curl = (2.7 + sin(clock * 0.69 + i) + 3 * Math.abs(tilt)) * j;
        curve(
          a,
          b,
          a + curl + tilt * 11,
          b + gap * 0.3,
          u - curl + tilt * 7,
          v - gap * 0.39,
          u,
          v,
          connections * (0.12 + 0.25 * weight + 0.06 * trace),
          j ? 0.69 : 0.98
        );
      }
    }
  }
  let clearToken, courseArticle, courseLevel, lastReplay;
  return function update(s) {
    const { connections, development, imprint } = s.settings;
    elapsed += s.dt;
    if (clearToken !== s.clearToken) {
      clearToken = s.clearToken;
      seen = new WeakMap();
    }
    const page =
      s.enabled && s.phase === 'read' && s.view === 'academics' && s.detail && connections ? s.surface : null;
    if (courseArticle !== page || (page && courseLevel !== connections)) {
      courseArticle?.style.removeProperty('--chapter-level');
      courseArticle?.classList.remove('chapter-terms');
      courseArticle = page;
      courseLevel = connections;
      page?.classList.add('chapter-terms');
      page?.style.setProperty('--chapter-level', String(courseLevel));
    }
    let next = null,
      name,
      render;
    if (s.enabled && (connections || development || imprint)) {
      if (s.phase === 'read' && s.view === 'academics') {
        if (!s.detail) {
          next = degrees;
          name = 'degrees';
          render = overview;
        } else if (s.surface?.contains(report) && inView(report.querySelector('.project-links'), s.surface)) {
          next = report;
          name = 'audit';
          render = auditTrail;
        }
      } else if (s.phase === 'read' && s.view === 'experience') {
        if (!s.detail) {
          next = practice;
          name = 'practice';
          render = overview;
        } else if (s.surface?.contains(lab) && inView(lab, s.surface)) {
          next = lab;
          name = 'lab';
          render = network;
        }
      } else if (s.phase === 'about' && s.view === 'about' && about.classList.contains('revealed')) {
        next = map;
        name = 'biography';
        render = biography;
      }
    }
    mount(next, name);
    if (!next || !prepare()) return;
    if (s.replay !== lastReplay) {
      lastReplay = s.replay;
      age = 0;
      wave = 0;
    }
    age += s.dt;
    wave += s.dt;
    clock += s.dt * (1 - s.quiet);
    opacity = ease(age / 0.38);
    render(s);
  };
};
