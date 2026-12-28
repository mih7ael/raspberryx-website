// The parts of the start page that are made from data: the berry universe (from docs/raspberry-x.json of the OS) and the measured numbers.
const only = (o) => (typeof o === 'string' && o ? (/^Not /.test(o) ? o : `${o} only`) : '');

export function readKinds(data) {
  // s: the text in the box, f0 and d: facts under it. Tweaks and apps have no description there, so they show what is changed.
  const without = (text, title) => { const rest = text.startsWith(`${title}: `) ? text.slice(title.length + 2) : text; return rest[0].toUpperCase() + rest.slice(1); };
  const kinds = [
    { key: 'tweak', title: 'Windows tweaks', icon: 'tweaks', n: data.counts.tweaks, items: data.tweaks.map((t) => ({ t: t.title, g: t.group, l: t.level, s: t.description || '', f0: `Set to ${t.value}`, d: `${t.scope}\\${t.path}\\${t.name}`, o: only(t.only) })) },
    { key: 'setting', title: 'Settings', icon: 'settings', n: data.counts.settings, items: data.settings.map((t) => ({ t: t.title, g: t.group, s: t.description || t.short, d: `Default: ${t.default}`, w: t.warning ? 1 : 0 })) },
    { key: 'app', title: 'Apps', icon: 'apps', n: data.counts.appsRemovedByDefault, items: data.apps.filter((t) => t.removedByDefault).map((t) => ({ t: t.title, g: t.group, s: t.description || 'Removed, unless you keep it.', d: t.package })) },
    { key: 'task', title: 'Background tasks', icon: 'clock', n: data.counts.tasks, items: data.tasks.map((t) => ({ t: t.title, l: t.level, s: t.description, f0: 'Turned off', d: t.folder })) },
    { key: 'command', title: 'Commands', icon: 'code', n: data.counts.commands, items: data.commands.map((t) => ({ t: t.title, l: t.level, s: without(t.description, t.title), d: t.command, o: only(t.only) })) },
    { key: 'service', title: 'Services', icon: 'chip', n: data.counts.services, items: data.services.map((t) => ({ t: t.title, l: t.level, s: t.description, f0: 'Turned off' })) },
  ];
  for (const k of kinds) if (k.n !== k.items.length) throw new Error(`raspberry-x.json counts ${k.n} ${k.title}, but has ${k.items.length}`);
  return kinds;
}

/* ---------- where each berry is ---------- */
const GAP = 25;
// Puts circles one after the other on a spiral, as close to the middle as they fit.
function pack(circles, wide, placed = []) {
  for (const c of circles) for (let n = 0; ; n++) {
    const a = n * 0.35, far = n * 1.6;
    c.x = Math.cos(a) * far * wide; c.y = Math.sin(a) * far;
    if (placed.every((d) => Math.hypot(d.x - c.x, d.y - c.y) >= d.r + c.r)) { placed.push(c); break; }
  }
}
const big = (a, b) => b.r - a.r;
export function layout(kinds) {
  const stars = kinds.map((kind, k) => {
    const names = [...new Set(kind.items.map((i) => i.g ?? ''))];
    const topics = names.map((name) => { const items = kind.items.filter((i) => (i.g ?? '') === name); return { name, items, r: GAP * Math.sqrt(items.length + 1) + 20, x: 0, y: 0 }; });
    if (topics.length > 1) pack([...topics].sort(big), 1.15, [{ x: 0, y: 0, r: 74 }]);
    else topics[0].r = GAP * Math.sqrt(topics[0].items.length + 9) + 14;
    return { kind, k, topics, r: Math.max(...topics.map((t) => Math.hypot(t.x, t.y) + t.r)) + 40 };
  });
  pack([...stars].sort(big), 1.6);
  const hubs = [], topics = [], nodes = [], round = Math.round;
  for (const s of stars) {
    hubs.push({ key: s.kind.key, title: s.kind.title, n: s.kind.items.length, x: round(s.x), y: round(s.y), r: round(s.r) });
    const single = s.topics.length === 1;
    for (const t of s.topics) {
      const id = single ? -1 : topics.push({ k: s.k, t: t.name, n: t.items.length, x: round(s.x + t.x), y: round(s.y + t.y), r: round(t.r) }) - 1;
      t.items.forEach((item, i) => {
        const a = i * 2.399963, far = GAP * Math.sqrt(i + (single ? 9 : 1.6)), { g, ...rest } = item;
        for (const key of Object.keys(rest)) if (!rest[key]) delete rest[key];
        nodes.push({ k: s.k, p: id, x: round(s.x + t.x + Math.cos(a) * far), y: round(s.y + t.y + Math.sin(a) * far), ...rest });
      });
    }
  }
  return { hubs, topics, nodes };
}

export const universeHtml = (kinds, icon) => `<div class="stage" id="stage">
<canvas aria-hidden="true"></canvas>
<div class="stage-top" hidden><div class="find">${icon('search')}<input id="q" type="search" placeholder="Search the universe" aria-label="Search every part of Raspberry X" autocomplete="off" spellcheck="false"><ul class="found" hidden></ul></div>
<div class="kinds" role="group" aria-label="Fly to"><button type="button" data-kind="all" aria-pressed="true">${icon('universe')}All<i>${kinds.reduce((n, k) => n + k.items.length, 0)}</i></button>${kinds.map((k) => `<button type="button" data-kind="${k.key}" aria-pressed="false"><em class="b-${k.key}"></em>${k.title}<i>${k.items.length}</i></button>`).join('')}</div></div>
<div class="zoom" hidden><button type="button" data-zoom="in" aria-label="Closer">${icon('plus')}</button><button type="button" data-zoom="out" aria-label="Farther away">${icon('minus')}</button></div>
<div class="tip" role="status"><p class="tip-kind"></p><p class="tip-title"></p><p class="tip-text"></p><p class="tip-detail"></p></div>
<noscript><p class="no-stage">The universe needs JavaScript. The lists below have the same information.</p></noscript>
</div>
<div class="wrap lists"><span>You like lists more?</span>${[['tweaks', 'Tweaks'], ['settings', 'Settings'], ['apps', 'Apps'], ['services', 'Services and tasks']].map(([f, t]) => `<a class="btn btn-second btn-small" href="/docs/os/catalog/${f}/"><span>${t}</span>${icon('arrow', 'go')}</a>`).join('')}</div>`;

/* ---------- choose RX OS: a small Raspberry X Manager that you can use ---------- */
// The names and texts come from docs/raspberry-x.json, so they are always the ones of the newest app. The switches work without any script.
export function chooseHtml(data, esc, icon) {
  const setting = (id, title, on) => { const s = data.settings.find((x) => x.title === title); return s && { id, title, text: s.short.split(/(?<=\.) /)[0], on, risky: !!s.warning }; };
  const app = (id, title, level) => { const a = data.apps.find((x) => x.title === title); return a && { id, title, text: a.package, level }; };
  // Only things that the Windows Settings do not have. Each one changes something that you can see.
  const pages = [
    ['look', 'Customization', 'palette', 'Change what the Windows Settings do not let you change.', [setting('menu', 'Full right-click menu'), setting('owner', 'Take ownership'), setting('gallery', 'Gallery in the side list', 1), setting('home', 'Home in the side list', 1), setting('lock', 'Lock screen', 1)]],
    ['system', 'System', 'monitor', 'Know what your PC is doing.', [setting('crash', 'Details on the crash screen'), setting('verbose', 'Details while starting'), setting('down', 'Shut down faster')]],
    ['apps', 'Apps', 'apps', 'In most countries, the Windows Settings cannot remove these.', [{ id: 'edge', title: 'Microsoft Edge', text: 'Apps that use WebView2 keep working', level: 'Feature off' }, app('store', 'Microsoft Store', 'Feature off'), app('phone', 'Phone Link', 'Safe')]],
    ['privacy', 'Privacy', 'shield', 'Raspberry X warns you when a switch is risky.', [setting('defender', 'Microsoft Defender', 1), setting('cpu', 'Processor protections', 1), setting('reports', 'Malware removal reports', 1)]],
    ['updates', 'Updates', 'download', 'Windows only lets you pause them. Here you decide.', [{ ...setting('upd', 'Windows updates'), choices: ['Automatic', 'Only by me', 'Off'] }, setting('drivers', 'Drivers from Windows Update', 1), setting('restart', 'Restart by itself for updates', 1)]],
  ];
  const badge = (r) => (r.choices ? `<i class="lv is-risky">${icon('warning')}Has risky choices</i>` : r.risky ? `<i class="lv is-risky">${icon('warning')}Risky to turn off</i>` : r.level === 'Safe' ? `<i class="lv is-safe">${icon('check')}Safe</i>` : r.level ? `<i class="lv">${icon('info')}${r.level}</i>` : '');
  const words = (r) => `<span class="rx-words"><b>${esc(r.title)}${badge(r)}</b><small>${esc(r.text ?? '')}</small></span>`;
  const row = (r) => (r.choices ? `<li class="rx-pick" role="radiogroup" aria-label="${esc(r.title)}">${words(r)}<span class="rx-seg">${r.choices.map((c, i) => `<label><input type="radio" name="c-${r.id}" id="c-${r.id}-${i}"${i ? '' : ' checked'}><span>${c}</span></label>`).join('')}</span></li>`
    : `<li><label>${words(r)}<input type="checkbox" role="switch" id="c-${r.id}"${r.on ? ' checked' : ''}></label></li>`);
  const icons = [['edge', 'microsoftedge', 'Microsoft Edge', 'blue'], ['store', 'microsoftstore', 'Microsoft Store', 'blue'], ['phone', 'chat', 'Phone Link', 'violet']];
  const folder = '<svg class="icon" viewBox="0 0 24 24"><path d="M2 6.5A2.5 2.5 0 0 1 4.5 4h4.7l2.6 2.6h7.7A2.5 2.5 0 0 1 22 9.1V18a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18z" fill="#e0a22c"/><path d="M2 10.5A1.5 1.5 0 0 1 3.5 9h17a1.5 1.5 0 0 1 1.5 1.5V18a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18z" fill="#ffd166"/></svg>';
  const state = (name, sign, ...values) => `<li>${icon(sign)}<b>${name}</b>${values.map(([cls, text]) => `<span class="${cls}">${text}</span>`).join('')}</li>`;
  return `<div class="pc">
<img class="pc-hills" src="/img/hills-card.webp" alt="" width="1920" height="1200" loading="lazy">
<div class="pc-left" aria-hidden="true"><ul class="pc-icons"><li><span class="pc-sign">${icon('trash')}</span><span>Recycle Bin</span></li>${icons.map(([id, sign, name, color]) => `<li class="gone-${id}"><span class="pc-sign">${icon(sign, color)}</span><span>${name}</span></li>`).join('')}</ul>
<div class="pc-cards"><div class="pc-files on-look"><p>${icon('folder')}File Explorer</p><ul>${[['home', 'Home', 'is-home'], ['image', 'Gallery', 'is-gallery'], ['monitor', 'This PC', ''], ['download', 'Downloads', '']].map(([sign, name, cls]) => `<li class="${cls}">${icon(sign)}${name}</li>`).join('')}</ul><div>${folder.repeat(6)}</div></div>
<div class="pc-start on-look"><div class="is-lock"><img src="/img/hills-card.webp" alt="" width="1920" height="1200" loading="lazy"><b data-clock>16:28</b></div><div><img src="/img/hills-card.webp" alt="" width="1920" height="1200" loading="lazy"><i><img src="/img/mark.svg" alt="" width="20" height="20"></i><span>Password</span></div></div>
<ul class="pc-menu on-look">${[['image', 'View'], ['list', 'Sort by'], ['refresh', 'Refresh'], ['folder', 'New'], ['copy', 'Paste shortcut', 'is-menu'], ['code', 'Open in Terminal', 'is-menu'], ['monitor', 'Display settings', 'is-menu'], ['key', 'Take ownership', 'is-owner'], ['more', 'Show more options', 'no-menu']].map(([sign, name, cls = '']) => `<li class="${cls}">${icon(sign)}${name}</li>`).join('')}</ul>
<div class="pc-crash on-system"><b>:(</b><p>Your PC had a problem and starts again.</p><p class="is-crash">Error 0x0000009F<br>0x00000003 0xFFFFE00F1A2B</p></div>
<div class="pc-boot on-system">${icon('loader')}<span class="no-verbose">Please wait</span><span class="is-verbose">Starting the User Profile Service</span></div>
<div class="pc-card on-system"><p>${icon('monitor')}Shutdown</p><ul>${state('Slow apps get', 'clock', ['no-down', '20 seconds'], ['is-down', '5 seconds'])}</ul></div>
<div class="pc-card on-apps"><p>${icon('monitor')}This PC</p><ul>${state('Microsoft Edge', 'globe', ['no-edge', 'Installed'], ['is-edge', 'Removed'])}${state('Microsoft Store', 'bag', ['no-store', 'Installed'], ['is-store', 'Removed'])}${state('Phone Link', 'chat', ['no-phone', 'Installed'], ['is-phone', 'Removed'])}</ul></div>
<div class="pc-card on-privacy"><p>${icon('monitor')}This PC</p><ul>${state('Defender', 'shield', ['is-defender', 'On'], ['no-defender risk', 'Off, no virus protection'])}${state('Processor', 'chip', ['is-cpu', 'Protected'], ['no-cpu risk', 'Not protected'])}${state('Malware tool', 'upload', ['is-reports', 'Tells Microsoft'], ['no-reports', 'Keeps it to itself'])}</ul></div>
<div class="pc-card on-updates"><p>${icon('monitor')}This PC</p><ul>${state('Updates', 'refresh', ['upd-0', 'Automatic'], ['upd-1', 'Only by you'], ['upd-2 risk', 'Off, no security fixes'])}${state('Drivers', 'chip', ['is-drivers', 'From Windows'], ['no-drivers', 'Your own'])}${state('After updates', 'clock', ['is-restart', 'Restarts by itself'], ['no-restart', 'Waits for you'])}</ul></div></div></div>
<fieldset class="rx"><legend class="vh">Try Raspberry X Manager</legend>
<div class="rx-side"><img src="/img/logo-manager.svg" alt="Raspberry X Manager" width="140" height="38"><div class="rx-nav" role="radiogroup" aria-label="Page">${pages.map(([id, name, sign]) => `<label><input type="radio" name="c-page" id="c-page-${id}"${id === 'look' ? ' checked' : ''}>${icon(sign)}<span>${name}</span></label>`).join('')}</div></div>
<div class="rx-main"><span class="rx-top" aria-hidden="true">${icon('minus')}${icon('maximize')}${icon('x')}</span>
${pages.map(([id, name, , text, rows]) => `<div class="rx-page p-${id}"><h3>${name}</h3><p>${text}</p><ul>${rows.filter((r) => r?.title).map(row).join('')}</ul></div>`).join('\n')}</div></fieldset>
<div class="pc-bar" aria-hidden="true"><span class="pc-apps"><span>${icon('windows11', 'blue')}</span><span>${icon('search')}</span><span>${folder}</span><span class="gone-edge">${icon('microsoftedge', 'blue')}</span><span class="gone-store">${icon('microsoftstore', 'blue')}</span><span class="is-now"><img src="/img/mark.svg" alt="" width="20" height="20"></span></span><span class="pc-clock"><span data-clock>16:28</span></span></div>
</div>`;
}

/* ---------- the benchmark against normal Windows: src/benchmark.json ---------- */
// A number that is null shows "Soon" and gets no diagram.
const n1 = (v) => +v.toFixed(1);
const SOON = 'Soon';
const WHO = [['raspberry', 'RX OS', 'ours-is'], ['windows', 'Normal Windows', 'win-is']];

// The bars of one game: the lows first, because they show the drops, then the average. Always RX OS above Normal Windows. All bars use the same scale.
function bars(g, esc) {
  const isEst = (k) => !!g.estimated?.includes(k), names = [...new Set(WHO.flatMap(([k]) => Object.keys(g.lows?.[k] ?? {})))];
  const rows = [...names.map((n) => [n, { raspberry: g.lows?.raspberry?.[n] ?? null, windows: g.lows?.windows?.[n] ?? null }]), ['Average', { raspberry: g.raspberry, windows: g.windows }]];
  const max = Math.ceil((Math.max(...rows.flatMap(([, v]) => [v.raspberry ?? 0, v.windows ?? 0])) * 1.02) / 100) * 100;
  const more = (v) => { if (v.raspberry === null || !v.windows) return ''; const p = Math.round((v.raspberry / v.windows - 1) * 100); return `<p class="gain"><b>${g.estimated?.length ? '~' : ''}${Math.abs(p)}%</b><span>${p < 0 ? 'less' : 'more'} FPS</span></p>`; };
  const bar = (v, [k, name, cls]) => `<div class="bar ${cls}"><span class="vh">${name}: </span>${v[k] === null ? '' : `<i style="--v:${n1((v[k] / max) * 100)}%"></i>`}<b>${v[k] === null ? SOON : `${isEst(k) ? '~' : ''}${v[k]}`}<span class="vh"> FPS</span></b></div>`;
  const steps = Array.from({ length: max / 100 + 1 }, (_, i) => i * 100);
  return `<div class="race" style="--steps:${max / 100}">${rows.map(([name, v]) => `<div class="race-row"><h4>${esc(name)}</h4><div class="track">${WHO.map((w) => bar(v, w)).join('')}</div>${more(v)}</div>`).join('')}<div class="race-axis" aria-hidden="true">${steps.map((s) => `<span>${s}</span>`).join('')}</div></div>`;
}

// RAM: a hill that goes down from normal Windows to RX OS. The height is the memory in use.
function slide(ram) {
  const top = Math.ceil(Math.max(ram.windows, ram.raspberry) / 2) * 2, y = (v) => n1(196 - (v / top) * 168), a = y(ram.windows), b = y(ram.raspberry), m = n1((a + b) / 2);
  const road = (up) => `M30 ${n1(a - up)}H118C188 ${n1(a - up)} 176 ${n1(b - up)} 252 ${n1(b - up)}H`;
  let lines = ''; for (let v = 0; v <= top; v += 2) lines += `<path class="grid" d="M30 ${y(v)}H410"/><text x="20" y="${y(v) + 5}" text-anchor="end">${v}</text>`;
  return `<svg class="hill" viewBox="0 0 420 210" aria-hidden="true"><defs><linearGradient id="hill-fill" gradientUnits="userSpaceOnUse" x1="110" x2="260" y1="0" y2="0"><stop offset="0" stop-color="#a3959a"/><stop offset="1" stop-color="#f4284b"/></linearGradient><linearGradient id="hill-dark" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#020102" stop-opacity="0"/><stop offset="1" stop-color="#020102" stop-opacity=".62"/></linearGradient></defs>${lines}
<path d="${road(0)}410V196H30z" fill="url(#hill-fill)" opacity=".5"/><path d="${road(0)}410V196H30z" fill="url(#hill-dark)"/><path class="road" d="${road(0)}410" pathLength="1" stroke="url(#hill-fill)"/>
<path class="free" d="M262 ${a}h12M268 ${a}V${n1(b - 6)}M262 ${n1(b - 6)}h12"/><text class="free-text" x="284" y="${n1(m - 4)}">~${n1(ram.windows - ram.raspberry)} GB</text><text x="284" y="${n1(m + 18)}">more free</text>
<g class="roller" style="offset-path:path('${road(10)}392')">${berry(10)}</g></svg>`;
}
const berry = (r) => `<circle r="${r}" fill="#a50d30"/>${[[0, -0.52], [-0.5, -0.12], [0.5, -0.12], [-0.3, 0.46], [0.3, 0.46], [0, 0.02]].map(([x, y]) => `<circle cx="${n1(x * r)}" cy="${n1(y * r)}" r="${n1(r * 0.37)}" fill="#f4284b"/>`).join('')}`;

// CPU: one turning gear for each percent of work, and a raspberry that sleeps because it has nothing to do.
function gears(cpu) {
  const [low, n] = [cpu.windows].flat().length > 1 ? cpu.windows : [cpu.windows, Math.round(cpu.windows)], teeth = 10, R = 27, r = 20.5;
  const shape = Array.from({ length: teeth }, (_, i) => [[-0.3, r], [-0.17, R], [0.17, R], [0.3, r]].map(([o, q]) => { const t = ((i + o) * 2 * Math.PI) / teeth; return `${n1(q * Math.cos(t))} ${n1(q * Math.sin(t))}`; }).join('L')).join('L');
  const wheels = Array.from({ length: n }, (_, i) => { const x = 48 + i * 40, y = i % 2 ? 117 : 153; return `<g transform="translate(${x} ${y})"${i >= low ? ' opacity=".38"' : ''}><g class="gear${i % 2 ? ' back' : ''}"><path d="M${shape}zM9 0A9 9 0 1 0 -9 0A9 9 0 1 0 9 0z" fill-rule="evenodd" transform="rotate(${i % 2 ? 18 : 0})"/></g></g>`; }).join('');
  const rows = [[4, 0], [5, 1], [6, 2], [5, 3], [4, 4], [3, 5], [1, 6]], balls = rows.map(([c, k]) => Array.from({ length: c }, (_, i) => `<circle cx="${n1((i - (c - 1) / 2) * 15)}" cy="${n1(-81 + k * 12.4)}" r="9.6"/>`).join('')).join('');
  const nap = [cpu.raspberry].flat()[0] < 1;
  // More than 5 gears get smaller, so they do not touch the raspberry.
  const size = n > 5 ? n1(2400 / (n * 40 + 22)) / 10 : 1;
  return `<svg class="work" viewBox="0 0 420 210" aria-hidden="true"><defs><radialGradient id="nap-ball" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#ff6a82"/><stop offset=".5" stop-color="#da1340"/><stop offset="1" stop-color="#7d0a27"/></radialGradient></defs>
<path class="ground" d="M14 182H${n1(Math.min(n * 40 + 42, 254))}M270 182H398"/>${size < 1 ? `<g transform="translate(6 ${n1(182 * (1 - size))}) scale(${size})">${wheels}</g>` : wheels}
${nap ? `<g transform="translate(334 178)"><g class="nap"><g fill="url(#nap-ball)">${balls}</g><path d="M0 -86C-12 -103 -29 -101 -38 -92C-27 -88 -20 -80 -4 -81C-13 -76 -14 -70 -12 -65C-3 -67 1 -74 1 -81C4 -73 10 -67 18 -66C18 -73 13 -78 6 -81C20 -79 29 -84 36 -94C24 -101 10 -101 0 -86z" fill="#5f8a4e"/><path class="shut" d="M-22 -44q6.5 6 13 0M9 -44q6.5 6 13 0M-4 -31q4 3.5 8 0"/></g></g><g class="zzz"><text x="376" y="92">z</text><text x="389" y="68">z</text><text x="402" y="40">z</text></g>` : `<g class="ours-gear">${Array.from({ length: Math.round([cpu.raspberry].flat().at(-1)) }, (_, i) => `<g transform="translate(${278 + i * 40} ${i % 2 ? 117 : 153})"><path d="M${shape}zM9 0A9 9 0 1 0 -9 0A9 9 0 1 0 9 0z" fill-rule="evenodd"/></g>`).join('')}</g>`}</svg>`;
}

// more: the page of the docs with the whole test, only when it exists.
export const benchmarkHtml = (bench, esc, icon, more) => {
  const { games, ram, cpu } = bench, first = games[0];
  const val = (item, k, unit) => (item[k] === null ? SOON : `${item.about?.includes(k) ? '~' : ''}${[item[k]].flat().join('–')}${unit}`);
  const pick = (g, i) => `<li role="option" id="game-${i}" aria-selected="${i === 0}" data-name="${esc(g.name)}" data-text="${esc(g.text)}">${icon(g.icon)}<span>${esc(g.name)}</span></li>`;
  // One game: only its name. More games: a list to choose from.
  const chooser = games.length === 1 ? `<p class="game-now is-only">${icon(first.icon)}<span>${esc(first.name)}</span></p>`
    : `<div class="games"><button type="button" class="game-now" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="fps-title game-name">${icon(first.icon)}<span id="game-name">${esc(first.name)}</span>${icon('chevronDown', 'game-arrow')}</button><ul class="game-list" role="listbox" aria-labelledby="fps-title" tabindex="-1" hidden>${games.map(pick).join('')}</ul></div>`;
  const est = games.some((g) => g.estimated?.length);
  const card = (cls, title, item, unit, draw, text) => `<section class="${cls}">${item.windows === null || item.raspberry === null ? '' : draw(item)}
<div class="ends"><p class="win-is"><span>Normal Windows</span><b>${val(item, 'windows', unit)}</b></p><p class="ours-is"><span>RX OS</span><b>${val(item, 'raspberry', unit)}</b></p></div>
<h3>${title}</h3><p>${text}</p></section>`;
  return `<div class="lab">
<div class="fps"><div class="fps-head"><div><h3 id="fps-title">FPS in</h3>
${chooser}
<p class="game-text">${esc(first.text)}</p></div>
<ul class="keys"><li class="ours-is">RX OS</li><li class="win-is">Normal Windows</li></ul></div>
<div class="races" aria-live="polite">${games.map((g, i) => `<div data-game="${i}"${i ? ' hidden' : ''}>${bars(g, esc)}</div>`).join('')}</div>
<p class="fps-note">${bench.result ? `<b>${esc(bench.result)}</b> Its FPS dropped less. ` : ''}The 1% Low is the most important number here: it shows the slowest moments of the game. A higher Low means fewer drops, and you feel that more than a higher average.${est ? ' Numbers with ~ are estimated.' : ''}</p></div>
<div class="idle">
${card('ram-part', 'RAM after the start', ram, ' GB', slide, `More memory stays free for your games. This PC has ${ram.size} GB.`)}
${card('cpu-part rest', 'CPU while you do nothing', cpu, '%', gears, `One gear is 1% of the processor. ${Array.isArray(cpu.raspberry) ? 'It goes up and down on both, but RX OS needs less.' : `${Array.isArray(cpu.windows) ? 'On Normal Windows it goes up and down all the time, on' : 'On'} RX OS it can rest.`}`)}
</div>
<p class="lab-note"><b>${esc(bench.note)}</b> ${esc(bench.pc)}.${[...games, ram, cpu].some((x) => x.raspberry === null) ? ' More tests of RX OS come next.' : ''}${bench.method ? `<br>${esc(bench.method)}` : ''}</p>${more ? `<p class="mid lab-more"><a class="btn btn-second" href="${more}"><span>See the full Benchmark</span>${icon('arrow', 'go')}</a></p>` : ''}</div>`;
};
