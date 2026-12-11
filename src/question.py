"""One language call to interpret a newsroom question, followed by deterministic Relate queries."""
import datetime as dt
import json
import re

from src.filings import company_key
from src.seed_model import ROOT
from src.scenarios import run_walk
from src.walker import Walker, Q, fulltext_term

PROMPT = """Extract a single English media ownership question. Respond with JSON only.
Use keys subject, target, date_text, kind. Copy each company mention and date phrase verbatim
from the input. 'Who owned X?' uses subject X. 'Did Y own X?' uses subject X, target Y.
kind is ultimate_owner, direct_owner, is_owned_by, disclosed_group, or clarify.
Copy legal names exactly, including suffixes like "Inc.", "LLC" or "Limited".
For "which group listed [legal name] in [reporting year]?" use disclosed_group,
copy the entire legal name (including Inc. or LLC) as subject and copy the year as date_text. Use direct_owner only for an
explicit immediate parent request. Use null for an absent target or date. Preserve vague
mentions like Fox. Never expand names, infer a date, answer the question or output Cypher.
For multiple questions, comparisons or unsupported requests use clarify."""


def parse_day(text):
    value = re.sub(r'(\d)(st|nd|rd|th)\b', r'\1', text.lower()).replace(',', '').strip()
    value = re.sub(r'^(on|as of|as at|at|the)\s+', '', value)
    value = re.sub(r'\b(jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\.', r'\1', value)   # "Feb. 2, 2024"
    value = re.sub(r'\bsept\b', 'sep', value)
    for fmt in ('%Y-%m-%d', '%d %B %Y', '%d %b %Y', '%B %d %Y', '%b %d %Y'):
        try:
            return dt.datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def mentioned(value, question):
    return isinstance(value, str) and bool(value.strip()) and re.search(
        r'(?<!\w)' + re.escape(value.strip()) + r'(?!\w)', question, re.IGNORECASE) is not None


BRANDS = {company_key(b['brand']): b['legal_names']
          for b in json.loads((ROOT / 'data' / 'brands.json').read_text())['brands']}


def company(store, term):
    """An exact legal name among the 5,183 Exhibit 21 companies (case and punctuation ignored),
    or a brand from the reviewed table in data/brands.json, turned into its legal name."""
    key = company_key(term)
    if key.startswith('the ') and key[4:] in BRANDS:        # "the New York Post"
        key = key[4:]
    hits = store.run(Q['company_find'], {'q': fulltext_term(term)}).rows
    exact = [h for h in hits if h['id'] == key]
    if not exact and key in BRANDS:
        names = [r for n in BRANDS[key]
                 for r in store.run(Q['listed_here'], {'id': company_key(n), 'as_of': '1900-01-01'}).rows]
        if names:
            return {'id': names[0]['id'], 'name': names[0]['name'], 'brand': term, 'alternates': names}, []
    return (exact[0] if exact else None), [h['name'] for h in hits[:6]]


def listed_answer(store, hit, day, kind, target_name=None):
    """Answer from the groups' own subsidiary lists, by walking: company -LISTED_IN-> group, then any
    verified OWNED_BY hops above the group (src/scenarios.run_walk, checked by src/verify).

    Tier LISTED: the group's current Exhibit 21 on that day names the company. A list stops being
    current at the group's next list, after a year, or when the group takes part in a reviewed deal
    (build_graph.listing_windows). No current list naming it: NOT_LISTED, with the reason."""
    if hit.get('alternates'):                               # a brand's legal name on that date: the latest listed by then
        dated = [(max([str(r['period']) for r in store.run(Q['company_history'], {'id': a['id']}).rows
                       if str(r['period']) <= day] or ['']), a) for a in hit['alternates']]
        hit = {**hit, **max(dated, key=lambda x: x[0])[1]}
    rows = store.run(Q['company_history'], {'id': hit['id']}).rows
    base = {'subject': hit['name'], 'as_of': day, 'tier': 'LISTED', 'history': rows}
    if hit.get('brand'):
        base['brand'] = f"{hit['brand']} is read as {hit['name']}, its legal name in the group's list (data/brands.json)."

    prior = [r for r in rows if str(r['period']) <= day]
    if not prior:
        first = rows[0]
        return {**base, 'verdict': 'OUTSIDE_COVERAGE',
                'reason': f"The first imported list naming it is {first['group_name']}'s for {first['period']}."}
    walk = run_walk(store, hit['id'], day, 'ultimate_owner')
    listing = walk['trail'][0] if walk['trail'] and walk['trail'][0]['type'] == 'LISTED_IN' else None
    if listing is None:
        last = prior[-1]
        cite = {k: last[k] for k in ('group_name', 'period', 'accession', 'url')}
        later = [str(y['period']) for y in store.run(Q['group_years'], {}).rows
                 if y['group_id'] == last['group_id'] and last['period'] < str(y['period']) <= day]
        if later:
            why = f"its list for {later[-1]} no longer names it."
        elif str(last['valid_to']) == str(int(last['period'][:4]) + 1) + last['period'][4:]:
            why = f"the group filed no newer list, so that list stopped being current on {last['valid_to']}."
        else:
            why = (f"that list stopped being current on {last['valid_to']}, when {last['group_name']} "
                   "took part in a reviewed merger or spin-off.")
        return {**base, 'verdict': 'NOT_LISTED', 'citation': cite,
                'reason': f"Last listed by {last['group_name']} for {last['period']}; " + why}
    row = next(r for r in rows if r['accession'] == listing['evidence_id'])
    out = {**base, 'verdict': 'LISTED', 'answer': listing['to_name'], 'trail': walk['trail'],
           'citation': {k: row[k] for k in ('group_name', 'period', 'accession', 'url')},
           'reason': f"Listed by {row['group_name']} in its Exhibit 21 for {row['period']}, "
                     f"the group's current list on {day}."}
    above = walk['trail'][1:] if walk['verdict'] == 'LISTED' else []
    if above:
        walker = Walker(store, day)
        out['answer'] = above[-1]['to_name']
        out['above'] = {'verdict': 'VERIFIED', 'answer': out['answer'],
                        'citations': [walker.evidence(h['evidence_id']) for h in above]}
        out['reason'] += f" {row['group_name']} was itself owned by {out['answer']} (verified walk)."
    if kind == 'is_owned_by' and target_name:
        names = {out['answer'].casefold(), row['group_name'].casefold()}
        if not any(target_name.casefold() in n for n in names):
            out['verdict'] = 'CONTRADICTED'
            out['reason'] = f"{out['answer']} listed it on {row['period']}, not {target_name}. " + out['reason']
    return out


def interpret(store, model, question):
    return resolve(store, model.complete(PROMPT, question), question)


def resolve(store, fields, question):
    """Deterministic from here: the extracted fields must appear verbatim in the question."""
    kind = fields.get('kind')
    if kind == 'disclosed_group':
        name, period = fields.get('subject'), fields.get('date_text')
        if not mentioned(name, question) or not mentioned(period, question) or not re.fullmatch(r'\d{4}', period):
            return {'verdict': 'CLARIFY', 'reason': 'Give the exact legal name and reporting year.'}
        rows = store.run(Q['disclosed_group'], {'q': name, 'year': period}).rows
        if len(rows) == 1:
            return {'verdict': 'LISTED_IN_FILING', **rows[0]}
        if rows:
            return {'verdict': 'CLARIFY', 'reason': 'Several entries share that name.', 'candidates': rows}
        return {'verdict': 'NO_LISTING_FOUND', 'reason': 'No exact match in the indexed year-end exhibits.'}
    if kind not in ('ultimate_owner', 'direct_owner', 'is_owned_by'):
        return {'verdict': 'CLARIFY', 'reason': 'Ask one ownership question with an outlet and a date.'}
    walker = Walker(store, dt.date.today().isoformat())
    ids = {}
    for role in (('subject', 'target') if kind == 'is_owned_by' else ('subject',)):
        term = fields.get(role)
        if not mentioned(term, question):
            return {'verdict': 'CLARIFY', 'reason': f'Please name the {role}.'}
        options = walker.find(term)['candidates']
        exact = [r for r in options if term.casefold() in
                 [s.casefold() for s in [r['name'], *(r['aliases'] or [])]]]
        if len(exact) != 1 and role == 'subject':
            hit, near = company(store, term)
            if hit:
                ids['listed'] = hit
                continue
            if len(exact) > 1:
                return {'verdict': 'CLARIFY', 'reason': f'"{term}" names more than one company.',
                        'candidates': [r['name'] for r in exact]}
            return {'verdict': 'CLARIFY', 'candidates': near[:5],
                    'reason': f'No company named "{term}" in the reviewed graph or in any imported Exhibit 21 list. '
                              'Check the exact legal name' + ('; closest listed names are below.' if near else '.')}
        if len(exact) != 1:
            ids[role + '_name'] = term
            continue
        ids[role] = exact[0]['id']
    date_text = fields.get('date_text')
    if not mentioned(date_text, question):
        return {'verdict': 'CLARIFY', 'reason': 'Give a calendar date or ask for the latest filing.'}
    latest = date_text.lower() in ('today', 'now', 'currently', 'latest', 'latest filing', 'right now')
    day = parse_day(date_text)
    if not latest and day is None:
        return {'verdict': 'CLARIFY', 'reason': 'Give a full, unambiguous calendar date.'}
    target_name = ids.get('target_name') or fields.get('target')
    if latest:
        day = dt.date.today().isoformat()
    if 'listed' in ids:
        return listed_answer(store, ids['listed'], day, kind, target_name)
    start = ids['subject']
    low, high = walker.meta()
    if latest or not low <= day <= high:
        rows = store.run(Q['latest_report'], {'id': start}).rows
        if rows and kind in ('ultimate_owner', 'is_owned_by') and (latest or rows[0]['filing_date'] == day):
            report = {'verdict': 'LATEST_DISCLOSURE', **rows[0]}
            if kind == 'is_owned_by' and target_name and target_name.casefold() not in rows[0]['reporting_group'].casefold():
                report['verdict'] = 'CONTRADICTED'
            return report
        hit, _ = company(store, fields.get('subject'))       # a listed legal name can still answer
        if hit:
            return listed_answer(store, hit, day, kind, target_name)
        return {'verdict': 'OUTSIDE_COVERAGE', 'reason': f'Historical walks cover {low} through {high}.'}
    if kind == 'is_owned_by' and 'target' not in ids:
        # The claimed owner is not a reviewed entity: find the verified owner and compare names.
        result = run_walk(store, start, day, 'ultimate_owner')
        out = {'as_of': day, 'subject': start, 'kind': kind, 'claimed': target_name,
               'citations': [walker.evidence(h['evidence_id']) for h in result['trail']]}
        if result['verdict'] != 'VERIFIED':
            return {**out, 'verdict': result['verdict'], 'answer': None, 'reason': result['reason']}
        owners = [walker.here(h['to'])['name'] for h in result['trail']]
        if any(target_name.casefold() in o.casefold() for o in owners):
            return {**out, 'verdict': 'VERIFIED', 'answer': result['answer'], 'reason': 'The claimed owner is on the verified path.'}
        return {**out, 'verdict': 'CONTRADICTED', 'answer': result['answer'],
                'reason': f"The verified owner on {day} is {owners[-1]}, not {target_name}."}
    result = run_walk(store, start, day, kind, ids.get('target'))
    return {'as_of': day, 'subject': start, 'target': ids.get('target'), 'kind': kind,
            'verdict': result['verdict'], 'answer': result['answer'], 'reason': result['reason'],
            'citations': [walker.evidence(h['evidence_id']) for h in result['trail']]}
