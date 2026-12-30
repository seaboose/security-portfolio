// Keep saved project links working. Only known guide names and valid steps survive.
(() => {
  const project =
    new URLSearchParams(location.search).get('project')?.toLowerCase() ||
    (location.pathname.endsWith('/learn.html') ? 'studystep' : 'surge');
  const steps = new Map([
    ['surge', 5],
    ['insight', 7],
    ['studystep', 6],
  ]);
  if (!steps.has(project)) return location.replace('index.html#software');
  const step = Number(location.hash.match(/^#step-([1-9])$/)?.[1]);
  location.replace(project + '.html' + (step <= steps.get(project) ? '#step-' + step : ''));
})();
