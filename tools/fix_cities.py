"""One-time cleanup of public/data/cities.js.

- Repairs garbled accents (la caã±ada -> la cañada).
- Moves San Francisco's point to downtown. The Census point includes the
  Farallon Islands, so it sat about 30 miles out in the ocean,
  and was filed under Marin County.
- Adds a display name (4th value) for the search suggestions.
- Keys drop accents and periods, so "St Helena" and "La Canada" match.
- Adds short names for places listed with a second name in parentheses,
  like "San Buenaventura (Ventura)" -> "Ventura".
"""
import json, re, sys, unicodedata

SRC = sys.argv[1] if len(sys.argv) > 1 else 'public/data/cities.js'
s = open(SRC, encoding='utf-8').read()
i = s.index('window.ONYX_CITIES=') + len('window.ONYX_CITIES=')
header, data = s[:i], json.loads(s[i:].rstrip().rstrip(';'))

GARBLED = {'ã±': 'ñ', 'ã©': 'é', 'ã¡': 'á', 'ã³': 'ó', 'ã­': 'í', 'ãº': 'ú', 'ã¼': 'ü'}
# [lat, lng, county index]. San Francisco's Census point also pointed at Marin County.
FIX_POINTS = {'san francisco|CA': [37.7749, -122.4194, 239]}
SMALL = {'by', 'the', 'of', 'de', 'del', 'la', 'las', 'los', 'el'}

def norm(t):
    t = unicodedata.normalize('NFKD', t)
    t = ''.join(ch for ch in t if not unicodedata.combining(ch))
    return re.sub(r'\s+', ' ', t.replace('.', '')).strip()

def title(t):
    words = re.split(r'(\s+|-)', t)
    out = []
    for k, w in enumerate(words):
        if not w.strip() or w == '-':
            out.append(w); continue
        inner = k > 0 and words[k - 1] == '-' and w in SMALL
        if inner:
            out.append(w)
        elif w.startswith('mc') and len(w) > 2:
            out.append('Mc' + w[2:3].upper() + w[3:])
        elif w.startswith('('):
            out.append('(' + w[1:2].upper() + w[2:])
        else:
            out.append(w[:1].upper() + w[1:])
    return ''.join(out)

clean = {}
def add(name, st, v, display, hidden=False):
    key = norm(name) + '|' + st
    if key not in clean:
        # A 5th value of 1 means: searchable, but left out of suggestions (it repeats another entry).
        clean[key] = [v[0], v[1], v[2], display] + ([1] if hidden else [])

for k, v in data.items():
    v = list(v[:3])
    for a, b in GARBLED.items():
        k = k.replace(a, b)
    if k in FIX_POINTS:
        v[0:3] = FIX_POINTS[k]
    name, st = k.rsplit('|', 1)
    m = re.match(r'^(.*?)\s*\((.*)\)$', name)
    if m:
        full, short = m.group(1), m.group(2)
        add(short, st, v, title(short))
        add(full, st, v, title(short), hidden=True)
    else:
        add(name, st, v, title(name))

header = header.replace('[lat, lng, county index into ONYX_ZIP_COUNTIES]',
                        '[lat, lng, county index into ONYX_ZIP_COUNTIES, display name]')
if 'display name' not in header:
    header = header.replace('*/', '[4th value: display name] */', 1)
open(SRC, 'w', encoding='utf-8').write(header + json.dumps(clean, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(data), '->', len(clean))
