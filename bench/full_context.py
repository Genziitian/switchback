"""Same 30 structured questions and scorer. Give the model all 20 passages."""
import json

from bench.baselines.passages import run_passages
from bench.run_eval import context, load_questions, truth_evidence
from bench.score import score
from src import llm
from src.relate_client import open_store
from src.seed_model import STORE_PATH


def main():
    llm.load_dotenv()
    with open_store(str(STORE_PATH)) as store:
        ctx = context(store)
        for repeat in range(1, 3):
            for q in load_questions():
                model = llm.from_env()
                result = run_passages(model, q, ctx['passages'], ctx['entities'], all_passages=True)
                metrics = score(q, result, truth_evidence(store, q), ctx['entity_ids'], ctx['evidence_ids'])
                print(json.dumps({'repeat': repeat, 'id': q['id'], 'model': model.model, 'result': result,
                                  'calls': model.calls, 'score': metrics}), flush=True)


if __name__ == '__main__':
    main()
