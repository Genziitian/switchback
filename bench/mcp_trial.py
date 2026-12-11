"""Two live, free-text tasks using Anthropic tool use against the real stdio MCP server."""
import json
import os
import subprocess
import sys

from anthropic import Anthropic
from src.llm import load_dotenv

CASES = [
    ('Who ultimately owned CNN on June 1, 2020? Check the walk and cite the filings.', 'verify_walk', 'ent_att'),
    ('Which group listed CNN America, Inc. in its year-end 2025 exhibit? Cite the exhibit.', 'filing_group', 'Warner Bros. Discovery, Inc.'),
    ('A draft says: "Comcast owned CNN on 15 June 2020." Is that right? Cite the filing.', 'check_claim', 'CONTRADICTED'),
    ('Who owned the company called Fox News Network, LLC on 1 September 2018? Walk it and cite the exhibit.', 'verify_walk', 'ent_21cf'),
]


def trial(proc, question, tool, expected):
    mid = 0

    def rpc(method, params):
        nonlocal mid
        mid += 1
        print(json.dumps({'jsonrpc': '2.0', 'id': mid, 'method': method, 'params': params}), file=proc.stdin, flush=True)
        return json.loads(proc.stdout.readline())['result']

    rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'newsroom-trial', 'version': '1'}})
    print('{"jsonrpc":"2.0","method":"notifications/initialized"}', file=proc.stdin, flush=True)
    tools = [{'name': t['name'], 'description': t['description'], 'input_schema': t['inputSchema']}
             for t in rpc('tools/list', {})['tools']]
    client = Anthropic()
    model = os.environ['SWITCHBACK_MODEL']
    messages = [{'role': 'user', 'content': question}]
    trace = []
    answer = ''
    checked = False
    for _ in range(12):
        reply = client.messages.create(model=model, max_tokens=3500, tools=tools, messages=messages,
                                       system='Use the Switchback tools. Resolve entities from this question. Verify historical walks. Cite the SEC URL for each filing you rely on.')
        messages.append({'role': 'assistant', 'content': reply.content})
        results = []
        for block in reply.content:
            if block.type == 'text':
                answer = block.text
            elif block.type == 'tool_use':
                result = rpc('tools/call', {'name': block.name, 'arguments': block.input})
                data = result.get('structuredContent') or {}
                if block.name == tool:
                    if tool == 'verify_walk':
                        checked |= data.get('verdict') in ('VERIFIED', 'LISTED') and data.get('answer', {}).get('id') == expected
                    elif tool == 'check_claim':
                        checked |= data.get('verdict') == expected
                    else:
                        checked |= any(r['reporting_group'] == expected for r in data.get('records', []))
                trace.append({'tool': block.name, 'arguments': block.input, 'result': data})
                results.append({'type': 'tool_result', 'tool_use_id': block.id,
                                'content': result['content'][0]['text'], 'is_error': result.get('isError', False)})
        if not results:
            break
        messages.append({'role': 'user', 'content': results})
    return {'question': question, 'model': model, 'expected_tool_result_observed': checked,
            'tool_calls': trace, 'final_text': answer}


if __name__ == '__main__':
    load_dotenv()
    for case in CASES:
        with subprocess.Popen([sys.executable, '-m', 'src.mcp_server'], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, text=True) as process:
            try:
                print(json.dumps(trial(process, *case)), flush=True)
            finally:
                process.stdin.close()
