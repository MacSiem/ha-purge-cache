#!/usr/bin/env python3
"""Keep the shared modules vendored in ha-purge-cache.js byte-equal to shared/. Default is read-only --check.

Update a shared/ source and its provenance after reviewing the upstream change,
then use --write to refresh the marked block. No network or package dependency.
"""
import argparse
import hashlib
import json
from pathlib import Path


def runtime(raw):
    return raw.split('// Node tests use the canonical factory;')[0].rstrip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.write and args.check:
        parser.error('choose --write or --check')
    root = Path(__file__).resolve().parents[1]
    manifest = json.loads((root / 'shared/provenance.json').read_text())
    target = root / 'ha-purge-cache.js'
    text = target.read_text()
    problems = []
    for name, provenance in manifest['sources'].items():
        source = root / 'shared' / name
        if hashlib.sha256(source.read_bytes()).hexdigest() != provenance['sha256']:
            problems.append(f'{name}: source hash differs from reviewed provenance')
            continue
        begin, end = f'// BEGIN VENDORED {name}\n', f'\n// END VENDORED {name}'
        if text.count(begin) != 1 or text.count(end) != 1:
            problems.append(f'{name}: missing or duplicate boundary')
            continue
        first = text.index(begin) + len(begin)
        last = text.index(end, first)
        expected = runtime(source.read_text())
        if text[first:last] != expected:
            if args.write:
                text = text[:first] + expected + text[last:]
            else:
                problems.append(f'{name}: vendored block drift')
    if problems:
        raise SystemExit('\n'.join(problems))
    if args.write:
        target.write_text(text)
    print('Vendored shared modules match shared/ and provenance.')


if __name__ == '__main__':
    main()
