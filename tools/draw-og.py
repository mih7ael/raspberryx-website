# Makes the preview pictures for Discord and social media. Needs: pip install playwright pillow
from pathlib import Path
from playwright.sync_api import sync_playwright
S = Path(__file__).resolve().parent.parent / 'src' / 'static'
def html(scene, logo, text, h):
    return f'''<style>@font-face{{font-family:S;font-weight:600;src:url("{(S/'fonts/outfit-latin.woff2').as_uri()}")}}
body{{margin:0;width:1200px;height:630px;overflow:hidden;background:radial-gradient(75% 85% at 100% 0,#2c0510,transparent 72%),#020102;color:#f4f0f1;font:600 62px/1.1 S;letter-spacing:-.02em;text-align:center;position:relative}}
.s{{position:absolute;left:0;width:1200px;z-index:-1;{scene[1]}}}.l{{height:{h}px;margin:{96 if h > 60 else 130}px auto 44px;display:block}}</style>
<img class=s src="{(S/'img'/scene[0]).as_uri()}"><img class=l src="{(S/'img'/logo).as_uri()}">{text}'''
hills = ('hills.svg', 'bottom:-150px'); beams = ('beams.svg', 'top:-60px;opacity:.75')
cards = {'home': (hills, 'logo-x.svg', 'A clean Windows 11<br>and a library for your games', 58),
  'os': (hills, 'logo-os.svg', 'A clean Windows 11.<br>Made for gaming.', 150), 'launcher': (beams, 'logo-launcher.svg', 'All your games<br>in one library', 150),
  'docs': (hills, 'logo-os.svg', 'Docs: guides and<br>every change', 150)}
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport=dict(width=1200, height=630)); t = S / 'og.html'
    for n, c in cards.items():
        t.write_text(html(*c)); g.goto(t.as_uri()); g.wait_for_timeout(300); g.screenshot(path=str(S / f'img/og-{n}.jpg'), type='jpeg', quality=86)
    g.set_viewport_size(dict(width=180, height=180)); t.write_text(f'<body style="margin:0;background:#130f10;display:grid;place-items:center;height:180px"><img width=118 src="{(S/"img/mark.svg").as_uri()}">')
    g.goto(t.as_uri()); g.screenshot(path=str(S / 'img/icon-180.png')); t.unlink(); b.close()
