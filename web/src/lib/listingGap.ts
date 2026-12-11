// A listed company with no Exhibit 21 current on the day: say which lists bracket the gap, and whether the
// hand-checked layer can answer instead (Cable News Network, Inc. -> the verified entity CNN).
import brandFile from '../../../data/brands.json';
import type { Engine } from './engine';
import { Q } from './queries';
import { noPathWording } from './verify';
import { type Named, Walker } from './walker';

export type ListingGap = {
  before: { group: string; lastDay: string } | null;   // the last list that was current before the day
  after: { group: string; firstDay: string } | null;   // the next list after the day
  verified: { id: string; name: string } | null;       // a hand-checked entity with the same brand
};

const plain: Named = (_n, f) => f();
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const fmt = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export async function listingGap(engine: Engine, id: string, name: string, asOf: string, named: Named = plain): Promise<ListingGap> {
  const rows = (await named('company_history', () => engine.run(Q.company_history, { id }))).rows
    .map((r: any) => ({ group: String(r.group_name), period: String(r.period), validTo: String(r.valid_to) }));
  const prior = rows.filter((r: any) => r.validTo <= asOf).sort((a: any, b: any) => (a.validTo < b.validTo ? -1 : 1)).at(-1);
  const next = rows.filter((r: any) => r.period > asOf).sort((a: any, b: any) => (a.period < b.period ? -1 : 1))[0];
  let verified: ListingGap['verified'] = null;
  const brand = (brandFile as { brands: { brand: string; legal_names: string[] }[] }).brands.find((b) => b.legal_names.includes(name));
  if (brand) {
    const found = await new Walker(engine, asOf, 10, named).find(brand.brand);
    if (found.candidates.length === 1) verified = { id: found.candidates[0].id, name: found.candidates[0].name };
  }
  return {
    before: prior ? { group: prior.group, lastDay: addDays(prior.validTo, -1) } : null,
    after: next ? { group: next.group, firstDay: next.period } : null,
    verified,
  };
}

export function gapReason(name: string, asOf: string, g: ListingGap): string {
  const parts = [`No Exhibit 21 current on ${asOf} lists ${name.replace(/\.$/, '')}.`];
  if (g.before) parts.push(`${g.before.group}'s list was current until ${fmt(g.before.lastDay)}.`);
  if (g.after) parts.push(`${g.after.group} lists it${g.before ? ' again' : ''} as of ${fmt(g.after.firstDay)}.`);
  if (!g.before && !g.after) parts.push(noPathWording(asOf));
  return parts.join(' ');
}
