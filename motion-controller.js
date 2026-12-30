// A single clock runs on the portfolio's own RAF, using the original eye and hit targets.
(() => {
  'use strict';
  const stage = document.getElementById('motion-field');
  const context = stage.getContext('2d');
  const root = document.documentElement;
  const args = new URLSearchParams(location.search);
  const opening = 'calibrate',
    effect = 'refract';
  const directions = sides.map(s => s.panel.id);
  const clamp = t => Math.min(1, Math.max(0, t));
  const ease = t => ((t = clamp(t)), t * t * (3 - 2 * t));
  const getSide = id => sides.find(s => s.panel.id === id);
  const dark = () => root.dataset.silver === 'dark';
  const rect = el => {
    const b = el.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  };
  const irisBounds = () => {
    const b = rect(camera);
    return { x: b.x + b.w * 0.5, y: b.y + b.h * 0.5, r: Math.min(b.w, b.h) * 0.48 };
  };
  const announce = (event, data = {}) => {
    if (parent !== window) parent.postMessage({ channel: 'silver-motion', event, ...data }, '*');
  };
  let active = null,
    rate = 1,
    frozen = false,
    ignored = false,
    size = 1;
  const settings = {};
  const preset = 'extreme';
  let profile = Optics.profileFor(args.get('opening'));
  function configure(values) {
    const data = { ...Optics.locked, ...Optics.validate(values, profile) };
    for (const [key, value] of Object.entries(data)) settings[key] = value / 100;
    root.dataset.intensity = preset;
    root.style.setProperty('--engraving', String(0.28 + settings.detail * 0.72));
    root.style.setProperty('--legend-alpha', String(0.16 + settings.detail * 0.76));
  }
  configure(window.Optics.fromURL(args));
  const budget = createMotionBudget();
  const discovery = createDiscovery();
  const readingFX = window.createReadingEffects(settings);
  const sections = window.createSectionLife();
  let dive = null;
  let last = 0,
    pose = null,
    userSide = 'software',
    lastEdge = '',
    lightTime = 0,
    exposure = 0;
  let lastNotify = 0,
    stats = { pupil: 191, x: 0, y: 0 },
    sceneClock = 0,
    snap = false;
  const atmosphere = window.createAtmosphere(
    document.getElementById('atmosphere'),
    document.getElementById('veil')
  );
  const evidenceLayer = window.createEvidence(document.getElementById('evidence-field'), sides);
  const trail = [];
  let travel = 0,
    previousX = 0,
    previousY = 0;
  const compass = window.createCompass(document.getElementById('instruments'));
  const pointer = { x: 0, y: 0 },
    goal = { x: 0, y: 0 };
  let lastAmbient = -100,
    readSince = 0,
    calm = 0,
    previousView = '';
  let aim = { x: 0, y: 0, strength: 0 },
    hit = null,
    desired = 0,
    armed = '';
  const historyOfFocus = new Map();
  let lastSmoke = -Infinity;
  function field(iris, wave = null, progress = null, force = false, titleSpot = null) {
    const phase = active?.type || (view === 'home' ? 'home' : view === 'about' ? 'about' : 'read');
    const t = progress ?? (phase === 'read' ? 1 : 0);
    if (wake.pending() && phase === 'home' && !body.classList.contains('paused')) return;
    if (
      !active &&
      !dive &&
      !force &&
      sceneClock - lastAmbient <
        (phase === 'home' || readingFX.active || sections.active ? 0.032 : calm > 0.7 ? 0.098 : 0.047)
    )
      return;
    if (previousView !== phase) {
      if (phase === 'read') readSince = sceneClock;
      if (phase === 'home' || phase === 'intro') compass.layout();
      previousView = phase;
    }
    const dt = Math.max(0, sceneClock - lastAmbient);
    const step = 1 - Math.exp(-dt * (5 + 8 * settings.response));
    lastAmbient = sceneClock;
    pointer.x += (goal.x - pointer.x) * step;
    pointer.y += (goal.y - pointer.y) * step;
    const atHome = (phase === 'home' || pose?.interactive) && !body.hasAttribute('data-preview');
    if (atHome && lastEdge) {
      const next = compass.point(lastEdge);
      if (next?.name !== hit?.name) aim.strength = 0;
      hit = next;
    }
    const opacity = atHome && lastEdge ? desired : 0;
    if (hit) {
      aim.x = hit.x;
      aim.y = hit.y;
    }
    const squeeze = opacity < aim.strength ? 1 - Math.exp(-dt * 3.5) : step;
    aim.strength += (opacity - aim.strength) * squeeze;
    if (Math.abs(aim.strength - opacity) < 0.01) aim.strength = opacity;
    const x = (pointer.x + 1) * innerWidth * 0.5,
      y = (pointer.y + 1) * innerHeight * 0.5;
    if (atHome && Math.hypot(x - previousX, y - previousY) > 15 && settings.refraction > 0) {
      if (travel) trail.push({ x: previousX, y: previousY, when: sceneClock, strength: 0 });
      previousX = x;
      previousY = y;
      travel++;
      if (trail.length > 8) trail.shift();
    }
    if (!atHome) {
      trail.length = 0;
      travel = 0;
    }
    while (trail.length && sceneClock - trail[0].when > 0.8) trail.shift();
    for (const a of trail) a.strength = 0.36 * settings.refraction * (1 - (sceneClock - a.when) / 0.8);
    if (aim.strength < 0.003 && !opacity) {
      aim.strength = 0;
      hit = null;
    }
    const memory = [];
    for (const [edge, when] of historyOfFocus) {
      const strength = clamp(1 - (sceneClock - when) / 42);
      if (strength <= 0) {
        historyOfFocus.delete(edge);
        continue;
      }
      const pt = compass.point(edge);
      if (pt && settings.memory > 0)
        memory.push({ name: edge, x: pt.x, y: pt.y, strength: strength * settings.memory });
    }
    // Never change focus or the hit map for a suggestion. It is a local
    // opening in the smoke, using the same shape as a visited bearing.
    const hint = discovery.read(phase === 'home' && !lastEdge && !frozen && !learned && canGuide(), compass);
    if (hint) memory.push({ x: hint.x, y: hint.y, strength: hint.clear });
    const quiet = body.classList.contains('reading') || !!detail;
    calm +=
      (phase === 'about' || (phase === 'read' && (quiet || sceneClock - readSince > 1.5))
        ? 1 - calm
        : -calm) *
      step *
      0.27;
    const paused = body.classList.contains('paused');
    const still = frozen || paused;
    const revealAll = paused && phase === 'home' ? 1 : 0;
    const scroll = readingFX.update(sceneClock, phase, paused);
    const advect =
      force ||
      still ||
      !!dive ||
      phase !== 'home' ||
      lastSmoke > sceneClock ||
      (sceneClock - lastSmoke) * 1000 >= budget.current.interval - 1;
    const state = {
      advect,
      // Navigation updates view immediately, but the smoke must follow
      // the actual pupil in either direction, including a scrubbed dive.
      diveProgress: dive ? eye.diveProgress : phase === 'about' ? 1 : 0,
      engaged: pose?.interactive,
      cues: pose?.cues,
      smokeTime: pose?.smokeTime,
      scroll,
      dt,
      w: innerWidth,
      h: innerHeight,
      dark: dark(),
      time: sceneClock,
      phase,
      t,
      eye: iris || irisBounds(),
      wave,
      aim,
      pointer,
      memory,
      calm,
      still,
      stats,
      hit,
      settings,
      hint,
      quality: budget.current.quality,
      revealAll,
      headings: compass.all(),
      trail,
      titleSpot,
    };
    evidenceLayer.paint(state);
    // Refraction can move over the last smoke sample on a slow display.
    atmosphere.paint(state);
    if (advect) lastSmoke = sceneClock;
    if (wake.pending() && phase !== 'intro') wake.reveal();
    compass.paint(state);
    sections.update(state);
  }
  function makeDraw(a) {
    return a.type === 'intro'
      ? Calibrate.createOpening(camera, settings)
      : window.createTurn(context, innerWidth, innerHeight, dark(), a.item.panel.id, a.layout, settings);
  }
  const signal = id => {
    body.dataset.studyAim = id || '';
  };
  function fit() {
    size = Math.min(devicePixelRatio || 1, 1.8, 2048 / Math.max(innerWidth, innerHeight));
    stage.width = Math.round(innerWidth * size);
    stage.height = Math.round(innerHeight * size);
    context.setTransform(size, 0, 0, size, 0, 0);
  }
  function clear() {
    context.clearRect(0, 0, innerWidth + 1, innerHeight + 1);
  }
  function finish(report = true) {
    if (!active) return;
    const prev = active;
    if (prev.reverse && prev.item) historyOfFocus.set(prev.item.name, sceneClock);
    lastSmoke = -Infinity;
    active = null;
    pose = null;
    if (prev.type === 'intro') {
      body.classList.remove('opening-eye', 'opening-name', 'opening-menu', 'opening-ready');
    }
    discovery.reset();
    clear();
    stage.hidden = true;
    delete body.dataset.study;
    delete body.dataset.studyEffect;
    delete body.dataset.travelling;
    scene.style.removeProperty('background-color');
    for (const prop of ['transform', 'opacity', 'filter', 'translate', 'scale'])
      camera.style.removeProperty(prop);
    for (const prop of [
      '--extras',
      '--name-in',
      '--chrome-in',
      '--panel-a',
      '--title-a',
      '--type-blur',
      '--handoff',
    ])
      body.style.removeProperty(prop);
    if (prev.item) {
      prev.item.panel.classList.remove('study-surface');
      eye.motion(prev.reverse ? 0 : prev.item.x, prev.reverse ? 0 : prev.item.y, 0, 0);
      // showView already centered the eye as the return began. Doing it
      // again discards the latest pointer and postpones the next glance.
      if (prev.reverse) {
        if (prev.cursor && report) handoff(prev.cursor);
      } else {
        eye.look(prev.item.x * 0.6, prev.item.y * 0.6);
        if (view === prev.item.panel.id) cue('turn');
      }
    } else if (prev.cursor && report) handoff(prev.cursor);
    else eye.look(0, 0);
    if (report) field(null, null, null, true);
    if (report)
      announce('ended', {
        type: prev.type,
        kind: prev.kind,
        side: prev.item?.panel.id,
        reverse: !!prev.reverse,
      });
    waitForIdle();
  }
  function settleHome() {
    sections.cancel();
    dive = null;
    readingFX.stop();
    finish(false);
    ignored = true;
    endHint();
    showHelp(false);
    cancelSettle();
    landTitle();
    release(false);
    restore();
    if (view !== 'home' || location.hash) {
      history.replaceState({ depth: 0 }, '', location.href.split('#')[0]);
      showView();
    }
    panorama.stop();
    eye.settle();
    aim.strength = 0;
    hit = null;
    calm = 0;
    for (const item of sides) item.panel.classList.remove('study-settled', 'study-surface');
    camera.style.removeProperty('translate');
    lastEdge = '';
    signal('');
    eye.preview(0, 0);
    ignored = false;
  }
  function capture(old, entry, next, newEntry) {
    if (ignored) return;
    if (frozen) freeze(false);
    if (active) finish(false);
    dive = null;
    readingFX.stop();
    if (body.classList.contains('paused') || document.hidden || !old || entry || newEntry) return;
    if ((old === 'home' && next === 'about') || (old === 'about' && next === 'home')) {
      const reverse = next === 'home';
      dive = { type: 'dive', kind: 'immersion', reverse, duration: reverse ? 943 : 1515 };
      lastNotify = 0;
      announce('start', dive);
      return;
    }
    const incoming = old === 'home' && getSide(next);
    const outgoing = next === 'home' && getSide(old);
    if (!incoming && !outgoing) return;
    const item = incoming || outgoing;
    if (outgoing) historyOfFocus.set(item.name, sceneClock);
    return {
      type: 'turn',
      item,
      kind: effect,
      reverse: !!outgoing,
      fromGaze: eye.readPose(),
      from: new DOMMatrixReadOnly(getComputedStyle(camera).transform).toFloat64Array(),
    };
  }
  function measure(item) {
    const heading = item.heading;
    const computed = getComputedStyle(heading);
    const b = rect(heading),
      fontSize = parseFloat(computed.fontSize);
    const range = document.createRange();
    range.selectNodeContents(heading);
    const textBox = range.getBoundingClientRect();
    b.w = textBox.width;
    const clip = rect(item.panel);
    const rowEls = Array.from(item.panel.querySelectorAll('.chapter-index a'));
    const allRows = rowEls.map(el => ({ ...rect(el), el }));
    if (textBox.width) b.x = textBox.x;
    return {
      origin: compass.point(item.name)?.origin,
      heading: {
        ...b,
        h: parseFloat(computed.lineHeight),
        text: heading.textContent,
        size: fontSize,
        spacing: parseFloat(computed.letterSpacing) || 0,
      },
      allRows,
      clip,
      eye: irisBounds(),
    };
  }
  function start(a) {
    active = a;
    last = performance.now();
    a.awaitingFrame = a.type === 'intro';
    lastNotify = 0;
    a.elapsed = 0;
    stage.hidden = false;
    if (
      !stage.width ||
      Math.abs(innerWidth * size - stage.width) > 1 ||
      Math.abs(innerHeight * size - stage.height) > 1
    )
      fit();
    cancelIdle();
    lastEdge = '';
    desired = 0;
    armed = '';
    signal('');
    if (a.item) body.dataset.travelling = a.item.name;
    body.dataset.study = a.type;
    body.dataset.studyEffect = a.kind;
    announce('start', {
      type: a.type,
      kind: a.kind,
      side: a.item?.panel.id,
      reverse: !!a.reverse,
      profile,
      duration: a.ms,
      revisit: !!a.revisit,
    });
  }
  function begin(a) {
    if (!window.createTurn) return;
    panorama.stop();
    const item = a.item;
    userSide = item.panel.id;
    a.to = new DOMMatrixReadOnly(getComputedStyle(camera).transform).toFloat64Array();
    a.matrix = new Float64Array(16);
    a.w = innerWidth;
    a.h = innerHeight;
    a.ms = a.reverse ? 1280 : 1600;
    start(a);
    item.panel.classList.add('study-surface', 'study-settled');
    a.layout = measure(item);
    a.draw = makeDraw(a);
    paint(0);
  }
  function cursorAt(event) {
    return { x: clamp(event.clientX / innerWidth) * 2 - 1, y: clamp(event.clientY / innerHeight) * 2 - 1 };
  }
  function handoff(cursor) {
    const { x, y } = cursor;
    const target = document.elementFromPoint(((x + 1) * innerWidth) / 2, ((y + 1) * innerHeight) / 2) || body;
    eye.look(x, y, !!target.closest('a,button,summary'), target === enter);
    attend(x, y, target);
  }
  function intro(revisit = false) {
    settleHome();
    eye.refresh();
    const cursor = initialGaze ? cursorAt(initialGaze) : null;
    initialGaze = null;
    const a = { type: 'intro', kind: opening, revisit, cursor, ms: Calibrate.duration(settings, revisit) };
    start(a);
    compass.layout();
    a.draw = makeDraw(a);
    // This first complete draw can allocate and upload several large surfaces.
    // The playback clock starts on a subsequent frame, after the draw returns.
    paint(0);
    wake.reveal(true);
  }
  function resolveRows(a, k, f) {
    // The optical edge first exposes the entry name. Its description and
    // fine print resolve behind it. All three sample the same reversible clock.
    const band = Math.max(42, Math.min(innerWidth, innerHeight) * 0.145);
    const wave = f.wave,
      n = a.layout.allRows.length;
    a.layout.allRows.forEach(({ el, x, y, w, h }, i) => {
      const d = wave ? wave.r - Math.hypot(wave.x - x - w * 0.5, wave.y - y - h * 0.3) : -band;
      const order = a.item.y > 0 ? n - 1 - i : i;
      const strike = 0.56 + 0.038 * order;
      const crossing = ease((d + band * 0.56) / (band * 1.35));
      const front = Math.max(ease((k - strike) / 0.166) * crossing, ease((k - strike - 0.058) / 0.163));
      const text = ease((k - strike - 0.052) / 0.168);
      const notes = ease((k - strike - 0.095) / 0.166);
      const offset = (1 - front) * (5 + 10 * settings.refraction);
      const release = a.reverse ? 1 - ease((1 - k - 0.022 * i) / 0.245) : 1;
      el.style.setProperty('--reveal-row', (front * release).toFixed(3));
      el.style.setProperty('--row-copy', text.toFixed(3));
      el.style.setProperty('--row-tag', notes.toFixed(3));
      el.style.setProperty('--row-soft', ((1 - front) * (1.5 + 3.8 * settings.refraction)).toFixed(2) + 'px');
      el.style.setProperty('--row-x', (-a.item.x * offset).toFixed(2) + 'px');
      el.style.setProperty('--row-y', (-a.item.y * offset).toFixed(2) + 'px');
    });
  }
  function paintOpening(a, t) {
    const p = a.draw(t, a.ms, a.cursor, a.revisit);
    const change = !!pose?.interactive !== p.interactive;
    pose = p;
    body.classList.toggle('opening-eye', p.eyeReady);
    body.classList.toggle('opening-name', p.nameIn > 0.04);
    body.classList.toggle('opening-menu', p.chromeIn > 0.04);
    body.classList.toggle('opening-ready', p.interactive);
    if (change && p.interactive && a.cursor && !frozen) handoff(a.cursor);
    camera.style.transform = 'none';
    camera.style.opacity = String(p.opacity);
    body.style.setProperty('--extras', p.scaleIn);
    body.style.setProperty('--name-in', p.nameIn);
    body.style.setProperty('--chrome-in', p.chromeIn);

    field(p.iris, null, t);
  }

  function paintTurn(a, t) {
    // Let the ink take the text first, then return the eye. A reverse
    // turn has its own gaze and pupil response instead of a backwards click.
    const k = a.reverse ? 1 - t : t;
    pose = a.reverse
      ? a.draw.returnPose(t, a.item, a.fromGaze, a.cursor)
      : a.draw.pose(k, a.item, a.fromGaze);
    const q = pose.travel,
      amount = a.reverse ? 1 - q : q;
    for (let j = 0; j < 16; j++) a.matrix[j] = a.from[j] + amount * (a.to[j] - a.from[j]);
    camera.style.transform = 'matrix3d(' + a.matrix.join(',') + ')';
    const item = a.item;
    eye.motion(q * item.x, q * item.y, 0, 0);
    const iris = irisBounds();
    const f = a.draw(k, iris) || {};
    field(iris, f.wave, k, false, f.focus);
    resolveRows(a, k, f);
    body.style.setProperty('--title-a', f.title ?? ease((k - 0.5) / 0.29));
    const retreat = a.reverse ? 1 - ease(t / 0.255) : 1;
    body.style.setProperty('--panel-a', (f.copy ?? ease((k - 0.6) / 0.38)) * retreat);
    body.style.setProperty('--type-blur', Math.max(0, f.blur || 0) + 'px');
    body.style.setProperty('--extras', 1 - ease(k / 0.14));
    body.style.setProperty('--handoff', ease((k - 0.26) / 0.46));
  }

  function paint(t) {
    if (!active) return;
    if (active.type === 'intro') {
      paintOpening(active, t);
      return;
    }
    clear();
    context.save();
    paintTurn(active, t);
    context.restore();
  }
  function render(now, reading) {
    stats = reading;
    if (wake.pending() && !active && view === 'home') return;
    if (active?.awaitingFrame) {
      if (now < last) return;
      active.awaitingFrame = false;
      last = now;
      return;
    }
    const elapsed = Math.max(0, now - last);
    last = Math.max(last, now);
    if (
      !frozen &&
      !body.classList.contains('paused') &&
      (active?.type === 'intro' || (!active && view === 'home'))
    ) {
      budget.sample(elapsed, !active);
    }
    const delta = Math.min(elapsed, 100) * rate;
    sceneClock += delta * 0.001;
    if (lightTime > 0) {
      lightTime = Math.max(0, lightTime - delta);
      const wave = Math.sin(Math.PI * (1 - lightTime / 950));
      exposure = (dark() ? 48 : -44) * wave;
      root.style.setProperty('--exposure', String((dark() ? 0.17 : 0.3) * wave ** 3));
    }
    // About has its own reversible eye animation. Observe that progress
    // rather than driving another timer which could drift out of sync.
    if (dive) {
      const progress = dive.reverse ? 1 - eye.diveProgress : eye.diveProgress;
      if (now - lastNotify > 45 || progress >= 1) {
        announce('time', { progress });
        lastNotify = now;
      }
      if (progress >= 1) {
        const prev = dive;
        dive = null;
        announce('ended', prev);
      }
    }
    if (!active) {
      field();
      return;
    }
    const a = active;
    // Only the simulation needs a bounded step. Keep the transition on time
    // when a slow frame exceeds 100 ms. Pause and visibility changes reset last.
    a.elapsed += elapsed * rate;
    const u = clamp(a.elapsed / a.ms);
    // The settled view draws its own atmosphere in finish(). Skip the
    // terminal turn frame, which would paint the same two canvases twice.
    if (u < 1 || a.type === 'intro') paint(u);
    if (now - lastNotify > 55 || u >= 1) {
      announce('time', { progress: u });
      lastNotify = now;
    }
    if (u >= 1) finish();
  }
  function freeze(state) {
    if (frozen === state) return;
    budget.reset();
    frozen = state;
    body.classList.toggle('study-hold', frozen);
    last = performance.now();
    eye.refresh();
    announce('frozen', { value: frozen });
  }
  function attend(x, y, target) {
    if (frozen || (active && !pose?.interactive)) return;
    const id = target.closest('[data-edge]')?.dataset.edge;
    goal.x = x;
    goal.y = y;
    if (target.closest('footer')) {
      lastEdge = '';
      signal('');
      eye.preview(0, 0);
      return;
    }
    const r = Math.max(Math.abs(x), Math.abs(y));
    const side = id
      ? sides.find(s => s.name === id)
      : r > 0.29 && !target.closest('#enter')
        ? direction(x, y)
        : null;
    const edge = side?.name || '';
    const p = compass.point(edge);
    let proximity = 0;
    if (p) {
      const dx = Math.max(0, Math.abs(((x + 1) * innerWidth) / 2 - p.x) - p.w * 0.45);
      const dy = Math.max(0, Math.abs(((y + 1) * innerHeight) / 2 - p.y) - p.h * 0.45);
      const near = 1 - ease(Math.hypot(dx, dy) / Math.max(130, Math.min(innerWidth, innerHeight) * 0.5));
      const align = Math.abs((side.x ? y : x) / (r || 1));
      proximity = id ? 1 : Math.max(near, ease((r - 0.26) / 0.58) * (0.99 - 0.58 * align));
    }
    desired = proximity;
    if (lastEdge !== edge) {
      lastEdge = edge;
      signal(edge);
    }
    eye.preview(side?.x || 0, side?.y || 0, desired);
  }
  function redraw() {
    if (active) {
      const a = active;
      if (a.item) a.layout = measure(a.item);
      else compass.layout();
      a.draw = makeDraw(a);
      paint(a.elapsed / a.ms);
    } else {
      compass.layout();
      field(null, null, null, true);
    }
    eye.refresh();
  }
  function theme() {
    if (!body.classList.contains('paused')) lightTime = 950;
    redraw();
    announce('theme', { dark: dark() });
  }
  function play(m) {
    if (!m || typeof m !== 'object') return;
    if (['home', 'skip', 'return', 'turn', 'about', 'seek'].includes(m.type)) wake.reveal();
    if (m.type === 'freeze') return freeze(!!m.value);
    if (m.type === 'speed') {
      rate = m.value === 0.5 ? 0.5 : 1;
      return;
    }
    if (m.type === 'settings') {
      if (m.profile) profile = Optics.profileFor(m.profile);
      configure(m.values);
      if (active?.type === 'intro') {
        const progress = active.elapsed / active.ms;
        active.ms = Calibrate.duration(settings, active.revisit);
        active.elapsed = progress * active.ms;
      }
      if (wake.pending() && !active) return;
      if (active) paint(active.elapsed / active.ms);
      else field(null, null, null, true);
      if (frozen || body.classList.contains('paused')) eye.refresh();
      return;
    }
    if (m.type === 'forget') {
      historyOfFocus.clear();
      sections.forget();
      field(null, null, null, true);
      return;
    }
    if (m.type === 'demo' && window.Optics.keys.includes(m.key)) {
      freeze(false);
      if (body.classList.contains('paused')) pause(false);
      const side = getSide(m.side) ? m.side : userSide;
      // Preview a real row or map node. Never activate a link on the visitor's behalf.
      if (Object.hasOwn(window.Optics.sections, m.key)) {
        readingFX.stop();
        const dest = !active && view !== 'home' ? view : side;
        if (view !== dest || active) play({ type: 'turn', side: dest });
        sections.demo(m.key, dest);
        return;
      }
      sections.cancel();
      if (m.key === 'immersion') {
        play({ type: 'about' });
        return;
      }
      if (m.key === 'peripheral' || m.key === 'micro') {
        settleHome();
        redraw();
        if (m.key === 'peripheral') play({ type: 'focus', side });
        return;
      }
      if (m.key === 'memory') {
        if (!getSide(view) || active || detail || view !== side) {
          play({ type: 'turn', side });
          finish(false);
        }
        play({ type: 'return' });
        return;
      }
      if (view !== side || active || detail) play({ type: 'turn', side });
      readingFX.start(m.key);
      return;
    }
    if (m.type === 'seek' && dive && Number.isFinite(m.value)) {
      freeze(true);
      const u = clamp(m.value);
      eye.seekDive(dive.reverse ? 1 - u : u);
      field(null, null, null, true);
      announce('time', { progress: u });
      return;
    }
    if (m.type === 'focus' && getSide(m.side) && !active && view === 'home') {
      const item = getSide(m.side),
        point = compass.point(item.name);
      if (point) {
        attend(item.x, item.y, point.el);
        eye.look(item.x, item.y, true);
      }
      return;
    }
    if (m.type === 'seek' && active && Number.isFinite(m.value)) {
      freeze(true);
      const a = active;
      a.elapsed = a.ms * clamp(m.value);
      snap = true;
      paint(a.elapsed / a.ms);
      eye.refresh();
      snap = false;
      if (a.type === 'intro') {
        stats = eye.readPose();
        paint(a.elapsed / a.ms);
      }
      announce('time', { progress: a.elapsed / a.ms });
      return;
    }
    if (m.type === 'config') {
      if (directions.includes(m.side)) userSide = m.side;
      return;
    }
    if (m.type === 'theme') {
      if (m.dark !== dark()) {
        document.getElementById('silver-mode').click();
      }
      return;
    }
    freeze(false);
    if (m.type === 'skip') {
      if (dive) {
        const prev = dive;
        dive = null;
        eye.seekDive(prev.reverse ? 0 : 1);
        field(null, null, null, true);
        announce('ended', prev);
      }
      finish();
      eye.refresh();
      return;
    }
    if (m.type === 'home') {
      settleHome();
      redraw();
      announce('ended', { type: 'home' });
      return;
    }
    if (m.type === 'return') {
      if (view === 'about' && !active) {
        history.replaceState({ depth: 0 }, '', location.href.split('#')[0]);
        showView();
        if (!dive) announce('ended', { type: 'home' });
        return;
      }
      if (getSide(view) && !detail) {
        finish(false);
        history.replaceState({ depth: 0 }, '', location.href.split('#')[0]);
        showView();
      } else {
        settleHome();
        eye.refresh();
        announce('ended', { type: 'home' });
      }
      return;
    }
    if (!['intro', 'turn', 'about'].includes(m.type)) return;
    sections.cancel();
    if (body.classList.contains('paused')) pause(false);
    if (m.type === 'intro') {
      if (m.profile && profile !== Optics.profileFor(m.profile)) {
        profile = Optics.profileFor(m.profile);
        configure(m.values);
      }
      intro(!!m.revisit);
      return;
    }
    if (m.type === 'turn') {
      if (directions.includes(m.side)) userSide = m.side;
      if (view !== 'home' || active || preview) settleHome();
      eye.refresh();
      const id = userSide;
      getSide(id).panel.scrollTop = 0;
      history.replaceState({ depth: 0 }, '', '#' + id);
      showView();
      return;
    }
    if (m.type === 'about') {
      settleHome();
      eye.refresh();
      history.replaceState({ depth: 0 }, '', '#about');
      showView();
    }
  }
  window.studies = {
    play,
    render,
    attend,
    begin,
    capture,
    get frozen() {
      return frozen;
    },
    get rate() {
      return rate;
    },
    get exposure() {
      return exposure;
    },
    get pose() {
      return pose;
    },
    get busy() {
      return !!active || !!dive;
    },
    get immersion() {
      return settings.immersion;
    },
    get micro() {
      return settings.micro;
    },
    get snap() {
      return snap;
    },
    get direct() {
      return true;
    },
    get codeWeight() {
      return settings.detail * 0.99;
    },
    get readingGaze() {
      return sections.gaze;
    },
    get quality() {
      return budget.current.quality;
    },
    get attention() {
      return aim.strength;
    },
    get response() {
      return settings.response;
    },
    get controls() {
      return { ...settings };
    },
    get profile() {
      return profile;
    },
    get intensity() {
      return preset;
    },
  };
  fit();
  root.dataset.tone = 'balanced';
  compass.layout();
  document.addEventListener(
    'pointermove',
    e => {
      if (frozen || e.pointerType === 'touch') return;
      if (active?.type === 'intro' || active?.reverse) {
        active.cursor = cursorAt(e);
        if (active.type === 'intro' && pose?.interactive) handoff(active.cursor);
        return;
      }
      if (active) return;
      goal.x = (e.clientX * 2) / innerWidth - 1;
      goal.y = (e.clientY * 2) / innerHeight - 1;
      if (e.target.closest('footer') && lastEdge) attend(0, 0, body);
    },
    { passive: true }
  );
  document.addEventListener('focusin', e => {
    const id = e.target.dataset.edge;
    const item = id && sides.find(s => s.name === id);
    if (item && view === 'home' && !active) {
      attend(item.x, item.y, e.target);
      eye.look(item.x, item.y, true);
    }
  });
  const announceReady = () =>
    announce('ready', { dark: dark(), reduced: reduced.matches, preset, profile, view });
  window.addEventListener('message', e => {
    if (e.source !== parent || e.data?.channel !== 'motion-player') return;
    play(e.data);
  });
  window.addEventListener('pagehide', () => announce('leave'));
  window.addEventListener('pageshow', e => {
    if (e.persisted) announceReady();
  });
  window.addEventListener('resize', () => {
    fit();
    trail.length = 0;
    travel = 0;
    const a = active;
    if (!a) {
      redraw();
      return;
    }
    if (a.type === 'intro') {
      compass.layout();
      a.draw = makeDraw(a);
    } else {
      camera.style.removeProperty('transform');
      const target = new DOMMatrixReadOnly(getComputedStyle(camera).transform).toFloat64Array();
      a.to = target;
      a.from[12] *= innerWidth / a.w;
      a.from[13] *= innerHeight / a.h;
      a.w = innerWidth;
      a.h = innerHeight;
      a.layout = measure(a.item);
      a.draw = makeDraw(a);
    }
    paint(a.elapsed / a.ms);
  });
  // With motion paused there is no next frame to clear the previous view's smoke.
  new MutationObserver(() => {
    if (body.classList.contains('paused')) field(null, null, null, true);
  }).observe(body, { attributes: true, attributeFilter: ['class', 'data-view', 'data-detail'] });
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    budget.reset();
    discovery.reset();
  });
  window.addEventListener('blur', () => {
    if (active) active.cursor = null;
    if (!frozen && !active && view === 'home') {
      attend(0, 0, body);
      eye.look(0, 0);
    }
  });
  document.addEventListener('focusout', e => {
    if (e.target.dataset?.edge && !active && !frozen) attend(0, 0, body);
  });
  // On touch the first intentional tap focuses a concealed heading. A second tap enters.
  let firstContact = false;
  window.addEventListener(
    'pointerdown',
    e => {
      firstContact = false;
      // A skip owns only its originating gesture. A second tap may be an
      // intentional action even if the browser never sent the first click.
      window.removeEventListener('click', block, true);
      if (wake.pending() && e.isPrimary) {
        play({ type: 'home' });
        // The loading cover receives the gesture. Resolve its location against
        // the uncovered hit targets, so a quick first edge tap still counts.
        if (e.pointerType === 'touch') {
          const target = document.elementFromPoint(e.clientX, e.clientY) || body;
          const { x, y } = cursorAt(e);
          if (Math.max(Math.abs(x), Math.abs(y)) > 0.8) {
            attend(x, y, target);
            armed = lastEdge;
            eye.look(x, y, true);
          }
        }
        window.addEventListener('click', block, { capture: true, once: true });
        announce('interact');
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (active?.type === 'intro' && e.isPrimary) {
        const control = e.target.closest('#enter,.silver-mast a,.silver-mast button,#info,[data-edge]');
        if (control || (pose?.interactive && e.target === home)) {
          if (frozen) freeze(false);
          finish();
        }
      }
      if (e.pointerType !== 'touch' || active || view !== 'home' || body.classList.contains('paused')) return;
      const node = e.target.closest('[data-edge]');
      if (!node) {
        armed = '';
        return;
      }
      const item = sides.find(s => s.name === node.dataset.edge);
      if (!item) return;
      if (armed !== item.name && discovery.visible !== item.name && settings.conceal > 0.23) {
        firstContact = true;
        armed = item.name;
        attend(item.x, item.y, node);
        eye.look(item.x, item.y, true);
      } else armed = '';
    },
    true
  );
  window.addEventListener(
    'click',
    e => {
      if (firstContact && e.detail && e.target.closest('[data-edge]')) {
        firstContact = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    e => {
      if (!active && !frozen) {
        announce('interact');
        return;
      }
      if (frozen) freeze(false);
      if (active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
        announce('interact');
        window.addEventListener('click', block, { capture: true, once: true });
        // The next pointerdown also clears the listener if this gesture is cancelled.
      }
    },
    true
  );
  function block(e) {
    if (!e.detail) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  window.addEventListener(
    'keydown',
    e => {
      if (
        wake.pending() &&
        ['Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', '?', ' '].includes(
          e.key
        )
      ) {
        play({ type: 'home' });
        if (e.key === ' ' || e.key === 'Escape') e.preventDefault();
      }
      if (e.key === ' ' && (active || dive)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        freeze(!frozen);
        return;
      }
      if (frozen) freeze(false);
      if (e.key === 'Escape' && dive) {
        e.preventDefault();
        e.stopImmediatePropagation();
        play({ type: 'skip' });
        announce('interact');
        return;
      }
      if (e.key === 'Escape' && active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
        announce('interact');
        return;
      }
      if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', '?'].includes(e.key)) {
        if (active) finish();
        announce('interact');
      }
    },
    true
  );
  window.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || e.relatedTarget) return;
    if (active) active.cursor = null;
    if (!active && view === 'home') attend(0, 0, body);
  });
  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('silver-mode').addEventListener('click', theme);
    if (wake.pending()) {
      // Decode the textures and seed the simulation in parallel. A failed
      // optional renderer leaves the procedural eye and smoke available.
      await Promise.allSettled([
        eye.prepare(),
        atmosphere.prepare({
          w: innerWidth,
          h: innerHeight,
          dark: dark(),
          eye: irisBounds(),
          settings,
          quality: budget.current.quality,
        }),
      ]);
      if (wake.pending() && view === 'home') {
        // Give the compositor a real simulation frame before the light rises.
        // The moving startup cover remains in front during this upload.
        atmosphere.paint({
          phase: 'intro',
          t: 0,
          smokeTime: 0,
          time: sceneClock,
          w: innerWidth,
          h: innerHeight,
          dark: dark(),
          eye: irisBounds(),
          settings,
          quality: budget.current.quality,
          stats,
          pointer,
          aim,
          memory: [],
          trail,
        });
        await new Promise(requestAnimationFrame);
      }
    } else field(null, null, null, true);
    announceReady();
    // A still page may never schedule a second paint after the density field decodes.
    window.airflow?.then(data => {
      if (data && !active && view === 'home' && (frozen || body.classList.contains('paused'))) redraw();
    });
    // A route change or a gesture during preparation has priority over autoplay.
    if (!wake.pending()) return;
    if (reduced.matches || (location.hash && location.hash !== '#home') || view !== 'home') {
      wake.reveal();
      redraw();
      return;
    }
    // The short return variation is an explicit option in the tuning panel.
    if (parent === window) play({ type: 'intro' });
  });
})();
