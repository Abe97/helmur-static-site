#!/usr/bin/env python3
"""Inserisce (o aggiorna) i riferimenti alla skin Nude in tutte le pagine.

- aggiunge assets/redesign/nude-layout.css dopo il CSS del tema
- aggiunge assets/redesign/nude-layout.js prima di </body>
- rimuove eventuali riferimenti alla vecchia skin nude-theme.*
È idempotente.

Uso:  python3 tools/apply_nude.py [root=/root/helmur-static-site]
"""
import os
import re
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUSTOM = 'assets/url/assets/themes/flytheme/css-output/custom--48f6c9.css'
CSS = 'assets/redesign/nude-layout.css'
JS = 'assets/redesign/nude-layout.js'
MARK = 'data-np-layout'

OLD = re.compile(
    r'<link[^>]+nude-theme\.css[^>]*>\n?|<script[^>]+nude-theme\.js[^>]*></script>\n?'
    r'|<link[^>]+nude-layout\.css[^>]*>\n?|<script[^>]+nude-layout\.js[^>]*></script>\n?'
)


def pages(root):
    for dp, dn, fn in os.walk(root):
        if 'assets' in dp.split(os.sep) or '.git' in dp.split(os.sep) or 'tools' in dp.split(os.sep):
            continue
        for f in fn:
            if f == 'index.html':
                yield os.path.join(dp, f)


def main():
    n = 0
    for p in pages(ROOT):
        s = open(p, encoding='utf-8').read()
        s2 = OLD.sub('', s)
        m = re.search(r'<link[^>]+href="([^"]*' + re.escape(CUSTOM) + r')"[^>]*>', s2)
        if not m:
            print('no custom css:', p)
            continue
        prefix = m.group(1)[: -len(CUSTOM)]
        link = f'<link rel="stylesheet" {MARK}="css" href="{prefix}{CSS}" media="all">'
        script = f'<script {MARK}="js" defer src="{prefix}{JS}"></script>'
        s2 = s2.replace(m.group(0), m.group(0) + '\n' + link, 1)
        s2 = s2.replace('</body>', script + '\n</body>', 1)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
            n += 1
    print('pagine aggiornate:', n)


if __name__ == '__main__':
    main()
