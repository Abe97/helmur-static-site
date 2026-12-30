# Helmur — copia statica del sito (per lavoro grafico)

Copia statica di [helmur.it](https://helmur.it) (solo pagine italiane) pensata per
ridisegnare l'aspetto, fare prove, sostituire foto. Nessun backend: si apre con
qualunque server statico o direttamente da disco.

## Pagine incluse

- Home
- 2 pagine di categoria principali (Donna, Uomo) + 8 sottocategorie
  (cappotti, giubbotti, maglieria, pellicce per donna e uomo)
- Negozio
- 6 schede prodotto (una per categoria: Calgary, Derby, Londra, Agordo, Iseo, Montana)
- Pagine informative: chi siamo, contatti, FAQ, guida alle taglie, spedizioni,
  resi e rimborsi, termini e condizioni, privacy, cookie policy

## Struttura

```
index.html                        home
categoria-prodotto/.../index.html categorie e sottocategorie
prodotti/<slug>/index.html        schede prodotto
... altra pagine info
assets/url/assets/...             css, js, immagini, font, video (percorsi originali)
```

## Come vederla in locale

```bash
python3 -m http.server 8000
# poi apri http://localhost:8000/
```

Va bene anche `npx serve` o qualunque server statico (GitHub Pages compreso).

## Cosa ho tolto rispetto al sito originale

- script di tracciamento/marketing (Google Tag Manager, Facebook, pixel, Iubenda)
- banner cookie e widget chat/assistente virtuale
- script WooCommerce/AJAX (carrello, ricerca, filtri) che su una copia statica non funzionano
- animazioni JS (GSAP): le sezioni sono visibili subito, senza reveal al scroll

## Note

- I link ai prodotti/pagine non incluse puntano al sito originale (helmur.it), per
  non perdere la navigazione.
- Le immagini sono i file originali (nessuna compressione applicata).
- La cartella pesa circa 110 MB per via delle immagini.
