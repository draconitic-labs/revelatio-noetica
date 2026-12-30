// A QR code (version 4, level L: up to 78 bytes) as one SVG path of strokes in a 33 by 33 square.
const SIZE = 33;
const DATA = 80;
const CHECK = 20;

const mul = (a, b) => {
  let r = 0;
  for (let i = 7; i >= 0; i--) r = (r << 1) ^ ((r >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
  return r;
};

function check(data) {
  let g = [1];
  for (let i = 0, root = 1; i < CHECK; i++, root = mul(root, 2)) {
    g = [...g, 0].map((c, j) => c ^ (j ? mul(g[j - 1], root) : 0));
  }
  const rest = [...data, ...Array(CHECK).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    g.forEach((c, j) => (rest[i + j] ^= mul(c, lead)));
  }
  return rest.slice(data.length);
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > DATA - 2) throw new Error(`too long for a code: ${text}`);
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, 4);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...check(data)].flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));

  const on = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) on[y][x] = v; };
  for (const [cx, cy] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) set(cx + x, cy + y, ![2, 4].includes(Math.max(Math.abs(x), Math.abs(y))));
  }
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(26 + x, 26 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < SIZE - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }

  // Level L with mask 0, and its own check bits.
  let format = 0b01000 << 10;
  for (let i = 14; i >= 10; i--) if ((format >> i) & 1) format ^= 0x537 << (i - 10);
  format = ((0b01000 << 10) | format) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const v = !!((format >> i) & 1);
    set(8, i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i, v);
    set(i < 8 ? SIZE - 1 - i : i < 9 ? 7 : 14 - i, 8, v);
  }
  set(8, SIZE - 8, true);

  let k = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) {
      const y = up ? SIZE - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (on[y][x] === null) on[y][x] = !!((stream[k++] ?? 0) ^ ((x + y) % 2 === 0));
      }
    }
  }
  // One stroke along each run of dark squares.
  return on.map((row, y) => [...row.map(Number).join('').matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}`).join('')).join('');
}
