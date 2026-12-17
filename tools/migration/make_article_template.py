"""Build src/_includes/article.njk and src/blog-articles.njk from one static article."""
import re, sys, json
from bs4 import BeautifulSoup, NavigableString

REF, OUT = sys.argv[1], sys.argv[2]
f = f'{REF}/blog/shutter-shade-blog-1/motorized-shades-vs-manual-shades-14.html'
soup = BeautifulSoup(open(f, encoding='utf-8').read(), 'html.parser')
soup.find('header', class_='site-header').replace_with(NavigableString('{% include "header.njk" %}'))
soup.find('footer', class_='site-footer').replace_with(NavigableString('{% include "footer.njk" %}'))
soup.head.find('title').string = '{{ a.seoTitle }}'
soup.head.find('meta', attrs={'name': 'description'})['content'] = '{{ a.description }}'
soup.head.find('link', rel='canonical')['href'] = 'https://www.onyxshutters.com/blog/shutter-shade-blog-1/{{ a.slug }}'
soup.head.find('meta', attrs={'property': 'og:title'})['content'] = '{{ a.seoTitle }}'
ld = soup.head.find('script', type='application/ld+json')
ld['data-gen'] = '1'
ld.string = '{{ articleJsonLd(a) | safe }}'
for t in soup.find_all(['script', 'style']):
    if t.get('data-gen'):
        continue
    if t.string and t.string.strip():
        t.string.replace_with(NavigableString('{% raw %}' + str(t.string) + '{% endraw %}'))
main = soup.find('main')
main.replace_with(NavigableString('@@MAIN@@'))
s = str(soup).replace(' data-gen="1"', '').replace('<meta charset="utf-8"/>', '<meta charset="UTF-8">')
MAIN = open(f'{OUT}/tools/article-main.njk', encoding='utf-8').read()
s = s.replace('@@MAIN@@', MAIN.rstrip('\n'))
open(f'{OUT}/src/_includes/article.njk', 'w', encoding='utf-8').write(s)
print('ok', len(s))
