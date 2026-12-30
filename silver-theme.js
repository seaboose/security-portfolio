// Set the paper before the first paint. No storage is required to read the site.
(() => {
  const key = 'seaboose.silver';
  function apply(theme) {
    const night = theme === 'dark';
    document.documentElement.dataset.silver = night ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = night ? '#111112' : '#f5f4f1';
    const control = document.getElementById('silver-mode');
    if (control) control.setAttribute('aria-pressed', String(night));
  }
  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {}
  apply(saved);
  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('silver-mode');
    if (!control) return;
    apply(document.documentElement.dataset.silver);
    control.addEventListener('click', () => {
      apply(document.documentElement.dataset.silver === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(key, document.documentElement.dataset.silver);
      } catch {}
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key) apply(event.newValue);
  });
})();
