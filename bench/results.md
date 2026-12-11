# Benchmark results

Model `claude-haiku-5-5` (AnthropicLLM), run 20261211T093907Z, questions at tag `bench-frozen` (commit 2f11bcf), 30 questions. Raw runs: `bench/runs/20261211T093907Z/`.

Every system is scored by the same code (`bench/score.py`). For the walker, an answer counts only when the verifier returned VERIFIED.

| System | Correct | Evidence valid | Invented ids | Negatives abstained | Tokens in/out | Time (s) |
|---|---|---|---|---|---|---|
| Switchback walker | 30/30 | 19/19 | 0/30 | 11/11 | 115475/15061 | 184.5 |
| Text-to-Cypher | 29/30 | 19/20 | 0/30 | 10/11 | 20065/32365 | 144.1 |
| Model + passages | 27/30 | 3/18 | 0/30 | 10/11 | 71189/14140 | 78.2 |

## Correct answers by family

| Family | Switchback walker | Text-to-Cypher | Model + passages |
|---|---|---|---|
| A: split outcomes | 6/6 | 6/6 | 6/6 |
| B: date flips | 6/6 | 6/6 | 6/6 |
| C: multi-hop | 6/6 | 6/6 | 4/6 |
| D: traps | 6/6 | 6/6 | 6/6 |
| E: honest negatives | 6/6 | 5/6 | 5/6 |

Evidence valid = an asserted answer cites exactly the SEC passages of the true path. Invented = the answer or a cited passage id does not exist in the store. Negatives abstained = for questions whose honest answer is NO_QUALIFYING_PATH, no entity was asserted.
