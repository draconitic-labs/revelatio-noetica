// Make the pages: node web/build.mjs [out]. Everything said on them comes from the atlas
// (catalog.json, written by `revelatio --catalog`), and their names from names.tsv.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { qr } from './qr.mjs';
import { atlas, chambers, curl, esc, find, mood, slugify, views } from './atlas.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, 'dist');
const katex = createRequire(process.env.KATEX_FROM ?? import.meta.url)('katex');
const SITE = 'https://draconitic.com/revelatio';
const CODE = 'https://github.com/draconitic-labs/revelatio-noetica';
const RELEASE = '0.2.0';

// Browsers draw bold and blackboard letters only from their own code points, and set no space after sin or ln.
const letter = (big, small) => (c) => String.fromCodePoint(c >= 'a' ? small + c.charCodeAt() - 97 : big + c.charCodeAt() - 65);
const symbol = (t) => katex.renderToString(t, { output: 'mathml', displayMode: true, throwOnError: true })
  .replace(/<mi mathvariant="bold">([A-Za-z]+)<\/mi>/g, (_, s) => `<mi>${[...s].map(letter(0x1d400, 0x1d41a)).join('')}</mi>`)
  .replace(/<mi mathvariant="double-struck">Q<\/mi>/g, '<mi>ℚ</mi>')
  .replace(/<mo>\u2061<\/mo>(?!<mo)/g, '<mo>\u2061</mo><mspace width="0.1667em"></mspace>');
const formulas = new Map(readFileSync(join(here, 'formulas.tsv'), 'utf8').trimEnd().split('\n').map((l) => {
  const [chamber, view, tex] = l.split('\t');
  return [`${chamber}/${view}`, tex.split(' ;; ').filter(Boolean).map(symbol)];
}));

rmSync(out, { recursive: true, force: true });
for (const d of ['embed', 'paths', 'oembed']) mkdirSync(join(out, d), { recursive: true, dereference: true });
cpSync(join(here, 'src'), out, { recursive: true, dereference: true });
mkdirSync(join(out, 'engine'));
cpSync(join(here, 'engine/revelatio.js'), join(out, 'engine/revelatio.js'));
writeFileSync(join(out, 'engine/revelatio.bin'), gzipSync(readFileSync(join(here, 'engine/revelatio_bg.wasm')), { level: 9 }));
for (const d of ['fonts', 'media']) if (existsSync(join(here, d))) cpSync(join(here, d), join(out, d), { recursive: true, dereference: true });

const digest = createHash('sha256');
for (const f of [...readdirSync(join(here, 'src')).sort().map((f) => 'src/' + f), 'engine/revelatio.js', 'engine/revelatio_bg.wasm']) digest.update(readFileSync(join(here, f)));
if (existsSync(join(here, 'media'))) for (const f of readdirSync(join(here, 'media')).sort()) if (/\.(mp4|webp)$/.test(f)) digest.update(readFileSync(join(here, 'media', f)));
const v = '?v=' + digest.digest('hex').slice(0, 10);
for (const f of ['embed.js', 'page.js', 'index.js']) {
  const p = join(out, f);
  writeFileSync(p, readFileSync(p, 'utf8').replace(/'(\.\/\w+\.js)'/g, `'$1${v}'`));
}
// Each picture and film is asked for by its contents, so it can be kept for good.
const media = (slug, ext) => {
  const file = join(out, 'media', `${slug}.${ext}`);
  return existsSync(file) && `media/${slug}.${ext}?v=${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10)}`;
};

const analytics = `<script async src="https://www.googletagmanager.com/gtag/js?id=G-28FS0FH5CG"></script>
<script src="/google-analytics.js?v=20260713-site"></script>`;

function page({ path, title, line, body, script, mood = '', head = '', image, room = '' }) {
  // The front page also answers without its last slash, where a relative link would go astray.
  const up = path ? '../'.repeat(path.split('/').length - 1) || './' : root;
  const url = `${SITE}/${path}`;
  return `<!doctype html>
<html lang="en"${mood || room ? ` class="${room || mood}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(line)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Revelatio Noetica">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(line)}">
<meta property="og:url" content="${url}">
${image ? `<meta property="og:image" content="${SITE}/${image}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#000000">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="preload" href="${up}fonts/cormorant.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}atlas.css${v}">
${head}<script type="module" src="${up}${script}${v}"></script>
${analytics}${path ? '' : '\n<script src="/next-door.js" defer></script>'}
</head>
<body${path && !path.includes('/') ? ` data-slug="${path}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
${room === 'wall' ? '' : `<header class="wrap top">${path && `<a class="home" href="${up}">Revelatio Noetica</a>`}<nav aria-label="Atlas"><a href="${up}#views">Views</a><a href="${up}walk">Walk</a><a href="${up}#paths">Paths</a><a href="${up}#program">Keep it</a></nav></header>`}
${body}
${room ? '' : `<footer class="foot"><div class="wrap"><a href="/">Draconitic</a><a href="${CODE}">Source, MIT licence</a><span>Pictures and films: <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>, credit “Revelatio Noetica, draconitic.com/revelatio”</span><a href="mailto:support@draconitic.com">support@draconitic.com</a></div></footer>`}
</body>
</html>
`;
}

const root = new URL(SITE).pathname + '/';
const live = (n, up = './') => {
  const poster = media(n.slug, 'webp');
  return `<div class="live" data-chamber="${n.chamber.id}" data-view="${n.id}" data-label="${esc(n.title)}: ${esc(n.line)}"${n.start && ` data-set="${esc(n.start)}"`}>${poster ? `<img src="${up}${poster}" alt="${esc(n.line)}" width="1280" height="720">` : ''}</div>`;
};

const tile = (n, up = './', note = '') => {
  const [poster, film] = [media(`${n.slug}-s`, 'webp'), media(n.slug, 'mp4')];
  const words = [n.title, n.wiki, n.name, n.line, n.chamber.name, n.chamber.branch].join(' ');
  return `<a class="tile" href="${up}${n.slug}" data-words="${esc(words)}"${film ? ` data-film="${up}${film}"` : ''}><div class="frame">${poster ? `<img src="${up}${poster}" alt="" width="640" height="360" loading="lazy">` : ''}</div><span>${esc(n.title)}${note && `<small>${esc(note)}</small>`}</span></a>`;
};

const embedCode = (n) => `<iframe src="${SITE}/embed/${n.slug}{q}" title="${n.title}" width="100%" height="440" frameborder="0" loading="lazy" allow="fullscreen"></iframe>`;

for (const n of views) {
  const c = n.chamber;
  const symbols = formulas.get(`${c.id}/${n.id}`);
  const settings = c.presets.filter((p) => (p.view === null || p.view === n.id) && Object.keys(p.values).every((k) => n.params.includes(k)));
  const near = new Map();
  for (const o of c.views) if (o.id !== n.id) near.set(find(c.id, o.id), '');
  for (const l of atlas.links) {
    const [mine, other, view, my] = l.from === c.id ? [true, l.to, l.to_view, l.from_view] : l.to === c.id ? [true, l.from, l.from_view, l.to_view] : [false];
    if (!mine || (my && my !== n.id)) continue;
    const o = chambers.get(other);
    const target = find(other, view ?? o.views[0].id);
    if (!near.has(target)) near.set(target, l.why);
  }
  const hint = `${n.hint ? `${n.hint[0].toUpperCase()}${n.hint.slice(1)}.` : n.flat ? 'Drag to move.' : 'Drag to turn.'}<span class="mouse"> Click, then scroll to zoom.</span><span class="touch"> Pinch to zoom.</span>`;
  const image = media(n.slug, 'jpg');
  const film = media(n.slug, 'mp4');
  const facts = {
    '@context': 'https://schema.org', '@type': ['LearningResource', 'WebApplication'], name: n.title, description: n.line,
    url: `${SITE}/${n.slug}`, applicationCategory: 'EducationalApplication', operatingSystem: 'Any', isAccessibleForFree: true,
    learningResourceType: 'Interactive simulation', license: 'https://creativecommons.org/licenses/by/4.0/',
    about: { '@type': 'Thing', name: n.wiki, sameAs: `https://en.wikipedia.org/wiki/${encodeURI(n.wiki.replaceAll(' ', '_'))}` },
    ...(image && { image: `${SITE}/${image}` }), isPartOf: { '@type': 'WebSite', name: 'Revelatio Noetica', url: `${SITE}/` },
    publisher: { '@id': 'https://draconitic.com/#organization' },
  };
  const body = `<main id="main" class="wrap">
<div class="stage">
${live(n)}
<div class="bar"></div>
<aside hidden><div class="knobs"></div></aside>
</div>
<div class="said">
<div class="title"><h1>${esc(n.title)}</h1><p>${esc(n.line)}</p><p class="hint${n.hint ? ' hands' : ''}">${hint}</p></div>
<section><h2>What you’re seeing</h2><p>${esc(curl(n.read))}</p>${n.method ? `<p class="hint">${esc(curl(n.method))}</p>` : ''}</section>
<section><h2>Try this</h2><p>${esc(curl(n.try))}</p>${settings.length ? `<div class="tries">${settings.map((p) => `<button class="button" type="button" disabled title="${esc(p.note)}" data-set="${esc(JSON.stringify(p.values))}">${esc(p.name)}</button>`).join('')}</div>` : ''}</section>
${symbols.length ? `<section class="whole"><h2>In symbols</h2>${symbols.map((f) => `<div class="formula">${f}</div>`).join('')}</section>` : ''}
<section class="share"><h2>Put it on your page</h2><label for="embed">Paste this where you want it. It keeps the settings you have now.</label><textarea id="embed" readonly rows="3" spellcheck="false" data-code="${esc(embedCode(n))}">${esc(embedCode(n).replace('{q}', ''))}</textarea><div class="take"><button class="button" id="copy" type="button">Copy</button></div></section>
<section><h2>Take a picture</h2><p>Free to use anywhere, printed or on screen, with credit.</p><div class="take"><button class="button" id="still" type="button" disabled>Save a 4K still</button><button class="button" id="film" type="button" disabled data-idle="Record a film">Record a film</button>${film ? `<a class="button" href="./${film}" download="${n.slug}.mp4">Save the short loop</a>` : ''}</div></section>
<section class="whole"><h2>Next to this</h2><div class="tiles">${[...near].slice(0, 8).map(([o, why]) => tile(o, './', why)).join('')}</div></section>
</div>
</main>`;
  const head = `<link rel="alternate" type="application/json+oembed" href="${SITE}/oembed/${n.slug}.json" title="${esc(n.title)}">
<script type="application/ld+json">${JSON.stringify(facts)}</script>
`;
  writeFileSync(join(out, `${n.slug}.html`), page({ path: n.slug, title: `${n.title}: live and interactive`, line: n.line, body, script: 'page.js', mood: mood(c), head, image }));

  writeFileSync(join(out, 'embed', `${n.slug}.html`), `<!doctype html>
<html lang="en" class="embed ${mood(c)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(n.title)}</title>
<link rel="canonical" href="${SITE}/${n.slug}">
<meta name="robots" content="noindex, follow">
<link rel="stylesheet" href="../atlas.css${v}">
<script type="module" src="../embed.js${v}"></script>
</head>
<body>
<div class="stagebox">${live(n, '../')}<div class="drawer" hidden><div class="knobs"></div></div></div>
<div class="bar"><a class="name" href="../${n.slug}" data-href="../${n.slug}" target="_blank" rel="noopener">${esc(n.title)}</a></div>
</body>
</html>
`);
  writeFileSync(join(out, 'oembed', `${n.slug}.json`), JSON.stringify({
    version: '1.0', type: 'rich', provider_name: 'Revelatio Noetica', provider_url: `${SITE}/`, title: n.title,
    width: 800, height: 490, html: embedCode(n).replace('{q}', '').replace('width="100%" height="440"', 'width="800" height="490"'),
    ...(image && { thumbnail_url: `${SITE}/${image}`, thumbnail_width: 1200, thumbnail_height: 630 }),
  }));
}

const paths = atlas.trails.map((t) => ({ ...t, slug: slugify(t.name) }));
for (const t of paths) {
  const steps = t.steps.map((s) => {
    const n = find(s.chamber, s.view);
    return `<section class="step ${mood(n.chamber)}">${live(n, '../')}<h2><a href="../${n.slug}">${esc(n.title)}</a></h2><p>${esc(curl(s.say))}</p></section>`;
  });
  const first = find(t.steps[0].chamber, t.steps[0].view);
  writeFileSync(join(out, 'paths', `${t.slug}.html`), page({
    path: `paths/${t.slug}`, title: `${t.name}: a walk in ${t.steps.length} pictures`, line: t.summary + '.', script: 'index.js', image: media(first.slug, 'jpg'),
    body: `<main id="main" class="wrap"><div class="said"><div class="title"><h1>${esc(t.name)}</h1><p>${esc(t.summary)}.</p></div></div>${steps.join('')}</main>`,
  }));
}

const shelves = atlas.shelves.map((s) => `<section class="wrap shelf"><h2>${esc(s.name)}</h2>${s.chambers.map((id) => {
  const c = chambers.get(id);
  return `<div class="chamber ${mood(c)}" id="${slugify(c.name.replace(/^The /, ''))}"><header><h3>${esc(c.name)}</h3><p>${esc(c.tagline)}</p></header><div class="tiles">${c.views.map((w) => tile(find(id, w.id), root)).join('')}</div></div>`;
}).join('')}</section>`);
const hero = find('gr.schwarzschild', 'lensing');
const all = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Revelatio Noetica', url: `${SITE}/`, description: '114 live views of mathematics and physics.', publisher: { '@id': 'https://draconitic.com/#organization' } };
writeFileSync(join(out, 'index.html'), page({
  path: '', title: 'Revelatio Noetica: 114 live pictures of mathematics and physics', script: 'index.js', image: media(hero.slug, 'jpg'),
  line: 'Fourier series, knots, black holes, orbitals, chaos: 114 pictures of mathematics and physics that run in your browser. Drag them, change them, put them on your own page.',
  head: `<script type="application/ld+json">${JSON.stringify(all)}</script>\n`,
  body: `<main id="main">
<div class="hall ${mood(hero.chamber)}"><div class="words"><h1>Revelatio Noetica</h1><p>114 live pictures of mathematics and physics. Drag them, change them, put them on your own page.</p><form class="find" role="search"><input type="search" name="q" placeholder="Lorenz, eigenvectors, pi…" aria-label="Find a view" autocomplete="off"></form><div class="take"><a class="button" href="${root}walk">Walk through all of them</a></div></div>${live(hero, root)}</div>
<div id="views"><p class="wrap none" hidden>Nothing by that name.</p>${shelves.join('')}</div>
<section class="wrap shelf walks" id="paths"><h2>Paths</h2><ul class="paths">${paths.map((t) => `<li><a href="${root}paths/${t.slug}"><strong>${esc(t.name)}</strong><span>${esc(t.summary)}</span></a></li>`).join('')}</ul></section>
<section class="wrap shelf" id="program"><h2>Keep it</h2><div class="said"><section><h3>In one file</h3><p>All 114 on a single page, 2 MB. It opens in a browser with no internet, from a folder or a memory stick.</p><div class="take"><a class="button" href="${root}revelatio-noetica.html" download="revelatio-noetica.html">Save the page</a></div></section><section><h3>As a program</h3><p>All 114 in one window, side by side if you like, with a map of how they connect. Free, and it runs without the internet.</p><div class="take"><a class="button" href="${CODE}/releases/download/v${RELEASE}/revelatio-noetica-${RELEASE}-x86_64-linux.tar.gz">Linux</a><a class="button" href="${CODE}/releases/download/v${RELEASE}/revelatio-noetica-${RELEASE}-x86_64-windows.zip">Windows</a><a class="button" href="${CODE}">Source</a></div></section><section><h3>On a wall</h3><p>One after another, full screen, each with a code that opens it on a phone. Leave it running in a hallway or a lobby.</p><div class="take"><a class="button" href="${root}screen">Start</a></div></section><section><h3>On paper</h3><p>Twelve posters to print. Point a phone at the code and the picture moves.</p><div class="take"><a class="button" href="${root}posters">Posters</a></div></section></div></section>
<div class="wrap" data-next-door="revelatio"></div>
</main>`,
}));

const colours = Object.fromEntries([...readFileSync(join(here, 'src/atlas.css'), 'utf8').matchAll(/^\.(b-[\w-]+) \{ --accent: (#\w+)/gm)].map((m) => [m[1], m[2]]));
const rooms = atlas.shelves.map((s) => ({
  name: s.name,
  chambers: s.chambers.map((id) => ({ name: chambers.get(id).name, colour: colours[mood(chambers.get(id))], views: chambers.get(id).views.map((w) => { const n = find(id, w.id); return [n.slug, n.title, n.line]; }) })),
}));
const last = rooms.at(-1).chambers.at(-1).views;
last.push(...last.splice(last.findIndex(([slug]) => slug === hero.slug), 1));
writeFileSync(join(out, 'walk.html'), page({
  path: 'walk', title: 'Walk through 114 moving pictures of mathematics', script: 'walk.js', image: media('walk', 'jpg') || media(hero.slug, 'jpg'), room: 'walk',
  line: 'A hall hung with 114 moving pictures of mathematics and physics. Walk through it, and step up to any of them.',
  head: rooms[0].chambers.flatMap((c) => c.views).slice(0, 5).map(([slug]) => `<link rel="preload" as="image" href="./${media(`${slug}-s`, 'webp').split('?')[0]}${v}">\n`).join('') + `<script type="application/json" id="rooms">${JSON.stringify(rooms).replaceAll('<', '\\u003c')}</script>\n`,
  body: `<main id="main"><h1 class="skip">Walk through the atlas</h1><canvas tabindex="0" role="application" aria-label="A hall of pictures. Up and down arrows walk, space steps up to the nearest picture, left and right go to the next, Enter opens it."></canvas><p class="how"><span class="mouse">Scroll or use the arrow keys to walk. Drag to look round. Click a picture to step up to it.</span><span class="touch">Swipe down to walk, across to look round. Tap a picture to step up to it.</span></p><div class="plate" aria-live="polite" hidden><strong></strong><span></span><a class="button" href="./">Open it live</a></div></main>`,
}));

// The ones that hold a wall, from across a hallway.
const WALL = `black-hole double-slit lorenz-attractor fourier-epicycles-drawing electric-field-lines spherical-harmonics
three-body-problem domain-coloring golden-angle wave-equation knots ising-model times-table-cardioid mobius-transformation
pendulum-wave riemann-sphere spiral-waves caustic gaussian-curvature double-pendulum hydrogen-orbitals riemann-zeta-function
dipole-radiation chaos-game stokes-theorem julia-set buffons-needle energy-landscape reaction-diffusion torus-knot
laplaces-equation butterfly-effect voronoi-diagram newton-fractal curved-space phase-portrait chladni-figures collatz-conjecture
conformal-map wave-energy percolation electromagnetic-wave poincare-disk probability-current harmonics analytic-landscape
galton-board hilbert-curve streamlines prime-spiral tautochrone game-of-life electron-cloud mandelbrot-set fourier-series
matrix-transformation random-walk`.split(/\s+/);
// Nobody can drag a wall.
const WALL_LINES = {
  'electric-field-lines': 'Lines run from the positive charges to the negative ones.',
  'mandelbrot-set': 'Start at zero, square, add c, repeat. The points c that never fly off are black.',
};
const forWall = ({ slug, line }) => WALL_LINES[slug] ?? line.split(/(?<=[.?!]) /).filter((x) => !/\b(drag|click|press|slider|switch|list|set it|turn it|lower|raise|choose|pick)\b/i.test(x)).join(' ');
const onWall = (n) => WALL.includes(n.slug);
if (WALL.some((slug) => !views.some((n) => n.slug === slug))) throw new Error('WALL names a view that is not there');
const wall = [...WALL.map((slug) => views.find((n) => n.slug === slug)), ...views.filter((n) => !onWall(n))].map((n) => ({
  slug: n.slug, title: n.title, line: forWall(n), chamber: n.chamber.id, view: n.id, start: n.start, wall: onWall(n),
  symbols: formulas.get(`${n.chamber.id}/${n.id}`)[0] ?? '', code: qr(`${SITE}/${n.slug}`),
}));
writeFileSync(join(out, 'screen.html'), page({
  path: 'screen', title: 'Mathematics for a wall: live, full screen, one after another', script: 'screen.js', image: media(hero.slug, 'jpg'), room: 'wall',
  line: 'Live mathematics for a hallway, a lobby or a classroom wall. Each picture carries a code that opens it on a phone.',
  head: `<script type="application/json" id="views">${JSON.stringify({ views: wall, paths: Object.fromEntries(paths.map((t) => [t.slug, t.steps.map((x) => find(x.chamber, x.view).slug)])) }).replaceAll('<', '\\u003c')}</script>\n`,
  body: `<main id="main" class="wall"><h1 class="skip">Mathematics for a wall</h1><div class="live"></div><div class="live"></div><div class="plate"><a href="./"><svg viewBox="-3 -3 39 39" role="img" aria-label="Code that opens this picture"><rect x="-3" y="-3" width="39" height="39" rx="2"/><path/></svg></a><p><strong></strong><span></span></p><div class="formula"></div></div><button class="full" type="button">Full screen</button></main>`,
}));

const printed = [...readFileSync(join(here, 'names.tsv'), 'utf8').matchAll(/^[^\t]+\t[^\t]+\t([^\t]+)/gm)].map((m) => views.find((n) => n.slug === m[1])).filter((n) => media(`posters/${n.slug}`, 'pdf'));
if (printed.length) writeFileSync(join(out, 'posters.html'), page({
  path: 'posters', title: 'Mathematics and physics posters to print, free', script: 'index.js', image: media('posters', 'jpg') || media(hero.slug, 'jpg'),
  line: 'Twelve posters of mathematics and physics to print. Point a phone at the code and the picture moves.',
  body: `<main id="main" class="wrap"><div class="said"><div class="title"><h1>Posters</h1><p>Twelve to print, on Letter or A4. Point a phone at the code and the picture moves.</p><div class="take"><a class="button" href="${media('posters/all', 'pdf')}" download="revelatio-posters.pdf">All twelve</a></div></div></div>
<div class="sheets">${printed.map((n) => `<a href="${media(`posters/${n.slug}`, 'pdf')}" download="${n.slug}.pdf"><img src="${media(`posters/${n.slug}`, 'webp')}" alt="Poster: ${esc(n.title)}" width="720" height="960" loading="lazy"></a>`).join('')}</div></main>`,
}));

writeFileSync(join(out, 'sitemap.txt'), ['', 'walk', 'screen', ...(printed.length ? ['posters'] : []), ...views.map((n) => n.slug), ...paths.map((t) => `paths/${t.slug}`)].map((p) => `${SITE}/${p}\n`).join(''));
console.log(`${views.length} views, ${paths.length} paths, ${v}`);
