"""Repeat free-text questions with a fresh model session per question; emit auditable JSONL."""
import argparse
import json
import time

from src import llm
from src.question import interpret
from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--repeats', type=int, default=3)
    args = p.parse_args()
    llm.load_dotenv()
    cases = json.loads((ROOT / 'bench/newsroom_cases.json').read_text())
    with open_store(str(STORE_PATH)) as store:
        for rep in range(args.repeats):
            for text, verdict, answer in cases:
                model = llm.from_env()
                t = time.monotonic()
                result = interpret(store, model, text)
                actual = result.get('answer') or result.get('reporting_group')
                row = {'repeat': rep + 1, 'question': text, 'model': model.model, 'verdict': result['verdict'],
                       'answer': actual, 'correct': (result['verdict'], actual) == (verdict, answer),
                       'calls': model.calls, 'seconds': round(time.monotonic() - t, 2)}
                print(json.dumps(row, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
