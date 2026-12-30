(() => {
  // The teaching program adds 11 and stores the total in one byte.
  // Check its rule separately from the ranges of inputs Luna accepted.
  function compareResourceTier(n) {
    const total = (n + 11) % 256;
    const original = n <= 20 || (n >= 53 && n <= 116) || n >= 245;
    return {
      reference: total < 32 || (total >= 64 && total < 128),
      first: original,
      second: original, // The unaided review kept all 256 decisions.
      feedback: n <= 68 || n >= 245,
    };
  }

  const root = document.querySelector('.saved-review');
  // Build the comparison only on the first visit to this article.
  const panel = root.closest('article');
  const watcher = new MutationObserver(prepareGrid);
  watcher.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  prepareGrid();

  function prepareGrid() {
    if (panel.hidden) return;
    watcher.disconnect();
    const input = root.querySelector('#luna-input');
    const output = root.querySelector('#luna-result');
    const choices = Array.from(root.querySelectorAll('[data-answer]'));
    const jump = root.querySelector('#first-mismatch');
    const grid = root.querySelector('.answer-grid');
    const shown = new Set([0, 4, 24, 25, 36, 127, 232, 233]);
    const cases = Array.from({ length: 256 }, (_, n) => compareResourceTier(n));
    let review = 'feedback';
    let selected = input.valueAsNumber;
    let mismatch = -1;
    const cells = cases.map((_, n) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.tabIndex = -1;
      cell.addEventListener('click', () => select(n));
      grid.appendChild(cell);
      return cell;
    });
    function select(n, moveFocus = false) {
      if (!Number.isInteger(n) || !cases[n]) {
        output.textContent = 'Enter a whole number from 0 through 255.';
        input.setAttribute('aria-invalid', 'true');
        return;
      }
      input.removeAttribute('aria-invalid');
      if (input.valueAsNumber !== n) input.value = n;
      const prior = cells[selected];
      prior.tabIndex = -1;
      prior.removeAttribute('aria-current');
      selected = n;
      cells[n].tabIndex = 0;
      cells[n].setAttribute('aria-current', 'true');
      if (moveFocus) cells[n].focus();
      const item = cases[n];
      const decision = answer => (answer ? 'Accept' : 'Reject');
      const status = item.reference === item[review] ? 'Match' : 'Mismatch';
      const label = shown.has(n) ? 'Public check' : 'Hidden check';
      output.textContent =
        'Input ' +
        n +
        ' · ' +
        label +
        ' · ' +
        status +
        '\nProgram  ' +
        decision(item.reference) +
        '     /     Luna  ' +
        decision(item[review]);
    }
    function compare(key) {
      review = key;
      for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.answer === key));
      mismatch = cases.findIndex(item => item.reference !== item[key]);
      jump.disabled = mismatch < 0;
      cells.forEach((cell, n) => {
        const miss = cases[n].reference !== cases[n][key];
        cell.classList.toggle('miss', miss);
        cell.title = 'Input ' + n + ', ' + (shown.has(n) ? 'public' : 'hidden') +
          ' check, ' + (miss ? 'mismatch' : 'match');
        cell.setAttribute('aria-label', cell.title);
      });
      select(selected);
    }
    for (const b of choices) b.addEventListener('click', () => compare(b.dataset.answer));
    input.addEventListener('input', () => select(input.valueAsNumber));
    jump.addEventListener('click', () => select(mismatch));
    grid.addEventListener('keydown', event => {
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -columns, ArrowDown: columns };
      if (!Object.hasOwn(step, event.key)) return;
      event.preventDefault();
      select(Math.max(0, Math.min(255, selected + step[event.key])), true);
    });
    compare(review);
  }

  // Never put the comparison film or its decoding work on the intro clock.
  // Keep the standalone link usable even if the embedded player fails.
  const version = new URL(document.currentScript.src).search;
  const film = document.querySelector('surge-study');
  const article = film.closest('article');
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src + version;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  async function onArticleChange() {
    if (article.hidden) {
      film.shadowRoot?.querySelector('video')?.pause();
      return;
    }
    if (film.dataset.loading || customElements.get('surge-study')) return;
    film.dataset.loading = 'true';
    try {
      if (!window.survivalStudy) await loadScript('study/records.js');
      await loadScript('study/viewer.js');
    } catch {
      film.querySelector('a').textContent = 'Open the full recording ↗';
    } finally {
      delete film.dataset.loading;
    }
  }
  new MutationObserver(onArticleChange).observe(article, { attributes: true, attributeFilter: ['hidden'] });
  onArticleChange();
})();
