// The bar under a live picture and the knobs beside it: shared by the pages and the embeds.

const svg = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const icons = {
  play: svg('<path d="M6 4l10 6-10 6z"/>'),
  pause: svg('<path d="M7 4v12M13 4v12"/>'),
  back: svg('<path d="M4 10a6 6 0 1 0 2-4.5M4 3v4h4"/>'),
  full: svg('<path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>'),
  knobs: svg('<path d="M3 6h7M14 6h3M3 14h3M10 14h7"/><circle cx="12" cy="6" r="2"/><circle cx="8" cy="14" r="2"/>'),
  sweep: svg('<path d="M2 10c2-6 4-6 6 0s4 6 6 0 3-4 4-4"/>'),
};

export function button(kind, label, act) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'icon';
  b.innerHTML = icons[kind];
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', act);
  return b;
}

const read = (c) => {
  if (c.kind === 'int') return String(c.value);
  const span = c.max - c.min;
  const digits = span >= 50 ? 1 : span >= 1 ? 2 : 3;
  return c.value.toFixed(digits) + (c.unit ? '\u00a0' + c.unit : '');
};

// Fill `bar` with play, time and full screen. `whole` is what goes full screen.
export function bar(player, el, whole) {
  const play = button('pause', 'Pause', () => player.play(!player.view.playing()));
  const time = document.createElement('input');
  time.type = 'range';
  time.className = 'time';
  time.min = 0;
  time.step = 0.01;
  time.setAttribute('aria-label', 'Time');
  const clock = document.createElement('output');
  let held = false;
  time.addEventListener('pointerdown', () => (held = true));
  addEventListener('pointerup', () => (held = false));
  time.addEventListener('input', () => player.seek(Number(time.value)));
  const again = button('back', 'Start again', () => player.reset());
  el.append(play, time, clock, again);
  if (document.fullscreenEnabled) {
    el.append(button('full', 'Full screen', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else whole.requestFullscreen();
    }));
  }
  const follow = () => {
    const on = player.view.playing();
    play.innerHTML = on ? icons.pause : icons.play;
    play.title = on ? 'Pause' : 'Play';
    play.setAttribute('aria-label', play.title);
  };
  const tick = () => {
    time.max = player.view.span();
    if (!held) time.value = player.view.time();
    clock.textContent = player.view.time().toFixed(1) + '\u00a0s';
  };
  player.addEventListener('play', follow);
  player.addEventListener('frame', tick);
  follow();
  tick();
  return { play, time, again };
}

// Draw a knob for every control this view has. Knobs come and go as others make them matter.
export function knobs(player, el) {
  let shown = '';
  let live = [];
  const build = () => {
    const list = player.controls();
    shown = list.map((c) => c.key).join();
    live = [];
    el.replaceChildren(...list.map((c) => {
      const row = document.createElement('div');
      row.className = 'knob';
      const name = document.createElement('label');
      name.textContent = c.label;
      name.htmlFor = 'k-' + c.key;
      const change = (v) => {
        player.set(c.key, v);
        player.say('changed');
        refresh();
      };
      if (c.kind === 'toggle') {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.id = name.htmlFor;
        box.checked = c.value;
        box.addEventListener('change', () => change(box.checked ? 1 : 0));
        row.classList.add('tick');
        row.append(box, name);
        live.push((n) => (box.checked = n.value));
        return row;
      }
      const wide = document.createElement('div');
      wide.className = 'wide';
      if (c.kind === 'choice') {
        const pick = document.createElement('select');
        pick.id = name.htmlFor;
        pick.append(...c.options.map((o, i) => new Option(o, i, false, i === c.value)));
        pick.addEventListener('change', () => change(pick.value));
        wide.append(pick);
        row.append(name, wide);
        live.push((n) => (pick.value = n.value));
        return row;
      }
      const slide = document.createElement('input');
      slide.type = 'range';
      slide.id = name.htmlFor;
      slide.min = c.min;
      slide.max = c.max;
      slide.step = c.kind === 'int' ? 1 : (c.max - c.min) / 1000;
      slide.value = c.value;
      const out = document.createElement('output');
      out.textContent = read(c);
      slide.addEventListener('input', () => change(slide.value));
      const sweep = button('sweep', `Run ${c.label} back and forth`, () => {
        sweep.setAttribute('aria-pressed', String(player.sweep(c.key)));
      });
      wide.append(slide, sweep);
      row.append(name, out, wide);
      live.push((n) => {
        if (document.activeElement !== slide || player.sweeping) slide.value = n.value;
        out.textContent = read(n);
      });
      return row;
    }));
    return list.length;
  };
  const refresh = () => {
    const list = player.controls();
    if (list.map((c) => c.key).join() !== shown) build();
    else list.forEach((c, i) => live[i](c));
  };
  let n = 0;
  player.addEventListener('frame', () => {
    if (player.sweeping && ++n % 4 === 0) refresh();
  });
  player.addEventListener('moved', refresh);
  const count = build();
  return { refresh, count };
}
