// One file of Cypher, shared with Python: queries/walker.cypher (split on "// @name").
import raw from '../../../queries/walker.cypher?raw';
import scenariosFile from '../../../queries/scenarios.json';

export function parseQueries(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /^\/\/ @name (\w+)\n([\s\S]*?)(?=^\/\/ @name |(?![\s\S]))/gm;
  for (const m of text.matchAll(re)) out[m[1]] = m[2].trim();
  return out;
}

export const Q = parseQueries(raw);

/** Escape full-text query syntax, so "Spacial (Mauritius) Ltd." is searched as text (same rule as Python). */
export const fulltextTerm = (text: string) => text.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');
export type Scenario = {
  id: string; label: string; start: string; as_of: string; qtype: QType; target?: string;
  moves?: string[]; budget?: number; expect: string; expect_answer?: string; chip?: string; compare?: string; default?: boolean;
};
export type QType = 'direct_owner' | 'ultimate_owner' | 'is_owned_by';
export const SCENARIOS = (scenariosFile as { scenarios: Scenario[] }).scenarios;
