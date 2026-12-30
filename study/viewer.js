'use strict';
(() => {
  const source = new URL(document.currentScript.src);
  const base = new URL('.', source);
  const uri = file => new URL(file, base).href;
  const { rounds, figures, summaries } = window.survivalStudy;
  const keys = ['script', 'live', 'fixed', 'fresh'];
  const valid = key => keys.includes(key);
  const template = `
<link rel="stylesheet" href="${uri('viewer.css')}${source.search}">
<div class="deck" id="deck">
 <div class="switch" role="group" aria-label="Recording"></div>
 <div class="intro"><div id="method"></div><small id="route"></small></div>
 <div class="pair">
   <div class="labels"><span><i></i>Simulation <em id="basis"></em></span><span><i></i>Survive <em id="control"></em></span></div>
   <div class="film"><canvas id="map" width="490" height="360" aria-hidden="true"></canvas><canvas id="game" width="640" height="360" aria-hidden="true"></canvas><video playsinline muted preload="none" aria-label="Simulation beside gameplay in Survive. Timed descriptions and the game records follow the video."></video>
    <button id="center" aria-label="Play comparison"><svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="M9 5 27 16 9 27Z" fill="currentColor"/></svg></button>
   </div>
   <div class="numbers"><span><b id="a">3</b> lives <b id="b">0</b> damage dealt</span><span><b id="c">3</b> lives <b id="d">0</b> damage dealt</span></div>
 </div>
 <div id="timing"><span id="tick">Game tick 0</span><span id="shot">Camera tick 0</span>
   <span class="cadence">The simulation and game log advance 60 ticks a second. Survive captures an image about every four ticks.</span>
 </div>
 <div class="transport"><button id="play" aria-label="Play">▶ Play</button><output id="seconds" aria-live="off">0.00 s</output>
   <div class="rail"><canvas aria-hidden="true"></canvas><input type="range" id="seek" min="0" max="3599" step="1" value="0" aria-label="Game tick"></div>
   <select id="speed" aria-label="Speed"><option value="0.25">¼ speed</option><option value="0.5">½ speed</option><option selected value="1">1× speed</option><option value="2">2× speed</option></select>
   <button id="expand" aria-label="Full screen">⛶</button>
 </div>
 <div class="tools"><button id="back" aria-label="Back one tick">−1 tick</button><button id="forward" aria-label="Forward one tick">+1 tick</button>
 <button id="moment">See the hit at 44.18 s ↗</button><label><input type="checkbox" id="pause"> Pause at notes</label></div>
 <div id="fail" hidden>Playback is unavailable here. <a id="alternate">Open the MP4</a> or <a href="${uri('notes.txt')}">read the timed notes</a>.</div>
 <div class="chapters" role="group" aria-label="Jump to a note"></div>
 <div class="note">
  <div class="body"><div class="eyeline"><small id="at"></small><span><button id="prev" aria-label="Previous note">←</button><button id="next" aria-label="Next note">→</button></span></div>
   <h3 id="title"></h3><p id="words"></p><button id="swap" hidden></button></div>
  <div class="support"><div id="log"></div>
    <a id="chart" target="_blank" rel="noopener" hidden><div id="mini"></div><span>Open full graph ↗</span></a></div>
 </div>
 <div class="credit"><span>Model ID <b>7301-inhumane</b> · Local NumPy trainer · PPO</span><a href="${uri('index.html#training')}">Model record ↗</a></div>
</div>`;
  const clock = t => (t / 60).toFixed(2) + ' s';
  const count = (timeline, t) => timeline.reduce((sum, [tick, num]) => sum + (tick <= t ? num : 0), 0);
  function marks(canvas, cues) {
    const { width, height } = canvas.getBoundingClientRect(),
      ratio = devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.fillStyle = '#ffc46d';
    for (const [t] of cues) ctx.fillRect(7 + ((width - 16) * t) / 3599, 0, 2, 5);
  }
  function place(root, role, values) {
    const row = document.createElement('div');
    row.className = role;
    for (const val of values) {
      const e = document.createElement('span');
      e.textContent = val;
      row.append(e);
    }
    root.append(row);
  }
  class Study extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = template;
      const $ = id => root.getElementById(id),
        find = sel => root.querySelector(sel);
      // Until the responsive styles load, keep the original link available.
      // The unstyled game canvas alone would be 640px wide on a phone.
      const fallback = document.createElement('slot');
      root.append(fallback);
      $('deck').hidden = true;
      find('link').addEventListener('load', () => {
        fallback.remove();
        $('deck').hidden = false;
      }, { once: true });

      const movie = find('video'),
        scene = find('.film'),
        rail = find('.rail canvas'),
        tabs = find('.switch'),
        bar = find('.chapters');
      const standalone = this.hasAttribute('page');
      if (!standalone) {
        // The software article already sets up the experiment. Show the film first.
        find('.tools').after(find('.intro'));
        // Keep the precise clock and recording selector together on a phone.
        const steps = document.createElement('div');
        steps.className = 'film-steps';
        steps.append($('back'), $('seconds'), $('forward'));
        tabs.after(steps);
        const cue = this.closest('article')?.querySelector('[data-film-hit]');
        cue?.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (key !== 'live') choose('live', false);
          seek(2651);
          $('forward').focus({preventScroll:true});
          const article = this.closest('article');
          const padding = parseFloat(getComputedStyle(article).scrollPaddingTop) || 16;
          article.scrollTop += this.getBoundingClientRect().top - article.getBoundingClientRect().top - padding;
        });
      }
      const map = $('map');
      const simulation = map.getContext('2d');
      const game = $('game').getContext('2d');
      const poster = new Image();
      const byFrame = typeof movie.requestVideoFrameCallback === 'function';
      // Wide screens show the original composite. On narrow screens both
      // crops must be painted together, on the same browser refresh.
      function draw() {
        if (!map.offsetWidth || movie.seeking) return;
        const image = movie.readyState >= 2 ? movie : poster;
        if (image === poster && !poster.naturalWidth) return;
        simulation.drawImage(image, 0, 0, 490, 360, 0, 0, 490, 360);
        game.drawImage(image, 490, 0, 640, 360, 0, 0, 640, 360);
      }
      poster.onload = movie.onseeked = movie.onloadeddata = draw;
      let info,
        key,
        tick = 0,
        step = -1,
        queued = null,
        frame = 0,
        token = 0;
      const limit = t => Math.max(0, Math.min(3599, t));
      const mark = (box, n) =>
        [...box.children].forEach((el, i) => el.setAttribute('aria-pressed', String(n === i)));
      const set = (id, value) => {
        $(id).textContent = value;
      };
      const btn = (box, label, action) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.textContent = label;
        item.onclick = action;
        box.append(item);
        return item;
      };
      const explain = n => {
        step = n;
        const [t, topic, title, words, ref, ...lines] = info.cues[n];
        set('at', clock(t) + ' / ' + topic);
        set('title', title);
        set('words', words);
        $('swap').hidden = t !== 2651;
        set('swap', key === 'live' ? 'Compare saved commands →' : 'Compare live control →');
        $('prev').disabled = !n;
        $('next').disabled = n === info.cues.length - 1;
        mark(bar, n);
        const chart = Object.hasOwn(figures, ref);
        $('chart').hidden = !chart;
        $('log').hidden = chart;
        if (chart) {
          $('chart').href = uri(ref + '.svg');
          $('chart').title = figures[ref];
          $('chart').onclick = () => movie.pause();
          const [label, ...rows] = summaries[ref];
          $('mini').replaceChildren();
          place($('mini'), 'summary', [label]);
          for (const [group, n, total, score, color] of rows) {
            place($('mini'), 'line', [group, score]);
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', '0 0 320 8');
            svg.setAttribute('aria-hidden', 'true');
            const bar = document.createElementNS(svg.namespaceURI, 'rect');
            bar.setAttribute('width', (320 * n) / total);
            bar.setAttribute('height', 8);
            bar.setAttribute('rx', 3);
            bar.setAttribute('fill', color);
            svg.append(bar);
            $('mini').append(svg);
          }
        } else {
          $('mini').replaceChildren();
          $('log').replaceChildren();
          place($('log'), 'label', [ref]);
          lines.forEach(line => place($('log'), 'line', line.split('|')));
        }
      };
      function show(t) {
        tick = t;
        $('seek').value = t;
        set('seconds', clock(t));
        set('tick', 'Game tick ' + t);
        const cam = info.camera.findLast(x => x <= t);
        set('shot', 'Camera tick ' + cam);
        $('seek').setAttribute('aria-valuetext', clock(t) + ', game tick ' + t);
        set('a', 3 - info.expectedLoss.filter(v => v <= t).length);
        set('c', 3 - info.loss.filter(v => v <= t).length);
        set('b', count(info.forecast, t));
        set('d', count(info.hits, t));
        $('c').classList.toggle('lost', Number($('c').textContent) < Number($('a').textContent));
        $('back').disabled = !t;
        $('forward').disabled = t === 3599;
        const n = info.cues.findLastIndex(([start]) => start <= t);
        if (n !== step) explain(n);
      }
      function state() {
        set('play', movie.paused ? '▶ Play' : 'Ⅱ Pause');
        $('play').setAttribute('aria-label', movie.paused ? 'Play' : 'Pause');
      }
      function position(t) {
        // Land inside the selected frame to avoid rounding down on an exact boundary.
        movie.currentTime = t ? (t + 0.25) / 60 : 0;
        movie.playbackRate = Number($('speed').value);
      }
      function seek(n) {
        movie.pause();
        cancelAnimationFrame(frame);
        const goal = limit(n);
        $('center').hidden = true;
        show(goal);
        if (movie.readyState >= 1) {
          queued = null;
          position(goal);
        } else {
          queued = goal;
          movie.preload = 'auto';
          if (movie.networkState !== 2) movie.load();
        }
      }
      function present(t) {
        // A pending seek owns its exact tick, even if a frame from the
        // previous recording was already on its way to the compositor.
        if (movie.paused || movie.seeking || queued !== null || movie.readyState < 2) return;
        const next = info.cues[step + 1];
        if ($('pause').checked && next && t >= next[0]) {
          seek(next[0]);
          return;
        }
        draw();
        if (t !== tick) show(t);
      }
      function advance() {
        if (movie.paused) return;
        // The video clock is continuous on browsers without frame callbacks.
        present(limit(Math.floor(movie.currentTime * 60 + 0.0001)));
        if (!movie.paused) frame = requestAnimationFrame(advance);
      }
      if (byFrame) {
        // WebM presentation times are rounded to milliseconds. Round back
        // to the nearest game tick, so 44.183 maps to 2651 rather than 2650.
        const decoded = (_, metadata) => {
          present(limit(Math.round(metadata.mediaTime * 60)));
          movie.requestVideoFrameCallback(decoded);
        };
        movie.requestVideoFrameCallback(decoded);
      }
      function toggle() {
        if (!movie.paused) {
          // Freeze both layouts at the tick just displayed, including at 2×.
          seek(tick);
          return;
        }
        if (tick === 3599) seek(0);
        $('center').hidden = true;
        if (!movie.currentTime && !document.fullscreenElement && standalone)
          find('.pair').scrollIntoView({ block: 'start' });
        const request = token;
        movie.playbackRate = Number($('speed').value);
        movie.play().catch(e => {
          if (request === token && e.name !== 'AbortError') $('fail').hidden = false;
        });
      }
      function choose(k, preserve) {
        if (!valid(k)) return;
        movie.pause();
        cancelAnimationFrame(frame);
        token++;
        key = k;
        info = rounds[k];
        step = -1;
        queued = null;
        mark(tabs, keys.indexOf(k));
        set('method', info.desc);
        set('route', 'Route ' + info.route + ' · ' + info.stage);
        set('basis', k === 'script' || k === 'live' ? 'Original route' : 'Forecast path');
        set('control', k === 'fresh' ? 'Scheduled control' : info.label);
        set(
          'moment',
          k === 'fresh'
            ? 'See the hit at 43.57 s ↗'
            : k === 'live'
              ? 'See the hit at 44.18 s ↗'
              : 'Compare at 44.18 s ↗'
        );
        bar.replaceChildren();
        info.cues.forEach(([time, name]) => {
          const button = btn(bar, name, () => seek(time));
          button.title = clock(time);
          button.setAttribute('aria-label', name + ' at ' + clock(time));
        });
        marks(rail, info.cues);
        $('alternate').href = uri(k + '.mp4');
        $('fail').hidden = true;
        movie.poster = poster.src = uri(k + '.jpg');
        movie.preload = preserve ? 'auto' : 'none';
        movie.src = uri(k + (movie.canPlayType('video/mp4; codecs="avc1.42E01E"') ? '.mp4' : '.webm'));
        movie.load();
        const t = preserve ? tick : 0;
        queued = t || null;
        show(t);
        state();
        $('center').hidden = !!t;
      }
      movie.onloadedmetadata = () => {
        movie.playbackRate = Number($('speed').value);
        if (queued !== null) {
          position(queued);
          queued = null;
        }
      };
      movie.onplay = () => {
        state();
        cancelAnimationFrame(frame);
        if (!byFrame) advance();
      };
      movie.onpause = () => {
        cancelAnimationFrame(frame);
        state();
      };
      movie.onended = () => {
        draw();
        show(3599);
        state();
      };
      movie.onerror = () => {
        if (movie.src.endsWith('.mp4')) {
          queued = tick;
          movie.src = uri(key + '.webm');
          movie.load();
        } else $('fail').hidden = false;
      };
      scene.onclick = toggle;
      $('play').onclick = toggle;
      $('seek').oninput = e => seek(Number(e.target.value));
      $('speed').onchange = e => {
        movie.playbackRate = Number(e.target.value);
      };
      $('moment').onclick = () => seek(key === 'fresh' ? 2614 : 2651);
      $('swap').onclick = () => {
        const next = key === 'live' ? 'script' : 'live';
        choose(next, true);
        if (standalone) history.replaceState(null, '', '#' + next);
        find('.pair').scrollIntoView({ block: 'start' });
      };
      $('back').onclick = () => seek(tick - 1);
      $('forward').onclick = () => seek(tick + 1);
      $('prev').onclick = () => seek(info.cues[step - 1][0]);
      $('next').onclick = () => seek(info.cues[step + 1][0]);
      $('expand').hidden = !document.fullscreenEnabled;
      $('expand').onclick = () =>
        root.fullscreenElement ? document.exitFullscreen() : $('deck').requestFullscreen();
      document.addEventListener('fullscreenchange', () =>
        $('expand').setAttribute('aria-label', root.fullscreenElement ? 'Exit full screen' : 'Full screen')
      );
      root.addEventListener('keydown', e => {
        if (e.key !== 'Escape') e.stopPropagation();
      });
      keys.forEach(k =>
        btn(tabs, rounds[k].label, () => {
          if (key !== k) choose(k, true);
          if (standalone) history.replaceState(null, '', '#' + k);
        })
      );
      const hash = () => location.hash.slice(1);
      choose(standalone && valid(hash()) ? hash() : 'live', false);
      if (standalone && hash() === 'hit') seek(2651);
      window.addEventListener('hashchange', () => {
        if (standalone && hash() === 'hit') {
          choose('live', false);
          seek(2651);
          return;
        }
        if (!standalone) {
          if (!this.getClientRects().length) movie.pause();
          return;
        }
        if (valid(hash())) choose(hash(), false);
        else movie.pause();
      });
      const obs = new ResizeObserver(() => {
        marks(rail, info.cues);
        draw();
      });
      obs.observe(rail);
      new IntersectionObserver(entries => {
        if (!entries[0].isIntersecting) movie.pause();
      }).observe(this);
    }
  }
  customElements.define('surge-study', Study);
})();
