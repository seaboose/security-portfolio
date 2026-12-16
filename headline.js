// MSVC x64 /O2 for double curve(double x, double three) { return x*x*(three-2*x); }
// With three = 3 this is the easing curve below. Display its bytes as hex
// in both the iris and the greeting, with a second tint for highlights.
const codeStream = '0F28D0F20F58D0F20F59C0F20F5CCAF20F59C1C3';

function codeAtlas() {
  const atlas = document.createElement('canvas');
  atlas.width = 2*codeStream.length*32;
  atlas.height = 48;
  const ctx = atlas.getContext('2d',{willReadFrequently:true});
  ctx.font = 'bold 42px Consolas, monospace';
  ctx.textAlign = 'center';
  for (let i=0;i<2*codeStream.length;i++) {
    ctx.fillStyle = i < codeStream.length ? '#32e2ff' : '#dcfbff';
    ctx.fillText(codeStream[i%codeStream.length],i*32+16,38);
  }
  return atlas;
}

// Each target is a pair of hexadecimal digits. Only the final coordinates
// come from the typeface. The paths start on the live iris geometry.
function typeRenderer(canvas,glyphs) {
  const ctx = canvas.getContext('2d');
  const clamp = t => Math.min(1,Math.max(0,t));
  const smooth = t => t*t*(3-2*t);
  const count = codeStream.length;
  const groups = [];
  let width, height;

  // Downsample the atlas once so fine strokes survive at phone sizes.
  function miniature(w,h,passes) {
    const sheet = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w*2*count,h) : Object.assign(document.createElement('canvas'),{width:w*2*count,height:h});
    const ink = sheet.getContext('2d');
    ink.imageSmoothingQuality = 'high';
    for (let i=0;i<2*count;i++) {
      for (let j=0;j<passes;j++) ink.drawImage(glyphs,i*32+3,6,26,35,i*w,0,w,h);
    }
    return sheet;
  }
  const small = miniature(3,4,6);
  const medium = miniature(6,8,4);
  const large = miniature(12,16,3);

  function layout(data) {
    ({width,height} = data);
    const {shapes,carriers} = data;
    const density = Math.min(width<650 ? 3 : 2,Math.max(2,data.dpr),2400/width);
    canvas.width = Math.ceil(width*density);
    canvas.height = Math.ceil(height*density);
    ctx.scale(density,density);
    groups.length = 0;
    for (const {x,y,w,h,cols,rows,mask,side,start,end} of shapes) {
      const pairs = [];
      const slots = new Set();
      const source = side < 0 ? .5 : side > 0 ? 1 : .25;
      const sheet = h<2.3 ? small : h<4.2 ? medium : large;
      groups.push({pairs,sheet,w,h,start,end,side});
      for (let row=0;row<rows;row++) for (let col=0;col<cols;col+=2) {
        const i = (row*cols+col)*4;
        const a = mask[i+3]/255, b = col+1<cols ? mask[i+7]/255 : 0;
        if (Math.max(a,b)<.10) continue;
        const seed = Math.random(), v = row/rows, u = col/cols;
        const span = side ? (v-.5)*side : .5-u;
        const bearing = source + .25*span + (seed-.5)*.16;
        const lane = Math.floor((bearing%1)*carriers);
        const distance = side < 0 ? 1-u : side > 0 ? u : 2*Math.abs(.5-u);
        const wait = .15*distance + .18*Math.random();
        const slot = Math.floor(wait/.095)*carriers+lane;
        const bright = Math.min(a,b)>.6 && !slots.has(slot) && seed>.57;
        if (bright) slots.add(slot);
        const light = .52-.26*v+.12*Math.cos(u*15+v*5);
        pairs.push({x:x+(col+1)*w,y:y+(row+.5)*h,route:lane*8,seed,bright,light,
          index:(col+row*6)%count, a, b, start:start+wait, end:end+.16*distance+.12*Math.random()});
      }
    }
  }

  function onFiber(path,i,q) {
    const r = 1-q;
    return r*r*r*path[i]+3*r*q*(r*path[i+2]+q*path[i+4])+q*q*q*path[i+6];
  }

  function paint(age,routes,cx,diameter) {
    ctx.clearRect(0,0,width,height);
    const scale = diameter/1080;
    const cy = height*.5;
    for (const {pairs,sheet,w,h,start,end,side} of groups) {
      if (age<start || age>end+.85) continue;
      for (const pair of pairs) {
        const {x,y,route:j,seed,bright,light,index,a,b} = pair;
        const returning = age>pair.end;
        const travel = returning ? 1-(age-pair.end)/.52 : (age-pair.start)/.56;
        if (travel<=0) continue;
        let px = x, py = y, size = 1, alpha = 1;
        if (travel<1) {
          // Fan out along the tangent of the moving strand. Curl back along
          // its other side on the way in and disappear at the inner iris.
          const q = Math.min(1,travel/.26);
          const fly = clamp((travel-.26)/.74);
          const land = smooth(fly);
          const trail = 4*fly*(1-fly);
          const ax = cx+scale*(onFiber(routes,j,q)-540);
          const ay = cy+scale*(onFiber(routes,j+1,q)-540);
          const bow = trail*((returning ? .135 : -.065)+(seed-.5)*.255);
          const fan = scale*trail*(1-fly)*.51;
          px = ax+(x-ax)*land+(routes[j+6]-routes[j+4])*fan-(y-ay)*bow;
          py = ay+(y-ay)*land+(routes[j+7]-routes[j+5])*fan+(x-ax)*bow;
          if (returning && q<1) {
            const pull = .54+.46*smooth(q);
            px = cx+(px-cx)*pull;
            py = cy+(py-cy)*pull;
          }
          const lift = bright ? Math.min(7,width*.005)*(side ? 1 : .72) : .21*h;
          size += (1-land)*lift/h;
          alpha = smooth(q)*(bright ? .49+.51*land : .073+.927*land*land);
        }
        const wave = Math.sin(age*5+x*.018+y*.032+seed*.8);
        const strength = alpha*(.84+.12*wave+.04*seed);
        const digit = (index+2*Math.floor(age*1.6+seed+wave*.35))%count;
        const tint = seed<light+.18*wave || (bright && seed>.9) ? count : 0;
        const atlas = size*h>4.2 ? large : sheet;
        const cell = atlas.width/(2*count);
        const dx = w*size, dw = dx*1.36, dh = h*size*1.32;
        for (let half=0;half<2;half++) {
          const ink = half ? b : a;
          if (ink<.1) continue;
          ctx.globalAlpha = strength*Math.min(1,ink*1.36);
          ctx.drawImage(atlas,(digit+half+tint)*cell,0,cell,atlas.height,
            px+(half-.5)*dx-dw*.5,py-dh*.5,dw,dh);
        }
      }
    }
  }

  return {layout,paint};
}

// Allow one pending paint and keep only the newest pose. Deadlines use
// the eye's active clock so an idle, hidden or paused view costs no time.
const workerTimeout = 1.2; // seconds
function latestFrame(worker, fallback) {
  let deadline = 0, next, latestTime;
  function send(pose, time) {
    if (!deadline) {
      deadline = time + workerTimeout;
      worker.postMessage(pose);
    } else if (time < deadline) {
      next = pose;
      latestTime = time;
    } else {
      next = null;
      // The lens fallback starts a fresh paint. Finish this one first.
      queueMicrotask(fallback);
    }
  }
  worker.addEventListener('message', ({data}) => {
    if (data !== 'painted') return;
    deadline = 0;
    if (next) { send(next,latestTime); next = null; }
  });
  return send;
}

const firstByte = .70;

// Measure the two words with the eye in place of the final o in Hello
// and the second o in Seaboose. Its iris matches the lowercase height.
function inscription(width,height,carriers) {
  const map = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const shapes = [];
  function type(size,small) {
    map.font = (small ? '490 ' : '535 ')+size+'px Oxanium, sans-serif';
    map.letterSpacing = size*(small ? .115 : -.018)+'px';
  }
  function write(text,x,baseline,size,side,start,end) {
    const small = !side;
    type(size,small);
    const ink = map.measureText(text);
    const h = Math.max(small ? .88 : 1.35,size/(small ? 16 : 46));
    const w = h*.7;
    const cols = map.canvas.width = Math.ceil(ink.width/w)+4;
    const rows = map.canvas.height = Math.ceil((ink.actualBoundingBoxAscent+ink.actualBoundingBoxDescent)/h)+4;
    map.scale(1/w,1/h);
    type(size,small);
    const dy = ink.actualBoundingBoxAscent+2*h;
    map.fillText(text,2*w,dy);
    const mask = map.getImageData(0,0,cols,rows).data;
    shapes.push({x:x-2*w,y:baseline-dy,cols,rows,w,h,mask,side,start,end});
  }
  function line(left,right,first) {
    type(100,false);
    const before = map.measureText(left).width;
    const after = map.measureText(right).width;
    const gap = first ? 27 : 0;
    const diameter = 84;
    const unit = Math.min(width*(first ? .84 : .9)/(before+diameter+gap+after),height*.49/100);
    const center = (width+(before-gap-after)*unit)/2;
    const baseline = height*.5+map.measureText('o').actualBoundingBoxAscent*.5*unit;
    const end = first ? 2.53 : 4.96;
    write(left,center-(diameter/2+before)*unit,baseline,unit*100,-1,first ? firstByte : 3.02,end);
    write(right,center+(diameter/2+gap)*unit,baseline,unit*100,1,first ? 1.025 : 3.06,end);
    return {center,diameter:diameter*unit};
  }
  const hello = line('Hell',"I'm",true);
  const handle = line('Seabo','se',false);
  const name = 'Sebastian Marquez';
  const size = Math.min(width*.047,Math.max(16,handle.diameter*.184),height*.09);
  type(size,true);
  const labelWidth = map.measureText(name).width;
  const x = Math.min(width*.95-labelWidth,handle.center-labelWidth/2);
  write(name,x,height*.5+handle.diameter*.64+size*.72,size,0,3.19,4.93);
  return {hello,handle,layout:{width,height,shapes,carriers,dpr:devicePixelRatio}};
}

function setupHeadline(script,glyphs) {
  let canvas = document.getElementById('letters');
  const camera = document.querySelector('.camera');
  let worker, writer, send, carriers, hello, handle, width, diameter, font;
  let ready = false, ended = false;
  const mix = (a,b,t) => a+(b-a)*t;
  function ease(t) {
    t = Math.max(0,Math.min(1,t));
    return t*t*(3-2*t);
  }

  function fit() {
    if (ended || !canvas.clientWidth || !canvas.clientHeight) return;
    width = canvas.clientWidth;
    diameter = camera.offsetWidth;
    const words = inscription(width,canvas.clientHeight,carriers);
    hello = words.hello;
    handle = words.handle;
    const {layout} = words;
    if (worker) worker.postMessage(layout,layout.shapes.map(shape=>shape.mask.buffer));
    else {
      writer.layout(layout);
      ready = true;
    }
  }

  // A single pose places the live eye and the roots of the moving bytes.
  function paint(age,routes,time) {
    if (ended) return;
    if (!ready) {
      // A stalled initial request never sends an error or a layout.
      if (time >= workerTimeout) local();
      return;
    }
    const form = ease((age-.40)/1.02);
    const shift = ease((age-2.83)/.65);
    const absorb = ease((age-5.23)/.77);
    const center = mix(width/2,mix(hello.center,handle.center,shift),form*(1-absorb));
    const size = mix(mix(diameter*.79,mix(hello.diameter,handle.diameter,shift),form),diameter,absorb);
    camera.style.translate = (center-width*.5)+'px 0';
    camera.style.scale = size/diameter;
    // Hold the camera in sync, but leave the empty lettering canvas untouched.
    if (age < firstByte) return;
    if (worker) send([age,routes,center,size],time);
    else writer.paint(age,routes,center,size);
  }

  const observer = new ResizeObserver(fit);
  const measure = async () => {
    await font;
    if (ended) return;
    observer.observe(canvas);
    observer.observe(camera);
  };
  function local() {
    if (ended || writer) return;
    if (worker) {
      ready = false;
      worker.terminate();
      worker = send = null;
      observer.disconnect();
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
    writer = typeRenderer(canvas,glyphs);
    measure();
  }

  async function start(count) {
    carriers = count;
    if (matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return;
    camera.style.scale = .79;
    // Both renderers share the same font deadline, even after a handoff.
    font = Promise.race([document.fonts.load('500 100px Oxanium').catch(()=>{}),
      new Promise(resolve=>setTimeout(resolve,850))]);
    if (!canvas.transferControlToOffscreen || !window.createImageBitmap) return local();
    try {
      const atlas = await createImageBitmap(glyphs);
      if (ended || writer) return atlas.close();
      worker = new Worker(script);
      worker.onerror = local;
      worker.onmessage = ({data}) => { if (data === 'laidOut') ready = true; };
      send = latestFrame(worker,local);
      const target = canvas.transferControlToOffscreen();
      worker.postMessage({target,atlas},[target,atlas]);
      measure();
    } catch { local(); }
  }

  function finish() {
    ended = true;
    observer.disconnect();
    worker?.terminate();
    worker = writer = send = null;
    canvas.remove();
    canvas = null;
    camera.style.removeProperty('scale');
    camera.style.removeProperty('translate');
  }

  return {start,paint,finish,get ready() { return ready || ended; }};
}

// The script also serves as its own worker entry point. Keep only the
// latest pose in the queue if a previous frame is still being drawn.
const glyphs = typeof document !== 'undefined' && codeAtlas();
const headline = glyphs && setupHeadline(document.currentScript.src,glyphs);
if (!glyphs) {
  let renderer;
  self.onmessage = ({data}) => {
    if (data.target) renderer = typeRenderer(data.target,data.atlas);
    else if (data.shapes) {
      renderer.layout(data);
      self.postMessage('laidOut');
    } else {
      renderer.paint(...data);
      self.postMessage('painted');
    }
  };
}
