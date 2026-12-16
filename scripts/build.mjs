// Netlify/Vercel build: TinaCMS admin (when Tina Cloud keys are set), then the site.
import { execSync } from 'node:child_process';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
if (process.env.TINA_CLIENT_ID && process.env.TINA_TOKEN) {
  run('npx tinacms build');
} else {
  console.warn('TINA_CLIENT_ID or TINA_TOKEN is not set, so the /admin editor is skipped. The site still builds.');
}
run('npx @11ty/eleventy');
