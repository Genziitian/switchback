// Copy the generated seed (and later bench results) into public/. The page never has its own copy of the data.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..', '..');
const pub = path.resolve(import.meta.dirname, '..', 'public');
fs.mkdirSync(pub, { recursive: true });
const seed = ['data/seed.cypher'].map((p) => path.join(root, p)).find((p) => fs.existsSync(p));
if (!seed) throw new Error('no seed found: run python -m src.build_graph');
fs.copyFileSync(seed, path.join(pub, 'seed.cypher'));
console.log('copied', path.relative(root, seed), '-> web/public/seed.cypher');
for (const name of ['results.json', 'replay.json']) {
  const src = path.join(root, 'bench', name);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(pub, name));
}
