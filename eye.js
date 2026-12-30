// A shared gaze and pupil drive the lens, suspension fibers and biography.
const eye = (() => {
  // Keep the initial 2D layers on the CPU during cold graphics startup.
  // The full-screen dive and 3D lens keep their own accelerated contexts.
  const getCanvas = id =>
    document.getElementById(id).getContext('2d', { willReadFrequently: id !== 'passage' });
  const fullTurn = Math.PI * 2;
  const random = Math.random;
  const camera = document.querySelector('.camera');
  const scene = camera.parentElement;
  const gaze = document.querySelector('.gaze');
  const strands = getCanvas('strands');
  const code = getCanvas('code');
  const passage = getCanvas('passage');
  const irisScale = 0.73;
  const silver = createSilverLens(camera, gaze, codeStream);
  const travel = 115 / strands.canvas.width;
  const handheld = matchMedia('(pointer: coarse) and (max-width: 950px)').matches;
  // Bake once on the CPU. An external mask can hide every strand on file://,
  // and compiling a full-size CSS gradient delays the first frames in Edge.
  function strandMask() {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    ctx.canvas.width = ctx.canvas.height = 192;
    const fade = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
    fade.addColorStop(0.74, '#000');
    fade.addColorStop(0.88, '#000c');
    fade.addColorStop(0.98, 'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 192, 192);
    return ctx.canvas.toDataURL();
  }
  strands.canvas.style.maskImage = 'url(' + strandMask() + ')';

  // The largest layer is drawn 1.5 eye diameters wide. Avoid allocating a
  // desktop-sized backing store for every layer on a phone.
  if (Math.min(innerWidth, innerHeight) < 550) {
    const resolution = handheld ? 0.6 : 0.7;
    for (const ctx of [getCanvas('rim'), getCanvas('iris'), strands, code]) {
      ctx.canvas.width = ctx.canvas.height = Math.round(ctx.canvas.width * resolution);
      ctx.scale(resolution, resolution);
    }
  }
  strands.lineCap = 'round';
  // Let the curved shoulders catch the light from above the iris.
  const sheen = strands.createRadialGradient(456, 432, 160, 540, 540, 525);
  sheen.addColorStop(0.24, '#33667a55');
  sheen.addColorStop(0.61, '#d3fdff');
  sheen.addColorStop(1, '#4e8ba500');
  const mode = new URLSearchParams(location.search).get('render');
  const version = new URL(document.currentScript.src).search;
  let lens, nextLens, beforePaint;
  let releaseRenderer;
  const rendererReady = new Promise(resolve => {
    releaseRenderer = resolve;
  });
  let lastLens = 0,
    blendUntil = 0;
  let scale = 1,
    slowTime = 0;
  const clamp = value => Math.max(0, Math.min(value, 1));
  const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value));

  function disc(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, fullTurn);
    ctx.fill();
  }

  // A loose membrane forms around the same roots used by the moving fibers.
  const radiusAt = a => 499 + 10 * Math.sin(3 * a) + 7 * Math.cos(9 * a) + 5 * Math.sin(17 * a);
  const threads = [];
  let seed = 83411;
  const pick = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 43; i++) {
    const a = (fullTurn * (i + 0.7 * pick())) / 43;
    const spread = 0.042 + 0.137 * pick();
    const twist = (pick() - 0.5) * 0.166;
    const curl = (pick() - 0.5) * 82;
    const count = 4 + Math.floor(5 * pick());
    const weight = 0.61 + 0.81 * pick();
    const reach = 296 + 27 * pick();
    // Some bundles share a deeper, narrower root. Let their fine branches
    // fan out toward the rim while neighboring bundles stay loosely woven.
    const fork = smooth((315 - reach) / 19);
    for (let j = 0; j < count; j++) {
      const branch = j ? (pick() - 0.5) * spread : 0;
      const root = a + twist + branch * (0.35 + 0.45 * fork) + (pick() - 0.5) * 0.038;
      const leaf = a + branch * (1 - 0.84 * fork);
      const thread = {
        u: Math.cos(leaf),
        v: Math.sin(leaf),
        ox: Math.cos(root),
        oy: Math.sin(root),
        radius: radiusAt(root) + 34 * pick(),
        reach: reach - 12 * fork + (pick() - 0.5) * (35 - 23 * fork),
        curl: curl + (pick() - 0.5) * (24 - 12 * fork),
        tension: 0.55 + 0.45 * pick(),
        phase: i * 2.41 + pick(),
        width: weight * (j ? 0.62 + pick() ** 2 * 2.74 : 3.65 + 2.8 * pick()),
        branch,
      };
      // On a small display the finer strands fall within the same pixel.
      if (!handheld || j < 3) threads.push(thread);
    }
  }

  // The gaze and the looser tissue have separate springs. Positions are
  // fractions of an eye radius. Keep this on the shared animation clock
  // so Canvas and WebGL agree during a handoff or a scrubbed preview.
  const rimPose = { x: 0, y: 0, twist: 0, breath: 0 };
  let rimVX = 0,
    rimVY = 0;

  function resetRim() {
    rimVX = rimVY = 0;
    rimPose.x = rimPose.y = rimPose.twist = rimPose.breath = 0;
  }

  function followRim(dt, micro, snap) {
    const offset = 0.168 / Math.max(1, Math.hypot(x, y));
    const goalX = offset * x,
      goalY = offset * y;
    if (snap) {
      rimPose.x = goalX;
      rimPose.y = goalY;
      rimVX = rimVY = 0;
    } else if (dt > 0) {
      const steps = Math.ceil(dt * 180);
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        rimVX += h * (529 * (goalX - rimPose.x) - 30 * rimVX);
        rimVY += h * (529 * (goalY - rimPose.y) - 30 * rimVY);
        rimPose.x += h * rimVX;
        rimPose.y += h * rimVY;
      }
    }
    // Bound overshoot through rapid reversals. Even at peak twist,
    // this keeps the inverse pigment mapping strictly one-to-one.
    const length = Math.hypot(rimPose.x, rimPose.y);
    if (length > 0.18) {
      rimPose.x *= 0.18 / length;
      rimPose.y *= 0.18 / length;
    }
    // Only motion across the gaze axis winds the fibers. The two slow
    // oscillations keep the tissue flexing gently between fixations.
    const turn = rimPose.x * rimVY - rimPose.y * rimVX;
    rimPose.twist = 0.044 * Math.tanh(3.9 * turn) + 0.009 * micro * Math.sin(seconds * 1.19);
    rimPose.breath = micro * (0.008 * Math.sin(seconds * 1.47) + 0.0042 * Math.sin(seconds * 2.32 + 0.73));
  }

  const rimSeed = seed;
  function drawRim() {
    // The registration must survive a texture upgrade without moving the fibers.
    seed = rimSeed;
    const rim = getCanvas('rim');
    rim.setTransform(
      rim.canvas.width / 1600,
      0,
      0,
      rim.canvas.height / 1600,
      rim.canvas.width / 2,
      rim.canvas.height / 2
    );
    rim.clearRect(-800, -800, 1600, 1600);
    rim.globalAlpha = 1;
    const shell = rim.createRadialGradient(0, -42, 140, 0, 0, 566);
    for (const [at, color] of [
      [0, '#000'],
      [0.57, '#021117'],
      [0.78, '#000306'],
      [0.87, '#010b10'],
      [0.96, '#00060a60'],
      [1, '#0000'],
    ])
      shell.addColorStop(at, color);
    disc(rim, 0, 0, 566, shell);
    // Tissue near the rim catches grazing light on one side, then recedes
    // into the background. No continuous stroke traces the silhouette.
    silver.printRim(rim);
    const arcs = handheld ? 210 : 530;
    for (let i = 0; i < arcs; i++) {
      const a = pick() * fullTurn;
      const r = 32 * pick() - 9;
      const sweep = 0.04 + 0.38 * pick();
      const light = 0.42 + 0.4 * Math.cos(a + 2.15);
      const width = 0.6 + 6 * pick() ** 3;
      rim.beginPath();
      for (let j = 0; j <= 20; j++) {
        const t = j / 20;
        const b = a + sweep * t;
        const radius = r + radiusAt(b) + 6 * Math.sin(5 * t + i) + pick();
        rim.lineTo(radius * Math.cos(b), radius * Math.sin(b));
      }
      rim.lineWidth = width;
      rim.strokeStyle = i % 3 ? '#75cfe1' : '#010409';
      rim.globalAlpha = i % 3 ? (0.01 + 0.17 * pick() ** 3) * light : 0.27;
      rim.stroke();
    }
    for (const { ox, oy, radius, width } of threads) {
      const x = ox * radius,
        y = oy * radius;
      const size = 9 + width * 5;
      const joint = rim.createRadialGradient(x, y, 0, x, y, size);
      joint.addColorStop(0, '#4c85961e');
      joint.addColorStop(1, '#20475a00');
      rim.globalAlpha = 0.36 - oy * 0.13;
      disc(rim, x, y, size, joint);
    }
  }

  // Canvas also positions the return cue when the 3D layer is active.
  function turnIris(x, y, focus, opening, redraw, spark, pull, micro) {
    const pulse = Math.sin(Math.PI * focus);
    const compression = 1 - pulse * 0.058;
    const nx = x * 0.34,
      ny = y * 0.34,
      nz = Math.sqrt(1 - nx * nx - ny * ny);
    const a = 1 - (nx * nx) / (1 + nz),
      b = (-nx * ny) / (1 + nz),
      d = 1 - (ny * ny) / (1 + nz);
    const breathe = lens ? 1 : 1 + micro * 0.014 * Math.sin(seconds * 1.31);
    gaze.style.transform = `translate(${x * travel * 100}%, ${y * travel * 100}%)
      matrix(${a},${b},${b},${d},0,0) scale(${irisScale * compression * breathe}) rotate(${lens ? 0 : micro * 0.46 * Math.sin(seconds * 1.01)}deg)`;
    if (!redraw) return;
    strands.clearRect(0, 0, 1080, 1080);
    silver.shadeRim(strands, handheld, rimPose);
    for (const { u, v, ox, oy, radius, curl, reach, tension, width, branch, phase } of threads) {
      const root = blend(reach * compression, 540 * (0.27 + (0.14 * (tension - 0.55)) / 0.45), opening);
      const startX = 540 + x * 115 + (a * u + b * v) * root;
      const startY = 540 + y * 115 + (b * u + d * v) * root;
      // A tangential tug twists the bundle. Short strands lie flatter
      // against the pigment while the opposite side stretches taut.
      const freedom = 1 - smooth((radius / 540 - 0.82) / 0.175);
      const shear = (ox * rimPose.y - oy * rimPose.x + rimPose.twist) * 540 * 0.36 * freedom;
      const squeeze = ox * rimPose.x + oy * rimPose.y;
      const endX = 540 + ox * radius - oy * shear;
      const endY = 540 + oy * radius + ox * shear;
      const dx = endX - startX,
        dy = endY - startY;
      const aligned = guide ? smooth((u * guide.x + v * guide.y - 0.87) / 0.12) : 0;
      const slack = clamp(0.51 + 0.4 * (u * x + v * y) + squeeze * 1.28) * (1 - 0.8 * pull * aligned);
      const bend = curl * (0.37 + slack * 1.63) + Math.sin(phase + seconds * (1.6 - tension)) * slack * 19;
      const give = 32 + 72 * (1 - tension);
      // Bend across the current chord only. Its four control points
      // then stay in order even when the iris crowds the outer edge.
      const span = Math.max(1, Math.hypot(dx, dy));
      const acrossX = -dy / span,
        acrossY = dx / span;
      const room = smooth((span / 540 - 0.11) / 0.29);
      const flex = 0.18 + 0.82 * room;
      const drag = (acrossX * inertiaX + acrossY * inertiaY) * give;
      const cx = startX + dx * 0.33 + acrossX * (bend + drag) * flex;
      const cy = startY + dy * 0.33 + acrossY * (bend + drag) * flex;
      const twist =
        branch * 315 +
        bend * 0.6 +
        slack * 32 * Math.sin(seconds * 0.9 + phase * 2) +
        shear * 0.84 +
        squeeze * 74 * Math.sin(phase);
      const ex = startX + dx * 0.72 + acrossX * twist * flex;
      const ey = startY + dy * 0.72 + acrossY * twist * flex;
      // Simulate the rolling highlight of the 3D filament on small screens.
      // Reuse the same oscillation for its projected width and exposure.
      const roll = Math.sin(phase + seconds * 0.8);
      const thickness = width * (0.84 + 0.73 * slack) * (0.94 + 0.12 * roll) * (0.36 + 0.64 * room);
      strands.beginPath();
      strands.moveTo(startX, startY);
      strands.bezierCurveTo(cx, cy, ex, ey, endX, endY);
      if (!handheld || width > 3) {
        strands.globalAlpha = 0.82;
        strands.lineWidth = 2.35 * thickness;
        strands.strokeStyle = '#021018';
        strands.stroke();
      }
      strands.globalAlpha = (0.36 - 0.14 * v) * tension * (1 + 0.23 * roll) * (1 + squeeze * 1.43);
      strands.lineWidth = thickness;
      strands.strokeStyle = '#61bdcf';
      strands.stroke();
      if (width > 2) {
        strands.lineWidth = thickness * (0.43 + 0.1 * roll);
        strands.strokeStyle = sheen;
        strands.stroke();
      }
      // Clicking a heading sends a pulse back along its taut fibers.
      let beam, p;
      if (pulse > 0.02) {
        beam = pulse;
        p = 1 - focus + (tension - 0.78) * 0.36;
      } else if (aligned && spark > 0.27 && spark < 0.42) {
        beam = 0.75 * aligned;
        p = (spark - 0.27 - (0.03 * (1 - tension)) / 0.45) / 0.12;
      } else {
        beam = 0.42 * smooth((Math.sin(phase * 5) - 0.35) / 0.63);
        p = 1.18 - 2.25 * ((seconds * (0.27 + 0.08 * (1 - tension)) + phase * 0.31) % 1);
      }
      if (beam > 0.02 && p > 0 && p < 1) {
        strands.globalAlpha = beam * tension * Math.sin(p * Math.PI);
        strands.lineWidth = 0.55 * width + 1;
        strands.strokeStyle = '#89f5ff';
        strands.beginPath();
        for (let j = -2; j <= 2; j++) {
          const q = clamp(p + j * 0.034);
          strands.lineTo(cubic(startX, cx, ex, endX, q), cubic(startY, cy, ey, endY, q));
        }
        strands.stroke();
      }
    }
  }

  // The same relief field supplies the low-power view and the 3D mesh.
  const field = new Image();
  field.src = (handheld ? 'assets/stroma-small.jpg' : 'assets/stroma.jpg') + version;
  const iris = getCanvas('iris');
  let textureStart = Infinity,
    texture = 0,
    fieldReady = false,
    softPrint = null,
    detailReady = false;
  function drawIris(level) {
    texture = level;
    const ctx = iris;
    ctx.save();
    ctx.translate(800, 800);
    ctx.clearRect(-512, -512, 1024, 1024);
    const base = ctx.createRadialGradient(0, 0, 170, 0, 0, 505);
    base.addColorStop(0, '#000');
    base.addColorStop(0.35, '#07202d');
    base.addColorStop(0.8, '#021625');
    base.addColorStop(1, '#020c1000');
    disc(ctx, 0, 0, 505, base);
    if (level || softPrint) {
      ctx.globalCompositeOperation = 'lighter';
      if (fieldReady) {
        ctx.globalAlpha = (silver.stock ? 0.17 : 0.94) * level;
        ctx.drawImage(field, -510, -510, 1020, 1020);
      }
      if (softPrint && level < 1) {
        ctx.globalAlpha = 1 - level;
        ctx.drawImage(softPrint, -559, -559, 1118, 1118);
      }
      if (silver.stock) {
        ctx.globalAlpha = level;
        ctx.drawImage(silver.stock, -559, -559, 1118, 1118);
      }
      if (level === 1) softPrint = null;
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = 1;
      const limbus = ctx.createRadialGradient(0, 0, 388, 0, 0, 493);
      limbus.addColorStop(0, '#000');
      limbus.addColorStop(1, '#0000');
      ctx.fillStyle = limbus;
      ctx.fillRect(-512, -512, 1024, 1024);
    }
    ctx.restore();
  }

  const columns = Array.from({ length: 96 }, (_, i) => ({
    angle: (fullTurn * i) / 96,
    phase: random(),
    start: 2 * Math.floor((random() * codeStream.length) / 2),
    speed: 35 + random() * 92,
  }));

  function rain(seconds, pupil, spark, cue, strength, micro) {
    const ctx = code;
    ctx.save();
    ctx.clearRect(0, 0, 1000, 1000);
    ctx.translate(500, 500);
    const codeWeight = window.studies?.codeWeight ?? 1;
    // A dim second layer flexes under the surface as the pupil breathes.
    // Small screens use the same relief texture without running WebGL.
    if (fieldReady && texture) {
      ctx.save();
      const size = 452 + micro * 8 * Math.cos(seconds * 1.16) + (pupil - 191) * 0.12;
      ctx.rotate(micro * 0.012 * Math.sin(seconds * 1.53));
      ctx.globalAlpha = (silver.stock ? 0.1 : 0.17) * texture;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(field, -size, -size, size * 2, size * 2);
      ctx.restore();
    }
    const direction = guide ? Math.atan2(guide.x, -guide.y) : Math.atan2(x, -y);
    columns.forEach(({ angle, phase, speed, start }, i) => {
      const aim = strength ? strength * Math.max(0, Math.cos(angle - direction)) ** 18 : 0;
      const offset = phase * 256 - seconds * speed * 0.63;
      const light = 0.5 + 0.5 * Math.sin(seconds * 1.6 + phase * 29);
      ctx.save();
      ctx.rotate(angle);
      for (let bit = 0; bit < 8; bit++) {
        const row = (offset + bit * 32) / 256;
        const f = row - Math.floor(row);
        const r = pupil + 10 + f * (445 - pupil);
        const exposed = Math.sin(f * 6 + phase * 21) ** 4;
        const flash =
          (aim ? aim * smooth(1 - Math.abs(spark - 0.04 - 0.24 * f - 0.05 * phase) * 10) : 0) +
          (cue ? 1.32 * cue * exposed * (1 - smooth(f / 0.61)) : 0);
        const brightness =
          Math.sin(Math.PI * f) * (0.035 + exposed * light * (0.25 + 0.61 * (bit / 7) ** 2) + flash);
        if (brightness < 0.05) continue;
        ctx.globalAlpha = Math.min(1, brightness * codeWeight);
        const digit = (start + bit - 8 * Math.floor(row)) % codeStream.length;
        const tint = i % 4 && flash < 0.21 ? 0 : codeStream.length;
        const size = 17 + 8 * phase;
        ctx.drawImage(
          glyphs,
          (digit + tint) * 32,
          0,
          32,
          48,
          Math.sin(f * 5 + phase * 21) * 7 - size * 0.34,
          -r - size * 0.5,
          size * 0.68,
          size
        );
      }
      ctx.restore();
    });
    const edge = ctx.createRadialGradient(0, 0, pupil, 0, 0, pupil + 52);
    edge.addColorStop(0, '#000');
    edge.addColorStop(0.39, '#000204ac');
    if (cue) edge.addColorStop(0.6 + 0.16 * cue, 'rgba(57,231,255,' + cue * 0.44 + ')');
    edge.addColorStop(1, '#00060900');
    disc(ctx, 0, 0, pupil + 52, edge);
    ctx.restore();
  }

  // Only the viewport changes the untransformed size and center of the eye.
  let diameter, centerY;
  function resize() {
    diameter = camera.offsetWidth;
    centerY = camera.offsetTop + diameter / 2;
    // Leave room for the preview beside the rim, or below it on portrait
    // screens. Measure once on resize, never during a camera frame.
    const limit =
      innerWidth > innerHeight ? Math.min(innerWidth * 0.78, innerHeight * 1.06) : innerHeight * 0.64;
    camera.style.setProperty('--preview-limit', limit / diameter);
    if (progress) arrange();
    if (passage.canvas.width > 1) fitPassage();
  }

  function fitPassage() {
    const density = Math.min(devicePixelRatio, handheld ? 1 : 1.4, 1920 / Math.max(innerWidth, innerHeight));
    passage.canvas.width = Math.round(innerWidth * density);
    passage.canvas.height = Math.round(innerHeight * density);
    passage.scale(density, density);
    // Keep the network continuous across the frame, even beneath the copy.
    shade = passage.createLinearGradient(0, 0, innerWidth, 0);
    shade.addColorStop(0, '#0008');
    shade.addColorStop(0.08, '#000c');
    shade.addColorStop(narrow ? 0.81 : 0.425, '#000d');
    shade.addColorStop(narrow ? 0.9 : 0.56, '#0005');
    shade.addColorStop(narrow ? 0.95 : 0.63, '#0000');
  }

  const pausedMotion = () => document.body.classList.contains('paused');

  // Canvas remains interactive while the worker prepares its own context.
  // Keep at most one frame in flight and drop superseded pointer positions.
  async function upgrade() {
    if (
      mode === 'canvas' ||
      handheld ||
      navigator.connection?.saveData ||
      pausedMotion() ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !HTMLCanvasElement.prototype.transferControlToOffscreen ||
      !window.createImageBitmap
    )
      return releaseRenderer();
    if (document.hidden)
      await new Promise(resolve => document.addEventListener('visibilitychange', resolve, { once: true }));
    const canvas = document.createElement('canvas');
    canvas.id = 'lens';
    let worker;
    function fallback() {
      releaseRenderer();
      worker?.terminate();
      nextLens = lens = null;
      camera.classList.remove('dimensional');
      canvas.remove();
      drawnX = -2;
      lastRain = -1;
      refresh();
    }
    try {
      const screen = canvas.transferControlToOffscreen();
      // ImageBitmap textures are uploaded with their original orientation.
      const bitmap = source => createImageBitmap(source, { imageOrientation: 'flipY' });
      const [relief, digits, print] = await Promise.all([
        bitmap(field),
        bitmap(glyphs),
        bitmap(silver.stock || field),
      ]);
      worker = new Worker('./lens.js' + version, { type: 'module' });
      worker.onerror = fallback;
      worker.onmessage = ({ data }) => {
        if (data === 'fallback') return fallback();
        if (data.ready) nextLens = { canvas, send: latestFrame(worker, fallback) };
        if (data === 'painted' && nextLens) {
          nextLens.ready = true;
          if (wake.pending()) revealLens(performance.now());
          releaseRenderer();
        }
      };
      worker.postMessage({ canvas: screen, threads, field: relief, digits, print }, [
        screen,
        relief,
        digits,
        print,
      ]);
    } catch (error) {
      console.warn('Using Canvas for the iris.', error);
      fallback();
    }
  }

  function revealLens(now) {
    lens = nextLens;
    nextLens = null;
    blendUntil = wake.pending() ? now : now + 250;
    camera.insertBefore(lens.canvas, gaze);
    camera.classList.add('dimensional');
  }

  // Anchor the navigation, scroll positions and visible fiber junctions
  // to the same headings. The final two stops must remain distinct even
  // on a tall screen where the whole last chapter fits above the links.
  const bioPanel = document.getElementById('about');
  const map = document.getElementById('neurons');
  map.inert = true;
  const chapters = [...bioPanel.querySelectorAll('h2, h3, .bio-links')];
  const nodes = chapters.map((heading, i) => {
    const button = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = !i ? 'My name' : heading.getAttribute('aria-label') || heading.textContent;
    if (!heading.id) heading.id = 'bio-' + i;
    heading.tabIndex = -1;
    button.setAttribute('aria-controls', heading.id);
    // Reveal the core only after its own bundle has reached the junction.
    button.style.setProperty('--join', (0.08 + (0.56 * i) / (chapters.length - 1)).toFixed(3));
    button.append(label);
    map.append(button);
    const node = { button, heading, i, x: 0, y: 0, stop: 0 };
    button.addEventListener('click', () => {
      heading.focus({ preventScroll: true });
      bioPanel.scrollTo({ top: node.stop, behavior: pausedMotion() ? 'instant' : 'smooth' });
      cue('select');
    });
    return node;
  });
  let chapter,
    position = 0,
    drawnPosition = -1;
  function locateChapter() {
    const y = bioPanel.scrollTop;
    // A smooth scroll can settle one CSS pixel below the rounded extent.
    const i = Math.max(
      0,
      nodes.findLastIndex(node => y >= node.stop - 1)
    );
    const from = nodes[i],
      to = nodes[i + 1];
    position = i + (to ? clamp((y - from.stop) / Math.max(1, to.stop - from.stop)) : 0);
    // Let the label follow the chapter already occupying the reading area.
    // Keep the light continuous, even at the short stops near the end.
    const current = to && position - i > 0.78 && to.stop - y < bioPanel.clientHeight * 0.2 ? to : from;
    if (chapter !== current) {
      chapter?.button.removeAttribute('aria-current');
      current.button.setAttribute('aria-current', 'location');
      chapter = current;
    }
    // Paused motion has no frame loop. Follow direct scroll input only.
    if (pausedMotion() && progress === 1 && drawnPosition !== position) dive(progress, seconds);
  }
  function measureChapters() {
    const height = bioPanel.clientHeight;
    const range = Math.max(0, bioPanel.scrollHeight - height);
    const room = Math.min(height * 0.25, range / (nodes.length - 1));
    nodes.at(-1).stop = range;
    for (let i = nodes.length - 2; i > 0; i--) {
      nodes[i].stop = Math.round(
        Math.min(nodes[i].heading.offsetTop - height * 0.06, nodes[i + 1].stop - room)
      );
    }
    locateChapter();
  }
  bioPanel.addEventListener('scroll', locateChapter, { passive: true });
  const reflow = new ResizeObserver(measureChapters);

  // One continuous bundle passes through all chapters. The side branches
  // fan out beyond the frame. None of them terminate in the text column.
  const paths = [];
  const openingTurn = 0.28;
  let narrow, shade;
  function arrange() {
    const w = innerWidth,
      h = innerHeight;
    narrow = matchMedia('(max-width:650px) and (max-aspect-ratio:6/5), (max-aspect-ratio:4/5)').matches;
    paths.length = 0;
    const tip = (x, y) => ({ x: w * x, y: h * y });
    const gap = (h * 0.73) / (nodes.length - 1);
    for (const node of nodes) {
      const i = node.i;
      node.x = narrow ? w - 31 : w * (0.707 + 0.079 * Math.sin(i * 1.69 - 0.87));
      node.y = h * 0.135 + gap * i;
      node.button.style.left = node.x + 'px';
      node.button.style.top = node.y + 'px';
    }
    nodes.forEach((node, i) => {
      const t = node.y / h;
      const slope = ((nodes[i + 1] || node).x - (nodes[i - 1] || node).x) / 6;
      node.slope = slope;
      if (i) paths.push({ root: nodes[i - 1], tip: node, link: true });
      else paths.push({ root: node, tip: tip(0.86, -0.27) });
      const direction = i % 2 ? -1 : 1;
      paths.push({ root: node, tip: tip(-0.22, t + 0.35 * Math.sin(1.8 * i - 0.52)), direction });
      paths.push({ root: node, tip: tip(1.28, t - 0.39 * direction), direction: -direction });
    });
    paths.push({ root: nodes.at(-1), tip: tip(0.54, 1.28) });
    // Match bundles in their original order around the pupil. The outer
    // end of every strand stays on the outside as it finds its branch.
    for (const path of paths) {
      const { root, tip, link } = path;
      const edge = link && root.y + tip.y < h ? root : tip;
      path.outward = edge === tip;
      path.angle = (Math.atan2(edge.y - h / 2, edge.x - w / 2) - openingTurn + fullTurn) % fullTurn;
    }
    paths.sort((a, b) => a.angle - b.angle);
    measureChapters();
  }

  const blend = (a, b, t) => a + (b - a) * t;
  const cubic = (a, b, c, d, t) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * t * (u * b + t * c) + t * t * t * d;
  };

  // Split the cubic at q so a highlight follows the exact curve of its fiber.
  function trace(ax, ay, cx, cy, ex, ey, x, y, q) {
    const u = 1 - q;
    passage.beginPath();
    passage.moveTo(ax, ay);
    passage.bezierCurveTo(
      blend(ax, cx, q),
      blend(ay, cy, q),
      u * u * ax + 2 * u * q * cx + q * q * ex,
      u * u * ay + 2 * u * q * cy + q * q * ey,
      x,
      y
    );
  }

  // An opaque optical core reaches the viewport corners before the chapter
  // fibers come into view. Keep this layer outside #passage, whose light
  // theme intentionally inverts the fiber colors. Reuse a single texture.
  let apertureCover, pendingDive;
  function makeCover() {
    const plate = document.createElement('canvas');
    plate.id = 'pupil-immersion';
    plate.setAttribute('aria-hidden', 'true');
    plate.width = plate.height = 768;
    Object.assign(plate.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '768px',
      height: '768px',
      zIndex: '6',
      pointerEvents: 'none',
      transformOrigin: '0 0',
    });
    const c = plate.getContext('2d');
    c.translate(384, 384);
    // A slightly rough edge keeps the dilating pupil attached to the
    // live fibers as it overtakes the iris. No moving points of light.
    const falloff = c.createRadialGradient(0, 0, 316, 0, 0, 383);
    falloff.addColorStop(0, '#000');
    falloff.addColorStop(0.54, '#000f');
    falloff.addColorStop(0.73, '#000a');
    falloff.addColorStop(1, '#0000');
    disc(c, 0, 0, 384, falloff);
    for (const { u, v, width, phase } of threads) {
      const len = 365 + 10 * Math.sin(phase);
      c.beginPath();
      c.moveTo(338 * u, 338 * v);
      c.lineTo(len * u, len * v);
      c.lineCap = 'round';
      c.lineWidth = width * 1.15;
      c.strokeStyle = '#0004';
      c.stroke();
    }
    document.body.append(plate);
    return plate;
  }
  function immerse(t, amount) {
    if (!amount || t <= 0.09 || t >= 0.84) {
      if (apertureCover && !apertureCover.hidden) apertureCover.hidden = true;
      return;
    }
    const cover = (apertureCover ??= makeCover());
    const widen = smooth((t - 0.27 + 0.115 * amount) / (0.3 + 0.025 * amount));
    const center = (1 - smooth((t - 0.1) / 0.16)) * travel * diameter;
    const cx = innerWidth * 0.5 + x * center;
    const cy = centerY + y * center;
    const farthest = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    const core = diameter * irisScale * 0.9375 * (0.13 + 0.14 * smooth((t - 0.11) / 0.23));
    const radius = blend(core, farthest * 1.115, widen);
    const release = smooth((t - 0.425 - 0.16 * amount) / 0.255);
    const alpha = smooth(amount / 0.86) * smooth((t - 0.09) / 0.072) * (1 - release);
    cover.hidden = alpha <= 0.001;
    cover.style.opacity = alpha.toFixed(4);
    cover.style.transform =
      'translate3d(' + (cx - radius) + 'px,' + (cy - radius) + 'px,0) scale(' + radius / 384 + ')';
    // Keep the live iris visible around the expanding pupil. Once the
    // aperture fills the screen the network can continue on its normal path.
    return Math.min(6.67, radius / Math.max(1, diameter * 0.311)) * smooth(amount / 0.82);
  }

  let swayX = 0,
    swayY = 0;
  function dive(progress, seconds, pupilZoom = 0) {
    const w = innerWidth,
      h = innerHeight;
    // Same projection as the live iris. At handoff the roots are still
    // inside its black opening, and the outer tips have left the viewport.
    const zoom = 1 / (1 - 0.85 * smooth((progress - 0.14) / 0.52));
    const open = smooth((progress - 0.11) / 0.34);
    const gather = smooth((progress - 0.48) / 0.46);
    const fade = smooth((progress - 0.308) / 0.206);
    if (progress < 0.61 || progress !== drawnDive)
      scene.style.setProperty('--zoom', Math.max(zoom, pupilZoom));
    if (progress !== drawnDive) {
      scene.style.setProperty('--surface', 1 - smooth((progress - 0.447) / 0.16));
      document.body.style.setProperty('--inside', smooth((progress - 0.76) / 0.24));
      if (progress >= 0.94 !== drawnDive >= 0.94) {
        bioPanel.classList.toggle('revealed', progress >= 0.94);
        map.inert = progress < 0.94;
      }
      drawnDive = progress;
    }
    // The network is invisible through the first part of the iris transition.
    // Release its backing store on the way out, including a reduced-motion exit.
    if (!fade) {
      if (passage.canvas.width > 1) {
        passage.canvas.width = passage.canvas.height = 1;
        shade = null;
      }
      return;
    }
    if (passage.canvas.width === 1) fitPassage();
    passage.clearRect(0, 0, w, h);
    // Move the bundles in depth, keeping the chapter controls anchored.
    const ease = 1 - Math.exp(-0.007 * (last - lastDive));
    swayX += (targetX - swayX) * ease;
    swayY += (targetY - swayY) * ease;
    const size = Math.min(w, h);
    const radius = diameter * zoom * 0.5;
    const section = Math.floor(position);
    const travel = position - section;
    const scroll = position * 0.87;
    const turn = gather * openingTurn;
    const cos = Math.cos(turn),
      sin = Math.sin(turn);
    const step = nodes[1].y - nodes[0].y;
    let activePath;
    passage.lineCap = 'round';
    passage.globalCompositeOperation = 'lighter';
    let previous;
    for (let i = 0; i < threads.length; i++) {
      const { u, v, ox, oy, tension, curl, reach, width: gauge, phase: offset } = threads[i];
      const path = paths[Math.floor((i * paths.length) / threads.length)];
      const { root, tip, link, direction, outward } = path;
      const lead = link && path !== previous;
      previous = path;
      const depth = (tension - 0.55) / 0.45;
      const sway = Math.sin(seconds * 0.66 + offset + scroll);
      const breath = Math.cos(seconds * 0.42 + root.i * 0.8 - scroll);
      // Nearer fibers settle first. A small delay between chapters makes
      // the junctions form in reading order, also on the way back out.
      const t = smooth((progress - 0.48 - root.i * 0.014 - depth * 0.026) / 0.344);
      // Continue each real iris strand through the widening aperture.
      const dx = ox * cos - oy * sin,
        dy = ox * sin + oy * cos;
      const inner = radius * blend(reach / 540, 0.298 + 0.149 * depth, open);
      const outer = radius * (0.97 + gather * (depth - 0.5) * 0.94);
      const ix = (u * cos - v * sin) * inner,
        iy = (v * cos + u * sin) * inner;
      const ax = blend(w / 2 + (outward ? ix : dx * outer), root.x, t);
      const ay = blend(centerY + (outward ? iy : dy * outer), root.y, t);
      const drift = link ? 0 : size * (0.0022 * curl + 0.012 * sway);
      const bx = blend(w / 2 + (outward ? dx * outer : ix), tip.x + drift, t);
      const by = blend(centerY + (outward ? dy * outer : iy), tip.y + drift * 1.5, t);
      // A shared tangent at every junction keeps the bright central line
      // continuous. Slack and parallax move only the surrounding threads.
      const pull = (depth - 0.35) * 0.055;
      const bow = lead ? 0 : size * (0.002 * curl + 0.015 * sway + 0.016 * breath - swayX * pull);
      const arc = radius * open * (0.022 * sway + 0.002 * curl) * (1 - gather);
      let cx, cy, ex, ey;
      if (link) {
        const spread = bow * (narrow ? 0.47 : 0.76);
        cx = root.x + root.slope + spread;
        cy = root.y + step * 0.33;
        ex = tip.x - tip.slope + spread * 0.64;
        ey = tip.y - step * 0.33;
      } else {
        const lift = size * ((direction || 0) * 0.18 + 0.0016 * curl + 0.023 * breath - swayY * pull);
        cx = root.x + (tip.x - root.x) * 0.19 + bow;
        cy = root.y + (tip.y - root.y) * 0.28 + lift;
        ex = tip.x - (tip.x - root.x) * 0.34 - bow * 1.7;
        ey = tip.y - (tip.y - root.y) * 0.38 - lift * 1.4 + drift;
      }
      const bend = curl * zoom * (1 - gather);
      cx = blend(ax + (bx - ax) * 0.29 - v * bend, cx, t);
      cy = blend(ay + (by - ay) * 0.29 + u * bend, cy, t);
      ex = blend(bx + (ax - bx) * 0.23 + dy * arc, ex, t);
      ey = blend(by + (ay - by) * 0.23 - dx * arc, ey, t);
      const distance = Math.abs(position - root.i);
      const strength = smooth(1 - distance);
      const current = link && root.i === section;
      const ink = fade * (0.22 + depth * 0.53);
      const width = blend(0.37 + gauge * zoom * 0.33, lead ? 1.35 : 0.27 + gauge * 0.24, t);
      passage.beginPath();
      passage.moveTo(ax, ay);
      passage.bezierCurveTo(cx, cy, ex, ey, bx, by);
      // Keep a translucent tapered sheath on the thick iris fibers. Both
      // edges of the ribbon meet at the same two anchors, even in motion.
      if (t < 1 || gauge > 3) {
        const depthWidth = width * blend(1.8, 2.4 + 0.75 * breath, t);
        const normal = depthWidth / Math.max(1, Math.hypot(bx - ax, by - ay));
        const nx = (ay - by) * normal,
          ny = (bx - ax) * normal;
        const taper = 0.5 + 0.32 * sway;
        passage.bezierCurveTo(
          ex + nx * taper,
          ey + ny * taper,
          cx + nx * (1.5 - taper),
          cy + ny * (1.5 - taper),
          ax,
          ay
        );
        passage.fillStyle = '#56b1c6';
        passage.globalAlpha = ink * blend(0.35, 0.1 + 0.16 * strength, t);
        passage.fill();
        passage.beginPath();
        passage.moveTo(ax, ay);
        passage.bezierCurveTo(cx, cy, ex, ey, bx, by);
      }
      passage.lineWidth = width * (0.6 + 0.4 * t);
      passage.strokeStyle = lead ? '#86eaff' : i % 6 ? '#68bfd8' : '#cafaff';
      passage.globalAlpha = blend(
        ink * 0.67,
        lead ? 0.38 : ink * (0.17 + 0.21 * strength + (current ? 0.13 : 0)),
        t
      );
      passage.stroke();
      if (lead && current) activePath = [ax, ay, cx, cy, ex, ey, bx, by];
      // Light spills a short way into each branch as the reader passes a
      // junction. Track the same curve in both directions of scroll.
      if (!link && strength && gauge > 3 && t > 0.8) {
        const end = (0.065 + 0.16 * distance) * (1 + 0.19 * sway);
        const x = cubic(ax, cx, ex, bx, end),
          y = cubic(ay, cy, ey, by, end);
        trace(ax, ay, cx, cy, ex, ey, x, y, end);
        const halo = passage.createLinearGradient(ax, ay, x, y);
        halo.addColorStop(0, '#8cf6ff');
        halo.addColorStop(1, '#19bfe900');
        passage.strokeStyle = halo;
        passage.lineWidth = width * 2.2;
        passage.globalAlpha = strength * smooth((t - 0.8) * 5) * (0.46 + 0.09 * breath);
        passage.stroke();
      }
      // Short highlights travel inward on the outer fibers.
      const phase = (seconds * (0.1 + depth * 0.09) + i * 0.618 + scroll * 0.13) % 1;
      const q = link ? phase : 1 - phase;
      const energy = ink * blend(0.15, (0.39 + 0.7 * strength) * Math.sin(phase * Math.PI), gather);
      if (energy > 0.085) {
        const px = cubic(ax, cx, ex, bx, q),
          py = cubic(ay, cy, ey, by, q);
        const r = Math.min(2.3, width * 1.43);
        passage.globalAlpha = energy * 0.16;
        disc(passage, px, py, r * 3.4, '#35e2ff');
        const tail = clamp(q + (link ? -0.045 : 0.019));
        passage.beginPath();
        passage.moveTo(cubic(ax, cx, ex, bx, tail), cubic(ay, cy, ey, by, tail));
        passage.lineTo(px, py);
        passage.strokeStyle = '#9defff';
        passage.lineWidth = r;
        passage.globalAlpha = energy * 0.68;
        passage.stroke();
        passage.globalAlpha = energy;
        disc(passage, px, py, r, '#c6fbff');
      }
    }
    if (gather > 0) {
      passage.globalCompositeOperation = 'destination-out';
      passage.globalAlpha = gather;
      passage.fillStyle = shade;
      passage.fillRect(0, 0, w, h);
    }
    if (progress > 0.76) {
      const visible = smooth((progress - 0.76) / 0.24);
      const anchor = nodes[section];
      let x = anchor.x,
        y = anchor.y;
      if (activePath) {
        const [ax, ay, cx, cy, ex, ey, bx, by] = activePath;
        x = cubic(ax, cx, ex, bx, travel);
        y = cubic(ay, cy, ey, by, travel);
        trace(ax, ay, cx, cy, ex, ey, x, y, travel);
        passage.globalCompositeOperation = 'lighter';
        passage.globalAlpha = visible * 0.87;
        passage.strokeStyle = '#8ef4ff';
        passage.lineWidth = 1.65;
        passage.stroke();
      }
      // The moving light always lies on the centerline. Mask the node
      // interiors last so no passing strand or spark crosses a button.
      passage.globalCompositeOperation = 'lighter';
      passage.globalAlpha = visible;
      const breath = Math.sin(seconds * 1.44) + 0.23 * Math.sin(seconds * 2.89 + 0.45);
      const radius = (narrow ? 27 : 48) * (1 + 0.046 * breath);
      const glow = passage.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, '#c8ffff');
      glow.addColorStop(0.16, '#3ee8ff9c');
      glow.addColorStop(0.47, '#0fbfe538');
      glow.addColorStop(1, '#00add500');
      disc(passage, x, y, radius, glow);
      disc(passage, x, y, 2.75, '#f0ffff');
      passage.globalCompositeOperation = 'destination-out';
      passage.globalAlpha = 1;
      for (const node of nodes) disc(passage, node.x, node.y, 10, '#000');
    }
    drawnPosition = position;
    passage.globalCompositeOperation = 'source-over';
    passage.globalAlpha = 1;
  }

  let age = 0,
    renderTime = 0;
  let watching = false,
    sparkStart = 0;
  let preparing = false,
    rimReady = false;
  let seconds = 0;
  let pace = 1;
  let last = 0;
  let frame = 0;
  let targetX = 0;
  let targetY = 0;
  let panX = 0;
  let panY = 0;
  let lagX = 0;
  let lagY = 0;
  let x = 0;
  let y = 0;
  let drawnX = -2;
  let drawnY = -2;
  let pupil = 216;
  let velocityX = 0,
    velocityY = 0,
    inertiaX = 0,
    inertiaY = 0;
  let near = false;
  let pointing = false,
    overPupil = false,
    cueStart = 0,
    cueLevel = 0;
  let nextGlance = 1.3,
    glanceAt = -2,
    glanceHold = 0.25;
  let driftX = 0;
  let driftY = 0;
  let progress = 0;
  let lastRain = -1;
  let lastThreads = 0;
  let lastDive = 0;
  let drawnDive = 0;
  let focusTime = 0;
  let drawnFocus = 0;
  let guide;

  // The light follows the selected heading even as the pupil tracks the
  // pointer. Keep the direction through the click, after the label clears.
  function preview(x, y, proximity = 0) {
    if (x || y) {
      if (!guide || guide.x !== x || guide.y !== y || guide.pressed) guide = { x, y, start: age };
      guide.proximity = proximity;
    } else if (!guide?.pressed) guide = undefined;
  }

  function commit() {
    if (!guide) return;
    guide.start = age;
    guide.pressed = true;
  }

  // Test the resting opening so the contraction can't turn its own hover off.
  function pupilCue(dt, paused) {
    let inside = false;
    if (pointing && !paused && !progress && !panX && !panY) {
      const dx = (targetX * innerWidth) / 2 - x * travel * diameter;
      const dy = targetY * (targetY < 0 ? centerY : innerHeight - centerY) - y * travel * diameter;
      const radius = (diameter * irisScale * 0.9375 * pupil) / 1000;
      inside = Math.hypot(dx, dy) < radius * (overPupil ? 1.06 : 1);
    }
    if (inside && !cueLevel) cueStart = seconds;
    overPupil = inside;
    // Keep the rhythm across small pointer corrections. Release softly on exit.
    cueLevel = paused ? 0 : clamp(cueLevel + dt * (inside ? 8 : -5));
    if (!cueLevel) return 0;
    const t = (seconds - cueStart) % 1.46;
    return smooth(cueLevel) * smooth(t / 0.2) * (1 - smooth((t - 0.32) / 0.68));
  }

  function paint(now, force = false) {
    const studio = window.studies;
    if (studio?.frozen && !force) {
      last = now;
      frame = 0;
      return;
    }
    if (!force) studio?.render(now, { pupil, x, y });
    // During preparation the front layer is fully opaque. Paint the static
    // fallback once and send the first pose to the worker as soon as it asks.
    // Repainting hidden fibers here competes with the first visible smoke.
    const preparingEye = wake.pending() && (!texturesSettled || (!force && !nextLens));
    const veiled = !force && !nextLens && studio?.pose?.opacity === 0;
    if ((preparingEye || veiled) && !pausedMotion()) {
      last = Math.max(last, now);
      frame = requestAnimationFrame(paint);
      return;
    }
    const panning = beforePaint?.(now);
    const elapsed = last ? Math.max(0, (now - last) / 1000) : 0;
    const seek = pendingDive;
    pendingDive = undefined;
    const playback = studio?.frozen || seek !== undefined ? 0 : studio?.rate || 1;
    const dt = Math.min(elapsed, 0.05) * playback;
    last = Math.max(last, now);
    const paused = pausedMotion();
    const bio = document.body.dataset.view === 'about';
    // Use visible time for guides and texture loading, bounded steps for springs.
    age += (studio?.frozen ? 0 : elapsed) * (studio?.rate || 1);
    if (guide && (paused || bio || (guide.pressed && age - guide.start >= 0.42))) guide = undefined;
    if (!rimReady) {
      drawRim();
      rimReady = true;
    }
    // Late relief joins the already visible iris. Limit full-canvas redraws
    // to changes large enough to see, including the final full-strength pose.
    if (texture < 1 && age >= textureStart) {
      const level = paused ? 1 : smooth((age - textureStart) / 0.36);
      if (level === 1 || level - texture > 0.06) drawIris(level);
    }
    // Ease the shared clock so reading mode slows the rain and idle gaze in place.
    const selected = !!document.body.dataset.detail;
    const reading = studio?.readingGaze;
    const basePace = bio ? 0.78 : (reading?.pace ?? 1);
    const speed =
      basePace *
      (document.body.classList.contains('reading') ? 0.32 : selected ? 0.56 : 1) *
      (1 - 0.38 * (reading?.quiet || 0));
    pace += (speed - pace) * (1 - Math.exp(-5 * dt));
    if (!paused) seconds += dt * pace;
    // Warm the lens offscreen after the source textures have been decoded.
    if (detailReady && fieldReady && texture === 1 && !preparing && !paused) {
      preparing = true;
      upgrade();
    }
    const previous = progress;
    // Only the biography needs the chapter geometry. Measure it before the
    // first dive, including direct links and reduced-motion jumps.
    if ((bio || seek > 0) && !previous) {
      arrange();
      for (const part of bioPanel.children) reflow.observe(part);
    }
    const diverted = !bio && (document.body.dataset.view !== 'home' || !!studio?.pose);
    // The dive follows visible playback time, even on slow frames. A forced
    // redraw on resume must not charge time spent on pause to the dive.
    const diveStep = force ? 0 : elapsed * playback;
    progress = diverted
      ? 0
      : paused
        ? Number(bio)
        : (seek ?? clamp(progress + diveStep * (bio ? 0.66 : -1.06)));
    if (previous && !progress) reflow.disconnect();
    // Follow the display during the dive. Once settled, the slow background
    // needs about 30 paints per second, plus an immediate paint on resize.
    if (
      (progress || previous) &&
      (progress !== previous || force || now - lastDive >= (drawnPosition !== position ? 15 : 32))
    ) {
      const pupilZoom = immerse(progress, paused ? 0 : clamp(studio?.immersion ?? 0.86));
      dive(progress, seconds, pupilZoom);
      lastDive = now;
    }

    // One reversible clock for the eye's travel and the impulse on its fibers.
    focusTime = paused ? Number(selected) : clamp(focusTime + dt * (selected ? 1.45 : -1.9));
    const focus = smooth(focusTime);
    const moving = focus !== drawnFocus;
    if (moving) {
      camera.style.setProperty('--focus', smooth((focusTime - 0.13) / 0.87));
      drawnFocus = focus;
    }

    if (progress < 0.61) {
      // Count only requested animation time. A forced repaint can be the
      // first frame after a long pause, and the biography hides the eye.
      if (!force && !paused) renderTime += elapsed;
      // These are short fixation changes, independent of pointer response.
      // An intentional look cancels the drift. The aperture follows the
      // corrective movement slightly later than the gaze.
      const readingGaze = diverted && !studio?.pose ? reading : null;
      const micro =
        paused || bio || progress || studio?.pose
          ? 0
          : clamp(studio?.micro ?? 0.64) * (1 - 0.64 * (readingGaze?.quiet || 0));
      if (micro && dt && seconds > nextGlance && !nextLens) {
        glanceAt = seconds;
        nextGlance = seconds + 0.91 + random() * 1.68 + (1 - micro) * 1.28;
        glanceHold = 0.145 + 0.29 * random();
        const angle = random() * fullTurn;
        const range = (near || watching ? 0.22 : 1) * (0.049 + 0.063 * random());
        driftX = Math.cos(angle) * range;
        driftY = Math.sin(angle) * range * 0.78;
      }
      const since = seconds - glanceAt;
      const drift =
        micro * pace * (1 - 0.69 * smooth((since - glanceHold) / 0.14)) * (1 - smooth((since - 0.67) / 0.42));
      const correction = smooth((since - 0.058) / 0.094) * (1 - smooth((since - 0.2) / 0.48));
      let aimX = bio ? 0 : targetX + panX;
      let aimY = bio ? 0 : targetY + panY;
      if (readingGaze?.power) {
        // Preserve normal pointer tracking and add a saccade to the row's actual
        // visual centre. The pupil follows a fraction later through its own spring.
        const weight = readingGaze.power;
        aimX += (readingGaze.x - aimX) * weight;
        aimY += (readingGaze.y - aimY) * weight;
      }
      const pose = studio?.pose;
      if (pose) {
        aimX = pose.gazeX ?? aimX;
        aimY = pose.gazeY ?? aimY;
      }
      const distance = Math.hypot(aimX, aimY);
      const extent = Math.max(0.62 + 0.38 * smooth(distance), distance);
      // A fast saccade settles just past its target. A second slower spring
      // lets the loose strands catch up while both endpoints stay attached.
      const goalX = aimX / extent + (bio ? 0 : driftX * drift + lagX);
      const goalY = aimY / extent + (bio ? 0 : driftY * drift + lagY);
      const snap = studio?.snap || seek !== undefined;
      if (paused) {
        x = y = velocityX = velocityY = inertiaX = inertiaY = 0;
      } else if (snap) {
        x = goalX;
        y = goalY;
        velocityX = velocityY = inertiaX = inertiaY = 0;
      } else {
        const response = bio
          ? 31
          : 12 +
            22 * (studio?.response ?? 0.61) +
            (near ? 4 : 0) +
            6 * clamp(Math.hypot(goalX - x, goalY - y));
        const steps = Math.max(1, Math.ceil(dt * 180)),
          h = dt / steps;
        for (let i = 0; i < steps; i++) {
          velocityX += (response * (goalX - x) - 1.45 * velocityX) * response * h;
          velocityY += (response * (goalY - y) - 1.45 * velocityY) * response * h;
          x += velocityX * h;
          y += velocityY * h;
          inertiaX += (-velocityX - 10 * inertiaX) * h;
          inertiaY += (-velocityY - 10 * inertiaY) * h;
        }
      }
      if (paused) resetRim();
      else {
        followRim(dt, micro, snap);
        rimPose.breath += pose?.rimBreath ?? 0;
      }

      // Movement in any direction can send a pulse through the iris fibers.
      if (!watching && distance > 0.32) {
        watching = true;
        sparkStart = seconds;
      } else if (distance < 0.2) watching = false;
      const spark = guide ? (age - guide.start) % 1.74 : ((seconds - sparkStart) * 0.72) % 1;
      const strength = guide ? 1.5 : smooth((Math.hypot(x, y) - 0.14) / 0.48);
      const pull = guide?.pressed ? smooth(spark / 0.11) * (1 - smooth((spark - 0.11) / 0.31)) : 0;
      // Brief accommodation precedes the travelling highlight.
      const lock = watching ? 1 - smooth((seconds - sparkStart - 0.11) / 0.27) : 0;
      const breath =
        micro *
        (6.4 * Math.sin(seconds * 1.53 + 0.37 * Math.sin(seconds * 0.81)) +
          3.4 * Math.sin(seconds * 2.87) -
          10 * correction);
      // Ease into a small contraction as the pointer settles on the type.
      // The stronger, faster pull below still belongs to an actual click.
      const attention = guide
        ? -15 * guide.proximity * smooth((age - guide.start - 0.12) / 0.24)
        : near && !bio
          ? 23
          : 0;
      const adapted =
        191 -
        (readingGaze?.contraction || 0) -
        12 * (studio?.attention || 0) +
        (pose?.pupil || 0) +
        (studio?.exposure || 0) +
        (pose?.rimBreath == null ? 33 * Math.exp(-age * 2) : 0) +
        attention -
        8 * Math.hypot(panX, panY);
      const adaptationRate = pose ? 13 : 3 + 6 * (studio?.response ?? 0.6);
      const adjustment = paused || snap ? 1 : 1 - Math.exp(-adaptationRate * dt);
      pupil += ((paused ? 191 : adapted + breath) - pupil) * adjustment;
      const grip = Math.sin(Math.PI * smooth(progress / 0.2));
      const opening = smooth((progress - 0.11) / 0.34);
      const cue = pupilCue(dt, paused);
      const aperture =
        pupil -
        37 * cue -
        23 * pull -
        13 * lock * smooth((seconds - sparkStart) / 0.09) -
        26 * Math.sin(Math.PI * focus) -
        42 * grip +
        195 * opening;
      silver.pose(seconds, x, y, aperture, paused);
      const tracking = Math.abs(x - drawnX) + Math.abs(y - drawnY) > 0.0005;
      const relaxing = Math.abs(inertiaX) + Math.abs(inertiaY) > 0.002 || Math.hypot(rimVX, rimVY) > 0.01;
      const busy = panning || moving || tracking || relaxing || progress || pull || !!pose;
      // Blend only after the worker has actually drawn the current pose.
      if (nextLens?.ready && !paused && (!busy || (pose && !pose.opacity))) revealLens(now);
      const fallback = !lens || now < blendUntil;
      // The transform follows every frame. Redraw the heavier paths only
      // at their useful cadence, including while a real turn is underway.
      const economical = handheld && (studio?.quality ?? 1) < 0.6;
      const threadInterval = economical && !tracking && !busy ? 135 : handheld ? 30 : busy ? 15 : 24;
      const redraw = fallback && (force || paused || now - lastThreads >= threadInterval);
      if (force || paused || busy || redraw) {
        turnIris(x, y, focus, opening, redraw, spark, pull, micro);
        if (redraw) lastThreads = now;
        drawnX = x;
        drawnY = y;
      }
      const renderer = lens || nextLens;
      if (renderer && (force || busy || cue || paused || now - lastLens >= (selected ? 46 : 25))) {
        // Reduce fill cost only after sustained slow frames. Avoid resizing
        // mid-turn, and ignore the first compile and isolated long frames.
        if (lens && now > blendUntil && elapsed < 0.12 && !paused) {
          slowTime = Math.max(0, slowTime + (elapsed > 0.026 ? dt : -dt * 0.65));
          if (slowTime > 0.72 && scale > 0.7 && !panning && !progress && !moving) {
            scale -= 0.16;
            slowTime = 0;
          }
        }
        const size = Math.max(
          448,
          Math.ceil(scale * Math.min(1536, diameter * Math.min(2.1, 1.8 * devicePixelRatio)))
        );
        renderer.send(
          {
            size,
            x,
            y,
            time: seconds,
            pupil: aperture,
            focus,
            panX: panX * 4,
            panY: panY * 4,
            trailX: inertiaX,
            trailY: inertiaY,
            opening,
            spark,
            cue,
            aimX: guide?.x ?? x,
            aimY: guide?.y ?? y,
            strength,
            pull,
            codeWeight: studio?.codeWeight ?? 1,
            rim: { ...rimPose },
          },
          renderTime
        );
        lastLens = now;
      }
      const interval =
        panning || cue || (watching && tracking) ? (handheld ? 0.03 : 0.016) : 0.038 * Math.sqrt(pace);
      if (force || moving || progress || seconds - lastRain > interval || paused) {
        if (fallback) rain(seconds, aperture, spark, cue, strength, micro);
        lastRain = seconds;
      }
    }
    if (!paused && !studio?.frozen) frame = requestAnimationFrame(paint);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      last = 0;
      return;
    }
    paint(performance.now(), true);
  }

  function look(x, y, interactive = false, overEye = false) {
    targetX = x;
    targetY = y;
    near = interactive;
    pointing = overEye;
    driftX = driftY = 0;
    glanceAt = -2;
    nextGlance = seconds + 1.3;
  }

  function motion(px, py, vx, vy) {
    // The rim moves opposite the camera. Let the iris trail it a little, then
    // refocus on the pointer as the turn slows, using the same gaze easing.
    panX = px * 0.25;
    panY = py * 0.25;
    const lag = 0.2 / Math.hypot(5, vx, vy);
    lagX = vx * lag;
    lagY = vy * lag;
  }

  let texturesSettled = false;
  resize();
  drawIris(0);
  // The registered 384 px print can carry the entire opening on its own.
  // Never delay interaction for the high-resolution image or relief map.
  function install(image) {
    const obscured = wake.pending() || pausedMotion() || document.hidden ||
      window.studies?.pose?.opacity === 0;
    softPrint = obscured ? null : silver.stock;
    if (image && image !== silver.stock) {
      silver.use(image);
      if (rimReady) drawRim();
    }
    if (obscured) drawIris(1);
    else {
      texture = 0;
      textureStart = age;
    }
    if (pausedMotion()) refresh();
  }

  const first = silver.load(version, 384).then(
    image => {
      if (!silver.stock && !preparing) install(image);
    },
    () => { /* The larger print and procedural eye are independent. */ }
  );
  const save = navigator.connection?.saveData;
  const sharper = save ? first : silver.load(version, handheld ? 768 : 1254);
  const finished = Promise.allSettled([sharper, field.decode()]).then(async ([print, relief]) => {
    if (!print.value) await first;
    fieldReady = relief.status === 'fulfilled';
    detailReady = true;
    if (print.value || fieldReady) install(print.value || silver.stock);
  });

  async function within(work, ms) {
    let timer;
    try {
      await Promise.race([work, new Promise(resolve => { timer = setTimeout(resolve, ms); })]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function prepare() {
    // Give cached textures one short turn to settle behind the smoke.
    // If either file stalls, the same iris will sharpen on its visible clock.
    await within(finished, 100);
    texturesSettled = true;
    if (!wake.pending() || pausedMotion() || document.hidden) return;
    refresh();
    if (preparing) await within(rendererReady, 550);
  }
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('resize', () => {
    resize();
    refresh();
  });
  return {
    look,
    motion,
    preview,
    commit,
    prepare,
    refresh,
    readPose() {
      return { x, y, pupil };
    },
    readRimPose() {
      return { ...rimPose };
    },
    get diveProgress() {
      return progress;
    },
    seekDive(value) {
      if (!Number.isFinite(value)) return;
      pendingDive = clamp(value);
      refresh();
    },
    settle() {
      resetRim();
      pendingDive = undefined;
      immerse(0, 0);
      glanceAt = -2;
      nextGlance = seconds + 1.3;
      progress = focusTime = drawnFocus = 0;
      targetX = targetY = x = y = 0;
      velocityX = velocityY = inertiaX = inertiaY = 0;
      panX = panY = lagX = lagY = driftX = driftY = 0;
      watching = near = pointing = overPupil = false;
      guide = undefined;
      cueLevel = 0;
      pupil = 191;
      drawnX = -2;
      drawnDive = 0;
      reflow.disconnect();
      scene.style.setProperty('--surface', 1);
      scene.style.setProperty('--zoom', 1);
      camera.style.setProperty('--focus', 0);
      document.body.style.setProperty('--inside', 0);
      bioPanel.classList.remove('revealed');
      map.inert = true;
      if (passage.canvas.width > 1) passage.canvas.width = passage.canvas.height = 1;
      lastRain = -1;
    },
    get overPupil() {
      return overPupil;
    },
    beforePaint(fn) {
      beforePaint = fn;
    },
  };
})();
