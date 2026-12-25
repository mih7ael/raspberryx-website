# Fills the RX logo with drupelets. Needs: pip install playwright
from pathlib import Path
from playwright.sync_api import sync_playwright
S = Path(__file__).resolve().parent.parent / 'src'
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page()
    g.set_content((S/'static/img/mark.svg').read_text())
    out = g.evaluate('''() => {
      const s=document.querySelector('svg'), P=[...s.children].filter(e=>e.tagName==='path'), holes=[...s.querySelectorAll('mask path')], r=30, out=[];
      const near=(path,x,y)=>[[0,0],[.62,0],[-.62,0],[0,.62],[0,-.62]].every(([a,b])=>path.isPointInFill(new DOMPoint(x+a*r,y+b*r)));
      for(let row=0,y=390;y<1590;y+=r*1.5,row++)for(let x=290+(row%2)*r*.85;x<1730;x+=r*1.7){
        const hole=holes.some(h=>h.isPointInFill(new DOMPoint(x,y)));
        if(!hole&&near(P[0],x,y))out.push([Math.round(x-273),Math.round(y-369),0,row]);
        else if(near(P[1],x,y))out.push([Math.round(x-273),Math.round(y-369),1,row]);
      } return out}''')
    b.close()
rows = {}
for x, y, k, row in out: rows.setdefault(row, []).append(f'<circle cx="{x}" cy="{y}" r="33" fill="url(#q{k})"/>')
tone = lambda i, a, c, d: f'<radialGradient id="q{i}" cx=".38" cy=".28" r=".8"><stop offset="0" stop-color="{a}"/><stop offset=".5" stop-color="{c}"/><stop offset="1" stop-color="{d}"/></radialGradient>'
body = ''.join(f'<g style="--i:{n}">{"".join(c)}</g>' for n, c in enumerate(rows.values()))
(S/'art/mark.svg').write_text(f'<svg class="ball-mark" viewBox="-30 -30 1510 1280" role="img" aria-label="The Raspberry X logo made of small raspberry balls"><defs>{tone(0,"#ffffff","#d9c8cd","#7a5f67")}{tone(1,"#f7304f","#da1340","#5a0a1f")}</defs>{body}</svg>')
print(len(out), 'balls')
