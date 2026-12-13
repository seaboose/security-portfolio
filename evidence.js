const controls = document.querySelector('.plate-controls');
const buttons = [...controls.querySelectorAll('button')];
const panels = [...document.querySelector('.measurement-plate').children];

for (const [index, button] of buttons.entries()) {
  button.addEventListener('click', () => {
    panels.forEach((panel, i) => {
      panel.toggleAttribute('hidden', i !== index);
      buttons[i].setAttribute('aria-pressed', String(i === index));
    });
  });
}
controls.hidden = false;
