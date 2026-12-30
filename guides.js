// All steps and evidence stay readable without scripting.
const links = [...document.querySelectorAll('nav a[href^="#"]')];
const targets = links.map(link => document.getElementById(link.hash.slice(1)));
let selected = -1;
function markStep() {
  const threshold = innerHeight * 0.42;
  const active = targets.findLastIndex(section => section.getBoundingClientRect().top < threshold);
  if (selected === active) return;
  links[selected]?.removeAttribute('aria-current');
  selected = active;
  if (active < 0) return;
  const link = links[active];
  link.setAttribute('aria-current', 'step');
  const rail = link.parentElement;
  rail.scrollLeft = link.offsetLeft - (rail.clientWidth - link.offsetWidth) / 2;
}
window.addEventListener('scroll', markStep, { passive: true });
window.addEventListener('resize', markStep);
markStep();

const recordings = document.querySelectorAll('video');
for (const recording of recordings) {
  recording.addEventListener('play', () => {
    for (const other of recordings) if (other !== recording) other.pause();
  });
}
