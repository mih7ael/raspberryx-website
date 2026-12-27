// Builds the website into the folder "site": plain HTML, CSS and JavaScript.
//   node build.mjs             for raspberryx.net
//   node build.mjs --relative  links that also work in a subfolder (used for previews), into "site-preview"
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import qrcode from 'qrcode-generator';
import { benchmarkHtml, chooseHtml, layout as universe, readKinds, universeHtml } from './parts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const relative = process.argv.includes('--relative');
const out = join(here, relative ? 'site-preview' : 'site');
rmSync(out, { recursive: true, force: true });
const read = (...p) => readFileSync(join(here, ...p), 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
const SITE = 'https://raspberryx.net/';
const REPO = { os: 'https://github.com/mih7ael/raspberry-x-os/blob/main/', launcher: 'https://github.com/mih7ael/raspberry-x-launcher/blob/main/' };

// The docs and the data always come fresh from GitHub: "docs" of raspberry-x-os (with raspberry-x.json) and "docs" of raspberry-x-launcher.
// They go into a temporary folder, so no old copy can get into the website. Needs git and internet.
const work = mkdtempSync(join(tmpdir(), 'raspberryx-'));
process.on('exit', () => { try { rmSync(work, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the system deletes it later */ } });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
const sources = {}, repoFiles = {};
for (const [product, name] of [['os', 'raspberry-x-os'], ['launcher', 'raspberry-x-launcher']]) {
  const to = join(work, product);
  try {
    git('clone', '--quiet', '--depth', '1', '--filter=blob:none', '--sparse', `https://github.com/mih7ael/${name}.git`, to);
    git('-C', to, 'sparse-checkout', 'set', 'docs');
    sources[name] = git('-C', to, 'rev-parse', 'HEAD:docs');
    repoFiles[name] = git('-C', to, '-c', 'core.quotepath=off', 'ls-tree', '-r', '-t', '--name-only', 'HEAD').split('\n');
  } catch (e) {
    console.error(e.code === 'ENOENT' ? 'Git is missing. Install it from https://git-scm.com and try again.' : `The docs of ${name} could not be read from GitHub. Is there internet?\n${e.stderr ?? e.message}`);
    process.exit(1);
  }
}
const docsDir = (product) => join(work, product, 'docs');
const readDoc = (product, file) => readFileSync(join(docsDir(product), file), 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
// The robot on GitHub sees in this file if the docs are new.
writeFileSync(join(here, 'src', 'sources.json'), JSON.stringify(sources, null, 2) + '\n');

/* ---------- small helpers ---------- */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (html) => html.replace(/<svg.*?<\/svg>/gs, '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Line icons from the launcher and the Manager. brands.json has the logos of other companies (from simple-icons, Xbox and Amazon from svgrepo.com).
const lines = JSON.parse(read('src', 'icons.json'));
const solid = JSON.parse(read('src', 'brands.json'));
const icon = (n, cls = '') => { if (!lines[n] && !solid[n]) throw new Error(`No icon ${n}`); return lines[n]
  ? `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${lines[n]}</svg>`
  : `<svg class="icon solid ${cls}" viewBox="${solid[n][0]}" aria-hidden="true"><path d="${solid[n][1]}"${solid[n][2] ? ` fill-rule="${solid[n][2]}"` : ''}/></svg>`; };
// A picture of an app, taken from the docs on GitHub: when the picture there changes, the website shows the new one by itself.
// If it is gone, the page is built without it, so new docs never get stuck.
const pictures = new Map(); // Only pictures that a page really shows are copied.
const SHOT = { os: 'images/manager-start.webp', launcher: 'home.webp' };
const shotUrl = (product) => `img/docs/${product === 'os' ? '' : `${product}/`}${SHOT[product].replace(/^images\//, '')}`;
const hasShot = (product) => existsSync(join(docsDir(product), SHOT[product]));
function webpSize(file) {
  const b = readFileSync(file), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
function shot(product, label) {
  if (!hasShot(product)) { console.warn(`No picture ${SHOT[product]} in the docs of ${product}`); return ''; }
  const file = join(docsDir(product), SHOT[product]), [w, h] = webpSize(file);
  pictures.set(shotUrl(product), file);
  return `<div class="app"><img src="/${shotUrl(product)}" alt="${esc(label)}" width="${w}" height="${h}" fetchpriority="high"></div>`;
}

/* ---------- links ---------- */
// Pages are written with links like /os/. For previews they become relative.
const local = (url, from) => {
  if (!relative) return url;
  const [, path, hash] = url.match(/^\/([^#]*)(#.*)?$/);
  const file = path === '' || path.endsWith('/') ? `${path}index.html` : path;
  return (posix.relative(posix.dirname(`/${from}`), `/${file}`) || posix.basename(file)) + (hash ?? '');
};
const fileOf = (path) => (path === '' || path.endsWith('/') ? `${path}index.html` : path);
const rootOf = (path) => (relative ? '../'.repeat(fileOf(path).split('/').length - 1) || './' : '/');

/* ---------- every part of Raspberry X, from docs/raspberry-x.json ---------- */
const osData = JSON.parse(readDoc('os', 'raspberry-x.json'));
const kinds = readKinds(osData);
const count = (k) => kinds.find((x) => x.key === k).items.length;
const total = kinds.reduce((n, k) => n + k.items.length, 0);

/* ---------- support: write the addresses into src/support.json ---------- */
const wallets = JSON.parse(read('src', 'support.json'));
const looksRight = { bitcoin: /^(bc1[a-z0-9]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/, ethereum: /^0x[0-9a-fA-F]{40}$/, solana: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ };
// The QR code is made from the same address, so the two can never differ.
// Level H still works when 30 % is covered, so the logo in the middle does no harm. Keep it dark on light: some wallet apps cannot read the other way round.
const qr = (text, label, logo) => {
  const code = qrcode(0, 'H'); code.addData(text); code.make();
  const n = code.getModuleCount(), mid = (n - 1) / 2, edge = 4; let d = '';
  const eye = (x, y) => (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!code.isDark(y, x) || eye(x, y) || Math.hypot(x - mid, y - mid) < 5.4) continue;
    d += `M${+(x + edge + 0).toFixed(2)} ${y + edge + 0.5}a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0`;
  }
  const eyes = [[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => `<rect class="qr-ring" x="${x + edge + 0.5}" y="${y + edge + 0.5}" width="6" height="6" rx="1"/><rect class="qr-eye" x="${x + edge + 2}" y="${y + edge + 2}" width="3" height="3" rx="0.5"/>`).join('');
  return `<div class="qr"><svg viewBox="0 0 ${n + 2 * edge} ${n + 2 * edge}" role="img" aria-label="${label}"><path d="${d}"/>${eyes}</svg><span class="is-${logo}">${icon(logo)}</span></div>`;
};
const walletsHtml = () => `<div class="wallets">${[['bitcoin', 'Bitcoin', 'BTC'], ['ethereum', 'Ethereum', 'ETH'], ['solana', 'Solana', 'SOL']].map(([k, name, short]) => {
  const address = wallets[k];
  if (address && !looksRight[k].test(address)) throw new Error(`The ${name} address in src/support.json does not look right`);
  return `<section class="wallet"><h2>${icon(k)}${name}<span>${short}</span></h2>${address ? `${qr(`${k}:${address}`, `QR code of the ${name} address`, k)}<code>${address}</code><p class="muted small">Only send ${short} on the ${name} network.</p><button class="btn btn-main" type="button" data-copy="${address}" hidden>${icon('copy')}<span>Copy address</span></button>` : '<p class="soon">The address comes soon.</p>'}</section>`;
}).join('')}</div>`;

/* ---------- the latest versions ---------- */
// The build asks GitHub and remembers the answer, so the number is in the page from the start. site.js asks again later.
const releases = JSON.parse(read('src', 'releases.json'));
for (const name of Object.keys(releases)) {
  try {
    const { tag_name, assets = [] } = await (await fetch(`https://api.github.com/repos/mih7ael/${name}/releases/latest`, { headers: process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}, signal: AbortSignal.timeout(4000) })).json();
    if (!/^v?\d+\.\d+/.test(tag_name ?? '')) continue;
    releases[name].version = tag_name;
    const setup = assets.map((a) => a.browser_download_url).find((u) => u.startsWith(`https://github.com/mih7ael/${name}/releases/download/`) && u.endsWith('x64-setup.exe'));
    if (setup && releases[name].setup) releases[name].setup = setup;
  } catch { /* no internet: the saved number stays */ }
}
writeFileSync(join(here, 'src', 'releases.json'), JSON.stringify(releases, null, 2) + '\n');

/* ---------- art ---------- */
const hills = `<div class="scene" aria-hidden="true"><span class="rise-glow"></span>${[1, 2, 3].map((n) => `${n === 1 ? '<img class="leaf l1" src="/img/leaf.svg" alt="" width="230" height="142"><img class="leaf l2" src="/img/leaf.svg" alt="" width="230" height="142">' : ''}<img class="hill h${n}" src="/img/hills-${n}.svg" alt="" width="1920" height="1200">`).join('')}<span class="drops">${'<i></i>'.repeat(9)}</span></div>`;
const art = (name) => read('src', 'art', `${name}.svg`);

/* ---------- writing a page ---------- */
const layout = read('src', 'layout.html');
// Titles and texts for search engines. A page without an entry gets them from its first sentence.
const seo = JSON.parse(read('src', 'seo.json'));
// What the page is, in a form that search engines read (schema.org). Only facts: no ratings, because there are none.
const maker = { '@type': 'Organization', '@id': `${SITE}#maker`, name: 'Raspberry X', url: SITE, logo: `${SITE}img/icon-512.png`, sameAs: ['https://github.com/mih7ael', 'https://x.com/RaspberryX7', 'https://www.tiktok.com/@raspberryxstudios', 'https://discord.gg/DSuF6XgXMG'] };
const software = (path, name, text, repo, version, download, system, extra) => ({ '@type': 'SoftwareApplication', '@id': `${SITE}${path}#app`, name, description: text, url: `${SITE}${path}`, applicationCategory: 'UtilitiesApplication', operatingSystem: system, softwareVersion: version.replace(/^v/, ''), downloadUrl: download, isAccessibleForFree: true, license: `https://github.com/mih7ael/${repo}/blob/main/LICENSE`, offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' }, publisher: { '@id': `${SITE}#maker` }, ...extra });
function facts(meta) {
  const list = [];
  if (meta.path === '') list.push(maker, { '@type': 'WebSite', '@id': `${SITE}#site`, name: 'Raspberry X', alternateName: ['Raspberry X OS', 'RX OS'], url: SITE, inLanguage: 'en', publisher: { '@id': `${SITE}#maker` } },
    software('', 'Raspberry X OS', meta.description, 'raspberry-x-os', releases['raspberry-x-os'].version, 'https://github.com/mih7ael/raspberry-x-os/releases/latest', 'Windows 11', { alternateName: 'RX OS', softwareHelp: `${SITE}docs/os/`, ...(hasShot('os') && { screenshot: `${SITE}${shotUrl('os')}` }) }));
  if (meta.path === 'launcher/') list.push(maker, software('launcher/', 'Raspberry X Launcher', meta.description, 'raspberry-x-launcher', releases['raspberry-x-launcher'].version, releases['raspberry-x-launcher'].setup, 'Windows 10, Windows 11', { softwareHelp: `${SITE}docs/launcher/`, ...(hasShot('launcher') && { screenshot: `${SITE}${shotUrl('launcher')}` }) }));
  if (meta.docs && meta.path !== 'docs/') list.push({ '@type': 'BreadcrumbList', itemListElement: [['Raspberry X', SITE], ['Documentation', `${SITE}docs/`], [meta.crumb, `${SITE}${meta.path}`]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
  return list.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': list }).replaceAll('<', '\\u003c')}</script>` : '';
}
const pages = [];
function write(meta, content) {
  if (seo[meta.path]) [meta.title, meta.description] = seo[meta.path];
  const file = fileOf(meta.path);
  const tag = (list, make) => (list ? list.split(',').map(make).join('\n') : '');
  const fill = {
    ld: relative ? '' : facts(meta),
    root: rootOf(meta.path), title: esc(meta.title), description: esc(meta.description), path: meta.path, og: meta.og ?? 'og-home.jpg', content,
    css: tag(meta.css, (c) => `<link rel="stylesheet" href="/css/${c}.css">`), js: tag(meta.js, (c) => `<script src="/js/${c}.js" defer></script>`),
    'nav-os': '', 'nav-launcher': '', 'nav-docs': '', 'nav-faq': '', 'nav-support': '', wallets: '', universe: '', choose: '', benchmark: '', questions: '', 'n-all': total, 'n-setting': count('setting'), hills: '', leaf: '<img src="/img/leaf.svg" alt="" width="46" height="28" loading="lazy">', 'top-search': '', 'top-class': '', 'search-meta': relative && !meta.path ? `<meta name="claude:search" content="Preview of the Raspberry X website for gamers. A start page, a page for Raspberry X OS (a clean Windows 11) with a searchable list of changes, a page for Raspberry X Launcher (a game library), and docs with search. Dark, with red raspberry hills and videos of the apps.">\n` : '',
    'n-service': count('service'), 'n-task': count('task'),
  };
  fill.hills = hills;
  fill['v-os'] = releases['raspberry-x-os'].version; fill['v-launcher'] = releases['raspberry-x-launcher'].version; fill['launcher-setup'] = releases['raspberry-x-launcher'].setup;
  // The parts of this page, in a second row of the header and in the menu on a phone.
  const parts = meta.parts ?? [];
  const links = parts.map(([id, name]) => `<a href="#${id}">${name}</a>`).join('');
  fill.parts = parts.length ? `<nav class="parts" aria-label="On this page"><div class="parts-in"><span class="parts-of" aria-hidden="true">${meta.nav === 'os' ? 'OS' : 'Launcher'}${icon('chevronRight')}</span>${links}</div></nav>` : '';
  for (const n of ['os', 'launcher']) fill[`menu-${n}`] = parts.length && meta.nav === n ? `<div class="menu-parts">${links}</div>` : '';
  if (parts.length) fill['top-class'] = ' has-parts';
  if (content.includes('{{universe}}')) fill.universe = universeHtml(kinds, icon);
  if (content.includes('{{choose}}')) fill.choose = chooseHtml(osData, esc, icon);
  if (content.includes('{{benchmark}}')) {
    const bench = JSON.parse(read('src', 'benchmark.json')), first = bench.games[0];
    fill.benchmark = benchmarkHtml(bench, esc, icon, existsSync(join(docsDir('os'), 'benchmark.md')) ? '/docs/os/benchmark/' : '');
    Object.assign(fill, { 'low-game': esc(first.name), 'low-ours': first.lows.raspberry['1% Low'], 'low-windows': first.lows.windows['1% Low'] });
  }
  if (content.includes('{{questions}}')) fill.questions = JSON.parse(read('src', 'questions.json')).map((q, i) => `<div class="q"><input type="radio" name="faq" id="ask-${i}"${i ? '' : ' checked'}><label for="ask-${i}"><span class="plot"><svg aria-hidden="true"><use href="#plant"/></svg></span><span class="ask">${esc(q.question)}</span></label><div class="a"><p><b>${esc(q.short)}</b> ${esc(q.more)}${q.link ? ` <a href="${q.link[1]}">${esc(q.link[0])}</a>` : ''}</p></div></div>`).join('\n');
  if (content.includes('{{wallets}}')) fill.wallets = walletsHtml();
  if (meta.docs) { fill['top-search'] = searchBox; fill['top-class'] = ' top-docs'; }
  if (meta.path === 'docs/os/faq/') meta.nav = 'faq';
  if (meta.nav) fill[`nav-${meta.nav}`] = meta.path === `${meta.nav}/` || meta.path === '' || meta.nav === 'faq' ? ' aria-current="page"' : ' aria-current="true"';
  let html = layout.replace('{{content}}', () => content);
  html = html.replace(/\{\{art:(\w+)\}\}/g, (_, n) => art(n)).replace(/\{\{icon:(\w+)(?:\|([\w-]+))?\}\}/g, (_, n, cls) => icon(n, cls))
    .replace(/\{\{shot:([^|}]+)\|([^|}]+)\}\}/g, (_, product, label) => shot(product, label))
    .replace(/\{\{([\w-]+)\}\}/g, (all, k) => { if (!(k in fill)) throw new Error(`Unknown part ${all}`); return fill[k]; });
  if (meta.hide) html = html.replace(/<link rel="canonical".*?>\n/, '').replace('content="max-image-preview:large"', 'content="noindex"');
  if (!relative && meta.path === '404.html') html = html.replaceAll('href="#', 'href="/404.html#').replace('href="/404.html#main"', 'href="#main"').replace('href="/404.html#top"', 'href="#top"');
  html = html.replace(/\b(href|src|poster)="(\/[^"/][^"]*|\/)"/g, (_, at, url) => `${at}="${local(url, file)}"`);
  mkdirSync(dirname(join(out, file)), { recursive: true });
  writeFileSync(join(out, file), html);
  pages.push({ ...meta, file, html });
}

/* ---------- docs ---------- */
const menu = [
  ['Install Raspberry X OS', 'os', ['install/before-you-start', 'install/create-iso', 'install/install-windows', 'install/first-setup', 'install/install-on-this-pc'], 'rocket', 'Fresh from a USB stick, or on the Windows you have now'],
  ['Use the app', 'os', ['app/README', 'app/profiles', 'app/security', 'app/updates'], 'settings', 'What is on each page, profiles, security and updates'],
  ['Every change', 'os', ['catalog/tweaks', 'catalog/services', 'catalog/settings', 'catalog/apps'], 'list', 'All tweaks, services, settings and removed apps'],
  ['Help', 'os', ['faq', 'troubleshooting', 'building'], 'question', 'Common questions, and what to do when something fails'],
  ['Launcher', 'launcher', ['README', 'install', 'first-scan', 'profiles', 'quick-menu', 'fixes'], 'gamepad', 'Install the launcher, find your games and use profiles'],
];
const pageIcon = {
  'os/README': 'book', 'os/install/before-you-start': 'warning', 'os/install/create-iso': 'usb', 'os/install/install-windows': 'windows', 'os/install/first-setup': 'rocket', 'os/install/install-on-this-pc': 'monitor',
  'os/app/README': 'app', 'os/app/profiles': 'zap', 'os/app/security': 'shield', 'os/app/updates': 'refresh',
  'os/catalog/tweaks': 'tweaks', 'os/catalog/services': 'chip', 'os/catalog/settings': 'settings', 'os/catalog/apps': 'apps',
  'os/faq': 'question', 'os/troubleshooting': 'tool', 'os/building': 'code', 'os/benchmark': 'activity',
  'launcher/README': 'gamepad', 'launcher/install': 'download', 'launcher/first-scan': 'search', 'launcher/profiles': 'profiles', 'launcher/quick-menu': 'keyboard', 'launcher/fixes': 'tool',
};
const iconOf = (d) => pageIcon[`${d.product}/${d.file}`] ?? 'book';
// A new file in the docs of the OS or the launcher shows up by itself.
const walk = (dir, base = '') => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), `${base}${e.name}/`) : e.name.endsWith('.md') ? [`${base}${e.name.slice(0, -3)}`] : []));
for (const file of walk(docsDir('os'))) if (file !== 'README' && !menu.some(([, p, l]) => p === 'os' && l.includes(file))) menu[3][2].push(file);
for (const file of walk(docsDir('launcher'))) if (!menu[4][2].includes(file)) menu[4][2].push(file);
const urlOf = (product, file) => `docs/${product}/${file.replace(/README$/, '').replace(/([^/])$/, '$1/')}`;
const docs = [{ product: 'os', file: 'README' }, ...menu.flatMap(([, product, list]) => list.map((file) => ({ product, file })))]
  .map((d) => { const md = readDoc(d.product, `${d.file}.md`); return { ...d, md, url: urlOf(d.product, d.file), title: md.match(/^# (.+)$/m)[1] }; });
const byUrl = Object.fromEntries(docs.map((d) => [d.url, d]));
const slugs = () => { const used = {}; return (text) => { const b = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-'); const n = used[b] ??= 0; used[b]++; return n ? `${b}-${n}` : b; }; };
const index = [];

function docHref(href, doc) {
  if (/^(https?:|#|mailto:)/.test(href)) return href;
  const [path, hash] = href.split('#');
  const target = posix.normalize(posix.join('docs', posix.dirname(doc.file), path));
  if (target.startsWith('docs/')) {
    if (/\.(webp|png|jpe?g|gif|svg)$/i.test(target)) {
      const url = `img/docs/${doc.product === 'os' ? '' : `${doc.product}/`}${target.slice(5).replace(/^images\//, '')}`;
      pictures.set(url, join(docsDir(doc.product), target.slice(5)));
      return `/${url}`;
    }
    const url = urlOf(doc.product, target.slice(5).replace(/\.md$/, ''));
    if (!byUrl[url]) throw new Error(`${doc.file}: the link ${href} goes nowhere`);
    return `/${url}${hash ? `#${hash}` : ''}`;
  }
  return REPO[doc.product] + target;
}
const isRisk = `<span class="risk" role="img" aria-label="Warning">${icon('warning')}</span>`;
function docHtml(doc) {
  const md = doc.md.replace(/^\[Documentation\]\(.*?\) › .*\n/m, '').replace(/^Next: .*\n?/m, '');
  let html = marked.parse(md, { gfm: true });
  html = html.replace(/\b(href|src)="([^"]+)"/g, (_, at, url) => `${at}="${docHref(url, doc)}"`)
    .replace(/<img ([^>]*?)\s*\/?>/g, (_, at) => `<img ${at.replace(/ ?width="\d+"/, '')} width="1280" height="800" loading="lazy">`)
    .replace(/<blockquote>\s*<p>\[!(\w+)\]\s*([\s\S]*?)<\/blockquote>/g, (_, k, body) => `<div class="note ${k.toLowerCase()}"><p class="kind">${icon(k === 'NOTE' ? 'info' : 'warning')}${k[0] + k.slice(1).toLowerCase()}</p><p>${body}</div>`)
    .replace(/⚠️/g, isRisk);
  const slug = slugs();
  html = html.replace(/<h([2-4])>(.*?)<\/h\1>/g, (_, n, inner) => `<h${n} id="${slug(plain(inner))}">${inner}</h${n}>`);
  // Tables: a label for phones, and an address for every row so the search can jump to it.
  const row = slugs();
  html = html.replace(/<table>[\s\S]*?<\/table>/g, (table) => {
    const labels = [...table.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => plain(m[1]));
    const grid = labels[0] === '';
    const big = table.split('<tr>').length > 8 || doc.file.startsWith('catalog/');
    const done = table.replace(/<tr>([\s\S]*?)<\/tr>/g, (all, cells) => {
      if (cells.includes('<th')) return all;
      const list = [...cells.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      const id = `row-${row(plain(list[0]))}`;
      if (big || !grid) index.push({ t: plain(list[0]), p: doc.title, u: `${doc.url}#${id}`, x: list.slice(1).map(plain).map((c) => c.replace(/\.$/, '')).join(', ').slice(0, 220) });
      return `<tr id="${id}">${list.map((c, i) => `<td${grid ? '' : ` data-label="${esc(labels[i] ?? '')}"`}>${c}</td>`).join('')}</tr>`;
    });
    return `<div class="table">${grid ? done : done.replace('<table>', '<table class="stack">')}</div>`;
  });
  // Text of every part of the page for the search.
  const parts = html.split(/(?=<h[23] id=)/);
  parts.forEach((p, i) => {
    const h = p.match(/^<h[23] id="(.*?)">(.*?)<\/h/);
    const x = plain(p.replace(/<table[\s\S]*?<\/table>/g, '').replace(/^<h[1-3][^>]*>.*?<\/h[1-3]>/s, ''));
    if (i === 0) index.push({ t: doc.title, p: doc.title, u: doc.url, x: x.slice(0, 400), h: 1 });
    else if (h) index.push({ t: plain(h[2]), p: doc.title, u: `${doc.url}#${h[1]}`, x: x.slice(0, 600), h: 1 });
  });
  return html;
}
const social = `<ul class="follow"><li><a href="https://github.com/mih7ael/raspberry-x-os" aria-label="GitHub" title="GitHub">${icon('github')}</a></li><li><a href="https://discord.gg/DSuF6XgXMG" aria-label="Discord" title="Discord">${icon('discord')}</a></li><li><a href="https://x.com/RaspberryX7" aria-label="X" title="X">${icon('x_social')}</a></li><li><a href="https://www.tiktok.com/@raspberryxstudios" aria-label="TikTok" title="TikTok">${icon('tiktok')}</a></li></ul>`;
const nameOf = (url) => (url === 'docs/launcher/' ? 'About the launcher' : byUrl[url].title);
const side = (current) => `<details class="side"><summary>${icon('list')}All pages${icon('chevronDown', 'turn-icon')}</summary><nav aria-label="Docs"><a class="one" href="/docs/"${current === 'docs/' ? ' aria-current="page"' : ''}>${icon('home')}Start</a>
${menu.map(([title, product, list, mark]) => `<details class="group"${list.some((f) => urlOf(product, f) === current) || (current === 'docs/' && title.startsWith('Install')) ? ' open' : ''}><summary>${icon(mark)}${title}${icon('chevronRight', 'turn-icon')}</summary><div>${list.map((f) => { const u = urlOf(product, f); return `<a href="/${u}"${u === current ? ' aria-current="page"' : ''}>${esc(nameOf(u))}</a>`; }).join('')}</div></details>`).join('\n')}</nav>
<div class="side-foot"><a href="https://discord.gg/DSuF6XgXMG">${icon('chat')}Get help</a>${social}</div></details>
<script>if (matchMedia('(min-width: 961px)').matches) document.querySelector('.side').open = true</script>`;
const searchBox = `<div class="search"><div class="box">${icon('search')}<input id="docs-search" type="search" placeholder="Search docs..." aria-label="Search the docs" autocomplete="off" spellcheck="false"><kbd>Ctrl K</kbd></div><div class="hits" id="hits" hidden></div><p class="vh" id="hits-status" aria-live="polite"></p></div>`;
const card = (href, mark, title, text, wide) => `<a class="card${wide ? ' card-wide' : ''}" href="${href}"><span class="tile">${icon(mark)}</span>${icon(href.startsWith('/') ? 'arrow' : 'external', 'go')}<b>${esc(title)}</b><span class="muted">${esc(text)}</span></a>`;
const toc = (body) => {
  const heads = [...body.matchAll(/<h([23]) id="([^"]+)">(.*?)<\/h\1>/g)];
  if (heads.length < 2) return '<div class="toc-space"></div>';
  const list = heads.filter(([, n]) => n === '2' || heads.length < 16);
  return `<aside class="toc"><nav aria-label="On this page"><h2>On this page</h2><ul>${list.map(([, n, id, inner]) => `<li class="l${n}"><a href="#${id}">${inner.replace(/<a [^>]*>|<\/a>/g, '')}</a></li>`).join('')}</ul></nav><button type="button" class="copy-link" hidden>${icon('copy')}<span>Copy link</span></button></aside>`;
};
const frame = (current, inner, right = '') => `<div class="docs">${side(current)}<div class="docs-main">${inner}${right}</div></div>`;
const shorten = (text) => (text.length > 155 ? `${text.slice(0, 152).replace(/\s\S*$/, '')}...` : text);

const order = docs.filter((d) => d.url !== 'docs/os/');
for (const doc of docs) {
  const body = docHtml(doc);
  const i = order.indexOf(doc), prev = order[i - 1], next = i < 0 ? order[0] : order[i + 1];
  const step = (d, cls, word) => (d ? `<a class="${cls}" href="/${d.url}"><span class="tile">${icon(iconOf(d))}</span><span><span class="muted">${word}</span><b>${esc(nameOf(d.url))}</b></span></a>` : '');
  const turn = `<nav class="turn" aria-label="Previous and next page">${step(prev, 'prev', 'Previous')}${step(next, 'next', 'Next')}</nav>`;
  const group = menu.find(([, p, l]) => p === doc.product && l.includes(doc.file));
  const crumbs = `<nav class="crumbs" aria-label="Where you are"><a href="/docs/">Documentation</a>${icon('chevronRight')}${group ? `<span>${group[0]}</span>${icon('chevronRight')}` : ''}<span aria-current="page">${esc(nameOf(doc.url))}</span></nav>`;
  const first = plain((body.match(/<p>(?!<)([\s\S]*?)<\/p>/) ?? body.match(/<p>([\s\S]*?)<\/p>/))[1]);
  const about = doc.product === 'os' ? 'Raspberry X OS' : 'Raspberry X Launcher';
  write({ path: doc.url, title: `${doc.title.replace(/^Raspberry X /, 'Raspberry X ')} | ${doc.product === 'launcher' && doc.file !== 'README' ? 'Raspberry X Launcher' : 'Raspberry X'}`, description: shorten(`${doc.title} (${about}): ${first}`), nav: 'docs', og: doc.product === 'os' ? 'og-docs.jpg' : 'og-launcher.jpg', css: 'docs', js: 'docs', docs: true, crumb: nameOf(doc.url) }, frame(doc.url, `<article class="doc">${crumbs}${body}${turn}</article>`, toc(body)));
}
write({ path: 'docs/', title: 'Documentation | Raspberry X', description: 'Guides for Raspberry X OS and Raspberry X Launcher, the list of every change to Windows, and help with problems.', nav: 'docs', og: 'og-docs.jpg', css: 'docs', js: 'docs', docs: true },
  frame('docs/', `<article class="doc doc-home"><img class="docs-art" src="/img/hills.svg" alt="" width="1920" height="1200"><h1>Raspberry X documentation</h1><p class="lead">Guides for Raspberry X OS and the launcher, and the full list of what changes in Windows. Search for a tweak or a setting by its name.</p>
<h2 id="quick-links">Quick links</h2><div class="cards">${menu.map(([title, product, list, mark, text]) => card(`/${urlOf(product, list[0])}`, mark, title, text)).join('')}${card('/docs/os/troubleshooting/', 'tool', 'Fix a problem', 'The ISO, the install, the first setup and after')}</div>
<h2 id="look-up">Look something up</h2><div class="cards">${menu[2][2].map((f) => { const d = byUrl[urlOf('os', f)]; const text = { 'catalog/tweaks': `${count('tweak')} registry values and ${count('command')} commands`, 'catalog/services': `${count('service')} services and ${count('task')} background tasks`, 'catalog/settings': 'Every switch in the app and its default', 'catalog/apps': 'What goes, and what always stays' }[f] ?? ''; return card(`/${d.url}`, iconOf(d), d.title, text, true); }).join('')}</div>
<h2 id="more">Learn more</h2><div class="cards">${card('https://github.com/mih7ael/raspberry-x-os', 'github', 'Code of the OS', 'The app and every tweak', true)}${card('https://github.com/mih7ael/raspberry-x-launcher', 'github', 'Code of the launcher', 'The whole game launcher', true)}${card('https://discord.gg/DSuF6XgXMG', 'discord', 'Discord', 'Questions, ideas and bugs', true)}${card('/', 'windows', 'Raspberry X OS', 'What it is, and the download', true)}</div></article>`));

/* ---------- the other pages and files ---------- */
for (const file of readdirSync(join(here, 'src', 'pages'))) {
  const text = read('src', 'pages', file);
  const [, meta] = text.match(/^<!--(\{.*?\})-->\n/s);
  write(JSON.parse(meta), text.slice(text.indexOf('-->') + 4));
}
cpSync(join(here, 'src', 'static'), out, { recursive: true });
for (const [url, file] of pictures) if (existsSync(file)) { mkdirSync(dirname(join(out, url)), { recursive: true }); copyFileSync(file, join(out, url)); }
writeFileSync(join(out, 'js', 'universe.json'), JSON.stringify(universe(kinds)));
writeFileSync(join(out, 'js', 'search-index.json'), `[\n${index.map((e) => JSON.stringify({ ...e, u: relative ? e.u.replace(/\/(#|$)/, '/index.html$1') : e.u })).join(',\n')}\n]`);
if (!relative) {
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter((p) => !p.hide).map((p) => `<url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
  // For GitHub Pages
  writeFileSync(join(out, 'CNAME'), 'raspberryx.net\n');
  writeFileSync(join(out, '.nojekyll'), '');
  // Rules for the web server at hosttech: the own error page, no list of files, and how long a browser may keep a file.
  writeFileSync(join(out, '.htaccess'), `ErrorDocument 404 /404.html
Options -Indexes
<IfModule mod_headers.c>
  <FilesMatch "\\.(html|css|js|json|xml|txt)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  <FilesMatch "\\.(svg|webp|jpg|png|woff2|mp4)$">
    Header set Cache-Control "public, max-age=604800"
  </FilesMatch>
  Header set X-Content-Type-Options "nosniff"
  Header set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>
`);
}

/* ---------- check every link inside the site ---------- */
let bad = 0;
const ids = Object.fromEntries(pages.map((p) => [p.file, new Set([...p.html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
for (const p of pages) {
  const seen = new Set();
  for (const [, id] of p.html.matchAll(/\bid="([^"]+)"/g)) { if (seen.has(id)) { console.error(`Two things with the id "${id}" in ${p.file}`); bad++; } seen.add(id); }
}
for (const p of pages) for (const [, url] of p.html.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)) {
  // A link to a file in our two repositories must exist there too.
  const [, name, file] = url.match(/^https:\/\/github\.com\/mih7ael\/([\w-]+)\/(?:blob|tree)\/main\/([^#?]+)/) ?? [];
  if (repoFiles[name] && !repoFiles[name].includes(decodeURI(file).replace(/\/$/, ''))) { console.error(`Broken link in ${p.file}: ${url}`); bad++; }
  if (/^(https?:|data:)/.test(url)) continue;
  const [path, hash] = url.split('#');
  let target = path === '' ? p.file : path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(p.file), path));
  if (target === '' || target.endsWith('/')) target += 'index.html';
  if (!existsSync(join(out, target)) || (hash && ids[target] && !ids[target].has(hash))) { console.error(`Broken link in ${p.file}: ${url}`); bad++; }
}
console.log(`${pages.length} pages, ${index.length} search entries, ${total} berries, ${bad} broken links`);
if (bad) process.exit(1);
