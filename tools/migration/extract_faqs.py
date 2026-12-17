"""Collect every FAQ on the site into content/faqs/*.json (one file per question)."""
import json, re, sys, os
from bs4 import BeautifulSoup, NavigableString, Tag

REF, OUT = sys.argv[1], sys.argv[2]
os.makedirs(f'{OUT}/content/faqs', exist_ok=True)


def md_escape(t):
    return re.sub(r'([\\`*_\[\]<>])', r'\\\1', t)


def to_md(el):
    out = []
    for ch in el.children:
        if isinstance(ch, NavigableString):
            out.append(md_escape(str(ch)))
        elif ch.name == 'a' and set(ch.attrs) == {'href'}:
            out.append('[' + to_md(ch) + '](' + ch['href'] + ')')
        elif ch.name in ('strong', 'b') and not ch.attrs:
            out.append('**' + to_md(ch) + '**')
        elif ch.name in ('em', 'i') and not ch.attrs:
            out.append('_' + to_md(ch) + '_')
        elif ch.name == 'button' and ch.get('data-open'):
            # rendered back as a button that opens the dealer form (see the md filter)
            out.append('[' + to_md(ch) + '](#open-' + ch['data-open'] + ')')
        else:
            raise ValueError('unsupported markup in FAQ answer: ' + str(ch))
    return ''.join(out)


def items(page):
    s = BeautifulSoup(open(f'{REF}/{page}.html', encoding='utf-8').read(), 'html.parser')
    res = []
    for it in s.select('.faq-item'):
        q = it.select_one('.faq-trigger span').get_text()
        a = to_md(it.select_one('.faq-answer'))
        grp = it.find_parent('section', class_='fq-group')
        topic = grp.find('h2').get_text() if grp else None
        res.append({'question': q, 'answer': a, 'aud': it.get('data-aud'), 'topic': topic})
    return res


entries = []   # dicts with question, answer, audience, topic, faqPage, pages


def find(q, a, page):
    # links to the current page render as plain #anchors (see the md filter), so they count as equal
    for e in entries:
        if e['question'] == q and e['answer'].replace('](' + page + '.html#', '](#') == a:
            return e
    return None


for n, it in enumerate(items('faq'), 1):
    aud = it['aud'].split()
    entries.append({'question': it['question'], 'answer': it['answer'],
                    'audience': [{'home': 'homeowners', 'dealer': 'dealers'}[x] for x in aud],
                    'topic': it['topic'], 'onFaqPage': True, 'faqPageOrder': n, 'pages': []})

for page in ('index', 'shutters', 'shades', 'window-treatment-dealers'):
    for pos, it in enumerate(items(page), 1):
        e = find(it['question'], it['answer'], page)
        if not e:
            # a page-specific wording of a question: keep it as its own entry, off the FAQ page
            twin = next((x for x in entries if x['question'] == it['question']), None)
            e = {'question': it['question'], 'answer': it['answer'],
                 'audience': twin['audience'] if twin else ['homeowners'],
                 'topic': twin['topic'] if twin else 'Buying and Pricing', 'onFaqPage': False, 'faqPageOrder': None, 'pages': []}
            entries.append(e)
        e['pages'].append({'page': page, 'position': pos})


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower().replace('’', '')).strip('-')[:60]


used = set()
for e in entries:
    s = slug(e['question'])
    base, k = s, 2
    while s in used:
        s = f'{base}-{k}'; k += 1
    used.add(s)
    json.dump(e, open(f'{OUT}/content/faqs/{s}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(len(entries), 'faq entries;', sum(1 for e in entries if not e['onFaqPage']), 'page-only variants')
for e in entries:
    if not e['onFaqPage']:
        print('  variant:', e['question'], [p['page'] for p in e['pages']])
