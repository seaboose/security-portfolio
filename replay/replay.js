'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const video = document.querySelector('video'),
    { hits, commands, images, round, dodge, charts } = window.recordedRound;
  const prior = (a, test) => a.findLastIndex(test);
  const camera = t => images[prior(images, x => x <= t)];
  const clock = t => (t / 60).toFixed(2) + ' s';
  let cue = -1,
    step = -1,
    limit = null,
    tick = -1;
  const press = (selector, winner) =>
    document.querySelectorAll(selector).forEach(el => el.setAttribute('aria-pressed', String(el === winner)));
  function paint(t) {
    t = Math.max(0, Math.min(3599, t));
    if (t === tick) return;
    tick = t;
    $('seek').value = t;
    $('time').textContent = clock(t);
    $('shot').textContent = 'Camera tick ' + camera(t) + (t === camera(t) ? '' : ' · held');
    $('counter').textContent = 'Game tick ' + t;
    const landed = hits.filter(([i]) => i <= t);
    $('orders').textContent = prior(commands, x => x <= t) + 1;
    $('hits').textContent = landed.length;
    $('damage').textContent = landed.reduce((a, [, k]) => a + (k === 'Bolt' ? 10 : 20), 0);
    const n = prior(round, r => r[0] <= t);
    if (n !== cue) {
      cue = n;
      $('sequence').textContent = String(n + 1).padStart(2, '0') + ' / 10';
      $('cueTitle').textContent = round[n][1];
      $('cue').textContent = round[n][2];
      $('prev').disabled = !n;
      $('next').disabled = n === round.length - 1;
      $('jump').selectedIndex = n;
    }
    $('prevHit').disabled = t <= hits[0][0];
    $('nextHit').disabled = t >= hits.at(-1)[0];
  }
  function target(t) {
    video.pause();
    limit = null;
    const jump = Math.max(0, Math.min(3599, t));
    // Land inside the intended frame, away from a millisecond rounding boundary.
    video.currentTime = jump === 0 ? 0 : (jump + 0.25) / 60;
    paint(jump);
    $('largePlay').hidden = true;
  }
  async function play() {
    if (video.ended || tick === 3599) target(0);
    try {
      await video.play();
      $('error').hidden = true;
    } catch (e) {
      if (e.name !== 'AbortError') $('error').hidden = false;
    }
  }
  function toggle() {
    if (video.paused) play();
    else video.pause();
  }
  function refresh() {
    const t = Math.floor(video.currentTime * 60 + 0.0001);
    if (limit !== null && t >= limit) {
      target(limit);
      return;
    }
    paint(t);
    if (!video.paused) requestAnimationFrame(refresh);
  }
  function state() {
    $('play').textContent = video.paused ? '▶ Play' : 'Ⅱ Pause';
    $('play').setAttribute('aria-label', video.paused ? 'Play replay' : 'Pause replay');
  }
  video.onplay = () => {
    $('largePlay').hidden = true;
    state();
    refresh();
  };
  video.onpause = state;
  video.onended = () => {
    paint(3599);
    state();
  };
  video.onseeked = () => {
    if (video.paused) paint(Math.floor(video.currentTime * 60 + 0.0001));
  };
  video.onerror = () => {
    $('error').hidden = false;
  };
  video.onloadedmetadata = () => {
    video.playbackRate = Number($('speed').value);
  };
  $('film').onclick = toggle;
  $('play').onclick = toggle;
  $('speed').onchange = e => {
    video.playbackRate = Number(e.target.value);
  };
  $('seek').oninput = e => target(Number(e.target.value));
  $('nextHit').onclick = () => target(hits.find(([i]) => i > tick)[0]);
  $('prevHit').onclick = () => target(hits.findLast(([i]) => i < tick)[0]);
  $('prev').onclick = () => target(round[cue - 1][0]);
  $('next').onclick = () => target(round[cue + 1][0]);
  round.forEach(([t, name], i) => $('jump').add(new Option(clock(t) + '  ·  ' + name, i)));
  $('jump').onchange = e => target(round[Number(e.target.value)][0]);
  $('expand').hidden = !document.fullscreenEnabled;
  $('expand').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : $('theater').requestFullscreen();
  document.addEventListener('fullscreenchange', () => {
    $('expand').setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  });
  document.querySelectorAll('[data-view]').forEach(
    button =>
      (button.onclick = () => {
        press('[data-view]', button);
        $('film').className = 'film ' + button.dataset.view;
      })
  );
  const drawMarks = () => {
    const canvas = $('markers'),
      r = canvas.getBoundingClientRect(),
      scale = window.devicePixelRatio || 1;
    canvas.width = r.width * scale;
    canvas.height = r.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fbd28b';
    hits.forEach(([i]) => ctx.fillRect(8 + ((r.width - 16) * i) / 3599, 0, 2, 6));
  };
  new ResizeObserver(drawMarks).observe($('markers'));
  function inspect(n) {
    step = n;
    const [t, title, words] = dodge[n];
    $('zoom').href = $('freeze').src = 'tick-' + t + '.jpg';
    if (n !== 3) {
      $('answer').hidden = true;
      press('[data-choice]', null);
    }
    $('when').textContent = 'Tick ' + t + ' · ' + clock(t);
    $('held').textContent = 'Camera tick ' + camera(t);
    $('stepName').textContent = title;
    $('stepText').textContent = words;
    $('earlier').disabled = !n;
    $('later').disabled = n === dodge.length - 1;
    press('.events button', document.querySelectorAll('.events button')[n]);
  }
  dodge.forEach(([t, label], i) => {
    const b = document.createElement('button');
    b.textContent = t;
    b.setAttribute('aria-label', 'Tick ' + t + ' · ' + label);
    b.onclick = () => inspect(i);
    document.querySelector('.events').append(b);
  });
  $('earlier').onclick = () => inspect(step - 1);
  $('later').onclick = () => inspect(step + 1);
  $('toDodge').onclick = () => {
    video.pause();
    inspect(2);
    location.hash = 'analysis';
    $('analysis').scrollIntoView();
  };
  $('slow').onclick = () => {
    target(600);
    limit = 791;
    $('speed').value = '.25';
    video.playbackRate = 0.25;
    document.querySelector('[data-view="both"]').click();
    $('theater').scrollIntoView({ block: 'center' });
    play();
  };
  document.querySelectorAll('[data-choice]').forEach(
    b =>
      (b.onclick = () => {
        press('[data-choice]', b);
        inspect(3);
        $('verdict').textContent =
          b.dataset.choice === 'stay'
            ? 'The model turned here. The recording can’t show what would have happened on the straight path.'
            : 'Your turn matches the model’s decision. The gap is a prediction because the model changed course again before impact.';
        $('answer').hidden = false;
      })
  );
  document.querySelectorAll('[data-chart]').forEach(
    b =>
      (b.onclick = () => {
        const name = b.dataset.chart;
        press('[data-chart]', b);
        $('graphLink').href = $('graph').src = name + '.svg';
        $('graph').alt = charts[name][0];
        $('graphNote').textContent = charts[name][1];
      })
  );
  document.querySelector('[data-chart="groups"]').click();
  inspect(2);
  paint(0);
  if (matchMedia('(max-width:620px)').matches) document.querySelector('[data-view="game"]').click();
})();
