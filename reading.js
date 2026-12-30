// Keep an open skill in its group when the reader compares two tools.
const groups = document.querySelector('.skill-groups');
groups.addEventListener('click', event => {
  const choice = event.target.closest('button');
  if (!choice || choice.getAttribute('aria-pressed') === 'true') return;
  for (const button of groups.children) {
    const selected = button === choice;
    button.setAttribute('aria-pressed', selected);
    document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
  }
  cue('select');
});

// The same controls drive a text answer or a side-by-side comparison.
for (const group of document.querySelectorAll('.choices')) {
  const result = group.nextElementSibling;
  const verdict = result.querySelector('.verdict') || result;
  const values = result.querySelectorAll('.comparison b');
  // Compare absolute counts on one scale across recordings. No total is implied.
  const scale =
    result.classList.contains('counts') &&
    Math.max(...Array.from(group.children, b => Math.max(b.dataset.left, b.dataset.right)));
  function show(button) {
    for (const choice of group.children) choice.setAttribute('aria-pressed', String(choice === button));
    const { left, right, result: explanation } = button.dataset;
    if (values.length) {
      values[0].textContent = left;
      values[1].textContent = right;
      if (scale) for (const n of values) n.style.setProperty('--share', n.textContent / scale);
    }
    verdict.textContent = explanation;
  }
  const selected = group.querySelector('[aria-pressed="true"]');
  if (selected) show(selected);
  group.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    show(button);
    if (group.closest('#investigations')) {
      result.scrollIntoView({ block: 'nearest' });
    } else {
      // A choice near the lower fade can leave its answer just out of view.
      // Move only the article, and only enough to uncover the answer.
      const article = group.closest('article');
      const bottom =
        article.getBoundingClientRect().bottom - parseFloat(getComputedStyle(article).scrollPaddingBottom);
      const delta = result.getBoundingClientRect().bottom - bottom;
      if (delta > 0)
        article.scrollBy({
          top: Math.ceil(delta),
          behavior: document.body.classList.contains('paused') ? 'instant' : 'smooth',
        });
    }
    cue('select');
  });
}

// The thumbnail and viewer use the same rectangles, in image percentages.
function setupEvidence() {
  const dialog = document.getElementById('evidence');
  const viewport = dialog.querySelector('.viewport');
  const frame = dialog.querySelector('.frame');
  const image = frame.querySelector('img');
  const fit = document.getElementById('fit-image');
  const next = document.getElementById('next-mark');
  const note = document.getElementById('evidence-note');
  let marks, active, full, sourceWidth, sourceHeight;

  function mark(box, button) {
    const [x, y, w, h] = button.dataset.box.split(' ').map(Number);
    Object.assign(box.style, { left: x + '%', top: y + '%', width: w + '%', height: h + '%' });
    return { x, y, w, h };
  }

  function align() {
    if (!dialog.open) return;
    const { x, y, w, h } = mark(frame.querySelector('.mark'), active);
    const width = viewport.clientWidth,
      height = viewport.clientHeight;
    const scale = full
      ? Math.min(width / sourceWidth, height / sourceHeight, 1)
      : Math.min(((width - 24) * 100) / (w * sourceWidth), ((height - 24) * 100) / (h * sourceHeight), 2);
    frame.style.width = Math.floor(sourceWidth * scale) + 'px';
    viewport.scrollLeft = (frame.offsetWidth * (x + w / 2)) / 100 - width / 2;
    viewport.scrollTop = (frame.offsetHeight * (y + h / 2)) / 100 - height / 2;
    fit.textContent = full ? 'Zoom to detail' : 'Full image';
  }

  function select(button) {
    active = button;
    note.textContent = active.dataset.note;
    align();
  }
  fit.addEventListener('click', () => {
    full = !full;
    align();
  });
  next.addEventListener('click', () => select(marks[(marks.indexOf(active) + 1) % marks.length]));
  new ResizeObserver(align).observe(viewport);
  // Leave Escape and scroll with the native dialog, away from the panorama.
  for (const type of ['keydown', 'wheel', 'pointermove', 'pointerdown']) {
    dialog.addEventListener(type, event => event.stopPropagation());
  }
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  for (const sample of document.querySelectorAll('.work-sample')) {
    const link = sample.querySelector(':scope > a');
    const original = link.querySelector('img');
    const buttons = [...sample.querySelectorAll('.inspect')];
    const thumbnail = document.createElement('span');
    thumbnail.className = 'frame';
    original.replaceWith(thumbnail);
    const box = document.createElement('span');
    box.className = 'mark';
    thumbnail.append(original, box);
    let chosen = buttons[0];
    function highlight(button) {
      chosen = button;
      mark(box, button);
    }
    function open(button, showFull) {
      marks = buttons;
      full = showFull;
      image.src = original.src;
      image.alt = original.alt;
      sourceWidth = Number(original.getAttribute('width'));
      sourceHeight = Number(original.getAttribute('height'));
      image.width = sourceWidth;
      image.height = sourceHeight;
      document.getElementById('evidence-title').textContent =
        sample.closest('article').querySelector('h3').textContent + ' · ' + link.textContent.trim();
      dialog.showModal();
      select(button);
    }
    highlight(chosen);
    for (const button of buttons) {
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('pointerenter', () => highlight(button));
      button.addEventListener('focus', () => highlight(button));
      button.addEventListener('click', () => open(button, false));
    }
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(chosen, true);
    });
  }
}
setupEvidence();

// The reader clips its contents at the scrolling margins. Draw the connections
// in viewport coordinates, behind the links and outside that clipping surface.
function connectFolders() {
  const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const layer = svg('svg');
  layer.id = 'folder-fibers';
  layer.setAttribute('aria-hidden', 'true');
  document.querySelector('.panorama').after(layer);
  const gaze = document.querySelector('.gaze');
  const camera = gaze.parentElement;
  // Fade each root into the iris texture. The pupil stays clear.
  const wash = svg('radialGradient');
  wash.id = 'fiber-wash';
  wash.setAttribute('gradientUnits', 'userSpaceOnUse');
  for (const [offset, opacity] of [
    [0.62, 0],
    [0.82, 0.62],
    [1, 1],
  ]) {
    const stop = svg('stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-opacity', opacity);
    wash.append(stop);
  }
  layer.setAttribute('stroke', 'url(#fiber-wash)');

  const folders = new Map();
  let folder, frame, lastEye;
  function schedule() {
    if (folder && !frame) frame = requestAnimationFrame(draw);
  }
  function layout() {
    lastEye = null;
    schedule();
  }
  const resize = new ResizeObserver(layout);
  const follow = new MutationObserver(schedule);
  const hover = matchMedia('(hover: hover)');
  for (const list of document.querySelectorAll('.evidence-list')) {
    const article = list.closest('article');
    const rows = Array.from(list.children, (link, i) => {
      const branch = svg('g');
      branch.style.setProperty('--delay', i * 62 + 'ms');
      const paths = [-1, 0, 1].map(() => svg('path'));
      const pulse = svg('path');
      branch.append(...paths, pulse);
      for (const path of branch.children) path.setAttribute('pathLength', '100');
      // Do not send a highlight back to the eye before this branch arrives.
      for (const event of ['animationend', 'animationcancel']) {
        paths[1].addEventListener(event, () => branch.classList.remove('growing'));
      }
      const light = () => {
        const on = link.matches(':focus-visible') || (hover.matches && link.matches(':hover'));
        link.classList.toggle('lit', on);
        branch.classList.toggle('lit', on);
      };
      for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur'])
        link.addEventListener(event, light);
      return { node: link.querySelector('i'), branch, paths, pulse, light };
    });
    folders.set(article.getAttribute('aria-labelledby'), { article, list, rows });
    article.addEventListener('scroll', layout, { passive: true });
    resize.observe(list);
    resize.observe(article);
  }

  function draw() {
    frame = 0;
    if (!folder) return;
    const { article, list, rows } = folder;
    // Begin growing as the eye settles. While the list or camera is still
    // turning, project the endpoints again on every frame of the transition.
    let moving = false;
    if (!lastEye) {
      const panel = article.closest('section').style;
      const focus = +camera.style.getPropertyValue('--focus');
      const distance = +panel.getPropertyValue('--distance');
      const reveal = +panel.getPropertyValue('--reveal');
      moving =
        focus < 1 || distance > 0 || reveal < 1 || list.getAnimations().some(a => a.playState === 'running');
      if (moving) {
        schedule();
        if (focus < 0.87 || distance > 0.12 || reveal < 0.88 || +getComputedStyle(list).opacity < 0.3) return;
      }
    }
    const iris = gaze.getBoundingClientRect();
    // Ignore subpixel breathing while the eye is resting.
    if (
      lastEye &&
      Math.abs(iris.x - lastEye.x) +
        Math.abs(iris.y - lastEye.y) +
        Math.abs(iris.width - lastEye.width) +
        Math.abs(iris.height - lastEye.height) <
        0.65
    )
      return;
    lastEye = moving ? null : iris;
    const cx = iris.left + iris.width / 2,
      cy = iris.top + iris.height / 2;
    const bounds = article.getBoundingClientRect();
    const sockets = rows.map(row => row.node.getBoundingClientRect());
    const above = cx < sockets[0].right;
    if (above && cy >= bounds.top) return;
    wash.setAttribute('cx', cx);
    wash.setAttribute('cy', cy);
    wash.setAttribute('r', Math.max(iris.width, iris.height) * 0.46);
    rows.forEach(({ branch, paths, pulse }, i) => {
      const box = sockets[i],
        x = box.right,
        y = box.top + box.height / 2;
      const margin = Math.min(box.top - bounds.top, bounds.bottom - box.bottom);
      branch.style.opacity = Math.min(1, Math.max(0, margin / 12));
      if (margin <= 0) return;
      const rank = (2 * i - rows.length + 1) / Math.max(2, rows.length - 1);
      paths.forEach((path, j) => {
        const strand = j - 1;
        const angle = (above ? 0.93 : Math.PI) - rank * 0.44 - strand * 0.074;
        const u = Math.cos(angle),
          v = Math.sin(angle);
        const ex = cx + u * iris.width * 0.32,
          ey = cy + v * iris.height * 0.32;
        let curve;
        if (above) {
          // The lower rows take the outside lanes. Turn toward the iris
          // above the text, leaving the upper arrows and labels untouched.
          const gap = innerWidth - x;
          const lane = x + gap * ((i + 1 + strand * 0.21) / (rows.length + 1));
          const bend = Math.min(y - 10, bounds.top + 14, ey + iris.height * 1.26);
          const reach = Math.max(0, bend - ey);
          const lift = Math.min((lane - x) * 2.7, (y - bend) * 0.34);
          const bow = Math.min(reach * 0.14, gap * (0.16 - 0.04 * i + 0.035 * strand));
          curve = [
            lane,
            y,
            lane,
            y - lift * 0.48,
            lane,
            y - lift,
            lane,
            y - lift - (y - lift - bend) * 0.55,
            lane + bow,
            bend + reach * 0.44,
            lane,
            bend,
            lane - bow,
            bend - reach * 0.44,
            ex + u * reach * 0.63,
            ey + v * reach * 0.63,
          ];
        } else {
          // Leave the socket horizontally and join the iris radially.
          const reach = Math.min((ex - x) * 0.44, iris.width * 0.42);
          curve = [x + (ex - x) * 0.38, y + strand * 8, ex + u * reach, ey + v * reach];
        }
        path.setAttribute('d', 'M' + x + ' ' + y + ' C' + curve.join(' ') + ' ' + ex + ' ' + ey);
      });
      pulse.setAttribute('d', paths[1].getAttribute('d'));
    });
    if (!layer.hasChildNodes()) {
      for (const row of rows) {
        row.branch.classList.toggle('growing', !document.body.classList.contains('paused'));
        row.light();
      }
      layer.replaceChildren(...rows.map(row => row.branch), wash);
    }
  }

  function showFolder() {
    follow.disconnect();
    folder = folders.get(document.body.dataset.detail);
    layer.replaceChildren();
    if (!folder) return;
    follow.observe(gaze, { attributeFilter: ['style'] });
    layout();
  }
  new MutationObserver(showFolder).observe(document.body, { attributeFilter: ['data-detail'] });
  showFolder();
  resize.observe(document.body);
}
connectFolders();

// Navigation may replace the static links only after the reader has initialized.
const readingReady = true;

// Count a tool once per writeup. The score table is the source for both names and credits.
function indexCrackmeTools(rows) {
  const index = document.querySelector('.software-index');
  const tools = new Map();
  for (const { entry } of rows) {
    const summary = entry.querySelector('summary');
    // Keep a stable destination for a new score row even before it has a named anchor.
    if (!summary.id) {
      const original = entry.querySelector('a[href^="https://crackmes.one/crackme/"]');
      summary.id = 'crackme-' + original.pathname.split('/').filter(Boolean).pop();
    }
    summary.dataset.stop = '';
    const title = summary.querySelector('.case-name strong').textContent.trim();
    const names = entry.querySelectorAll('.case-tools > span:not(:first-child, .separator)');
    for (const name of names) {
      const tool = name.textContent.trim();
      if (!tools.has(tool)) tools.set(tool, new Map());
      tools.get(tool).set(summary.id, title);
    }
  }

  const byCount = ([a, first], [b, second]) => second.size - first.size || a.localeCompare(b, 'en');
  for (const [tool, cases] of [...tools].sort(byCount)) {
    const row = index.tBodies[0].insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = tool;
    row.append(heading);
    row.insertCell().textContent = String(cases.size);
    const titles = document.createElement('div');
    row.insertCell().append(titles);
    for (const [id, name] of cases) {
      const link = document.createElement('a');
      link.href = '#' + id;
      link.textContent = name;
      titles.append(link);
    }
  }
  index.hidden = !tools.size;
}

// Filter the dated writeups. Keep the lifetime score and tool notes independent.
function setupCrackmeFilters() {
  const filters = document.querySelector('.score-filters');
  const list = document.getElementById('solve-list');
  const levels = filters.querySelector('[data-filter="level"]');
  const topics = filters.querySelector('[data-filter="topic"]');
  const clear = document.querySelector('.score-feedback button');
  const count = document.querySelector('.score-count');
  const rows = Array.from(list.querySelectorAll('details[data-points]'), entry => ({
    entry,
    level: entry.querySelector('.case-level span:last-child').textContent,
    topics: Array.from(entry.querySelectorAll('.case-topics span:not(.sr-only, .separator)'), t => t.textContent),
  }));

  for (const level of new Set(rows.map(row => row.level))) levels.add(new Option(level, level));
  for (const topic of [...new Set(rows.flatMap(row => row.topics))].sort()) topics.add(new Option(topic, topic));

  function filterCases() {
    const filtered = Boolean(levels.value || topics.value);
    let visible = 0;
    for (const row of rows) {
      const sameLevel = !levels.value || levels.value === row.level;
      const sameTopic = !topics.value || row.topics.includes(topics.value);
      row.entry.hidden = !sameLevel || !sameTopic;
      if (!row.entry.hidden) visible++;
    }
    clear.hidden = !filtered;
    list.hidden = visible === 0;
    count.textContent = !filtered ? '' : visible ? visible + ' of ' + rows.length + ' shown' :
      'No writeups match both filters.';
  }
  filters.addEventListener('change', filterCases);
  clear.addEventListener('click', () => {
    levels.value = topics.value = '';
    filterCases();
    levels.focus({ preventScroll: true });
  });
  indexCrackmeTools(rows);
  filters.hidden = false;
  filterCases();

  // Restoring the disclosure state keeps the same link under the reader on Back.
  return {
    snapshot() {
      return {
        level: levels.value,
        topic: topics.value,
        expanded: rows.map(row => row.entry.open),
      };
    },
    restore(saved, target) {
      if (saved) {
        levels.value = saved.level;
        topics.value = saved.topic;
        rows.forEach((row, i) => { row.entry.open = saved.expanded[i]; });
        filterCases();
      }
      if (target?.closest('#solve-list details[hidden]')) {
        levels.value = topics.value = '';
        filterCases();
      }
    },
  };
}

const crackmeList = setupCrackmeFilters();
