// A view inside somebody else's page.
import { mount } from './player.js';
import { bar, button, knobs } from './panel.js';

const live = document.querySelector('.live');
const box = document.querySelector('.stagebox');
const under = document.querySelector('.bar');
const drawer = document.querySelector('.drawer');
const name = document.querySelector('.name');
if (new URLSearchParams(location.search).get('bar') === '0') document.documentElement.classList.add('bare');

mount(live).then((player) => {
  bar(player, under, document.documentElement);
  under.append(name);
  const { count } = knobs(player, drawer.firstElementChild);
  if (count) {
    const open = button('knobs', 'Settings', () => {
      drawer.hidden = !drawer.hidden;
      open.setAttribute('aria-pressed', String(!drawer.hidden));
    });
    under.insertBefore(open, under.lastElementChild);
  }
  const carry = () => (name.href = name.dataset.href + (player.settings() ? '?' + player.settings() : ''));
  player.addEventListener('changed', carry);
  player.addEventListener('moved', carry);
}).catch(() => {
  const p = document.createElement('p');
  p.className = 'sorry';
  p.textContent = 'This browser can’t run the live version.';
  box.append(p);
});
