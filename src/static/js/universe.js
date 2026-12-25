// The berry universe: every part of Raspberry X as a berry you can point at.
// The places and texts come from universe.json, which the build makes from docs/raspberry-x.json of the OS.
(() => {
const stage = document.querySelector('#stage');
const canvas = stage.querySelector('canvas');
const ctx = canvas.getContext('2d');
const tip = stage.querySelector('.tip');
const field = stage.querySelector('#q');
const foundList = stage.querySelector('.found');
const kindButtons = [...stage.querySelectorAll('[data-kind]')];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;

// Each kind is its own sort of berry: [light, middle, dark, light around it]
const SORTS = {
  tweak: ['#f83c58', '#da1340', '#5a0a1f', '218 19 64'],
  setting: ['#c99af0', '#7d3fae', '#2a1145', '125 63 174'],
  app: ['#ffc0a8', '#f0603c', '#6b1c0c', '240 96 60'],
  task: ['#ffe7a3', '#e8a020', '#6b4106', '232 160 32'],
  command: ['#ffffff', '#d9c8cd', '#75636a', '217 200 205'],
  service: ['#a9d8ff', '#3f7fc4', '#122c4d', '63 127 196'],
};
const LEVEL = { safe: 'Safe', feature: 'Feature off' };

let hubs, topics, nodes, view, goal, home, width = 0, height = 0, dpr = 1;
let over = null, pinned = null, match = null, only = -1, born = 0, running = false, visible = false;
const sprites = {};
// 0: everything. 1: for slow PCs: fewer pixels, and it only moves when you move it. 2: also no thin lines while it flies.
let level = document.documentElement.classList.contains('lite') ? 1 : 0;
const calmNow = () => still || level > 0;

/* ---------- drawing one berry, once for each sort ---------- */
function sprite(sort, size) {
  const [a, b, c] = SORTS[sort], el = document.createElement('canvas'), g = el.getContext('2d');
  el.width = el.height = size;
  const u = size / 100, r = 12.5;
  const rows = [[24, 3], [36, 4], [48, 5], [60, 4], [72, 3], [83, 2]];
  for (const [y, n] of rows) for (let i = 0; i < n; i++) {
    const x = 50 + (i - (n - 1) / 2) * 17.5;
    const shade = g.createRadialGradient((x - 4) * u, (y - 5) * u, u, x * u, y * u, r * 1.15 * u);
    shade.addColorStop(0, a); shade.addColorStop(0.5, b); shade.addColorStop(1, c);
    g.fillStyle = shade;
    g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.fill();
  }
  g.fillStyle = '#5f8a4e';
  for (const turn of [-1.15, -0.55, 0, 0.55, 1.15]) {
    g.save(); g.translate(50 * u, 17 * u); g.rotate(turn);
    g.beginPath(); g.ellipse(0, 7 * u, 4 * u, 10 * u, 0, 0, 7); g.fill(); g.restore();
  }
  g.strokeStyle = '#5f8a4e'; g.lineWidth = 3.5 * u; g.lineCap = 'round';
  g.beginPath(); g.moveTo(50 * u, 17 * u); g.quadraticCurveTo(50 * u, 8 * u, 56 * u, 4 * u); g.stroke();
  return el;
}
function glow(rgb) {
  const el = document.createElement('canvas'), g = el.getContext('2d');
  el.width = el.height = 256;
  const s = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  s.addColorStop(0, `rgb(${rgb} / 0.34)`); s.addColorStop(0.5, `rgb(${rgb} / 0.1)`); s.addColorStop(1, `rgb(${rgb} / 0)`);
  g.fillStyle = s; g.fillRect(0, 0, 256, 256);
  return el;
}
// The same berry in several sizes. Drawing from a picture that is almost the right size is much less work.
const STEPS = [12, 18, 26, 38, 56, 96];
function sizes(from) {
  return STEPS.map((n) => { if (n >= from.width) return from; const el = document.createElement('canvas'); el.width = el.height = n; const g = el.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, n, n); return el; });
}
const pickSize = (px) => { const i = STEPS.findIndex((n) => n >= px * 0.9); return i < 0 ? STEPS.length - 1 : i; };
function dot(color) {
  const el = document.createElement('canvas'), g = el.getContext('2d');
  el.width = el.height = 8; g.fillStyle = color; g.beginPath(); g.arc(4, 4, 4, 0, 7); g.fill();
  return el;
}
const dots = [dot('#f4284b'), dot('#b3a7aa')];
// Small drops far away. They move less than the berries, so the universe looks deep.
const dust = Array.from({ length: 170 }, (_, i) => { const n = Math.sin(i * 91.7) * 43758.5, m = Math.sin(i * 37.3) * 24634.6; return [n - Math.floor(n), m - Math.floor(m), 0.4 + (i % 5) * 0.32, i]; });

/* ---------- camera ---------- */
const LIMIT = [0.12, 3.4];
const free = () => (stage.querySelector('.stage-top').offsetHeight || 0) + 10; // the space under the search field
function fit(x, y, w, h, most = 1.6) {
  const top = free(), z = Math.min(most, (width - 40) / w, (height - top - 30) / h);
  return { x, y: y - top / 2 / z, z };
}
function flyHome() {
  // On a narrow screen the whole universe would be too small, so it starts at the tweaks.
  if (width < 700) { const h = hubs[0]; return fit(h.x, h.y, h.r * 1.7, h.r * 1.7); }
  return home;
}
function measure() {
  const box = stage.getBoundingClientRect();
  width = box.width; height = box.height; dpr = level ? Math.min(1, devicePixelRatio || 1) * (level > 1 ? 0.75 : 1) : Math.min(2, devicePixelRatio || 1); glowsAt = '';
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  const left = Math.min(...hubs.map((h) => h.x - h.r)), right = Math.max(...hubs.map((h) => h.x + h.r));
  const up = Math.min(...hubs.map((h) => h.y - h.r)), down = Math.max(...hubs.map((h) => h.y + h.r));
  home = fit((left + right) / 2, (up + down) / 2, right - left, down - up);
}
const toScreen = (x, y) => [(x - view.x) * view.z + width / 2, (y - view.y) * view.z + height / 2];
const toWorld = (sx, sy) => [(sx - width / 2) / view.z + view.x, (sy - height / 2) / view.z + view.y];

/* ---------- one picture ---------- */
const ease = (t) => 1 - (1 - t) ** 4;
function place(n, time) {
  // At the start all berries come out of the middle of their group.
  const age = calmNow() ? 1 : Math.min(1, Math.max(0, (time - born - n.late) / 1500));
  const e = ease(age), h = hubs[n.k], wave = calmNow() ? 0 : 2.4;
  n.sx = h.x + (n.x - h.x) * e + Math.sin(time / 1700 + n.f) * wave;
  n.sy = h.y + (n.y - h.y) * e + Math.cos(time / 2100 + n.f * 1.7) * wave;
  n.age = age;
}
const lit = (n) => (only < 0 || n.k === only) && (!match || match.has(n));
function draw(time) {
  const active = pinned ?? over;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (level < 2) for (const [a, b, s, i] of dust) {
    const x = (((a * width * 1.4 - view.x * 0.05 * s) % (width * 1.1)) + width * 1.1) % (width * 1.1), y = (((b * height * 1.4 - view.y * 0.05 * s) % (height * 1.1)) + height * 1.1) % (height * 1.1);
    ctx.globalAlpha = calmNow() ? 0.4 : 0.25 + 0.25 * Math.sin(time / 900 + i);
    ctx.drawImage(dots[i % 4 ? 1 : 0], x - s, y - s, s * 2, s * 2);
  }
  lights();
  for (const n of nodes) place(n, time);

  // Lines, like in a map of notes: group, topic, berry
  ctx.lineWidth = 1;
  hubs.forEach((h, i) => {
    const on = only < 0 || only === i, fresh = calmNow() ? 1 : Math.min(1, Math.max(0, (time - born) / 1400));
    ctx.strokeStyle = `rgb(${SORTS[h.key][3]})`;
    ctx.globalAlpha = (on ? 0.34 : 0.08) * fresh * (active ? 0.6 : 1);
    ctx.beginPath();
    const [hx, hy] = toScreen(h.x, h.y);
    for (const t of topics) if (t.k === i) { const [x, y] = toScreen(t.x, t.y); ctx.moveTo(hx, hy); ctx.lineTo(x, y); }
    if (level < 2 || !flying) for (const n of h.nodes) {
      const from = n.p < 0 ? h : topics[n.p], x = (n.sx - view.x) * view.z + width / 2, y = (n.sy - view.y) * view.z + height / 2, fx = (from.x - view.x) * view.z + width / 2, fy = (from.y - view.y) * view.z + height / 2;
      if ((x < -40 && fx < -40) || (x > width + 40 && fx > width + 40) || (y < -40 && fy < -40) || (y > height + 40 && fy > height + 40)) continue;
      ctx.moveTo(fx, fy); ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  if (active) {
    const h = hubs[active.k], from = active.p < 0 ? h : topics[active.p];
    ctx.globalAlpha = 1; ctx.strokeStyle = SORTS[h.key][0]; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(...toScreen(active.sx, active.sy)); ctx.lineTo(...toScreen(from.x, from.y)); if (from !== h) ctx.lineTo(...toScreen(h.x, h.y)); ctx.stroke();
  }

  // Berries
  const size = Math.max(5, 25 * view.z), step = pickSize(size * dpr);
  for (const n of nodes) {
    if (n === active) continue;
    const x = (n.sx - view.x) * view.z + width / 2, y = (n.sy - view.y) * view.z + height / 2;
    if (x < -size || y < -size || x > width + size || y > height + size) continue;
    const near = active && active.p === n.p && active.k === n.k;
    ctx.globalAlpha = (lit(n) ? (active && !near ? 0.5 : 1) : 0.1) * Math.min(1, n.age * 3);
    ctx.drawImage(sprites[hubs[n.k].key].sizes[step], x - size / 2, y - size / 2, size, size);
  }
  // The big ones in the middle of a group, with names
  ctx.textAlign = 'center';
  for (const t of topics) {
    const [x, y] = toScreen(t.x, t.y), s = Math.max(8, 38 * view.z), on = only < 0 || only === t.k;
    ctx.globalAlpha = on ? 1 : 0.15;
    ctx.drawImage(sprites[hubs[t.k].key].small, x - s / 2, y - s / 2, s, s);
    if (view.z > 0.62 && on) label(t.t, x, y + s / 2 + 14, 13, Math.min(1, (view.z - 0.62) * 5) * (active ? 0.5 : 1));
  }
  hubs.forEach((h, i) => {
    const [x, y] = toScreen(h.x, h.y), s = Math.max(26, 104 * view.z), on = only < 0 || only === i;
    ctx.globalAlpha = on ? 1 : 0.2;
    ctx.drawImage(sprites[h.key].large, x - s / 2, y - s / 2, s, s);
    label(h.title, x, y + s / 2 + 15, width < 700 ? 14 : 16, on ? 1 : 0.3, true);
  });
  if (active) {
    const [x, y] = toScreen(active.sx, active.sy), s = Math.max(22, size * 1.35), r = s * 1.7;
    ctx.globalAlpha = 1;
    ctx.drawImage(sprites[hubs[active.k].key].glow, x - r, y - r, r * 2, r * 2);
    ctx.drawImage(sprites[hubs[active.k].key].large, x - s / 2, y - s / 2, s, s);
    put(x, y - s / 2);
  }
  ctx.globalAlpha = 1;
}
// The light of the groups is drawn once and used again until the camera moves.
const glows = document.createElement('canvas');
let glowsAt = '';
function lights() {
  const now = `${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.z.toFixed(4)} ${only} ${width} ${height}`;
  if (now !== glowsAt) {
    glowsAt = now;
    const w = Math.ceil(width / 4), h4 = Math.ceil(height / 4);
    if (glows.width !== w || glows.height !== h4) { glows.width = w; glows.height = h4; }
    const g = glows.getContext('2d');
    g.setTransform(0.25, 0, 0, 0.25, 0, 0); g.clearRect(0, 0, width + 4, height + 4);
    hubs.forEach((h, i) => {
      const [x, y] = toScreen(h.x, h.y), r = h.r * view.z * 1.5;
      if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) return;
      g.globalAlpha = only < 0 || only === i ? 1 : 0.25;
      g.drawImage(sprites[h.key].glow, x - r, y - r, r * 2, r * 2);
    });
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(glows, 0, 0, glows.width * 4, glows.height * 4);
}
function label(text, x, y, px, alpha, strong) {
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${px}px Outfit, "Segoe UI", system-ui, sans-serif`;
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgb(2 1 2 / 0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y); ctx.fillStyle = strong ? '#f4f0f1' : '#d9c8cd'; ctx.fillText(text, x, y);
}

/* ---------- the box over a berry ---------- */
function put(x, y) {
  const w = tip.offsetWidth, h = tip.offsetHeight, under = y - h - 14 < free();
  const left = Math.max(10, Math.min(width - w - 10, x - w / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${under ? y + 44 : y - h - 14}px`;
}
function tell(n) {
  if (!n) { tip.classList.remove('is-on'); return; }
  const set = (c, text) => { const el = tip.querySelector(c); el.textContent = text ?? ''; el.hidden = !text; };
  set('.tip-kind', [hubs[n.k].title, n.p < 0 ? '' : topics[n.p].t].filter(Boolean).join(': '));
  set('.tip-title', n.t);
  set('.tip-text', n.s);
  set('.tip-detail', [n.f0, n.d, n.l && LEVEL[n.l], n.o, n.w && 'The app asks before you change it'].filter(Boolean).join('\n'));
  tip.style.setProperty('--tone', SORTS[hubs[n.k].key][0]);
  // Fades in new for every berry.
  tip.classList.remove('is-on');
  void tip.offsetWidth;
  tip.classList.add('is-on');
}
function select(n, pin) {
  if (pin) pinned = n;
  if (n === over && !pin) return;
  over = n;
  if (!pinned || pin) tell(n);
  stage.classList.toggle('is-pointing', Boolean(n));
  wake();
}

/* ---------- moving ---------- */
let flying = false, before = 0, drawn = 0, slow = 0, frames = 0;
// Too slow for this PC? Then it does less, instead of making the whole page slow.
function feel(gap) {
  if (gap > 400 || level > 1) return; // The tab was in the background.
  frames++; slow += gap;
  if (frames < 45) return;
  const average = slow / frames; frames = 0; slow = 0;
  if (average > 30) { level++; measure(); if (level > 1) dispatchEvent(new Event('slow-pc')); }
}
function tick(time) {
  if (!visible) { running = false; before = 0; return; }
  if (before) feel(time - before);
  const gap = before ? Math.min(100, time - before) : 16.7;
  before = time;
  // The same speed on every screen, also with 144 Hz.
  const k = still ? 1 : 1 - Math.pow(0.87, gap / 16.7);
  view.x += (goal.x - view.x) * k; view.y += (goal.y - view.y) * k; view.z += (goal.z - view.z) * k;
  flying = Math.abs(goal.z - view.z) * 600 > 0.3 || Math.hypot(goal.x - view.x, goal.y - view.y) * view.z > 0.3;
  if (!flying) view = { ...goal };
  // While nothing flies, the berries only float a little: 30 pictures a second are enough.
  const birth = !calmNow() && time - born < 2200;
  if (flying || birth || down.size || time - drawn > 31) { drawn = time; draw(time); }
  if (calmNow() && !flying) { running = false; before = 0; return; }
  requestAnimationFrame(tick);
}
function wake() { drawn = 0; if (!running && visible && nodes) { running = true; before = 0; requestAnimationFrame(tick); } }
function fly(to) { goal = to; wake(); }
function zoom(by, sx = width / 2, sy = height / 2) {
  const z = Math.max(LIMIT[0], Math.min(LIMIT[1], goal.z * by)), wx = (sx - width / 2) / goal.z + goal.x, wy = (sy - height / 2) / goal.z + goal.y;
  fly({ z, x: wx - (sx - width / 2) / z, y: wy - (sy - height / 2) / z });
}
function nearest(sx, sy) {
  const reach = Math.max(touch ? 24 : 13, 15 * view.z);
  let best = null, far = reach;
  for (const n of nodes) { if (!lit(n)) continue; const [x, y] = toScreen(n.sx, n.sy), d = Math.hypot(x - sx, y - sy); if (d < far) { far = d; best = n; } }
  return best;
}
function bigOne(sx, sy) {
  for (const h of hubs) { const [x, y] = toScreen(h.x, h.y); if (Math.hypot(x - sx, y - sy) < Math.max(22, 50 * view.z)) return fit(h.x, h.y, h.r * 1.75, h.r * 1.75, 2); }
  for (const t of topics) { const [x, y] = toScreen(t.x, t.y); if (Math.hypot(x - sx, y - sy) < Math.max(14, 20 * view.z)) return fit(t.x, t.y, t.r * 2.6, t.r * 2.6, 2.2); }
  return null;
}

/* ---------- mouse and fingers ---------- */
const down = new Map();
let moved = 0, spread = 0;
const at = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
canvas.addEventListener('pointerdown', (e) => { down.set(e.pointerId, at(e)); moved = 0; canvas.setPointerCapture(e.pointerId); if (down.size === 2) { const [a, b] = [...down.values()]; spread = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
canvas.addEventListener('pointermove', (e) => {
  if (!nodes) return;
  const p = at(e), last = down.get(e.pointerId);
  if (!last) { if (e.pointerType === 'mouse') select(nearest(...p)); return; }
  down.set(e.pointerId, p);
  if (down.size === 2) {
    const [a, b] = [...down.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (spread) zoom(now / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    spread = now; moved = 99; return;
  }
  const dx = p[0] - last[0], dy = p[1] - last[1];
  moved += Math.abs(dx) + Math.abs(dy);
  if (moved < 5) return;
  goal = { ...goal, x: goal.x - dx / view.z, y: goal.y - dy / view.z };
  view.x -= dx / view.z; view.y -= dy / view.z; wake();
  stage.classList.add('is-moving');
});
const up = (e) => {
  if (!down.delete(e.pointerId)) return;
  spread = 0; stage.classList.remove('is-moving');
  if (e.type !== 'pointerup' || moved > 8 || !nodes) return;
  const p = at(e), n = nearest(...p), hub = n ? null : bigOne(...p);
  if (hub) { pinned = null; select(null, true); fly(hub); return; }
  if (n && n === pinned) { pinned = null; if (touch) select(null, true); return; }
  over = null; select(n, true);
  if (!n) tell(null);
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', () => { if (!pinned) select(null); });
// The wheel still scrolls the page. With Ctrl it goes closer.
canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey || !nodes) return; e.preventDefault(); zoom(Math.exp(-e.deltaY / 260), ...at(e)); }, { passive: false });
for (const b of stage.querySelectorAll('[data-zoom]')) b.addEventListener('click', () => zoom(b.dataset.zoom === 'in' ? 1.6 : 1 / 1.6));

/* ---------- buttons and search ---------- */
for (const b of kindButtons) b.addEventListener('click', () => {
  for (const x of kindButtons) x.setAttribute('aria-pressed', x === b);
  only = b.dataset.kind === 'all' ? -1 : hubs.findIndex((h) => h.key === b.dataset.kind);
  pinned = null; over = null; tell(null);
  const h = hubs[only];
  fly(h ? fit(h.x, h.y, h.r * 1.75, h.r * 1.75, 2) : home);
  b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'auto' : 'smooth' });
  search();
});
function goTo(n) {
  pinned = null; over = null; select(n, true); foundList.hidden = true;
  fly({ x: n.x, y: n.y - 40, z: Math.max(1.35, goal.z) });
}
function search() {
  const words = field.value.toLowerCase().split(/\s+/).filter(Boolean);
  foundList.hidden = !words.length;
  if (!words.length) { match = null; wake(); return; }
  const hits = nodes.filter((n) => (only < 0 || n.k === only) && words.every((w) => n.all.includes(w)));
  hits.sort((a, b) => b.t.toLowerCase().includes(words[0]) - a.t.toLowerCase().includes(words[0]));
  match = new Set(hits);
  foundList.replaceChildren(...hits.slice(0, 40).map((n) => {
    const li = document.createElement('li'), b = document.createElement('button'), dot = document.createElement('em'), name = document.createElement('b'), kind = document.createElement('span');
    b.type = 'button'; dot.className = `b-${hubs[n.k].key}`; name.textContent = n.t; kind.textContent = hubs[n.k].title;
    b.append(dot, name, kind); b.addEventListener('click', () => goTo(n)); li.append(b); return li;
  }));
  if (!hits.length) { const li = document.createElement('li'); li.className = 'nothing'; li.textContent = 'Nothing found. Try another word.'; foundList.append(li); }
  wake();
}
field.addEventListener('input', () => { pinned = null; over = null; tell(null); search(); });
field.addEventListener('focus', () => { if (field.value) foundList.hidden = false; });
field.addEventListener('keydown', (e) => { if (e.key === 'Enter') foundList.querySelector('button')?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); foundList.querySelector('button')?.focus(); } });
foundList.addEventListener('keydown', (e) => {
  const li = document.activeElement.parentElement, to = e.key === 'ArrowDown' ? li.nextElementSibling : e.key === 'ArrowUp' ? li.previousElementSibling ?? { firstChild: field } : null;
  if (to) { e.preventDefault(); to.firstChild.focus?.(); }
});
stage.addEventListener('keydown', (e) => { if (e.key === 'Escape') { foundList.hidden = true; pinned = null; select(null, true); } });
document.addEventListener('pointerdown', (e) => { if (!stage.querySelector('.find').contains(e.target)) foundList.hidden = true; });

/* ---------- start, a little before you get there ---------- */
async function start() {
  const data = await (await fetch(`${document.documentElement.dataset.root}js/universe.json`)).json();
  ({ hubs, topics, nodes } = data);
  for (const key of Object.keys(SORTS)) { const small = sprite(key, 96); sprites[key] = { small, sizes: sizes(small), large: sprite(key, 256), glow: glow(SORTS[key][3]) }; }
  hubs.forEach((h, i) => { h.nodes = nodes.filter((n) => n.k === i); });
  nodes.forEach((n, i) => { n.f = i * 2.1; n.late = (i % 60) * 9; n.sx = n.x; n.sy = n.y; n.all = [n.t, n.s, n.d, hubs[n.k].title].join(' ').toLowerCase(); });
  for (const el of stage.querySelectorAll('.stage-top, .zoom')) el.hidden = false;
  measure();
  goal = flyHome(); view = { ...goal, z: goal.z * (still ? 1 : 0.72) };
  new ResizeObserver(() => { const wide = width; if (!canvas.width) return; measure(); if (wide !== width) { goal = flyHome(); } wake(); }).observe(stage);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !born) born = performance.now(); wake(); }, { threshold: 0.18 }).observe(stage);
  // Far away from the screen the picture gives its memory back.
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!canvas.width) { measure(); wake(); } } else { canvas.width = canvas.height = glows.width = glows.height = 0; glowsAt = ''; } }, { rootMargin: '1000px 0px' }).observe(stage);
}
const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { soon.disconnect(); start(); } }, { rootMargin: '900px 0px' });
soon.observe(stage);
})();
