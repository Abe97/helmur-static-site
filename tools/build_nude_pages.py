#!/usr/bin/env python3
"""Riscrive il contenuto di pagine categoria e prodotto con il layout Nude Project.

Legge le pagine statiche di helmur.it (copia) e riscrive SOLO il contenuto di
<main> con un markup nuovo (classi np-*), tenendo header, footer e drawer.

Uso: /root/scrapling-env/bin/python tools/build_nude_pages.py [root]
(serve lxml; il python di sistema non lo ha)
"""
import json
import os
import re
import sys

import lxml.html
from lxml import etree

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def txt(el, sep=' '):
    if el is None:
        return ''
    return sep.join(el.text_content().split())


def esc(s):
    return (s or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def clean_price(s):
    return s.replace('\xa0', ' ').replace('  ', ' ').strip()


def parse(path):
    return lxml.html.parse(path).getroot()


def rel_prefix(path):
    """prefisso per tornare alla root del sito dal file dato."""
    rel = os.path.relpath(path, ROOT)
    depth = rel.count(os.sep)
    return '../' * depth


# ----------------------------------------------------------------------
# frammenti comuni
# ----------------------------------------------------------------------

def card_html(c, prefix=''):
    """c: dict(name,url,price,img,img_alt,badge,swatches)"""
    sw = ''
    if c.get('swatches'):
        items = ''.join(
            f'<li><span style="background:{esc(col)}" title="{esc(name)}"></span></li>'
            for name, col in c['swatches']
        )
        sw = f'<ul class="np-card__swatches">{items}</ul>'
    badge = f'<span class="np-card__badge">{esc(c["badge"])}</span>' if c.get('badge') else ''
    alt = ''
    if c.get('img_alt'):
        alt = f'<img class="np-card__img np-card__img--alt" src="{esc(c["img_alt"])}" alt="" loading="lazy" decoding="async">'
    return f'''<article class="np-card">
  <a class="np-card__media" href="{esc(c['url'])}" tabindex="-1" aria-hidden="true">
    <img class="np-card__img" src="{esc(c['img'])}" alt="{esc(c['name'])}" loading="lazy" decoding="async">
    {alt}{badge}
  </a>
  <div class="np-card__info">
    <h3 class="np-card__name"><a href="{esc(c['url'])}">{esc(c['name'])}</a></h3>
    <div class="np-card__price">{esc(c['price'])}</div>
    {sw}
  </div>
</article>'''


def extract_cards(root):
    cards = []
    for art in root.xpath('//article[contains(@class,"hm-product-card")]'):
        a = art.xpath('.//*[contains(@class,"hm-product-card__name")]//a')
        if not a:
            continue
        imgs = art.xpath('.//*[contains(@class,"hm-product-card__media")]//img')
        main_img = imgs[0].get('src') if imgs else ''
        alt = ''
        for i in imgs[1:]:
            if 'img-alt' in (i.get('class') or ''):
                alt = i.get('src')
        badge_el = art.xpath('.//*[contains(@class,"hm-product-card__badge")]')
        price_el = art.xpath('.//*[contains(@class,"hm-product-card__price")]')
        sw = []
        for li in art.xpath('.//*[contains(@class,"hm-product-card__swatches")]//li'):
            link = li.xpath('.//a')
            sp = li.xpath('.//span[not(contains(@class,"visually-hidden"))]')
            col = ''
            if sp:
                m = re.search(r'background\s*:\s*([^;]+)', sp[0].get('style') or '')
                col = m.group(1).strip() if m else ''
            sw.append((link[0].get('title') if link else '', col))
        cards.append(dict(
            name=txt(a[0]),
            url=a[0].get('href') or '#',
            price=clean_price(txt(price_el[0])) if price_el else '',
            img=main_img, img_alt=alt,
            badge=txt(badge_el[0]) if badge_el else '',
            swatches=[x for x in sw if x[1]],
        ))
    return cards


def extract_plp_nav(root, page_rel):
    """voci del menu categorie del genere corrente (dal mega menu)."""
    crumb = [txt(a) for a in root.xpath('//nav[contains(@class,"hm-crumbs")]//a')]
    gender = crumb[1] if len(crumb) > 1 else None
    entries = []
    triggers = root.xpath('//*[@data-hm-mega-trigger]')
    for tr in triggers:
        if gender and txt(tr).strip().lower() != gender.lower():
            continue
        panel_id = tr.get('aria-controls')
        panel = root.xpath(f'//*[@id="{panel_id}"]')
        if not panel:
            continue
        all_a = panel[0].xpath('.//*[contains(@class,"hm-mega__all")]')
        if all_a:
            entries.append((txt(all_a[0]).replace('→', '').strip(), all_a[0].get('href')))
        for a in panel[0].xpath('.//a[contains(@class,"hm-mega__link")]'):
            entries.append((txt(a), a.get('href')))
        break
    if not entries:
        # pagina senza mega menu (es. negozio): tutte le categorie trovate
        seen = set()
        for a in root.xpath('//a[contains(@class,"hm-mega__link") or contains(@class,"hm-collection__subcats")]'):
            u = a.get('href')
            if u in seen:
                continue
            seen.add(u)
            entries.append((txt(a), u))
    return entries


def norm(u):
    u = (u or '').split('#')[0]
    return u.rstrip('/').replace('/index.html', '')


def nav_html(entries, page_rel, cls):
    here = norm(page_rel)
    lis = []
    for label, url in entries:
        active = ' is-active' if norm(url) == here or (norm(url) and here.endswith(norm(url))) else ''
        lis.append(f'<li><a class="np-plp-link{active}" href="{esc(url)}">{esc(label)}</a></li>')
    return f'<nav class="{cls}" aria-label="Categorie"><ul>' + ''.join(lis) + '</ul></nav>'


# ----------------------------------------------------------------------
# pagina categoria / negozio
# ----------------------------------------------------------------------

def build_archive(path):
    root = parse(path)
    rel = os.path.relpath(path, ROOT)
    title_el = root.xpath('//*[contains(@class,"hm-collection__title")]')
    title = txt(title_el[0]) if title_el else 'Negozio'
    count_el = root.xpath('//*[contains(@class,"hm-collection__count")]')
    count = txt(count_el[0]) if count_el else ''
    desc_el = root.xpath('//*[contains(@class,"hm-collection__desc")]')
    desc = txt(desc_el[0]) if desc_el else ''
    cards = extract_cards(root)
    entries = extract_plp_nav(root, rel)
    sizes = []
    for b in root.xpath('//*[contains(@class,"hm-fdrawer")]//button[contains(@class,"hm-fsize")]'):
        t = txt(b)
        if t and t not in sizes:
            sizes.append(t)

    qsf = ''
    if sizes:
        chips = ''.join(f'<button type="button" class="np-qsf__chip">{esc(s)}</button>' for s in sizes)
        qsf = f'''<details class="np-qsf">
  <summary class="np-qsf__toggle"><span class="np-qsf__label">Quick Size Filter</span><span class="np-qsf__sign" aria-hidden="true"></span></summary>
  <div class="np-qsf__panel">{chips}</div>
</details>'''

    menu = nav_html(entries, rel, 'np-plpmenu') if entries else ''
    subnav = nav_html(entries, rel, 'np-subnav') if entries else ''
    grid = ''.join(card_html(c) for c in cards)

    main_html = f'''<main id="theme-main" class="np-main">
{menu}
<header class="np-plp-head">
  <div class="np-plp-head__row">
    <h1 class="np-plp-title">{esc(title)} <sup class="np-plp-count">{esc(count)}</sup></h1>
    <button type="button" class="np-plp-head__btn" data-hm-filter-open>Filtra | Ordina</button>
  </div>
  {subnav}
</header>
{qsf}
<div class="np-grid">
{grid}
</div>
</main>'''

    # conserva i drawer (filtri) che stavano dentro main
    old_main = root.xpath('//main[@id="theme-main"]')
    if old_main:
        drawers = []
        for el in old_main[0].xpath('.//*[contains(concat(" ", normalize-space(@class), " "), " hm-fdrawer ")]'):
            drawers.append(etree.tostring(el, encoding='unicode', method='html'))
        if drawers:
            main_html = main_html.replace('</main>', '\n'.join(drawers) + '\n</main>')
        old_main[0].getparent().replace(old_main[0], lxml.html.fragment_fromstring(main_html, create_parent='div')[0])
    return root


# ----------------------------------------------------------------------
# pagina prodotto
# ----------------------------------------------------------------------

def sanitize_panel(el):
    """restituisce l'HTML interno ripulito di un pannello accordion."""
    clone = etree.fromstring(etree.tostring(el))
    for bad in clone.xpath('.//svg|.//script|.//style|.//button|.//noscript'):
        bad.getparent().remove(bad)
    for e in clone.iter():
        if not isinstance(e.tag, str):
            continue
        keep = {}
        if e.tag == 'a' and e.get('href'):
            keep['href'] = e.get('href')
        e.attrib.clear()
        e.attrib.update(keep)
    inner = ''.join(etree.tostring(c, encoding='unicode', method='html') if isinstance(c.tag, str) else '' for c in clone)
    return inner.strip()


def first_sentence(s, limit=160):
    s = s.strip()
    m = re.search(r'\.\s', s)
    if m and m.start() < limit:
        return s[: m.start() + 1]
    return s if len(s) <= limit else s[:limit].rsplit(' ', 1)[0] + '…'


def build_product(path):
    root = parse(path)
    rel = os.path.relpath(path, ROOT)

    title = txt(root.xpath('//*[contains(@class,"hm-pinfo__title")]')[0]) if root.xpath('//*[contains(@class,"hm-pinfo__title")]') else ''
    ptype = txt(root.xpath('//*[contains(@class,"hm-pinfo__type")]')[0]) if root.xpath('//*[contains(@class,"hm-pinfo__type")]') else ''
    title = title.replace(ptype, '').strip() if ptype else title
    price = clean_price(txt(root.xpath('//*[contains(@class,"hm-pinfo__price")]')[0])) if root.xpath('//*[contains(@class,"hm-pinfo__price")]') else ''

    # breadcrumb
    crumbs = []
    for el in root.xpath('//nav[contains(@class,"hm-crumbs")]/*'):
        t = txt(el)
        if t and t != '/':
            crumbs.append((t, el.get('href')))
    crumb_html = ' <span class="np-crumb__sep">/</span> '.join(
        f'<a href="{esc(u)}">{esc(t)}</a>' if u else f'<span aria-current="page">{esc(t)}</span>' for t, u in crumbs
    )

    # gallery per colore
    wrap = root.xpath('//*[@data-hm-gallery-wrap]')
    default_color = wrap[0].get('data-hm-colore-default') if wrap else ''
    images_by_color = {}
    order = []
    for cell in root.xpath('//*[contains(@class,"hm-gallery__cell")]'):
        col = cell.get('data-hm-colore') or default_color or ''
        img = cell.xpath('.//img')
        if not img:
            continue
        src = img[0].get('src')
        if not src:
            continue
        if col not in images_by_color:
            images_by_color[col] = []
            order.append(col)
        images_by_color[col].append(src)
    if not images_by_color:
        for img in root.xpath('//*[contains(@class,"hm-product__gallery")]//img'):
            images_by_color.setdefault(default_color or '', []).append(img.get('src'))
    images = images_by_color.get(default_color) or (images_by_color[order[0]] if order else [])

    # swatches
    swatches = []
    for b in root.xpath('//button[contains(@class,"hm-swatch")]'):
        img = b.xpath('.//img')
        swatches.append(dict(
            name=b.get('data-hm-swatch') or '',
            img=img[0].get('src') if img else '',
            active='is-active' in (b.get('class') or ''),
            soldout='is-soldout' in (b.get('class') or ''),
        ))

    # taglie
    sizes = []
    for b in root.xpath('//button[contains(@class,"hm-size") and @data-hm-size]'):
        v = b.get('data-hm-size')
        if v:
            sizes.append((v, 'is-soldout' in (b.get('class') or '')))

    # accordion
    accordions = []
    for it in root.xpath('//*[contains(@class,"hm-acc__item")]'):
        trig = it.xpath('.//*[contains(@class,"hm-acc__trigger")]')
        panel = it.xpath('.//*[contains(@class,"hm-acc__panel")]')
        if not trig or not panel:
            continue
        # titolo senza il + / icone
        label = txt(trig[0])
        label = re.sub(r'\s*[-+]\s*$', '', label).strip()
        accordions.append((label, sanitize_panel(panel[0])))

    tagline = ''
    for label, html in accordions:
        if 'descrizione' in label.lower():
            m = re.search(r'<p[^>]*>(.*?)</p>', html, re.S)
            if m:
                tagline = first_sentence(re.sub(r'<[^>]+>', '', m.group(1)))
            break

    # vestibilità + modello
    fit = ''
    for el in root.xpath('//*[contains(@class,"hm-pinfo__fit")]'):
        fit = txt(el)
        break
    fit = re.sub(r'(Qual è la mia taglia\?|Trova la mia taglia)', '', fit).strip()
    modello = ''
    for el in root.xpath('//*[contains(@class,"hm-pinfo__modello")]'):
        modello = txt(el)
        break

    # trust
    trust = [txt(li) for li in root.xpath('//*[contains(@class,"hm-trust")]/li')]
    trust = [t for t in trust if t and 'AI' not in t][:3]

    # correlati
    related_section = root.xpath('//*[contains(@class,"hm-related")]')
    related = []
    if related_section:
        for art in related_section[0].xpath('.//article[contains(@class,"hm-product-card")]'):
            a = art.xpath('.//*[contains(@class,"hm-product-card__name")]//a')
            if not a:
                continue
            img = art.xpath('.//img')
            pr = art.xpath('.//*[contains(@class,"hm-product-card__price")]')
            related.append(dict(
                name=txt(a[0]), url=a[0].get('href') or '#',
                price=clean_price(txt(pr[0])) if pr else '',
                img=img[0].get('src') if img else '',
                img_alt=img[1].get('src') if len(img) > 1 else '',
                badge='', swatches=[],
            ))

    editorial = images[1] if len(images) > 1 else (images[0] if images else '')

    # markup
    shots = ''.join(
        f'<figure class="np-shot" data-shot="{i}"><img src="{esc(src)}" alt="{esc(title)}" loading="{"eager" if i == 0 else "lazy"}" decoding="async"></figure>'
        for i, src in enumerate(images)
    )
    thumbs = ''.join(
        f'<button type="button" class="np-thumb{" is-active" if i == 0 else ""}" data-thumb="{i}" aria-label="Foto {i + 1}"><img src="{esc(src)}" alt="" loading="lazy"></button>'
        for i, src in enumerate(images)
    )
    sw_html = ''
    if swatches:
        sw_html = '<div class="np-colors"><span class="np-label">Colore</span><ul class="np-swatches">' + ''.join(
            f'<li><button type="button" class="np-swatch{" is-active" if s["active"] else ""}'
            f'{" is-soldout" if s["soldout"] else ""}" data-color="{esc(s["name"])}" title="{esc(s["name"])}">'
            f'<img src="{esc(s["img"])}" alt="{esc(s["name"])}"></button></li>'
            for s in swatches
        ) + '</ul></div>'
    size_html = ''
    if sizes:
        size_html = '<div class="np-sizes"><span class="np-label">Taglia</span><div class="np-sizes__row">' + ''.join(
            f'<button type="button" class="np-size{" is-soldout" if sold else ""}" data-size="{esc(v)}"'
            f'{" disabled" if sold else ""}>{esc(v)}</button>'
            for v, sold in sizes
        ) + '</div></div>'
    acc_html = ''
    if accordions:
        items = ''.join(
            f'''<details class="np-acc__item">
  <summary class="np-acc__trigger">{esc(label)}<span class="np-acc__sign" aria-hidden="true"></span></summary>
  <div class="np-acc__panel">{html}</div>
</details>''' for label, html in accordions
        )
        acc_html = f'<div class="np-acc">{items}</div>'
    usp_html = ''
    if trust:
        usp_html = '<ul class="np-usp">' + ''.join(f'<li>{esc(t)}</li>' for t in trust) + '</ul>'

    stl = ''
    if related:
        stl_cards = ''.join(card_html(c) for c in related)
        stl = f'''<section class="np-stl">
  <div class="np-stl__body">
    <div class="np-stl__media">
      <h2 class="np-stl__title">Shop the Look <span class="np-stl__count">{len(related)}</span></h2>
      <img src="{esc(editorial)}" alt="" loading="lazy" decoding="async">
    </div>
    <div class="np-stl__grid">
      {stl_cards}
    </div>
  </div>
</section>'''

    data_json = esc(json.dumps(images_by_color, ensure_ascii=False))

    main_html = f'''<main id="theme-main" class="np-main np-pdp">
<nav class="np-crumb" aria-label="Percorso">{crumb_html}</nav>
<div class="np-pdp__grid">
  <div class="np-pdp__gallery" data-np-gallery data-images="{data_json}" data-color="{esc(default_color)}">
    <div class="np-thumbs" data-np-thumbs>{thumbs}</div>
    <div class="np-stage" data-np-stage>{shots}</div>
  </div>
  <aside class="np-pdp__info">
    <div class="np-pdp__pin">
      <div class="np-eyebrow">{esc(ptype)}</div>
      <div class="np-pdp__titlerow">
        <h1 class="np-pdp__title">{esc(title)}</h1>
        <button type="button" class="np-heart" aria-label="Aggiungi ai preferiti" data-ns-wishlist-toggle><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 20 4.8 12.8a4.6 4.6 0 0 1 6.5-6.5l.7.7.7-.7a4.6 4.6 0 0 1 6.5 6.5Z"/></svg></button>
      </div>
      <div class="np-pdp__price">{esc(price)}</div>
      <p class="np-pdp__desc">{esc(tagline)}</p>
      <div class="np-fitrow">
        <a href="{rel}guida-alle-taglie/index.html" class="np-link">Size &amp; Fit Guide</a>
        <span class="np-fitrow__fit">{esc(fit)}</span>
      </div>
      {sw_html}
      {size_html}
      <div class="np-cta">
        <button type="button" class="np-cta__btn">Aggiungi al carrello</button>
      </div>
      <p class="np-points">Paga in 3 rate senza interessi con PayPal</p>
      {usp_html}
      {acc_html}
      <p class="np-model">{esc(modello)}</p>
    </div>
  </aside>
</div>
{stl}
</main>'''

    old_main = root.xpath('//main[@id="theme-main"]')
    if old_main:
        old_main[0].getparent().replace(old_main[0], lxml.html.fragment_fromstring(main_html, create_parent='div')[0])
    return root


def write(root, path):
    html_out = etree.tostring(root, encoding='unicode', method='html', doctype='<!DOCTYPE html>')
    open(path, 'w', encoding='utf-8').write(html_out)


def main():
    n = 0
    for dp, dn, fn in os.walk(ROOT):
        if 'assets' in dp.split(os.sep) or '.git' in dp.split(os.sep) or 'tools' in dp.split(os.sep):
            continue
        if 'index.html' not in fn:
            continue
        path = os.path.join(dp, fn[0])
        rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
        if rel.startswith('prodotti/'):
            root = build_product(path)
            write(root, path)
            n += 1
        elif rel.startswith('categoria-prodotto/') or rel == 'negozio/index.html':
            root = build_archive(path)
            write(root, path)
            n += 1
    print('pagine ricostruite:', n)


if __name__ == '__main__':
    main()
