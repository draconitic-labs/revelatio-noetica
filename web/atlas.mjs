// What the atlas says about itself (catalog.json, from `revelatio --catalog`) and what the web calls it (names.tsv).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const atlas = JSON.parse(readFileSync(join(here, 'catalog.json')));
export const names = new Map(readFileSync(join(here, 'names.tsv'), 'utf8').trim().split('\n').map((l) => {
  const [chamber, view, slug, title, wiki, line, start = ''] = l.split('\t');
  return [`${chamber}/${view}`, { slug, title, wiki, line, start }];
}));
// The order somebody meets them in: the ones that need no explaining first, the black hole last.
export const ORDER = ['Waves and light', 'Equations of change', 'Space and shape', 'Quantum', 'Calculus and analysis', 'Fields and forms', 'Chance and number', 'Spacetime'];
atlas.shelves.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
if (atlas.shelves.some((s) => !ORDER.includes(s.name))) throw new Error('a shelf has no place in ORDER');
export const chambers = new Map(atlas.chambers.map((c) => [c.id, c]));
export const views = atlas.chambers.flatMap((c) => c.views.map((v) => {
  const n = names.get(`${c.id}/${v.id}`);
  if (!n) throw new Error(`no name for ${c.id}/${v.id}`);
  return { ...v, ...n, chamber: c };
}));
export const find = (chamber, view) => views.find((v) => v.chamber.id === chamber && v.id === view);

export const curl = (s) => String(s).replace(/(^|[\s(\[])"/g, '$1“').replace(/"/g, '”').replace(/(\w)'(\w)/g, '$1’$2');
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const mood = (c) => 'b-' + slugify(c.branch.replace('Fluxions & Fluents', 'fluxions'));
export const shelves = atlas.shelves;
