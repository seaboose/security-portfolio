// Reading effects run on the iris clock so freezing the preview also holds the focus plane.
window.createReadingEffects = function (settings) {
  const rows = new Map(
    sides.map(item => [
      item.panel,
      Array.from(item.panel.querySelectorAll('.chapter-index a'), row => ({
        row,
        title: row.querySelector('strong'),
        focus: 0,
      })),
    ])
  );
  let sample = '',
    target = null,
    section = null,
    current = null,
    index = -1,
    lastTop = 0,
    since = -1;
  let amplitude = 0,
    previousTime = -1;
  const scroll = { top: 0, velocity: 0 };
  const clear = () => {
    for (const record of rows.get(section) || []) {
      record.focus = 0;
      record.title.style.removeProperty('--clarity');
      record.title.style.removeProperty('--drift');
    }
    section?.classList.remove('type-live');
    section = null;
    amplitude = 0;
    index = -1;
  };
  const stop = () => {
    sample = '';
    index = -1;
  };
  const focus = el => {
    target = el?.closest?.('.chapter-index a') || null;
  };
  document.addEventListener(
    'pointermove',
    e => {
      if (window.studies?.frozen || e.pointerType === 'touch') return;
      if (sample) stop();
      focus(e.target);
    },
    { passive: true }
  );
  document.addEventListener(
    'pointerout',
    e => {
      if (!e.relatedTarget && !window.studies?.frozen) target = null;
    },
    { passive: true }
  );
  document.addEventListener('focusin', e => focus(e.target));
  document.addEventListener('focusout', e => {
    if (e.target === target) target = null;
  });
  document.addEventListener('pointerdown', stop, { passive: true });
  document.addEventListener('keydown', stop);
  function start(key) {
    sample = key;
    since = -1;
    index = -1;
    target = null;
  }
  function update(time, phase, paused) {
    const reading = phase === 'read',
      surface = reading ? scrollSurface() : null;
    const dt = previousTime < 0 ? 0 : Math.max(0, time - previousTime);
    previousTime = time;
    if (current !== surface) {
      current = surface;
      lastTop = surface?.scrollTop || 0;
      scroll.velocity = 0;
      since = -1;
      index = -1;
    }
    if (since < 0 && reading) since = time;
    scroll.top = surface?.scrollTop || 0;
    if (paused || !reading) scroll.velocity = 0;
    else if (dt > 0) {
      const impulse = (scroll.top - lastTop) / Math.max(45, innerHeight * 0.23);
      scroll.velocity = Math.max(-1, Math.min(1, scroll.velocity * Math.exp(-4.2 * dt) + impulse));
      if (sample === 'residual' && time - since < 4.5) {
        scroll.velocity = 0.85 * Math.sin((time - since) * 3.15) * Math.exp(-0.42 * (time - since));
      }
    }
    lastTop = scroll.top;
    const next = reading && !detail && !paused && settings.typography > 0 ? surface : null;
    if (next !== section) {
      clear();
      section = next;
    }
    if (!section) return scroll;
    const group = rows.get(section);
    if (!group?.length) return scroll;
    let item = group.find(r => r.row === target);
    if (sample === 'typography') {
      const visible = group.filter(r => {
        const rect = r.row.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < innerHeight - 30;
      });
      if (visible.length) {
        const i = Math.floor((time - since) / 1.12) % visible.length;
        item = visible[i];
        if (i !== index) {
          index = i;
          aimAt(item.row);
        }
      }
    }
    const rate = 1 - Math.exp(-dt * 14);
    amplitude += ((item ? 1 : 0) - amplitude) * rate;
    if (!item && amplitude < 0.001) {
      if (section.classList.contains('type-live')) clear();
      return scroll;
    }
    section.classList.add('type-live');
    for (const r of group) {
      const sharp = r === item;
      r.focus += ((sharp ? 1 : 0) - r.focus) * rate;
      const magnitude = settings.typography * amplitude;
      const clarity = sharp ? 1 : r.focus;
      r.title.style.setProperty('--drift', (magnitude * (1 - clarity)).toFixed(3));
      r.title.style.setProperty('--clarity', (magnitude * r.focus).toFixed(3));
    }
    return scroll;
  }
  return {
    start,
    stop,
    update,
    get active() {
      return !!sample || !!target || amplitude > 0.001 || Math.abs(scroll.velocity) > 0.01;
    },
  };
};
