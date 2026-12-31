#!/usr/bin/env python3
"""Applica la skin "Nude Project" a tutte le pagine della copia statica.

- aggiunge assets/redesign/nude-theme.css dopo il CSS del tema
- aggiunge assets/redesign/nude-theme.js prima di </body>
È idempotente: rieseguirlo non duplica i tag.

Uso:  python3 tools/apply_nude.py [root=/root/helmur-static-site]
"""
import os
import re
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUSTOM = 'assets/url/assets/themes/flytheme/css-output/custom--48f6c9.css'
CSS = 'assets/redesign/nude-theme.css'
JS = 'assets/redesign/nude-theme.js'
MARK = 'data-np-skin'


def pages(root):
    for dp, dn, fn in os.walk(root):
        if 'assets' in dp.split(os.sep) or '.git' in dp.split(os.sep):
            continue
        for f in fn:
            if f == 'index.html':
                yield os.path.join(dp, f)


def main():
    n = 0
    for p in pages(ROOT):
        s = open(p, encoding='utf-8').read()
        if MARK in s:
            continue
        m = re.search(r'<link[^>]+href="([^"]*' + re.escape(CUSTOM) + r')"[^>]*>', s)
        if not m:
            print('no custom css:', p)
            continue
        prefix = m.group(1)[: -len(CUSTOM)]
        link = f'<link rel="stylesheet" {MARK}="css" href="{prefix}{CSS}" media="all">'
        script = f'<script {MARK}="js" defer src="{prefix}{JS}"></script>'
        s = s.replace(m.group(0), m.group(0) + '\n' + link, 1)
        s = s.replace('</body>', script + '\n</body>', 1)
        open(p, 'w', encoding='utf-8').write(s)
        n += 1
    print('pagine aggiornate:', n)


if __name__ == '__main__':
    main()
