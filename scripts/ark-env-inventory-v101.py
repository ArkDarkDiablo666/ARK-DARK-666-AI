#!/usr/bin/env python3
"""Discover literal environment/binding names in ARK source; never output values."""
from __future__ import annotations
import argparse
from collections import defaultdict
from pathlib import Path
import re
import sys

KEY=r'([A-Z][A-Z0-9_]{1,80})'
PATTERNS=[re.compile(x) for x in (r'\b(?:env|os\.environ)(?:\?\.|\.)'+KEY+r'\b',r'\b(?:env|os\.environ)(?:\?\.)?\[\s*[\'\"]'+KEY+r'[\'\"]\s*\]',r'\b(?:os\.environ\.get|os\.getenv|env\.get)\(\s*[\'\"]'+KEY+r'[\'\"]',r'\$\{'+KEY+r'(?:[:?+\-][^}\n]*)?\}',r'(?m)^\s*binding\s*=\s*[\'\"]'+KEY+r'[\'\"]')]
SKIP={'node_modules','vendor','dist','build','coverage','__pycache__','venv','assets','fonts','tests','test','wasm','.git','.wrangler','.ark74-dist','.ark74-build','.ark74-tools'}
EXT={'.js','.mjs','.cjs','.ts','.tsx','.jsx','.py','.sh','.toml','.yaml','.yml','.jsonc','.json','.html'}
def inventory(root):
    out=defaultdict(set);root=Path(root).resolve()
    for p in sorted(root.rglob('*')):
        try:
            rel=p.relative_to(root);parts=rel.parts
            if p.is_symlink() or not p.is_file() or any(x in SKIP or x.startswith(('.env','.dev.vars')) for x in parts) or p.name.startswith(('test-','test_','FIX_ARK_FULL_')) or p.name in ('package-lock.json','pnpm-lock.yaml','yarn.lock') or p.suffix.lower() not in EXT or p.stat().st_size>2_000_000:continue
            # Do not scan environment/credential files or print matching source text.
            text=p.read_text('utf-8',errors='replace');name=rel.as_posix()
            for pat in PATTERNS:
                for m in pat.finditer(text):out[m.group(1)].add(name)
            if p.suffix in ('.toml','.jsonc') and 'wrangler' in p.name:
                # Parse literal TOML vars block (not values).
                block=re.search(r'(?ms)^\[vars\]\s*\n(.*?)(?=^\[|\Z)',text)
                if block:
                    for m in re.finditer(r'(?m)^\s*'+KEY+r'\s*=',block.group(1)):out[m.group(1)].add(name)
        except (OSError,ValueError):continue
    return dict(sorted((k,sorted(v)) for k,v in out.items()))
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path.cwd());a=p.parse_args()
    for k,paths in inventory(a.root).items():print(k+'\t'+', '.join(paths))
if __name__=='__main__':main()
