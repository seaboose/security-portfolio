// A convenience for visitors who reached the site over HTTP. Only the host can enforce TLS.
(() => {
  if (location.protocol !== 'http:' || !['seaboose.me','www.seaboose.me'].includes(location.hostname)) return;
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = document.currentScript.src.replace('connection.js','connection.css');
  document.head.append(stylesheet);

  const notice = document.createElement('aside');
  notice.id = 'http-notice';
  notice.setAttribute('aria-label','Connection notice');
  const link = document.createElement('a');
  link.textContent = 'Use HTTPS';
  function update() {
    const secure = new URL('https://seaboose.me/');
    secure.pathname = location.pathname;
    secure.search = location.search;
    secure.hash = location.hash;
    link.href = secure.href;
  }
  update();
  for (const event of ['focus','pointerdown','click','contextmenu']) link.addEventListener(event,update);
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label','Dismiss connection notice');
  close.textContent = '×';
  window.addEventListener('hashchange',update);
  close.addEventListener('click', () => {
    window.removeEventListener('hashchange',update);
    notice.remove();
  });
  notice.append('Unencrypted connection',link,close);
  for (const event of ['pointerdown','pointermove','keydown']) {
    notice.addEventListener(event, e => e.stopPropagation());
  }
  document.body.prepend(notice);
})();
