// The atlas as a hall to walk through. Pictures hang along a winding path and shine in the floor;
// the nearest ones move.

const canvas = document.querySelector('.walk canvas');
const plate = document.querySelector('.plate');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
const rooms = JSON.parse(document.getElementById('rooms').textContent);
const version = new URL(import.meta.url).search;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const EYE = 1.65;
const STEP = 3.4; // metres of path between one picture and the next, which hangs opposite
const [WIDE, TALL] = [4.8, 2.7];

// ---- the path

const bend = (s) => 0.5 * Math.sin(s / 17) + 0.32 * Math.sin(s / 41 + 1);
const trail = [[0, 0, bend(0)]];
const point = (s) => {
  const i = clamp(Math.floor(s * 2), 0, 1e5);
  while (trail.length <= i + 1) {
    const [x, z] = trail.at(-1);
    const a = bend(trail.length / 2);
    trail.push([x + Math.sin(a) / 2, z - Math.cos(a) / 2, a]);
  }
  const [a, b] = [trail[i], trail[i + 1]];
  const f = s * 2 - i;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};

// ---- what hangs where

const pictures = [];
const signs = [];
let s = 9;
for (const room of rooms) {
  signs.push({ text: room.name, s: s - 3, size: 1.5 });
  s += 3;
  for (const c of room.chambers) {
    signs.push({ text: c.name, s: s - 0.6, size: 0.62, colour: c.colour });
    s += 2.2;
    for (const [slug, title, line] of c.views) {
      const side = pictures.length % 2 ? 1 : -1;
      const [x, z, a] = point(s);
      // Each picture is turned a little towards whoever is coming.
      const turn = a + side * (Math.PI / 2 - 0.86);
      const at = [x + Math.cos(a) * side * 4.9, 2.05, z + Math.sin(a) * side * 4.9];
      pictures.push({ slug, title, line, s, side, big: 1, at, turn, right: [Math.cos(turn), 0, Math.sin(turn)], face: [-Math.sin(turn), 0, Math.cos(turn)] });
      s += STEP;
    }
    s += 1.6;
  }
}
// The last one hangs across the end of the hall, twice the size.
const end = pictures.at(-1);
s += 9;
{
  const [x, z, a] = point(s);
  Object.assign(end, { s: s - 9, big: 2, at: [x, 3.3, z], turn: a, right: [Math.cos(a), 0, Math.sin(a)], face: [-Math.sin(a), 0, Math.cos(a)] });
}
const END = s - 9;

// ---- drawing

const program = gl.createProgram();
for (const [kind, text] of [[gl.VERTEX_SHADER, `#version 300 es
uniform mat4 view; uniform vec3 at, right, up; out vec2 uv; out float far;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = vec2(c.x, 1.0 - c.y);
  vec4 p = view * vec4(at + (c.x * 2.0 - 1.0) * right + (c.y * 2.0 - 1.0) * up, 1.0);
  far = p.w; gl_Position = p;
}`], [gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform sampler2D tex; uniform vec4 tint; uniform float mode, blur; in vec2 uv; in float far; out vec4 o;
void main() {
  float mist = exp(-far * far / 2400.0);
  if (mode < 0.5) {                      // a picture, with a thin edge
    vec2 e = min(uv, 1.0 - uv) * vec2(16.0, 9.0);
    vec3 c = texture(tex, uv).rgb;
    c = mix(vec3(0.30), 1.3 * c, smoothstep(0.03, 0.05, min(e.x, e.y)));
    o = vec4(c * tint.rgb * mist, 1.0);
  } else if (mode < 1.5) {               // its reflection: upside down, softer, fading with depth
    vec3 c = textureLod(tex, uv, blur).rgb;
    float side = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x);
    o = vec4(c * tint.rgb * mist * side * pow(uv.y, 1.6), 0.0);
  } else if (mode < 2.5) {               // words
    o = vec4(tint.rgb * texture(tex, uv).a * tint.a * mist, 0.0);
  } else {                               // the light a picture throws on the floor and the dark round it
    vec2 d = (uv - 0.5) * 2.0;
    float g = exp(-dot(d, d) * 3.2) - 0.04;
    o = vec4(tint.rgb * max(g, 0.0) * tint.a * mist, 0.0);
  }
}`]]) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, text);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program, shader);
}
gl.linkProgram(program);
gl.useProgram(program);
const at = Object.fromEntries(['view', 'at', 'right', 'up', 'tex', 'tint', 'mode', 'blur'].map((n) => [n, gl.getUniformLocation(program, n)]));
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.blendFunc(gl.ONE, gl.ONE);

const texture = (source, mips) => {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
  }
  return t;
};

const quad = (mode, tex, centre, right, up, tint, blur = 0) => {
  gl.uniform1f(at.mode, mode);
  gl.uniform1f(at.blur, blur);
  if (tex) gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform3fv(at.at, centre);
  gl.uniform3fv(at.right, right);
  gl.uniform3fv(at.up, up);
  gl.uniform4fv(at.tint, tint);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};

const words = (text, size, weight = 500) => {
  const c = document.createElement('canvas');
  const pen = c.getContext('2d');
  const font = `${weight} 88px "Cormorant Garamond", Georgia, serif`;
  pen.font = font;
  c.width = Math.ceil(pen.measureText(text).width) + 24;
  c.height = 120;
  pen.font = font;
  pen.fillStyle = '#fff';
  pen.textBaseline = 'middle';
  pen.fillText(text, 12, 62);
  return { tex: texture(c, true), wide: (c.width / c.height) * size, tall: size };
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const scale = (v, k) => v.map((x) => x * k);

// ---- pictures come as they are approached, and films play in the nearest few

async function bring(p) {
  p.asked = true;
  const image = new Image();
  image.fetchPriority = Math.abs(p.s - me.to - 4) < 12 ? 'high' : 'low';
  image.src = `./media/${p.slug}-s.webp${version}`;
  try {
    await image.decode();
  } catch {
    return;
  }
  const tiny = document.createElement('canvas');
  tiny.width = tiny.height = 1;
  const pen = tiny.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0, 1, 1);
  const mean = [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
  const top = Math.max(...mean, 0.02);
  p.glow = mean.map((v) => (v / top) * 0.5 + 0.12);
  p.tex = texture(image, true);
  p.since = performance.now();
}

function cast(near) {
  for (const p of pictures) {
    if (near.has(p) && !p.film && p.tex) {
      p.film = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, src: `./media/${p.slug}.mp4${version}` });
      p.film.play().catch(() => {});
    } else if (!near.has(p) && p.film) {
      p.film.pause();
      p.film.removeAttribute('src');
      p.film.load();
      p.film = undefined;
      if (p.moving) gl.deleteTexture(p.moving);
      p.moving = undefined;
    }
  }
}

// ---- walking

const me = { s: 0, to: 0, look: 0, lookTo: 0, tilt: 0, near: 0, nearTo: 0, facing: null };
const from = pictures.findIndex((p) => '#' + p.slug === location.hash);
const keys = new Set();

function face(p) {
  me.facing = p;
  me.to = p.s;
  me.nearTo = 1;
}

function away() {
  if (!me.facing) return;
  me.facing = null;
  me.nearTo = 0;
  me.lookTo = 0;
}

const walk = (metres) => {
  away();
  me.to = clamp(me.to + metres, 0, END);
};

function nearest() {
  let best = null;
  for (const p of pictures) if (!best || Math.abs(p.s - me.s - 1.5) < Math.abs(best.s - me.s - 1.5)) best = p;
  return best;
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const p = me.facing;
  if (e.key === 'Enter' && p && e.target.tagName !== 'A') location.href = './' + p.slug;
  else if (e.key === 'Escape') away();
  else if (e.key === 'ArrowRight' && p) face(pictures[Math.min(pictures.indexOf(p) + 1, pictures.length - 1)]);
  else if (e.key === 'ArrowLeft' && p) face(pictures[Math.max(pictures.indexOf(p) - 1, 0)]);
  else if (e.key === ' ' && !p) face(nearest());
  else if (/^(Arrow|[wasd]$)/.test(e.key)) keys.add(e.key);
  else return;
  if (e.target.tagName !== 'A') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  walk(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160) * 0.022);
}, { passive: false });

let grip;
canvas.addEventListener('pointerdown', (e) => {
  document.body.classList.toggle('by-touch', e.pointerType === 'touch');
  grip = { x: e.clientX, y: e.clientY, far: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!grip) {
    canvas.style.cursor = hit(e) ? 'pointer' : 'grab';
    return;
  }
  const [dx, dy] = [e.clientX - grip.x, e.clientY - grip.y];
  grip.x = e.clientX;
  grip.y = e.clientY;
  grip.far += Math.abs(dx) + Math.abs(dy);
  if (grip.far < 8) return;
  // A finger walks by pushing the floor; a mouse only looks round.
  if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) walk(dy * 0.03);
  else if (!me.facing) me.lookTo = clamp(me.lookTo - dx * 0.0035, -2.4, 2.4);
});
const release = (e) => {
  const still = grip && grip.far < 8;
  grip = undefined;
  if (e.type !== 'pointerup' || !still) return;
  const p = hit(e);
  if (p && p === me.facing) location.href = './' + p.slug;
  else if (p) face(p);
  else if (me.facing) away();
  else walk(6);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

let camera;
function hit(e) {
  if (!camera) return null;
  const box = canvas.getBoundingClientRect();
  const nx = ((e.clientX - box.left) / box.width) * 2 - 1;
  const ny = 1 - ((e.clientY - box.top) / box.height) * 2;
  const ray = [0, 1, 2].map((i) => camera.ahead[i] + camera.right[i] * nx * camera.fx + camera.up[i] * ny * camera.fy);
  let best = null;
  for (const p of pictures) {
    const down = ray[0] * p.face[0] + ray[2] * p.face[2];
    if (down > -1e-3) continue;
    const t = ((p.at[0] - camera.eye[0]) * p.face[0] + (p.at[2] - camera.eye[2]) * p.face[2]) / down;
    if (t < 0 || t > 40 || (best && t > best.t)) continue;
    const q = [0, 1, 2].map((i) => camera.eye[i] + ray[i] * t - p.at[i]);
    const across = q[0] * p.right[0] + q[2] * p.right[2];
    if (Math.abs(across) < (WIDE / 2) * p.big && Math.abs(q[1]) < (TALL / 2) * p.big) best = { p, t };
  }
  return best?.p;
}

// ---- each frame

const near = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const turnTo = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
let last = 0;
let pace = 16;
let ease = 0;
let settle = 0;
let lettered = false;
let named;
let yaw = bend(0);

function frame(now) {
  requestAnimationFrame(frame);
  const took = now - last;
  const dt = Math.min(took / 1000, 0.25);
  last = now;
  // A machine that can't keep up gets fewer dots and fewer films.
  pace += (Math.min(took, 120) - pace) * 0.12;
  if (pace > 42 && ease < 3 && now > settle) {
    ease++;
    settle = now + 1200;
  }
  const dots = Math.min(devicePixelRatio || 1, 2) * [1, 0.75, 0.6, 0.45][ease];
  const [w, h] = [Math.round(canvas.clientWidth * dots), Math.round(canvas.clientHeight * dots)];
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];

  const push = (keys.has('ArrowUp') || keys.has('w') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('s') ? 1 : 0);
  const spin = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
  if (push) walk(push * 6 * dt);
  if (spin && !me.facing) me.lookTo = clamp(me.lookTo + spin * 1.6 * dt, -2.4, 2.4);
  if (Math.abs(me.to - me.s) > 0.6 && !me.facing && !grip) me.lookTo = near(me.lookTo, 0, 1.2, dt);
  me.s = calm ? me.to : near(me.s, me.to, 3.2, dt);
  me.look = calm ? me.lookTo : near(me.look, me.lookTo, 7, dt);
  me.near = calm ? me.nearTo : near(me.near, me.nearTo, 3, dt);

  // Where the eye is: on the path, or drawn towards the picture being looked at.
  const [x, z, a] = point(me.s);
  const eye = [x, EYE, z];
  let heading = a + me.look;
  if (me.facing || me.near > 0.01) {
    const p = me.facing ?? me.left;
    me.left = p;
    const back = Math.max(3.9, (3.5 * 1.6 * h) / w) * p.big;
    const stand = [p.at[0] + p.face[0] * back, p.at[1] - 0.42 * p.big, p.at[2] + p.face[2] * back];
    for (let i = 0; i < 3; i++) eye[i] += (stand[i] - eye[i]) * me.near;
    const wish = Math.atan2(p.at[0] - eye[0], -(p.at[2] - eye[2]));
    heading += (turnTo(heading, wish) - heading) * me.near;
  }
  yaw = turnTo(yaw, heading);
  yaw = calm ? heading : near(yaw, heading, 9, dt);

  const fy = Math.tan(0.5 * clamp(1.02 * Math.max(1, (1.25 * h) / w), 0.9, 1.5));
  const fx = (fy * w) / h;
  const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
  camera = { eye, ahead: [sn, 0, -cs], right: [cs, 0, sn], up: [0, 1, 0], fx, fy };
  const [n, f] = [0.1, 90];
  const [A, B] = [(f + n) / (f - n), (2 * f * n) / (f - n)];
  const dotp = (u) => u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2];
  const [R, U, F] = [camera.right, camera.up, camera.ahead];
  gl.uniformMatrix4fv(at.view, false, [
    R[0] / fx, U[0] / fy, A * F[0], F[0], R[1] / fx, U[1] / fy, A * F[1], F[1], R[2] / fx, U[2] / fy, A * F[2], F[2],
    -dotp(R) / fx, -dotp(U) / fy, -A * dotp(F) - B, -dotp(F),
  ]);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const seen = pictures.filter((p) => p.s > me.s - 14 && p.s < me.s + 62);
  for (const p of seen) if (!p.asked) bring(p);
  for (const p of pictures) {
    if (p.tex && (p.s < me.s - 60 || p.s > me.s + 110)) {
      gl.deleteTexture(p.tex);
      p.tex = p.asked = undefined;
    }
  }
  if (!calm) {
    const close = seen.filter((p) => p.tex && Math.abs(p.s - me.s - 4) < 16).sort((a, b) => Math.abs(a.s - me.s - 3) - Math.abs(b.s - me.s - 3));
    cast(new Set(me.facing ? [me.facing] : close.slice(0, [5, 3, 2, 1][ease])));
  }

  gl.disable(gl.BLEND);
  for (const p of seen) {
    if (!p.tex) continue;
    p.shown = calm ? 1 : Math.min(1, (now - p.since) / 500);
    if (p.film && p.film.readyState >= 2) {
      p.moving ??= texture(null, false);
      gl.bindTexture(gl.TEXTURE_2D, p.moving);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.film);
    }
    quad(0, p.moving ?? p.tex, p.at, scale(p.right, (WIDE / 2) * p.big), [0, (TALL / 2) * p.big, 0], [p.shown, p.shown, p.shown, 1]);
  }
  gl.enable(gl.BLEND);
  gl.depthMask(false);
  for (const p of seen) {
    if (!p.tex) continue;
    const [k, b] = [p.shown, p.big];
    quad(1, p.tex, [p.at[0], -p.at[1], p.at[2]], scale(p.right, (WIDE / 2) * b), [0, (-TALL / 2) * b, 0], [0.75 * k, 0.75 * k, 0.75 * k, 1], 1.6);
    quad(3, null, [p.at[0] + p.face[0] * 0.9, 0, p.at[2] + p.face[2] * 0.9], scale(p.right, 4.4 * b), scale(p.face, 3 * b), [...p.glow, 0.2 * k]);
    quad(3, null, [p.at[0] - p.face[0] * 0.06, p.at[1], p.at[2] - p.face[2] * 0.06], scale(p.right, 4.4 * b), [0, 3 * b, 0], [...p.glow, 0.22 * k]);
    if (!lettered) continue;
    p.name ??= words(p.title, 0.3);
    const wide = Math.min(p.name.wide / 2, WIDE / 2);
    quad(2, p.name.tex, [p.at[0], p.at[1] - (TALL / 2) * b - 0.22, p.at[2]], scale(p.right, wide), [0, p.name.tall / 2, 0], [0.78, 0.77, 0.74, p === me.facing ? k * (1 - me.near) : k]);
  }
  // Names of rooms and chambers are set into the floor, to be read on the way in.
  for (const g of lettered ? signs : []) {
    if (g.s < me.s - 6 || g.s > me.s + 48) continue;
    g.word ??= words(g.text, g.size);
    const [sx, sz, sa] = point(g.s);
    const fit = Math.min(1, 6.4 / g.word.wide);
    quad(2, g.word.tex, [sx, 0.004, sz], [Math.cos(sa) * (g.word.wide / 2) * fit, 0, Math.sin(sa) * (g.word.wide / 2) * fit],
      [Math.sin(sa) * (g.word.tall / 2) * fit * 1.7, 0, -Math.cos(sa) * (g.word.tall / 2) * fit * 1.7], [...(g.colour ? rgb(g.colour) : [0.95, 0.94, 0.92]), 0.8]);
  }
  gl.depthMask(true);

  const shown = me.facing && me.near > 0.5 ? me.facing : null;
  if (shown !== named) {
    named = shown;
    plate.hidden = !shown;
    if (shown) {
      plate.querySelector('strong').textContent = shown.title;
      plate.querySelector('span').textContent = shown.line;
      plate.querySelector('a').href = './' + shown.slug;
      history.replaceState(null, '', '#' + shown.slug);
    }
  }
  document.querySelector('.how').hidden = !!me.facing || me.s > 12;
}

document.fonts.load('500 88px "Cormorant Garamond"').finally(() => (lettered = true));
if (from >= 0) {
  me.s = pictures[from].s - 8;
  face(pictures[from]);
} else if (!calm) me.to = 5;
requestAnimationFrame((t) => {
  last = t - 16;
  settle = t + 800;
  frame(t);
});
