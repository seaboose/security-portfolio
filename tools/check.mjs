import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
const {projects} = JSON.parse(read('project-catalog.json'));
const profile = read('assets/profile-sections.html');
const slot = /<!-- SHARED PROFILE START -->\n([\s\S]*?)\n<!-- SHARED PROFILE END -->/;
const shared = ['index.html', 'act.html', 'learn.html'];
const pages = [...shared, 'resume.html', 'surge.html', 'studystep.html', 'investigation/index.html'];

for (const file of shared) {
  const html = read(file);
  const match = html.match(slot);
  assert(match, file + ' needs a shared profile slot');
  if (match[1] !== profile && process.argv.includes('--sync')) {
    writeFileSync(resolve(root, file), html.replace(slot, () =>
      '<!-- SHARED PROFILE START -->\n' + profile + '\n<!-- SHARED PROFILE END -->'));
  }
  assert.equal(read(file).match(slot)[1] === profile, true, file + ' profile drift. Run node tools/check.mjs --sync');
}

function localLink(file, link) {
  const url = new URL(link, 'https://portfolio.invalid/' + file);
  if (url.origin !== 'https://portfolio.invalid') return;
  const path = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  assert(existsSync(resolve(root, path)), file + ' missing ' + link);
  const project = url.searchParams.get('project');
  if (project) {
    const entry = projects.find(p => p.id === project && path === p.category + '.html');
    assert(entry, file + ' invalid project ' + link);
    if (url.hash.startsWith('#step-')) {
      const step = Number(url.hash.slice(6));
      assert(Number.isInteger(step) && step > 0 && step <= entry.steps.length, file + ' invalid step ' + link);
      return;
    }
  }
  if (!url.hash || !path.endsWith('.html')) return;
  const id = decodeURIComponent(url.hash.slice(1));
  if (path === 'index.html' && ['act','learn'].includes(id)) return;
  assert(read(path).includes('id="' + id + '"'), file + ' missing anchor ' + link);
}

for (const page of pages) {
  const html = read(page);
  for (const [, link] of html.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)) localLink(page, link.replaceAll('&amp;', '&'));
  for (const [, repo, tag] of html.matchAll(/github\.com\/seaboose\/([\w-]+)\/releases\/(?:tag|download)\/([^"/]+)/g)) {
    assert.equal(tag, projects.find(p => p.source.endsWith('/' + repo))?.version, page + ' release tag for ' + repo);
  }
}
// A saved scroll position and its screenshot belong to one site version.
const {release} = JSON.parse(read('asset-release.json'));
assert.match(release, /^[a-f0-9]{12}$/);
for (const page of pages) {
  assert(read(page).includes(`name="portfolio-release" content="${release}"`), page + ' version');
}
for (const file of [...pages, 'main.js', 'category.js', 'project-catalog.json']) {
  for (const [, version] of read(file).matchAll(/[?&]v=([a-f0-9]{12})\b/g)) {
    assert.equal(version, release, file + ' cached asset belongs to another version');
  }
}
const home = read('index.html');
const readme = read('README.md');
const intro = home.split('id="evidence"')[1].split('id="story"')[0];
const walking = projects.find(p => p.id === 'surge');
assert(intro.includes('Surge ' + walking.version + ' '), 'Check featured Surge version');
assert(!home.includes('LIVE CYBERATTACK MAP') && home.includes('SIMULATED NETWORK ACTIVITY'));
assert.equal(home.match(/data-project-total>([0-9]+)/)?.[1], String(projects.length).padStart(2, '0'));
for (const p of projects) {
  const page = read(p.category + '.html');
  const tour = page.split('data-tour-project="' + p.id + '"')[1]?.split('</section>')[0];
  assert(tour?.includes(p.release) && p.release === p.source + '/releases/tag/' + p.version, 'Release for ' + p.id);
  assert(tour.includes('>' + (p.previewVersion || p.version) + ' ·'), 'Walkthrough version for ' + p.id);
  assert(home.split('id="projects"')[1].split('</nav>')[0].includes('?project=' + p.id + '#step-1'), 'Home link for ' + p.id);
  assert(readme.includes(p.console.name) && readme.includes(p.version), 'README release for ' + p.name);
  if (p.previewVersion) {
    const detail = read(p.info.split('#')[0]);
    assert(detail.includes('Download ' + p.version + ' for Windows') &&
      detail.includes('Explore ' + p.previewVersion), 'StudyStep detail labels');
    assert(readme.includes(p.previewVersion), 'README preview label');
  }
  if (p.previewVersion) assert(tour.toLowerCase().includes(p.previewVersion + ' · download ' + p.version), 'Identify preview beside download');
  for (const {visual} of p.steps) {
    for (const asset of [visual.video, visual.screenshot, visual.before?.screenshot, visual.src].filter(Boolean)) localLink('index.html', asset);
  }
}
const chapters = JSON.parse(read('investigation/chapters.json'));
for (const asset of [chapters.video, chapters.poster, chapters.captions]) localLink('investigation/index.html', asset);
const report = read('investigation/evidence/v0.4.5/demonstration-report.html');
const {constraint, interval_start_record: start, raw_record: end} = JSON.parse(report.match(/<pre>(.*?)<\/pre>/s)[1].replaceAll('&quot;', '"'));
const distance = Math.hypot(end.x_cm - start.x_cm, end.y_cm - start.y_cm);
assert(Math.abs(distance - constraint.observed) < 1e-8 && distance > constraint.allowed && constraint.coverage === 'eligible');
for (const sample of [start, end]) {
  const row = [sample.elapsed_s, sample.x_cm, sample.y_cm].map(v => '<td>' + v.toFixed(3) + '</td>').join('');
  assert(intro.includes('<th>' + sample.seq + '</th>' + row), 'Check sample ' + sample.seq + ' against E1');
}
for (const value of [start.seq, end.seq, end.elapsed_s.toFixed(3), distance.toFixed(3), constraint.allowed.toFixed(3), (distance - constraint.allowed).toFixed(2)]) {
  assert(intro.includes(String(value)), 'Check homepage against E1: ' + value);
}
assert(home.includes('https://seaboose.github.io/Surge/Example/report.html#E1'));
assert(home.includes(walking.verifiedCommit + '/unreal/SurgeMovementLab/telemetry/prepare_v2.py#L135-L143'));
assert(read('act.html').includes('0.4.5-acceptance.1') && projects.find(p => p.id === 'insight').steps[2].copy.includes('0.4.5-acceptance.1'));
console.log('Checked shared profile, local links, examples, release labels, media, and E1 displacement.');
