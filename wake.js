// Start a lightweight, composited smoke layer while the real field is decoded.
// Hash routes and reduced-motion sessions go straight to their destination.
let initialGaze = null;
const wake = (() => {
  const root = document.documentElement;
  const early = new AbortController();
  const pending = () => root.hasAttribute('data-waking');
  let links, watchdog, cleanup;

  function reveal(blend = false) {
    clearTimeout(links);
    clearTimeout(watchdog);
    root.removeAttribute('data-early-links');
    early.abort();
    if (blend && pending()) {
      root.setAttribute('data-dissolve', '');
      cleanup = setTimeout(() => root.removeAttribute('data-dissolve'), 210);
    } else {
      clearTimeout(cleanup);
      root.removeAttribute('data-dissolve');
    }
    root.removeAttribute('data-waking');
  }

  if (
    (!location.hash || location.hash === '#home') &&
    !new URLSearchParams(location.search).has('reel') &&
    !matchMedia('(prefers-reduced-motion:reduce),(forced-colors:active)').matches
  ) {
    root.setAttribute('data-waking', '');
    window.addEventListener(
      'pointermove',
      e => {
        if (e.pointerType !== 'touch') initialGaze = { clientX: e.clientX, clientY: e.clientY };
      },
      { passive: true, signal: early.signal }
    );
    window.addEventListener(
      'pointerout',
      e => {
        if (!e.relatedTarget) initialGaze = null;
      },
      { signal: early.signal }
    );
    // Slow scripts can still finish the opening. Keep the ordinary links
    // reachable in the meantime and let any deliberate action take priority.
    links = setTimeout(() => {
      root.setAttribute('data-early-links', '');
      const leaveCover = event => {
        if (event.target.closest?.('a')) reveal();
      };
      for (const event of ['pointerdown', 'focusin', 'click']) {
        window.addEventListener(event, leaveCover, { signal: early.signal, capture: true });
      }
    }, 1350);
    // A background tab can suspend requestAnimationFrame before the first
    // visible frame. Keep the failsafe for foreground startup only.
    const armWatchdog = () => {
      clearTimeout(watchdog);
      if (!document.hidden) watchdog = setTimeout(() => reveal(), 4000);
    };
    document.addEventListener('visibilitychange', armWatchdog, { signal: early.signal });
    armWatchdog();
  }
  return { pending, reveal };
})();
