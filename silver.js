// Build the material once. Both the deformable mesh and the low-power canvas
// receive the same print, with an uninterrupted pupil.
function createSilverLens(camera, gaze, bytes) {
  const ns = 'http://www.w3.org/2000/svg';
  function make(tag, attrs, parent) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }
  const ring = make('svg', { class: 'silver-scale', viewBox: '0 0 640 640', 'aria-hidden': 'true' }, camera);
  const circle = (r, a) => {
    const t = (a * Math.PI) / 180;
    return [320 + r * Math.sin(t), 320 - r * Math.cos(t)].map(v => v.toFixed(2)).join(' ');
  };
  const path = (a, b, r = 301) =>
    'M' +
    circle(r, a) +
    ' A' +
    r +
    ' ' +
    r +
    ' 0 ' +
    (Math.abs(a - b) > 180 ? 1 : 0) +
    ' ' +
    (b > a ? 1 : 0) +
    ' ' +
    circle(r, b);
  let ticks = '',
    major = '';
  for (let i = 0; i < 180; i++) {
    const t = i * 2;
    if (i % 45 === 0) continue; // Leave each cardinal gap free of outward pointers.
    const d = 'M' + circle(286, t) + ' L' + circle(i % 15 === 0 ? 297 : i % 5 === 0 ? 293 : 289, t);
    if (i % 5) ticks += d;
    else major += d;
  }
  make('path', { d: ticks, class: 'marks' }, ring);
  make('path', { d: major, class: 'major' }, ring);
  for (let a = 0; a < 360; a += 90) make('path', { d: path(a + 3, a + 87, 282), class: 'rim-line' }, ring);
  function legend(id, a, b, txt, r = 304) {
    make('path', { id, d: path(a, b, r), stroke: 'none' }, ring);
    const label = make('text', { 'text-anchor': 'middle' }, ring);
    const arc = make('textPath', { href: '#' + id, startOffset: '50%' }, label);
    arc.textContent = txt;
    return arc;
  }
  const hex = bytes.match(/../g);
  legend('scale-nw', 279, 351, hex.slice(0, 10).join(' '));
  legend('scale-ne', 9, 81, hex.slice(10).join(' '));
  const pupil = legend('scale-sw', 255, 194, '', 315);
  const vector = legend('scale-se', 166, 105, '', 315);
  const track = make('g', { class: 'tracking' }, ring);
  make('path', { d: path(-5, 5, 282) }, track);
  make('path', { d: 'M316 18 L320 25 L324 18 Z', fill: 'currentColor', stroke: 'none' }, track);
  const center = document.createElement('span');
  center.className = 'silver-center';
  center.setAttribute('aria-hidden', 'true');
  const guide = document.createElement('i'),
    bio = document.createElement('b');
  bio.textContent = 'About';
  center.append(guide, bio);
  gaze.append(center);
  let stock,
    lastRead = -1,
    direction = 0,
    lastBearing = 0;
  let paintPigment;

  return {
    get stock() {
      return stock;
    },
    async load(version, width) {
      const image = new Image();
      image.decoding = 'async';
      image.fetchPriority = width === 384 ? 'high' : 'low';
      image.src = 'assets/silver-' + width + '.webp' + version;
      await image.decode();
      return image;
    },
    use(image) {
      stock = image;
      paintPigment?.update(image);
      const target = document.getElementById('back');
      if (!target || target.querySelector('canvas')) return;
      const miniature = document.createElement('canvas');
      miniature.width = miniature.height = 96;
      const brush = miniature.getContext('2d');
      brush.imageSmoothingQuality = 'high';
      brush.drawImage(image, 0, 0, 96, 96);
      miniature.setAttribute('aria-hidden', 'true');
      target.prepend(miniature);
    },
    printRim(ctx) {
      if (!stock) return;
      ctx.save();
      const aperture = ctx.createRadialGradient(0, 0, 292, 0, 0, 529);
      aperture.addColorStop(0, '#000');
      aperture.addColorStop(0.83, '#000');
      aperture.addColorStop(0.93, '#000d');
      aperture.addColorStop(1, '#0000');
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.81;
      ctx.drawImage(stock, -536, -536, 1072, 1072);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = 1;
      ctx.fillStyle = aperture;
      ctx.fillRect(-800, -800, 1600, 1600);
      ctx.restore();
    },
    // Keep the printed outline, compass and miniature independent of the
    // elastic tissue. The WebGL renderer has its own pass for this layer.
    shadeRim(ctx, handheld, pose) {
      if (!stock) return;
      // A fixed working size bounds CPU cost and survives layout changes.
      if (paintPigment === undefined) paintPigment = createPigmentSheet(stock, handheld ? 328 : 448);
      paintPigment?.(ctx, pose);
    },
    pose(t, x, y, r, paused) {
      const stationary = paused || document.hidden;
      if (!stationary && document.body.dataset.view !== 'home') return;
      if (t - lastRead < 0.072 && !paused) return;
      lastRead = t;
      const radius = Math.hypot(x, y);
      if (radius > 0.044) {
        const angle = (Math.atan2(x, -y) * 180) / Math.PI;
        direction += ((angle - lastBearing + 540) % 360) - 180;
        lastBearing = angle;
      }
      track.style.transform = 'rotate(' + direction.toFixed(1) + 'deg)';
      track.style.opacity = radius > 0.044 ? 1 : 0;
      const diameter = (r * 0.128).toFixed(1);
      const gazeLabel =
        radius > 0.044
          ? String(Math.round(((direction % 360) + 360) % 360) % 360).padStart(3, '0') + '°'
          : '—';
      const apertureText = 'APERTURE  ' + diameter + '%';
      const gazeText = 'GAZE  ' + gazeLabel;
      if (pupil.textContent !== apertureText) pupil.textContent = apertureText;
      if (vector.textContent !== gazeText) vector.textContent = gazeText;
    },
  };
}

// Canvas equivalent of the pigment shader in lens.js. Cache the grayscale
// print and feathered annulus once per size. No per-frame readbacks.
function createPigmentSheet(stock, size) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sourceSize = 1024;
  const green = new Uint8Array(sourceSize * sourceSize);
  // Replace only the samples when the sharper print arrives. The annulus
  // and shear map depend on the drawing size, which is already known.
  function update(print) {
    const sample = document.createElement('canvas');
    sample.width = sample.height = sourceSize;
    const source = sample.getContext('2d', { willReadFrequently: true });
    source.drawImage(print, 0, 0, sourceSize, sourceSize);
    try {
      const pixels = source.getImageData(0, 0, sourceSize, sourceSize).data;
      for (let i = 0; i < green.length; i++) green[i] = pixels[4 * i + 1];
      return true;
    } catch {
      // A file URL may prohibit pixel reads. Keep the last good samples.
      return false;
    }
  }
  if (!update(stock)) return null;

  function smoothstep(low, high, radius) {
    const t = Math.min(1, Math.max(0, (radius - low) / (high - low)));
    return t * t * (3 - 2 * t);
  }

  canvas.width = canvas.height = size;
  const sheet = ctx.createImageData(size, size);
  const color = sheet.data;
  const mesh = new Float32Array(size * size * 4);
  let count = 0;
  for (let row = 0; row < size; row++) {
    const y = ((row + 0.5) * 2) / size - 1;
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) * 2) / size - 1;
      const r = Math.hypot(x, y);
      if (r <= 0.32 || r >= 0.958) continue;
      const pixel = 4 * (row * size + col);
      color[pixel + 3] = 245 * smoothstep(0.32, 0.49, r) * (1 - smoothstep(0.879, 0.958, r));
      mesh[count++] = pixel;
      mesh[count++] = x;
      mesh[count++] = y;
      mesh[count++] = 1 - smoothstep(0.52, 0.99, r);
    }
  }

  function paint(target, pose) {
    const { x, y, twist, breath } = pose;
    const center = (sourceSize - 1) / 2;
    const radius = sourceSize * 0.497;
    for (let i = 0; i < count; i += 4) {
      const pixel = mesh[i],
        px = mesh[i + 1],
        py = mesh[i + 2],
        weight = mesh[i + 3];
      // Inverse mapping crowds the ridges on the near side, opening
      // the gaps opposite. The outer ridges follow the fibers tangentially.
      const slide = (1 - weight) * (0.18 * (px * y - py * x) + 0.6 * twist);
      const u = center + radius * (px - weight * (x - py * twist - px * breath) + py * slide);
      const v = center + radius * (py - weight * (y + px * twist - py * breath) - px * slide);
      const col = Math.floor(u),
        row = Math.floor(v);
      const dx = u - col,
        dy = v - row;
      const index = row * sourceSize + col;
      const tl = green[index],
        tr = green[index + 1];
      const bl = green[index + sourceSize],
        br = green[index + sourceSize + 1];

      // Bilinear sampling doubles as a local surface gradient for soft light.
      const top = tl + (tr - tl) * dx,
        bottom = bl + (br - bl) * dx;
      const pigment = top + (bottom - top) * dy;
      const slope = (tr - tl) * (1 - dy) + (br - bl) * dy;
      const diffuse = 0.78 * (slope * (0.07 + x) + (bottom - top) * (0.11 + y));
      const exposure = 0.815 + 1.36 * (px * x + py * y);
      color[pixel] = color[pixel + 1] = color[pixel + 2] = pigment * exposure + diffuse;
    }
    ctx.putImageData(sheet, 0, 0);
    target.globalAlpha = 1;
    target.drawImage(canvas, 0, 0, 1080, 1080);
  }
  paint.update = update;
  return paint;
}
