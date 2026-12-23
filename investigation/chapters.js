const video = document.querySelector('video');
const rail = document.querySelector('aside');
const list = rail.querySelector('nav');

function showChapters({ chapters }) {
  const buttons = chapters.map(({ start, label }) => {
    const button = document.createElement('button');
    const time = document.createElement('span');
    time.textContent = Math.floor(start / 60) + ':' + String(start % 60).padStart(2, '0');
    button.append(time, ' ', label);
    button.addEventListener('click', () => {
      video.currentTime = start;
      sync();
    });
    return button;
  });
  let current = -1;
  function sync() {
    const index = chapters.findLastIndex(cue => video.currentTime >= cue.start);
    if (index === current || index < 0) return;
    buttons[current]?.removeAttribute('aria-current');
    buttons[index].setAttribute('aria-current', 'time');
    document.getElementById('cue-title').textContent = chapters[index].title;
    document.getElementById('cue-copy').textContent = chapters[index].copy;
    current = index;
  }
  list.replaceChildren(...buttons);
  video.addEventListener('timeupdate', sync);
  video.addEventListener('seeked', sync);
  sync();
  rail.hidden = false;
}

fetch('chapters.json?v=bf38675b3ae5')
  .then(response => response.json())
  .then(showChapters)
  .catch(() => {
    // The native player and transcript work independently of the chapter list.
    rail.remove();
  });
