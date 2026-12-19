// Safety checks on the finished site. Runs at the end of every Netlify build (see scripts/build.mjs).
// If anything here fails, the deploy stops and visitors keep seeing the last good version.
// Run it by hand with: npm run check
import fs from 'node:fs';
import path from 'node:path';
import { load } from 'cheerio';

const OUT = path.resolve(process.argv[2] || '_site');
const ORIGIN = 'https://www.onyxshutters.com';
const problems = [];
const fail = (page, message) => problems.push({ page, message });
const list = (dir, ext) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)) : []);
const isFile = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
const short = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 90);

// ---------- 1. Every page builds ----------
const ARTICLES = 'blog/shutter-shade-blog-1';
// One page per content file, plus the key pages by name, so deleting a content file is caught too
const expected = new Set([
  'index.html', 'shutters.html', 'shades.html', 'outdoor-shades.html', 'window-treatment-dealers.html', 'dealer-locator.html',
  'contact-us.html', 'dealer-login.html', 'faq.html', 'blog.html', 'privacy-policy.html',
  ...list('content/pages', '.json').map((f) => `${f}.html`),
  ...list('content/blog', '.md').map((f) => `${ARTICLES}/${f}.html`),
]);
for (const page of expected) if (!isFile(path.join(OUT, page))) fail(page, 'This page was not built.');

// Read every built page, leaving out Tina's own editor in /admin
const pages = new Map();
(function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(OUT, full).split(path.sep).join('/');
    if (entry.isDirectory()) { if (rel !== 'admin') walk(full); } else if (rel.endsWith('.html')) pages.set(rel, load(fs.readFileSync(full, 'utf8')));
  }
})(OUT);

// ---------- 2. No code words or empty images ----------
const CODE_WORDS = [[/\bundefined\b/, '"undefined"'], [/\bNaN\b/, '"NaN"'], [/\[object Object\]/, '"[object Object]"'], [/\{\{|\{%/, 'raw template code']];
const codeWord = (text) => CODE_WORDS.find(([rx]) => rx.test(text))?.[1];
const CHECKED_ATTRS = ['src', 'href', 'alt', 'content', 'title', 'aria-label', 'placeholder', 'value', 'id', 'class'];

function checkText(page, $) {
  $('*').contents().each((_, node) => {
    if (node.type !== 'text') return;
    const parent = node.parent;
    // Page scripts use the word "undefined" legitimately. Search engine data (ld+json) is content, so check that.
    if (parent?.name === 'style' || (parent?.name === 'script' && parent.attribs.type !== 'application/ld+json')) return;
    const word = codeWord(node.data);
    if (word) fail(page, `Shows ${word} in the text: "${short(node.data)}"`);
  });
  $('*').each((_, el) => {
    for (const name of CHECKED_ATTRS) {
      const word = el.attribs?.[name] && codeWord(el.attribs[name]);
      if (word) fail(page, `Has ${word} in a hidden setting (${el.name} ${name}="${short(el.attribs[name])}")`);
    }
  });
}

// ---------- 3. Links and images lead somewhere ----------
const redirects = isFile('netlify.toml')
  ? [...fs.readFileSync('netlify.toml', 'utf8').matchAll(/^\s*from\s*=\s*"([^"]+)"/gm)].map((m) => m[1]) : [];
const isRedirect = (p) => redirects.some((r) => (r.endsWith('/*') ? p.startsWith(r.slice(0, -1)) : p === r));

// Returns { file } for an address on this site, or null for other sites, phone numbers and email addresses
function resolve(page, address) {
  let url;
  try { url = new URL(address, `${ORIGIN}/${page}`); } catch { return { bad: true }; }
  if (url.origin !== ORIGIN) return null;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return { bad: true }; }
  const base = pathname.replace(/^\/+|\/+$/g, '');
  const hash = url.hash.slice(1);
  // Netlify serves /shutters and /shutters.html as the same page
  const file = (base ? [base, `${base}.html`, `${base}/index.html`] : ['index.html']).find((f) => isFile(path.join(OUT, f)));
  return { pathname, file, hash };
}

const ids = new Map();
const idsOn = (file) => {
  if (!ids.has(file)) ids.set(file, new Set(pages.get(file)('[id]').map((_, el) => el.attribs.id).get()));
  return ids.get(file);
};
// These are opened by a script instead of matching a spot on the page
const SCRIPTED_HASHES = { 'faq.html': ['homeowners', 'dealers'], 'window-treatment-dealers.html': ['dealer', 'visit'] };

function checkLinks(page, $) {
  $('a').each((_, el) => {
    const href = el.attribs.href;
    if (href === undefined) return;
    const label = short($(el).text()) || $(el).attr('aria-label') || 'no text';
    if (!href.trim()) return fail(page, `The link "${label}" goes nowhere.`);
    if (href === '#') return;
    const to = resolve(page, href);
    if (!to) return;
    if (to.bad) return fail(page, `The link "${label}" has an address that doesn't work: ${href}`);
    if (!to.file) { if (!isRedirect(to.pathname)) fail(page, `The link "${label}" goes to a page that doesn't exist: ${href}`); return; }
    if (to.hash && pages.has(to.file) && !idsOn(to.file).has(decodeURIComponent(to.hash)) && !SCRIPTED_HASHES[to.file]?.includes(to.hash)) {
      fail(page, `The link "${label}" jumps to a section that doesn't exist: ${href}`);
    }
  });
}

function checkImages(page, $) {
  $('img').each((_, el) => {
    const src = (el.attribs.src || '').trim();
    const name = short(el.attribs.alt || '') || 'no description';
    // A blank image field leaves nothing, or only the "../../" in front of it
    if (!src || /^[./]+$/.test(src)) return fail(page, `An image is blank (${name}).`);
    if (src.startsWith('data:')) return;
    const to = resolve(page, src);
    if (to && !to.file) fail(page, `An image file is missing: ${src} (${name})`);
  });
}

// ---------- 4. Key parts are in place ----------
const EVERY_PAGE = { 'top menu': 'header.site-header #main-nav a', 'footer': 'footer.site-footer a', 'main heading': 'h1' };
const KEY_PARTS = {
  'index.html': { 'hero slideshow': '.stage .scene img', 'Find a Dealer button': '.stage a[href="dealer-locator.html"]', 'questions': '#faq button' },
  'shades.html': { 'shade cards': '#styles .sh-material', 'questions': '#faq button' },
  'shutters.html': { 'material cards': '#materials .sh-material', 'questions': '#faq button' },
  'outdoor-shades.html': { 'use case photos': '#spaces img' },
  'contact-us.html': { 'contact form': 'form#ct-form', 'form email field': '#ct-form input[type="email"]', 'form message box': '#ct-form textarea', 'form Send button': '#ct-form button[type="submit"]' },
  'window-treatment-dealers.html': { 'dealer application form': '#dl-start form.dl-form', 'form email field': '#dl-start input[type="email"]', 'resale certificate upload': '#dl-start input[type="file"]', 'Apply button': '[data-open]' },
  'dealer-locator.html': { 'dealer search form': 'form#loc-form', 'ZIP code box': '#loc-form #loc-zip', 'Search button': '#loc-form button[type="submit"]', 'results list': '#loc-results', 'map': '#loc-map' },
  'dealer-login.html': { 'sign-in form': 'form#lg-form', 'password field': '#lg-form input[type="password"]' },
  'faq.html': { 'questions': '.fq-group button' },
  'blog.html': { 'article cards': '.article-card a' },
};

for (const [page, $] of pages) {
  checkText(page, $);
  checkLinks(page, $);
  checkImages(page, $);
  for (const [name, selector] of Object.entries({ ...EVERY_PAGE, ...KEY_PARTS[page] })) {
    if (!$(selector).length) fail(page, `The ${name} is missing.`);
  }
}

// The dealer search reads these files
try {
  const dealers = JSON.parse(fs.readFileSync(path.join(OUT, 'data/dealers.json'), 'utf8'));
  if (!Array.isArray(dealers) || !dealers.length) fail('dealer-locator.html', 'The dealer list is empty.');
} catch { fail('dealer-locator.html', 'The dealer list is missing or can\'t be read.'); }
for (const f of ['data/zips.js', 'data/cities.js']) if (!isFile(path.join(OUT, f))) fail('dealer-locator.html', `The dealer search file ${f} is missing.`);

// ---------- Report ----------
if (problems.length) {
  console.error(`\nSITE CHECK FAILED: ${problems.length} problem${problems.length === 1 ? '' : 's'} found. This version was not published.\n`);
  for (const page of new Set(problems.map((p) => p.page))) {
    console.error(page);
    for (const m of new Set(problems.filter((p) => p.page === page).map((p) => p.message))) console.error(`  - ${m}`);
  }
  console.error('\nFix these in TinaCMS or the code, then save again.\n');
  process.exit(1);
}
console.log(`Site check passed: ${pages.size} pages, no broken links, no blank images, and all key parts in place.`);
