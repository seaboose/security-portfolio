// Two depths of suspended ink advect around an open iris. The stock, the film
// grain and both velocity fields are generated locally from reproducible seeds.
window.createAtmosphere = function createAtmosphere(canvas, frontCanvas) {
  'use strict';
  const g = canvas.getContext('2d'),
    veilTarget = frontCanvas?.getContext('2d');
  const { min, max, sin, cos, sqrt, exp } = Math;
  let width, height, ratio, L, grain, photo, bank, night, texture;
  let lastTime = 0,
    elapsed = 0,
    margins,
    shift = 0,
    impulse = 0;
  const clamp = v => min(1, max(0, v));
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  function rng(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  function plate(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }
  // Cold starts step through these same generators in short tasks. A direct
  // paint (for example, a still or a resize) can finish them synchronously.
  function finish(steps) {
    let step;
    do step = steps.next();
    while (!step.done);
    return step.value;
  }
  function* fogSource() {
    // A periodic scalar field. The two independent coarse velocity components
    // advect its ridges at different depths for a rolling, liquid silhouette.
    const rnd = rng(16133613);
    function* field(n, gain) {
      const out = new Float32Array(65536);
      let size = n,
        amp = 1;
      for (; size <= 256; size *= 2, amp *= gain) {
        const grid = new Float32Array(size * size);
        for (let i = 0; i < grid.length; i++) grid[i] = 2 * rnd() - 1;
        const mask = size - 1,
          f = size / 256;
        for (let y = 0, j = 0; y < 256; y++) {
          const y0 = (y * f) | 0,
            k = y0 * size,
            m = ((y0 + 1) & mask) * size;
          const a = y * f - y0,
            p = a * a * (3 - 2 * a);
          for (let x = 0; x < 256; x++, j++) {
            const x0 = (x * f) | 0,
              x1 = (x0 + 1) & mask;
            const b = x * f - x0,
              q = b * b * (3 - 2 * b);
            const u = grid[k + x0] * (1 - q) + grid[k + x1] * q;
            const v = grid[m + x0] * (1 - q) + grid[m + x1] * q;
            out[j] += amp * (u * (1 - p) + v * p);
          }
          if ((y & 31) === 31) yield;
        }
      }
      return out;
    }
    const X = yield* field(4, 0.51);
    const Y = yield* field(4, 0.51);
    const Z = yield* field(4, 0.55);
    const ink = new Float32Array(65536);
    for (let j = 0; j < 65536; j++) {
      if ((j & 4095) === 0) yield;
      const x = j & 255,
        y = j >> 8;
      const dx = sample(X, x + 13 * Y[j], y - 19 * X[j]),
        dy = sample(Y, x - 18 * X[j], y - 12 * Y[j]);
      const q = sample(Z, x + 18 * dx + 5 * X[j], y + 16 * dy - 3 * Y[j]);
      const a = 1 / (1 + 23 * (q - 0.24) * (q - 0.24));
      ink[j] = min(1, max(0.005, 0.18 + 0.52 * q + 0.18 * a + 0.08 / (1 + 380 * (q + 0.08) * (q + 0.08))));
    }
    return { X, Y, ink };
  }
  function sample(field, x, y) {
    // Inputs stay positive; bit masks tile exactly at the field boundary.
    x += 4096;
    y += 4096;
    const col = x | 0,
      row = y | 0,
      p = x - col,
      q = y - row;
    const a = (row & 255) << 8,
      b = ((row + 1) & 255) << 8,
      i = col & 255,
      j = (col + 1) & 255;
    return (
      (field[a + i] * (1 - p) + field[a + j] * p) * (1 - q) + (field[b + i] * (1 - p) + field[b + j] * p) * q
    );
  }
  // The high resolution texture stores optical thickness, not RGB. Sample
  // the two banks at independent positions in the evolving velocity field.
  let particles = null;
  let pending = !!window.airflow;
  const densityReady = window.airflow?.then(
    field => {
      particles = field;
      pending = false;
    },
    () => {
      pending = false;
    }
  );
  function sampleDensity(x, y) {
    // The seeded field doubles as a fallback when native decompression
    // is unavailable. Both renderers share the same light and pressure.
    if (!particles) return clamp(sample(texture.ink, x * 0.52, y * 0.52));
    x += 8192;
    y += 8192;
    const i = x | 0,
      j = y | 0,
      a = x - i,
      b = y - j;
    const u = i & 1023,
      v = (i + 1) & 1023,
      r = (j & 1023) << 10,
      s = ((j + 1) & 1023) << 10;
    return (
      ((particles[r + u] * (1 - a) + particles[r + v] * a) * (1 - b) +
        (particles[s + u] * (1 - a) + particles[s + v] * a) * b) /
      255
    );
  }
  // Distances are expressed in iris radii. Reuse the pixel-to-radius map until
  // the eye moves or resizes. Rebuild only the short pressure profile per frame.
  const bands = 2048,
    bandsPerRadius = 640;
  // Leave a narrow clear area for the engraved scale. The light around it
  // comes from seeing more paper through thinning ink, without an outline.
  let haloWidth = -1;
  const clearEdge = new Float32Array(bands);
  function protectScale(halo) {
    if (halo === haloWidth) return;
    haloWidth = halo;
    const outer = 1.072 + 0.118 * halo;
    for (let i = 0; i < bands; i++) clearEdge[i] = smooth(1.008, outer, i / bandsPerRadius);
  }
  const curl = new Float32Array(bands);
  const pressure = new Float32Array(bands);
  const ridge = new Float32Array(bands);
  const light = new Float32Array(bands);
  let clearRadius = 0,
    resistance = 0,
    curtain = 0,
    aroundEye = false;

  function mapRadii(eye) {
    const { w, h, dist } = photo;
    const radius = max(1, eye.r);
    if (photo.radius === radius && photo.cx === eye.x && photo.cy === eye.y) return;
    photo.radius = radius;
    photo.cx = eye.x;
    photo.cy = eye.y;
    const dx = width / w / radius,
      dy = height / h / radius;
    for (let y = 0, j = 0; y < h; y++) {
      const v = (y + 0.5) * dy - eye.y / radius;
      for (let x = 0; x < w; x++, j++) {
        const u = (x + 0.5) * dx - eye.x / radius;
        dist[j] = min(bands - 1, Math.round(bandsPerRadius * sqrt(u * u + v * v)));
      }
    }
  }

  const settled = Calibrate.pressureAt(1);
  function calibrate(scene, cues) {
    const intro = scene.phase === 'intro';
    aroundEye = (intro || scene.phase === 'home' || scene.phase === 'about') && scene.eye?.r > 0;
    if (!aroundEye) {
      curtain = 0;
      return;
    }
    mapRadii(scene.eye);
    const { halo = 0.6, irregularity = 0.75 } = scene.settings || {};
    protectScale(halo);
    const { growth, recoil, flare, spreadRadius, frontLight } = cues;
    const breath = max(-1, min(1, ((scene.stats?.pupil || 191) - 191) / 48));
    const exhale = 0.5 + 0.5 * sin(elapsed * 0.62);
    const restingRadius = 1.007 + halo * (0.121 + 0.019 * exhale) + 0.009 * breath;
    clearRadius = -0.34 + (restingRadius + 0.34) * growth + (0.03 + 0.043 * halo) * recoil;
    curtain = cues.curtain;

    // Strength only affects the travelling wave. At rest the scale always
    // returns to the same clear radius and slow curl.
    const displacement = intro && growth < 1 ? clamp(cues.displacement ?? 0.58) / 0.58 : 1;
    const pulse = sin(Math.PI * growth) * displacement;
    resistance = irregularity * min(1, growth * 6) * (0.35 + 0.58 * pulse);
    const offset = (0.066 + 0.017 * exhale + 0.018 * breath) * growth;

    // The travelling front pushes the texture outwards. A denser fold stays
    // just outside the scale, then relaxes with the eye after the light fades.
    for (let j = 0; j < bands; j++) {
      const d = j / bandsPerRadius;
      const wave = (d - 1.9 * growth - 0.21) * 2.21;
      const compression = 1 / (1 + wave * wave);
      const pile = (d - clearRadius - 0.16) * 5.22;
      const tail = 1 / (1 + pile * pile);
      ridge[j] = growth * (0.34 + 0.44 * exhale) * tail + pulse * 0.89 * compression;
      pressure[j] = offset * tail + 0.237 * pulse * compression + (0.044 * growth) / (1 + d * d);
      // Tangential slip follows the travelling front, then decays to a
      // slow curl in the denser fold. Each flow cell sets its own direction.
      curl[j] = irregularity * (0.058 * pulse * compression + 0.013 * tail * growth);
      const x = d / spreadRadius;
      const spread = 1 / (1 + x * x);
      light[j] = flare * spread * spread + (0.095 * halo + 0.31 * frontLight) * tail * growth;
    }
  }

  // The first light leaks through thinner strands on one side of the field.
  // As it focuses, the same spread becomes concentric with the iris.
  function skyLight(asymmetry, ink, u, v) {
    const bias = 0.42 * (0.43 - ink) - 0.011 * u - 0.006 * v;
    return 1 + asymmetry * max(-0.48, min(0.48, bias));
  }
  function plume(time, settings, stats, point, pull, aim, weight, active, asymmetry) {
    const { w, h, img, top, fog, veil, shape, U, V, dist } = photo;
    const base = night ? 241 : 8;
    // With the curtain shut, the foreground is opaque outside the soft
    // front. Only its transmitted light contributes to the visible image.
    const opaque = curtain === 1 && aroundEye && veilTarget;
    const reach = 1 / (2 * (0.152 + 0.095 * curtain));
    const { X, Y } = texture,
      src = img.data,
      veilAlpha = top.data;
    const { depth, refraction, density, response, irregularity = 0.75 } = settings;
    const ax = weight ? (2 * aim.x) / width - 1 : 0,
      ay = weight ? (2 * aim.y) / height - 1 : 0;
    const len = max(0.001, Math.hypot(ax, ay)),
      nx = ax / len,
      ny = ay / len;
    const px = point.x,
      py = point.y;
    const fx = (px + 1) * w * 0.5,
      fy = (py + 1) * h * 0.5;
    const gust = pull + 0.016 * response * max(-0.85, min(0.85, ((stats.pupil || 191) - 191) / 45));
    const windX = (stats.x || 0) * response,
      windY = (stats.y || 0) * response;
    const xout = px * 3 + windX * 3 + 3.5 * sin(time * 0.25);
    const yout = py * 3 + windY * 3 + 2.3 * cos(time * 0.23);
    const shear = (time * 1.19) % 256,
      flowY = (time * 1.46) % 256;
    const rise = (time * 2.65) % 1024,
      flow = (time * 1.91) % 1024;
    const nearX = px * 14 + windX * 12,
      nearY = py * 13 + windY * 12;
    const inv = 1 / (min(w, h) * (0.128 + 0.171 * refraction)) ** 2;
    const power = refraction * max(0, active) * 31;
    // Keep the spacing of the velocity samples close in screen space
    // across quality tiers. Integrate the two layers at every smoke cell.
    const stride = photo.quality >= 0.75 ? 4 : 2;
    for (let y = 0, j = 0, k = 3; y < h; y++) {
      const ry = y - fy,
        sy = (2 * y) / h - 1;
      let du = 0,
        dv = 0,
        press = 0,
        nextU = 0,
        nextV = 0,
        nextP = 0,
        stepU = 0,
        stepV = 0,
        stepP = 0;
      for (let x = 0; x < w; x++, j++, k += 4) {
        const rx = x - fx;
        const u = U[j],
          v = V[j];
        if ((x & (stride - 1)) === 0) {
          const a = sample(X, 0.48 * u + shear, 0.52 * v - flowY);
          const b = sample(Y, 0.53 * u - flowY, 0.58 * v + shear);
          const focus = max(0, 1 - (rx * rx + ry * ry) * inv);
          const lens = (power * focus * focus) / min(w, h);
          du = nextU;
          dv = nextV;
          press = nextP;
          nextU = 4.65 * a + xout + gust * (u - 58) - rx * lens;
          nextV = 4.65 * b + yout + gust * (v - 71) - ry * lens;
          if (aroundEye) {
            const drift = curl[dist[j]] * (a - b);
            nextU += drift * (v - 71);
            nextV -= drift * (u - 58);
          }
          if (weight) {
            const sx = (2 * x) / w - 1,
              along = sx * nx + sy * ny,
              across = Math.abs(ny * sx - nx * sy);
            nextP = weight * smooth(0.03, 0.94, 0.53 + across - 1.55 * along);
          }
          if (x === 0) {
            du = nextU;
            dv = nextV;
            press = nextP;
          }
          stepU = (nextU - du) / stride;
          stepV = (nextV - dv) / stride;
          stepP = (nextP - press) / stride;
        }
        du += stepU;
        dv += stepV;
        press += stepP;
        const band = aroundEye ? dist[j] : 0;
        // Always advance the flow interpolator above. Once the smoke has
        // retreated, neither layer can contribute inside the clear aperture.
        if (aroundEye && curtain === 0 && clearEdge[band] === 0) {
          src[k] = veilAlpha[k] = 0;
          continue;
        }
        const push = aroundEye ? pressure[band] : 0;
        const advX = u - (u - 58) * push,
          advY = v - (v - 71) * push;
        const a = sampleDensity(1.65 * (advX + du) + flow, 1.45 * (advY + dv) + rise);
        const b = sampleDensity(
          2.69 * (advY - 0.33 * (v - advY)) - 1.8 * dv + nearX - flow + 407,
          3.2 * (advX - 0.33 * (u - advX)) + 1.6 * du + nearY + rise + 240
        );
        const c = sampleDensity(1.15 * advX - 1.32 * du + 818 - rise, 1.28 * advY + dv + 520 + flow);
        if (opaque && band > bandsPerRadius * 0.75) {
          const ink = 0.42 * a + 0.35 * b + 0.23 * c;
          const lit = light[band] * (asymmetry ? skyLight(asymmetry, ink, u - 58, v - 71) : 1);
          const shade = 255 * clamp(0.03 + 0.112 * (1 - ink) + lit * (1.37 - 0.86 * ink));
          veilAlpha[k - 3] = veilAlpha[k - 2] = shade;
          veilAlpha[k - 1] = shade + 1;
          veilAlpha[k] = 255;
          continue;
        }
        const m = shape[j];
        const mass = max(0, m * 0.82 + 0.315 + press * 0.52 + (aroundEye ? 0.77 * ridge[band] : 0));
        const body = mass * (1.56 * a + 0.83 * c + 0.33 * b - 0.211 + 0.12 * density) + press * 0.13;
        const high = mass * (1.22 * b + 0.53 * a + 0.22 * c - 0.294 + press * 0.17);
        // Density controls absorption. Multiple depths preserve thin
        // illuminated streamers in front of almost-black folds.
        const absorption = max(0, body * (0.97 + 0.74 * density));
        const smoke = 1 - 1 / ((1 + 0.71 * absorption) * (1 + 1.14 * absorption));
        const silk = max(0, high) / (1 + 0.74 * max(0, high));
        if (aroundEye) {
          // Dense wisps linger while the front slips through thinner gaps.
          // Derive the resistance from the advected banks so it moves with them.
          const ink = 0.42 * a + 0.35 * b + 0.23 * c;
          const lag = resistance * (ink - 0.415 + 0.065 * (m - 1));
          const front = (band / bandsPerRadius - clearRadius + lag) * reach + 0.5;
          const boundary = (1 - curtain) * clearEdge[band] + curtain;
          const backGate = clamp(front + 0.058) * boundary;
          const frontGate = clamp(front - 0.1 + 0.34 * irregularity * (b - a)) * boundary;
          const air = backGate * backGate * (3 - 2 * backGate);
          const cloud = frontGate * frontGate * (3 - 2 * frontGate);
          let lit = light[band];
          if (asymmetry) lit *= skyLight(asymmetry, ink, u - 58, v - 71);
          const thickness = curtain + (1 - curtain) * silk;
          let shade = base + lit * (night ? 15 : 124);
          if (curtain > 0) {
            // Mix by optical thickness. In the inverse theme the receding
            // dark layer must not turn white while it still fills the frame.
            const transmitted = clamp(0.03 + 0.112 * (1 - ink) + lit * (1.37 - 0.86 * ink));
            shade += (255 * transmitted - shade) * (curtain / thickness);
          }
          src[k] = 255 * clamp(smoke + 0.095 * ridge[band]) * air;
          veilAlpha[k - 3] = veilAlpha[k - 2] = shade;
          veilAlpha[k - 1] = shade + 1;
          veilAlpha[k] = 255 * cloud * thickness;
        } else {
          src[k] = 255 * smoke;
          veilAlpha[k - 3] = veilAlpha[k - 2] = base;
          veilAlpha[k - 1] = base + 1;
          veilAlpha[k] = 255 * silk;
        }
      }
    }
    fog.putImageData(img, 0, 0);
    if (veilTarget && (depth > 0 || curtain > 0)) veil.putImageData(top, 0, 0);
  }
  function* newSmoke(quality, width, height) {
    // Cap the flow simulation independently of the crisp eye and optical details.
    const d =
      quality * min(1, sqrt((width < 680 ? 153000 : 217000) / (width * height)), 1320 / max(width, height));
    const w = max(1, Math.round(width * d)),
      h = max(1, Math.round(height * d)),
      r = min(w, h);
    const fog = plate(w, h),
      img = fog.createImageData(w, h);
    const veil = plate(w, h),
      top = veil.createImageData(w, h);
    const shape = new Float32Array(w * h),
      U = shape.slice(),
      V = shape.slice();
    // Project the broad curl field once on a coarse mesh. Keep the smaller
    // eddies at the simulation resolution so their silhouette stays feathery.
    const cols = Math.ceil(w / 4) + 1,
      rows = Math.ceil(h / 4) + 1;
    const sx0 = new Float32Array(cols * rows),
      sy0 = sx0.slice(),
      m0 = sx0.slice();
    const radius = min(0.293 * w, 0.327 * h);
    for (let j = 0, i = 0; j < rows; j++) {
      if ((j & 7) === 0) yield;
      for (let k = 0; k < cols; k++, i++) {
        const x = k * 4,
          y = j * 4;
        const a = (x - w * 0.5) / w,
          b = (y - h * 0.5) / h,
          dist = sqrt(a * a * w * w + b * b * h * h) / radius;
        const u = (204 * (x - 0.5 * w)) / r,
          v = (204 * (y - 0.5 * h)) / r;
        // The tear-shaped vortices are staggered across the four quadrants.
        // Opposing curls pull material up and around the eye.
        const ax = a - 0.314,
          ay = b - 0.128 + 0.074 * sin(11 * a);
        const bx = a + 0.287,
          by = b + 0.158 - 0.089 * sin(13 * a + 0.82);
        const cx = a - 0.339,
          cy = b + 0.227 - 0.067 * sin(13 * a);
        const ex = a + 0.342,
          ey = b - 0.243 + 0.116 * cos(13 * a);
        const m1 = exp(-ax * ax * 10 - ay * ay * 23),
          m2 = exp(-bx * bx * 11 - by * by * 23);
        const m3 = exp(-cx * cx * 16 - cy * cy * 21),
          m4 = exp(-ex * ex * 14 - ey * ey * 21);
        const edge = exp(-4.7 * (dist - 1.14) * (dist - 1.14));
        const eddy = exp(-2.1 * (dist - 0.75) * (dist - 0.75));
        const swirl = 0.35 * eddy - 0.1 * edge;
        const du = u * cos(swirl) - v * sin(swirl),
          dv = u * sin(swirl) + v * cos(swirl);
        const torque = 0.38 * m2 - 0.41 * m1 + 0.23 * m4 - 0.28 * m3;
        const sx = max(-1, min(1, 4 * a)),
          sy = max(-1, min(1, 4 * b));
        const tx = (sx * 46 * w) / r,
          ty = (sy * 26 * h) / r;
        const ru = du - tx,
          rv = dv - ty;
        sx0[i] = ru * cos(torque) - rv * sin(torque) + tx + 58;
        sy0[i] = ru * sin(torque) + rv * cos(torque) + ty + 71;
        const fringe = exp(-6 * (dist - 1.04) * (dist - 1.04));
        const lift = 0.71 + 0.24 * sin(9 * a + 6 * b);
        const corner = 1 - 0.32 * smooth(0.68, 1, Math.abs(b) * 2) * smooth(0.28, 0.92, Math.abs(a) * 2);
        m0[i] =
          corner *
          (0.67 * edge + 0.96 * m1 + 1.1 * m2 + 0.69 * m3 + 0.7 * m4 + 0.14 * eddy + 0.55 * fringe * lift);
      }
    }
    function interp(array, j, u, v) {
      return (
        (array[j] * (1 - u) + array[j + 1] * u) * (1 - v) +
        (array[j + cols] * (1 - u) + array[j + cols + 1] * u) * v
      );
    }
    for (let y = 0, i = 0; y < h; y++) {
      if ((y & 15) === 0) yield;
      for (let x = 0; x < w; x++, i++) {
        const u = (204 * (x - 0.5 * w)) / r,
          v = (204 * (y - 0.5 * h)) / r;
        const fine =
          0.49 * sample(texture.X, u * 1.8, v * 1.45) + 0.47 * sample(texture.Y, u * 1.11, v * 0.9);
        const j = (x >> 2) + (y >> 2) * cols,
          p = (x & 3) * 0.25,
          q = (y & 3) * 0.25;
        U[i] = interp(sx0, j, p, q) + 1.25 * fine;
        V[i] = interp(sy0, j, p, q) + 1.38 * fine;
        shape[i] = interp(m0, j, p, q) + 0.14 * fine;
      }
    }
    return { w, h, quality, fog, img, veil, top, shape, U, V, dist: new Uint16Array(w * h) };
  }
  function tint(photo, night) {
    const data = photo.img.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = night ? 240 : 7;
      data[i + 2] = night ? 243 : 10;
    }
    photo.dark = night;
    photo.ready = false;
  }
  function grainPlate(night) {
    const p = plate(181, 181),
      data = p.createImageData(181, 181),
      rnd = rng(7549421);
    for (let j = 0; j < data.data.length; j += 4) {
      data.data[j] = data.data[j + 1] = data.data[j + 2] = night ? 251 : 0;
      data.data[j + 3] = rnd() ** 3 * 255;
    }
    p.putImageData(data, 0, 0);
    return g.createPattern(p.canvas, 'repeat');
  }
  function hole(c, x, y, rx, ry, a, core = 0.12) {
    if (a < 0.001 || rx < 1 || ry < 1) return;
    c.save();
    c.globalAlpha = clamp(a);
    c.translate(x, y);
    c.scale(rx, ry);
    const f = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, '#000');
    f.addColorStop(core, '#000');
    f.addColorStop(core * 0.6 + 0.4, '#0009');
    f.addColorStop(1, '#0000');
    c.fillStyle = f;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function front(c, wave, a, strength) {
    if (!wave || wave.r <= 1 || a < 0.001) return;
    const { x, y, r } = wave,
      b = min(r * 0.64, L * (0.027 + 0.054 * strength));
    const f = c.createRadialGradient(x, y, r - b, x, y, r + b);
    f.addColorStop(0, '#000');
    f.addColorStop(0.28, '#000f');
    f.addColorStop(0.5, '#0006');
    f.addColorStop(0.66, '#0000');
    c.fillStyle = f;
    c.globalAlpha = clamp(a);
    c.fillRect(0, 0, width, height);
    const l = c.createRadialGradient(x, y, r - b, x, y, r + b);
    const color = night ? '#f7f4ee' : '#0d0d11';
    l.addColorStop(0, color + '00');
    l.addColorStop(0.42, color + '00');
    l.addColorStop(0.53, color + 'b0');
    l.addColorStop(0.62, color + '48');
    l.addColorStop(1, color + '00');
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha *= strength;
    c.fillStyle = l;
    c.fillRect(0, 0, width, height);
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 1;
  }
  // While reading, only simulate four narrow strips. Reuse the same field
  // as the surrounding plumes, with finer strands at the trailing edges.
  function paperEdges(s, amount) {
    if (amount < 0.001) return;
    if (!texture) texture = finish(fogSource());
    if (!margins) {
      const n = max(192, min(490, Math.round(max(width, height) * 0.5)));
      const d = max(19, Math.round(n * 0.079));
      const c = plate(n, d * 4);
      margins = {
        n,
        d,
        c,
        img: c.createImageData(n, d * 4),
        along: new Float32Array(n),
        edge: new Float32Array(n),
      };
    }
    const { n, d, c, img, along, edge } = margins,
      pixels = img.data;
    if (margins.dark !== night) {
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = pixels[i + 1] = night ? 239 : 12;
        pixels[i + 2] = night ? 241 : 14;
      }
      margins.dark = night;
    }
    const { X, Y, ink } = texture;
    const alpha = 255 * amount * (night ? 0.51 : 0.62),
      eye = s.eye;
    const speed = clamp(s.settings?.motion ?? 0.52);
    // Scroll position moves each fold along the paper. The shorter impulse
    // bends it inward a little before it comes to rest again.
    if (!s.still) {
      shift = (s.scroll?.top || 0) * 0.014 * speed;
      impulse = (s.scroll?.velocity || 0) * speed;
    }
    const cx = (elapsed * 0.67) % 256,
      cy = (elapsed * 0.51) % 256;
    const vx = (elapsed * 0.65) % 256,
      vy = (elapsed * 0.71) % 256;
    const ix = (elapsed * 0.66) % 256,
      iy = (elapsed * 0.94) % 256;
    const target = veilTarget || g;
    const iris = eye?.r > 2 ? eye.r : 0;
    const inner = iris * iris * 0.85,
      outer = iris * iris * 1.28;
    for (let side = 0; side < 4; side++) {
      const upright = side < 2,
        reverse = side % 2;
      const length = upright ? height : width,
        span = upright ? width : height;
      const band = min(0.17 * L, span * (upright ? 0.099 : 0.082));
      const dist = eye ? (upright ? eye.x : eye.y) : 0;
      const offset = reverse ? span - dist : dist;
      const axis = eye ? (upright ? eye.y : eye.x) : 0;
      const drift = shift * (upright ? 1 : reverse ? 0.31 : -0.29);
      const phase = 18 + side * 64;
      for (let i = 0; i < n; i++) {
        const p = i / (n - 1);
        const gap = p * length - axis;
        along[i] = gap * gap;
        edge[i] = upright
          ? smooth(0, 0.21, p) * smooth(1, 0.87, p)
          : smooth(0.12, 0.32, p) * smooth(0.91, 0.72, p);
      }
      for (let row = 0, j = 4 * (side * n * d) + 3; row < d; row++) {
        const f = row / (d - 1),
          taper = 1 - smooth(0.036, 0.83, f);
        const gap = f * band - offset;
        const level = phase + f * 37;
        for (let i = 0; i < n; i++, j += 4) {
          const protect = iris ? smooth(inner, outer, along[i] + gap * gap) : 1;
          const mix = taper * edge[i] * protect;
          if (mix < 0.002) {
            pixels[j] = 0;
            continue;
          }
          const u = (i * 196 * length) / (n * L) + drift + phase;
          const curl = sample(X, u * 0.52 + cx, level * 0.62 - cy);
          const v = level + 10 * curl + impulse * (2.4 + 2 * curl);
          const valley = sample(Y, 0.92 * u - vx, v + vy);
          const film = sample(ink, u + 12 * valley + ix, v - 7 * valley + iy);
          const thread = valley + 0.16 * film - 0.1;
          const wisp = 0.64 * film + 0.25 * film * film + 0.35 / (1 + 270 * thread * thread);
          pixels[j] = alpha * mix * wisp;
        }
      }
      c.putImageData(img, 0, 0, 0, side * d, n, d);
      target.save();
      if (upright) target.transform(0, 1, reverse ? -1 : 1, 0, reverse ? width : 0, 0);
      else if (reverse) target.transform(1, 0, 0, -1, 0, height);
      target.drawImage(c.canvas, 0, side * d, n, d, 0, 0, length, band);
      target.restore();
    }
  }
  // A continuous layer of drifting ink holds the white type against the
  // brightest parts of the smoke, even with the density control at zero.
  function landingSmoke(opacity) {
    if (!veilTarget || opacity < 0.001) return;
    if (!texture) texture = finish(fogSource());
    const size = min(0.44 * height, max(129, min(255, 0.248 * height)));
    const rows = Math.ceil(size / 22),
      cols = Math.ceil(width / 22);
    if (!bank || bank.canvas.width !== cols || bank.canvas.height !== rows) {
      bank = plate(cols, rows);
      bank.image = bank.createImageData(cols, rows);
    }
    const data = bank.image.data;
    const top = height < 530 ? 48 : min(95, max(58, height * 0.089));
    const side = min(0.38, (1.28 * max(220, width * 0.21)) / width);
    for (let j = 0, k = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++, k += 4) {
        const v = (j + 0.5) / rows,
          u = (i + 0.5) / cols;
        const roll = sample(texture.X, 105 * u + elapsed, 27 * v - elapsed * 0.75);
        const falloff = 1 - smooth(side * 0.92, side + 0.105, min(u, 1 - u));
        const thickness = 1 - smooth(top * 0.82, size, v * size + roll * 24);
        data[k] = data[k + 1] = 12;
        data[k + 2] = 14;
        data[k + 3] = 255 * thickness * (0.73 + 0.08 * roll) * falloff;
      }
    }
    bank.putImageData(bank.image, 0, 0);
    veilTarget.save();
    veilTarget.globalCompositeOperation = 'source-over';
    veilTarget.globalAlpha = opacity;
    veilTarget.drawImage(bank.canvas, 0, 0, width, size);

    // Only the guidance cue occupies the bottom edge.
    const cueSpan = min(width * 0.68, max(350, width * 0.45));
    const rise = min(size, 195);
    veilTarget.translate(width, height);
    veilTarget.scale(-1, -1);
    veilTarget.drawImage(bank.canvas, 0, 0, cols * 0.5, rows, 0, 0, cueSpan, rise);
    veilTarget.restore();
  }

  // While the recorded density table decodes, use the same seeded ink
  // as the fallback. Stage just the dark front at low resolution. Keeping
  // its exposure on the opening clock avoids a black hold or a white flash.
  let unlit;
  function paintUnlit(eye, cues) {
    if (!texture) texture = finish(fogSource());
    if (!unlit) {
      unlit = plate(144, 81);
      unlit.image = unlit.createImageData(144, 81);
    }
    const { width: w, height: h, data } = unlit.image;
    const radius = max(1, (eye?.r || L * 0.3) * cues.spreadRadius);
    for (let j = 0, p = 0; j < h; j++) {
      const y = ((j + 0.5) / h - 0.5) * height;
      for (let i = 0; i < w; i++, p += 4) {
        const x = ((i + 0.5) / w - 0.5) * width;
        const ink = sample(texture.ink, 0.23 * x, 0.23 * y + elapsed);
        const falloff = 1 / (1 + (x * x + y * y) / (radius * radius));
        let lit = cues.flare * falloff * falloff;
        if (cues.asymmetry) lit *= skyLight(cues.asymmetry, ink, (204 * x) / L, (204 * y) / L);
        data[p] = data[p + 1] = 36 - 29 * ink + 255 * lit * (1.37 - 0.86 * ink);
        data[p + 2] = data[p] + 1;
        data[p + 3] = 255;
      }
    }
    unlit.putImageData(unlit.image, 0, 0);
    veilTarget.drawImage(unlit.canvas, 0, 0, width, height);
  }

  const qualityFor = s => min(1, max(0.48, s.quality ?? 1));
  function resize({ w, h: H, dark }) {
    const dpr = min(devicePixelRatio || 1, 1.35, 1860 / max(w, H));
    if (night !== dark) {
      night = dark;
      grain = null;
    }
    if (w !== width || H !== height || ratio !== dpr) {
      width = w;
      height = H;
      ratio = dpr;
      L = min(w, H);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(H * dpr);
      if (frontCanvas) {
        frontCanvas.width = canvas.width;
        frontCanvas.height = canvas.height;
      }
      photo = margins = null;
    }
  }

  // Prepare without clearing either visible canvas. A new request, a direct
  // paint, or an abort invalidates any work still waiting for the renderer.
  let generation = 0;
  function* buildLayers(s) {
    if (!texture) texture = yield* fogSource();
    const { w, h, dark } = s;
    const quality = qualityFor(s);
    const reusable = width === w && height === h && photo?.quality === quality;
    const next = reusable ? photo : yield* newSmoke(quality, w, h);
    yield;
    const pattern = night === dark && grain ? grain : grainPlate(dark);
    yield;
    return { next, pattern };
  }
  async function prepare(s) {
    const id = ++generation;
    const { w, h } = s;
    const current = () => id === generation && !s.signal?.aborted && w === s.w && h === s.h;
    if (!s.w || !s.h || !current()) return false;
    const layers = buildLayers(s);
    let deadline = performance.now() + 5;
    let step = layers.next();
    while (!step.done) {
      if (performance.now() >= deadline) {
        if (window.scheduler?.yield) await window.scheduler.yield();
        else await new Promise(resolve => setTimeout(resolve, 0));
        if (!current()) return false;
        deadline = performance.now() + 5;
      }
      step = layers.next();
    }
    // A failed or unavailable decoder uses the same seeded ink for the
    // entire opening. Never switch between density maps mid-reveal.
    await densityReady;
    if (!current()) return false;
    resize(s);
    photo = step.value.next;
    grain = step.value.pattern;
    if (photo.dark !== night) tint(photo, night);
    if (s.eye?.r > 0) mapRadii(s.eye);
    protectScale(s.settings?.halo ?? 0.6);
    return true;
  }

  function paint(s) {
    generation++;
    const { w, h: H, phase, t, wave, eye, aim } = s;
    if (!w || !H) return;
    resize(s);
    const settings = s.settings || {
      density: 0.68,
      depth: 0.53,
      motion: 0.52,
      pulse: 0.7,
      refraction: 0.65,
      response: 0.65,
    };
    const { density, depth, refraction, pulse } = settings;
    const intro = phase === 'intro',
      turn = phase === 'turn',
      read = phase === 'read';
    // The growing aperture already pushes smoke outward. Thin the
    // remaining edges only once the pupil has started to expand.
    const immersion = smooth(0.12, 0.49, s.diveProgress || 0);
    const complete = read ? 1 : turn ? smooth(0.68, 0.97, t) : immersion;
    const calm = clamp(s.calm || 0);
    const pull = turn ? 0.21 * pulse * smooth(0.025, 0.21, t) * (1 - smooth(0.21, 0.43, t)) : 0;
    const time = s.time || 0,
      point = s.pointer || { x: 0, y: 0 };
    const cues = s.cues ?? (intro ? Calibrate.pressureAt(t, settings) : settled);
    if (intro) elapsed = (s.smokeTime ?? t * Calibrate.durationMs * 0.001) * 2.05 * settings.motion;
    else if (!s.still) elapsed += max(0, time - lastTime) * settings.motion * 2.05 * (1 - 0.81 * calm);
    lastTime = time;
    const layers = veilTarget ? [g, veilTarget] : [g];
    for (const c of layers) {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, w + 1, H + 1);
    }
    if (immersion === 1) return;
    if (intro && pending && t < 0.16 && veilTarget) return paintUnlit(eye, cues);
    const shade = (turn ? 1 - smooth(0, 0.18, t) : 1 - complete) * cues.masthead;
    const loaded = min(1, density * 4.4);
    const remnants = immersion ? 0 : clamp(settings.residual ?? 0.62) * complete * loaded;
    const strength = loaded * (1 - complete);
    if (strength < 0.002) {
      paperEdges(s, remnants);
      if (!read) landingSmoke(shade);
      return;
    }
    const concealed = intro && !s.engaged;
    const active = turn ? 1 - smooth(0.02, 0.29, t) : concealed ? 0 : 1;
    const tunnel = active * clamp(settings.peripheral ?? 0.75) * clamp(aim?.strength || 0);
    const ray = concealed ? { x: 0, y: 0 } : point;
    // The controller supplies stable tiers. Only the plume grid changes
    // resolution. The eye, grain, engraved text and masks stay at full size.
    const quality = qualityFor(s);
    if (!photo || photo.quality !== quality) {
      if (!texture) texture = finish(fogSource());
      photo = finish(newSmoke(quality, width, height));
    }
    // The field may be reused for one or more home frames. The grain, pointer
    // and heading masks still use the current coordinates on every paint.
    if (s.advect !== false || photo.dark !== night || !photo.ready) {
      if (photo.dark !== night) tint(photo, night);
      calibrate(s, cues);
      plume(elapsed, settings, s.stats || {}, ray, pull, aim, tunnel, active, cues.asymmetry);
      photo.ready = true;
    }
    g.drawImage(photo.fog.canvas, 0, 0, width, height);
    if (veilTarget && (depth > 0 || curtain > 0))
      veilTarget.drawImage(photo.veil.canvas, 0, 0, width, height);
    if (!grain) grain = grainPlate(night);
    for (const c of layers) {
      const near = c === veilTarget;
      if (near && ((!depth && !curtain) || complete === 1)) {
        c.clearRect(0, 0, w, H);
        continue;
      }
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = grain;
      c.globalAlpha = (near ? 0.48 : 0.34) * (night && intro ? 1 - curtain : 1);
      c.fillRect(0, 0, w, H);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      if (eye?.r > 2 && !aroundEye) {
        // The halo is clear air. Its width follows the physical scale and
        // contracts a few pixels as the eye inhales. No drop shadow or stroke.
        const breath = max(-1, min(1, ((s.stats?.pupil || 191) - 191) / 48));
        const rim = 1.098 + 0.008 * breath;
        const focus = turn ? 1 - smooth(0.12, 0.52, t) : 1;
        const outer = 1.148 + focus * (0.118 + 0.011 * sin(elapsed * 0.6) + 0.012 * breath);
        const k = near ? 0.9 + focus * (outer - 0.92) : outer;
        hole(c, eye.x, eye.y, eye.r * k, eye.r * k, 1, min(0.96, (0.89 + (rim - 0.89) * focus) / outer));
      }

      // Reduced motion keeps all four labels readable.
      if (s.revealAll > 0)
        for (const label of s.headings) {
          hole(c, label.x, label.y, label.w * 1.05 + 48, label.h * 1.08 + 41, 0.96 * s.revealAll, 0.47);
        }
      if (active && refraction) {
        const radius = L * (0.107 + 0.176 * refraction);
        const intensity = active * refraction * (near ? 1 : 0.88);
        const x = (0.5 + 0.5 * point.x) * w,
          y = (0.5 + 0.5 * point.y) * H;
        hole(c, x, y, radius, radius, intensity, 0.15);
        if (s.trail)
          for (const q of s.trail)
            hole(c, q.x, q.y, radius * 0.71, radius * 0.71, intensity * q.strength * 0.188, 0.19);
      }
      if (turn && s.titleSpot) {
        const box = s.titleSpot;
        // The heading leads the optical edge. Lighten its path before the
        // actual front arrives, then release the patch as the wave overtakes it.
        const visible = smooth(0, 0.037, t) * (1 - smooth(0.57, 0.75, t));
        hole(
          c,
          box.x,
          box.y,
          max(0.23 * L, box.w * 1.18 + 34),
          max(0.173 * L, box.h * 2.16),
          0.94 * visible,
          0.31
        );
      }
      if (!concealed && aim?.strength > 0) hole(c, aim.x, aim.y, L * 0.44, L * 0.33, aim.strength, 0.49);
      if (!intro && s.memory)
        for (const p of s.memory) {
          const m = clamp(p.strength) * (1 - 0.83 * tunnel);
          if (m > 0.001) hole(c, p.x, p.y, L * (0.28 + 0.13 * m), L * (0.19 + 0.129 * m), 0.69 * m, 0.32);
        }
      if (wave && turn) front(c, wave, 1 - smooth(0.86, 1, t), refraction);
      if (complete > 0.001) hole(c, w * 0.5, H * 0.5, w * 0.92, H * 0.91, complete, 0.47);
      const baseAlpha = (near ? depth * 0.72 * (1 - complete) : 0.99) * (night ? 0.72 : 1);
      const exposure = intro && night && !near ? 1 - curtain : 1;
      const alpha = strength * exposure * (baseAlpha + (intro && near ? curtain * (1 - baseAlpha) : 0));
      if (alpha < 0.999) {
        c.fillStyle = '#000';
        c.globalAlpha = 1 - alpha;
        c.fillRect(0, 0, w, H);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
    paperEdges(s, remnants);
    landingSmoke(shade);
  }
  return { prepare, paint };
};
