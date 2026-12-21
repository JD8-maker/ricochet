#!/usr/bin/env python3
"""Cache-buster: rewrites every relative JS import (and index.html's script tag) to carry ?v=<build>,
and writes the build number into the start screen, so the Quest browser can't serve stale files."""
import re, pathlib, time, sys
root = pathlib.Path(__file__).resolve().parent.parent
build = sys.argv[1] if len(sys.argv) > 1 else time.strftime('%m%d%H%M')
pat = re.compile(r"""((?:from|import)\s*\(?\s*['"])(\.{1,2}/[^'"?]+\.js)(?:\?v=[^'"]*)?(['"])""")
for f in [root / 'index.html', *sorted((root / 'js').glob('*.js')), *sorted((root / 'vendor' / 'addons').glob('*.js'))]:
    s = f.read_text()
    q = '' if build == 'strip' else f'?v={build}'  # 'strip' = plain paths for local testing
    s2 = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}{q}{m.group(3)}", s)
    s2 = re.sub(r'(src="js/main\.js)(\?v=[^"]*)?"', rf'\1{q}"', s2)
    s2 = re.sub(r'(<span id="build">)[^<]*(</span>)', rf'\g<1>{build}\g<2>', s2)
    if s2 != s: f.write_text(s2)
print('build', build)
