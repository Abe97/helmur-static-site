# Redesign "Nude Project" — pagine categoria e prodotto

Copia del layout di Nude Project su Helmur, **senza toccare colori e font**
(#343434, #8D8D8D, #C8C8C8, #F4F4F4, accento #7A5C5C, Figtree).

Il contenuto di `<main>` delle pagine categoria (10 + Negozio) e prodotto (6) è
riscritto con un markup nuovo (`np-*`) che replica la struttura Nude: stesso
ordine, stesse proporzioni, stesse misure (rilevate dal sito live a 1440px).
Header, footer, drawer filtri, ricerca e minicart restano quelli del tema,
riallineati via CSS alla barra Nude (annuncio 36px, header 49px, logo a sinistra).

```
tools/build_nude_pages.py          riscrive <main> di categorie e prodotti (lxml)
tools/apply_nude.py                inserisce css/js in tutte le pagine (idempotente)
assets/redesign/nude-layout.css    layout np-*
assets/redesign/nude-layout.js     gallery (miniature, scrollspy, cambio colore), taglie, cuore
```

## Rifare le pagine

```bash
# le pagine vanno rigenerate dai file originali: se sono già state riscritte,
# ripristinare prima i sorgenti da git
git checkout -- categoria-prodotto prodotti negozio
/root/scrapling-env/bin/python tools/build_nude_pages.py   # serve lxml
python3 tools/apply_nude.py
```

## Layout copiato da Nude

### Categoria
- barra annuncio 36px + header 49px con logo a sinistra
- **barra categorie orizzontale** sticky (35px, voci separate da puntini, attiva in grassetto + `*`)
- testata: titolo 24px con conteggio in apice, `Filtra | Ordina` a destra, sub-nav 12px sotto
- riga **Quick Size Filter** (38px, `+`) che apre le taglie del filtro
- griglia **4 colonne** full-bleed, gap 16px × 1px, immagini **2:3**
- card: badge scuro a pillola, seconda foto in hover, nome + prezzo 14px + pallini colore,
  tutto cliccabile; niente bordi né card container
- 2 colonne sotto i 1024px

### Prodotto
- breadcrumb 10px in alto a sinistra
- **gallery**: colonna di miniature 30×45 fissa a sinistra (sticky) + foto 620×930
  impilate verticalmente (2:3, gap 1px); click miniatura scorre, scrollspy attivo,
  il cambio colore ricostruisce la gallery con le foto di quel colore
- colonna info 450px sticky a destra (padding-left 75px, offset 110px in alto):
  eyebrow 10px → titolo 24px bold → cuore → prezzo 16px → tagline 12px →
  riga `Size & Fit Guide | Vestibilità` → colore → taglie come testo uppercase
  (sold-out grigie e barrate) → **CTA nero #343434 450×50** → riga punti → 3 pill
  USP → accordion 14px con `+`
- **Shop the Look**: immagine editoriale grande a sinistra (930px) + griglia 3 colonne
  di prodotti correlati a destra (card 194px)

## Limiti noti della copia statica
- niente carrello, filtri e ordinamento: il pulsante "Filtra | Ordina" apre il drawer
  filtri del tema, ma applicare i filtri richiede il backend
- il quick size filter mostra le taglie del drawer (non filtra)
- i quick-add delle taglie sotto le card di Nude non ci sono: mancano i dati taglia per prodotto
- il cuore non salva nulla (solo stato visivo)
