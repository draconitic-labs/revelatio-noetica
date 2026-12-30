// The whole atlas as one HTML file: ESBUILD=path node web/one.mjs out.html
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chambers, esc, curl, mood, shelves, views } from './atlas.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const js = execFileSync(process.env.ESBUILD ?? 'esbuild', [join(here, 'one.js'), '--bundle', '--minify', '--format=iife', '--target=es2022', '--define:import.meta.url=location.href'], { maxBuffer: 1e8 }).toString();
const font = (f) => `url("data:font/woff2;base64,${readFileSync(join(here, 'fonts', f)).toString('base64')}")`;
const css = (readFileSync(join(here, 'src/atlas.css'), 'utf8') + readFileSync(join(here, 'one.css'), 'utf8'))
  .replace(/url\("fonts\/(\w+\.woff2)"\)/g, (_, f) => font(f));
const list = views.map((v) => ({ slug: v.slug, title: v.title, line: v.line, read: curl(v.read), try: curl(v.try), start: v.start, mood: mood(v.chamber), chamber: v.chamber.id, view: v.id }));
const nav = shelves.map((s) => `<section><h2>${esc(s.name)}</h2>${s.chambers.flatMap((id) => views.filter((v) => v.chamber === chambers.get(id))).map((v) => `<a href="#${v.slug}" data-words="${esc([v.title, v.name, v.chamber.name, v.line].join(' '))}">${esc(v.title)}</a>`).join('')}</section>`).join('');
const out = process.argv[2] ?? join(here, 'dist/revelatio-noetica.html');
writeFileSync(out, `<!doctype html>
<html lang="en" class="one">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Revelatio Noetica</title><style>${css}</style></head>
<body>
<nav aria-label="Views"><p class="home">Revelatio Noetica</p><div class="find"><input id="find" type="search" placeholder="Lorenz, eigenvectors, pi…" aria-label="Find a view"></div>${nav}</nav>
<main><div class="stage"><div class="live"></div><div class="bar"></div><aside hidden><div class="knobs"></div></aside></div>
<div class="said"><div class="title"><h1 id="title"></h1><p id="line"></p></div><section><h2>What you’re seeing</h2><p id="read"></p></section><section><h2>Try this</h2><p id="try"></p></section></div></main>
<script type="application/json" id="views">${JSON.stringify(list).replaceAll('<', '\\u003c')}</script>
<script type="text/plain" id="engine">${gzipSync(readFileSync(join(here, 'engine/revelatio_bg.wasm')), { level: 9 }).toString('base64')}</script>
<script>${js.replaceAll('</script', '<\\/script')}</script>
</body>
</html>
`);
console.log(out, (readFileSync(out).length / 1e6).toFixed(1) + ' MB');
