const video = document.querySelector('video');
const rail = document.querySelector('aside');
const list = rail.querySelector('nav');

function showChapters({ chapters }) {
  function seekChapter(start) {
    // A paused frame on a shared WebVTT boundary can show both captions.
    video.currentTime = start === 0 ? 0 : start + 0.001;
  }

  const buttons = chapters.map(({ start, label }) => {
    const button = document.createElement('button');
    const time = document.createElement('span');
    time.textContent = Math.floor(start / 60) + ':' + String(start % 60).padStart(2, '0');
    button.append(time, ' ', label);
    button.addEventListener('click', () => {
      seekChapter(start);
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
  function openChapter() {
    const chapter = chapters.find(cue => cue.id === location.hash.slice(1));
    if (chapter) seekChapter(chapter.start);
  }

  list.replaceChildren(...buttons);
  if (video.readyState >= 1) openChapter();
  else video.addEventListener('loadedmetadata', openChapter, { once: true });
  window.addEventListener('hashchange', openChapter);
  video.addEventListener('timeupdate', sync);
  video.addEventListener('seeked', sync);
  sync();
  rail.hidden = false;
}

fetch('chapters.json?v=71b0d52630ca')
  .then(response => response.json())
  .then(showChapters)
  .catch(() => {
    // The native player and transcript work independently of the chapter list.
    rail.remove();
  });
