// The atlas on a wall: one view after another, full screen, turning slowly, each with a
// code that opens it on a phone. ?each=60 is a minute each, ?path=… keeps to one path,
// ?only=knots,black-hole to the views named, ?only=all shows every one.
import { mount } from './player.js';

const $ = (q) => document.querySelector(q);
const all = JSON.parse($('#views').textContent);
const ask = new URLSearchParams(location.search);
const each = 1000 * Math.min(3600, Math.max(8, Number(ask.get('each')) || 40));
const named = ask.get('only')?.split(',') ?? all.paths[ask.get('path')];
const list = all.views.filter((v) => (named && !named.includes('all') ? named.includes(v.slug) : named || v.wall));
if (named && !named.includes('all')) list.sort((a, b) => named.indexOf(a.slug) - named.indexOf(b.slug));
if (!list.length) list.push(...all.views);

const plate = $('.plate');
const layers = [...document.querySelectorAll('.live')];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let at = Math.max(0, list.findIndex((v) => v.slug === location.hash.slice(1)));
let player;
let turn = 0;
let busy = false;
let next;

// A long formula is set smaller to fit the margin, and left out when it would be too small to read.
const fit = () => {
  const symbols = plate.querySelector('div');
  symbols.hidden = false;
  symbols.style.fontSize = '';
  const share = plate.clientWidth / (symbols.scrollWidth || 1);
  if (share < 1) symbols.style.fontSize = `calc(${getComputedStyle(symbols).fontSize} * ${share})`;
  symbols.hidden = share < 0.6;
};
addEventListener('resize', fit);
document.fonts.ready.then(fit);

function write(v) {
  plate.classList.toggle('right', at % 2 === 1);
  plate.querySelector('strong').textContent = v.title;
  plate.querySelector('span').textContent = v.line;
  plate.querySelector('div').innerHTML = v.symbols;
  fit();
  plate.querySelector('path').setAttribute('d', v.code);
  plate.querySelector('a').href = './' + v.slug;
}

async function show(step) {
  if (busy) return;
  busy = true;
  clearTimeout(next);
  at = (at + step + list.length) % list.length;
  const v = list[at];
  const [old, fresh] = [player, layers[turn++ % 2]];
  Object.assign(fresh.dataset, { chamber: v.chamber, view: v.view, set: v.start, label: v.title });
  try {
    player = await mount(fresh, { settings: '', play: true });
    // A round thing turns while nobody holds it.
    let last;
    const p = player;
    const slowly = (now) => {
      if (p.dead) return;
      if (last && !p.view.flat() && !p.fingers.size) p.view.drag((-(now - last) / 1000) * p.w * 0.006, 0, p.w, p.h);
      last = now;
      requestAnimationFrame(slowly);
    };
    requestAnimationFrame(slowly);
    plate.classList.remove('on');
    await wait(old ? 700 : 100);
    fresh.classList.add('on');
    old?.root.classList.remove('on');
    write(v);
    history.replaceState(null, '', location.search + '#' + v.slug);
    await wait(900);
    plate.classList.add('on');
    await wait(700);
    old?.close();
  } catch {
    if (!player) plate.querySelector('strong').textContent = 'This browser can’t run the live version.';
  }
  busy = false;
  later(each);
}

const born = performance.now();
function later(ms) {
  clearTimeout(next);
  next = setTimeout(() => {
    if (player?.fingers.size) return later(each);
    // A page that is up for months starts afresh every few hours, when the network is there.
    if (performance.now() - born > 4 * 3600e3 && navigator.onLine) return location.reload();
    show(1);
  }, ms);
}

show(0);

const awake = () => document.hidden || navigator.wakeLock?.request('screen').catch(() => {});
awake();
document.addEventListener('visibilitychange', awake);

let quiet;
const stir = () => {
  document.documentElement.classList.add('stir');
  clearTimeout(quiet);
  quiet = setTimeout(() => document.documentElement.classList.remove('stir'), 2500);
};
addEventListener('pointermove', stir);
addEventListener('pointerdown', () => later(Math.max(each, 60000)));
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === ' ') show(1);
  if (e.key === 'ArrowLeft') show(-1);
  if (e.key === 'f') full();
});
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
$('.full').addEventListener('click', full);
