// Publish only browser resources. Check the links, evidence and film bytes
// before writing anything to the directory uploaded by GitHub Pages.
import {copyFileSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {recordings} from './check.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, '_site');
const files = new Set(recordings.keys());
for (const file of readdirSync(root)) {
  if (/\.(?:html|css|js)$/.test(file) || ['CNAME','favicon.ico','iris.png','.nojekyll'].includes(file))
    files.add(file);
}
for (const folder of ['assets','fonts','investigation','replay','study']) {
  for (const path of readdirSync(join(root, folder), {recursive: true, withFileTypes: true})) {
    if (!path.isFile()) continue;
    const file = join(path.parentPath, path.name).slice(root.length).replaceAll('\\','/');
    if (file !== 'assets/silver-eye.png') files.add(file);
  }
}
for (const file of files) {
  const dest = join(out, file);
  mkdirSync(dirname(dest), {recursive:true});
  if (recordings.has(file)) writeFileSync(dest, recordings.get(file));
  else copyFileSync(join(root, file), dest);
}
console.log('Staged', files.size, 'public files in _site.');
