// Leave the static links usable if a required script failed to initialize.
if (typeof eye === 'undefined' || typeof cue !== 'function' ||
    typeof createPanorama !== 'function' || typeof readingReady === 'undefined') {
  throw new Error('Portfolio navigation dependencies are unavailable');
}

const home = document.querySelector('#directions');
const enter = document.querySelector('#enter');
const destinations = document.querySelector('#destinations');
const scene = document.querySelector('.panorama');
const camera = document.querySelector('.camera');
const bio = document.querySelector('#about');
const back = document.querySelector('#back');
const help = document.querySelector('#help');
const info = document.querySelector('#info');
const instructions = document.querySelector('#instructions');
const motion = document.querySelector('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const handheld = matchMedia('(pointer: coarse) and (max-width: 950px)');
const body = document.body;
const replay = document.querySelector('#replay');
const rest = .36;
const reach = .78;
const peek = .74;
const swipeDistance = 28;
const west = {name: 'west', key: 'ArrowLeft', x: -1, y: 0};
const east = {name: 'east', key: 'ArrowRight', x: 1, y: 0};
const north = {name: 'north', key: 'ArrowUp', x: 0, y: -1};
const south = {name: 'south', key: 'ArrowDown', x: 0, y: 1};
const sides = [west, east, north, south];

const entries = new Map();
for (const side of sides) {
  const panel = document.querySelector('#reading > section[data-side="' + side.name + '"]');
  side.panel = panel;
  const chapters = panel.querySelector('.chapters');
  side.returnButton = chapters.querySelector('.return');
  side.returnLabel = side.returnButton.lastChild.textContent;
  side.returnButton.addEventListener('click', closeDetail);
  for (const opener of panel.querySelectorAll('.chapter-index a, a[data-entry]')) {
    const heading = document.getElementById(opener.hash.slice(1));
    const folder = opener.closest('article')?.getAttribute('aria-labelledby');
    entries.set(heading.id, {side, panel, chapters, heading, article: heading.parentElement, opener, folder});
  }
  const link = document.createElement('a');
  side.link = link;
  destinations.append(link);
  link.className = 'direction';
  link.href = '#' + panel.id;
  link.draggable = false;
  side.heading = panel.querySelector('h2');
  link.textContent = side.heading.textContent.replace(/\.$/, '');
  const still = link.cloneNode(true);
  still.dataset.edge = side.name;
  home.append(still);

  // The preview has a single hit target. The reading panel keeps its own
  // scroll position and no chapter links are exposed until activation.
  const preview = link.cloneNode(false);
  preview.className = 'preview';
  preview.dataset.aim = side.name;
  preview.hidden = true;
  const title = document.createElement('strong');
  for (const part of side.heading.childNodes) title.append(part.cloneNode(true));
  const hint = document.createElement('span');
  hint.textContent = panel.dataset.hint || panel.querySelector('.intro > p')?.textContent || '';
  hint.hidden = !hint.textContent;
  preview.append(title, hint);
  side.teaser = preview;
  home.append(preview);
}
for (const link of document.querySelectorAll('#reading a[href]:not([href^="#"], [href^="mailto:"])')) {
  link.target = '_blank';
  link.rel = 'noopener';
}

// Quarter turns clockwise, independent of the order of the text.
const orbit = [west, north, east, south];
const at = index => orbit[(index % orbit.length + orbit.length) % orbit.length];
const panorama = createPanorama(orbit, scene, peek);

let view;
let detail;
history.scrollRestoration = 'manual';
const positions = new Map();
let historyKey;
let facing;
let preview;
let pickedAt;
let drag;
let settle;
let pendingEdge;
let returnDistance = 0;
let leaning = false;

let idle;
let glinted = false;
let pinned = false;
let readingTimer;

// Leave the completed eye on its own before offering a hint or help.
const arrival = new MutationObserver(() => {
  if (!body.classList.contains('arriving')) waitForIdle();
});

function cancelIdle() {
  clearTimeout(idle);
  arrival.disconnect();
  home.classList.toggle('glint', false);
}

function showHelp(visible) {
  instructions.hidden = !visible;
  info.setAttribute('aria-expanded', String(visible));
  if (visible) {
    cancelIdle();
    restore();
    if (eye.overPupil) eye.look(0, 0);
    help.classList.add('ready');
  } else pinned = false;
}

// Once revealed, keep the button still so it can be reached with the pointer.
function waitForIdle(reset = false) {
  if (reset) {
    showHelp(false);
    help.classList.remove('ready');
  }
  cancelIdle();
  if (hint || !instructions.hidden || document.hidden) return;
  if (body.classList.contains('arriving')) {
    arrival.observe(body, {attributeFilter: ['class']});
  } else idle = setTimeout(revealHelp, learned ? 2500 : 2120);
}

function revealHelp() {
  if (drag || document.hidden || !instructions.hidden) return;
  if (canGuide() && !learned && !demonstrated && !location.hash) return teach();
  help.classList.add('ready');
  if (canGuide()) idle = setTimeout(glance, 11000);
  else if (facing && !detail && !glinted) idle = setTimeout(glintEdges, 1800);
}

// One quiet cue per visit, about four seconds after the last input.
// Leave the camera and the deliberate edge hover entirely alone.
function glintEdges() {
  if (!document.hasFocus() || document.hidden || !instructions.hidden || drag || preview || pendingEdge ||
      panorama.moving || body.matches('.reading, .paused') || matchMedia('(forced-colors: active)').matches) return;
  glinted = true;
  home.classList.add('glint');
}

help.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') showHelp(true);
});
help.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && !pinned) showHelp(false);
});
info.addEventListener('focus', () => help.classList.add('ready'));
info.addEventListener('click', () => {
  pinned = !pinned;
  showHelp(pinned);
});
help.addEventListener('focusout', event => {
  if (event.relatedTarget && !help.contains(event.relatedTarget)) showHelp(false);
});

function reading(active) {
  clearTimeout(readingTimer);
  body.classList.toggle('reading', active && !body.classList.contains('paused'));
}

function scrollSurface() {
  return detail?.article || facing?.panel;
}

document.querySelector('#reading').addEventListener('scroll', event => {
  if (event.target !== scrollSurface() || drag) return;
  if (!detail) {
    waitForIdle();
    event.target.classList.toggle('scrolled', event.target.scrollTop > 0);
  }
  if (flight) {
    // Restoring the opener's saved position isn't a new reading gesture.
    if (Math.abs(event.target.scrollTop - flight.top) <= 1) return;
    landTitle();
  }
  restore();
  reading(true);
  readingTimer = setTimeout(() => reading(false), 3900);
}, true);

// Cache the stationary type bounds once per destination. Moving the
// pointer changes the light and pupil without remeasuring the layout.
function aimPreview(focused = false) {
  const {left, top, right, bottom} = preview.bounds;
  const distance = Math.hypot(Math.max(0, left-mouseX, mouseX-right),
                              Math.max(0, top-mouseY, mouseY-bottom));
  const radius = Math.max(78, Math.min(innerWidth, innerHeight) * .15);
  let near = Number.isFinite(distance) && !drag ? Math.max(0, 1 - distance/radius) : 0;
  if (hint) near = .7;
  if (focused) near = 1;
  const strength = Math.round(near * near * (3 - 2 * near) * 64) / 64;
  if (strength === preview.proximity) return;
  preview.proximity = strength;
  preview.teaser.style.setProperty('--proximity', strength);
  eye.preview(preview.x, preview.y, strength);
}

// At home the title travels with the camera. Once a section is open,
// the same link fits in its margin and only the eye responds to it.
function selectPreview(side) {
  if (side === preview) return;
  let previous;
  if (preview) {
    // A quick reversal may interrupt a label before a single letter appears.
    if (!facing && side && Number(getComputedStyle(preview.teaser).opacity) > .5) previous = preview;
    preview.teaser.hidden = true;
    preview.teaser.style.removeProperty('--clearance');
  }
  preview = side;
  enter.inert = !!side;
  if (side) {
    explored.add(side);
    side.teaser.hidden = false;
    body.dataset.preview = side.panel.id;
    side.bounds = side.teaser.firstElementChild.getBoundingClientRect();
    side.proximity = null;
  } else {
    delete body.dataset.preview;
    eye.preview(0,0);
  }
  if (facing) {
    camera.style.translate = side ? `${-side.x * 1.4}vmin ${-side.y * 1.4}vmin` : '';
  } else panorama.changeLabel(previous, side);
}

function cancelSettle() {
  clearTimeout(settle);
  pendingEdge = null;
}

function restore() {
  cancelSettle();
  if (!preview && !leaning) return;
  selectPreview();
  leaning = false;
  if (!facing) panorama.face(null, 0);
}

function previewSide(side, offset = 0) {
  cancelSettle();
  if (!side || side === facing) return restore();
  const changed = side !== preview;
  selectPreview(side);
  aimPreview();
  if (facing || (!changed && !leaning && !offset)) return;
  leaning = !!offset;
  panorama.face(side, peek, changed || leaning ? 'preview' : null, 14, offset);
  // During a sweep the camera follows the arc. A stationary pointer
  // always gets the same centered, steady frame for the click.
  if (offset) settle = setTimeout(() => previewSide(side), 140);
}

// The two neighbors sit across the selected axis. A trip across the
// margin on the way to a link or browser control shouldn't call one up.
function suggestNeighbor(event, x, y) {
  // North and south have a full-width scroll surface. Leave its native
  // scrollbar available even if a title was already showing beside it.
  const panel = facing.panel;
  if (facing.y && x > .88 && event.clientX >= panel.clientWidth &&
      panel.scrollHeight > panel.clientHeight) return restore();
  if (preview && event.target.closest('.preview')) return aimPreview();
  const across = facing.x * y - facing.y * x;
  if (Math.abs(across) < .88 || event.buttons || event.target.closest('.intro, .chapter-index')) {
    return restore();
  }
  const side = at(orbit.indexOf(facing) + Math.sign(across));
  if (side === preview) return aimPreview();
  if (side === pendingEdge) return;
  restore();
  pendingEdge = side;
  settle = setTimeout(() => previewSide(side), 140);
}

function turn(side) {
  if (facing !== side) {
    reading(false);
    if (facing) facing.panel.inert = true;
    facing = side;
    if (side) {
      explored.add(side);
      side.panel.inert = false;
      body.dataset.side = side.name;
    } else delete body.dataset.side;
  }
  panorama.face(side, side ? 1 : 0, side && !detail ? 'turn' : null, 13);
}

// Record the outgoing surface before it is hidden. History entries for
// the same article can have different positions. Avoid writes per scroll.
function visitPosition() {
  const outgoing = view === bio.id ? bio : view !== 'home' && scrollSurface();
  if (outgoing) positions.set(historyKey, {
    top: outgoing.scrollTop,
    focus: detail && outgoing.contains(document.activeElement) ? document.activeElement : null
  });
  historyKey = history.state?.scrollKey;
  if (!historyKey) {
    historyKey = crypto.getRandomValues(new Uint32Array(4)).join('-');
    history.replaceState({...history.state, scrollKey:historyKey}, '');
  }
  return positions.get(historyKey);
}

// Opening a detail hides the overview, so save its position before reflow.
function setDetail(entry, top) {
  reading(false);
  if (detail) {
    detail.article.hidden = detail.chapters.hidden = true;
    detail.panel.classList.remove('open');
    detail.panel.scrollTop = detail.side.overviewTop;
    delete body.dataset.detail;
  }
  detail = entry;
  if (!entry) return;
  const {panel, side, heading, chapters, article, opener} = entry;
  side.overviewTop = panel.scrollTop;
  aimAt(entry.folder ? entries.get(entry.folder).opener : opener);
  camera.classList.toggle('mirror', side.name === 'east');
  body.dataset.detail = heading.id;
  panel.classList.add('open');
  // Browsers can fetch an SVG sprite even while its parent is hidden.
  if (heading.id === 'skills') {
    for (const mark of article.querySelectorAll('use[data-href]')) {
      mark.setAttribute('href',mark.dataset.href);
      delete mark.dataset.href;
    }
  }
  article.hidden = chapters.hidden = false;
  if (heading.id === 'timing') {
    if (typeof loadScoreTrials === 'function') loadScoreTrials(article);
    else article.querySelector('#trial-status').textContent = 'The interactive timeline is unavailable. The findings and original data are below.';
  }
  article.scrollTop = top ?? 0;
}

// A single, non-interactive copy can cross the panel's scroll mask. The
// actual heading keeps keyboard focus and its final place in the layout.
let flight;
function landTitle() {
  if (!flight) return;
  flight.animation.cancel();
  flight.label.remove();
  flight.target.classList.remove('in-flight', 'emerging');
  flight = null;
}

function titleBox(node, panel) {
  const rect = node.getBoundingClientRect();
  const bounds = panel.getBoundingClientRect();
  const style = getComputedStyle(node);
  // Side titles read along the edge. Anchor their first letter as they
  // rotate into the horizontal heading on entry.
  const angle = parseFloat(style.rotate);
  if (angle) {
    const pad = parseFloat(style.paddingBottom);
    return {x: rect.left + (rect.width + Math.sign(angle) * pad) / 2,
      y: angle > 0 ? rect.top : rect.bottom, size: parseFloat(style.fontSize), color: style.color, angle};
  }
  // A wrapped or scrolled-away heading should resolve in place.
  if (!rect.height || rect.height > 1.25 * parseFloat(style.lineHeight) ||
      rect.top < bounds.top || rect.bottom > bounds.bottom) return;
  return {x: rect.left, y: rect.top + (rect.height - parseFloat(style.paddingBottom)) / 2, color: style.color,
    size: node === flight?.label ? rect.height : parseFloat(style.fontSize)};
}

function changeDetail(entry, side, top) {
  const item = entry || detail;
  const {panel, heading, opener} = item;
  const name = opener.querySelector('strong');
  const source = entry ? name : heading;
  const target = entry ? heading : name;
  const canTravel = facing === side && item.side === side && !(entry && detail) &&
    !document.hidden && !body.classList.contains('paused') && panorama.radius > .6 &&
    source.textContent === target.textContent && source.animate;
  // A quick reversal picks up at the current position of the moving title.
  const start = canTravel && titleBox(flight?.target === source ? flight.label : source, panel);
  landTitle();
  setDetail(entry, top);
  if (start) flyTitle(start, target, panel, entry ? 555 : 415);
}

function flyTitle(start, target, panel, duration) {
  // Measure the destination without the camera's remaining tilt.
  panel.style.transform = 'none';
  const end = titleBox(target, panel);
  panel.style.removeProperty('transform');
  if (!end) return;
  const label = document.createElement('span');
  const size = Math.max(start.size, end.size);
  label.className = 'travelling-title';
  if (target.matches('h2')) {
    label.classList.add('section-title');
    for (const part of target.childNodes) label.append(part.cloneNode(true));
  } else label.textContent = target.textContent;
  label.setAttribute('aria-hidden', 'true');
  label.style.fontSize = size + 'px';
  body.append(label);
  target.classList.add('in-flight');
  const frames = [start, end].map(({x, y, size: height, color, angle = 0}) => ({
    transform: `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg) scale(${height / size})`, color
  }));
  const animation = label.animate(frames, {
    duration, easing: 'cubic-bezier(.25,.05,.19,1)', fill: 'both'
  });
  flight = {animation, target, label, top: scrollSurface().scrollTop};
  animation.onfinish = () => { if (flight?.animation === animation) landTitle(); };
}

function closeDetail() {
  const parent = history.state?.parent;
  if (parent === view || entries.has(parent)) return history.back();
  // Direct links use the item's owning folder when there is no visit to restore.
  history.replaceState({depth: history.state?.depth || 0}, '', '#' + (detail?.folder || view));
  showView();
}

// A skill can link directly to a project nested under a course.
const courseProjects = new Map(Array.from(document.querySelectorAll('.course-projects details[id]'),
  node => [node.id, node]));

function showView() {
  document.querySelector('dialog[open]')?.close();
  const id = location.hash.slice(1);
  const project = courseProjects.get(id);
  const entry = entries.get(project ? 'coursework' : id);
  const side = entry?.side || sides.find(item => item.panel.id === id);
  const next = side?.panel.id || (id === bio.id ? id : 'home');
  if (view === next && detail === entry && historyKey === history.state?.scrollKey) return;
  if (next !== 'home') eye.finishIntro();

  endHint();
  release(false);
  restore();
  const saved = visitPosition();
  const top = saved?.top;
  const parent = entry && entries.get(history.state?.parent || entry.folder);
  body.toggleAttribute('data-resume-link', parent?.heading.id === 'resume');
  if (entry) side.returnButton.lastChild.textContent = parent ? ' ' + parent.heading.textContent : side.returnLabel;
  const previous = view;
  const returning = detail?.side === side ? detail?.opener : null;
  if (!detail && !entry) landTitle();
  if (detail || entry) {
    changeDetail(entry, side, top);
    if (previous && (entry || returning)) cue(entry ? 'focus' : 'unfocus');
  }
  view = next;
  glinted = false;
  pickedAt = null;
  const atHome = view === 'home';
  if (!atHome) returnDistance = 0;
  body.dataset.view = view;
  waitForIdle(true);
  replay.hidden = !atHome || body.classList.contains('paused');
  home.inert = view === bio.id;
  enter.hidden = !atHome;
  for (const item of sides) {
    if (item === side) item.link.setAttribute('aria-current', 'page');
    else item.link.removeAttribute('aria-current');
    if (atHome) item.link.setAttribute('aria-keyshortcuts', item.key);
    else item.link.removeAttribute('aria-keyshortcuts');
  }
  back.hidden = atHome;
  bio.inert = view !== bio.id;
  if (!bio.inert) bio.scrollTop = top ?? 0;
  if (side && !entry && top !== undefined) side.panel.scrollTop = top;
  turn(side);
  if (previous && !side) cue(atHome ? 'return' : 'dive');
  if (atHome) {
    document.title = 'Seaboose — Sebastian Marquez';
    eye.look(0, 0);
    if (previous) enter.focus({preventScroll: true});
  } else {
    const title = entry?.heading.textContent || side?.link.textContent || 'Sebastian Marquez';
    document.title = title + ' | Seaboose';
    if (project) {
      project.closest('.course-projects').parentElement.open = true;
      project.open = true;
      if (!saved) project.scrollIntoView({block:'start', behavior:'instant'});
    }
    const target = saved?.focus || project?.querySelector('summary') || entry?.heading || returning || document.querySelector('#' + view + ' h2');
    target.focus({preventScroll: true});
  }
  eye.refresh();
}

function navigate(destination) {
  if (view === destination) {
    if (detail) return closeDetail();
    showHelp(false);
    restore();
    return;
  }
  // Only a deliberate section entry retires the first-visit demonstration.
  if (!learned && sides.some(side => side.panel.id === destination)) {
    learned = true;
    try { localStorage.setItem(hintKey, 'opened'); } catch { /* Storage is optional. */ }
  }
  const depth = history.state?.depth || 0;
  if (destination === 'home' && depth) {
    history.go(-depth);
    return;
  }
  const nextDepth = view === 'home' || depth ? depth + 1 : 0;
  const fromIndex = detail?.heading.id === 'skills' || detail?.article.querySelector('a[data-entry]');
  const parent = fromIndex && (entries.has(destination) || courseProjects.has(destination)) ? detail.heading.id
    : !detail && entries.get(destination)?.panel.id === view ? view : null;
  history.pushState({depth: nextDepth, parent}, '', '#' + destination);
  showView();
}

window.addEventListener('popstate', showView);
window.addEventListener('hashchange', showView);
back.addEventListener('click', () => navigate('home'));
// Move the same title from its preview position to the section header.
// A scrolled-away heading stays offscreen when revisiting an overview.
function openPreview(event) {
  const side = preview;
  const start = titleBox(side.teaser.firstElementChild, home);
  eye.commit();
  navigate(side.panel.id);
  if (event.pointerType === 'mouse') pickedAt = {x:event.clientX, y:event.clientY};
  if (start && !side.panel.scrollTop && side.heading.animate) flyTitle(start, side.heading, side.panel, 480);
}

document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link?.matches('[href^="#"]')) {
    event.preventDefault();
    if (preview && link === preview.teaser) return openPreview(event);
    if (detail?.article.contains(link)) link.focus({preventScroll:true});
    navigate(link.hash.slice(1));
  } else if (event.target === camera && facing && !preview) {
    if (detail) return closeDetail();
    if (event.pointerType === 'mouse') {
      returnDistance = Math.hypot(event.clientX - innerWidth / 2, event.clientY - camera.offsetTop - camera.offsetHeight / 2);
    }
    navigate('home');
  } else if (!event.target.closest('footer,button,summary,input') && !detail && view !== bio.id &&
             !body.classList.contains('paused')) {
    if (event.pointerType === 'touch' && !event.target.closest('.intro, .chapter-index')) {
      previewSide(tappedSide(event, facing ? .84 : .5));
    } else restore();
  }
});

function pause(value) {
  body.classList.toggle('paused', value);
  const label = value ? 'Play motion' : 'Pause motion';
  motion.setAttribute('aria-label', label);
  motion.querySelector('span').textContent = label;
  replay.hidden = value || view !== 'home';
  if (value) {
    home.classList.remove('glint');
    landTitle();
    endHint();
    release(false);
    restore();
    reading(false);
    for (const line of document.querySelectorAll('.emerging')) line.classList.remove('emerging');
    panorama.stop();
    eye.look(0, 0);
  }
  if (view) eye.refresh();
}
motion.addEventListener('click', () => pause(!body.classList.contains('paused')));
reduced.addEventListener('change', event => pause(event.matches));

window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (event.target.matches('input[type="range"]') && event.key !== 'Escape') return;
  if (event.key === '?') {
    info.focus();
    pinned = true;
    showHelp(true);
    return;
  }
  if (event.key === 'Escape') {
    if (drag) return release(false);
    if (preview) {
      restore();
      (facing?.heading || enter).focus({preventScroll:true});
      return;
    }
    if (!instructions.hidden) {
      showHelp(false);
      info.focus({preventScroll: true});
      return;
    }
    if (detail) closeDetail();
    else navigate('home');
    return;
  }
  if (event.key === 'Enter' && preview && !event.target.closest('footer, #reading a')) {
    event.preventDefault();
    return openPreview(event);
  }
  if (event.key === 'Enter' && event.target === body && view === 'home') {
    event.preventDefault();
    return navigate(bio.id);
  }
  const side = sides.find(item => item.key === event.key);
  if (!side || detail || view === bio.id || !instructions.hidden) return;
  // Keep the compass keys consistent even after a chapter link received
  // focus. Within an article the arrow keys retain native scrolling.
  event.preventDefault();
  if (body.classList.contains('paused')) return navigate(side.panel.id);
  previewSide(side);
  if (preview) aimPreview(true);
  (preview?.teaser || facing?.heading).focus({preventScroll:true});
});

function direction(x, y) {
  const horizontal = Math.abs(x) >= Math.abs(y);
  return sides.find(side => horizontal ? side.x === Math.sign(x) : side.y === Math.sign(y));
}

function tappedSide(event, threshold) {
  const x = event.clientX * 2 / innerWidth - 1, y = event.clientY * 2 / innerHeight - 1;
  return Math.max(Math.abs(x), Math.abs(y)) > threshold ? direction(x, y) : null;
}

// Fractional turns keep a diagonal stroke continuous at a quadrant boundary.
function bearingOffset(side, x, y) {
  return Math.atan2(side.x * y - side.y * x, side.x * x + side.y * y) * 2 / Math.PI;
}

// A demonstration can run once per page, even without local storage.
const hintKey = 'seaboose.eyeHint';
const explored = new Set();
let learned = false;
let demonstrated = false;
let hint;
try { learned = localStorage.getItem(hintKey) === 'opened'; } catch { /* Use this page's state. */ }

function canGuide() {
  return document.activeElement === body && view === 'home' && !eye.overPupil &&
    !preview && !leaning && !drag && instructions.hidden && !document.hidden && !body.classList.contains('paused');
}

function glance() {
  if (!canGuide()) return;
  const side = orbit.find(item => !explored.has(item));
  if (!side) return;
  eye.look(side.x * .68, side.y * .68);
  idle = setTimeout(() => eye.look(0, 0), 620);
}

function endHint(takeOver = false) {
  if (!hint) return;
  clearTimeout(hint);
  hint = null;
  body.classList.remove('guiding');
  if (takeOver) return;
  eye.look(0, 0);
  restore();
}

function teach() {
  cancelIdle();
  demonstrated = true;
  help.classList.remove('ready');
  const side = west;
  body.classList.add('guiding');
  eye.look(0, -.12);
  const stages = [
    [340, () => eye.look(side.x, side.y)],
    [230, () => previewSide(side)],
    // Allow the title to form, then hold it for two seconds of reading.
    [2600, () => { eye.look(0, 0); restore(); }],
    [1080, () => { endHint(); help.classList.add('ready'); waitForIdle(); }]
  ];
  function next() {
    const stage = stages.shift();
    if (stage) hint = setTimeout(() => { stage[1](); next(); }, stage[0]);
  }
  next();
}
replay.addEventListener('click', () => {
  showHelp(false);
  enter.focus({preventScroll: true});
  restore();
  teach();
});

function interrupt(event) {
  if (body.classList.contains('arriving')) {
    // A deliberate keyboard action can go straight to its destination.
    if (event.type !== 'keydown') return;
    if (!['Tab', 'Enter', 'Escape', ' ', '?'].includes(event.key) && !sides.some(side => side.key === event.key)) return;
    eye.finishIntro();
  }
  if (event.type === 'pointermove' && !event.movementX && !event.movementY) return;
  if (hint) {
    endHint(preview && (event.type.startsWith('pointer') || event.key === 'Enter' || event.key === 'Escape'));
  }
  if (event.type !== 'pointermove') waitForIdle();
}
for (const input of ['pointermove', 'pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(input, interrupt, {capture: true, passive: true});
}

// The eye is at the opposite edge, so two adjacent items should draw
// the gaze in the same general direction but to different heights.
function aimAt(row) {
  const side = entries.get(row.hash.slice(1)).side;
  const box = row.getBoundingClientRect();
  eye.look(side.x || (box.left + box.right) / innerWidth - 1,
    side.y || ((box.top + box.bottom) / innerHeight - 1) * 1.55, true);
}
document.addEventListener('focusin', event => {
  if (event.target.matches('.chapter-index a')) {
    restore();
    aimAt(event.target);
  }
});

// Only visual tracking needs a layout read. Keep selection and drag events synchronous.
let trackingFrame, gaze;
function lookAtContent(event, row) {
  gaze = {row, detail, view, x:event.clientX, y:event.clientY, target:event.target};
  if (trackingFrame) return;
  trackingFrame = requestAnimationFrame(() => {
    trackingFrame = 0;
    const point = gaze;
    gaze = null;
    if (!point || point.view !== view || point.detail !== detail || drag || body.classList.contains('paused')) return;
    if (point.row) return aimAt(point.row);
    const box = camera.getBoundingClientRect();
    eye.look((point.x - box.left - box.width / 2) / (innerWidth * .75),
      (point.y - box.top - box.height / 2) / (innerHeight * .5), !!point.target.closest('a,button,summary'));
  });
}

let mouseX, mouseY;
function track(event) {
  if (hint) return;
  if (drag?.id === event.pointerId) {
    if (!body.classList.contains('paused')) {
      eye.look(event.clientX * 2 / innerWidth - 1, event.clientY * 2 / innerHeight - 1);
    }
    return pull(event);
  }
  // WebKit can send pointer movement when the eye passes under a still mouse.
  // Let an arrow-key turn finish until the visitor actually moves again.
  const previousX = mouseX, previousY = mouseY;
  if (event.pointerType === 'mouse') {
    if (mouseX === event.clientX && mouseY === event.clientY) return;
    mouseX = event.clientX;
    mouseY = event.clientY;
  }
  // Remember the resting cursor without replaying it after the intro.
  if (body.classList.contains('arriving')) return;
  waitForIdle();
  if (help.contains(event.target) || !instructions.hidden) return;
  if (body.classList.contains('paused')) return;
  if (view === bio.id) return eye.look(event.clientX * 2 / innerWidth - 1, event.clientY * 2 / innerHeight - 1);
  const cx = innerWidth / 2;
  const cy = innerHeight / 2;
  const dx = event.clientX - cx;
  const dy = event.clientY - cy;
  const x = dx / cx;
  const y = dy / cy;
  const row = event.target.closest('.chapter-index a');
  if (row || detail) lookAtContent(event, row);
  else {
    gaze = null;
    const overEye = event.target === enter && event.pointerType === 'mouse';
    eye.look(x, y, !!event.target.closest('a,button,summary'), overEye);
  }

  if (event.pointerType === 'touch' || detail) return;
  if (event.target.closest('footer')) return restore();
  const distance = Math.hypot(x,y);
  if (pickedAt) {
    // Keep the new page still under small corrections after a corner click.
    if (Math.hypot(event.clientX-pickedAt.x,event.clientY-pickedAt.y) < Math.min(48,cy*.11)) return;
    pickedAt = null;
  }
  if (returnDistance) {
    const length = Math.hypot(dx, dy);
    if (distance > rest && length <= returnDistance + 12) {
      returnDistance = Math.min(length, returnDistance);
      return;
    }
    returnDistance = 0;
  }

  if (facing) return suggestNeighbor(event, x, y);

  const px = previousX / cx - 1, py = previousY / cy - 1;
  if (preview) {
    if (distance < .24) return restore();
    if (event.target.closest('.preview') && distance < .8) return previewSide(preview);
    // A straight stroke along an edge never crosses the angle bisector.
    // Switch on the outward crossing only, so hand jitter can't bounce back.
    const across = preview.x * y - preview.y * x;
    const prior = preview.x * py - preview.y * px;
    if (Math.abs(across) > .82 && Math.abs(prior) <= .82 && preview.x*x + preview.y*y > .72) {
      return previewSide(at(orbit.indexOf(preview) + Math.sign(across)));
    }
    // A little resistance in each quadrant keeps the title still while
    // approaching it. Follow a sweep through either side of the seam.
    const angle = bearingOffset(preview, x, y);
    if (Math.abs(angle) < .59) {
      const drift = Math.max(0, Math.abs(angle) - .25);
      return previewSide(preview, Math.sign(angle) * drift * 1.36);
    }
    return previewSide(direction(x,y));
  }

  if (distance <= rest) return restore();
  const side = direction(x, y);
  const t = Math.min(1, (distance - rest) / (reach - rest));
  const fraction = t * t * (3 - 2 * t);
  if (fraction > .32) return previewSide(side);
  leaning = true;
  panorama.face(side, peek * fraction, null, 14, bearingOffset(side, x, y));
}

function leave() {
  pickedAt = null;
  mouseX = mouseY = undefined;
  landTitle();
  returnDistance = 0;
  endHint();
  release(false);
  restore();
  waitForIdle();
  eye.look(0, 0);
}
window.addEventListener('pointermove', track);
// Touch ends with pointerleave before the browser dispatches the tap.
document.documentElement.addEventListener('pointerleave', event => {
  if (event.pointerType === 'touch') return;
  // Keep a title reachable after a brief overshoot into browser chrome.
  if (!detail && !drag && !hint && instructions.hidden && !body.classList.contains('paused') &&
      (preview || leaning)) {
    const x = Math.max(-1, Math.min(1, event.clientX * 2 / innerWidth - 1));
    const y = Math.max(-1, Math.min(1, event.clientY * 2 / innerHeight - 1));
    if (Math.max(Math.abs(x), Math.abs(y)) === 1) {
      if (preview && preview.x*x + preview.y*y > .75) return;
      if (!facing) return previewSide(direction(x,y));
    }
  }
  leave();
});
window.addEventListener('blur', leave);
window.addEventListener('resize', leave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    leave();
    panorama.stop();
  } else waitForIdle();
});

// Scrolling belongs to the selected surface, never to navigation.
window.addEventListener('wheel', event => {
  if (event.ctrlKey || help.contains(event.target) || drag?.active || view === 'home') return;
  if (view === bio.id && !bio.classList.contains('revealed')) return event.preventDefault();
  restore();
  const surface = view === bio.id ? bio : scrollSurface();
  if (surface && !surface.contains(event.target)) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1;
    surface.scrollBy(0, event.deltaY * unit);
  }
}, {passive:false});

let blockClick = false;
window.addEventListener('pointerdown', event => {
  blockClick = false;
  // Consume the whole first tap, including a press that straddles the
  // last frame. It must never open the biography or begin a drag.
  if (body.classList.contains('arriving')) {
    if (event.isPrimary && event.button === 0) {
      blockClick = true;
      event.preventDefault();
    }
    return;
  }
  if (help.contains(event.target)) return;
  if (pendingEdge) cancelSettle();
  waitForIdle(true);
  if (!event.isPrimary || event.button !== 0 || view === bio.id || detail || event.shiftKey ||
      body.classList.contains('paused') || window.visualViewport?.scale > 1 ||
      event.target.closest('a:not(#enter, .preview, .chapter-index a),button,summary,input,footer')) return;
  // Allow text selection in the introduction. Chapter links still need
  // pointer capture so releasing a short drag won't activate the link.
  if (facing && event.pointerType === 'mouse' && event.target.closest('.intro')) return;
  const touchHome = !facing && event.pointerType === 'touch' && handheld.matches;
  drag = {id:event.pointerId, x:event.clientX, y:event.clientY, from:facing || preview, touchHome,
    original:preview, overText:!!event.target.closest('section')};
  // A browser can move a tap onto a nearby link. Use the actual contact
  // point for the outer quarters, leaving the pupil and titles as links.
  if (touchHome && (event.target === home || event.target === enter)) {
    const side = tappedSide(event, .5);
    if (side || event.target === home) drag.tap = side; // A central gap dismisses a preview.
  }
});

// A stroke chooses at most one neighbor. Letting go only holds the preview.
function pull(event) {
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  const distance = Math.hypot(dx,dy);
  const horizontal = Math.abs(dx) > Math.abs(dy);
  if (!drag.active) {
    if (distance < (drag.tap !== undefined ? swipeDistance : 8)) return;
    if (drag.overText && !horizontal && event.pointerType === 'touch') return release(false);
    drag.active = true;
    body.setPointerCapture(event.pointerId);
    body.classList.add('dragging');
    window.getSelection()?.removeAllRanges();
  }
  // On the landing page a thumb stroke points directly at a preview.
  // Use the same travel on both axes, even on a tall screen.
  if (drag.touchHome) {
    return previewSide(distance >= swipeDistance ? direction(dx,dy) : drag.original);
  }
  const x = dx / innerWidth, y = dy / innerHeight;
  let target = drag.original;
  if (Math.hypot(x,y) >= .12) {
    if (!drag.from) target = direction(x,y);
    else {
      const step = horizontal ? -Math.sign(dx) : Math.sign(dy) * (drag.from.x || -1);
      target = at(orbit.indexOf(drag.from) + step);
    }
  }
  previewSide(target);
}

function release(keep) {
  if (!drag) return;
  const gesture = drag;
  drag = null;
  waitForIdle();
  if (!gesture.active) return;
  if (body.hasPointerCapture(gesture.id)) body.releasePointerCapture(gesture.id);
  body.classList.remove('dragging');
  blockClick = true;
  if (!keep) previewSide(gesture.original);
}
window.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  const {active, tap} = drag;
  release(true);
  if (!active && tap !== undefined) {
    blockClick = true;
    previewSide(tap);
  }
});
window.addEventListener('pointercancel', event => {
  if (drag?.id === event.pointerId) release(false);
});
body.addEventListener('lostpointercapture', event => {
  if (event.target === body && drag?.active && drag.id === event.pointerId) release(false);
});
document.addEventListener('click', event => {
  if (body.classList.contains('arriving')) {
    eye.finishIntro();
    waitForIdle(true);
  } else if (!blockClick || !event.detail) return;
  blockClick = false;
  event.stopImmediatePropagation();
  event.preventDefault();
}, true);

pause(reduced.matches);
showView();
document.documentElement.classList.add('ready');
