"""One language call to interpret a newsroom question, followed by deterministic Relate queries."""
import datetime as dt
import re

from src.scenarios import run_walk
from src.walker import Walker, Q

PROMPT = """Extract a single English media ownership question. Respond with JSON only.
Use keys subject, target, date_text, kind. Copy each company mention and date phrase verbatim
from the input. 'Who owned X?' uses subject X. 'Did Y own X?' uses subject X, target Y.
kind is ultimate_owner, direct_owner, is_owned_by, disclosed_group, or clarify.
For "which group listed [legal name] in [reporting year]?" use disclosed_group,
copy the entire legal name (including Inc. or LLC) as subject and copy the year as date_text. Use direct_owner only for an
explicit immediate parent request. Use null for an absent target or date. Preserve vague
mentions like Fox. Never expand names, infer a date, answer the question or output Cypher.
For multiple questions, comparisons or unsupported requests use clarify."""


def parse_day(text):
    value = re.sub(r'(\d)(st|nd|rd|th)\b', r'\1', text.lower()).replace(',', '').strip()
    for fmt in ('%Y-%m-%d', '%d %B %Y', '%d %b %Y', '%B %d %Y', '%b %d %Y'):
        try:
            return dt.datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def mentioned(value, question):
    return isinstance(value, str) and bool(value.strip()) and re.search(
        r'(?<!\w)' + re.escape(value.strip()) + r'(?!\w)', question, re.IGNORECASE) is not None


def interpret(store, model, question):
    fields = model.complete(PROMPT, question)
    kind = fields.get('kind')
    if kind == 'disclosed_group':
        name, period = fields.get('subject'), fields.get('date_text')
        if not mentioned(name, question) or not mentioned(period, question) or not re.fullmatch(r'\d{4}', period):
            return {'verdict': 'CLARIFY', 'reason': 'Give the exact legal name and reporting year.'}
        rows = store.run(Q['disclosed_group'], {'q': name, 'as_of': period + '-12-31'}).rows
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
        if len(exact) != 1:
            return {'verdict': 'CLARIFY', 'reason': f'Use a full company name for {term}.',
                    'candidates': [r['name'] for r in options]}
        ids[role] = exact[0]['id']
    date_text = fields.get('date_text')
    if not mentioned(date_text, question):
        return {'verdict': 'CLARIFY', 'reason': 'Give a calendar date or ask for the latest filing.'}
    latest = date_text.lower() in ('today', 'now', 'currently', 'latest', 'latest filing', 'right now')
    day = parse_day(date_text)
    if not latest and day is None:
        return {'verdict': 'CLARIFY', 'reason': 'Give a full, unambiguous calendar date.'}
    start = ids['subject']
    low, high = walker.meta()
    if latest or not low <= day <= high:
        rows = store.run(Q['latest_report'], {'id': start}).rows
        if rows and kind == 'ultimate_owner' and (latest or rows[0]['filing_date'] == day):
            return {'verdict': 'LATEST_DISCLOSURE', **rows[0]}
        return {'verdict': 'OUTSIDE_COVERAGE', 'reason': f'Historical walks cover {low} through {high}.'}
    result = run_walk(store, start, day, kind, ids.get('target'))
    return {'as_of': day, 'subject': start, 'target': ids.get('target'), 'kind': kind,
            'verdict': result['verdict'], 'answer': result['answer'], 'reason': result['reason'],
            'citations': [walker.evidence(h['evidence_id']) for h in result['trail']]}
