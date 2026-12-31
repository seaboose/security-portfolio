// Illustrate the public Even numbered switches fixture. The scores in the
// buttons summarize all evaluation projects, never this individual input.
(() => {
  const figure = document.querySelector('.px-layout');
  if (!figure) return;
  const chart = figure.querySelector('svg');
  const readout = figure.querySelector('output');
  const caption = figure.querySelector('.px-caption');
  const buttons = [...figure.querySelectorAll('button')];
  const slot = (x) => (16 * (x % 16) + Math.floor(x / 16) + 1) % 256;
  const input = 7;
  function threshold(x) {
    let value = 0;
    for (let i = 0; i < 4; i++) value |= ((x >> (i * 2)) & 1) << i;
    return Math.floor((value * 63) / 15);
  }
  function mark(tag, address, fields) {
    const element = document.createElementNS(chart.namespaceURI, tag);
    element.setAttribute(
      'transform',
      `translate(${(address % 16) * 10 + 5} ${Math.floor(address / 16) * 10 + 5})`,
    );
    for (const [field, value] of Object.entries(fields)) element.setAttribute(field, value);
    chart.append(element);
  }
  function paint(values, program, source) {
    chart.replaceChildren();
    values.forEach((value, i) => {
      mark('rect', i, {
        x: -3.75,
        y: -3.75,
        width: 7.5,
        height: 7.5,
        opacity: 0.09 + (value >> 3) * 0.075,
      });
    });
    mark('rect', program, { x: -4, y: -4, width: 8, height: 8, class: 'px-target' });
    mark('circle', source, { r: 3, class: 'px-seen' });
  }
  function label(type, name, location, detail) {
    const line = document.createElement('span');
    line.className = type;
    line.textContent = `${name} · slot ${location}`;
    const value = document.createElement('strong');
    value.textContent = detail;
    line.append(value);
    return line;
  }
  function show(mode) {
    const address = mode === 'plain' ? (x) => x : slot;
    const data = [];
    for (let x = 0; x < 256; x++) data[address(x)] = threshold(x);
    const program = address(input);
    // For the control, show the equivalent slot in the reordered table.
    // The classifier received a reference range, never a slot number.
    const aligned = mode === 'aligned';
    const source = aligned ? program : input;
    const low = (aligned ? threshold(input) : data[source]) & 56;
    paint(data, program, source);
    readout.replaceChildren(
      label('px-square', 'Program', program, 'Threshold ' + data[program]),
      label('px-dot', aligned ? 'Reference' : 'Sample', source, `Range ${low}–${low + 7}`),
    );
    const explanation = {
      plain: 'The program checks whether 20 is below 12. It returns false. The classifier gets x, y and the range 8–15, which puts the threshold below 20.',
      reordered: 'The program checks whether 20 is below 12 and returns false. Slot 7 now holds 33. The classifier gets the range 32–39, which puts every possible value above 20.',
      aligned: 'The table stays reordered. I supplied the original range, 8–15, which matches the entry at slot 113. The classifier received no slot number.',
    };
    caption.textContent = explanation[mode];
    for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.px === mode);
  }
  for (const button of buttons) button.addEventListener('click', () => show(button.dataset.px));
  show('reordered');
})();
