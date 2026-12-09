// Native/WASM parity: Python on data/switchback.rl vs the WASM engine on :memory: hydrated from data/seed.cypher.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import file from '../../../tests/parity/queries.json';
import { nodeEngine } from './nodeEngine';
import { Q } from './queries';

const root = path.resolve(__dirname, '../../..');
const py = ['.venv/bin/python', 'python3'].map((p) => path.join(root, p)).find((p) => fs.existsSync(p)) ?? 'python3';
const norm = (rows: any[]) => rows.map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(6)) : v ?? null])))).sort();

it('native and WASM return the same rows for every parity query', async () => {
  const out = spawnSync(py, ['-m', 'tests.parity.native'], { cwd: root, encoding: 'utf8' });
  expect(out.status, out.stderr).toBe(0);
  const native: any[][] = JSON.parse(out.stdout);
  const engine = await nodeEngine();
  const cases = (file as any).cases;
  for (let i = 0; i < cases.length; i++) {
    const wasm = (await engine.run(Q[cases[i].name], cases[i].params)).rows;
    expect(norm(wasm), `${cases[i].name} ${JSON.stringify(cases[i].params)}`).toEqual(norm(native[i]));
  }
  console.log(`parity: ${cases.length} queries, rows identical after normalisation`);
});
