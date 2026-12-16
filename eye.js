// A shared gaze and pupil drive the lens, suspension fibers and biography.
const eye = (() => {
  // Keep the initial 2D layers on the CPU during cold graphics startup.
  // The full-screen dive and 3D lens keep their own accelerated contexts.
  const getCanvas = id => document.getElementById(id).getContext('2d',{willReadFrequently:id!=='passage'});
  const fullTurn = Math.PI * 2;
  const random = Math.random;
  const camera = document.querySelector('.camera');
  const scene = camera.parentElement;
  const gaze = document.querySelector('.gaze');
  const strands = getCanvas('strands');
  const code = getCanvas('code');
  const passage = getCanvas('passage');
  const irisScale = .73;
  const travel = 115 / strands.canvas.width;
  const handheld = matchMedia('(pointer: coarse) and (max-width: 950px)').matches;
  // Bake once on the CPU. An external mask can hide every strand on file://,
  // and compiling a full-size CSS gradient delays the first frames in Edge.
  function strandMask() {
    const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true});
    ctx.canvas.width = ctx.canvas.height = 192;
    const fade = ctx.createRadialGradient(96,96,0,96,96,96);
    fade.addColorStop(.74,'#000');
    fade.addColorStop(.88,'#000c');
    fade.addColorStop(.98,'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(0,0,192,192);
    return ctx.canvas.toDataURL();
  }
  strands.canvas.style.maskImage = 'url(' + strandMask() + ')';

  // The largest layer is drawn 1.5 eye diameters wide. Avoid allocating a
  // desktop-sized backing store for every layer on a phone.
  if (Math.min(innerWidth,innerHeight) < 550) {
    const resolution = handheld ? .6 : .7;
    for (const ctx of [getCanvas('rim'), getCanvas('iris'), strands, code]) {
      ctx.canvas.width = ctx.canvas.height = Math.round(ctx.canvas.width * resolution);
      ctx.scale(resolution, resolution);
    }
  }
  strands.lineCap = 'round';
  // Let the curved shoulders catch the light from above the iris.
  const sheen = strands.createRadialGradient(456,432,160,540,540,525);
  sheen.addColorStop(.24,'#33667a55');
  sheen.addColorStop(.61,'#d3fdff');
  sheen.addColorStop(1,'#4e8ba500');
  const mode = new URLSearchParams(location.search).get('render');
  const version = new URL(document.currentScript.src).search;
  let lens, nextLens, beforePaint;
  let lastLens = 0, blendUntil = 0;
  let scale = 1, slowTime = 0;
  const clamp = value => Math.max(0, Math.min(value, 1));
  const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value));

  function disc(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, fullTurn);
    ctx.fill();
  }

  // A loose membrane forms around the same roots used by the moving fibers.
  const radiusAt = a => 499 + 10*Math.sin(3*a) + 7*Math.cos(9*a) + 5*Math.sin(17*a);
  const threads = [];
  let seed = 83411;
  const pick = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let i=0; i<43; i++) {
    const a = fullTurn * (i + .7*pick()) / 43;
    const spread = .042 + .137*pick();
    const twist = (pick()-.5)*.166;
    const curl = (pick()-.5)*82;
    const count = 4 + Math.floor(5*pick());
    const weight = .61 + .81*pick();
    const reach = 296 + 27*pick();
    // Some bundles share a deeper, narrower root. Let their fine branches
    // fan out toward the rim while neighboring bundles stay loosely woven.
    const fork = smooth((315-reach)/19);
    for (let j=0; j<count; j++) {
      const branch = j ? (pick()-.5)*spread : 0;
      const root = a + twist + branch*(.35+.45*fork) + (pick()-.5)*.038;
      const leaf = a + branch*(1-.84*fork);
      const thread = {
        u: Math.cos(leaf), v: Math.sin(leaf), ox: Math.cos(root), oy: Math.sin(root),
        radius: radiusAt(root) + 34*pick(), reach: reach - 12*fork + (pick()-.5)*(35-23*fork),
        curl: curl + (pick()-.5)*(24-12*fork), tension: .55 + .45*pick(), phase: i*2.41+pick(),
        width: weight*(j ? .62 + pick()**2*2.74 : 3.65 + 2.8*pick()), branch
      };
      // On a small display the finer strands fall within the same pixel.
      if (!handheld || j<3) threads.push(thread);
    }
  }

  // Share each main strand from root to growing tip in clockwise order.
  // Departing and returning bytes both follow these live control points.
  const carriers = threads.filter(thread => !thread.branch);
  const routes = new Float32Array(carriers.length*8);
  carriers.forEach((thread,i) => { thread.route = i*8; });
  headline.start(carriers.length);

  function drawRim() {
    const rim = getCanvas('rim');
    rim.translate(800,800);
    const shell = rim.createRadialGradient(0,-42,140,0,0,566);
    for (const [at,color] of [[0,'#000'],[.57,'#021117'],[.78,'#000306'],
      [.87,'#010b10'],[.96,'#00060a60'],[1,'#0000']]) shell.addColorStop(at,color);
    disc(rim,0,0,566,shell);
    // Tissue near the rim catches grazing light on one side, then recedes
    // into the background. No continuous stroke traces the silhouette.
    const arcs = handheld ? 210 : 530;
    for (let i=0; i<arcs; i++) {
      const a = pick()*fullTurn;
      const r = 32*pick() - 9;
      const sweep = .04 + .38*pick();
      const light = .42 + .4*Math.cos(a+2.15);
      const width = .6 + 6*pick()**3;
      rim.beginPath();
      for (let j=0; j<=20; j++) {
        const t = j/20;
        const b = a + sweep*t;
        const radius = r + radiusAt(b) + 6*Math.sin(5*t + i) + pick();
        rim.lineTo(radius*Math.cos(b),radius*Math.sin(b));
      }
      rim.lineWidth = width;
      rim.strokeStyle = i%3 ? '#75cfe1' : '#010409';
      rim.globalAlpha = i%3 ? (.01+.17*pick()**3)*light : .27;
      rim.stroke();
    }
    for (const {ox,oy,radius,width} of threads) {
      const x=ox*radius, y=oy*radius;
      const size = 9 + width*5;
      const joint = rim.createRadialGradient(x,y,0,x,y,size);
      joint.addColorStop(0,'#4c85961e');
      joint.addColorStop(1,'#20475a00');
      rim.globalAlpha = .36 - oy*.13;
      disc(rim,x,y,size,joint);
    }
  }

  // Canvas also positions the return cue when the 3D layer is active.
  function turnIris(x,y,growth,focus,opening,redraw,transfer,spark,pull) {
    const pulse = Math.sin(Math.PI*focus);
    const compression = 1 - pulse*.058;
    const nx=x*.34, ny=y*.34, nz=Math.sqrt(1-nx*nx-ny*ny);
    const a=1-nx*nx/(1+nz), b=-nx*ny/(1+nz), d=1-ny*ny/(1+nz);
    const breathe = lens ? 1 : 1 + .011*Math.sin(seconds*1.31);
    gaze.style.transform = `translate(${x * travel * 100}%, ${y * travel * 100}%)
      matrix(${a},${b},${b},${d},0,0) scale(${irisScale * compression * breathe}) rotate(${lens ? 0 : .34*Math.sin(seconds*1.01)}deg)`;
    if (growth <= 0 || !redraw && !arriving) return;
    if (redraw) strands.clearRect(0,0,1080,1080);
    for (const {u,v,ox,oy,radius,curl,reach,tension,width,branch,phase,route} of redraw ? threads : carriers) {
      const root = blend(reach*compression, 540*(.27+.14*(tension-.55)/.45),opening);
      const startX = 540+x*115+(a*u+b*v)*root;
      const startY = 540+y*115+(b*u+d*v)*root;
      const dx = 540+ox*radius-startX, dy=540+oy*radius-startY;
      // Tighten only the bundle facing the chosen heading. Its endpoints
      // stay attached to the moving iris and the outer membrane.
      const aligned = guide ? smooth((u*guide.x+v*guide.y-.87)/.12) : 0;
      const slack = clamp(.51+.49*(u*x+v*y))*(1-.8*pull*aligned);
      const bend = curl*(.37+slack*1.63)+Math.sin(phase+seconds*(1.6-tension))*slack*19;
      const t = smooth((growth-.15*(1+Math.sin(phase)))/(.7*tension));
      const endX = startX+dx*t, endY=startY+dy*t;
      const give = 32 + 72*(1-tension);
      const cx = startX+t*(dx*.33-v*bend+inertiaX*give);
      const cy = startY+t*(dy*.33+u*bend+inertiaY*give);
      const twist = branch*315 + bend*.6 + slack*32*Math.sin(seconds*.9+phase*2);
      const ex = startX+t*(dx*.72-oy*twist);
      const ey = startY+t*(dy*.72+ox*twist);
      if (arriving && route !== undefined) {
        routes[route] = startX;
        routes[route+1] = startY;
        routes[route+2] = cx;
        routes[route+3] = cy;
        routes[route+4] = ex;
        routes[route+5] = ey;
        routes[route+6] = endX;
        routes[route+7] = endY;
      }
      if (!redraw) continue;
      // Simulate the rolling highlight of the 3D filament on small screens.
      // Reuse the same oscillation for its projected width and exposure.
      const roll = Math.sin(phase+seconds*.8);
      const thickness = width*(.84+.73*slack)*(.94+.12*roll);
      strands.beginPath();
      strands.moveTo(startX,startY);
      strands.bezierCurveTo(cx,cy,ex,ey,endX,endY);
      if (!handheld || width>3) {
        strands.globalAlpha = .82*t;
        strands.lineWidth = 2.35*thickness;
        strands.strokeStyle = '#021018';
        strands.stroke();
      }
      strands.globalAlpha = (.36 - .14*v)*t*tension*(1+.23*roll);
      strands.lineWidth = thickness;
      strands.strokeStyle = '#61bdcf';
      strands.stroke();
      if (width>2) {
        strands.lineWidth = thickness*(.43+.1*roll);
        strands.strokeStyle = sheen;
        strands.stroke();
      }
      // Growing tips catch the first wave. As each word returns, light
      // retraces the bundles into the aperture, staggered by tension.
      let beam, p;
      if (t<1) {
        beam = 1.6*t*(1-t);
        p = .83;
      } else if (transfer || pulse>.02) {
        beam = transfer ? .79 : pulse;
        p = (transfer ? (.49-transfer)/.41 : 1-focus)+(tension-.78)*.36;
      } else if (aligned && spark>.27 && spark<.42) {
        beam = .75*aligned;
        p = (spark-.27-.03*(1-tension)/.45)/.12;
      } else {
        beam = .42*smooth((Math.sin(phase*5)-.35)/.63);
        p = 1.18-2.25*((seconds*(.27+.08*(1-tension))+phase*.31)%1);
      }
      if (beam>.02 && p>0 && p<1) {
        strands.globalAlpha = beam*tension*Math.sin(p*Math.PI);
        strands.lineWidth = .55*width+1;
        strands.strokeStyle = '#89f5ff';
        strands.beginPath();
        for (let j=-2;j<=2;j++) {
          const q = clamp(p+j*.034);
          strands.lineTo(cubic(startX,cx,ex,endX,q),cubic(startY,cy,ey,endY,q));
        }
        strands.stroke();
      }
    }
  }

  // The same relief field supplies the low-power view and the 3D mesh.
  const field = new Image();
  field.src = (handheld ? 'assets/stroma-small.jpg' : 'assets/stroma.jpg')+version;
  const iris = getCanvas('iris');
  let textureStart = Infinity, texture = 0;
  function drawIris(level) {
    texture = level;
    const ctx = iris;
    ctx.save();
    ctx.translate(800,800);
    ctx.clearRect(-512,-512,1024,1024);
    const base = ctx.createRadialGradient(0,0,170,0,0,505);
    base.addColorStop(0,'#000');
    base.addColorStop(.35,'#07202d');
    base.addColorStop(.8,'#021625');
    base.addColorStop(1,'#020c1000');
    disc(ctx,0,0,505,base);
    if (level) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = .94*level;
      ctx.drawImage(field,-510,-510,1020,1020);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = 1;
      const limbus = ctx.createRadialGradient(0,0,388,0,0,493);
      limbus.addColorStop(0,'#000');
      limbus.addColorStop(1,'#0000');
      ctx.fillStyle = limbus;
      ctx.fillRect(-512,-512,1024,1024);
    }
    ctx.restore();
  }

  const columns = Array.from({length: 96}, (_, i) => {
    const angle = fullTurn*i/96;
    const phase = random();
    return {angle, phase, start: 2*Math.floor(random()*codeStream.length/2), speed: 35+random()*92,
      born:.13+.095*Math.sin(3*angle)+.068*Math.cos(7*angle)+.34*phase, growth:0};
  });

  // Every renderer starts here, including while the 3D worker warms up.
  // Reveal relief only behind the moving tips of the individual channels.
  // The 1000-unit code layer and the middle 1000 units of #iris coincide.
  function weave(ctx, pupil) {
    ctx.save();
    ctx.beginPath();
    // Join midpoints to soften the contour between neighboring channels.
    let px, py;
    for (let i=0;i<columns.length+2;i++) {
      const lane = columns[i%columns.length];
      const t = lane.growth = smooth((age-lane.born)/(.54+.14*(1-lane.phase)));
      const r = blend(pupil-8,500,t);
      const x = Math.sin(lane.angle)*r, y = -Math.cos(lane.angle)*r;
      if (i===1) ctx.moveTo((px+x)/2,(py+y)/2);
      else if (i>1) ctx.quadraticCurveTo(px,py,(px+x)/2,(py+y)/2);
      px = x;
      py = y;
    }
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = smooth(age/.43);
    ctx.drawImage(iris.canvas,-800,-800,1600,1600);
    ctx.restore();
  }

  function rain(seconds, pupil, spark, cue, transfer, strength) {
    const ctx = code;
    ctx.save();
    ctx.clearRect(0,0,1000,1000);
    ctx.translate(500,500);
    const growing = arriving && age<1.25;
    if (growing) weave(ctx,pupil);
    // A dim second layer flexes under the surface as the pupil breathes.
    // Small screens use the same relief texture without running WebGL.
    if (texture && !growing) {
      ctx.save();
      const size = 452 + 6*Math.cos(seconds*1.16) + (pupil-191)*.12;
      ctx.rotate(.009*Math.sin(seconds*1.53));
      ctx.globalAlpha = .17*texture;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(field,-size,-size,size*2,size*2);
      ctx.restore();
    }
    const direction = guide ? Math.atan2(guide.x,-guide.y) : Math.atan2(x,-y);
    columns.forEach(({angle,phase,speed,start,growth},i) => {
      const t = growing ? growth : 1;
      if (!t) return;
      const aim = strength ? strength*Math.max(0,Math.cos(angle-direction))**18 : 0;
      const offset = phase*256 - seconds*speed*.63;
      const light = .5 + .5*Math.sin(seconds*1.6 + phase*29);
      ctx.save();
      ctx.rotate(angle);
      if (t<1) {
        const head = blend(pupil+25,472,t);
        const width = 26+9*phase;
        ctx.globalAlpha = smooth(t*8)*smooth((1-t)*4)*(.61+.39*phase);
        ctx.drawImage(glyphs,(start+(i%4 ? 0 : codeStream.length))*32,0,64,48,
          -width*.5,-head-width*.38,width,width*.76);
      }
      for (let bit=0;bit<8;bit++) {
        const row = (offset + bit*32)/256;
        const f = row-Math.floor(row);
        const r = pupil + 10 + f*(445-pupil);
        if (f>t) continue;
        const exposed = Math.sin(f*6+phase*21)**4;
        const flash = (aim ? aim*smooth(1-Math.abs(spark-.04-.24*f-.05*phase)*10) : 0)
          + (transfer ? smooth(1-Math.abs(transfer-.94+.45*f+.07*phase)*7)*(.5+exposed) : 0)
          + (cue ? 1.32*cue*exposed*(1-smooth(f/.61)) : 0);
        const brightness = Math.sin(Math.PI*f)*(.035+exposed*light*(.25+.61*(bit/7)**2)+.92*(1-t)+flash);
        if (brightness<.05) continue;
        ctx.globalAlpha = Math.min(1,brightness);
        const digit = (start+bit-8*Math.floor(row))%codeStream.length;
        const tint = i%4 && flash<.21 ? 0 : codeStream.length;
        const size = 17 + 8*phase;
        ctx.drawImage(glyphs,(digit+tint)*32,0,32,48,
          Math.sin(f*5+phase*21)*7-size*.34,-r-size*.5,size*.68,size);
      }
      ctx.restore();
    });
    const edge = ctx.createRadialGradient(0,0,pupil,0,0,pupil+52);
    edge.addColorStop(0,'#000');
    edge.addColorStop(.39,'#000204ac');
    if (cue) edge.addColorStop(.6+.16*cue,'rgba(57,231,255,'+cue*.44+')');
    edge.addColorStop(1,'#00060900');
    disc(ctx,0,0,pupil+52,edge);
    // A soft reflection slides over the cap independently of the gaze.
    const dx = -172-55*x + 7*Math.sin(seconds*.72), dy = -212-43*y + 5*Math.cos(seconds*.91);
    ctx.translate(dx,dy);
    ctx.rotate(-.53);
    ctx.scale(1,.38);
    const wet = ctx.createRadialGradient(0,0,0,0,0,79);
    wet.addColorStop(0,'#dbfbff96');
    wet.addColorStop(.29,'#cff8ff47');
    wet.addColorStop(1,'#90c7ec00');
    ctx.globalAlpha = (growing ? smooth((age-.54)/.66) : 1)*smooth((Math.hypot(dx,dy)-pupil)/67);
    disc(ctx,0,0,79,wet);
    ctx.restore();
  }

  // Only the viewport changes the untransformed size and center of the eye.
  let diameter, centerY;
  function resize() {
    diameter = camera.offsetWidth;
    centerY = camera.offsetTop + diameter / 2;
    // Leave room for the preview beside the rim, or below it on portrait
    // screens. Measure once on resize, never during a camera frame.
    const limit = innerWidth > innerHeight ? Math.min(innerWidth * .78, innerHeight * 1.06) : innerHeight * .64;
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
    shade = passage.createLinearGradient(0,0,innerWidth,0);
    shade.addColorStop(0,'#0008');
    shade.addColorStop(.08,'#000c');
    shade.addColorStop(narrow ? .81 : .425,'#000d');
    shade.addColorStop(narrow ? .90 : .56,'#0005');
    shade.addColorStop(narrow ? .95 : .63,'#0000');
  }

  const pausedMotion = () => document.body.classList.contains('paused');

  // Canvas remains interactive while the worker prepares its own context.
  // Keep at most one frame in flight and drop superseded pointer positions.
  async function upgrade() {
    if (mode === 'canvas' || handheld || navigator.connection?.saveData ||
        pausedMotion() || matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !HTMLCanvasElement.prototype.transferControlToOffscreen || !window.createImageBitmap) return;
    if (document.hidden) await new Promise(resolve=>document.addEventListener('visibilitychange',resolve,{once:true}));
    const canvas = document.createElement('canvas');
    canvas.id = 'lens';
    let worker;
    function fallback() {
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
      const bitmap = source => createImageBitmap(source,{imageOrientation:'flipY'});
      const [relief,digits] = await Promise.all([bitmap(field),bitmap(glyphs)]);
      worker = new Worker('./lens.js'+version,{type:'module'});
      worker.onerror = fallback;
      worker.onmessage = ({data}) => {
        if (data === 'fallback') return fallback();
        if (data.ready) nextLens = {canvas,send:latestFrame(worker,fallback)};
        if (data === 'painted' && nextLens) nextLens.ready = true;
      };
      worker.postMessage({canvas:screen,threads,field:relief,digits},[screen,relief,digits]);
    } catch (error) {
      console.warn('Using Canvas for the iris.',error);
      fallback();
    }
  }

  function revealLens(now) {
    lens = nextLens;
    nextLens = null;
    blendUntil = now+250;
    camera.insertBefore(lens.canvas,gaze);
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
    button.style.setProperty('--join', (.08+.56*i/(chapters.length-1)).toFixed(3));
    button.append(label);
    map.append(button);
    const node = {button, heading, i, x:0, y:0, stop:0};
    button.addEventListener('click', () => {
      heading.focus({preventScroll:true});
      bioPanel.scrollTo({top:node.stop, behavior:pausedMotion() ? 'instant' : 'smooth'});
      cue('select');
    });
    return node;
  });
  let chapter, position = 0, drawnPosition = -1;
  function locateChapter() {
    const y = bioPanel.scrollTop;
    // A smooth scroll can settle one CSS pixel below the rounded extent.
    const i = Math.max(0,nodes.findLastIndex(node => y >= node.stop-1));
    const from = nodes[i], to = nodes[i+1];
    position = i + (to ? clamp((y-from.stop)/Math.max(1,to.stop-from.stop)) : 0);
    // Let the label follow the chapter already occupying the reading area.
    // Keep the light continuous, even at the short stops near the end.
    const current = to && position-i>.78 && to.stop-y<bioPanel.clientHeight*.2 ? to : from;
    if (chapter !== current) {
      chapter?.button.removeAttribute('aria-current');
      current.button.setAttribute('aria-current','location');
      chapter = current;
    }
    // Paused motion has no frame loop. Follow direct scroll input only.
    if (pausedMotion() && progress===1 && drawnPosition!==position) dive(progress,seconds);
  }
  function measureChapters() {
    const height = bioPanel.clientHeight;
    const range = Math.max(0,bioPanel.scrollHeight-height);
    const room = Math.min(height*.25,range/(nodes.length-1));
    nodes.at(-1).stop = range;
    for (let i=nodes.length-2;i>0;i--) {
      nodes[i].stop = Math.round(Math.min(nodes[i].heading.offsetTop-height*.06,nodes[i+1].stop-room));
    }
    locateChapter();
  }
  bioPanel.addEventListener('scroll',locateChapter,{passive:true});
  const reflow = new ResizeObserver(measureChapters);

  // One continuous bundle passes through all chapters. The side branches
  // fan out beyond the frame. None of them terminate in the text column.
  const paths = [];
  const openingTurn = .28;
  let narrow, shade;
  function arrange() {
    const w = innerWidth, h = innerHeight;
    narrow = matchMedia('(max-width:650px) and (max-aspect-ratio:6/5), (max-aspect-ratio:4/5)').matches;
    paths.length = 0;
    const tip = (x,y) => ({x:w*x,y:h*y});
    const gap = h*.73/(nodes.length-1);
    for (const node of nodes) {
      const i = node.i;
      node.x = narrow ? w-31 : w*(.707+.079*Math.sin(i*1.69-.87));
      node.y = h*.135+gap*i;
      node.button.style.left = node.x+'px';
      node.button.style.top = node.y+'px';
    }
    nodes.forEach((node,i) => {
      const t = node.y/h;
      const slope = ((nodes[i+1]||node).x-(nodes[i-1]||node).x)/6;
      node.slope = slope;
      if (i) paths.push({root:nodes[i-1],tip:node,link:true});
      else paths.push({root:node,tip:tip(.86,-.27)});
      const direction = i%2 ? -1 : 1;
      paths.push({root:node,tip:tip(-.22,t+.35*Math.sin(1.8*i-.52)),direction});
      paths.push({root:node,tip:tip(1.28,t-.39*direction),direction:-direction});
    });
    paths.push({root:nodes.at(-1),tip:tip(.54,1.28)});
    // Match bundles in their original order around the pupil. The outer
    // end of every strand stays on the outside as it finds its branch.
    for (const path of paths) {
      const {root,tip,link} = path;
      const edge = link && root.y+tip.y<h ? root : tip;
      path.outward = edge===tip;
      path.angle = (Math.atan2(edge.y-h/2,edge.x-w/2)-openingTurn+fullTurn)%fullTurn;
    }
    paths.sort((a,b) => a.angle-b.angle);
    measureChapters();
  }

  const blend = (a, b, t) => a + (b - a) * t;
  const cubic = (a, b, c, d, t) => {
    const u = 1 - t;
    return u*u*u*a + 3*u*t*(u*b + t*c) + t*t*t*d;
  };

  // Split the cubic at q so a highlight follows the exact curve of its fiber.
  function trace(ax,ay,cx,cy,ex,ey,x,y,q) {
    const u = 1-q;
    passage.beginPath();
    passage.moveTo(ax,ay);
    passage.bezierCurveTo(blend(ax,cx,q),blend(ay,cy,q),
      u*u*ax+2*u*q*cx+q*q*ex,u*u*ay+2*u*q*cy+q*q*ey,x,y);
  }

  let swayX = 0, swayY = 0;
  function dive(progress, seconds) {
    const w = innerWidth, h = innerHeight;
    // Same projection as the live iris. At handoff the roots are still
    // inside its black opening, and the outer tips have left the viewport.
    const zoom = 1 / (1 - .85 * smooth((progress - .14) / .52));
    const open = smooth((progress - .11) / .34);
    const gather = smooth((progress - .48) / .46);
    const fade = smooth((progress-.308)/.206);
    if (progress !== drawnDive) {
      scene.style.setProperty('--zoom', zoom);
      scene.style.setProperty('--surface', 1 - smooth((progress - .447) / .16));
      document.body.style.setProperty('--inside', smooth((progress - .76) / .24));
      if ((progress >= .94) !== (drawnDive >= .94)) {
        bioPanel.classList.toggle('revealed', progress >= .94);
        map.inert = progress < .94;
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
    const ease = 1 - Math.exp(-.007 * (last - lastDive));
    swayX += (targetX - swayX) * ease;
    swayY += (targetY - swayY) * ease;
    const size = Math.min(w, h);
    const radius = diameter * zoom * .5;
    const section = Math.floor(position);
    const travel = position-section;
    const scroll = position*.87;
    const turn = gather*openingTurn;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const step = nodes[1].y-nodes[0].y;
    let activePath;
    passage.lineCap = 'round';
    passage.globalCompositeOperation = 'lighter';
    let previous;
    for (let i = 0; i < threads.length; i++) {
      const {u, v, ox, oy, tension, curl, reach, width: gauge, phase: offset} = threads[i];
      const path = paths[Math.floor(i*paths.length/threads.length)];
      const {root,tip,link,direction,outward} = path;
      const lead = link && path!==previous;
      previous = path;
      const depth = (tension-.55)/.45;
      const sway = Math.sin(seconds*.66+offset+scroll);
      const breath = Math.cos(seconds*.42+root.i*.8-scroll);
      // Nearer fibers settle first. A small delay between chapters makes
      // the junctions form in reading order, also on the way back out.
      const t = smooth((progress-.48-root.i*.014-depth*.026)/.344);
      // Continue each real iris strand through the widening aperture.
      const dx = ox*cos-oy*sin, dy = ox*sin+oy*cos;
      const inner = radius*blend(reach/540,.298+.149*depth,open);
      const outer = radius*(.97+gather*(depth-.5)*.94);
      const ix = (u*cos-v*sin)*inner, iy = (v*cos+u*sin)*inner;
      const ax = blend(w/2+(outward ? ix : dx*outer),root.x,t);
      const ay = blend(centerY+(outward ? iy : dy*outer),root.y,t);
      const drift = link ? 0 : size*(.0022*curl+.012*sway);
      const bx = blend(w/2+(outward ? dx*outer : ix),tip.x+drift,t);
      const by = blend(centerY+(outward ? dy*outer : iy),tip.y+drift*1.5,t);
      // A shared tangent at every junction keeps the bright central line
      // continuous. Slack and parallax move only the surrounding threads.
      const pull = (depth-.35)*.055;
      const bow = lead ? 0 : size*(.002*curl+.015*sway+.016*breath-swayX*pull);
      const arc = radius*open*(.022*sway+.002*curl)*(1-gather);
      let cx,cy,ex,ey;
      if (link) {
        const spread = bow*(narrow ? .47 : .76);
        cx = root.x+root.slope+spread;
        cy = root.y+step*.33;
        ex = tip.x-tip.slope+spread*.64;
        ey = tip.y-step*.33;
      } else {
        const lift = size*((direction||0)*.18+.0016*curl+.023*breath-swayY*pull);
        cx = root.x+(tip.x-root.x)*.19+bow;
        cy = root.y+(tip.y-root.y)*.28+lift;
        ex = tip.x-(tip.x-root.x)*.34-bow*1.7;
        ey = tip.y-(tip.y-root.y)*.38-lift*1.4+drift;
      }
      const bend = curl*zoom*(1-gather);
      cx = blend(ax+(bx-ax)*.29-v*bend,cx,t);
      cy = blend(ay+(by-ay)*.29+u*bend,cy,t);
      ex = blend(bx+(ax-bx)*.23+dy*arc,ex,t);
      ey = blend(by+(ay-by)*.23-dx*arc,ey,t);
      const distance = Math.abs(position-root.i);
      const strength = smooth(1-distance);
      const current = link && root.i===section;
      const ink = fade*(.22+depth*.53);
      const width = blend(.37+gauge*zoom*.33,lead ? 1.35 : .27+gauge*.24,t);
      passage.beginPath();
      passage.moveTo(ax,ay);
      passage.bezierCurveTo(cx,cy,ex,ey,bx,by);
      // Keep a translucent tapered sheath on the thick iris fibers. Both
      // edges of the ribbon meet at the same two anchors, even in motion.
      if (t<1 || gauge>3) {
        const depthWidth = width*blend(1.8,2.4+.75*breath,t);
        const normal = depthWidth/Math.max(1,Math.hypot(bx-ax,by-ay));
        const nx = (ay-by)*normal, ny = (bx-ax)*normal;
        const taper = .5+.32*sway;
        passage.bezierCurveTo(ex+nx*taper,ey+ny*taper,cx+nx*(1.5-taper),cy+ny*(1.5-taper),ax,ay);
        passage.fillStyle = '#56b1c6';
        passage.globalAlpha = ink*blend(.35,.10+.16*strength,t);
        passage.fill();
        passage.beginPath();
        passage.moveTo(ax,ay);
        passage.bezierCurveTo(cx,cy,ex,ey,bx,by);
      }
      passage.lineWidth = width*(.6+.4*t);
      passage.strokeStyle = lead ? '#86eaff' : i%6 ? '#68bfd8' : '#cafaff';
      passage.globalAlpha = blend(ink*.67,lead ? .38 : ink*(.17+.21*strength+(current ? .13 : 0)),t);
      passage.stroke();
      if (lead && current) activePath = [ax,ay,cx,cy,ex,ey,bx,by];
      // Light spills a short way into each branch as the reader passes a
      // junction. Track the same curve in both directions of scroll.
      if (!link && strength && gauge>3 && t>.8) {
        const end = (.065+.16*distance)*(1+.19*sway);
        const x = cubic(ax,cx,ex,bx,end), y = cubic(ay,cy,ey,by,end);
        trace(ax,ay,cx,cy,ex,ey,x,y,end);
        const halo = passage.createLinearGradient(ax,ay,x,y);
        halo.addColorStop(0,'#8cf6ff');
        halo.addColorStop(1,'#19bfe900');
        passage.strokeStyle = halo;
        passage.lineWidth = width*2.2;
        passage.globalAlpha = strength*smooth((t-.8)*5)*(.46+.09*breath);
        passage.stroke();
      }
      // Short highlights travel inward on the outer fibers.
      const phase = (seconds*(.1+depth*.09)+i*.618+scroll*.13)%1;
      const q = link ? phase : 1-phase;
      const energy = ink*blend(.15,(.39+.7*strength)*Math.sin(phase*Math.PI),gather);
      if (energy>.085) {
        const px = cubic(ax,cx,ex,bx,q), py = cubic(ay,cy,ey,by,q);
        const r = Math.min(2.3,width*1.43);
        passage.globalAlpha = energy*.16;
        disc(passage,px,py,r*3.4,'#35e2ff');
        const tail = clamp(q+(link ? -.045 : .019));
        passage.beginPath();
        passage.moveTo(cubic(ax,cx,ex,bx,tail),cubic(ay,cy,ey,by,tail));
        passage.lineTo(px,py);
        passage.strokeStyle = '#9defff';
        passage.lineWidth = r;
        passage.globalAlpha = energy*.68;
        passage.stroke();
        passage.globalAlpha = energy;
        disc(passage,px,py,r,'#c6fbff');
      }
    }
    if (gather>0) {
      passage.globalCompositeOperation = 'destination-out';
      passage.globalAlpha = gather;
      passage.fillStyle = shade;
      passage.fillRect(0,0,w,h);
    }
    if (progress>.76) {
      const visible = smooth((progress-.76)/.24);
      const anchor = nodes[section];
      let x = anchor.x, y = anchor.y;
      if (activePath) {
        const [ax,ay,cx,cy,ex,ey,bx,by] = activePath;
        x = cubic(ax,cx,ex,bx,travel);
        y = cubic(ay,cy,ey,by,travel);
        trace(ax,ay,cx,cy,ex,ey,x,y,travel);
        passage.globalCompositeOperation = 'lighter';
        passage.globalAlpha = visible*.87;
        passage.strokeStyle = '#8ef4ff';
        passage.lineWidth = 1.65;
        passage.stroke();
      }
      // The moving light always lies on the centerline. Mask the node
      // interiors last so no passing strand or spark crosses a button.
      passage.globalCompositeOperation = 'lighter';
      passage.globalAlpha = visible;
      const radius = (narrow ? 27 : 48)*(1+.055*Math.sin(seconds*3.5));
      const glow = passage.createRadialGradient(x,y,0,x,y,radius);
      glow.addColorStop(0,'#c8ffff');
      glow.addColorStop(.16,'#3ee8ff9c');
      glow.addColorStop(.47,'#0fbfe538');
      glow.addColorStop(1,'#00add500');
      disc(passage,x,y,radius,glow);
      disc(passage,x,y,2.75,'#f0ffff');
      passage.globalCompositeOperation = 'destination-out';
      passage.globalAlpha = 1;
      for (const node of nodes) disc(passage,node.x,node.y,10,'#000');
    }
    drawnPosition = position;
    passage.globalCompositeOperation = 'source-over';
    passage.globalAlpha = 1;
  }

  let age = 0, layoutWait = 0, renderTime = 0;
  let watching = false, sparkStart = 0;
  let preparing = false, rimReady = false;
  const staticIntro = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  let arriving = true;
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
  let velocityX = 0, velocityY = 0, inertiaX = 0, inertiaY = 0;
  let near = false;
  let pointing = false, overPupil = false, cueStart = 0, cueLevel = 0;
  let nextGlance = 0;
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
  function preview(x,y,proximity = 0) {
    if (x || y) {
      if (!guide || guide.x !== x || guide.y !== y || guide.pressed) guide = {x,y,start:age};
      guide.proximity = proximity;
    } else if (!guide?.pressed) guide = undefined;
  }

  function commit() {
    if (!guide) return;
    guide.start = age;
    guide.pressed = true;
  }

  function finishIntro() {
    if (!arriving) return;
    arriving = false;
    headline.finish();
    document.body.classList.remove('arriving');
    camera.style.removeProperty('--iris');
    camera.style.removeProperty('--rim');
    lastRain = -1;
    drawnX = -2;
  }

  // Test the resting opening so the contraction can't turn its own hover off.
  function pupilCue(dt, paused) {
    let inside = false;
    if (pointing && !paused && !arriving && !progress && !panX && !panY) {
      const dx = targetX*innerWidth/2 - x*travel*diameter;
      const dy = targetY*(targetY<0 ? centerY : innerHeight-centerY) - y*travel*diameter;
      const radius = diameter*irisScale*.9375*pupil/1000;
      inside = Math.hypot(dx,dy) < radius*(overPupil ? 1.06 : 1);
    }
    if (inside && !cueLevel) cueStart = seconds;
    overPupil = inside;
    // Keep the rhythm across small pointer corrections. Release softly on exit.
    cueLevel = paused ? 0 : clamp(cueLevel + dt*(inside ? 8 : -5));
    if (!cueLevel) return 0;
    const t = (seconds-cueStart)%1.46;
    return smooth(cueLevel)*smooth(t/.2)*(1-smooth((t-.32)/.68));
  }

  function paint(now,force = false) {
    const panning = beforePaint?.(now);
    const elapsed = last ? Math.max(0, (now - last) / 1000) : 0;
    const dt = Math.min(elapsed, .05);
    last = Math.max(last,now);
    const paused = pausedMotion();
    const bio = document.body.dataset.view === 'about';
    // The greeting follows visible time. Only the springs need small steps.
    age += elapsed;
    if (guide && (paused || arriving || bio || (guide.pressed && age-guide.start >= .42))) guide = undefined;
    if (arriving) {
      // Hold before launch or at the current pose during a mid-word handoff.
      // If neither renderer can start, leave the landing eye navigable.
      if (age>.69 && !headline.ready) {
        const hold = Math.max(.69,age-elapsed);
        layoutWait += age-hold;
        age = hold;
      }
      if (paused || staticIntro.matches || age >= 6 || layoutWait>1.4 || document.body.dataset.view !== 'home') finishIntro();
      else {
        camera.style.setProperty('--iris',smooth((age-1.18)/.07));
        camera.style.setProperty('--rim',smooth((age-.76)/.65));
      }
    }
    if (!rimReady && (!arriving || age>.43)) {
      drawRim();
      rimReady = true;
    }
    // Late relief joins the already visible iris. Limit full-canvas redraws
    // to changes large enough to see, including the final full-strength pose.
    if (texture<1 && age>=textureStart) {
      const level = paused ? 1 : smooth((age-textureStart)/.36);
      if (level===1 || level-texture>.06) drawIris(level);
    }
    // Ease the shared clock so reading mode slows the rain and idle gaze in place.
    const selected = !!document.body.dataset.detail;
    const speed = document.body.classList.contains('reading') ? .32 : selected ? .56 : 1;
    pace += (speed - pace) * (1 - Math.exp(-5 * dt));
    if (!paused) seconds += dt * pace;
    // Warm the lens while the fibers start to reach out.
    // Its first frame stays offscreen until the fibers have grown.
    if (texture===1 && !preparing && !paused && (age>.64 || !arriving)) {
      preparing = true;
      upgrade();
    }
    const previous = progress;
    // Only the biography needs the chapter geometry. Measure it before the
    // first dive, including direct links and reduced-motion jumps.
    if (bio && !previous) {
      arrange();
      for (const part of bioPanel.children) reflow.observe(part);
    }
    progress = paused ? Number(bio) : clamp(progress + dt * (bio ? .66 : -1.06));
    if (previous && !progress) reflow.disconnect();
    // Follow the display during the dive. Once settled, the slow background
    // needs about 30 paints per second, plus an immediate paint on resize.
    if ((progress || previous) && (progress !== previous || force || now - lastDive >= (drawnPosition!==position ? 15 : 32))) {
      dive(progress, seconds);
      lastDive = now;
    }

    // One reversible clock for the eye's travel and the impulse on its fibers.
    focusTime = paused ? Number(selected) : clamp(focusTime + dt * (selected ? 1.45 : -1.9));
    const focus = smooth(focusTime);
    const moving = focus !== drawnFocus;
    if (moving) {
      camera.style.setProperty('--focus', smooth((focusTime - .13) / .87));
      drawnFocus = focus;
    }

    if (progress < .61) {
      // Count only requested animation time. A forced repaint can be the
      // first frame after a long pause, and the biography hides the eye.
      if (!force && !paused) renderTime += elapsed;
      if (!arriving && !paused && seconds > nextGlance && !nextLens) {
        nextGlance = seconds + .74 + random()*1.9;
        const range = near || watching ? .013 : .052;
        driftX = (random()-.5)*range;
        driftY = (random()-.5)*range*.76;
      }
      let aimX = bio ? 0 : targetX+panX;
      let aimY = bio ? 0 : targetY+panY;
      let transfer = 0;
      if (arriving) {
        // Keep the iris near center while it plays the letter O. Follow
        // the emerging greeting, then glance down at the name beneath it.
        aimX = -.19*smooth((age-.63)/.28)+.38*smooth((age-1.32)/.36)-.19*smooth((age-2.26)/.44)
          -.15*smooth((age-3.03)/.3)+.26*smooth((age-3.46)/.27)-.11*smooth((age-3.77)/.34);
        aimY = .18*(smooth((age-3.77)/.32)-smooth((age-4.37)/.39));
        // Two waves travel from the fibers into the iris as words return.
        transfer = age<3.3 ? (age-2.63)/.57 : (age-5.06)/.69;
        if (transfer<0 || transfer>1) transfer = 0;
      }
      const distance = Math.hypot(aimX,aimY);
      const extent = Math.max(.62+.38*smooth(distance),distance);
      // A fast saccade settles just past its target. A second slower spring
      // lets the loose strands catch up while both endpoints stay attached.
      const goalX = aimX/extent + (bio ? 0 : driftX*pace+lagX);
      const goalY = aimY/extent + (bio ? 0 : driftY*pace+lagY);
      if (paused) {
        x = y = velocityX = velocityY = inertiaX = inertiaY = 0;
      } else {
        const response = bio ? 31 : (near ? 25 : 21) + 9*clamp(Math.hypot(goalX-x,goalY-y));
        const steps = Math.max(1,Math.ceil(dt*180)), h = dt/steps;
        for (let i=0; i<steps; i++) {
          velocityX += (response*(goalX-x)-1.45*velocityX)*response*h;
          velocityY += (response*(goalY-y)-1.45*velocityY)*response*h;
          x += velocityX*h;
          y += velocityY*h;
          inertiaX += (-velocityX - 10*inertiaX)*h;
          inertiaY += (-velocityY - 10*inertiaY)*h;
        }
      }
      // Movement in any direction can send a glint along the gaze.
      if (!watching && distance>.32 && !arriving) {
        watching = true;
        sparkStart = seconds;
      } else if (distance<.2) watching = false;
      const spark = guide ? (age-guide.start)%1.74 : ((seconds-sparkStart)*.72)%1;
      const strength = guide ? 1.5 : smooth((Math.hypot(x,y)-.14)/.48);
      const pull = guide?.pressed ? smooth(spark/.11)*(1-smooth((spark-.11)/.31)) : 0;
      // Brief accommodation precedes the travelling highlight.
      const lock = watching ? 1-smooth((seconds-sparkStart-.11)/.27) : 0;
      const breath = 4.1*Math.sin(seconds*1.49)+2.2*Math.sin(seconds*2.91);
      // Ease into a small contraction as the pointer settles on the type.
      // The stronger, faster pull below still belongs to an actual click.
      const attention = guide ? -15 * guide.proximity * smooth((age-guide.start-.12)/.24)
                              : near && !bio ? 23 : 0;
      const adapted = 191+33*Math.exp(-age*2) + attention - 8*Math.hypot(panX,panY)
        - 24*Math.sin(Math.PI*transfer);
      pupil += ((paused ? 191 : adapted+breath)-pupil)*(paused ? 1 : 1-Math.exp(-5*dt));
      const grip = Math.sin(Math.PI*smooth(progress/.2));
      const opening = smooth((progress-.11)/.34);
      const cue = pupilCue(dt,paused);
      const aperture = pupil - 37*cue - 23*pull - 13*lock*smooth((seconds-sparkStart)/.09)
        - 26*Math.sin(Math.PI*focus) - 42*grip + 195*opening;
      const tracking = Math.abs(x-drawnX)+Math.abs(y-drawnY) > .0005;
      const relaxing = Math.abs(inertiaX)+Math.abs(inertiaY)>.002;
      const busy = panning || moving || tracking || relaxing || progress || pull;
      // Blend only after the worker has actually drawn the current pose.
      if (nextLens?.ready && !paused && (arriving ? age>=1.5 : !busy)) revealLens(now);
      const fallback = !lens || now < blendUntil;
      // The transform follows every frame. Redraw the heavier paths only
      // at their useful cadence, including while a real turn is underway.
      const redraw = fallback && (force || paused || now-lastThreads >= (handheld ? 30 : busy ? 15 : 24));
      if (force || paused || busy || redraw || arriving) {
        turnIris(x,y,arriving ? (age-.49)/.92 : 1,focus,opening,redraw,transfer,spark,pull);
        if (redraw) lastThreads = now;
        drawnX=x;
        drawnY=y;
      }
      const renderer = lens || nextLens;
      if (renderer && (force || busy || cue || paused || now-lastLens >= (selected ? 46 : 25))) {
        // Reduce fill cost only after sustained slow frames. Avoid resizing
        // mid-turn, and ignore the first compile and isolated long frames.
        if (lens && now > blendUntil && elapsed < .12 && !paused) {
          slowTime = Math.max(0,slowTime + (elapsed>.026 ? dt : -dt*.65));
          if (slowTime>.72 && scale>.7 && !panning && !progress && !moving) {
            scale -= .16;
            slowTime = 0;
          }
        }
        const size = Math.max(448,Math.ceil(scale*Math.min(1536,diameter*Math.min(2.1,1.8*devicePixelRatio))));
        renderer.send([size,x,y,seconds,aperture,focus,panX*4,panY*4,inertiaX,inertiaY,opening,spark,cue,
          transfer,guide?.x ?? x,guide?.y ?? y,strength,pull],renderTime);
        lastLens=now;
      }
      const interval = arriving || panning || cue || (watching && tracking) ? (handheld ? .03 : .016) : .038 * Math.sqrt(pace);
      if (moving || progress || seconds - lastRain > interval || paused) {
        if (fallback && (!arriving || age>0)) rain(seconds, aperture,spark,cue,transfer,strength);
        lastRain = seconds;
      }
      if (arriving) headline.paint(age,routes,renderTime);
    }
    if (!paused) frame = requestAnimationFrame(paint);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      last = 0;
      return;
    }
    paint(performance.now(),true);
  }

  function look(x, y, interactive = false, overEye = false) {
    if (arriving) return;
    targetX = x;
    targetY = y;
    near = interactive;
    pointing = overEye;
    driftX = driftY = 0;
    nextGlance = seconds + 1.3;
  }

  function motion(px, py, vx, vy) {
    // The rim moves opposite the camera. Let the iris trail it a little, then
    // refocus on the pointer as the turn slows, using the same gaze easing.
    panX = px * .25;
    panY = py * .25;
    const lag = .2 / Math.hypot(5, vx, vy);
    lagX = vx * lag;
    lagY = vy * lag;
  }

  resize();
  drawIris(0);
  field.decode().then(() => {
    if (pausedMotion() || document.hidden || (arriving && age<.14)) drawIris(1);
    else textureStart = age;
  }).catch(() => { /* Keep the procedural iris if the texture is unavailable. */ });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('resize', () => { resize(); refresh(); });
  return {look, motion, preview, commit, refresh, finishIntro,
    get overPupil() { return overPupil; }, beforePaint(fn) { beforePaint = fn; }};
})();
