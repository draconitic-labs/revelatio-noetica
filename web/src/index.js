// The way in: one live picture, a search, and films that play as you pass them.
import { mount } from './player.js';

const first = document.querySelector('.hall .live');
if (first) mount(first, { settings: '' }).catch(() => {});

for (const el of document.querySelectorAll('.step .live')) {
  // Each step starts when it is reached: a browser allows only so many at once.
  new IntersectionObserver(([e], seen) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    mount(el, { settings: '' }).catch(() => {});
  }, { rootMargin: '200px' }).observe(el);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const start = (tile) => {
  if (calm.matches || tile.querySelector('video')) return;
  const film = document.createElement('video');
  Object.assign(film, { muted: true, loop: true, playsInline: true, src: tile.dataset.film });
  film.setAttribute('aria-hidden', 'true');
  film.addEventListener('playing', () => tile.querySelector('.frame').append(film), { once: true });
  film.play().catch(() => {});
  tile.film = film;
};
const stop = (tile) => {
  tile.film?.pause();
  tile.film?.remove();
  tile.film = undefined;
};
const hover = matchMedia('(hover: hover)');
for (const tile of document.querySelectorAll('.tile[data-film]')) {
  tile.addEventListener('pointerenter', () => hover.matches && start(tile));
  tile.addEventListener('pointerleave', () => hover.matches && stop(tile));
  tile.addEventListener('focus', () => start(tile));
  tile.addEventListener('blur', () => stop(tile));
}
// Without a pointer to hover with, the picture in the middle of the screen moves.
if (!hover.matches) {
  const mid = new IntersectionObserver((list) => list.forEach((e) => (e.isIntersecting ? start : stop)(e.target)), { rootMargin: '-35% 0px -35% 0px' });
  document.querySelectorAll('.tile[data-film]').forEach((t) => mid.observe(t));
}

const find = document.querySelector('.find input');
if (find) {
  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tiles = [...document.querySelectorAll('.tile')].map((el) => [el, fold(el.dataset.words || el.textContent)]);
  const none = document.querySelector('.none');
  const look = () => {
    const words = fold(find.value).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const [el, text] of tiles) {
      const hit = words.every((w) => text.includes(w));
      el.hidden = !hit;
      n += hit;
    }
    for (const c of document.querySelectorAll('.chamber, .shelf')) c.hidden = !c.querySelector('.tile:not([hidden])');
    document.querySelector('.walks').hidden = words.length > 0;
    none.hidden = n > 0;
  };
  find.addEventListener('input', look);
  find.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const hit = tiles.find(([el]) => !el.hidden);
    if (find.value && hit) location.href = hit[0].href;
  });
  if (find.value) look();
}
