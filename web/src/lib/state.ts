// URL-driven state: every chip, scrub and step updates the hash, so any view is a shareable link.
import { type QType, SCENARIOS, type Scenario } from './queries';

export type Tab = 'walk' | 'guided' | 'replay' | 'filings' | 'check' | 'deals' | 'query';
export type UiState = {
  tab: Tab;
  scenario: string | null;   // scenario id when the question came from a chip
  start: string;
  qtype: QType;
  target: string | null;
  asOf: string;
  mode: 'guided' | 'manual'; // guided = the deterministic policy walks; manual = you pick every move
  moves: string[];           // manual moves (edge ids), replayed on every date change
  concluded: boolean;
  budget: number;
  tampered: string[];        // evidence ids whose excerpt is altered by one character, in memory only
  compare: string | null;    // extra entity on the timeline tracks
};

export const DEFAULT_SCENARIO = SCENARIOS.find((s) => s.default) ?? SCENARIOS[0];

export function fromScenario(s: Scenario, tab: Tab = 'walk'): UiState {
  return {
    tab, scenario: s.id, start: s.start, qtype: s.qtype, target: s.target ?? null, asOf: s.as_of,
    mode: s.moves?.length ? 'manual' : 'guided', moves: s.moves ?? [], concluded: !!s.moves?.length,
    budget: s.budget ?? 10, tampered: [], compare: s.compare ?? null,
  };
}

export function parseHash(hash: string): UiState {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const p = new URLSearchParams(query);
  const tab = (['walk', 'guided', 'replay', 'filings', 'check', 'deals', 'query'].includes(path) ? path : 'walk') as Tab;
  const sc = SCENARIOS.find((s) => s.id === p.get('s'));
  const base = fromScenario(sc ?? DEFAULT_SCENARIO, tab);
  if (!sc && p.get('start')) {
    Object.assign(base, { scenario: null, start: p.get('start')!, qtype: (p.get('q') as QType) ?? 'ultimate_owner', target: p.get('target'), compare: null, moves: [], mode: 'guided', concluded: false, budget: 10 });
  }
  if (p.get('d')) base.asOf = p.get('d')!;
  if (p.get('t') !== null) { base.moves = p.get('t') ? p.get('t')!.split(',') : []; base.mode = 'manual'; }
  if (p.get('c')) base.concluded = p.get('c') === '1';
  if (p.get('b')) base.budget = Number(p.get('b'));
  if (p.get('x')) base.tampered = p.get('x')!.split(',');
  if (p.get('cmp')) base.compare = p.get('cmp');
  return base;
}

export function toHash(s: UiState): string {
  const p = new URLSearchParams();
  if (s.scenario) p.set('s', s.scenario);
  else { p.set('start', s.start); p.set('q', s.qtype); if (s.target) p.set('target', s.target); }
  p.set('d', s.asOf);
  if (s.mode === 'manual') p.set('t', s.moves.join(','));
  if (s.concluded && s.mode === 'manual') p.set('c', '1');
  if (s.budget !== 10) p.set('b', String(s.budget));
  if (s.tampered.length) p.set('x', s.tampered.join(','));
  if (s.compare && !s.scenario) p.set('cmp', s.compare);
  return `#/${s.tab}?${p.toString().replace(/%2C/g, ',')}`;
}

export function questionText(s: UiState, name: (id: string) => string): string {
  const d = fmtDate(s.asOf);
  if (s.qtype === 'is_owned_by') return `Was ${name(s.start)} owned by ${name(s.target ?? '')} on ${d}?`;
  if (s.qtype === 'direct_owner') return `Who directly owned ${name(s.start)} on ${d}?`;
  return `Who owned ${name(s.start)} on ${d}?`;
}

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}

export function addDays(iso: string, n: number): string {
  const t = new Date(iso + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const dayIndex = (iso: string, from: string) => Math.round((Date.parse(iso) - Date.parse(from)) / 86400000);
