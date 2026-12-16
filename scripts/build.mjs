// Netlify/Vercel build: TinaCMS admin (when Tina Cloud keys are set), then the site.
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
if (process.env.TINA_CLIENT_ID && process.env.TINA_TOKEN) {
  run('npx tinacms build');
} else {
  console.warn('TINA_CLIENT_ID or TINA_TOKEN is not set, so the /admin editor is skipped. The site still builds.');
}
run('npx @11ty/eleventy');

// Netlify sets CONTEXT. Keep staging and deploy previews out of search results.
if (process.env.CONTEXT && process.env.CONTEXT !== 'production') {
  fs.writeFileSync('_site/_headers', '/*\n  X-Robots-Tag: noindex\n');
  console.log(`Added noindex for the ${process.env.CONTEXT} build.`);
}
