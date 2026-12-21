// Before/after page comparison. Builds the last saved version and your current files, then lists every difference.
//   npm run compare              your unsaved changes against your last commit
//   npm run compare -- main      your current files against another version (a branch or commit, such as main)
// It only reads your files. Both builds go in a temporary folder that is deleted at the end.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { load } from 'cheerio';

const root = process.cwd();
const ref = process.argv[2] || 'HEAD';
const SHOW = 12; // most differences to list for each page
const git = (args, opts = {}) => execFileSync('git', args, { cwd: root, maxBuffer: 1e9, ...opts });
const stop = (message) => { console.error(message); process.exit(1); };

// Accept "main" even when only GitHub's copy of that branch is here
let commit;
for (const name of [ref, `origin/${ref}`]) {
  try { commit = git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); break; } catch { /* try the next name */ }
}
if (!commit) stop(`Can't find a version called "${ref}". Run this inside the onyx-website folder, and try: npm run compare -- main`);
if (!fs.existsSync('node_modules')) stop('Run "npm install" first, then try again.');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'onyx-compare-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

function build(cwd, out) {
  try {
    execFileSync(process.execPath, [path.join(root, 'node_modules/@11ty/eleventy/cmd.cjs'), '--quiet', `--output=${path.relative(cwd, out)}`], { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) { stop(`The site didn't build.\n${e.stderr}`); }
}
const beforeSource = path.join(temp, 'source');
fs.mkdirSync(beforeSource);
execFileSync('tar', ['-x', '-C', beforeSource], { input: git(['archive', commit]) });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(beforeSource, 'node_modules'), 'junction');
const before = path.join(temp, 'before');
const after = path.join(temp, 'after');
console.log(`Building the "before" version (${ref})...`);
build(beforeSource, before);
console.log('Building the "after" version (your current files)...');
build(root, after);

const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/')).filter((f) => !f.startsWith('admin/'));

// A page as a list of lines: one for each tag and each piece of text
function pageLines(file) {
  const $ = load(fs.readFileSync(file, 'utf8'));
  const lines = [];
  (function walk(node) {
    for (const child of node.children || []) {
      if (child.type === 'text') {
        const isCode = node.name === 'script' || node.name === 'style';
        for (const part of isCode ? child.data.split('\n') : [child.data]) {
          const text = part.replace(/\s+/g, ' ').trim();
          if (text) lines.push(`${isCode ? 'code' : 'text'}: ${text}`);
        }
      } else if (child.attribs) {
        lines.push(`<${child.name}${Object.keys(child.attribs).sort().map((k) => ` ${k}="${child.attribs[k]}"`).join('')}>`);
        walk(child);
      }
    }
  })($.root()[0]);
  return lines;
}

function differences(a, b) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length; let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  a = a.slice(start, endA); b = b.slice(start, endB);
  // Longest common run of lines, so only real changes are listed
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  const out = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; } else if (j >= b.length || (i < a.length && table[(i + 1) * width + j] >= table[i * width + j + 1])) out.push(`- ${a[i++]}`);
    else out.push(`+ ${b[j++]}`);
  }
  return out;
}

const was = new Set(files(before)); const now = new Set(files(after));
let same = 0; let changed = 0;
console.log('');
for (const f of [...new Set([...was, ...now])].sort()) {
  if (!now.has(f)) { changed++; console.log(`REMOVED  ${f}`); continue; }
  if (!was.has(f)) { changed++; console.log(`NEW      ${f}`); continue; }
  const a = path.join(before, f); const b = path.join(after, f);
  if (fs.readFileSync(a).equals(fs.readFileSync(b))) { same++; continue; }
  if (!f.endsWith('.html')) { changed++; console.log(`CHANGED  ${f}`); continue; }
  const diff = differences(pageLines(a), pageLines(b));
  if (!diff.length) { same++; continue; } // only blank space in the code moved
  changed++;
  console.log(`CHANGED  ${f} (${diff.length} line${diff.length === 1 ? '' : 's'})`);
  for (const line of diff.slice(0, SHOW)) console.log(`    ${line.slice(0, 200)}`);
  if (diff.length > SHOW) console.log(`    ...and ${diff.length - SHOW} more`);
}
console.log(changed ? `\n${changed} changed, ${same} the same. Lines with - are before, and lines with + are after.` : `\nNo differences. All ${same} pages and files match.`);
