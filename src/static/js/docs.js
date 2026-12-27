// Search in the docs. The index is made by the build and loaded when you use the search.
const root = document.documentElement.dataset.root;
const input = document.querySelector('#docs-search');
const hits = document.querySelector('#hits');
const live = document.querySelector('#hits-status');
let index;

async function load() {
  index ??= fetch(`${root}js/search-index.json`).then((r) => r.json());
  try { return await index; } catch { index = undefined; return []; }
}
function rank(item, words, whole) {
  const title = item.t.toLowerCase(), rest = `${item.p} ${item.x}`.toLowerCase();
  let score = 0;
  for (const w of words) {
    if (title.includes(w)) score += 10; else if (rest.includes(w)) score += 1; else return 0;
  }
  if (title === whole) score += 40; else if (title.startsWith(whole)) score += 20; else if (title.includes(whole)) score += 8;
  return score + (item.h ? 3 : 0);
}
async function search() {
  const whole = input.value.trim().toLowerCase();
  if (whole.length < 2) { hits.hidden = true; live.textContent = ''; return; }
  const words = whole.split(/\s+/);
  const found = (await load()).map((item) => [rank(item, words, whole), item]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 30);
  if (input.value.trim().toLowerCase() !== whole) return;
  hits.replaceChildren(...found.map(([, item]) => {
    const a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span');
    a.href = root + item.u;
    b.textContent = item.t;
    s.textContent = item.t === item.p ? item.x : `${item.p}${item.x ? `: ${item.x}` : ''}`;
    a.append(b, s);
    return a;
  }));
  if (!found.length) {
    const p = document.createElement('p');
    p.textContent = 'Nothing found. Try another word, or ask on Discord.';
    hits.append(p);
  }
  hits.hidden = false;
  live.textContent = `${found.length} results`;
}
input.addEventListener('focus', load, { once: true });
input.addEventListener('input', search);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') hits.querySelector('a')?.click();
  if (e.key === 'ArrowDown') { e.preventDefault(); hits.querySelector('a')?.focus(); }
});
hits.addEventListener('keydown', (e) => {
  const to = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
  if (to) { e.preventDefault(); (document.activeElement[to] ?? input).focus(); }
});
const box = document.querySelector('.search');
box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { hits.hidden = true; input.focus(); } });
document.addEventListener('click', (e) => { if (!box.contains(e.target) || e.target.closest('.hits a')) hits.hidden = true; });

// The menu and its groups open and close softly. The page gets its new layout only once.
// During the movement everything below just slides, so it also runs well on slow phones.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let now = null; // the menu that moves at the moment
  for (const menu of document.querySelectorAll('.side, .side .group')) menu.querySelector(':scope > summary').addEventListener('click', (e) => {
    e.preventDefault();
    let from = null;
    if (now?.menu === menu) { from = now.hidden(); now.stop(); } else now?.finish();
    const opens = !menu.open || menu.classList.contains('is-closing'), chain = [];
    for (let el = menu; el && !el.matches('.docs'); el = el.parentElement) chain.push(el);
    menu.open = false; const small = chain.map((el) => el.offsetHeight);
    menu.open = true; const size = menu.offsetHeight - small[0];
    menu.classList.toggle('is-closing', !opens);
    const start = from ?? (opens ? size : 0), end = opens ? 0 : size;
    const time = { duration: Math.min(320, 200 + size * 0.25), easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' }, moves = [];
    // Every part that got taller is cut off at the bottom, and everything after it slides.
    for (const [i, el] of chain.entries()) {
      if (i && el.offsetHeight === small[i]) break; // this one has a fixed height and scrolls inside
      moves.push(el.animate({ clipPath: [`inset(0 0 ${start}px)`, `inset(0 0 ${end}px)`] }, time));
      for (let next = el.nextElementSibling; next; next = next.nextElementSibling) moves.push(next.animate({ transform: [`translateY(${-start}px)`, `translateY(${-end}px)`] }, time));
    }
    const mine = now = {
      menu, hidden: () => start + (end - start) * (moves[0].effect.getComputedTiming().progress ?? 1),
      stop: () => { now = null; moves.forEach((m) => m.cancel()); },
      finish: () => { menu.open = opens; menu.classList.remove('is-closing'); mine.stop(); },
    };
    moves[0].onfinish = () => { if (now === mine) mine.finish(); };
  });
}

for (const pre of document.querySelectorAll('.doc pre')) {
  const wrap = document.createElement('div'), button = document.createElement('button');
  wrap.className = 'copy';
  button.type = 'button';
  button.textContent = 'Copy';
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pre.textContent.trim()); button.textContent = 'Copied'; } catch { button.textContent = 'Not possible'; }
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
  pre.replaceWith(wrap);
  wrap.append(pre, button);
}

/* Ctrl + K opens the search. */
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); }
});

/* The heading you are reading is marked in the list on the right. */
const marks = new Map([...document.querySelectorAll('.toc a')].map((a) => [document.getElementById(decodeURIComponent(a.hash.slice(1))), a]));
if (marks.size) {
  const heads = [...marks.keys()];
  const mark = () => {
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const now = end && scrollY > 0 ? heads.at(-1) : heads.findLast((h) => h.getBoundingClientRect().top < 140) ?? heads[0];
    for (const [h, a] of marks) a.classList.toggle('is-here', h === now);
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}
const share = document.querySelector('.copy-link');
if (share) {
  share.hidden = false;
  share.addEventListener('click', async () => {
    const label = share.querySelector('span');
    try { await navigator.clipboard.writeText(document.querySelector('link[rel="canonical"]').href + location.hash); label.textContent = 'Link copied'; } catch { label.textContent = 'Not possible here'; }
    setTimeout(() => { label.textContent = 'Copy link'; }, 1800);
  });
}
// The open page is visible in a long side menu.
document.querySelector('.side [aria-current]')?.scrollIntoView({ block: 'nearest' });
