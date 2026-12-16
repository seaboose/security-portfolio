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
  const scale = result.classList.contains('counts') &&
    Math.max(...Array.from(group.children, b => Math.max(b.dataset.left, b.dataset.right)));
  function show(button) {
    for (const choice of group.children) choice.setAttribute('aria-pressed', String(choice === button));
    const {left, right, result: explanation} = button.dataset;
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
      const notes = result.nextElementSibling;
      if (notes?.matches('details.notes')) notes.open = true;
      result.scrollIntoView({block: 'nearest'});
    } else {
      // A choice near the lower fade can leave its answer just out of view.
      // Move only the article, and only enough to uncover the answer.
      const article = group.closest('article');
      const bottom = article.getBoundingClientRect().bottom - parseFloat(getComputedStyle(article).scrollPaddingBottom);
      const delta = result.getBoundingClientRect().bottom - bottom;
      if (delta > 0) article.scrollBy({top:Math.ceil(delta),
        behavior:document.body.classList.contains('paused') ? 'instant' : 'smooth'});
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
    const [x,y,w,h] = button.dataset.box.split(' ').map(Number);
    Object.assign(box.style, {left:x+'%', top:y+'%', width:w+'%', height:h+'%'});
    return {x,y,w,h};
  }

  function align() {
    if (!dialog.open) return;
    const {x,y,w,h} = mark(frame.querySelector('.mark'),active);
    const width = viewport.clientWidth, height = viewport.clientHeight;
    const scale = full ? Math.min(width/sourceWidth, height/sourceHeight, 1) :
      Math.min((width-24)*100/(w*sourceWidth), (height-24)*100/(h*sourceHeight), 2);
    frame.style.width = Math.floor(sourceWidth*scale) + 'px';
    viewport.scrollLeft = frame.offsetWidth*(x+w/2)/100 - width/2;
    viewport.scrollTop = frame.offsetHeight*(y+h/2)/100 - height/2;
    fit.textContent = full ? 'Zoom to detail' : 'Full image';
  }

  function select(button) {
    active = button;
    note.textContent = active.dataset.note;
    align();
  }
  fit.addEventListener('click', () => { full = !full; align(); });
  next.addEventListener('click', () => select(marks[(marks.indexOf(active)+1) % marks.length]));
  new ResizeObserver(align).observe(viewport);
  // Leave Escape and scroll with the native dialog, away from the panorama.
  for (const type of ['keydown','wheel','pointermove','pointerdown']) {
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
    thumbnail.append(original,box);
    let chosen = buttons[0];
    function highlight(button) {
      chosen = button;
      mark(box,button);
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
      document.getElementById('evidence-title').textContent = sample.closest('article').querySelector('h3').textContent + ' · ' + link.textContent.trim();
      dialog.showModal();
      select(button);
    }
    highlight(chosen);
    for (const button of buttons) {
      button.setAttribute('aria-haspopup','dialog');
      button.addEventListener('pointerenter', () => highlight(button));
      button.addEventListener('focus', () => highlight(button));
      button.addEventListener('click', () => open(button,false));
    }
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(chosen,true);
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
  for (const [offset, opacity] of [[.62,0],[.82,.62],[1,1]]) {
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
      for (const event of ['animationend','animationcancel']) {
        paths[1].addEventListener(event, () => branch.classList.remove('growing'));
      }
      const light = () => {
        const on = link.matches(':focus-visible') || hover.matches && link.matches(':hover');
        link.classList.toggle('lit', on);
        branch.classList.toggle('lit', on);
      };
      for (const event of ['pointerenter','pointerleave','focus','blur']) link.addEventListener(event, light);
      return {node:link.querySelector('i'), branch, paths, pulse, light};
    });
    folders.set(article.getAttribute('aria-labelledby'), {article, list, rows});
    article.addEventListener('scroll', layout, {passive:true});
    resize.observe(list);
    resize.observe(article);
  }

  function draw() {
    frame = 0;
    if (!folder) return;
    const {article, list, rows} = folder;
    // Begin growing as the eye settles. While the list or camera is still
    // turning, project the endpoints again on every frame of the transition.
    let moving = false;
    if (!lastEye) {
      const panel = article.closest('section').style;
      const focus = +camera.style.getPropertyValue('--focus');
      const distance = +panel.getPropertyValue('--distance');
      const reveal = +panel.getPropertyValue('--reveal');
      moving = focus < 1 || distance > 0 || reveal < 1 || list.getAnimations().some(a => a.playState === 'running');
      if (moving) {
        schedule();
        if (focus < .87 || distance > .12 || reveal < .88 || +getComputedStyle(list).opacity < .3) return;
      }
    }
    const iris = gaze.getBoundingClientRect();
    // Ignore subpixel breathing while the eye is resting.
    if (lastEye && Math.abs(iris.x-lastEye.x) + Math.abs(iris.y-lastEye.y) +
        Math.abs(iris.width-lastEye.width) + Math.abs(iris.height-lastEye.height) < .65) return;
    lastEye = moving ? null : iris;
    const cx = iris.left + iris.width / 2, cy = iris.top + iris.height / 2;
    const bounds = article.getBoundingClientRect();
    const sockets = rows.map(row => row.node.getBoundingClientRect());
    const above = cx < sockets[0].right;
    if (above && cy >= bounds.top) return;
    wash.setAttribute('cx', cx);
    wash.setAttribute('cy', cy);
    wash.setAttribute('r', Math.max(iris.width,iris.height)*.46);
    rows.forEach(({branch, paths, pulse}, i) => {
      const box = sockets[i], x = box.right, y = box.top + box.height / 2;
      const margin = Math.min(box.top-bounds.top, bounds.bottom-box.bottom);
      branch.style.opacity = Math.min(1, Math.max(0, margin/12));
      if (margin <= 0) return;
      const rank = (2*i - rows.length + 1) / Math.max(2, rows.length-1);
      paths.forEach((path, j) => {
        const strand = j - 1;
        const angle = (above ? .93 : Math.PI) - rank*.44 - strand*.074;
        const u = Math.cos(angle), v = Math.sin(angle);
        const ex = cx + u*iris.width*.32, ey = cy + v*iris.height*.32;
        let curve;
        if (above) {
          // The lower rows take the outside lanes. Turn toward the iris
          // above the text, leaving the upper arrows and labels untouched.
          const gap = innerWidth-x;
          const lane = x + gap*((i+1+strand*.21)/(rows.length+1));
          const bend = Math.min(y-10, bounds.top+14, ey+iris.height*1.26);
          const reach = Math.max(0, bend-ey);
          const lift = Math.min((lane-x)*2.7, (y-bend)*.34);
          const bow = Math.min(reach*.14, gap*(.16-.04*i+.035*strand));
          curve = [lane, y, lane, y-lift*.48, lane, y-lift,
            lane, y-lift-(y-lift-bend)*.55, lane+bow, bend+reach*.44, lane, bend,
            lane-bow, bend-reach*.44, ex+u*reach*.63, ey+v*reach*.63];
        } else {
          // Leave the socket horizontally and join the iris radially.
          const reach = Math.min((ex-x)*.44, iris.width*.42);
          curve = [x+(ex-x)*.38, y+strand*8, ex+u*reach, ey+v*reach];
        }
        path.setAttribute('d', 'M'+x+' '+y+' C'+curve.join(' ')+' '+ex+' '+ey);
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
    follow.observe(gaze, {attributeFilter:['style']});
    layout();
  }
  new MutationObserver(showFolder).observe(document.body, {attributeFilter:['data-detail']});
  showFolder();
  resize.observe(document.body);
}
connectFolders();

// Animate a copy of the letters. The original word still determines line
// breaks, selection and the text read by assistive technology.
const entering = new IntersectionObserver(entries => {
  for (const entry of entries) {
    entry.target.classList.toggle('emerging', entry.intersectionRatio >= .12);
  }
}, {threshold: .12});

function scramble(text, match) {
  const word = match[0];
  const tail = word.slice(1);
  const span = document.createElement('span');
  span.dataset.shift = word[0] + [...tail].reverse().join('');
  span.dataset.mix = tail.slice(2) + word[0] + tail.slice(0, 2);
  span.dataset.align = word[0] + tail.slice(2, 4) + tail.slice(0, 2) + tail.slice(4);
  span.dataset.settle = word[0] + tail[1] + tail[0] + tail.slice(2);
  const fragment = text.splitText(match.index);
  fragment.splitText(word.length);
  fragment.replaceWith(span);
  span.append(fragment);
}

// Leave descriptions, measurements and exercises steady while reading.
for (const line of document.querySelectorAll('.chapter-index strong, article > h3')) {
  const text = line.firstChild;
  if (text?.nodeType !== Node.TEXT_NODE) continue;
  const match = text.data.match(/\b[A-Za-z]{5,}\b/);
  if (!match) continue;
  scramble(text, match);
  entering.observe(line);
}

// Navigation may replace the static links only after the reader has initialized.
const readingReady = true;
