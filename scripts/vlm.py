#!/usr/bin/env python3
"""Run the vision CLI on screenshots and print the text of its JSON answer.
usage: vlm.py "prompt" IMG [IMG ...]   (answer cached in /tmp/render/vlm_last.json)
"""
import json
import subprocess
import sys

prompt, imgs = sys.argv[1], sys.argv[2:]
cmd = ['z-ai', 'vision', '-p', prompt]
for im in imgs:
    cmd += ['-i', im]
cmd += ['-o', '/tmp/render/vlm_last.json']
res = subprocess.run(cmd, capture_output=True, text=True, timeout=400)
try:
    d = json.load(open('/tmp/render/vlm_last.json'))
except Exception:
    print('CLI FAILED', res.returncode)
    print(res.stdout[-1500:], res.stderr[-1500:])
    sys.exit(1)


def find(o):
    if isinstance(o, str) and len(o) > 120:
        return o
    if isinstance(o, dict):
        for v in o.values():
            r = find(v)
            if r:
                return r
    if isinstance(o, list):
        for v in o:
            r = find(v)
            if r:
                return r
    return None


text = find(d)
print(text if text else json.dumps(d)[:3000])
