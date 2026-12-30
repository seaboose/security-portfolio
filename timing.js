// Only read the public recording when the visitor opens this investigation.
async function loadScoreTrials(article) {
  const status = article.querySelector('#trial-status');
  if (status.hidden || status.hasAttribute('aria-busy')) return;
  status.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(article.querySelector('#trial-data').href);
    if (!response.ok) throw new Error('Recording unavailable');
    const { sessions } = await response.json();
    showScoreTrials(article, sessions);
    status.hidden = true;
  } catch {
    status.textContent = 'The timeline couldn’t load. Read the findings below or open the study on GitHub.';
  } finally {
    status.removeAttribute('aria-busy');
  }
}

function showScoreTrials(article, sessions) {
  const scenario = article.querySelector('#trial-case');
  const round = article.querySelector('#trial-round');
  const count = article.querySelector('.trial-step span');
  const [previous, next] = article.querySelectorAll('.trial-step button');
  const clock = article.querySelector('.trial-clock');
  const events = article.querySelector('#trial-events');
  const picks = article.querySelectorAll('.trial-pick button');
  const answer = article.querySelector('#trial-answer');
  const cases = article.querySelector('#trial-cases');
  const explanations = {
    match: 'The game received a match before the deadline and held the point back.',
    late: 'I delayed the report. Insight finished the scan before the deadline, but the game had already awarded the point by the time the result arrived.',
    collision: 'The look-alike stored the matching bytes as ordinary data. The revised rule left it alone.',
    clean: 'The comparison file didn’t match. The game awarded the point as scheduled.',
    error:
      'When the scan failed, the game awarded the point under the rule I’d chosen. The file remained unclassified.',
  };
  let rows, current;
  const byRepeat = (a, b) => a.repetition - b.repetition;
  const group = (name, key) => sessions[name].filter(r => r.scenario === key).sort(byRepeat);
  const position = ms => (100 * ms) / 320 + '%';

  function display(index) {
    current = rows[index];
    const r = current;
    count.textContent = r.repetition + ' / ' + rows.length;
    previous.disabled = index === 0;
    next.disabled = index === rows.length - 1;
    answer.textContent = '';
    for (const button of picks)
      if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', 'false');

    // The standalone cutoff is an update, not a fixed millisecond budget.
    const standalone = round.value === 'baseline';
    const cutoff = standalone ? r.award_ms : 250;
    clock.style.setProperty('--deadline', position(cutoff));
    clock.querySelector('b').textContent = standalone ? 'Deadline · 15 updates' : 'Deadline · 250 ms';
    const result = r.scan_code === 1 ? 'match' : r.scan_code === 0 ? 'no match' : 'error';
    const times = [
      ['Scan ended · ' + result, r.scan_end_ms],
      ['Game got the result', r.decision_ms],
      ['Score settled', r.award_ms],
    ];
    if (!standalone) times.push(['File noticed', r.first_seen_ms]);
    events.replaceChildren(
      ...times
        .sort((a, b) => a[1] - b[1])
        .map(([label, ms]) => {
          const row = document.createElement('div');
          const time = document.createElement('span');
          time.textContent = ms.toFixed(3) + ' ms';
          row.append(label + ' ', time);
          row.style.setProperty('--at', position(ms));
          row.style.setProperty('--elapsed', ms * 3 + 'ms');
          return row;
        })
    );
  }

  function choose() {
    rows = group(round.value, scenario.value);
    display(0);
    for (const button of cases.children)
      button.setAttribute('aria-pressed', String(button.value === scenario.value));
  }
  previous.onclick = () => display(current.repetition - 2);
  next.onclick = () => display(current.repetition);
  scenario.onchange = round.onchange = choose;
  for (const pick of picks)
    pick.onclick = () => {
      const awarded = current.score_after - current.score_before;
      for (const button of picks) {
        if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', String(button === pick));
      }
      const feedback =
        pick.value === 'reveal' ? '' : Number(pick.value) === awarded ? 'Right. ' : 'Other way around. ';
      answer.textContent =
        feedback +
        (awarded ? 'Point awarded (+1). ' : 'Point withheld (+0). ') +
        explanations[scenario.value];
      answer.scrollIntoView({ block: 'nearest' });
      cue('select');
    };

  // Each mark represents one recorded outcome. Keep the three rounds separate.
  for (const option of scenario.options) {
    const button = document.createElement('button');
    button.value = option.value;
    const label = document.createElement('strong');
    label.textContent = option.textContent;
    button.append(label);
    let total = 0;
    for (const session of round.options) {
      const marks = document.createElement('span');
      marks.setAttribute('aria-hidden', 'true');
      for (const row of group(session.value, option.value)) {
        const mark = document.createElement('i');
        if (row.score_after > row.score_before) {
          mark.className = 'awarded';
          total++;
        }
        marks.append(mark);
      }
      button.append(marks);
    }
    const tally = document.createElement('b');
    tally.textContent = total + '/20';
    button.append(tally);
    button.setAttribute(
      'aria-label',
      option.textContent + ' ' + tally.textContent + ' points awarded. Open in timeline.'
    );
    button.onclick = () => {
      scenario.value = option.value;
      choose();
      scenario.focus({ preventScroll: true });
      scenario.closest('.trial-controls').scrollIntoView({ block: 'start' });
      cue('select');
    };
    cases.append(button);
  }
  choose();
  article.querySelector('#trial').hidden = article.querySelector('#trial-grid').hidden = false;
}
