// The whole atlas in one file, for a folder or a disc: no server and no network.
import { mount } from './src/player.js';
import { bar, knobs } from './src/panel.js';
import init, * as engine from './engine/revelatio.js';

const views = JSON.parse(document.getElementById('views').textContent);
const $ = (q) => document.querySelector(q);
const packed = document.getElementById('engine').textContent.trim();
const ready = (async () => {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const plain = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  await init({ module_or_path: await plain.arrayBuffer() });
  return engine;
})();
let player;
let asked = 0;

async function show() {
  const turn = ++asked;
  const [slug, query = ''] = decodeURIComponent(location.hash.slice(1)).split('?');
  const v = views.find((x) => x.slug === slug) ?? views.find((x) => x.slug === 'black-hole');
  player?.close();
  player = undefined;
  document.documentElement.className = 'one ' + v.mood;
  document.title = `${v.title} | Revelatio Noetica`;
  const live = $('.live');
  Object.assign(live.dataset, { chamber: v.chamber, view: v.view, label: `${v.title}: ${v.line}`, set: v.start });
  for (const k of ['title', 'line', 'read', 'try']) $('#' + k).textContent = v[k];
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.hash === '#' + v.slug);
  $('nav a[aria-current]')?.scrollIntoView({ block: 'nearest' });
  $('.bar').replaceChildren();
  $('.knobs').replaceChildren();
  try {
    const next = await mount(live, { settings: query, engine: ready });
    if (turn !== asked) return next.close();
    player = next;
    bar(player, $('.bar'), $('.stage'));
    $('aside').hidden = !knobs(player, $('.knobs')).count;
  } catch {
    $('#line').textContent = 'This browser can’t run the live version.';
  }
}
addEventListener('hashchange', show);
show();

const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
$('#find').addEventListener('input', (e) => {
  const words = fold(e.target.value).split(/\s+/).filter(Boolean);
  for (const a of document.querySelectorAll('nav a')) a.hidden = !words.every((w) => fold(a.dataset.words).includes(w));
  for (const h of document.querySelectorAll('nav section')) h.hidden = !h.querySelector('a:not([hidden])');
});
