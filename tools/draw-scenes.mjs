// Draws all raspberry art. Every berry and every hill is a pile of drupelets, the small balls that make a raspberry.
// Run it only to change the pictures: node tools/draw-scenes.mjs
import { writeFileSync } from 'node:fs';
const LEAF = 'M576.4 481.3C660 481 708 520 713.7 598C724 550 748 517 782 496.5L803.3 530C770 543 747 572 736.3 613.6L736.3 620H664V613.6C612 606 574 560 576.4 481.3Z';
const save = (path, text) => { writeFileSync(new URL(`../src/${path}`, import.meta.url), text); console.log(path, (text.length / 1024).toFixed(1), 'KB'); };
const f = (n) => +n.toFixed(1);
const leaf = (x, y, s, c, more = '') => `<path transform="translate(${x} ${y}) scale(${s}) translate(-700 -620)" fill="${c}" d="${LEAF}"${more}/>`;

/* ---------- hills ---------- */
const W = 1920, H = 1200;
const layers = [
  { r: 19, shade: ['#5a1024', '#3d0a19', '#26060f', '#160409'], hills: [[150, 700, 800], [960, 1000, 300], [1740, 760, 960]] },
  { r: 32, shade: ['#9c1735', '#6d1027', '#3f0a18', '#1f050c'], hills: [[-70, 640, 620], [560, 760, 200], [1330, 780, 230], [2010, 600, 640]] },
  { r: 52, shade: ['#cf1a44', '#8d1430', '#4d0b1c', '#22050d'], hills: [[-60, 620, 330], [430, 620, 130], [1010, 760, 80], [1560, 640, 150], [2010, 620, 380]] },
];
function pile({ r, shade, hills }, id, w, h) {
  const defs = shade.map((c, i) => `<radialGradient id="${id}${i}" cx=".42" cy=".26" r=".78"><stop offset="0" stop-color="${c}"/><stop offset=".55" stop-color="${shade[Math.min(i + 1, 3)]}"/><stop offset="1" stop-color="#0a0205"/></radialGradient>`).join('');
  const top = (x) => h - Math.max(0, ...hills.map(([c, b, t]) => { const d = (x - c) / (b / 2); return Math.abs(d) < 1 ? t * Math.sqrt(1 - d * d) : 0; }));
  const dx = r * 1.62, dy = r * 1.3, sets = [];
  for (let row = 0, y = h - Math.max(...hills.map((x) => x[2])) - 20; y < h + r; y += dy, row++)
    for (let x = -r + (row % 2) * dx / 2; x < w + r; x += dx) {
      const t = top(x);
      if (y >= t && t < h) sets.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="url(#${id}${Math.min(3, Math.floor((y - t) / (r * 7)))})"/>`);
    }
  return [defs, sets.join('')];
}
const parts = layers.map((l, i) => pile(l, 'abc'[i], W, H));
const svg = (w, h, defs, body, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${more}><defs>${defs}</defs>${body}</svg>`;
parts.forEach(([d, b], i) => save(`static/img/hills-${i + 1}.svg`, svg(W, H, d, b)));
const fade = '<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset=".78" stop-color="#020102" stop-opacity="0"/><stop offset="1" stop-color="#020102"/></linearGradient>';
save('static/img/hills.svg', svg(W, H, parts.map((p) => p[0]).join('') + fade, leaf(1740, 240, 0.62, '#4a0d1e') + leaf(150, 400, 0.62, '#4a0d1e') + parts.map((p) => p[1]).join('') + `<rect width="${W}" height="${H}" fill="url(#f)"/>`, ' preserveAspectRatio="xMidYMax slice"'));
save('static/img/leaf.svg', svg(230, 142, '', leaf(125, 140, 1, '#4a0d1e')));
const low = [
  { r: 11, shade: ['#4a0d1e', '#320815', '#1f050d', '#120308'], hills: [[260, 620, 130], [820, 520, 84], [1420, 640, 150], [1880, 420, 96]] },
  { r: 17, shade: ['#8d1430', '#5a0f22', '#340815', '#1a040a'], hills: [[-20, 520, 120], [560, 520, 50], [1080, 600, 58], [1700, 560, 92], [2000, 300, 130]] },
].map((l, i) => pile(l, 'mn'[i], W, 220));
save('static/img/strip.svg', svg(W, 220, low.map((p) => p[0]).join(''), leaf(260, 98, 0.3, '#3d0a19') + leaf(1420, 76, 0.34, '#3d0a19') + low.map((p) => p[1]).join('')));

/* ---------- one raspberry with exactly n drupelets ---------- */
function berry(n, r) {
  // Rows like in a real raspberry: wide at the top, narrow at the bottom.
  const dx = r * 1.6, dy = r * 1.32, inside = (x, y, k) => { const t = (y / k + 1) / 2; if (t < 0 || t > 1) return 9; const half = 0.86 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.16)) ** 0.62; return Math.abs(x / k) / half; };
  let k = r;
  const spots = (k) => { const out = []; for (let row = 0, y = -k + r * 0.6; y <= k; y += dy, row++) for (let i = -40; i <= 40; i++) { const x = (i + (row % 2) / 2) * dx; const d = inside(x, y, k); if (d <= 1) out.push([x, y, d]); } return out; };
  while (spots(k).length < n) k *= 1.01;
  const keep = spots(k).sort((a, b) => a[2] - b[2]).slice(0, n).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { k, balls: keep.map(([x, y]) => [f(x), f(y)]) };
}
const tone = (id, c) => `<radialGradient id="${id}" cx=".38" cy=".28" r=".8"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient>`;
const RED = ['#f7304f', '#da1340', '#5a0a1f'], DEEP = ['#b01a40', '#7a1230', '#2c0612'], DARK = ['#5a1a2b', '#38101c', '#17060b'];
const draw = (b, r, x, y, fill) => `<g transform="translate(${x} ${y})">${b.balls.map(([a, c]) => `<circle cx="${a}" cy="${c}" r="${r}" fill="url(#${fill})"/>`).join('')}</g>`;
const crown = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-3C-1-11 2-16 8-20" fill="none" stroke="#3f7536" stroke-width="5" stroke-linecap="round"/><path d="M0-8C-6-3-20-8-36 2-24 3-19 8-22 17-12 15-6 11 0 20 6 11 12 15 22 17 19 8 24 3 36 2 20-8 6-3 0-8z" fill="#5a9f45"/><path d="M0-6C-7 0-18-2-28 1-18 4-14 8-15 13-9 11-4 7 0 13 4 7 9 11 15 13 14 8 18 4 28 1 18-2 7 0 0-6z" fill="#3f7f34"/></g>`;

/* ---------- small scenes ---------- */
const ground = (id, w, y) => `<radialGradient id="${id}"><stop offset="0" stop-color="#da1340" stop-opacity=".3"/><stop offset="1" stop-color="#da1340" stop-opacity="0"/></radialGradient>`;
const glow = (id, x, y, a, b) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="url(#${id})"/>`;
const floor = (id, w, h, hills, r = 8) => pile({ r, shade: ['#7a1230', '#4d0b1c', '#2c0612', '#17060b'], hills }, id, w, h);

{ // a raspberry upside down is a rocket: the tip is the nose, the leaves are the fins. The balls sit around a real 3D body.
  const [d, g] = floor('ka', 260, 180, [[46, 190, 30], [214, 190, 38]]);
  const H = 82, R = (t) => 27 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.62)) ** 0.8 * (t > 0.8 ? 1 - (t - 0.8) * 0.9 : 1), balls = [], r = 6.4;
  for (let row = 0, y = 4; y <= H; y += r * 1.33, row++) {
    const R0 = R(y / H), n = Math.max(5, Math.round((2 * Math.PI * R0) / (r * 1.62)));
    for (let i = 0; i < n; i++) { const a = ((i + (row % 2) / 2) / n) * 2 * Math.PI, z = Math.cos(a); if (z > -0.15) balls.push([Math.sin(a) * R0, y + z * R0 * 0.16, z * R0, Math.sin(a) * 0.75 - z * 0.45 + (y / H - 0.5) * 0.5]); }
  }
  balls.push([0, -1, 6, -0.7]);
  balls.sort((a, b) => a[2] - b[2]);
  const body = balls.map(([x, y, , l]) => `<circle cx="${f(130 + x)}" cy="${f(24 + y)}" r="${r}" fill="url(#k${l < -0.45 ? 0 : l < 0 ? 1 : l < 0.45 ? 2 : 3})"/>`).join('');
  const fin = (s) => `<g transform="translate(130 0) scale(${s} 1)"><path d="M15 88C34 88 45 101 47 124 38 114 29 111 14 110z" fill="${s < 0 ? '#5a9f45' : '#3f7f34'}"/><path d="M17 96C30 97 39 106 45 119" fill="none" stroke="#25501f" stroke-width="1.5"/></g>`;
  const box = (cls, x, y, w, h, c) => `<g class="load ${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="#f4f0f1"/><path d="M${x} ${y + 9}v-5.500a3.500 3.500 0 0 1 3.500-3.500h${w - 7}a3.500 3.500 0 0 1 3.500 3.500v5.500z" fill="#8f8286"/><circle cx="${x + w - 5}" cy="${y + 4.5}" r="1.500" fill="#fff"/><circle cx="${x + w - 10}" cy="${y + 4.5}" r="1.500" fill="#fff"/><rect x="${x + 5}" y="${y + 14}" width="${w - 10}" height="3" rx="1.500" fill="${c}"/><rect x="${x + 5}" y="${y + 20}" width="${w - 18}" height="3" rx="1.500" fill="#cbbfc2"/></g>`;
  const line = (n, x, y, h) => `<rect class="wind w${n}" x="${x}" y="${y}" width="2.500" height="${h}" rx="1.200" fill="#ff5a6e"/>`;
  save('art/rocket.svg', `<svg class="art boost" viewBox="0 0 260 180" aria-hidden="true"><defs>${tone('k0', ['#ff6a80', '#ea1f4c', '#8a1030'])}${tone('k1', ['#f7304f', '#da1340', '#6d0d28'])}${tone('k2', ['#d61d44', '#a81036', '#470819'])}${tone('k3', ['#9c1735', '#6d1027', '#2c0612'])}${ground('kg')}${d}<linearGradient id="km" x1="0" x2="1"><stop offset="0" stop-color="#8f8286"/><stop offset=".3" stop-color="#f4f0f1"/><stop offset="1" stop-color="#54484c"/></linearGradient><radialGradient id="kw" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#8d6a78"/><stop offset=".5" stop-color="#2b1620"/><stop offset="1" stop-color="#0c0508"/></radialGradient></defs>${glow('kg', 130, 90, 122, 84)}
${line(1, 40, 24, 30)}${line(2, 66, 74, 40)}${line(3, 88, 12, 26)}${line(4, 172, 30, 36)}${line(5, 197, 82, 32)}${line(6, 220, 20, 28)}
<g class="ship"><g class="ropes" stroke="#b3a7aa" stroke-width="1.3" fill="none"><path d="M112 66 74 78"/><path d="M148 60 186 66"/></g><g class="shake">
<g class="fire"><path d="M117 116C112 134 122 142 130 164 138 142 148 134 143 116z" fill="#e8542a"/><path d="M121 116C118 130 125 136 130 150 135 136 142 130 139 116z" fill="#ff9a3c"/><path d="M125 116C124 124 127 129 130 137 133 129 136 124 135 116z" fill="#ffe08a"/></g>
<path d="M119 106h22l4 12h-30z" fill="url(#km)"/>${fin(-1)}${fin(1)}${body}<path d="M130 92C138 98 140 110 130 126 120 110 122 98 130 92z" fill="#4f9240"/><path d="M130 98v22" stroke="#25501f" stroke-width="1.5"/>
<circle cx="130" cy="62" r="13.500" fill="url(#km)"/><circle cx="130" cy="62" r="9.800" fill="url(#kw)"/><path d="M124 60a7 7 0 0 1 5-5" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".85"/></g>
${box('o1', 38, 74, 42, 30, '#da1340')}${box('o2', 180, 62, 40, 30, '#b3a7aa')}</g>${g}</svg>`.replace(/(\d)\.(\d)00/g, '$1.$2'));
}
{ // jam jars, tidy on a shelf
  const jar = (x, w, h, fill, lid) => `<g transform="translate(${x} ${146 - h})"><rect x="4" y="0" width="${w - 8}" height="13" rx="3" fill="${lid}"/><rect y="12" width="${w}" height="${h - 12}" rx="9" fill="#2a1118"/><rect x="4" y="${h * 0.3}" width="${w - 8}" height="${h * 0.7 - 5}" rx="6" fill="url(#${fill})"/><rect x="5" y="17" width="5" height="${h - 28}" rx="2.5" fill="#fff" opacity=".22"/><rect x="${w * 0.24}" y="${h * 0.46}" width="${w * 0.52}" height="${h * 0.3}" rx="3" fill="#f4f0f1"/></g>`;
  const x = (cx, cy, s) => `<path transform="translate(${cx} ${cy}) scale(${s})" d="M-24-24.500h12L0-8 12-24.500h12L6 0 24 24.500H12L0 8-12 24.500h-12L-6 0z" fill="#da1340"/>`.replace(/\.500/g, '.5');
  const ad = (cls, x, y) => `<g class="${cls}"><g transform="translate(${x - 27} ${y - 36})"><rect width="54" height="36" rx="4" fill="#f4f0f1"/><path d="M0 11V4a4 4 0 0 1 4-4h46a4 4 0 0 1 4 4v7z" fill="#8f8286"/><path d="M45 3l5 5M50 3l-5 5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><text x="27" y="29" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" fill="#38262c">AD</text></g></g>`;
  save('art/jars.svg', `<svg class="art tidy" viewBox="0 0 260 180" aria-hidden="true"><defs><linearGradient id="jj" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0214d"/><stop offset="1" stop-color="#6d0f28"/></linearGradient>${ground('jg')}${tone('jt', RED)}</defs>${glow('jg', 130, 95, 125, 85)}
<g class="jar-l">${jar(28, 58, 74, 'jj', '#b3a7aa')}${x(57, 118, 0.3)}</g><g class="jar-m">${jar(98, 66, 100, 'jj', '#da1340')}${x(131, 107, 0.42)}</g><g class="jar-r">${jar(176, 54, 62, 'jj', '#b3a7aa')}${x(203, 121, 0.26)}</g>${ad('ad1', 131, 46)}${ad('ad2', 57, 72)}<rect x="12" y="146" width="236" height="7" rx="2" fill="#5c2f1b"/><rect x="12" y="146" width="236" height="2.500" rx="1" fill="#8a4a2c"/></svg>`.replace('2.500', '2.5'));
}
{ // a hand tries to lift the glass, the raspberry holds it down (it moves in pages.css)
  const b = berry(44, 7.5);
  const finger = (x, y, h) => `<rect x="${x}" y="${y}" width="10.5" height="${h}" rx="5.2" fill="url(#dh)" stroke="#4a3f43" stroke-width="1.2"/>`;
  save('art/dome.svg', `<svg class="art guard" viewBox="0 0 260 180" aria-hidden="true"><defs>${tone('dt', RED)}${ground('dg')}<linearGradient id="dl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".35" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient><linearGradient id="dh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f0f1"/><stop offset="1" stop-color="#a5989c"/></linearGradient><linearGradient id="ds" x1="0" x2="1"><stop offset="0" stop-color="#3a4256"/><stop offset="1" stop-color="#1b2030"/></linearGradient></defs>${glow('dg', 130, 100, 125, 78)}
<g transform="translate(130 160) scale(.8) translate(-130 -160)"><g class="body">${draw(b, 7.5, 130, 106, 'dt')}${crown(130, 70, 0.55)}<g class="eyes"><ellipse cx="119" cy="92" rx="6" ry="6.5" fill="#fff"/><ellipse cx="141" cy="92" rx="6" ry="6.5" fill="#fff"/><circle cx="120" cy="90" r="3" fill="#1a0509"/><circle cx="140" cy="90" r="3" fill="#1a0509"/></g><path d="M112 82l12 4M148 82l-12 4" stroke="#3d0a19" stroke-width="3" stroke-linecap="round"/><path d="M123 108q7-5 14 0" stroke="#3d0a19" stroke-width="2.6" stroke-linecap="round" fill="none"/></g>
<g class="arms" fill="none" stroke="#b3183a" stroke-width="5.5" stroke-linecap="round"><path d="M100 84C88 70 104 48 124 40"/><path d="M160 84C172 70 156 48 136 40"/></g>
<g class="glass"><path d="M70 146V88a60 60 0 0 1 120 0v58z" fill="url(#dl)" stroke="#d9c8cd" stroke-opacity=".6" stroke-width="1.8"/><path d="M121 34q9 11 18 0" fill="none" stroke="#d9c8cd" stroke-width="3" stroke-linecap="round"/><path d="M130 28v-10" stroke="#d9c8cd" stroke-width="5"/><circle cx="130" cy="14" r="7.5" fill="#d9c8cd"/><path class="shine" d="M80 128V90a50 50 0 0 1 20-37" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".5"/></g>
<rect x="52" y="146" width="156" height="8" rx="4" fill="#8a4a2c"/><rect x="66" y="154" width="128" height="5" rx="2.5" fill="#5c2f1b"/></g>
<g class="hand"><path d="M112-90h36l4 104h-44z" fill="url(#ds)"/><rect x="105" y="10" width="50" height="9" rx="3" fill="#f4f0f1"/><path d="M108 18h44c4 8 3 16-1 21h-42c-4-5-5-13-1-21z" fill="url(#dh)" stroke="#4a3f43" stroke-width="1.2"/>${finger(106, 32, 20)}${finger(117, 34, 23)}${finger(128.5, 34, 23)}${finger(140, 32, 20)}</g></svg>`);
}

/* ---------- a berry that grows out of the ground ---------- */
{
  const b = berry(48, 9.2);
  const side = (dir) => `<path transform="translate(70 184) scale(${dir} 1)" d="M0 0C10-22 34-30 56-22 50-2 26 8 0 0z" fill="#4b8a3f"/><path transform="translate(70 184) scale(${dir} 1)" d="M2-1C18-8 34-14 50-19" stroke="#25501f" stroke-width="1.6" fill="none"/>`;
  save('art/plant.svg', `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${tone('po', RED)}</defs><symbol id="plant" viewBox="0 0 140 210"><path d="M70 210V140" stroke="#3f7536" stroke-width="6" stroke-linecap="round" fill="none"/>${side(1)}${side(-1)}${draw(b, 9.2, 70, 96, 'po')}${crown(70, 96 - Math.round(b.k) + 3, 0.95)}</symbol></svg>`);
  // Brown earth with grass on it
  const land = [[720, 4000, 56], [90, 420, 66], [420, 460, 60], [780, 480, 67], [1130, 430, 61], [1380, 380, 66]];
  const [earth, balls] = pile({ r: 8, shade: ['#a06a3c', '#7d5029', '#573619', '#38220f'], hills: land }, 's', 1440, 96);
  const top = (x) => 96 - Math.max(...land.map(([c, w, t]) => { const d = (x - c) / (w / 2); return Math.abs(d) < 1 ? t * Math.sqrt(1 - d * d) : 0; }));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let turf = '', blades = '';
  for (let x = 0; x <= 1440; x += 9) turf += `<circle cx="${f(x)}" cy="${f(top(Math.min(1439, Math.max(1, x))) - 3)}" r="${f(7 + rnd() * 2)}" fill="url(#gr)"/>`;
  for (let x = 3; x < 1437; x += 4.5 + rnd() * 3) { const y = top(x) - 5, h = 8 + rnd() * 12, lean = (rnd() - 0.5) * 11; blades += `<path d="M${f(x - 1.6)} ${f(y)}Q${f(x + lean * 0.2)} ${f(y - h * 0.6)} ${f(x + lean)} ${f(y - h)}Q${f(x + 1.2 + lean * 0.4)} ${f(y - h * 0.5)} ${f(x + 1.6)} ${f(y)}z" fill="${['#4f8f3a', '#3b7330', '#68a947', '#2f5f2a'][Math.floor(rnd() * 4)]}"/>`; }
  save('static/img/soil.svg', svg(1440, 96, earth + '<radialGradient id="gr" cx=".4" cy=".25" r=".8"><stop offset="0" stop-color="#6fae4a"/><stop offset=".6" stop-color="#3b7330"/><stop offset="1" stop-color="#1c3d1a"/></radialGradient>', balls + blades + turf, ' preserveAspectRatio="xMidYMax slice"'));
}

/* ---------- jam over the fire ---------- */
{
  const [d, g] = floor('p', 760, 330, [[110, 250, 96], [660, 280, 124], [400, 900, 22]], 11);
  const b1 = berry(30, 9), b2 = berry(22, 8);
  const flame = (cls, x, s, c) => `<g transform="translate(${x} 296) scale(${s})"><path class="flame ${cls}" d="M0 0C-20 0-30-14-26-32-22-48-8-54-4-78 14-64 18-50 16-40 22-44 24-50 24-56 34-40 32-2 0 0z" fill="${c}"/></g>`;
  const bubble = (x, r, n) => `<circle class="bubble b${n}" cx="${x}" cy="166" r="${r}" fill="#ff3350"/>`;
  save('art/jam.svg', `<svg class="jam" viewBox="0 0 760 340" aria-hidden="true"><defs>${d}${tone('pt', RED)}<radialGradient id="pg"><stop offset="0" stop-color="#ff8a3c" stop-opacity=".55"/><stop offset=".5" stop-color="#da1340" stop-opacity=".18"/><stop offset="1" stop-color="#da1340" stop-opacity="0"/></radialGradient><radialGradient id="pw"><stop offset=".15" stop-color="#d9c8cd"/><stop offset="1" stop-color="#d9c8cd" stop-opacity="0"/></radialGradient><linearGradient id="pm" x1="0" x2="1"><stop offset="0" stop-color="#241a1d"/><stop offset=".3" stop-color="#5b484e"/><stop offset=".7" stop-color="#33262a"/><stop offset="1" stop-color="#1a1215"/></linearGradient><linearGradient id="pj" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f52a4a"/><stop offset="1" stop-color="#a80f34"/></linearGradient></defs>
<ellipse class="firelight" cx="380" cy="250" rx="330" ry="170" fill="url(#pg)"/>
${leaf(660, 206, 0.24, '#4a0d1e')}${leaf(110, 234, 0.22, '#4a0d1e')}${g}
<g class="steam" fill="url(#pw)"><circle class="s1" cx="346" cy="128" r="20"/><circle class="s2" cx="384" cy="122" r="25"/><circle class="s3" cx="418" cy="128" r="19"/></g>
<path d="M262 306 372 84M498 306 388 84" stroke="#6b3b24" stroke-width="9" stroke-linecap="round"/><path d="M380 74v44" stroke="#84777b" stroke-width="3"/><path d="M370 82h20" stroke="#8a4a2c" stroke-width="11" stroke-linecap="round"/><path d="M306 172a74 62 0 0 1 148 0" fill="none" stroke="#84777b" stroke-width="4"/>
${flame('f1', 352, 0.82, '#e8542a')}${flame('f2', 408, 0.78, '#e8542a')}${flame('f3', 380, 1.06, '#ff7a2f')}${flame('f4', 380, 0.62, '#ffc14d')}
<path d="M326 306h108M336 294l88 20M424 294l-88 20" stroke="#5c2f1b" stroke-width="11" stroke-linecap="round"/><g fill="#33262a"><ellipse cx="312" cy="314" rx="15" ry="9"/><ellipse cx="344" cy="322" rx="17" ry="9"/><ellipse cx="382" cy="325" rx="16" ry="9"/><ellipse cx="418" cy="322" rx="17" ry="9"/><ellipse cx="450" cy="314" rx="15" ry="9"/></g>
<path class="spoon" d="M424 170 462 96" stroke="#b5683f" stroke-width="8" stroke-linecap="round"/>
<path d="M302 168h156c2 46-14 76-40 84h-76c-26-8-42-38-40-84z" fill="url(#pm)"/><ellipse cx="380" cy="168" rx="80" ry="15" fill="#6d5a60"/><ellipse cx="380" cy="169" rx="72" ry="11.500" fill="url(#pj)"/>
${bubble(346, 6, 1)}${bubble(372, 8, 2)}${bubble(398, 5, 3)}${bubble(414, 7, 4)}
<path d="M316 188c2 24 8 40 20 50" stroke="#fff" stroke-opacity=".18" stroke-width="5" stroke-linecap="round" fill="none"/>
<g class="sparks" fill="#ffb259"><circle class="k1" cx="350" cy="270" r="2.500"/><circle class="k2" cx="402" cy="262" r="2"/><circle class="k3" cx="424" cy="276" r="2.500"/><circle class="k4" cx="332" cy="280" r="2"/></g>
${draw(b1, 9, 228, 290, 'pt')}${crown(228, 254, 0.5)}${draw(b2, 8, 540, 298, 'pt')}${crown(540, 270, 0.42)}</svg>`.replace(/(\d)\.500/g, '$1.5'));
}
