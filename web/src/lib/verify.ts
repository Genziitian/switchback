// Port of src/verify.py. Plain code, no model. Both run tests/verifier_cases.json.
export const CONTROLLING = ['wholly_owned', 'majority', 'voting'];
export const QTYPES = ['direct_owner', 'ultimate_owner', 'is_owned_by'];
export type Verdict = 'VERIFIED' | 'LISTED' | 'NO_QUALIFYING_PATH' | 'SEARCH_INCOMPLETE';

export type Hop = {
  from: string; edge_id: string; type: string; dir: string; to: string; status: string; control_type: string;
  valid_from: string | null; valid_to: string | null; evidence_id: string; to_name?: string; tx_id?: string | null; execute_ms?: number; indirect?: boolean;
};
export type Evidence = { id: string; excerpt?: string; sha256: string; accession?: string; [k: string]: unknown };
export type Check = { ok: boolean; reason: string; hop: number | null };

export async function sha256Nfc(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.normalize('NFC')));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function covers(from: string | null, to: string | null, asOf: string): boolean {
  if (!from || from > asOf) return false;   // ISO dates compare as strings
  return to === null || to === undefined || asOf < to;
}

const fail = (reason: string, hop: number | null = null): Check => ({ ok: false, reason, hop });

export async function verify(args: {
  trail: Hop[]; qtype: string; asOf: string; start: string; answer: string | null;
  evidence: Record<string, Evidence>; hasValidParent: (id: string) => boolean | Promise<boolean>;
  corpus: [string, string]; target?: string | null; committedHashes?: Record<string, string> | null;
}): Promise<Check> {
  const { trail, qtype, asOf, start, answer, evidence, hasValidParent, corpus, target, committedHashes } = args;
  if (!QTYPES.includes(qtype)) return fail(`unknown question type '${qtype}'`);
  const [lo, hi] = corpus;
  const reviewed = lo <= asOf && asOf <= hi;
  const listed = trail.length > 0 && trail[0].type === 'LISTED_IN';
  const outside = `date ${asOf} is outside the reviewed dataset (${lo} to ${hi})`;
  if (!reviewed && !listed) return fail(outside);
  if (!trail.length) return fail('no ownership hop: an answer needs at least one verified hop');
  if (trail[0].from !== start) return fail(`trail does not start at ${start}`, 0);
  for (let i = 0; i < trail.length; i++) {
    const h = trail[i];
    if (i && h.from !== trail[i - 1].to) return fail('trail is not a connected path', i);
    if (h.type === 'LISTED_IN') {
      if (i !== 0) return fail('a listing can only be the first hop, from the listed company', i);
      if (h.dir !== 'out' || !covers(h.valid_from, h.valid_to, asOf)) return fail("that Exhibit 21 is not the group's current list on this date", i);
      const ev = evidence[h.evidence_id ?? ''];
      if (!ev || !ev.sha256 || ev.accession !== h.evidence_id) return fail('missing filing record', i);
      if (committedHashes && ev.sha256 !== committedHashes[ev.accession!]) return fail('filing hash mismatch', i);
      continue;
    }
    if (!reviewed) return fail(outside, i);
    if (h.type !== 'OWNED_BY' || h.dir !== 'out') return fail('not an upward ownership hop', i);
    if (h.status !== 'completed') return fail('intended filing: signed but not completed on this date', i);
    if (!CONTROLLING.includes(h.control_type)) return fail(`${h.control_type} stake does not confer ownership`, i);
    if (!covers(h.valid_from, h.valid_to, asOf)) return fail("date outside the edge's interval", i);
    const ev = evidence[h.evidence_id ?? ''];
    if (!ev || !ev.excerpt) return fail('missing evidence passage', i);
    const digest = await sha256Nfc(ev.excerpt!);
    if (digest !== ev.sha256 || (committedHashes && digest !== committedHashes[ev.id])) return fail('evidence hash mismatch', i);
  }
  const last = trail[trail.length - 1].to;
  if (answer !== last) return fail(`answer '${answer}' is not where the trail ends ('${last}')`);
  if (qtype === 'direct_owner' && trail.length !== 1) return fail('direct owner must be exactly one hop');
  if (qtype === 'direct_owner' && trail[0].indirect) return fail('the filing names the parent group, not the immediate legal owner (held through subsidiaries)', 0);
  if (qtype === 'ultimate_owner' && reviewed && (await hasValidParent(last))) return fail('chain stops early: the answer has its own owner on this date');
  if (qtype === 'is_owned_by' && last !== target) return fail(`trail ends at '${last}', not at '${target}'`);
  return { ok: true, reason: 'ok', hop: null };
}

/** VERIFIED when every hop is a hand-checked passage; LISTED when the path opens with a listing. */
export const tier = (trail: Hop[]): Verdict => (trail.some((h) => h.type === 'LISTED_IN') ? 'LISTED' : 'VERIFIED');

export const noPathWording = (asOf: string) => `No qualifying ownership path in this reviewed dataset on ${asOf}.`;
