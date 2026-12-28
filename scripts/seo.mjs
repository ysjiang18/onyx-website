// Search engine prep for the finished site. Runs after Eleventy and before the safety checks (see scripts/build.mjs).
// 1. Internal links drop ".html" (shutters.html -> shutters), so Google only finds the same clean
//    addresses the old Odoo site used, like www.onyxshutters.com/shutters. Netlify serves both.
// 2. Writes sitemap.xml from each page's canonical address, so it always matches the pages that exist.
// 3. Writes robots.txt (copied from the old site), which points search engines to the sitemap.
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] || '_site');
const ORIGIN = 'https://www.onyxshutters.com';

function clean(value) {
  // Leave other sites, email and phone links, and same-page jumps alone
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return value;
  const cut = value.search(/[?#]/);
  let file = cut === -1 ? value : value.slice(0, cut);
  const rest = cut === -1 ? '' : value.slice(cut);
  if (!file.endsWith('.html')) return value;
  file = file.slice(0, -'.html'.length);
  if (file === 'index' || file.endsWith('/index')) file = file.slice(0, -'index'.length);
  return (file || './') + rest;
}

const pages = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(OUT, full).split(path.sep).join('/');
    if (entry.isDirectory()) { if (rel !== 'admin') walk(full); } else if (rel.endsWith('.html')) pages.push(full);
  }
})(OUT);

const urls = [];
for (const file of pages) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/(\shref=)(["'])([^"']*)\2/g, (m, attr, q, v) => attr + q + clean(v) + q);
  fs.writeFileSync(file, html);
  const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html);
  const canonical = (html.match(/<link[^>]*rel=["']canonical["'][^>]*>/i) || [''])[0].match(/href=["']([^"']+)["']/);
  if (canonical && !noindex && canonical[1].startsWith(ORIGIN)) urls.push(canonical[1]);
}

const list = [...new Set(urls)].sort((a, b) => (a === ORIGIN + '/' ? -1 : b === ORIGIN + '/' ? 1 : a.localeCompare(b)));
fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  list.map((u) => `  <url><loc>${u}</loc></url>`).join('\n') + '\n</urlset>\n');
// Same robots.txt as the old Odoo site. The editor in /admin is kept out of Google by a header in netlify.toml.
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nSitemap: ${ORIGIN}/sitemap.xml\n\n##############\n#   custom   #\n##############\n`);
console.log(`Search prep: clean links on ${pages.length} pages, ${list.length} addresses in sitemap.xml.`);
