import assert from 'node:assert/strict';
import '../cases/parallax/verify.mjs';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
const projects = [
  ['Surge','v0.4.5',5],
  ['Insight','v0.1.0-preview.1',7],
  ['StudyStep','v0.3.2',6]
].map(([name,version,count]) => ({id:name.toLowerCase(),source:'https://github.com/seaboose/'+name,version,count}));
const pages = ['index.html','resume.html','investigation/index.html','study/index.html','replay/index.html','act.html','learn.html',...projects.map(p=>p.id+'.html')];

// The local editor uses the original recordings. Git carries the five
// largest ones in ordered, lossless parts. Verify either source before use.
export const recordings = new Map();
for (const [file, spec] of Object.entries(JSON.parse(read('tools/recordings.json')))) {
  assert(/^(study|replay)\/[a-z]+\.(mp4|webm)$/.test(file));
  const source = resolve(root, file);
  const bytes = existsSync(source) ? readFileSync(source) : Buffer.concat(
    Array.from({length: spec.parts}, (_, i) => readFileSync(resolve(root, '.media', file + '.' + i)))
  );
  assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, 'Changed recording ' + file);
  recordings.set(file, bytes);
}

function localLink(file, link, navigation = false) {
  const url = new URL(link, 'https://portfolio.invalid/' + file);
  if (url.origin !== 'https://portfolio.invalid') {
    assert(navigation && /^(?:https:|mailto:)$/.test(url.protocol) && !url.username && !url.password,
      file + ' unexpected external resource or navigation scheme');
    return;
  }
  const path = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  assert(resolve(root, path).startsWith(root), file + ' link outside the release');
  assert(recordings.has(path) || existsSync(resolve(root, path)), file + ' missing ' + link);
  if (!url.hash || !path.endsWith('.html')) return;
  const id = decodeURIComponent(url.hash.slice(1));
  assert(read(path).includes('id="' + id + '"'), file + ' missing anchor ' + link);
}

for (const page of pages) {
  const html = read(page);
  const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || '';
  const rules = policy.split('; ');
  for (const required of ["default-src 'self'","script-src 'self'","object-src 'none'","base-uri 'none'","form-action 'none'","frame-src 'none'"]) {
    assert(rules.includes(required),page+' missing '+required);
  }
  assert(!/unsafe-inline|unsafe-eval/.test(policy),page+' unsafe policy');
  assert(html.includes('<meta name="referrer" content="no-referrer">'),page+' missing referrer policy');
  for (const [tag, type] of html.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi)) {
    if (type === 'link' && /\brel="canonical"/.test(tag)) continue;
    if (type === 'a' && /\btarget="_blank"/.test(tag)) {
      assert(/\brel="[^"]*\b(?:noopener|noreferrer)\b/.test(tag), page + ' new tab needs an explicit rel');
    }
    for (const [, attr, , raw] of tag.matchAll(/\s(href|src|poster)\s*=\s*(["'])(.*?)\2/gi)) {
      localLink(page, raw.replaceAll('&amp;', '&'), type === 'a' && attr === 'href');
    }
  }
  for (const [, repo, tag] of html.matchAll(/github\.com\/seaboose\/([\w-]+)\/releases\/(?:tag|download)\/([^"/]+)/g)) {
    assert.equal(tag, projects.find(p => p.source.endsWith('/' + repo))?.version, page + ' release tag for ' + repo);
  }
}
// A saved scroll position and its screenshot belong to one site version.
const {release} = JSON.parse(read('asset-release.json'));
assert.match(release, /^[a-f0-9]{12}$/);
const icon = readFileSync(resolve(root, 'iris.png'));
assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Expected a PNG favicon');
assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [64, 64], 'Unexpected favicon size');
const ico = readFileSync(resolve(root,'favicon.ico'));
assert.equal(ico.readUInt16LE(2),1);
assert.equal(ico.readUInt32LE(14),icon.length);
assert.deepEqual(ico.subarray(ico.readUInt32LE(18)),icon);
assert.equal(read('act.html'),read('learn.html'));
for (const page of pages) {
  const html = read(page);
  assert(html.includes(`name="portfolio-release" content="${release}"`), page + ' version');
  const icons = [...html.matchAll(/<link\b[^>]*\brel="icon"[^>]*>/g)];
  assert.equal(icons.length, 1, page + ' must have one favicon');
  for (const [,src] of html.matchAll(/<(?:link|script)\b[^>]*\b(?:src|href)="([^"]+?\.(?:js|css)(?:\?[^"]*)?)"/g)) {
    assert(src.endsWith('?v=' + release),page + ' stale script or stylesheet ' + src);
  }
  const base = page.includes('/') ? '../' : '';
  assert(icons[0][0].includes(`href="${base}iris.png?v=${release}"`), page + ' stale favicon');
}
for (const file of [...pages,'investigation/chapters.js']) {
  const source = read(file);
  for (const [, version] of source.matchAll(/[?&]v=([a-f0-9]{12})\b/g)) {
    assert.equal(version, release, file + ' cached asset belongs to another version');
  }
  for (const [, target] of source.matchAll(/(?:from |fetch\()['"](\.\/[^'"]+)['"]/g)) localLink(file, target);
}
const home = read('index.html');
// Quoted test questions belong in the exercises, not in the work overview.
for (const file of [...pages, 'README.md']) {
  const plain = read(file).normalize('NFC').replace(/&(?:eacute|#233|#x0*e9);/gi, '\u00e9');
  assert.doesNotMatch(plain, /r(?:\u00e9sum[e\u00e9]|esum\u00e9)/iu, file + ' should use Resume');
}
// Titles describe the result. Genuine quiz and flashcard prompts stay in the activities.
for (const page of pages) {
  for (const [,label] of read(page).matchAll(/<(?:title|h[1-6]|summary)\b[^>]*>([\s\S]*?)<\/(?:title|h[1-6]|summary)>/gi)) {
    const title = label.replace(/<[^>]+>/g, '').trim();
    assert.doesNotMatch(title, /\?|^(?:See how|Try out|Find out|Discover)\b/i, page + ' review heading: ' + title);
  }
}
assert.doesNotMatch(home, /work-door|#selected\b|project-map|featured-case|When I count a task as finished/i);
const academicsIndex = home.split('<section id="academics"')[1].split('<div class="chapters"')[0];
const softwareIndex = home.split('<section id="software"')[1].split('<div class="chapters"')[0];
assert.deepEqual([...softwareIndex.matchAll(/<strong data-program="([a-z]+)"/g)].map(m=>m[1]), ['surge','insight','parallax']);
assert.doesNotMatch(softwareIndex,/game|studystep/i);
const toolInputs = {
  surge: /telemetry/i, insight: /Windows x64/i,
  parallax: /obfuscated code/i, studystep: /flashcards/i,
};
for (const [name, input] of Object.entries(toolInputs)) {
  const row = (name === "studystep" ? academicsIndex : softwareIndex).split('<a href="#' + name + '"')[1].split('</a>')[0];
  assert(row.includes('<strong data-program="' + name + '">'), name + ' needs an index logo');
  const description = row.match(/<span>([^<]+)<\/span>/)?.[1] ?? '';
  assert.match(description, input, name + ' needs a technical summary');
  assert.doesNotMatch(description, /\?|Qwen3|Luna|0\/1|\blives\b/, name + ' should introduce the tool before the example');
  const article = home.split('<article aria-labelledby="' + name + '"')[1].split('</article>')[0];
  assert.match(article, /<\/h3>\s*<p class="tool-purpose">[^<]+<\/p>\s*(?:<p>[^<]+<\/p>\s*)?<p class="case-skills">[\s\S]+?<\/p>\s*<h4 class="example-title">/, name + ' needs an explanation and skills before its example');
  assert.equal(article.split('class="case-skills"').length, 2, name + ' needs one skills line');
  const overview = article.split('<details')[0].replace(/<[^>]+>/g,'');
  assert.doesNotMatch(overview, /\?/, name + ' lead should explain the test directly');
  const attribute = 'data-program="' + name + '"';
  assert(home.includes('<strong ' + attribute + '>'), 'Missing index icon for ' + name);
  assert(home.includes('<h3 id="' + name + '" tabindex="-1" ' + attribute + '>'), 'Missing heading icon for ' + name);
  assert(read('programs.css').includes('assets/programs/' + name + '.webp'));
}
for (const topic of ['resume','lab','skills','harness']) {
  assert(home.includes('<strong data-topic="'+topic+'">'));
  assert(home.includes('<h3 id="'+topic+'" tabindex="-1" data-topic="'+topic+'">'));
  localLink('index.html','assets/programs/'+topic+'.webp');
}
assert.equal(home.split('<pre class="skill-code">').length,3);
assert.match(home,/Ghidra[\s\S]*?class="skill-evidence" href="#crackmes"/);
for (const anchor of ['policy-audit', 'detector', 'import-test', 'surge-record', 'insight-record', 'parallax-record']) {
  assert(home.includes('id="' + anchor + '"'), 'Missing deep link ' + anchor);
}
for (const size of [384,768,1254]) localLink('index.html','assets/silver-' + size + '.webp');
for (const file of ['silver.css','silver-pages.css','programs.css']) {
  for (const [,url] of read(file).matchAll(/url\(['"]?([^)'"]+)['"]?\)/g)) {
    if (!url.startsWith('data:')) localLink(file,url);
  }
}
const comparison = home.split('<article aria-labelledby="parallax"')[1].split('</article>')[0];
assert.deepEqual([...comparison.matchAll(/<meter min="0" max="256" value="(\d+)"/g)].map(m=>Number(m[1])),[256,256,176]);
const rates = [...comparison.matchAll(/data-px="([a-z]+)"[^>]*>[^<]*<strong>([0-9.]+)%/g)].map(m => [m[1],m[2]]);
assert.deepEqual(rates,[['plain','95.05'],['reordered','84.34'],['aligned','95.05']]);
assert(comparison.includes('10.71 percentage points'));
assert(comparison.includes('href="parallax.html"'));
assert(comparison.includes('href="https://github.com/seaboose/Parallax"'));
// The standalone app uses hashes for its two embedded resources.
const lab = read('parallax.html');
assert(lab.includes("default-src 'none'") && lab.includes("base-uri 'none'") && lab.includes("form-action 'none'"));
assert.doesNotMatch(lab, /unsafe-inline|unsafe-eval|<script[^>]+src=/i);
for (const tag of ['style','script']) {
  const blocks = [...lab.matchAll(new RegExp('<' + tag + '[^>]*>(.*?)</' + tag + '>', 'gis'))];
  assert.equal(blocks.length, 1);
  const hash = createHash('sha256').update(blocks[0][1]).digest('base64');
  assert(lab.includes(tag + "-src 'sha256-" + hash + "'"), 'Invalid Parallax ' + tag + ' hash');
}
assert(existsSync(resolve(root,'cases/parallax/workbench.png')));
assert(comparison.includes('one saved response per condition'), 'Keep the single-response limitation');
assert(home.includes('44.183 seconds') && home.includes('44.20') && home.includes('data-film-hit'));
assert(home.includes('id="dns-card" data-stop') && home.includes('class="trial clock-example"'));
assert.match(comparison, /id="luna-input"[^>]*value="24"/);
assert(comparison.includes('First mismatch') && comparison.includes('176 of 256'));
for (const page of [home, read('resume.html')]) {
  assert(page.includes('Knott’s Berry Farm') && page.includes('summer 2027 internship'));
  for (const topic of ['surge', 'insight', 'parallax']) assert(page.includes('#' + topic + '"'));
}
const puzzles = home.split('<article class="puzzles" aria-labelledby="crackmes" hidden>')[1]?.split('</article>')[0];
assert(puzzles && home.includes('href="#crackmes"'), 'Missing puzzle tracker');
const solved = [...puzzles.matchAll(/<details data-points="(unscored|[1-9][0-9]*)">/g)].map(m => m[1]);
const scored = solved.filter(n => n !== 'unscored').map(Number);
const challengeIds = [...puzzles.matchAll(/href="https:\/\/crackmes\.one\/crackme\/([0-9a-f]{24})"/g)].map(m => m[1]);
const studies = [...puzzles.matchAll(/<details data-study>([\s\S]*?)<\/details>/g)].map(m => m[1]);
const entries = [...puzzles.matchAll(/<details (?:data-study|data-points="([^"]+)")>([\s\S]*?)<\/details>/g)];
const credits = new Map();
for (const [, points, entry] of entries) {
  const links = [...entry.matchAll(/href="https:\/\/crackmes\.one\/crackme\/([0-9a-f]{24})"/g)];
  assert.equal(links.length, 1, 'Each entry needs one puzzle link');
  if (points) {
    const badge = points === 'unscored' ? 'Unscored' : '+' + points + ' pts';
    assert(entry.includes('<b>' + badge + '</b></summary>'), 'Check the points badge for ' + links[0][1]);
    credits.set(links[0][1], points);
  }
}
const confirmed = {
  '6ac44fe1cdee6e086a1735ef': '100', '6ae559aa5fa39ab0d4ac1fd8': '200',
  '6b171e3f4ab951a9999dac3a': '100', '6b0173312c7537120cbe8c73': '100',
  '6aeed49ec0ad374eab08168d': '100', '6ac65258cdee6e086a17364d': '100',
  '6705325e9b533b4c22bd0f9f': 'unscored'
};
for (const [id, points] of Object.entries(confirmed)) {
  assert.equal(credits.get(id), points, 'Check the confirmed credit for ' + id);
}
for (const key of ['level', 'topic']) {
  assert(puzzles.includes('data-filter="' + key + '" aria-controls="solve-list"'));
}
for (const field of ['name', 'level', 'topics', 'tools', 'date']) {
  assert.equal(puzzles.split('class="case-' + field + '"').length - 1, solved.length, 'Missing column ' + field);
}
assert.equal(challengeIds.length, solved.length + studies.length);
assert.equal(new Set(challengeIds).size, challengeIds.length, 'Duplicate challenge');
assert.deepEqual([...puzzles.matchAll(/<dd>(\d+)<\/dd>/g)].map(m => Number(m[1])),
  [solved.length, scored.length, scored.reduce((a,b) => a + b, 0)], 'Reconcile the puzzle totals');
assert.doesNotMatch(puzzles, /<details[^>]*\bopen\b|\bdownload\b|\.exe\b|\.zip\b/i);
for (const name of ['string','range']) {
  assert(puzzles.includes('src="assets/work/cm-' + name + '.png?v=' + release + '"'));
}
const resume = read('resume.html');
// Public measurement set from seaboose/Insight, ea1f4da. Check the artifact
// and independently reconcile the point changes against the recorded clock.
const trialsFile = 'assets/score-trials.json';
const recording = read(trialsFile);
assert.equal(createHash('sha256').update(recording).digest('hex'),
  '6aa66bb896379b2592a27846963fad52555ed9ee1cb487f25b82b9dde56566cc');
assert(home.includes('href="' + trialsFile + '?v=' + release + '"'));
assert(home.includes('href="#timing" data-entry') && resume.includes('href="index.html#timing"'));
const {sessions} = JSON.parse(recording);
const conditions = {match:1, late:1, clean:0, collision:0, error:-1};
let delayed = 0, awarded = 0;
for (const [name, count] of Object.entries({baseline:10, normal:5, busy:5})) {
  const rows = sessions[name];
  assert.equal(rows.length, count * 5);
  for (const [test, code] of Object.entries(conditions)) {
    const selected = rows.filter(r => r.scenario === test);
    assert.deepEqual(selected.map(r => r.repetition), Array.from({length: count}, (_,i) => i+1));
    for (const r of selected) {
      const inTime = name === 'baseline' ? r.decision_frame < r.due_frame : r.decision_ms < 250;
      assert.equal(r.scan_code,code);
      assert.equal(r.score_before,0);
      assert.equal(r.score_after, Number(!(code === 1 && inTime)));
      checkClock(r, name);
      if (test === 'late') {
        assert(r.scan_end_ms < r.award_ms && r.award_ms < r.decision_ms);
        delayed++;
      }
      awarded += r.score_after;
    }
  }
}
function checkClock(r,name) {
  assert(0 <= r.scan_end_ms && r.scan_end_ms <= r.decision_ms && Math.max(r.award_ms,r.decision_ms) <= 320);
  if (name === 'baseline') {
    assert.equal(r.due_frame - r.arrival_frame,15);
    assert.equal(r.due_frame,r.award_frame);
  } else assert(r.first_seen_ms <= r.scan_end_ms && r.award_ms >= 250);
}
assert.equal(delayed,20);
assert.equal(awarded,80);
const introduction = home.split('<div id="instructions"')[1].split('<nav')[0];
assert.match(introduction, /playing competitively[^?]*report of cheating[^?]*recording alone\./i);
const bio = home.split('<section id="about"')[1].split('</section>')[0];
assert.doesNotMatch(bio,/security engineer in the making|resume|Surge|Parallax|Insight/i);
assert.match(bio,/brother[\s\S]*security[\s\S]*fair play/i);
for (const source of [home, read('insight.html')]) {
  assert.match(source, /(?:RVA <code>0x1010<\/code>|<code>0x1010<\/code>[^.]*\(RVA\)).*file offset <code>0x410<\/code>/);
  assert.doesNotMatch(source, /file offset (?:<code>)?0x1010/i);
}
for (const source of [resume, home]) {
  for (const label of ['B.S. in Business Administration','Computer Information Systems option','Cyber Security minor','Las Trancas Banquet Hall']) {
    assert(source.includes(label),'Missing resume fact: '+label);
  }
  assert(!/class="grade"|\bgrade\s+[A-F]\b/i.test(source),'Individual grades do not belong in the portfolio');
}
for (const source of [resume,home]) {
  assert(source.includes('Fullerton College') && source.includes('Overall GPA 3.31'), 'School or GPA missing');
}
for (const [id,count] of [['undergrad',22],['community',6]]) {
  const article = home.split('<article aria-labelledby="'+id+'"')[1].split('</article>')[0];
  const codes = Array.from(article.matchAll(/<code>([A-Z]{2,4} \d{3,4})<\/code>/g),m=>m[1]);
  assert.equal(codes.length,count,id+' course count');
  assert.equal(new Set(codes).size,count,id+' duplicate code');
}
assert(home.includes('href="fonts/Oxanium.woff2" as="font" type="font/woff2" crossorigin'));
assert.match(read('style.css'), /url\((["'])fonts\/Oxanium\.woff2\1\)\s+format\((["'])woff2\2\)/);
const sprite = read('assets/skills.svg');
assert.doesNotMatch(sprite, /<script|<foreignObject|\son\w+=|href=|url\(/i, 'Skill icons must be self-contained');
const symbols = [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map(m => m[1]);
const marks = [...home.matchAll(/<use data-href="assets\/skills\.svg\?v=([^#]+)#([^"]+)"/g)];
assert.equal(marks.length, 26);
assert.equal(new Set(symbols).size, symbols.length, 'Duplicate skill symbol');
assert.deepEqual(marks.map(m => m[2]).sort(), symbols.sort());
assert(marks.every(m => m[1] === release), 'Stale skill icon');
for (const [, id] of home.matchAll(/class="skill-evidence" href="#([^"]+)"/g)) {
  assert(home.includes('id="' + id + '"'), 'Broken skill evidence for ' + id);
}
const practice = home.match(/<nav[^>]+aria-label="Practice profiles">([\s\S]*?)<\/nav>/)?.[1];
const interactiveResume = home.split('<article aria-labelledby="resume"')[1].split('</article>')[0];
for (const host of ['crackmes.one','www.hackerrank.com','tryhackme.com','profile.hackthebox.com']) {
  assert(practice?.includes('href="https://' + host + '/'), 'Missing practice profile ' + host);
  assert(!resume.includes(host) && !interactiveResume.includes(host), 'Keep practice profiles in Skills');
}
for (const destination of ['#harness','#timing','#undergrad','surge.html#systems-evidence']) {
  const printed = destination.startsWith('#') ? 'index.html' + destination : destination;
  assert(resume.includes('href="' + printed + '"'), 'Print resume link ' + printed);
  assert(interactiveResume.includes('href="' + destination + '"'), 'Interactive resume link ' + destination);
}
for (const course of ['Contemporary Operating Systems','Secure Web Applications']) {
  assert(resume.includes(course) && interactiveResume.includes(course), 'Missing resume coursework ' + course);
}
for (const file of ['index.html', 'resume.html']) {
  const downloads = Array.from(read(file).matchAll(/href="assets\/sebastian-marquez-resume\.(pdf|docx)([^"]*)"/g));
  assert.equal(new Set(downloads.map(m => m[1])).size, 2, file + ' needs PDF and Word');
  for (const [, format, query] of downloads) assert.equal(query, '?v=' + release, file + ' stale ' + format);
}
// Check each term and its course list together so an accurate count cannot
// hide a course that moved to the wrong term or is still marked in progress.
const paper = 'assets/cpp-genai-audit.pdf';
assert.equal(createHash('sha256').update(readFileSync(resolve(root,paper))).digest('hex'),
  'c7bd7ca12f2e60208bda2be1544e4c6cef652e74fe2d64027b6d5fbb9f70729d','Check the student report before replacing the verified copy');
const paperUrl = paper + '?v=' + release;
const coursePage = home.split('<article aria-labelledby="coursework"')[1].split('</article>')[0];
const [auditClass,networkClass] = coursePage.split('GBA 6270');
const workflow = 'https://github.com/seaboose/security-ci-assignment/blob/';
assert(networkClass.includes(workflow + '34621158a03231c45ee1cb65d9a97df40a8bfa6f/.github/workflows/security-ci.yml'));
assert(networkClass.includes(workflow + 'master/.github/workflows/security-ci.yml">pip-audit<'));
for (const anchor of ['#page=9','#page=3','#page=10','#page=13']) {
  assert(auditClass.includes('href="' + paperUrl + anchor + '"'), 'Missing report link ' + anchor);
}
assert(auditClass.includes('href="' + paperUrl + '" download'), 'Missing full audit download');
const repos = new Set(Array.from(networkClass.matchAll(/href="https:\/\/github\.com\/seaboose\/([\w-]+)/g),m=>m[1]));
assert.deepEqual(repos,new Set(['ci-cd-webex-demo','security-ci-assignment']),'Check repository visibility before adding coursework');
const plan = JSON.parse(read('course-catalog.json'));
assert.deepEqual(Object.keys(plan).sort(),['cohort','expectedGraduation','institution','program','source','standingSource','terms','updated']);
const terms = home.split('<ol class="timeline">')[1].split('</ol>')[0].split('<li class="journal">').slice(1);
const status = {completed:'Complete','in-progress':'In progress',planned:'Planned'};
assert.equal(terms.length,plan.terms.length,'Semester count');
for (const [i,term] of plan.terms.entries()) {
  assert.deepEqual(Object.keys(term).sort(),['courses','id','label','year']);
  assert(term.courses.every(c=>c.status===term.courses[0].status),'Review mixed term status for '+term.label);
  assert(terms[i].includes(term.label+' <span>· '+status[term.courses[0].status]+'</span>'),term.label+' standing');
  const entries = [...terms[i].matchAll(/<summary><span><small>(GBA \d+)(.*?)<\/small> ([^<]+)<\/span><\/summary>/g)];
  assert.deepEqual(entries.map(m=>[m[1],m[3]]),term.courses.map(c=>[c.code,c.title]),term.label+' course list');
  for (const [k,course] of term.courses.entries()) {
    assert.deepEqual(Object.keys(course).sort(),['code','status','title','units'],'Check public fields for '+course.code);
    assert.equal(entries[k][2],'','Unexpected grade for '+course.code);
  }
}
const courses = plan.terms.flatMap(t=>t.courses);
const done = courses.filter(c=>c.status==='completed');
for (const course of done) assert(resume.includes(course.title),'Missing completed course in print');
const readme = read('README.md');
assert.equal(read('CNAME').trim(), 'seaboose.me');
assert(home.includes('rel="canonical" href="https://seaboose.me/"'));
assert(home.includes('name="description"'));
for (const asset of ['style.css', 'travel.css', 'work.css', 'glyphs.js', 'eye.js', 'sound.js', 'panorama.js', 'navigation.js', 'reading.js', 'timing.js']) {
  assert(home.includes('"' + asset + '?v=' + release + '"'), 'Missing or stale home asset ' + asset);
}
const ids = [...home.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'Duplicate home ID');
for (const id of ['software', 'investigations', 'academics', 'experience', 'about']) {
  assert(home.includes('<section id="' + id + '"'), 'Missing section ' + id);
}
for (const dir of ['', 'investigation/']) {
  for (const name of readdirSync(resolve(root, dir)).filter(name => name.endsWith('.css'))) {
    const file = dir + name;
    const css = read(file);
    assert(!/@import\b/i.test(css), file + ' load styles with local stylesheet links');
    for (const [, asset] of css.matchAll(/url\(\s*["']?([^)"'\s]+)["']?\s*\)/gi)) localLink(file, asset);
  }
}
localLink('index.html', 'fonts/OFL.txt');
localLink('index.html', 'assets/vendor/THREE-LICENSE.txt');
localLink('lens.js', 'assets/vendor/three-eye.js');
localLink('eye.js', 'assets/stroma.jpg');
localLink('eye.js', 'assets/stroma-small.jpg');
assert(read('lens.js').includes("three-eye.js?v=" + release + "'"), 'Stale lens dependency');
assert(readme.includes('https://seaboose.me/'));
assert(readme.includes('https://seaboose.me/#resume'));
assert(readme.includes('https://seaboose.me/#timing'));
for (const project of projects) {
  const {source,id,version,count}=project;
  const article = home.split('<h3 id="' + id + '"')[1]?.split('</article>')[0];
  const guide = read(id+'.html');
  assert(article?.includes('href="' + id + '.html#step-'), id+' project guide');
  const screenshot = article.match(/<img src="(assets\/work\/[\w-]+\.webp\?v=[a-f0-9]{12})"[^>]+loading="lazy"[^>]+alt="[^"]+"/)?.[1];
  assert(screenshot && article.includes('href="' + screenshot + '"'), id + ' screenshot preview');
  for (const url of [source,source+'/releases/tag/'+version]) {
    for (const content of [article,guide]) assert(content.includes('href="' + url + '"'), 'Missing project link ' + url);
    assert(readme.includes(']('+url+')'), 'Missing repository documentation link '+url);
  }
  for (let n=1;n<=count;n++) {
    assert(guide.includes('id="step-'+n+'"'), id+' step '+n);
    const asset = 'assets/guides/'+id+'-'+n;
    for (const ext of ['.png',id==='studystep'?'-before.png':'.mp4']) {
      assert(guide.includes(asset + ext + '?v=' + release), asset+' media');
    }
  }
}
const chapters = JSON.parse(read('investigation/chapters.json'));
for (const asset of [chapters.video, chapters.poster, chapters.captions]) localLink('investigation/index.html', asset);
const report = read('investigation/evidence/v0.4.5/demonstration-report.html');
const {constraint, interval_start_record: start, raw_record: end} = JSON.parse(report.match(/<pre>(.*?)<\/pre>/s)[1].replaceAll('&quot;', '"'));
const distance = Math.hypot(end.x_cm - start.x_cm, end.y_cm - start.y_cm);
assert(Math.abs(distance - constraint.observed) < 1e-8 && distance > constraint.allowed && constraint.coverage === 'eligible');
const trace = home.split('id="trace"')[1].split('</article>')[0];
const caseNote = home.split('id="walking"')[1].split('</article>')[0];
const ms = ((end.elapsed_s - start.elapsed_s) * 1000).toFixed(3);
const allowed = constraint.allowed.toFixed(3) + ' cm';
const excess = (distance - constraint.allowed).toFixed(2) + ' cm';
const display = [start,end].map(sample => ({seq:sample.seq,x:sample.x_cm.toFixed(5),
  y:sample.y_cm.toFixed(5),time:sample.elapsed_s.toFixed(6)}));
for (const [i, sample] of display.entries()) {
  const xy = 'X ' + sample.x + ' cm · Y ' + sample.y + ' cm';
  const label = sample.seq + ' · ' + sample.time + ' s';
  const position = i === 0 ? 'First' : 'Second';
  assert(trace.includes('data-result="' + xy + '"><span>' + position + ' position</span>' + label + '</button>'), 'Check E1 sample ' + sample.seq);
}
const [a,b] = display;
assert.equal(Math.hypot(b.x - a.x, b.y - a.y).toFixed(3), distance.toFixed(3), 'Round-trip E1 coordinates');
assert.equal(((b.time - a.time)*1000).toFixed(3), ms, 'Round-trip E1 timing');
for (const value of [ms + ' ms apart', allowed + ' allowed', '+' + excess]) {
  assert(trace.includes(value), 'Check E1 diagram for ' + value);
}
for (const value of ['Records ' + start.seq + ' and ' + end.seq, end.elapsed_s.toFixed(3) + ' seconds',
  ms + ' milliseconds', 'Recorded <strong>' + distance.toFixed(3) + ' cm', 'Allowed <strong>' + allowed, excess]) {
  assert(caseNote.includes(value), 'Check SG-01 against E1 for ' + value);
}
assert(caseNote.includes('investigation/evidence/v0.4.5/demonstration-report.html#E1'));
assert(home.includes('8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/telemetry/prepare_v2.py#L135-L143'));
console.log('Checked links, coursework, downloads, project guides, media and E1 displacement.');
