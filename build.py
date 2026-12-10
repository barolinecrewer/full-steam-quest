"""Builds docs/index.html (standalone) from game.html (the artifact body)."""
import sys
BASE=sys.argv[1] if len(sys.argv)>1 else 'https://nicholaskmurphy.github.io/full-steam-quest/'
g=open('game.html',encoding='utf8').read()
for drop in ['<meta charset="utf-8">\n','<title>Full Steam Quest</title>\n','<meta name="claude:viewport-fit-sides" content="cover">\n']:
    assert drop in g, drop
    g=g.replace(drop,'',1)
import re as _re
g,_n=_re.subn(r'<meta name="claude:search" content="[^"]*">\n','',g,count=1); assert _n==1
DESC='Drive a 3D steam train, answer a question to load your freight, and deliver it to earn upgrades. A free learning game for ages 8 to 10 with real railroad signals and whistle codes, and adjustable focus settings. No ads, no accounts.'
head=f'''<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Full Steam Quest: a 3D train learning game for kids</title>
<meta name="description" content="{DESC}">
<link rel="canonical" href="{BASE}">
<meta name="theme-color" content="#0d0f10">
<meta property="og:type" content="website">
<meta property="og:title" content="Full Steam Quest">
<meta property="og:description" content="{DESC}">
<meta property="og:url" content="{BASE}">
<meta property="og:image" content="{BASE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E%F0%9F%9A%82%3C/text%3E%3C/svg%3E">
<style>:root{{box-sizing:border-box}}body{{margin:0;padding:0}}img{{max-width:100%}}[hidden]:not([hidden=until-found i]){{display:none!important}}</style>
</head><body>
'''
for a,b in [('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&display=swap">','<link rel="stylesheet" href="fonts.css">'),('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>','<script src="three.min.js"></script>')]:
    assert a in g, a
    g=g.replace(a,b,1)
import re
g,n=re.subn(r'<p id="siteLink">.*?</p>','<p><a href="parents.html" style="color:var(--amber)">For grown-ups: how it works and what the settings do</a></p>',g,count=1)
assert n==1
open('docs/index.html','w',encoding='utf8').write(head+g+'\n</body></html>\n')
print('built',len(head+g))
