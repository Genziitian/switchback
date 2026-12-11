"""Import or independently check the name/country tables in SEC Exhibit 21 filings."""
import argparse
from collections import Counter
from html.parser import HTMLParser
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

from src.seed_model import ROOT

DATA = ROOT / 'data'


def reports():
    """Every imported Exhibit 21: one entry per 10-K, written by src/edgar.py."""
    return json.loads((DATA / 'edgar_manifest.json').read_text())


def company_key(name):
    """One node per legal name across groups and years: case, punctuation and spacing ignored."""
    import re
    return re.sub(r'[^a-z0-9]+', ' ', name.casefold()).strip()


def clean(value):
    return ' '.join(value.split())


class ExhibitTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.row = []
        self.cell = None
        self.rows = []
        self.text = []

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        elif tag in ('td', 'th'):
            self.cell = []
        elif tag == 'br' and self.cell is not None:
            self.cell.append(' ')

    def handle_data(self, data):
        self.text.append(data)
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            value = clean(''.join(self.cell))
            if value:
                self.row.append(value)
            self.cell = None
        if tag == 'tr' and self.row:
            self.rows.append(tuple(self.row))
            self.row = []


def extract(html, title):
    parser = ExhibitTable()
    parser.feed(html)
    if title not in clean(' '.join(parser.text)):
        raise ValueError('unexpected exhibit title')
    header = ('Entity Name', 'Country')
    rows = parser.rows[parser.rows.index(header) + 1:]
    if not rows or any(len(row) != 2 for row in rows):
        raise ValueError('unexpected Exhibit 21 table layout')
    return [row for row in rows if row != header]


def read_source(url, local=None):
    if local:
        return Path(local).read_text(encoding='utf-8-sig')
    if not url.startswith('https://www.sec.gov/Archives/edgar/data/'):
        raise ValueError('expected an EDGAR archive URL')
    agent = os.environ.get('SEC_USER_AGENT')
    if not agent:
        raise ValueError('set SEC_USER_AGENT to an identifying name and contact email, or supply --html')
    with urlopen(Request(url, headers={'User-Agent': agent}), timeout=30) as response:
        return response.read().decode('utf-8-sig')


def read_rows(report):
    return [tuple(json.loads(line)) for line in (DATA / report['rows']).read_text().splitlines()]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('accession', choices=[r['accession'] for r in reports()])
    p.add_argument('--title', default='List of Consolidated Subsidiaries', help='expected exhibit title')
    p.add_argument('--html', help='locally saved EDGAR exhibit HTML')
    p.add_argument('--import-rows', action='store_true', help='replace the extracted rows after validation')
    args = p.parse_args()
    report = next(r for r in reports() if r['accession'] == args.accession)
    rows = extract(read_source(report['url'], args.html), report.get('title', args.title))
    if args.import_rows:
        path = DATA / report['rows']
        temp = path.with_suffix('.tmp')
        temp.write_text(''.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n' for row in rows))
        temp.replace(path)
    if Counter(rows) != Counter(read_rows(report)):
        raise SystemExit('SEC rows differ from the committed extraction')
    print(f'{len(rows)} source rows match, including duplicate rows.')


if __name__ == '__main__':
    main()
