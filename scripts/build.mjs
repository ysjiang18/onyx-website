// Netlify/Vercel build: TinaCMS admin (when Tina Cloud keys are set), then the site, then the safety checks.
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
if (process.env.TINA_CLIENT_ID && process.env.TINA_TOKEN) {
  run('npx tinacms build');
} else {
  console.warn('TINA_CLIENT_ID or TINA_TOKEN is not set, so the /admin editor is skipped. The site still builds.');
}
run('npx @11ty/eleventy');

// Clean links, sitemap.xml and robots.txt for search engines
run('node scripts/seo.mjs');

// Stop here if a page is broken. Netlify then keeps the last good version online.
try { run('node scripts/check-site.mjs'); } catch { process.exit(1); }

// Netlify sets CONTEXT. Keep staging and deploy previews out of search results, and keep the
// whole site hidden while NOINDEX is "true" (remove that variable in Netlify at launch).
if ((process.env.CONTEXT && process.env.CONTEXT !== 'production') || process.env.NOINDEX === 'true') {
  fs.writeFileSync('_site/_headers', '/*\n  X-Robots-Tag: noindex\n');
  console.log(`Added noindex for the ${process.env.CONTEXT || 'local'} build.`);
}
