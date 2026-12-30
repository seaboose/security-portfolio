'use strict';
(() => {
  const links = document.querySelectorAll('a.pair-zoom');
  if (!links.length || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const modal = document.createElement('dialog');
  modal.className = 'pair-dialog';
  modal.innerHTML =
    '<div class="pair-toolbar"><button type="button">Fit graph</button><button type="button">Close</button></div><div class="pair-pane" tabindex="0" role="region" aria-label="Graph. Use the arrow keys to move around the enlarged view."><img alt=""></div>';
  document.body.appendChild(modal);
  for (const type of ['keydown', 'wheel', 'pointermove', 'pointerdown']) {
    modal.addEventListener(type, e => e.stopPropagation());
  }
  const [zoom, close] = modal.querySelectorAll('button');
  const pane = modal.querySelector('.pair-pane');
  const image = pane.querySelector('img');
  const size = full => {
    pane.classList.toggle('full', full);
    zoom.textContent = full ? 'Fit graph' : 'Actual size';
    pane.scrollTo(0, 0);
  };
  zoom.addEventListener('click', () => size(!pane.classList.contains('full')));
  close.addEventListener('click', () => modal.close());
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });
  for (const link of links) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      const chart = link.querySelector('img,svg');
      image.src = chart.currentSrc || link.href;
      image.alt = chart.alt || chart.getAttribute('aria-label');
      modal.setAttribute('aria-label', link.closest('.pair-case').querySelector('h2,h3,h4').textContent);
      modal.showModal();
      close.focus({ preventScroll: true });
      size(true);
    });
  }
})();
