// A reading session shares the timebase, pause, reduced-motion state and
// measured eye position of Calibrate / Refraction. No independent RAF.
window.createSectionLife = function () {
  'use strict';
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const focusables =
    '.chapter-index a, #neurons button, button, a[href], summary, input, select, [tabindex="0"], figure';
  const weather = window.createReadingField(document.querySelector('#reading-field'));
  const traces = window.createTraces(),
    chapters = window.createChapters();
  const visited = new Map();
  // Change the response of the same eye, without changing the reading layout.
  const behavior = {
    software: { speed: 12, attention: 1, contraction: 36, pace: 1 },
    academics: { speed: 5, attention: 0.84, contraction: 20, pace: 0.69 },
    investigations: { speed: 15, attention: 1, contraction: 57, pace: 0.89 },
    experience: { speed: 7, attention: 0.66, contraction: 17, pace: 0.55 },
    about: { speed: 6, attention: 0.68, contraction: 12, pace: 0.52 },
  };
  let surface = null,
    target = null,
    previous = null,
    sample = null,
    previousRoute = '',
    lastChange = 0;
  let elapsed = 0,
    local = 0,
    entry = 0,
    quiet = 0,
    clearToken = 0,
    previousTop = 0,
    velocity = 0;
  let pending = true,
    hasContent = false,
    px = 0,
    py = 0,
    mouseX = null,
    mouseY = null,
    scrolling = false;
  let reaction = 0,
    focus = 0,
    focusX = 0,
    focusY = 0;
  let gaze = null,
    preview = null,
    replay = 0;
  const forced = matchMedia('(forced-colors:active)');
  function cancel() {
    if (sample && parent !== window)
      parent.postMessage({ channel: 'silver-motion', event: 'sample-end' }, '*');
    sample = null;
    preview = null;
  }
  function demo(key, side) {
    sample = { key, side, started: null };
    if (key === 'development' || key === 'connections') replay++;
    pending = true;
    target = null;
    previous = null;
    preview = null;
  }
  function forget() {
    visited.clear();
    clearToken++;
    previous = null;
  }
  function activeInput(e) {
    if (window.studies?.frozen || view === 'home') return;
    if (e.type === 'pointermove') {
      if (e.pointerType === 'touch' || (e.clientX === mouseX && e.clientY === mouseY)) return;
      mouseX = e.clientX;
      mouseY = e.clientY;
    }
    if (e.type !== 'focusin' || !sample) cancel();
    pending = true;
    target = e.target instanceof Element ? e.target : null;
    if (e.clientX != null) {
      px = (2 * e.clientX) / innerWidth - 1;
      py = (2 * e.clientY) / innerHeight - 1;
    }
  }
  for (const name of ['pointermove', 'pointerdown', 'focusin'])
    document.addEventListener(name, activeInput, { passive: true });
  document.addEventListener('focusout', e => {
    if (target === e.target) target = null;
  });
  document.addEventListener('pointerout', e => {
    if (!e.relatedTarget && !sample) {
      px = py = 0;
      target = null;
    }
  });
  document.addEventListener('keydown', () => {
    if (view !== 'home') {
      cancel();
      pending = true;
    }
  });
  document.addEventListener(
    'wheel',
    () => {
      if (view !== 'home') {
        cancel();
        pending = true;
      }
    },
    { passive: true }
  );
  document.getElementById('reading').addEventListener(
    'scroll',
    e => {
      if (e.target !== surface) return;
      scrolling = true;
      pending = true;
    },
    true
  );
  const inside = (node, r, about) =>
    node instanceof Element && (r.contains(node) || (about && node.closest('#neurons')));
  // The three types of surface share one protected text area. Use the
  // measured article (not its scroll height), including at large font sizes.
  function textBounds(r, about, article, w, h) {
    if (!r) return null;
    let parts;
    if (about) parts = [r.querySelector('header'), r.querySelector('.intro'), r.lastElementChild];
    else if (article) parts = [r];
    else parts = [r.querySelector('.intro'), r.querySelector(':scope > .chapter-index')];
    let l = w,
      t = h,
      b = 0,
      k = 0;
    for (const el of parts) {
      if (!el) continue;
      const z = el.getBoundingClientRect();
      if (z.width < 1 || z.height < 1) continue;
      l = Math.min(l, z.left);
      k = Math.max(k, z.right);
      t = Math.min(t, z.top);
      b = Math.max(b, z.bottom);
    }
    if (k <= l || b <= t) return null;
    if (about) {
      t = 0;
      b = h;
    }
    return { l, t, b, r: k };
  }
  function update(s) {
    const about = s.phase === 'about',
      read = s.phase === 'read',
      isContent = read || about;
    const r = about ? bio : read ? scrollSurface() : null;
    let cfg = s.settings;
    // Paused pages retain all real data, values, links and keyboard targets.
    const enabled = !body.classList.contains('paused') && !forced.matches;
    const route = r ? detail?.heading?.id || view : '';
    const changed = r !== surface || route !== previousRoute;
    const dt = s.still || changed ? 0 : Math.min(0.15, s.dt);
    if (changed) {
      previousRoute = route;
      surface = r;
      previous = null;
      velocity = 0;
      focus = reaction = 0;
      lastChange = local = quiet = entry = 0;
      pending = true;
      previousTop = r?.scrollTop || 0;
      if (sample?.started != null) cancel();
      if (!r) target = null;
    }
    if (!isContent || !r || !enabled) {
      if (hasContent || changed) {
        const off = {
          ...s,
          enabled: false,
          surface: r,
          phase: s.phase,
          view,
          detail,
          time: elapsed,
          dt: 0,
          quiet: 1,
          target: null,
          clearToken,
        };
        traces(off);
        chapters(off);
        weather.clear();
      }
      hasContent = false;
      gaze = null;
      return;
    }
    hasContent = true;
    local += dt;
    const top = r.scrollTop;
    if (changed || s.still) velocity = 0;
    else
      velocity = Math.max(
        -1,
        Math.min(1, velocity * Math.exp(-dt * 5) + (top - previousTop) / Math.max(65, s.h * 0.2))
      );
    previousTop = top;
    if (scrolling) {
      // Avoid retaining the anchor that just scrolled out from under the cursor.
      if (mouseX !== null && !target?.matches(':focus-visible'))
        target = document.elementFromPoint(mouseX, mouseY);
      scrolling = false;
    }
    let tx = px,
      ty = py;
    let element = inside(target, r, about) ? target : null;
    let demoTime = 0;
    if (sample && sample.side === view) {
      sample.started ??= local;
      demoTime = local - sample.started;
      // Replaying an effect inside a detail preserves the trial selection,
      // form values, scroll position and navigation stack.
      const links = (sample.links ??= Array.from(
        about
          ? document.querySelectorAll('#neurons button')
          : r.querySelectorAll(detail ? 'button,summary,select,a[href]' : '.chapter-index a')
      )
        .filter(a => {
          const b = a.getBoundingClientRect();
          return b.width && b.height && b.bottom > 36 && b.top < s.h - 30;
        })
        .slice(0, 6));
      if (demoTime > Math.max(5.5, links.length * 1.5 + 0.55)) {
        cancel();
        pending = true;
      } else {
        const i = sample.key === 'stillness' ? 0 : Math.floor(demoTime / 1.5);
        element = links[Math.min(i, links.length - 1)] || null;
        if (preview !== element) {
          preview = element;
          pending = true;
        }
        tx = Math.cos(demoTime * 1.4);
        ty = Math.sin(demoTime * 1.22);
        if (['parallax', 'margins'].includes(sample.key)) velocity = 0.8 * Math.sin(demoTime * 2.6);
        if (sample.key === 'sanctuary' || sample.key === 'margins') {
          const x = clamp((demoTime - 0.24) / 1.33),
            a = x * x * (3 - 2 * x);
          cfg = { ...cfg, [sample.key]: cfg[sample.key] * a };
        }
      }
    }
    const anchor = element?.closest(focusables);
    const selected = anchor && inside(anchor, r, about) ? anchor : null;
    const box = selected?.getBoundingClientRect();
    const hot = box && box.width && box.bottom > 0 && box.top < s.h ? selected : null;
    if (hot !== previous) {
      if (hot) {
        reaction = 1;
        pending = true;
      }
      previous = hot;
    }
    if (pending) {
      lastChange = local;
      pending = false;
    }
    const rest = clamp((local - lastChange - 0.46) / 1.9);
    const still = cfg.stillness * rest * rest * (3 - 2 * rest);
    quiet = mix(quiet, still, 1 - Math.exp(-dt * (still < quiet ? 12 : 5)));
    const profile = behavior[view];
    const drift = 1 - quiet;
    elapsed += dt * drift * profile.pace;
    // On returning from a detail, traces on the scale belong to their
    // original row, even after a resize. Do not retain pointer coordinates.
    if (cfg.imprint > 0 && hot?.matches('.chapter-index a') && reaction < 0.55) visited.set(hot, s.time);
    if (cfg.imprint === 0) visited.clear();
    const history = [];
    for (const [el, when] of visited) {
      const age = s.time - when;
      if (age > 32) {
        visited.delete(el);
        continue;
      }
      if (!detail && el !== hot && r.contains(el)) {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.bottom > 0 && b.top < s.h)
          history.push({
            x: b.left + b.width * 0.5,
            y: b.top + b.height * 0.5,
            alpha: cfg.imprint * (1 - age / 32),
          });
      }
    }
    if (hot) {
      const speed = focus < 0.02 ? 1 : 1 - Math.exp(-dt * profile.speed);
      focusX = mix(focusX, box.left + box.width * 0.5, speed);
      focusY = mix(focusY, box.top + box.height * 0.5, speed);
    }
    focus = mix(focus, hot ? 1 : 0, 1 - Math.exp(-dt * (hot ? profile.speed : 5)));
    reaction *= Math.exp(-dt * 3.18);
    const dx = focusX - s.eye.x,
      dy = focusY - s.eye.y;
    const norm = Math.max(Math.hypot(dx, dy), 1);
    const power = cfg.attention * focus * profile.attention;
    gaze = about
      ? null
      : {
          x: dx / norm,
          y: dy / norm,
          power,
          contraction: power * (18 + profile.contraction * reaction),
          quiet,
          pace: profile.pace,
        };
    const layer = about ? clamp((eye.diveProgress - 0.75) * 4) : 1;
    entry = clamp(entry + dt * 2.35);
    const state = {
      ...s,
      settings: cfg,
      view,
      detail,
      route,
      dt,
      enabled,
      surface: r,
      clearToken,
      replay,
      scroll: { top, velocity },
      quiet,
      time: elapsed,
      age: local,
      target: element,
      hot,
      history,
      attention: power,
      reaction,
      focus: { x: focusX, y: focusY, a: focus },
      offset: { x: tx, y: ty },
      bounds: textBounds(r, about, detail, s.w, s.h),
      sample: sample?.key,
      entry: entry * entry * (3 - 2 * entry) * layer,
    };
    weather.draw(state);
    traces(state);
    chapters(state);
  }
  return {
    update,
    demo,
    cancel,
    forget,
    get gaze() {
      return gaze;
    },
    get sampling() {
      return !!sample;
    },
    get active() {
      return (
        hasContent && (sample || pending || quiet < 0.68 || reaction > 0.02 || Math.abs(velocity) > 0.01)
      );
    },
  };
};
