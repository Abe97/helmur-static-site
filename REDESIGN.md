# Redesign "Nude Project" — skin sopra il tema attuale

Prova di restyle che avvicina il layout/UI di Helmur a Nude Project **senza toccare
palette e font** (restano #343434, #8D8D8D, #C8C8C8, #F4F4F4, accento #7A5C5C e
Figtree).

Nessuna pagina è stata riscritta: la copia statica resta quella di helmur.it e la
skin vive in due file sovrapposti a tutte le pagine:

```
assets/redesign/nude-theme.css   override di layout e componenti
assets/redesign/nude-theme.js    enhancement (pill "View More", barra quick size)
tools/apply_nude.py              reinserisce <link>/<script> in tutte le pagine (idempotente)
```

Le pagine HTML hanno solo due righe in più (`data-np-skin`), messe dallo script.
Per rifare tutto da capo: `python3 tools/apply_nude.py`.

## Cosa cambia

### Collezione
- titolo grande (clamp fino a ~76px, tracking stretto) con conteggio in apice,
  breadcrumb rimosso, descrizione SEO ridotta a riga muted
- barra **Quick size filter** orizzontale sotto il titolo, ricavata dal filtro
  taglie del drawer (per ora è solo stato visivo: filtrare davvero richiede i dati
  taglia per prodotto, oggi assenti nella copia statica)
- toolbar essenziale: "Filtri" / "9 capi" / "Ordina"
- griglia 4 colonne desktop (3 da tablet, 2 da mobile) con gutter da 14px e
  immagini 3:4 più alte; container allargato a 1600px
- card: badge scuro a pillola in alto a sinistra, nessuna categoria, nome + prezzo
  impilati in 13px, pallini colore piccoli, cuore solo all'hover, pill "View More"
  bianca in basso al passaggio del mouse (seconda foto già gestita dal tema)
- drawer filtri con pill/bordi più neutri

### Scheda prodotto
- breadcrumb piccolo, griglia gallery a mosaico con gap 8px e celle 3:4
- colonna info 400–440px sticky: titolo 28–36px, tipo capo in micro-label,
  prezzo, swatch colore come miniature 54x68, taglie rettangolari con sold-out
  rigato
- **CTA "Aggiungi al carrello"** rettangolare piena, colore accento Helmur
  #7A5C5C (è il "bordeaux" di Nude, ma resta in palette Helmur)
- trust bullet a pillola, accordion con divisori sottili e label uppercase

## Cosa non è stato toccato
- header, footer, drawer, ricerca, minicart: solo bordi e micro-tipografia
- tutte le pagine informative (restano come prima, prendono solo header/footer)

## Prossimi passi da decidere
1. Gallery PDP come Nude: rail di miniature verticale a sinistra + foto grande
   (serve JS che ricostruisce il carosello: oggi il mosaico a 2 colonne è quello
   del tema)
2. "Shop the Look" nella scheda prodotto (blocco orizzontale di prodotti correlati)
3. Quick size filter realmente funzionante: estrarre le taglie per prodotto dalle
   schede e filtrare via JS
4. Header: barra categorie orizzontale sotto la nav (come Nude) al posto del mega-menu
5. Scheda prodotto: tagline editoriale/loyalty points sopra il CTA
