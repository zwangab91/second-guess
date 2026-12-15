#!/usr/bin/env python3
"""Builds the single-file game.
  site/index.html         the public website: a complete document, ready for any static host
  dist/second-guess.html  the page as a Claude artifact (no <html>/<head>/<body>; the host adds those)
  dist/preview.html       the artifact page inside a stand-in host skeleton, fonts loaded from
                          node_modules so it renders offline for local checks

The website's link-preview tags need its public address: LIVE_URL below, or SITE_URL in the
environment to override it (set SITE_URL= to leave the tags out).

Demand counts are off until ANALYTICS below (or ANALYTICS in the environment) is set: either
abacus:<namespace> (no account needed) or a GoatCounter site code / count URL. Only the website
build gets a counter; the Claude artifact never does. No cookies; see "Measuring demand" in README.md.
"""
import json, os, pathlib, re, sys

LIVE_URL = 'https://second-guess.onrender.com'
ANALYTICS = 'abacus:second-guess'   # the one switch for demand counts: '' = off. On since 15 Dec 2026 (owner's OK). See "Measuring demand" in README.md.


def analytics_tags(value, host):
    """The counter setup for the website build, or '' when analytics are off.
    value: 'abacus:<namespace>'          anonymous public counters at abacus.jasoncameron.dev (no account)
           '<code>'                      a GoatCounter site code (https://<code>.goatcounter.com)
           'https://host/count'          a self-hosted, GoatCounter-compatible count endpoint
    host:  the live site's host name; abacus counts are sent only from there, so previews don't count."""
    value = (value or '').strip()
    if not value:
        return ''
    m = re.fullmatch(r'abacus:([a-z0-9][a-z0-9-]{2,40})', value)
    if m:
        cfg = {'kind': 'abacus', 'ns': m.group(1), 'host': host}
        return '<script>window.SG_ANALYTICS=%s</script>\n' % json.dumps(cfg, separators=(',', ':'))
    if re.fullmatch(r'[a-z0-9][a-z0-9-]{1,48}', value):
        endpoint = 'https://%s.goatcounter.com/count' % value
    elif re.fullmatch(r'https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._/-]*)?', value):
        endpoint = value
    else:
        sys.exit('ANALYTICS must be abacus:<namespace>, a GoatCounter site code, or an https count URL')
    origin = re.match(r'https://[^/]+', endpoint).group(0)
    script = 'https://gc.zgo.at/count.js' if endpoint.endswith('.goatcounter.com/count') else origin + '/count.js'
    return ('<script>window.SG_ANALYTICS={"kind":"gc"}</script>\n'
            '<script data-goatcounter="%s" async src="%s"></script>\n' % (endpoint, script))


root = pathlib.Path(__file__).parent
src = root / 'src'
dist = root / 'dist'
dist.mkdir(exist_ok=True)

head = (src / 'head.html').read_text()
body = (src / 'body.html').read_text()
engine = (src / 'engine.js').read_text()
ui = (src / 'ui.js').read_text()
for name, js in (('engine.js', engine), ('ui.js', ui)):
    if '</script' in js.lower():
        sys.exit(name + ' contains a closing script tag')

page = head + '\n' + body + '\n<script>\n' + engine + '\n</script>\n<script>\n' + ui + '\n</script>\n'
(dist / 'second-guess.html').write_text(page)

# ---- local preview: same content, host-like skeleton, offline fonts
SKELETON = ('<!doctype html><html><head><meta charset=utf8>'
            '<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
            '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
            'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>')
faces = []
nm = root / 'node_modules' / '@fontsource'
def face(family, pkg, file, weight):
    p = nm / pkg / 'files' / file
    if p.exists():
        faces.append("@font-face{font-family:'%s';font-weight:%s;font-style:normal;src:url('%s') format('woff2')}" % (family, weight, p.as_uri()))
face('Alfa Slab One', 'alfa-slab-one', 'alfa-slab-one-latin-400-normal.woff2', 400)
for w in (400, 500, 600, 700, 800):
    face('Figtree', 'figtree', 'figtree-latin-%d-normal.woff2' % w, w)
for w in (400, 500, 600):
    face('IBM Plex Mono', 'ibm-plex-mono', 'ibm-plex-mono-latin-%d-normal.woff2' % w, w)
local = re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<style>' + ''.join(faces) + '</style>', page)
(dist / 'preview.html').write_text(SKELETON + local + '</body></html>')

# ---- the public website: a complete document
RESET = (':root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
         'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}')
site_url = os.environ.get('SITE_URL', LIVE_URL).rstrip('/')
DESC = 'One question a day about chance. Guess, check your guess against evidence, guess again, then watch it run 10,000 times.'
ICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23FFD23F'/%3E"
        "%3Ccircle cx='32' cy='34' r='17' fill='%23E5402F'/%3E%3Ccircle cx='26' cy='27' r='4.5' fill='%23fff' fill-opacity='.6'/%3E%3C/svg%3E")
meta = ['<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
        '<meta name="description" content="%s">' % DESC,
        '<meta name="theme-color" content="#FFD23F" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#12173A" media="(prefers-color-scheme: dark)">',
        '<link rel="icon" href="%s">' % ICON,
        '<meta property="og:type" content="website">',
        '<meta property="og:title" content="Second Guess">',
        '<meta property="og:description" content="%s">' % DESC,
        '<meta name="twitter:card" content="summary_large_image">']
if site_url:
    meta += ['<link rel="canonical" href="%s/">' % site_url, '<meta property="og:url" content="%s/">' % site_url,
             '<meta property="og:image" content="%s/og.png">' % site_url, '<meta property="og:image:width" content="1200">',
             '<meta property="og:image:height" content="630">']
head_site = re.sub(r'<meta name="claude:[^>]*>\n?', '', head)
counter = analytics_tags(os.environ.get('ANALYTICS', ANALYTICS), re.sub(r'^https?://|/.*$', '', site_url))
doc = ('<!doctype html>\n<html lang="en">\n<head>\n' + '\n'.join(meta) + '\n<style>' + RESET + '</style>\n' + head_site + counter +
       '</head>\n<body>\n' + body + '\n<script>\n' + engine + '\n</script>\n<script>\n' + ui + '\n</script>\n</body>\n</html>\n')
site = root / 'site'
site.mkdir(exist_ok=True)
(site / 'index.html').write_text(doc)
print('built', len(page), 'bytes;', len(faces), 'local font faces for the preview; website at site/index.html' + (' for ' + site_url if site_url else '') + ('; analytics ON' if counter else '; analytics off'))
