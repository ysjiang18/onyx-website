// Onyx US website: Eleventy builds the static pages from the content/ folder,
// which TinaCMS edits. Page files keep the same names as before (index.html,
// shutters.html, ...), so links and live URLs don't change.
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';

const C = 'content';
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const readDir = (dir, ext) => fs.readdirSync(dir).filter((f) => f.endsWith(ext)).sort();

// ---------- Markdown ----------
const mdInline = new MarkdownIt({ html: true, linkify: false, typographer: false });
const mdBlock = new MarkdownIt({ html: true, linkify: false, typographer: false });
const headingId = (text) => text.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
mdBlock.renderer.rules.heading_open = (tokens, i, opts, env, self) => {
  const t = tokens[i];
  if (['h2', 'h3', 'h4'].includes(t.tag)) {
    const text = tokens[i + 1].children.filter((c) => c.type === 'text' || c.type === 'code_inline').map((c) => c.content).join('');
    t.attrSet('id', headingId(text));
  }
  return self.renderToken(tokens, i, opts);
};
mdBlock.renderer.rules.link_open = (tokens, i, opts, env, self) => {
  const t = tokens[i];
  if (/^https?:/.test(t.attrGet('href') || '')) { t.attrSet('target', '_blank'); t.attrSet('rel', 'noopener'); }
  return self.renderToken(tokens, i, opts);
};
mdBlock.renderer.rules.image = (tokens, i) => {
  const t = tokens[i];
  const alt = t.children ? t.children.map((c) => c.content).join('') : t.content;
  return `<img src="${t.attrGet('src')}" alt="${mdBlock.utils.escapeHtml(alt)}" loading="lazy">`;
};

// Inline copy for pages and FAQs. "page" turns links to the current page into #anchors,
// and [text](#open-dealer) into the button that opens the dealer application.
function md(value, page) {
  if (value == null) return '';
  let out = mdInline.renderInline(String(value));
  if (page) out = out.split(`href="${page}.html#`).join('href="#');
  out = out.replace(/<a href="#open-([a-z-]+)">(.*?)<\/a>/g, '<button type="button" class="faq-link" data-open="$1">$2</button>');
  return out;
}

// ---------- Data ----------
function loadPages() {
  const pages = {};
  for (const f of readDir(`${C}/pages`, '.json')) pages[f.replace(/\.json$/, '')] = readJson(`${C}/pages/${f}`);
  return pages;
}

function loadFaqs() {
  return readDir(`${C}/faqs`, '.json').map((f) => ({ id: f.replace(/\.json$/, ''), ...readJson(`${C}/faqs/${f}`) }));
}

const FAQ_TOPICS = ['Buying and Pricing', 'Shutters', 'Indoor Shades', 'Lead Times, Warranty and Our Factory', 'Becoming a Dealer', 'Ordering and Support'];
const FAQ_SETTINGS = {
  index: { prefix: 'faq', openFirst: true },
  shutters: { prefix: 'sfaq', openFirst: true },
  shades: { prefix: 'ifaq', openFirst: true },
  'window-treatment-dealers': { prefix: 'dfaq', openFirst: true },
  faq: { prefix: 'q', openFirst: false, audience: true },
};

const pyRound = (x) => { const f = Math.floor(x); const d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };

function loadArticles() {
  const topics = readJson(`${C}/site/blog-topics.json`).topics;
  const arts = readDir(`${C}/blog`, '.md').map((f) => {
    const { data, content } = matter(fs.readFileSync(`${C}/blog/${f}`, 'utf8'));
    const slug = f.replace(/\.md$/, '');
    let html = mdBlock.render(content).trim();
    const toc = [...html.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/gs)].map((m) => ({ id: m[1], text: m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'") }));
    const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    // site-root paths ("/images/x.webp", "/shutters.html") become relative, like the rest of the site
    html = html.replace(/(src|href)="\/(?!\/)/g, '$1="../../');
    // Tina can save an article with fields left blank, so give every field a safe default
    const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : (data.date ? String(data.date) : new Date().toISOString().slice(0, 10));
    return { ...data, topics: data.topics || [], cover: data.cover || '/images/site/shutters-hero.webp', keywords: data.keywords || [], category: data.category || '', excerpt: data.excerpt || '', date, slug, html, toc, minutes: Math.max(1, pyRound(words / 225)) };
  });
  arts.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || b.date.localeCompare(a.date));
  arts.forEach((a, k) => { a.related = [1, 2, 3].map((n) => arts[(k + n) % arts.length]); });
  return { arts, topics };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function (eleventyConfig) {
  eleventyConfig.setNunjucksEnvironmentOptions({ autoescape: true, throwOnUndefined: false });
  eleventyConfig.addPassthroughCopy({ 'public/images': 'images', 'public/data': 'data', 'public/admin': 'admin' });
  eleventyConfig.addWatchTarget(C);
  eleventyConfig.setServerOptions({ watch: [`${C}/**/*`] });

  eleventyConfig.addGlobalData('pages', loadPages);
  eleventyConfig.addGlobalData('g', () => readJson(`${C}/site/global.json`));
  eleventyConfig.addGlobalData('dealers', () => readJson(`${C}/dealers/dealers.json`).dealers);
  eleventyConfig.addGlobalData('faqSettings', FAQ_SETTINGS);
  eleventyConfig.addGlobalData('articles', () => loadArticles().arts);
  eleventyConfig.addGlobalData('blogTopics', () => loadArticles().topics);

  eleventyConfig.addFilter('md', md);
  eleventyConfig.addFilter('asset', (p) => String(p || '').replace(/^\/+/, ''));
  // Drops blank entries from a Tina list, so an empty chip never shows on the page
  eleventyConfig.addFilter('filled', (list) => (Array.isArray(list) ? list : []).filter((v) => String(v ?? '').trim()));
  eleventyConfig.addFilter('cardDate', (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; });
  eleventyConfig.addFilter('audKeys', (aud) => (aud || []).map((a) => (a === 'dealers' ? 'dealer' : 'home')).join(' '));

  eleventyConfig.addNunjucksGlobal('faqsFor', (page) => {
    const faqs = loadFaqs();
    if (page === 'faq') {
      return faqs.filter((f) => f.onFaqPage).sort((a, b) => (FAQ_TOPICS.indexOf(a.topic) - FAQ_TOPICS.indexOf(b.topic)) || (a.faqPageOrder ?? 999) - (b.faqPageOrder ?? 999));
    }
    return faqs.flatMap((f) => (f.pages || []).filter((p) => p.page === page).map((p) => ({ ...f, pos: p.position ?? 999 })))
      .sort((a, b) => a.pos - b.pos);
  });
  eleventyConfig.addNunjucksGlobal('faqGroups', () => {
    const faqs = loadFaqs().filter((f) => f.onFaqPage);
    let offset = 0;
    return FAQ_TOPICS.map((title) => {
      const items = faqs.filter((f) => f.topic === title).sort((a, b) => (a.faqPageOrder ?? 999) - (b.faqPageOrder ?? 999));
      const grp = { title, slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), items, offset };
      offset += items.length;
      return grp;
    }).filter((g) => g.items.length);
  });
  const plain = (html) => html.replace(/<[^>]+>/g, '');
  eleventyConfig.addNunjucksGlobal('faqJsonLd', (items) => JSON.stringify({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: plain(md(q.answer)) .replace(/&amp;/g, '&') } })),
  }));
  // homepage slideshow text, read by the hero script
  eleventyConfig.addNunjucksGlobal('heroCopy', (slides) => JSON.stringify((slides || []).map((s) => ({ a: s.line1, b: s.line2, sub: s.subtitle }))).replace(/</g, '\\u003c'));
  eleventyConfig.addNunjucksGlobal('topicName', (key) => (loadArticles().topics.find((t) => t.key === key) || { label: key }).label);
  eleventyConfig.addNunjucksGlobal('topicCount', (key) => loadArticles().arts.filter((a) => (a.topics || []).includes(key)).length);
  eleventyConfig.addNunjucksGlobal('articleJsonLd', (a) => {
    const topics = loadArticles().topics;
    return JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: a.description || a.excerpt,
      datePublished: a.date, image: 'https://www.onyxshutters.com/' + String(a.cover).replace(/^\/+/, ''),
      author: { '@type': 'Organization', name: 'Onyx Shutters' }, publisher: { '@type': 'Organization', name: 'Onyx Shutters' },
      mainEntityOfPage: 'https://www.onyxshutters.com/blog/shutter-shade-blog-1/' + a.slug,
      keywords: (a.keywords || []).join(', '), articleSection: (topics.find((t) => t.key === (a.topics || [])[0]) || {}).label,
    });
  });

  return { dir: { input: 'src', output: '_site', includes: '_includes' }, templateFormats: ['njk'], htmlTemplateEngine: 'njk' };
}
