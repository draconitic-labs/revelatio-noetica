// One view on a page of its own.
import { mount } from './player.js';
import { bar, knobs } from './panel.js';

const $ = (s) => document.querySelector(s);
const stage = $('.stage');

mount($('.stage .live')).then((player) => {
  bar(player, $('.stage .bar'), stage);
  const panel = knobs(player, $('.knobs'));
  if (panel.count) $('.stage aside').hidden = false;

  // The address and the line to paste both carry whatever has been changed.
  const code = $('#embed');
  const link = () => {
    const q = player.settings();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
    code.value = code.dataset.code.replace('{q}', q ? '?' + q.replaceAll('&', '&amp;') : '');
  };
  let later;
  const soon = () => {
    clearTimeout(later);
    later = setTimeout(link, 250);
  };
  player.addEventListener('changed', soon);
  player.addEventListener('moved', soon);
  link();

  for (const b of document.querySelectorAll('[data-set]')) {
    b.disabled = false;
    b.addEventListener('click', () => {
      for (const [k, v] of Object.entries(JSON.parse(b.dataset.set))) player.set(k, Number(v));
      panel.refresh();
      soon();
      stage.scrollIntoView({ block: 'nearest' });
    });
  }

  const give = (blob, ext) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${document.body.dataset.slug}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const still = $('#still');
  still.disabled = false;
  still.addEventListener('click', async () => give(await player.picture(3840, 2160), 'png'));

  const film = $('#film');
  const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (type && player.gl.captureStream) {
    film.disabled = false;
    let tape;
    film.addEventListener('click', () => {
      if (tape?.state === 'recording') return tape.stop();
      const parts = [];
      tape = new MediaRecorder(player.gl.captureStream(60), { mimeType: type, videoBitsPerSecond: 12e6 });
      tape.ondataavailable = (e) => parts.push(e.data);
      tape.onstop = () => {
        film.textContent = film.dataset.idle;
        give(new Blob(parts, { type }), type.startsWith('video/mp4') ? 'mp4' : 'webm');
      };
      player.play(true);
      tape.start();
      film.textContent = 'Stop and save';
    });
  }
}).catch(() => {
  const p = document.createElement('p');
  p.className = 'sorry';
  p.textContent = 'This browser can’t run the live version.';
  $('.stage .live').append(p);
});

$('#copy').addEventListener('click', async (e) => {
  const code = $('#embed');
  code.select();
  await navigator.clipboard?.writeText(code.value);
  e.target.textContent = 'Copied';
  setTimeout(() => (e.target.textContent = 'Copy'), 1500);
});
