// Thin, damaged impressions behind the ink. The real headings stay in the DOM.
window.createEvidence = function createEvidence(canvas, sides) {
  'use strict';
  const c = canvas.getContext('2d');
  const { sin, cos, min, max, abs, hypot, exp, PI } = Math;
  const clamp = x => min(1, max(0, x));
  function fade(a, b, x) {
    const k = clamp((x - a) / (b - a));
    return k * k * (3 - 2 * k);
  }
  const panels = Object.fromEntries(sides.map(side => [side.name, side.panel]));
  const txt = el => el?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const one = (edge, selector) => txt(panels[edge]?.querySelector(selector));
  const projects = Array.from(panels.west?.querySelectorAll('.chapter-index strong') || [], txt);
  const measures = Array.from(panels.north?.querySelectorAll('.distance p') || [], p => [
    txt(p),
    parseFloat(txt(p.querySelector('strong'))),
  ]);
  const courses = Array.from(panels.east?.querySelectorAll('li code') || [])
    .filter(el => /^CIS 4/.test(txt(el)))
    .slice(0, 3)
    .map(el => [txt(el), txt(el.nextElementSibling)]);
  const timeline = ['banquet', 'operations'].map(id => {
    const a = 'article[aria-labelledby="resume"] a[href="#' + id + '"]';
    return [one('south', a + ' small'), one('south', a + ' strong')];
  });
  // These two isolated lines come directly from cases/survive-cooldown/cooldown.cpp.
  // Use a literal excerpt so the file-open build needs no fetch or network access.
  const code = ['bool ready(double now, double deadline) {', '    return !(now < deadline);', '}'];
  const W = 249,
    H = 66,
    ss = 2;
  let night = null,
    dpr = 1,
    w = 0,
    h = 0,
    prints = null,
    empty = true;
  function plate(draw) {
    const page = document.createElement('canvas');
    page.width = W * ss;
    page.height = H * ss;
    const g = page.getContext('2d');
    g.scale(ss, ss);
    g.strokeStyle = g.fillStyle = night ? '#fcfaf5' : '#0a0b0c';
    g.lineWidth = 0.8;
    const type = (word, x, y, size = 12, serif = false, align = 'left', limit = W - 10) => {
      if (!word) return;
      g.font = serif
        ? 'italic ' + size + 'px "Times New Roman",serif'
        : size + 'px Consolas,"Courier New",monospace';
      g.textAlign = align;
      g.fillText(word, x, y, limit);
    };
    const line = (x, y, a, b, k = 0.75) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(a, b);
      g.lineWidth = k;
      g.stroke();
    };
    const pt = (x, y, r = 1.8) => {
      g.beginPath();
      g.arc(x, y, r, 0, PI * 2);
      g.fill();
    };
    draw(type, line, pt);
    return page;
  }
  function plates() {
    return {
      west: [
        plate((type, line, pt) => {
          type(projects[0], 9, 29, 23, true);
          pt(69, 24, 1.4);
          type(projects[1], 80, 29, 23, true);
          pt(148, 24, 1.4);
          type(projects[2], 159, 29, 23, true);
          line(9, 39, W - 12, 39, 0.55);
          type(one('west', '.chapter-index small'), 9, 55, 11);
        }),
        plate((type, line) => {
          line(8, 8, 8, H - 8);
          line(4, 8, 12, 8);
          line(4, H - 8, 12, H - 8);
          code.forEach((word, i) => type(word, 17, 17 + i * 17, 11, false, 'left', W - 23));
        }),
      ],
      north: [
        plate((type, line, pt) => {
          if (measures.length < 2 || !measures[0][1]) return;
          measures.slice(0, 2).forEach(([label, d], i) => {
            const y = 9 + 27 * i,
              len = (222 * d) / measures[0][1];
            type(label, 12, y + 9, 12);
            line(12, y + 16, 12 + len, y + 16, 0.85);
            line(12, y + 12, 12, y + 20);
            pt(12 + len, y + 16);
            line(12 + len, y + 11, 12 + len, y + 21, 0.8);
          });
        }),
        plate((type, line, pt) => {
          const a = one('north', 'article[aria-labelledby="timing"] p.byline').split('·');
          type(a[0], 8, 24, 18, true);
          type(a[1], W - 10, 23, 12, false, 'right');
          const n = Math.min(100, parseInt(a[1], 10) || 0);
          for (let j = 0; j < n; j++) pt(9 + (j % 25) * 9.44, 34 + Math.floor(j / 25) * 7, 1.14);
          line(8, 29, W - 12, 29, 0.5);
        }),
      ],
      east: [
        plate((type, line) => {
          courses.forEach(([id, course], j) => {
            const y = j * 19 + 18;
            type(id, 9, y, 12);
            line(70, y - 9, 70, y + 2, 0.55);
            type(course, 80, y, 14, true, 'left', 163);
          });
        }),
        plate((type, line) => {
          type(one('east', '.chapter-index strong'), 8, 25, 17, true);
          line(8, 33, W - 11, 33, 0.5);
          type(one('east', 'article[aria-labelledby="coursework"] .byline'), 8, 51, 11);
        }),
      ],
      south: timeline.map(([date, name], i) =>
        plate((type, line, pt) => {
          const x = i ? 12 : W - 12;
          line(9, 33, W - 9, 33, 0.65);
          pt(x, 33, 2.8);
          line(x, 28, x, 38);
          type(date, x, 22, 13, false, i ? 'left' : 'right');
          type(name, x, 54, 18, true, i ? 'left' : 'right');
        })
      ),
    };
  }

  // Retain a coarse proof of each plate. Blend it into the sharp print before
  // refraction so only the ink softens, without a full-screen canvas filter.
  const coarse = new WeakMap();
  const blend = document.createElement('canvas');
  blend.width = W * ss;
  blend.height = H * ss;
  const mix = blend.getContext('2d');
  function unfocused(page, amt) {
    if (amt < 0.01) return page;
    let soft = coarse.get(page);
    if (!soft) {
      soft = document.createElement('canvas');
      soft.width = Math.round(W / 6);
      soft.height = Math.round(H / 6);
      const g = soft.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(page, 0, 0, soft.width, soft.height);
      coarse.set(page, soft);
    }
    mix.globalCompositeOperation = 'copy';
    mix.globalAlpha = 1 - amt;
    mix.drawImage(page, 0, 0);
    mix.globalCompositeOperation = 'lighter';
    mix.globalAlpha = amt;
    mix.drawImage(soft, 0, 0, blend.width, blend.height);
    return blend;
  }

  // A smooth pinching field bends the print around the pointer. Small, missing
  // strips separate as the area falls out of focus. No pixel readbacks or filters.
  function imprint(src, x, y, zoom, opacity, focus, phase, px, py, refraction) {
    if (opacity < 0.008) return;
    const d = 1 - focus;
    const local = exp(-((px - x) ** 2 + (py - y) ** 2) / (25000 * zoom * zoom));
    const lens = refraction * (local * 0.16 + focus * 0.075);
    const sx = clamp((px - x) / (W * zoom) + 0.5);
    const roll = (1.6 + 5.8 * d) * sin(phase * 0.56);
    const k = zoom * (1 + lens * 0.48);
    c.save();
    c.translate(x + roll * 0.54, y + roll * 0.68);
    c.rotate(0.012 * d * sin(phase));
    const f = position => {
      const dx = position / W - sx;
      return k * (position - W * 0.5 + W * lens * dx * exp(-12 * dx * dx));
    };
    const step = focus > 0.32 ? 4 : 6;
    for (let i = 0; i < W; i += step) {
      const len = min(step, W - i);
      const a = phase + i * 0.06,
        b = phase * 0.47 - i * 0.127;
      const repeat = sin(i * 6.423 + cos(i * 3.804));
      const wave = 0.47 + 0.29 * cos(a) + 0.12 * sin(b) + 0.24 * repeat;
      const faded = 1 - d * clamp(1.23 - wave);
      if (faded < 0.025) continue;
      const left = f(i),
        right = f(i + len);
      const h = k * H * (1 + 0.068 * d * sin(b));
      const curl = d * (6.4 * sin(a) + 3.3 * cos(b) + repeat * 2.6);
      const bend = refraction * local * (py - y) * exp(-13 * (i / W - sx) ** 2) * 0.072;
      const top = -h * 0.5 + curl - bend;
      c.globalAlpha = clamp(opacity * faded);
      c.drawImage(src, i * ss, 0, len * ss, H * ss, left, top, right - left + 0.38, h);
      if (d > 0.2 && repeat > 0.22) {
        c.globalAlpha = clamp(opacity * faded * 0.28);
        c.drawImage(
          src,
          i * ss,
          0,
          len * ss,
          H * ss,
          left - 2.8 * d,
          top + d * (4 + sin(b) * 4),
          right - left + 0.34,
          h * 0.94
        );
      }
    }
    c.restore();
  }
  function paint(s) {
    const detail = clamp(s.settings.detail);
    const next = min(devicePixelRatio || 1, 1.6, 2080 / max(s.w, s.h));
    if (w !== s.w || h !== s.h || dpr !== next) {
      dpr = next;
      w = s.w;
      h = s.h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      empty = true;
    }
    if (!empty) c.clearRect(0, 0, w + 1, h + 1);
    empty = true;
    const phase = s.phase;
    if (!detail || !w || !h || phase === 'read' || phase === 'about' || !s.headings?.length) return;
    const visibility =
      phase === 'turn' ? 1 - fade(0.14, 0.73, s.t) : phase === 'intro' ? fade(0.81, 0.995, s.t) : 1;
    if (visibility < 0.003) return;
    if (night !== s.dark || !prints) {
      night = s.dark;
      prints = plates();
    }
    const normal = min(1.32, max(0.75, min(w / 1230, h / 730)));
    const narrow = w < 760 || w / h <= 1;
    const px = (s.pointer.x + 1) * w * 0.5,
      py = (s.pointer.y + 1) * h * 0.5;
    const refraction = clamp(s.settings.refraction);
    const clock = s.time * (0.2 + 1.22 * s.settings.motion);
    const response = clamp(s.aim?.strength || 0);
    const live = phase === 'home' && !document.body.hasAttribute('data-preview');
    const falloff =
      live && s.hit && !document.body.classList.contains('paused')
        ? fade(0, 1, response) * clamp(s.settings.peripheral ?? 0)
        : 0;
    const eyeRadius = (s.eye?.r || 0) * 1.11;
    const gap = max(9, min(w, h) * 0.018);
    for (let j = 0; j < s.headings.length; j++) {
      const p = s.headings[j];
      if (!p || !prints[p.name]) continue;
      const lateral = p.name === 'west' || p.name === 'east';
      const selected = s.hit?.name === p.name;
      const keyboard = live && p.el?.matches(':focus-visible');
      const focus = keyboard ? 1 : selected ? response : 0;
      const away = selected || keyboard ? 0 : falloff;
      // Phone previews share a narrow strip. Leave it to the live selection;
      // the heading and its engraved arc already retain the visited bearing.
      const memory = !live || narrow ? 0 : s.memory?.find(a => a.name === p.name)?.strength || 0;
      if (narrow && focus < 0.045) continue;
      for (let n = 0; n < 2; n++) {
        let x,
          y,
          scale = normal;
        const sign = n === 0 ? 1 : -1;
        if (narrow) {
          if (n || h < 370) continue;
          const upper = p.name === 'north' || p.name === 'west';
          const vertical = s.headings.find(a => a?.name === (upper ? 'north' : 'south'));
          const marker = vertical && h > 540 ? max(22, h * 0.035) : 8;
          const topRoom = vertical
            ? abs(vertical.y - h * 0.5) - vertical.h * 0.5 - eyeRadius - 2 * gap - marker
            : 0;
          scale = min(0.92, (w - 26) / W, topRoom / H);
          x = w * 0.5 + (lateral ? (p.name === 'west' ? -1 : 1) * max(0, w * 0.5 - scale * W * 0.5 - 16) : 0);
          y = h * 0.5 + (upper ? -1 : 1) * (eyeRadius + gap + topRoom * 0.5);
        } else if (lateral) {
          const r = w * 0.5 - eyeRadius - gap;
          scale = min(normal, (r - w * 0.038) / W);
          const half = scale * W * 0.5;
          const axis = p.name === 'west' ? p.x : w - p.x;
          const offset = max(w * 0.028 + half, min(r - half, axis));
          x = p.name === 'west' ? offset : w - offset;
          y = p.y + sign * (p.h * 0.56 + gap + scale * H * 0.5);
        } else {
          const dir = -sign;
          const bound = h < 555 ? w * 0.15 : w * 0.206;
          const start = p.w * 0.5 + gap * 1.15 + (dir < 0 ? 28 : 5);
          scale = min(normal, (w * 0.5 - bound - start) / W);
          x = p.x + dir * (start + W * 0.5 * scale);
          y = max(H * scale * 0.5 + 5, min(h - H * scale * 0.5 - 5, p.y));
        }
        if (scale < 0.6 || y - H * scale * 0.5 < 0 || y + H * scale * 0.5 > h) continue;
        const near = exp(-((px - x) ** 2 + (py - y) ** 2) / (18600 * scale * scale));
        const seed = j * 2.438 + n * 3.33;
        const pulse = clamp(0.47 + 0.62 * sin(clock * 0.74 + seed) + 0.12 * cos(1.1 * clock + seed));
        const small = n === 1 && p.name !== 'south';
        const trace = n === 0 ? memory * (1 - focus) * (1 - away) : 0;
        const damage = clamp((focus * 0.9 + near * 0.3) * (small ? 0.7 : 1) + pulse * 0.055 + 0.56 * trace);
        const ambient = (0.035 + 0.16 * pulse * pulse) * detail * (small ? 0.58 : 1);
        const select = (focus * 0.7 + near * 0.13) * Math.pow(detail, 0.48) * (small ? 0.77 : 1);
        let opacity =
          visibility * ((1 - focus * 0.75) * ambient + select + trace * 0.24 * detail) * (1 - 0.91 * away);
        if (s.wave) opacity *= 1 - fade(-40, 54, s.wave.r - hypot(s.wave.x - x, s.wave.y - y));
        if (opacity < 0.009) continue;
        const src = unfocused(prints[p.name][n], away);
        imprint(src, x, y, scale, opacity, damage, clock + seed, px, py, refraction);
        empty = false;
      }
    }
  }
  return { paint };
};
