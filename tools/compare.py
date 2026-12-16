"""Compare the built site with the static reference, page by page, as parsed DOM."""
import sys, re, json, difflib, glob, os
from bs4 import BeautifulSoup, NavigableString, Comment, Doctype, Tag

REF, NEW = sys.argv[1], sys.argv[2]
SHOW = int(sys.argv[3]) if len(sys.argv) > 3 else 12
IDRX = re.compile(r'^(faq|sfaq|ifaq|dfaq|q)-(panel|trigger)-[\w-]+$')


def canon_json(t):
    try:
        return json.dumps(json.loads(t), sort_keys=True, ensure_ascii=False)
    except Exception:
        return t


def tokens(path):
    s = BeautifulSoup(open(path, encoding='utf-8').read(), 'html.parser')
    out = []

    def walk(el, depth):
        for ch in el.children:
            if isinstance(ch, (Comment, Doctype)):
                continue
            if isinstance(ch, NavigableString):
                t = re.sub(r'\s+', ' ', str(ch)).strip()
                if t:
                    if el.name == 'script':
                        if el.get('type') == 'application/ld+json':
                            t = canon_json(str(ch).strip())
                        else:
                            t = re.sub(r'window\.ONYX_DEALERS = (\[.*?\]);', lambda m: 'DEALERS=' + canon_json(m.group(1)), str(ch), flags=re.S)
                            t = re.sub(r'\s+', ' ', t).strip()
                    out.append('  ' * depth + 'T ' + t)
                continue
            attrs = []
            for k in sorted(ch.attrs):
                v = ch.attrs[k]
                if isinstance(v, list): v = ' '.join(v)
                if k in ('id', 'aria-controls', 'aria-labelledby') and IDRX.match(v):
                    v = 'FAQID'
                attrs.append(f'{k}="{v}"')
            out.append('  ' * depth + f'<{ch.name} ' + ' '.join(attrs) + '>')
            walk(ch, depth + 1)
    walk(s, 0)
    return out


files = [os.path.relpath(p, REF) for p in glob.glob(f'{REF}/*.html') + glob.glob(f'{REF}/blog/*/*.html')]
bad = 0
for f in sorted(files):
    n = f'{NEW}/{f}'
    if not os.path.exists(n):
        print('MISSING', f); bad += 1; continue
    a, b = tokens(f'{REF}/{f}'), tokens(n)
    if a == b:
        print('same   ', f)
        continue
    bad += 1
    d = [l for l in difflib.unified_diff(a, b, lineterm='', n=0) if not l.startswith(('---', '+++', '@@'))]
    print(f'DIFF    {f}  ({len(d)} lines)')
    for l in d[:SHOW]:
        print('   ', l[:260])
for j in ('data/dealers.json',):
    same = json.load(open(f'{REF}/{j}')) == json.load(open(f'{NEW}/{j}'))
    print('same   ' if same else 'DIFF    ', j)
print('files with differences:', bad)
