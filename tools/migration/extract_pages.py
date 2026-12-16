"""Turn the static Onyx pages into Eleventy templates plus TinaCMS content.

For each page, every piece of visible copy and every <img> becomes a field in
content/pages/<page>.json, and the page becomes src/<page>.njk with
placeholders. The shared header and footer go to content/site/global.json.
FAQ lists, the blog index cards and the dealer list are rendered from their
own collections, so they are left as include points here.
"""
import json, re, sys, os, html as H
from bs4 import BeautifulSoup, NavigableString, Comment, Doctype, Tag

REF, OUT = sys.argv[1], sys.argv[2]
PAGES = ['index', 'shutters', 'shades', 'outdoor-shades', 'window-treatment-dealers', 'dealer-locator',
         'contact-us', 'dealer-login', 'privacy-policy', 'faq', 'blog']
INLINE = {'a', 'strong', 'b', 'em', 'i', 'br', 'span', 'sup', 'sub', 'small', 'abbr', 'code', 'mark', 'time', 'u', 's', 'wbr'}
SKIP = {'script', 'style', 'svg', 'noscript', 'template', 'canvas', 'iframe', 'video', 'audio', 'math', 'textarea'}
TAGNAME = {'h1': 'Heading', 'h2': 'Heading', 'h3': 'Subheading', 'h4': 'Subheading', 'h5': 'Subheading', 'h6': 'Subheading',
           'p': 'Text', 'li': 'List item', 'a': 'Link text', 'button': 'Button text', 'label': 'Field label',
           'option': 'Dropdown option', 'dt': 'Term', 'dd': 'Detail', 'summary': 'Toggle text', 'figcaption': 'Caption',
           'th': 'Table heading', 'td': 'Table cell', 'legend': 'Group label', 'blockquote': 'Quote', 'caption': 'Table caption'}
os.makedirs(f'{OUT}/src/_includes', exist_ok=True)
os.makedirs(f'{OUT}/content/pages', exist_ok=True)
os.makedirs(f'{OUT}/content/site', exist_ok=True)
schema = {}


def md_escape(t):
    return re.sub(r'([\\`*_\[\]<>])', r'\\\1', t)


def to_md(el):
    """Inline HTML -> inline Markdown. Returns None if the markup has anything Markdown can't carry."""
    out = []
    for ch in el.children:
        if isinstance(ch, Comment):
            return None
        if isinstance(ch, NavigableString):
            out.append(md_escape(str(ch)))
        elif ch.name == 'br' and not ch.attrs:
            out.append('<br>')
        elif ch.name in ('strong', 'b') and not ch.attrs:
            m = to_md(ch)
            if m is None or not m.strip() or m != m.strip(): return None
            out.append('**' + m + '**')
        elif ch.name in ('em', 'i') and not ch.attrs:
            m = to_md(ch)
            if m is None or not m.strip() or m != m.strip(): return None
            out.append('_' + m + '_')
        elif ch.name == 'a' and set(ch.attrs) == {'href'} and ' ' not in ch['href'] and '(' not in ch['href'] and ')' not in ch['href']:
            m = to_md(ch)
            if m is None or not m.strip(): return None
            out.append('[' + m + '](' + ch['href'] + ')')
        else:
            return None
    return ''.join(out)


def is_pure(el):
    for d in el.descendants:
        if isinstance(d, Tag) and d.name not in INLINE:
            return False
    return True


def label_for(tag, text):
    t = re.sub(r'\s+', ' ', text).strip()
    t = (t[:48] + '...') if len(t) > 50 else t
    return f'{TAGNAME.get(tag, "Text")}: {t}'


class Page:
    def __init__(self, name):
        self.name = name
        self.data = {}
        self.fields = {}   # group -> list of (name, type, label)
        self.glabel = {}
        self.counters = {}

    def group_of(self, el):
        p = el
        while p is not None and isinstance(p, Tag):
            if p.name in ('section', 'dialog', 'aside', 'article', 'header', 'footer', 'nav') or (p.name == 'div' and p.get('id')):
                gid = p.get('id') or p.get('aria-labelledby')
                if gid:
                    return self.mkgroup(gid, p)
            if p.name in ('main', 'body', 'head'):
                return self.mkgroup(p.name, p)
            p = p.parent
        return self.mkgroup('body', None)

    def mkgroup(self, gid, el):
        key = re.sub(r'[^a-zA-Z0-9]+', '_', gid).strip('_').lower() or 'g'
        if key[0].isdigit(): key = 'g_' + key
        if key not in self.data:
            self.data[key] = {}
            self.fields[key] = []
            lab = None
            if el is not None:
                h = el.find(['h1', 'h2', 'h3'])
                if h and h.get_text(strip=True):
                    lab = re.sub(r'\s+', ' ', h.get_text(' ', strip=True))[:60]
            self.glabel[key] = lab or {'main': 'Page', 'head': 'Search and sharing', 'body': 'Other'}.get(key, gid.replace('-', ' ').capitalize())
        return key

    def add(self, group, kind, value, label):
        n = self.counters.get(group, 0) + 1
        self.counters[group] = n
        fname = f'f{n}'
        self.data[group][fname] = value
        self.fields[group].append((fname, kind, label))
        return f'c.{group}.{fname}'


def split_ws(s):
    m = re.match(r'^(\s*)(.*?)(\s*)$', s, re.S)
    return m.group(1), m.group(2), m.group(3)


def process_body(soup, pg, root_el, skip_els):
    def walk(el):
        if not isinstance(el, Tag) or el.name in SKIP or el in skip_els:
            return
        if el.get('data-tina') == 'skip':
            return
        # images
        if el.name == 'img':
            src = el.get('src', '')
            if src.startswith('images/') or src.startswith('../../images/'):
                path = '/' + src.split('images/', 1)[0].replace('../', '') + 'images/' + src.split('images/', 1)[1]
                g = pg.group_of(el)
                ref = pg.add(g, 'image', path, 'Image: ' + src.split('/')[-1])
                el['src'] = '{{ root }}{{ ' + ref + ' | asset }}'
                if el.has_attr('alt') and el['alt'].strip():
                    ref2 = pg.add(g, 'string', el['alt'], 'Image description: ' + el['alt'][:40])
                    el['alt'] = '{{ ' + ref2 + ' }}'
            return
        if el.name in ('input', 'textarea') and el.get('placeholder', '').strip():
            g = pg.group_of(el)
            ref = pg.add(g, 'string', el['placeholder'], 'Placeholder: ' + el['placeholder'][:40])
            el['placeholder'] = '{{ ' + ref + ' }}'
        text = el.get_text()
        link_row = len(el.find_all('a')) >= 1 and not any(isinstance(c, NavigableString) and c.strip() for c in el.children)
        if el.name not in INLINE and is_pure(el) and text.strip() and not link_row:
            lead, core, trail = split_ws(el.decode_contents())
            inner = BeautifulSoup(core, 'html.parser')
            m = to_md(inner)
            g = pg.group_of(el)
            if m is not None:
                ref = pg.add(g, 'md', m, label_for(el.name, text))
                ph = '{{ ' + ref + ' | md | safe }}'
            else:
                ref = pg.add(g, 'html', core, label_for(el.name, text))
                ph = '{{ ' + ref + ' | safe }}'
            el.clear()
            el.append(NavigableString(lead + ph + trail))
            return
        for ch in list(el.children):
            if isinstance(ch, NavigableString) and not isinstance(ch, (Comment, Doctype)):
                if ch.strip() and el.name not in SKIP and '{%' not in ch and '{{' not in ch:
                    lead, core, trail = split_ws(str(ch))
                    g = pg.group_of(el)
                    ref = pg.add(g, 'string', core, label_for(el.name if el.name in TAGNAME else 'span', core))
                    ch.replace_with(NavigableString(lead + '{{ ' + ref + ' }}' + trail))
            elif isinstance(ch, Tag) and ch.name in INLINE and is_pure(ch) and ch.get_text().strip():
                # an inline element among block siblings: edit its contents in place
                lead, core, trail = split_ws(ch.decode_contents())
                inner = BeautifulSoup(core, 'html.parser')
                m = to_md(inner)
                g = pg.group_of(ch)
                if m is not None:
                    ref = pg.add(g, 'md', m, label_for(ch.name, ch.get_text()))
                    ph = '{{ ' + ref + ' | md | safe }}'
                else:
                    ref = pg.add(g, 'html', core, label_for(ch.name, ch.get_text()))
                    ph = '{{ ' + ref + ' | safe }}'
                ch.clear()
                ch.append(NavigableString(lead + ph + trail))
            else:
                walk(ch)
    walk(root_el)


def raw_scripts(soup):
    for t in soup.find_all(['script', 'style']):
        if t.get('data-gen'):
            continue
        if t.string and t.string.strip():
            t.string.replace_with(NavigableString('{% raw %}' + str(t.string) + '{% endraw %}'))


def head_fields(soup, pg):
    g = pg.mkgroup('head', None)
    t = soup.head.find('title')
    if t:
        ref = pg.add(g, 'string', t.get_text(), 'Browser tab and search title')
        t.string = '{{ ' + ref + ' }}'
    for sel, lab in (({'name': 'description'}, 'Search description'), ({'property': 'og:title'}, 'Sharing title'),
                     ({'property': 'og:description'}, 'Sharing description')):
        m = soup.head.find('meta', attrs=sel)
        if m and m.get('content'):
            ref = pg.add(g, 'string', m['content'], lab)
            m['content'] = '{{ ' + ref + ' }}'


def nav_partial(soup, which):
    el = soup.find(which)
    return el


def mark_hrefs(el):
    """Header/footer partial: root prefix and aria-current from page data."""
    for a in el.find_all(href=True):
        h = a['href']
        if a.has_attr('aria-current'):
            del a['aria-current']
        key = h
        if h == '#why-onyx':
            key = 'index.html#why-onyx'
        if not re.match(r'^(https?:|mailto:|tel:|#|/)', h) or h == '#why-onyx':
            a['href'] = ('{{ "#why-onyx" if home else root + "index.html#why-onyx" }}' if key == 'index.html#why-onyx'
                         else '{{ root }}' + h)
        a['data-navkey'] = key
    for i in el.find_all('img', src=True):
        if not re.match(r'^(https?:|data:|/|\{\{)', i['src']):
            i['src'] = '{{ root }}' + i['src']


def finalize_partial(s, var):
    # aria-current per page (navh for the header, navf for the footer); data-navkey is only a marker
    return re.sub(r' data-navkey="([^"]*)"',
                  lambda m: '{% if ' + var + '["' + m.group(1) + '"] %} aria-current="{{ ' + var + '["' + m.group(1) + '"] }}"{% endif %}', s)


def nav_current(el):
    d = {}
    for a in el.find_all(attrs={'aria-current': True}):
        h = a.get('href', '')
        h = h.replace('../../', '')
        if h == '#why-onyx': h = 'index.html#why-onyx'
        d[h] = a['aria-current']
    return d


# ---------- shared header/footer from shutters.html (index differs only in #why-onyx) ----------
site = Page('global')
ref_soup = BeautifulSoup(open(f'{REF}/shutters.html', encoding='utf-8').read(), 'html.parser')
for which in ('header', 'footer'):
    el = ref_soup.find(which)
    for a in el.find_all(attrs={'aria-current': True}): del a['aria-current']
    process_body(ref_soup, site, el, set())
    mark_hrefs(el)
    s = finalize_partial(str(el), 'navh' if which == 'header' else 'navf').replace('{{ c.', '{{ g.')
    open(f'{OUT}/src/_includes/{which}.njk', 'w', encoding='utf-8').write(s + '\n')
site.data['blog'] = {'backToBlog': 'Back to blog', 'onThisPage': 'On this page', 'minRead': 'min read',
                     'topicsLabel': 'Topics:', 'keepReading': 'Keep reading', 'readArticle': 'Read article', 'allTopics': 'All'}
site.fields['blog'] = [(k, 'string', l) for k, l in (('backToBlog', 'Back link'), ('onThisPage', 'Contents heading'),
                       ('minRead', 'Reading time label'), ('topicsLabel', 'Topics label'), ('keepReading', 'More articles heading'),
                       ('readArticle', 'Read article link'), ('allTopics', 'All topics filter'))]
site.glabel['blog'] = 'Blog labels'
json.dump(site.data, open(f'{OUT}/content/site/global.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
schema['global'] = {'groups': {k: {'label': site.glabel[k], 'fields': v} for k, v in site.fields.items()}}

# ---------- pages ----------
report = {}
for name in PAGES:
    soup = BeautifulSoup(open(f'{REF}/{name}.html', encoding='utf-8').read(), 'html.parser')
    pg = Page(name)
    hdr, ftr = soup.find('header', class_='site-header'), soup.find('footer', class_='site-footer')
    navh, navf = nav_current(hdr), nav_current(ftr)
    hdr.replace_with(NavigableString('{% include "header.njk" %}'))
    ftr.replace_with(NavigableString('{% include "footer.njk" %}'))
    skip = set()
    # FAQ lists come from the FAQ collection
    for lst in soup.select('.faq-list'):
        lst.clear()
        lst.append(NavigableString('\n{% set faqItems = faqsFor("' + name + '") %}{% include "faq-items.njk" %}\n      '))
        skip.add(lst)
    for sc in soup.find_all('script', type='application/ld+json'):
        if '"FAQPage"' in (sc.string or ''):
            sc.string.replace_with(NavigableString('{{ faqJsonLd(faqsFor("' + name + '")) | safe }}'))
            sc['data-gen'] = 'faq'
    if name == 'faq':
        main = soup.find('main')
        for grp in main.select('section.fq-group'):
            grp.decompose()
        cnt = main.find('p', class_='fq-count')
        cnt.insert_after(NavigableString('\n{% include "faq-groups.njk" %}'))
    if name == 'blog':
        grid = soup.select_one('.guides-page .insights-grid') or soup.select_one('.insights-grid')
        grid.clear()
        grid.append(NavigableString('\n{% include "blog-cards.njk" %}    '))
        skip.add(grid)
        filt = soup.select_one('.bl-filters')
        filt.clear()
        filt.append(NavigableString('{% include "blog-filters.njk" %}'))
        skip.add(filt)
    head_fields(soup, pg)
    process_body(soup, pg, soup.body, skip)
    raw_scripts(soup)
    s = str(soup).replace(' data-gen="faq"', '')
    if name == 'dealer-locator':
        s, n = re.subn(r'window\.ONYX_DEALERS = \[.*?\];', '{% endraw %}window.ONYX_DEALERS = {{ dealers | dump | safe }};{% raw %}', s, count=1, flags=re.S)
        assert n == 1
    fm = {'permalink': f'{name}.html', 'navh': navh, 'navf': navf, 'home': name == 'index', 'root': '', 'pageKey': name}
    s = s.replace('<meta charset="utf-8"/>', '<meta charset="UTF-8">')
    s = '---json\n' + json.dumps(fm) + '\n---\n{% set c = pages["' + name + '"] %}' + s
    open(f'{OUT}/src/{name}.njk', 'w', encoding='utf-8').write(s)
    json.dump(pg.data, open(f'{OUT}/content/pages/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    schema[name] = {'groups': {k: {'label': pg.glabel[k], 'fields': v} for k, v in pg.fields.items()}}
    report[name] = sum(len(v) for v in pg.fields.values())
json.dump(schema, open(f'{OUT}/tools/page-schema.json', 'w'), ensure_ascii=False, indent=1)
print(report, 'global', sum(len(v) for v in site.fields.values()))
