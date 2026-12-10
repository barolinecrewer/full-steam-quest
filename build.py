"""Builds docs/index.html (standalone) from game.html (the artifact body)."""
import sys
BASE=sys.argv[1] if len(sys.argv)>1 else 'https://nicholaskmurphy.github.io/full-steam-quest/'

# Anonymous play counts. This is the one switch: change 'provider' and rebuild.
#   'none'       send nothing (default)
#   'plausible'  cookie-free page views plus the game's four events (game_start, question_answered, delivery_complete, train_switched)
#   'cloudflare' cookie-free page views only (Cloudflare Web Analytics has no custom events)
# Neither option sets cookies or collects names, emails or anything a player types. Browsers that send
# Do Not Track or Global Privacy Control load no analytics script at all.
ANALYTICS={
    'provider':'none',
    'plausible_domain':'nicholaskmurphy.github.io',          # the site name registered in Plausible
    'plausible_src':'https://plausible.io/js/script.js',     # or the per-site script URL Plausible gives you
    'cloudflare_token':'',                                   # the token from the Cloudflare Web Analytics snippet
}
assert ANALYTICS['provider'] in ('none','plausible','cloudflare'), ANALYTICS['provider']
import json as _json
def analytics_head():
    p=ANALYTICS['provider']
    if p=='none': return ''
    if p=='plausible':
        attrs={'data-domain':ANALYTICS['plausible_domain']}; src=ANALYTICS['plausible_src']
        stub='window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)};'
    else:
        assert ANALYTICS['cloudflare_token'], 'set cloudflare_token'
        attrs={'data-cf-beacon':_json.dumps({'token':ANALYTICS['cloudflare_token']})}; src='https://static.cloudflareinsights.com/beacon.min.js'; stub=''
    return ('<script>(function(){if(navigator.doNotTrack==="1"||navigator.globalPrivacyControl===true)return;'
            f'window.FSQ_ANALYTICS={_json.dumps({"provider":p})};{stub}'
            f'var s=document.createElement("script"),a={_json.dumps(attrs)};s.defer=true;s.src={_json.dumps(src)};'
            'for(var k in a)s.setAttribute(k,a[k]);document.head.appendChild(s);})();</script>\n')
PRIVACY_OFF='No accounts, no ads, no chat, no cookies, and the game sends nothing anywhere. It never asks for a name, an email or a birthday. Fonts and the 3D library are served from this site, with no third-party trackers. Progress saves in the browser on the device being used, so clearing site data resets it.'
PRIVACY_ON='No accounts, no ads, no chat and no cookies. It never asks for a name, an email or a birthday. The site keeps anonymous totals only, such as how many games were started and how many deliveries were made, with nothing that identifies a player or a device. Browsers set to Do Not Track or Global Privacy Control are not counted at all. Progress saves in the browser on the device being used, so clearing site data resets it.'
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
{analytics_head()}<style>:root{{box-sizing:border-box}}body{{margin:0;padding:0}}img{{max-width:100%}}[hidden]:not([hidden=until-found i]){{display:none!important}}</style>
</head><body>
'''
for a,b in [('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&display=swap">','<link rel="stylesheet" href="fonts.css">'),('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>','<script src="three.min.js"></script>')]:
    assert a in g, a
    g=g.replace(a,b,1)
import re
g,n=re.subn(r'<p id="siteLink">.*?</p>','<p><a href="parents.html" style="color:var(--amber)">For grown-ups: how it works and what the settings do</a></p>',g,count=1)
assert n==1
open('docs/index.html','w',encoding='utf8').write(head+g+'\n</body></html>\n')
# The grown-ups page is hand-written in docs/parents.html. Only its privacy paragraph follows the ANALYTICS switch.
pp=open('docs/parents.html',encoding='utf8').read()
pp,n=re.subn(r'(<p id="privacy">).*?(</p>)',lambda m:m.group(1)+(PRIVACY_OFF if ANALYTICS['provider']=='none' else PRIVACY_ON)+m.group(2),pp,count=1,flags=re.S)
assert n==1
open('docs/parents.html','w',encoding='utf8').write(pp)
print('built',len(head+g),'analytics:',ANALYTICS['provider'])
