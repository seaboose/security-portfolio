// Bytes of the easing curve compiled with MSVC x64 /O2. The iris and
// panorama share this two-tone atlas of hexadecimal digits.
const codeStream = '0F28D0F20F58D0F20F59C0F20F5CCAF20F59C1C3';

function codeAtlas() {
  const atlas = document.createElement('canvas');
  const count = codeStream.length;
  atlas.width = 2 * count * 32;
  atlas.height = 48;
  const ctx = atlas.getContext('2d', { willReadFrequently: true });
  ctx.font = 'bold 42px Consolas, monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i < 2 * count; i++) {
    ctx.fillStyle = i < count ? '#aeaeac' : '#fff';
    ctx.fillText(codeStream[i % count], i * 32 + 16, 38);
  }
  return atlas;
}

const glyphs = codeAtlas();

// Allow one pending paint and keep only the newest pose. Deadlines use
// the eye's active clock so an idle, hidden or paused view costs no time.
const workerTimeout = 1.2; // seconds
function latestFrame(worker, fallback) {
  let deadline = 0,
    next,
    latestTime;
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
  worker.addEventListener('message', ({ data }) => {
    if (data !== 'painted') return;
    deadline = 0;
    if (!next) return;
    send(next, latestTime);
    next = null;
  });
  return send;
}
