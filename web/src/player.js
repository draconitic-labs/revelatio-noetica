// One live view on a page. `mount(element)` turns
//   <div class="live" data-chamber="…" data-view="…"><img …></div>
// into a running picture, and returns the player behind it.

const here = new URL('./', import.meta.url);
const version = new URL(import.meta.url).search;
let loading;

function engine() {
  loading ??= import(new URL('engine/revelatio.js' + version, here)).then(async (m) => {
    // Kept packed, under a name that content networks keep copies of.
    const packed = await fetch(new URL('engine/revelatio.bin' + version, here));
    const plain = packed.body.pipeThrough(new DecompressionStream('gzip'));
    await m.default({ module_or_path: new Response(plain, { headers: { 'content-type': 'application/wasm' } }) });
    return m;
  });
  return loading;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Player extends EventTarget {
  constructor(root, options = {}) {
    super();
    this.root = root;
    this.options = options;
    this.scale = 1;
    this.slow = 0;
    this.seen = 0;
    this.fingers = new Map();
  }

  async open() {
    const { chamber, view } = this.root.dataset;
    this.gl = document.createElement('canvas');
    this.gl.className = 'live-picture';
    this.gl.tabIndex = 0;
    this.gl.setAttribute('role', 'img');
    this.gl.setAttribute('aria-label', this.root.dataset.label || '');
    this.ink = document.createElement('canvas');
    this.ink.className = 'live-ink';
    this.ink.setAttribute('aria-hidden', 'true');
    this.root.append(this.gl, this.ink);
    this.measure();
    const m = await (this.options.engine ?? engine());
    this.view = await m.View.open(this.gl, chamber, view);
    this.begin();
    this.restore(this.options.settings ?? location.search);
    if (still.matches && !this.options.play) this.view.play(false);
    this.fresh = true;
    this.watch();
    this.touchable();
    this.step(performance.now());
    this.root.classList.add('is-live');
    this.say('ready');
    return this;
  }

  say(name) {
    this.dispatchEvent(new Event(name));
  }

  // ---- size and time

  measure() {
    const box = this.root.getBoundingClientRect();
    this.w = Math.max(16, box.width);
    this.h = Math.max(16, box.height);
    const dots = Math.min(Math.max(devicePixelRatio || 1, 1.5), 2) * this.scale;
    const w = Math.round(this.w * dots);
    const h = Math.round(this.h * dots);
    if (this.gl.width !== w || this.gl.height !== h) {
      this.gl.width = w;
      this.gl.height = h;
      this.view?.resize(w, h);
    }
    const sharp = Math.min(devicePixelRatio || 1, 2);
    this.ink.width = Math.round(this.w * sharp);
    this.ink.height = Math.round(this.h * sharp);
    this.sharp = sharp;
    this.fresh = true;
  }

  watch() {
    this.eyes = [new ResizeObserver(() => {
      this.measure();
      this.wake();
    }), new IntersectionObserver(([e]) => {
      this.onscreen = e.isIntersecting;
      this.wake();
    })];
    for (const eye of this.eyes) eye.observe(this.root);
    document.addEventListener('visibilitychange', () => this.wake());
    this.gl.addEventListener('webglcontextlost', () => {
      if (this.dead) return; // Closed on purpose, and the next picture may already be here.
      this.root.classList.remove('is-live');
      this.dead = true;
    });
  }

  // Let go of the picture and of the graphics card.
  close() {
    this.dead = true;
    for (const eye of this.eyes) eye.disconnect();
    cancelAnimationFrame(this.waiting);
    this.view.free();
    this.gl.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl.remove();
    this.ink.remove();
    this.root.classList.remove('is-live');
  }

  wake() {
    if (this.waiting || this.dead) return;
    this.last = undefined;
    this.waiting = requestAnimationFrame((t) => this.step(t));
  }

  step(now) {
    this.waiting = 0;
    if (this.dead || !this.view) return;
    const dt = this.last === undefined ? 0 : (now - this.last) / 1000;
    this.last = now;
    const moving = this.view.playing() || this.sweeping;
    if (moving || this.fresh) {
      this.view.frame(Math.min(dt, 0.1));
      this.fresh = false;
      this.letter();
      this.say('frame');
      if (moving) this.pace(dt);
    }
    if (document.hidden || this.onscreen === false) return;
    if (moving || this.fingers.size) this.waiting = requestAnimationFrame((t) => this.step(t));
  }

  // A picture that cannot keep up gets fewer pixels rather than fewer frames.
  pace(dt) {
    if (++this.seen < 20 || dt <= 0 || dt > 0.5) return;
    this.slow = this.slow * 0.95 + dt * 0.05;
    if (this.slow > 0.03 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * 0.75);
      this.seen = 0;
      this.slow = 0;
      this.measure();
    }
  }

  letter() {
    const list = JSON.parse(this.view.labels(this.w, this.h));
    if (!list.length && !this.lettered) return;
    this.lettered = list.length;
    const c = this.ink.getContext('2d');
    c.setTransform(this.sharp, 0, 0, this.sharp, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    const grow = clamp(this.h / 480, 0.85, 1.6);
    for (const [x, y, across, down, text, size, colour] of list) {
      c.font = `${size * grow}px Inter, system-ui, sans-serif`;
      c.fillStyle = colour;
      c.textAlign = ['left', 'center', 'right'][across * 2];
      c.textBaseline = ['top', 'middle', 'bottom'][down * 2];
      c.fillText(text, x, y);
    }
  }

  // ---- hands

  touchable() {
    const g = this.gl;
    const claims = this.view.touches();
    g.style.touchAction = claims ? 'none' : 'pan-y pinch-zoom';
    g.style.cursor = claims ? 'crosshair' : 'grab';
    const at = (e) => {
      const b = g.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    g.addEventListener('contextmenu', (e) => e.preventDefault());
    g.addEventListener('pointerdown', (e) => {
      g.setPointerCapture(e.pointerId);
      g.focus({ preventScroll: true });
      const [x, y] = at(e);
      this.fingers.set(e.pointerId, [x, y]);
      this.hand = claims && e.button === 0 && !e.shiftKey ? 'touch' : e.button === 2 || e.shiftKey ? 'pan' : 'drag';
      if (this.fingers.size > 1) this.hand = 'pinch';
      if (this.hand === 'touch') this.view.touch(0, x, y, this.w, this.h);
      if (this.hand === 'drag') g.style.cursor = 'grabbing';
      this.fresh = true;
      this.wake();
    });
    g.addEventListener('pointermove', (e) => {
      const was = this.fingers.get(e.pointerId);
      if (!was) return;
      const [x, y] = at(e);
      const [dx, dy] = [x - was[0], y - was[1]];
      if (this.hand === 'pinch' && this.fingers.size === 2) {
        const [a, b] = [...this.fingers.values()];
        const before = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.fingers.set(e.pointerId, [x, y]);
        const [c, d] = [...this.fingers.values()];
        const after = Math.hypot(c[0] - d[0], c[1] - d[1]);
        if (before > 0 && after > 0) this.view.zoom(Math.log(after / before) / 0.0015);
        this.view.pan(dx / 2, dy / 2, this.w, this.h);
      } else {
        this.fingers.set(e.pointerId, [x, y]);
        if (this.hand === 'touch') this.view.touch(1, x, y, this.w, this.h);
        else if (this.hand === 'pan') this.view.pan(dx, dy, this.w, this.h);
        else if (this.hand === 'drag') this.view.drag(dx, dy, this.w, this.h);
      }
      this.fresh = true;
      this.wake();
    });
    const up = (e) => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (this.hand === 'touch') this.view.touch(2, 0, 0, this.w, this.h);
      g.style.cursor = claims ? 'crosshair' : 'grab';
      this.say('moved');
    };
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
    g.addEventListener('dblclick', () => {
      this.straighten();
      this.fresh = true;
      this.wake();
      this.say('moved');
    });
    // The wheel belongs to the page until somebody has taken hold of the picture.
    g.addEventListener('pointerleave', () => this.fingers.size || g.blur());
    g.addEventListener('wheel', (e) => {
      if (document.activeElement !== g && !e.ctrlKey && !document.fullscreenElement) return;
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 32 : 1;
      this.view.zoom(clamp(-e.deltaY * lines, -240, 240));
      this.fresh = true;
      this.wake();
      this.say('moved');
    }, { passive: false });
    g.addEventListener('keydown', (e) => {
      const push = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
      if (push) this.view.drag(push[0], push[1], this.w, this.h);
      else if (e.key === '+' || e.key === '=') this.view.zoom(120);
      else if (e.key === '-') this.view.zoom(-120);
      else if (e.key === '0') this.straighten();
      else if (e.key === ' ') this.play(!this.view.playing());
      else return;
      e.preventDefault();
      this.fresh = true;
      this.wake();
      this.say('moved');
    });
  }

  // ---- what the page around it can ask for

  play(on) {
    this.view.play(on);
    this.wake();
    this.say('play');
  }

  seek(t) {
    this.view.seek(t);
    this.fresh = true;
    this.wake();
  }

  controls() {
    return JSON.parse(this.view.controls());
  }

  set(key, value) {
    this.view.set(key, Number(value));
    this.fresh = true;
    this.wake();
  }

  sweep(key) {
    const on = this.view.sweep(key);
    this.sweeping = on;
    this.wake();
    return on;
  }

  straighten() {
    this.view.reset_camera();
    const at = new URLSearchParams(this.root.dataset.set || '').get('at');
    if (at) this.restore('at=' + at);
  }

  reset() {
    this.view.reset();
    this.begin();
    this.sweeping = false;
    this.fresh = true;
    this.wake();
    this.say('moved');
  }

  // How this view opens: its page may ask for something other than the engine's own defaults.
  begin() {
    this.view.reset_camera();
    this.restore(this.root.dataset.set || '');
    this.plain = Object.fromEntries(this.controls().map((c) => [c.key, c.value]));
    this.home = String(this.view.camera());
  }

  // Settings as a query string: only what was changed, so a plain view stays plain.
  settings() {
    const q = new URLSearchParams();
    for (const c of this.controls()) {
      if (c.key in this.plain && this.plain[c.key] === c.value) continue;
      const v = typeof c.value === 'number' ? +c.value.toPrecision(6) : c.value ? 1 : 0;
      q.set(c.key, v);
    }
    const cam = [...this.view.camera()];
    if (cam.length && String(cam) !== this.home) q.set('at', cam.map((v) => +v.toPrecision(5)).join(','));
    return q.toString();
  }

  restore(query) {
    for (const [k, v] of new URLSearchParams(query)) {
      if (k === 'at') this.view.look(new Float32Array(v.split(',').map(Number)));
      else if (k === 't') this.view.seek(Number(v) || 0);
      else if (k !== 'v' && Number.isFinite(Number(v))) this.view.set(k, Number(v));
    }
  }

  // A still at any size, words included.
  async picture(w = this.gl.width, h = this.gl.height) {
    const [gw, gh, was] = [this.gl.width, this.gl.height, this.ink];
    this.gl.width = w;
    this.gl.height = h;
    this.view.resize(w, h);
    this.view.draw();
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const c = out.getContext('2d');
    c.drawImage(this.gl, 0, 0);
    this.ink = out;
    const k = h / this.h;
    c.setTransform(k, 0, 0, k, 0, 0);
    for (const [x, y, across, down, text, size, colour] of JSON.parse(this.view.labels(w / k, this.h))) {
      c.font = `${size * clamp(this.h / 480, 0.85, 1.6)}px Inter, system-ui, sans-serif`;
      c.fillStyle = colour;
      c.textAlign = ['left', 'center', 'right'][across * 2];
      c.textBaseline = ['top', 'middle', 'bottom'][down * 2];
      c.fillText(text, x, y);
    }
    this.ink = was;
    this.gl.width = gw;
    this.gl.height = gh;
    this.view.resize(gw, gh);
    this.fresh = true;
    this.wake();
    return new Promise((done) => out.toBlob(done, 'image/png'));
  }
}

export const mount = (root, options) => new Player(root, options).open();
