// Bake the optical thickness of entrained smoke sheets in a tileable flow.
// Each eddy twists, without a radial displacement, around its own center.
// Transport from the finest scales towards the inlet in reverse time.
'use strict';
const fs = require('node:fs'),
  zlib = require('node:zlib');
const N = 1024;
let seed = 3811867;
const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const { sin, cos, hypot, sqrt, exp, floor, abs, max, min } = Math;
const U = new Float64Array(N * N),
  V = U.slice();
for (let j = 0; j < N * N; j++) {
  U[j] = j % N;
  V[j] = j >> 10;
}
let density = new Float32Array(N * N),
  tmp = density.slice();
function advect(n, amp, iterations = 1) {
  const dx = rnd() * N,
    dy = rnd() * N,
    f = n / N,
    m = n - 1;
  const swirl = Float32Array.from(
    { length: n * n },
    () => (amp * (0.65 + rnd() * 0.6) * (rnd() < 0.5 ? -1 : 1)) / iterations
  );
  for (let j = 0, k = 0; j < N; j++)
    for (let h = 0; h < N; h++, k++) {
      const x = h + dx,
        y = j + dy,
        i = floor(x * f),
        l = floor(y * f);
      const u = x * f - i - 0.5,
        v = y * f - l - 0.5;
      const d = max(0, 1 - 4 * (u * u + v * v));
      const q = swirl[(i & m) + (l & m) * n] * d * d;
      const a = cos(q) - 1,
        b = sin(q);
      U[k] = N + h + (u * a - v * b) / f;
      V[k] = N + j + (u * b + v * a) / f;
    }
  for (let iter = 0; iter < iterations; iter++) {
    for (let k = 0; k < U.length; k++) {
      const x = U[k],
        y = V[k],
        i = x | 0,
        j = y | 0,
        s = x - i,
        t = y - j;
      const row = (j & 1023) << 10,
        next = ((j + 1) & 1023) << 10,
        l = i & 1023,
        r = (i + 1) & 1023;
      tmp[k] =
        ((1 - s) * density[row + l] + s * density[row + r]) * (1 - t) +
        ((1 - s) * density[next + l] + s * density[next + r]) * t;
    }
    let swap = density;
    density = tmp;
    tmp = swap;
  }
}
function noise(n) {
  const a = Float32Array.from({ length: n * n }, () => rnd() * 2 - 1);
  return (x, y) => {
    x = (x * n) / N;
    y = (y * n) / N;
    const i = floor(x),
      j = floor(y),
      m = n - 1;
    const l = (j & m) * n,
      h = ((j + 1) & m) * n,
      s = i & m,
      t = (i + 1) & m;
    const u = x - i,
      v = y - j,
      p = u * u * (3 - 2 * u),
      q = v * v * (3 - 2 * v);
    return (a[l + s] * (1 - p) + a[l + t] * p) * (1 - q) + (a[h + s] * (1 - p) + a[h + t] * p) * q;
  };
}
const a = noise(4),
  b = noise(8),
  c = noise(16),
  d = noise(4),
  e = noise(8),
  f = noise(2);
const pixel = Buffer.alloc(N * N);
const gauss = x => 1 / (1 + x * x);
for (let j = 0; j < U.length; j++) {
  const x = U[j],
    y = V[j];
  const z = 0.66 * a(x, y) + 0.27 * b(x, y) + 0.09 * c(x, y),
    l = d(x, y) + 0.44 * e(x, y);
  const z1 = sin((2 * Math.PI * (x * 2 + y)) / N + 1.6 * d(x, y)),
    z2 = sin((2 * Math.PI * (y * 3 - x * 2)) / N + 0.63 * b(x, y));
  const sheet = max(0, z1 + 0.2),
    vapor = gauss(17 * (z2 - 0.14)) + 0.29 * gauss(44 * (z1 + 0.48));
  const q =
    0.44 * sheet * (0.64 + 0.64 * z) + 0.16 * gauss(3.3 * (l - 0.15)) + 0.6 * vapor + 0.55 * (z + 0.1);
  density[j] = max(0, q);
}
const billow = density.slice();
for (const [n, rate, repeat, it] of [
  [4, 3.6, 3, 5],
  [8, 2.4, 2, 3],
  [16, 1.15, 3, 2],
  [32, 0.58, 2, 1],
  [64, 0.22, 2, 1],
  [2, 3.9, 2, 6],
  [4, 3.9, 2, 4],
  [8, 2.2, 2, 3],
  [16, 1.17, 2, 2],
  [32, 0.59, 2, 1],
  [64, 0.42, 2, 1],
  [128, 0.21, 2, 1],
]) {
  for (let k = 0; k < repeat; k++) advect(n, rate, it);
  if (n === 2) billow.set(density);
}
for (let j = 0; j < U.length; j++) {
  const level = min(1, 1.04 * density[j] + 0.22 * billow[j]);
  pixel[j] = Math.round(level * 255);
}
const z = zlib.deflateSync(pixel, { level: 9 });
fs.writeFileSync(
  require('node:path').join(__dirname, '..', 'flow.js'),
  `// Precomputed, periodic 1024² fluid-density table. Decoded locally.
window.airflow=(()=>{
  if(!('DecompressionStream' in window))return Promise.resolve(null);
  const bytes=Uint8Array.from(atob('${z.toString('base64')}'),v=>v.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
    .then(data=>data.byteLength===1048576?new Uint8Array(data):null).catch(()=>null);
})();\n`
);
