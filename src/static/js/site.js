// Shared by every page. The site also works without it.
const all = (s, root = document) => [...root.querySelectorAll(s)];

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ---------- slow PCs ---------- */
// A weak PC, a saving mode, or a page that really runs slowly: then the decoration stands still.
const page = document.documentElement;
const lite = () => page.classList.contains('lite');
function goLite() {
  if (lite()) return;
  page.classList.add('lite');
  try { sessionStorage.setItem('lite', '1'); } catch { /* no storage */ }
}
addEventListener('slow-pc', goLite); // from the universe
let wasLite = false;
try { wasLite = sessionStorage.getItem('lite') === '1'; } catch { /* no storage */ }
if (wasLite || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 || navigator.connection?.saveData) page.classList.add('lite');
else if (!calm) addEventListener('load', () => setTimeout(() => {
  // The browser draws without the graphics card: then every moving part costs a lot.
  const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
  if (!gl) { goLite(); return; }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  // Measures 70 pictures. The one in the middle counts, so a single hiccup does not matter.
  const gaps = []; let last = 0;
  const step = (now) => {
    if (last && now - last < 1000) gaps.push(now - last);
    last = now;
    if (gaps.length < 70) requestAnimationFrame(step); else if (gaps.sort((a, b) => a - b)[35] > 30) goLite();
  };
  requestAnimationFrame(step);
  // The same while you scroll, because that is the hardest part.
  let busy = false, before = 0, until = 0;
  const pace = [];
  const look = (now) => {
    if (before) pace.push(now - before);
    before = now;
    if (pace.length >= 60) { if (pace.sort((a, b) => a - b)[30] > 24) goLite(); removeEventListener('scroll', scrolls); return; }
    if (now < until) requestAnimationFrame(look); else { busy = false; before = 0; }
  };
  const scrolls = () => { until = performance.now() + 120; if (!busy) { busy = true; requestAnimationFrame(look); } };
  addEventListener('scroll', scrolls, { passive: true });
}, 2400));

/* ---------- menu on a phone: a tap next to it or Escape closes it ---------- */
const menu = document.querySelector('.menu');
document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });

/* ---------- back to top ---------- */
const up = document.querySelector('.totop');
const place = () => up.classList.toggle('is-on', scrollY > 600);
addEventListener('scroll', place, { passive: true });
place();

/* ---------- copy or share a link ---------- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
for (const b of all('[data-share]')) b.addEventListener('click', async () => {
  const url = b.dataset.share, label = b.querySelector('span');
  if (navigator.share) {
    try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  label.textContent = (await copy(url)) ? 'Link copied' : url.replace('https://', '');
});

/* ---------- the latest version ---------- */
// The number is already in the page. When the browser has nothing else to do, this asks GitHub if there is a newer one.
// Nothing about the visitor is sent along: no cookies and no address of the page.
async function release(name) {
  const key = `release:${name}`;
  try { const saved = JSON.parse(sessionStorage.getItem(key)); if (saved && Date.now() - saved.at < 6e5) return saved; } catch { /* no storage */ }
  const answer = await fetch(`https://api.github.com/repos/mih7ael/${name}/releases/latest`, { credentials: 'omit', referrerPolicy: 'no-referrer', priority: 'low' });
  if (!answer.ok) throw new Error(answer.status);
  const { tag_name: version, assets } = await answer.json();
  const good = `https://github.com/mih7ael/${name}/releases/download/`;
  const setup = assets.map((a) => a.browser_download_url).find((u) => u.startsWith(good) && u.endsWith('x64-setup.exe'));
  const found = { at: Date.now(), version, setup };
  try { sessionStorage.setItem(key, JSON.stringify(found)); } catch { /* no storage */ }
  return found;
}
const ask = () => {
  for (const name of new Set(all('[data-latest]').map((el) => el.dataset.latest))) {
    release(name).then(({ version, setup }) => {
      for (const el of all(`[data-latest="${name}"] b, [data-version="${name}"] dd`)) el.textContent = version;
      if (setup && name === 'raspberry-x-launcher') for (const a of all('[data-launcher]')) a.href = setup;
    }).catch(() => { /* The number from the last build stays. */ });
  }
};
addEventListener('load', () => ('requestIdleCallback' in window ? requestIdleCallback(ask, { timeout: 4000 }) : setTimeout(ask, 1500)));

/* ---------- where you are on this page ---------- */
const parts = document.querySelector('.parts');
if (parts) {
  const row = parts.firstElementChild, links = all('a', row), mark = document.createElement('i');
  const spots = links.map((a) => document.getElementById(a.hash.slice(1)));
  const menuLinks = all('.menu-parts a');
  let now = -1, waiting = false;
  mark.className = 'parts-mark'; row.append(mark);
  const paint = (jump) => {
    const a = links[now];
    if (jump) mark.style.transition = 'none';
    mark.style.transform = `translateX(${a.offsetLeft}px)`;
    mark.style.width = `${a.offsetWidth}px`;
    if (jump) { mark.offsetWidth; mark.style.transition = ''; }
  };
  const look = () => {
    waiting = false;
    const line = document.querySelector('.top').offsetHeight + innerHeight * 0.28;
    let next = 0;
    spots.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) next = i; });
    if (next === now) return;
    const first = now < 0;
    now = next;
    links.forEach((a, i) => a.toggleAttribute('data-here', i === now));
    menuLinks.forEach((a, i) => a.toggleAttribute('data-here', i === now));
    paint(first);
    // On a small screen the row follows along.
    row.scrollTo({ left: links[now].offsetLeft - (row.clientWidth - links[now].offsetWidth) / 2, behavior: first || calm ? 'auto' : 'smooth' });
  };
  addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(look); } }, { passive: true });
  addEventListener('resize', () => { look(); paint(true); });
  document.fonts?.ready.then(() => paint(true));
  look();
  for (const a of menuLinks) a.addEventListener('click', () => { menu.open = false; });
}

/* ---------- rows that scroll to the side, by finger or by mouse ---------- */
for (const row of all('.kinds, .rx-nav')) {
  row.classList.add('slides');
  const ends = () => { row.classList.toggle('more-left', row.scrollLeft > 4); row.classList.toggle('more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4); };
  row.addEventListener('scroll', ends, { passive: true });
  new ResizeObserver(ends).observe(row);
  let from = null, was = 0, dragged = false;
  row.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.button) { from = e.clientX; was = row.scrollLeft; dragged = false; } });
  addEventListener('pointermove', (e) => {
    if (from === null || (!dragged && Math.abs(e.clientX - from) < 5)) return;
    dragged = true; row.classList.add('is-dragged'); row.scrollLeft = was - (e.clientX - from);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { from = null; row.classList.remove('is-dragged'); });
  row.addEventListener('dragstart', (e) => e.preventDefault());
  row.addEventListener('click', (e) => {
    if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); return; }
    const b = e.target.closest('button, label');
    // The chosen one moves to the middle, so you also see its neighbors.
    if (b) row.scrollTo({ left: b.offsetLeft - (b.offsetParent === row ? 0 : row.offsetLeft) - (row.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
  }, true);
}

/* ---------- the small desktop grows and shrinks softly ---------- */
const pc = document.querySelector('.pc');
if (pc && !calm) {
  const height = () => pc.getBoundingClientRect().height;
  let tall = height(), growing;
  new ResizeObserver(() => { tall = height(); }).observe(pc);
  pc.addEventListener('change', () => {
    const from = tall;
    growing?.cancel();
    // Looks at the end of the movement first. Then the desktop and the lines in it move together, from the first moment to the last.
    height();
    const lines = pc.getAnimations({ subtree: true }).filter((a) => a.transitionProperty === 'height' || a.transitionProperty === 'width');
    const now = lines.map((a) => a.currentTime);
    for (const a of lines) a.currentTime = a.effect.getComputedTiming().endTime - 0.01;
    const to = height();
    lines.forEach((a, i) => { a.currentTime = now[i]; });
    if (Math.abs(to - from) > 1) growing = pc.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 440, easing: 'cubic-bezier(0.4, 0, 0.1, 1)' });
  });
}

/* ---------- the clock of the small desktop ---------- */
const clocks = document.querySelectorAll('[data-clock]');
if (clocks.length) { const tick = () => { const now = new Date(), two = (n) => `${n}`.padStart(2, '0'); for (const c of clocks) c.textContent = `${two(now.getHours())}:${two(now.getMinutes())}`; }; tick(); setInterval(tick, 5000); }

/* ---------- benchmark: choose a game ---------- */
const games = document.querySelector('.games');
if (games) { // only there with two or more games
  const button = games.querySelector('button'), list = games.querySelector('ul'), options = [...list.children];
  let at = 0;
  const mark = (i) => { at = (i + options.length) % options.length; options.forEach((o, n) => o.classList.toggle('is-at', n === at)); list.setAttribute('aria-activedescendant', options[at].id); };
  const open = (yes, back) => { list.hidden = !yes; button.setAttribute('aria-expanded', yes); if (yes) { mark(options.findIndex((o) => o.ariaSelected === 'true' || o.getAttribute('aria-selected') === 'true')); list.focus({ preventScroll: true }); } else if (back) button.focus({ preventScroll: true }); };
  const panels = all('.races > div');
  // The bars do not start again: they move from the numbers of the last game to the numbers of the new one.
  const showGame = (n) => {
    const old = panels.find((x) => !x.hidden), next = panels[n]; if (old === next) return;
    const read = (el) => parseInt(el.textContent, 10), parts = (x) => ({ bars: all('.bar i', x), numbers: all('.bar b, .gain b', x) });
    const from = parts(old), to = parts(next);
    const lengths = from.bars.map((b) => (b.offsetWidth / b.parentElement.offsetWidth) * 100), before = from.numbers.map(read);
    all('.race-row', next).forEach((row) => row.classList.add('is-in'));
    panels.forEach((x) => { x.hidden = x !== next; });
    if (calm) return;
    const move = { duration: 550, easing: 'cubic-bezier(0.4, 0, 0.1, 1)' }, fade = [{ opacity: 0 }, { opacity: 1 }];
    to.bars.forEach((b, i) => b.animate([{ width: `${lengths[i] ?? 0}%` }, { width: b.style.getPropertyValue('--v') }], move));
    next.querySelector('.race-axis').animate(fade, 400);
    next.firstElementChild.animate(fade, { duration: 400, pseudoElement: '::before' });
    for (const x of [document.querySelector('.game-text'), button.querySelector('.icon'), document.getElementById('game-name')]) x.animate(fade, 300);
    for (const b of to.numbers) b.end ??= b.firstChild.data;
    const clock = to.bars[0]?.animate([], move); if (!clock) return;
    const count = () => {
      const done = clock.effect.getComputedTiming().progress ?? 1;
      to.numbers.forEach((b, i) => {
        const goal = parseInt(b.end.replace(/\D/g, ''), 10);
        b.firstChild.data = done >= 1 || !Number.isFinite(goal) || !Number.isFinite(before[i]) ? b.end : b.end.replace(/\d+/, Math.round(before[i] + (goal - before[i]) * done));
      });
      next.parentElement.ariaBusy = `${done < 1}`; // screen readers wait for the last number
      if (done < 1 && !next.hidden) requestAnimationFrame(count); else for (const b of to.numbers) b.firstChild.data = b.end;
    };
    count();
  };
  const choose = (o) => {
    options.forEach((x) => x.setAttribute('aria-selected', x === o));
    button.querySelector('.icon').replaceWith(o.querySelector('.icon').cloneNode(true));
    document.getElementById('game-name').textContent = o.dataset.name;
    document.querySelector('.game-text').textContent = o.dataset.text;
    showGame(options.indexOf(o));
    open(false, true);
  };
  button.addEventListener('click', () => open(list.hidden));
  options.forEach((o, i) => { o.addEventListener('click', () => choose(o)); o.addEventListener('pointerenter', () => mark(i)); });
  list.addEventListener('keydown', (e) => {
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (go !== undefined) mark(go); else if (e.key === 'Enter' || e.key === ' ') choose(options[at]); else if (e.key === 'Escape' || e.key === 'Tab') { open(false, e.key === 'Escape'); return; } else return;
    e.preventDefault();
  });
  list.addEventListener('focusout', (e) => { if (!games.contains(e.relatedTarget)) open(false); });
}

/* ---------- arrows: the light always runs to the end, also when the mouse leaves early ---------- */
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !calm) document.addEventListener('mouseover', (e) => {
  const el = e.target.closest?.('.btn, .card, .turn a, .ways a, .places a, .totop, .group > summary');
  if (!el || el.contains(e.relatedTarget) || el.classList.contains('is-lit') || !el.querySelector('.balls')) return;
  el.classList.add('is-lit');
  Promise.allSettled(all('.balls', el).flatMap((b) => b.getAnimations({ subtree: true })).map((a) => a.finished)).then(() => el.classList.remove('is-lit'));
});

/* ---------- cards: a soft light follows the mouse ---------- */
for (const el of all('.card, .stores li, .turn a, .wallet')) el.addEventListener('pointermove', (e) => {
  const box = el.getBoundingClientRect();
  el.style.setProperty('--x', `${e.clientX - box.left}px`);
  el.style.setProperty('--y', `${e.clientY - box.top}px`);
});

/* ---------- moving pictures rest while nobody sees them ---------- */
const awake = new IntersectionObserver((entries) => { for (const e of entries) e.target.classList.toggle('is-asleep', !e.isIntersecting); });
for (const el of all('.scene, .jam, .art, .quiet, .rest')) awake.observe(el);

/* ---------- the hills at the end of the page ---------- */
const strip = document.querySelector('.strip');
new IntersectionObserver(([e], me) => {
  if (!e.isIntersecting) return;
  me.disconnect();
  strip.firstElementChild.decode().catch(() => {}).then(() => strip.classList.add('is-in'));
}, { rootMargin: '0px 0px -30px 0px' }).observe(strip);

/* ---------- parts that come in when you scroll to them ---------- */
if (!calm) {
  const comes = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) { target.classList.add('is-in'); comes.unobserve(target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of all('.ball-mark')) { el.classList.add('waits'); comes.observe(el); }
  // The benchmark starts when you really are there, not when its edge comes in.
  const there = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) { for (const el of target.matches('.race') ? all('.race-row', target) : [target]) el.classList.add('is-in'); there.unobserve(target); }
  }, { rootMargin: '0px 0px -28% 0px' });
  for (const race of all('.race')) all('.race-row', race).forEach((el, i) => { el.style.setProperty('--r', i); el.classList.add('waits'); });
  for (const el of all('.idle > section')) { el.classList.add('waits'); there.observe(el); }
  for (const el of all('.race')) there.observe(el);
  // First measure everything, then change it: that keeps the start fast.
  const later = all('.stores ul, .steps, .cards, .places, .swap, .quiet, .three, .feature, .ways').flatMap((group) => [...group.children].map((el, i) => [el, i, el.getBoundingClientRect().top]));
  // Every section comes in softly the first time you reach it.
  for (const el of all('.section .head, .get .head, .space .head, .split, .pick, .plans-box, .lab .fps, .opened .txt, .camp .txt, .pc')) later.push([el, 0, el.getBoundingClientRect().top]);
  for (const [el, i, top] of later) {
    if (top < innerHeight) continue; // What is already on the screen stays as it is.
    el.style.setProperty('--i', i);
    el.classList.add('rise');
    comes.observe(el);
  }
}
