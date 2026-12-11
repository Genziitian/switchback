// The browser claim check, on the same seed the page loads.
import { beforeAll, expect, it } from 'vitest';
import { checkClaim, names } from './claim';
import type { Engine } from './engine';
import { nodeEngine } from './nodeEngine';

let engine: Engine;
beforeAll(async () => { engine = await nodeEngine(); }, 60_000);

it('a wrong owner is contradicted, naming the real one', async () => {
  const r = await checkClaim(engine, 'CNN', 'Comcast', '2020-06-15');
  expect(r.verdict).toBe('CONTRADICTED');
  expect(r.path.at(-1)?.name).toBe('AT&T Inc.');
});

it('an owner in the middle of a verified path counts', async () => {
  expect((await checkClaim(engine, 'CNN', 'Time Warner', '2020-06-15')).verdict).toBe('VERIFIED');
});

it('Fox News was not Disney on the day the Disney deal closed', async () => {
  expect((await checkClaim(engine, 'Fox News', 'Disney', '2019-03-20')).verdict).toBe('CONTRADICTED');
});

it('a company from the lists is checked against its group', async () => {
  const r = await checkClaim(engine, 'Cable News Network, Inc.', 'Warner Bros. Discovery', '2025-03-01');
  expect(r.verdict).toBe('LISTED');
  expect(r.trail[0].type).toBe('LISTED_IN');
});

it('an unknown company asks for a name instead of guessing', async () => {
  const r = await checkClaim(engine, 'Copper Ridge Networks, Inc.', 'Cisco', '2025-03-15');
  expect(r.verdict).toBe('CLARIFY');
});

it('names never match on a stray word', () => {
  expect(names('Fox', { id: 'x', name: 'Twenty-First Century Fox, Inc.', aliases: [] })).toBe(false);
  expect(names('Comcast', { id: 'x', name: 'Comcast Corporation', aliases: [] })).toBe(true);
});

it('a brand reads as its legal name from the reviewed table', async () => {
  const r = await checkClaim(engine, 'ESPN', 'The Walt Disney Company', '2025-06-01');
  expect(r.verdict).toBe('LISTED');
  expect(r.subject?.name).toBe('ESPN, Inc.');
});

it('CNN past the reviewed walks falls back to its listed legal name', async () => {
  const r = await checkClaim(engine, 'CNN', 'Comcast', '2025-03-01');
  expect(r.verdict).toBe('CONTRADICTED');
  expect(r.path.at(-1)?.name).toBe('Warner Bros. Discovery, Inc.');
});
