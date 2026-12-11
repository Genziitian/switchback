"""Check each committed excerpt against its external SEC filing or a saved HTML copy."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import time
import unicodedata

from src.filings import DATA, read_source
from src.seed_model import load_seed


class FilingText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hide = False

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'head'):
            self.hide = True

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'head'):
            self.hide = False

    def handle_data(self, value):
        if not self.hide:
            self.parts.append(value)


def normalize(text):
    return ''.join(unicodedata.normalize('NFC', text).split())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--directory', type=Path, help='saved HTML at ACCESSION/filename.htm under this directory')
    args = p.parse_args()
    cache = {}
    valid = True
    for item in load_seed()['evidence'] + json.loads((DATA / 'latest_filings.json').read_text()):
        url = item['url']
        if url not in cache:
            local = args.directory / item['accession'] / url.split('/')[-1] if args.directory else None
            parser = FilingText()
            parser.feed(read_source(url, local))
            cache[url] = normalize(''.join(parser.parts))
            if local is None:
                time.sleep(0.25)
        matched = normalize(item['excerpt']) in cache[url]
        print('MATCH' if matched else 'MISMATCH', item.get('id', item['accession']), url)
        valid &= matched
    return 0 if valid else 1


if __name__ == '__main__':
    raise SystemExit(main())
