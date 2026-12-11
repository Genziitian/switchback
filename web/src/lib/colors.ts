// One colour map shared by tracks, canvas, banner and trail. Verdicts always pair colour with icon + text.
export const VERDICT = {
  VERIFIED: { color: 'var(--ok)', icon: '✓', label: 'VERIFIED' },
  LISTED: { color: 'var(--listed)', icon: '≡', label: 'LISTED' },
  NO_QUALIFYING_PATH: { color: 'var(--warn)', icon: '⚠', label: 'NO QUALIFYING PATH' },
  SEARCH_INCOMPLETE: { color: 'var(--muted)', icon: '⏸', label: 'SEARCH INCOMPLETE' },
} as const;

const PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#c2410c', '#be185d', '#4d7c0f', '#0369a1', '#a16207', '#9333ea', '#15803d'];
const fixed: Record<string, string> = {
  ent_21cf: '#2563eb', ent_fox_corp: '#c2410c', ent_disney: '#7c3aed', ent_time_warner: '#0d9488', ent_att: '#0369a1',
  ent_wbd: '#be185d', ent_turner: '#4d7c0f', ent_news_corp: '#a16207', ent_dow_jones: '#9333ea',
};
export function ownerColor(id: string): string {
  if (fixed[id]) return fixed[id];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
