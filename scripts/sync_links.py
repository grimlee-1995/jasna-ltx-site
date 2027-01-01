import json, csv, io, urllib.request, os
def fetch(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
    return urllib.request.urlopen(req,timeout=60).read()
links={}
try:
    q=json.loads(fetch('https://raw.githubusercontent.com/qun950303/jasna-ltx/main/data/movies.json'))
    for i in q['items']:
        if i.get('link'): links[i['code']]=i['link']
except Exception as e: print('qun fail',e)
try:
    text=fetch('https://raw.githubusercontent.com/liqman/ltx-catalogue/main/data/ltx_catalogue.csv').decode('utf-8-sig')
    for r in csv.DictReader(io.StringIO(text)):
        l=r.get('links') or ''
        if l.startswith('ed2k://'): links[r['code']]=l
        elif l and r['code'] not in links: links[r['code']]=l
except Exception as e: print('liq fail',e)
print('source links',len(links))
if len(links)<5000: raise SystemExit('source too small, abort')
# our codes: base + backfill shards
codes=set(); have=set()
base=json.load(open('data/movies.json'))
for i in base['items']:
    codes.add(i['code'])
    if i.get('link') or i.get('links'): have.add(i['code'])
for n in range(1,7):
    p=f'data/backfill-{n}.json'
    if os.path.exists(p):
        for i in json.load(open(p))['items']: codes.add(i['code'])
new={c:l for c,l in links.items() if c in codes and c not in have}
print('merged links',len(new))
sorted_codes=sorted(new)
for idx in range(4):
    chunk={c:new[c] for c in sorted_codes[idx::4]}
    json.dump(chunk,open(f'data/links-{idx+1}.json','w'),ensure_ascii=False,separators=(',',':'))
