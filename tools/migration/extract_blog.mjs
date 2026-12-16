// Turn the 13 static blog articles into Markdown files for TinaCMS, and build
// the shared article template from one of them.
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';

const [REF, OUT] = process.argv.slice(2);
const DIR = `${REF}/blog/shutter-shade-blog-1`;
fs.mkdirSync(`${OUT}/content/blog`, { recursive: true });

const td = new TurndownService({
  headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '_', strongDelimiter: '**',
  // an empty paragraph adds a gap in a few older articles, so it is kept
  blankReplacement: (_c, node) => (node.nodeName === 'P' ? '\n\n<p></p>\n\n' : node.isBlock ? '\n\n' : ''),
});
// Anything with a class (option cards, comparison tables, callouts) stays as HTML so it renders exactly.
td.addRule('keepClassed', {
  filter: (node) => node.nodeType === 1 && node.getAttribute('class') && !['H2', 'H3'].includes(node.nodeName),
  replacement: (_c, node) => '\n\n' + node.outerHTML + '\n\n',
});
td.keep(['table']);
td.addRule('img', {
  filter: 'img',
  // an image on its own line (not inside a paragraph) shows without the grey panel, so it stays as HTML
  replacement: (_c, node) => (node.parentNode.nodeName === 'P'
    ? `![${node.getAttribute('alt') || ''}](${node.getAttribute('src')})`
    : '\n\n' + node.outerHTML + '\n\n'),
});
const headingId = (text) => text.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
// Headings get their id from their text when the site is built. Where the old id doesn't follow
// that rule, the heading stays as HTML so its link target doesn't change.
td.addRule('headings', {
  filter: ['h2', 'h3', 'h4'],
  replacement: (content, node) => {
    const id = node.getAttribute('id');
    if (id && id !== headingId(node.textContent)) return '\n\n' + node.outerHTML + '\n\n';
    return `\n\n${'#'.repeat(Number(node.nodeName[1]))} ${content.trim()}\n\n`;
  },
});
td.addRule('emptyP', { filter: (n) => n.nodeName === 'P' && !n.textContent.trim() && !n.querySelector('img'), replacement: () => '\n\n<p></p>\n\n' });
td.addRule('br', { filter: 'br', replacement: () => '<br>' });
td.addRule('externalLink', {
  filter: (n) => n.nodeName === 'A' && /^https?:/.test(n.getAttribute('href') || '') && n.getAttribute('target') === '_blank',
  replacement: (content, node) => `[${content}](${node.getAttribute('href')})`,
});

const toRoot = (s) => s.replace(/(src|href)="\.\.\/\.\.\/(?!\.)/g, '$1="/').replace(/\]\(\.\.\/\.\.\//g, '](/');
const blog = cheerio.load(fs.readFileSync(`${REF}/blog.html`, 'utf8'));
const cardTitles = Object.fromEntries(blog('.insights-grid .article-card .article-title a').map((_i, a) => [path.basename(blog(a).attr('href'), '.html'), blog(a).text()]).get().map((x, i, arr) => x).reduce((acc, x, i, arr) => (i % 2 ? acc : [...acc, [arr[i], arr[i + 1]]]), []));
const order = blog('.insights-grid .article-card .article-title a').map((_i, a) => path.basename(blog(a).attr('href'), '.html')).get();

const out = [];
for (const file of fs.readdirSync(DIR)) {
  const slug = file.replace(/\.html$/, '');
  const raw = fs.readFileSync(`${DIR}/${file}`, 'utf8');
  const $ = cheerio.load(raw, { decodeEntities: true });
  const ld = JSON.parse($('script[type="application/ld+json"]').first().text());
  const hero = $('.art-hero');
  const heroImg = hero.find('img');
  const body = $('.art-body').clone();
  body.find('.art-mtoc, .art-topics').remove();
  let html = body.html().trim();
  html = toRoot(html);
  let md = td.turndown(html).replace(/\n{3,}/g, '\n\n').trim() + '\n';
  const fm = {
    title: $('h1').first().text(),
    seoTitle: $('title').text(),
    description: $('meta[name="description"]').attr('content'),
    excerpt: $('.art-dek').text(),
    category: $('.art-cat').text(),
    date: ld.datePublished,
    cover: '/' + heroImg.attr('src').replace(/^(\.\.\/)+/, ''),
    coverAlt: heroImg.attr('alt') || '',
    coverWide: hero.hasClass('art-hero--full'),
    coverWidth: heroImg.attr('width') ? Number(heroImg.attr('width')) : null,
    coverHeight: heroImg.attr('height') ? Number(heroImg.attr('height')) : null,
    topics: $('.art-topics a').map((_i, a) => new URL($(a).attr('href'), 'https://x/').searchParams.get('topic')).get(),
    keywords: ld.keywords ? ld.keywords.split(', ') : [],
    order: order.indexOf(slug) + 1,
    ...(cardTitles[slug] && cardTitles[slug] !== $('h1').first().text() ? { cardTitle: cardTitles[slug] } : {}),
  };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  fs.writeFileSync(`${OUT}/content/blog/${slug}.md`, `---\n${yaml}\n---\n\n${md}`);
  out.push([slug, fm.order, md.length]);
}
console.log(out.sort((a, b) => a[1] - b[1]).map((x) => x.join(' ')).join('\n'));
