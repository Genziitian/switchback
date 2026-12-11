"""Check the ownership claims in a passage of a draft article.

One model call splits the text into claims of the form "<outlet> was owned by <owner> on <date>",
copying every name and date verbatim. Each claim then goes through the same deterministic path as a
question (src/question.resolve): VERIFIED or LISTED with the filing, CONTRADICTED with the real owner,
or no verdict when the evidence is not there. The model never judges a claim.
"""
import calendar
import datetime as dt
import re

from src.question import resolve

PROMPT = """List every media-ownership claim in the text. Respond with JSON only:
{"claims": [{"subject": "...", "owner": "...", "date_text": "..." or null}]}
A claim says a company or outlet (subject) was owned, controlled or held by another company (owner).
Copy subject, owner and date_text verbatim from the text. Never expand or correct a name, never add a
claim that is not stated, and never judge whether a claim is true. If the text has no date for a
claim, use null. If there are no ownership claims, return {"claims": []}."""


def judge(store, fields, context):
    """resolve(), plus: a claimed owner with no qualifying path, while another owner is verified, is contradicted."""
    r = resolve(store, fields, context)
    if r['verdict'] == 'NO_QUALIFYING_PATH':
        real = resolve(store, {**fields, 'kind': 'ultimate_owner', 'target': None}, context)
        if real['verdict'] == 'VERIFIED':
            from src.walker import Walker
            name = Walker(store, real['as_of']).here(real['answer'])['name']
            return {**real, 'verdict': 'CONTRADICTED', 'claimed': fields.get('target'),
                    'reason': f"The verified owner on {real['as_of']} is {name}, not {fields.get('target')}."}
    return r


def check(store, model, text: str, as_of: str | None = None) -> dict:
    reply = model.complete(PROMPT, text)
    claims = reply.get('claims') if isinstance(reply.get('claims'), list) else []
    out = []
    for c in claims[:12]:
        if not isinstance(c, dict):
            continue
        date_text = c.get('date_text') or None
        context = text
        if not date_text:                                   # undated claim: the article's date, or today
            date_text = as_of or 'today'
            context = f"{text} ({date_text})"
        fields = {'subject': c.get('subject'), 'target': c.get('owner'), 'date_text': date_text,
                  'kind': 'is_owned_by'}
        month = re.fullmatch(r"(?:in\s+)?([A-Za-z]+)\s+(\d{4})", date_text.strip())
        result = None
        if month:                                           # "June 2020": the same owner on its first and last day
            try:
                m = dt.datetime.strptime(month.group(1)[:3], "%b").month
            except ValueError:
                m = None
            if m:
                y = int(month.group(2))
                ends = [f"{d} {calendar.month_name[m]} {y}" for d in (1, calendar.monthrange(y, m)[1])]
                pair = [judge(store, {**fields, 'date_text': e}, f"{context} {e}") for e in ends]
                if (pair[0]['verdict'], pair[0].get('answer')) == (pair[1]['verdict'], pair[1].get('answer')):
                    result = {**pair[1], 'reason': f"Same result on {ends[0]} and {ends[1]}. " + (pair[1].get('reason') or '')}
                elif pair[0]['verdict'] == pair[1]['verdict'] == 'CONTRADICTED':
                    result = {**pair[1], 'reason': f"Wrong all month: {pair[0]['reason']} {pair[1]['reason']}"}
                else:
                    result = {'verdict': 'CLARIFY', 'reason': f"Ownership changed during {date_text}; give the day."}
        result = result or judge(store, fields, context)
        out.append({'claim': f"{c.get('subject')} owned by {c.get('owner')} ({date_text})", **result})
    return {'claims': out, 'counts': {v: sum(1 for c in out if c['verdict'] == v)
                                      for v in sorted({c['verdict'] for c in out})}}
