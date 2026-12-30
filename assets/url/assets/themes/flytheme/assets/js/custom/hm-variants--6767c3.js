/**
 * hm-variants — swatch colore, bottoni taglia e accordion della scheda prodotto.
 *
 * IL PUNTO CHIAVE: il dialogo con WooCommerce e' asimmetrico.
 * - Vanilla -> jQuery FUNZIONA: un evento 'change' nativo che lanciamo noi viene
 *   raccolto dagli handler jQuery di add-to-cart-variation.
 * - jQuery -> vanilla NON FUNZIONA: WooCommerce annuncia la variante scelta con
 *   eventi custom di jQuery ('show_variation', 'reset_data'), che NON sono
 *   eventi DOM e che addEventListener non ricevera' mai.
 *
 * Percio' non aspettiamo che WooCommerce ci dica cosa ha scelto: leggiamo noi
 * data-product_variations e ci calcoliamo disponibilita' e immagine.
 *
 * Il prezzo invece non lo tocchiamo: lo aggiorna WooCommerce dentro
 * .woocommerce-variation-price, a noi basta stilizzarlo.
 *
 * PROGRESSIVE ENHANCEMENT: la classe hm-pinfo--js-variants viene aggiunta SOLO
 * quando il JS ha preso il controllo con successo — JSON presente e parsabile,
 * E i nostri controlli custom (swatch pa_colore, bottoni pa_taglia) coprono
 * DAVVERO ogni <select name="attribute_..."> della form (vedi il controllo di
 * copertura in initVariants). Se il JS non gira affatto, o gira ma il prodotto
 * varia su un attributo che non abbiamo un controllo per pilotare, la classe
 * non c'e' mai: il CSS (Task 8) nasconde swatch/bottoni e mostra i <select>
 * nativi SOLO sotto quella classe, quindi la sua assenza e' gia' il fallback
 * corretto — niente classe "--nojs-variants" da gestire a parte.
 */
(function () {
	'use strict';

	function initVariants(pinfo) {
		var form = document.querySelector('.variations_form');
		if (!form) return;

		var raw = form.getAttribute('data-product_variations');
		var variations = null;
		try { variations = JSON.parse(raw); } catch (e) { variations = null; }

		// Sopra woocommerce_ajax_variation_threshold (30 di default) WooCommerce
		// NON stampa il JSON e risolve via AJAX: senza dato non possiamo pilotare
		// nulla. Ci togliamo di mezzo e restano i <select> nativi, che funzionano.
		if (!Array.isArray(variations) || !variations.length) return;

		var selColore = form.querySelector('#pa_colore');
		var selTaglia = form.querySelector('#pa_taglia');

		// Il JSON delle varianti non dice SU QUALI ATTRIBUTI il prodotto varia.
		// I nostri controlli custom coprono solo pa_colore e pa_taglia: un
		// prodotto variabile su un attributo diverso (un merchant puo' crearlo da
		// backend senza toccare codice) ha un <select name="attribute_..."> nella
		// form senza alcuno swatch/bottone lato PHP corrispondente. Se
		// aggiungessimo comunque la classe hm-pinfo--js-variants, il CSS
		// nasconderebbe quel select nativo scoperto e il prodotto diventerebbe
		// silenziosamente non acquistabile, senza errori in console. Verifichiamo
		// quindi che OGNI select di attributo presente nella form abbia il
		// controllo corrispondente: se la copertura non e' completa usciamo
		// subito, senza toccare classi — i <select> nativi restano l'unica UI e
		// funzionano gia' da soli.
		var selettoriAttributo = Array.prototype.slice.call(form.querySelectorAll('select[name^="attribute_"]'));
		var coperturaCompleta = selettoriAttributo.every(function (sel) {
			var attr = sel.name.replace(/^attribute_/, '');
			if (attr === 'pa_colore') return !!selColore;
			if (attr === 'pa_taglia') return !!selTaglia;
			return false;
		});
		if (!coperturaCompleta) return;

		// da qui in poi abbiamo il controllo: lo dichiariamo al CSS
		pinfo.classList.add('hm-pinfo--js-variants');

		var swatches  = Array.prototype.slice.call(pinfo.querySelectorAll('[data-hm-swatch]'));
		var sizes     = Array.prototype.slice.call(pinfo.querySelectorAll('[data-hm-size]'));
		var nomeScelto = pinfo.querySelector('[data-hm-colore-scelto]');
		// due bersagli: la prima cella del mosaico desktop E la prima slide del
		// carosello mobile portano entrambe data-hm-gallery-main (stesse URL)
		var mainCells = Array.prototype.slice.call(document.querySelectorAll('[data-hm-gallery-main]'));

		// valori originali dell'immagine principale, catturati una volta sola
		// qui: servono per tornare all'immagine di default quando non c'e' una
		// variante completa da mostrare (es. dopo "Svuota" di WooCommerce).
		// Le due gallerie mostrano la stessa foto: un solo snapshot basta.
		var imgOriginale = mainCells.length ? mainCells[0].querySelector('img') : null;
		var originale = imgOriginale ? {
			src:    imgOriginale.src,
			srcset: imgOriginale.srcset,
			sizes:  imgOriginale.sizes,
			alt:    imgOriginale.alt
		} : null;

		// Il colore di riposo su cui il PHP ha gia' aperto la galleria — stesso
		// attributo che legge hm-gallery.js (vedi hm_gallery_colore_default in
		// inc/single-product-render.php).
		//
		// Dal 21/09/2026 e' anche la PRESELEZIONE: la scheda si apre con lo
		// swatch di copertina gia' premuto, il nome accanto a "Colore" e le
		// taglie filtrate su quel colore (richiesta del cliente). Prima era
		// solo lo stato della galleria, e scelta.colore restava vuota fino a un
		// click. La differenza che resta: la preselezione NON finisce nell'URL
		// — l'indirizzo si riscrive solo dopo un gesto dell'utente, cosi' un
		// link condiviso o copiato resta pulito — e "Azzera" non compare finche'
		// la scelta e' quella di apertura.
		var galleryWrap = document.querySelector('[data-hm-gallery-wrap]');
		var COLORE_RIPOSO = (galleryWrap && galleryWrap.getAttribute('data-hm-colore-default')) || '';
		// il colore di copertina SENZA guardare l'URL: con ?colore=asfalto il
		// riposo e' asfalto, ma la preselezione (e "Azzera") resta la copertina
		var COLORE_COPERTINA = (galleryWrap && galleryWrap.getAttribute('data-hm-colore-riposo')) || COLORE_RIPOSO;

		var scelta = { colore: '', taglia: '' };

		// ── I parametri nell'URL ─────────────────────────────────────────────
		//
		// Formato pulito, ?colore=…&taglia=…: e' quello che scriviamo, ed e' lo
		// stesso che il PHP mette nei link di card e wishlist (hm_url_variante()
		// in inc/product-card.php). Si LEGGE anche il formato nativo di
		// WooCommerce (?attribute_pa_colore=…), perche' lo generano lui stesso
		// i permalink delle variazioni — email d'ordine, carrello, backend — e
		// al primo aggiornamento lo si riscrive nel formato pulito.
		//
		// Li leggiamo NOI e non lasciamo fare a WooCommerce: i suoi handler
		// impostano i <select> nativi, ma la nostra UI e' fatta di bottoni che
		// di quei select non sanno niente (vedi il commento in testa a questo
		// file: jQuery -> vanilla non funziona).

		var PARAM = {
			colore: { pulito: 'colore', woo: 'attribute_pa_colore' },
			taglia: { pulito: 'taglia', woo: 'attribute_pa_taglia' }
		};

		/** Il valore nell'URL, ma solo se corrisponde a un bottone che esiste. */
		function daUrl(param, bottoni, chiave) {
			var q = new URLSearchParams(window.location.search);
			var v = q.get(param.pulito) || q.get(param.woo);
			if (!v) return '';
			var esiste = bottoni.some(function (b) { return b.dataset[chiave] === v; });
			// uno slug inventato non e' un errore da segnalare: si ignora
			return esiste ? v : '';
		}

		/**
		 * L'URL segue la scelta.
		 *
		 * replaceState e non pushState: il tasto Indietro deve riportare l'utente
		 * FUORI dalla scheda, non fargli disfare un colore alla volta. Con sette
		 * colori e cinque taglie, pushState seppellirebbe la pagina di
		 * provenienza sotto una decina di voci di cronologia.
		 */
		function aggiornaUrl() {
			var url = new URL(window.location.href);

			['colore', 'taglia'].forEach(function (k) {
				url.searchParams.delete(PARAM[k].woo);
				// il colore di apertura (PRESELEZIONE) non si scrive: e' lo stato
				// in cui la scheda si apre da sola, e "Azzera" deve riportare a
				// un indirizzo pulito, non a ?colore=<copertina>
				var valore = (k === 'colore' && scelta[k] === PRESELEZIONE) ? '' : scelta[k];
				if (valore) url.searchParams.set(PARAM[k].pulito, valore);
				else        url.searchParams.delete(PARAM[k].pulito);
			});

			window.history.replaceState(null, '', url);
			annunciaVariante();
		}

		/** Chi costruisce un link a questa pagina (wishlist) legge la scelta da qui. */
		function annunciaVariante() {
			document.dispatchEvent(new CustomEvent('hm:variante', { detail: { colore: scelta.colore, taglia: scelta.taglia } }));
		}

		// il jolly vale in entrambe le direzioni, stessa semantica del
		// variations_match di WooCommerce (add-to-cart-variation.js): l'attributo
		// vuoto sulla variante combacia con qualsiasi scelta, E la scelta vuota
		// dell'utente (nulla ancora selezionato) combacia con qualsiasi variante
		function combacia(v, attr, slug) {
			var val = v.attributes['attribute_' + attr];
			return !val || !slug || val === slug;
		}

		function disponibile(colore, taglia) {
			return variations.some(function (v) {
				return combacia(v, 'pa_colore', colore) &&
				       combacia(v, 'pa_taglia', taglia) &&
				       v.is_in_stock && v.is_purchasable;
			});
		}

		// la combinazione ESISTE come variante, a prescindere dallo stock: e' la
		// discriminante fra "inesistente" (disabled) ed "esaurita" (barrata ma
		// CLICCABILE: selezionarla mostra il form "avvisami" del restock)
		function esiste(colore, taglia) {
			return variations.some(function (v) {
				return combacia(v, 'pa_colore', colore) &&
				       combacia(v, 'pa_taglia', taglia);
			});
		}

		function trovaVariante(colore, taglia) {
			for (var i = 0; i < variations.length; i++) {
				if (combacia(variations[i], 'pa_colore', colore) &&
				    combacia(variations[i], 'pa_taglia', taglia)) return variations[i];
			}
			return null;
		}

		// imposta il select nativo e avvisa jQuery con un evento DOM vero
		function setSelect(sel, valore) {
			if (!sel) return;
			sel.value = valore;
			sel.dispatchEvent(new Event('change', { bubbles: true }));
		}

		/**
		 * La galleria sa filtrare le foto di questo colore?
		 *
		 * Non si chiede a hm-gallery.js: si guarda il markup, che e' pubblico.
		 * Le celle escono dal PHP con data-hm-colore, e "~=" cerca lo slug fra
		 * quelli separati da spazio (una foto puo' servire piu' colori).
		 *
		 * Quando la galleria filtra, riscrivere il src della prima cella e'
		 * inutile — quella cella e' gia' la foto giusta — e sarebbe un secondo
		 * meccanismo che scrive la stessa immagine. Prima o poi litigano.
		 */
		function galleriaFiltra(slug) {
			return !!slug && !!document.querySelector('[data-hm-colore~="' + slug + '"]');
		}

		/** Dice alla galleria quale colore mostrare. Nessuno dei due file
		 *  conosce l'interno dell'altro: passa solo lo slug. */
		function annunciaColore(slug) {
			document.dispatchEvent(new CustomEvent('hm:colore', { detail: { colore: slug || '' } }));
		}

		function aggiornaImmagine(v) {
			// La galleria mostra gia' solo le foto di questo colore: quello
			// scelto, o — se l'utente non ha ancora scelto niente — il colore di
			// riposo su cui il PHP ha aperto la galleria (COLORE_RIPOSO sopra).
			//
			// Senza il fallback, galleriaFiltra('') torna sempre false (nessuna
			// cella nomina lo slug vuoto) anche quando la galleria e' GIA'
			// filtrata sul riposo: un click sulla taglia, prima di aver scelto un
			// colore, chiamava trovaVariante('', taglia) — il jolly fa combaciare
			// la PRIMA variante qualunque — e il suo src/srcset/alt finivano
			// dentro la cella principale, spesso di un colore diverso da quello
			// che la galleria stava gia' mostrando filtrata.
			if (galleriaFiltra(scelta.colore || COLORE_RIPOSO)) return;

			mainCells.forEach(function (cell) {
				var img = cell.querySelector('img');
				if (!img) return;

				if (!v || !v.image || !v.image.src) {
					// nessuna variante completa da mostrare: torna all'originale
					// catturato all'init, invece di lasciare a schermo la foto
					// dell'ultima variante selezionata
					if (originale) {
						img.src    = originale.src;
						img.srcset = originale.srcset;
						img.sizes  = originale.sizes;
						img.alt    = originale.alt;
					}
					return;
				}

				img.src = v.image.src;
				if (v.image.srcset) img.srcset = v.image.srcset;
				if (v.image.sizes)  img.sizes  = v.image.sizes;
				if (v.image.alt)    img.alt    = v.image.alt;
			});
		}

		// il blocco restock a livello PRODOTTO stampato dal PHP quando tutto e'
		// esaurito ("Esaurito" + form da shortcode, visibile al load)
		var soldoutAll = pinfo.querySelector('[data-hm-soldout-all]');
		var msgSoldout = pinfo.querySelector('[data-hm-soldout]');
		// "Pochi pezzi rimasti": solo a selezione completa, solo se la variante
		// ha il flag hm_pochi_pezzi (calcolato dal PHP sulla soglia di scorte
		// basse di WooCommerce). La quantita' non arriva mai a schermo.
		var msgPochi = pinfo.querySelector('[data-hm-pochi]');

		// TRE stati della selezione completa: CTA normale, oppure — variante
		// esistente ma a stock zero — CTA nascosta + messaggio "Taglia esaurita"
		// + blocco variante visibile col form del plugin dentro availability_html
		// (classe hm-pinfo--variation-soldout, vedi _single-product.scss). La
		// selezione e' "completa" rispetto agli attributi su cui il prodotto
		// varia DAVVERO (un capo puo' avere solo la taglia).
		//
		// Un form solo a schermo: a selezione fatta il JS del PLUGIN nasconde da
		// solo il form a livello prodotto (gestisce lui la visibilita' dei suoi
		// form sugli eventi variazione), quindi il blocco per-variazione deve
		// prendere il suo posto — MAI saltare questo stato quando c'e' il blocco
		// tutto-esaurito, o dopo il click non resterebbe nessun form visibile.
		// Specularmente il nostro blocco "Esaurito" si nasconde quando e'
		// attivo quello per-variazione, per non impilare due messaggi.
		function aggiornaSoldout() {
			var completa = (!selColore || scelta.colore) && (!selTaglia || scelta.taglia);
			var v = completa ? trovaVariante(scelta.colore, scelta.taglia) : null;
			var soldout = !!v && !(v.is_in_stock && v.is_purchasable);

			pinfo.classList.toggle('hm-pinfo--variation-soldout', soldout);
			if (msgSoldout) msgSoldout.hidden = !soldout;
			if (msgPochi) msgPochi.hidden = !(v && !soldout && v.hm_pochi_pezzi === true);
			if (soldoutAll) soldoutAll.hidden = soldout;
		}

		function render() {
			swatches.forEach(function (b) {
				var slug = b.dataset.hmSwatch;
				// gli swatch nascono dai TERMINI assegnati all'attributo colore, non
				// dalle varianti che esistono davvero: un termine puo' non avere
				// nessuna variante acquistabile (vedi hm_product_attribute_terms).
				// disponibile(slug, '') ignora la taglia (il jolly '' combacia con
				// tutto) e chiede solo "esiste una variante in stock/acquistabile
				// per questo colore, con QUALSIASI taglia?". Un colore che esiste
				// ma ha TUTTE le taglie a zero non e' un vicolo cieco: resta
				// cliccabile (is-soldout) per arrivare al form restock. Disabled
				// solo se il colore non ha proprio varianti.
				var esisteC = esiste(slug, '');
				var ok      = disponibile(slug, '');
				var attivo  = slug === scelta.colore;

				b.setAttribute('aria-pressed', attivo ? 'true' : 'false');
				b.classList.toggle('is-active', attivo);
				b.classList.toggle('is-unavailable', !esisteC);
				b.classList.toggle('is-soldout', esisteC && !ok);
				b.disabled = !esisteC;
			});

			sizes.forEach(function (b) {
				var slug    = b.dataset.hmSize;
				var esisteT = esiste(scelta.colore, slug);
				var ok      = disponibile(scelta.colore, slug);
				var attivo  = slug === scelta.taglia;

				b.classList.toggle('is-active', attivo);
				// tre stati: inesistente = disabled; esistente ma esaurita =
				// BARRATA ma cliccabile (porta al form restock); disponibile = ok
				b.classList.toggle('is-unavailable', !esisteT);
				b.classList.toggle('is-soldout', esisteT && !ok);
				b.setAttribute('aria-pressed', attivo ? 'true' : 'false');
				b.disabled = !esisteT;
			});

			if (nomeScelto) {
				var sel = swatches.filter(function (b) { return b.dataset.hmSwatch === scelta.colore; })[0];
				// Il nome sta nello span .visually-hidden del bottone. NON il
				// textContent del bottone intero: in produzione EWWW affianca a
				// ogni <img> una copia dentro <noscript>, che per il browser e'
				// TESTO, e finiva nell'etichetta come codice grezzo (22/09/2026).
				var nome = sel ? sel.querySelector('.visually-hidden') : null;
				nomeScelto.textContent = sel ? ' · ' + (nome ? nome : sel).textContent.trim() : '';
			}

			aggiornaHint();
		}

		// ── "Scegli colore e taglia" al posto dell'alert di WooCommerce ──────
		//
		// Senza una variante completa add-to-cart-variation.js (jQuery) mette al
		// bottone .wc-variation-selection-needed e al click apre window.alert.
		// Qui il click si intercetta in FASE DI CATTURA sul form: il gestore di
		// WooCommerce e' delegato proprio sul form, in bolla, quindi il nostro
		// arriva prima e puo' fermarlo. Al posto dell'alert: una riga sotto la
		// CTA che dice cosa manca, e il gruppo che manca portato in vista.
		// Il focus resta sul bottone; la riga e' aria-live.
		var hint     = pinfo.querySelector('[data-hm-hint]');
		var etichette = (window.hmVariantsCfg && window.hmVariantsCfg.labels) || {};
		var gruppoColori = pinfo.querySelector('[data-hm-swatches]');
		var gruppoTaglie = pinfo.querySelector('[data-hm-sizes]');
		var hintAttivo = false;   // la riga compare solo dopo un tentativo di acquisto

		/** Cosa manca: 'entrambi', 'colore', 'taglia' o '' se la scelta e' completa. */
		function cosaManca() {
			var manca = [];
			if (selColore && !scelta.colore) manca.push('colore');
			if (selTaglia && !scelta.taglia) manca.push('taglia');
			return manca.length === 2 ? 'entrambi' : (manca[0] || '');
		}

		/** Allinea la riga alla scelta: aggiorna il testo, sparisce a scelta completa. */
		function aggiornaHint() {
			if (!hint) return;
			var manca = hintAttivo ? cosaManca() : '';
			if (!manca) {
				hintAttivo = false;
				hint.hidden = true;
				hint.textContent = '';
				[gruppoColori, gruppoTaglie].forEach(function (g) { if (g) g.classList.remove('is-attention'); });
				return;
			}
			hint.textContent = etichette[manca] || '';
			hint.hidden = false;
		}

		/** Un richiamo breve sul gruppo che manca: in vista e con un filetto che sfuma. */
		function richiamaGruppo(gruppo) {
			if (!gruppo) return;
			var ridotto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			gruppo.scrollIntoView({ block: 'center', behavior: ridotto ? 'auto' : 'smooth' });
			gruppo.classList.remove('is-attention');
			void gruppo.offsetWidth;   // riavvia l'animazione se il cliente riclicca
			gruppo.classList.add('is-attention');
			window.setTimeout(function () { gruppo.classList.remove('is-attention'); }, 600);
		}

		/** WooCommerce ha risolto la variante: bottone abilitato e variation_id pieno. */
		function varianteRisolta(bottone) {
			var vid = form.querySelector('input[name="variation_id"]');
			return !bottone.classList.contains('wc-variation-selection-needed') &&
				!bottone.classList.contains('disabled') && (!vid || !!vid.value);
		}

		// Click con la scelta completa ma prima che WooCommerce abbia risolto la
		// variante (un click rapido subito dopo la taglia): invece di perderlo, lo
		// si ripete appena il bottone si abilita, entro un secondo e mezzo.
		var inAttesa = null;
		function ripetiQuandoPronto(bottone) {
			if (inAttesa) return;
			var inizio = Date.now();
			inAttesa = window.setInterval(function () {
				if (varianteRisolta(bottone)) {
					window.clearInterval(inAttesa); inAttesa = null;
					bottone.click();
				} else if (cosaManca() || Date.now() - inizio > 1500) {
					window.clearInterval(inAttesa); inAttesa = null;
				}
			}, 50);
		}

		form.addEventListener('click', function (e) {
			var bottone = e.target.closest && e.target.closest('.single_add_to_cart_button');
			if (!bottone) return;

			var manca = cosaManca();
			if (!manca && varianteRisolta(bottone)) return;

			e.preventDefault();
			e.stopImmediatePropagation();

			if (!manca) { ripetiQuandoPronto(bottone); return; }
			hintAttivo = true;
			aggiornaHint();
			richiamaGruppo(manca === 'taglia' ? gruppoTaglie : gruppoColori);
		}, true);

		// ── Azzera la selezione ──────────────────────────────────────────────
		//
		// Riporta il prodotto allo stato con cui la scheda si e' aperta: nessuna
		// taglia, e per il colore lo stato di riposo — non la galleria intera,
		// che oggi non e' piu' lo stato di apertura (vedi COLORE_RIPOSO in
		// hm-gallery.js). E' il modo di uscire dal filtro per colore, che
		// altrimenti sarebbe a senso unico: scelto un capo blu non c'e' piu'
		// modo di rivedere gli altri.
		var reset = pinfo.querySelector('[data-hm-reset]');

		/** Il pulsante esiste solo quando c'e' qualcosa da azzerare: lo stato di
		 *  apertura (colore di copertina preselezionato, nessuna taglia) non lo e'. */
		function aggiornaReset() {
			if (!reset) return;
			reset.hidden = (!scelta.colore || scelta.colore === PRESELEZIONE) && !scelta.taglia;
		}

		if (reset) {
			reset.addEventListener('click', function () {
				// si torna allo stato di apertura, che dal 21/09/2026 ha gia' il
				// colore di copertina premuto
				scelta.colore = PRESELEZIONE;
				scelta.taglia = '';
				setSelect(selColore, scelta.colore);
				setSelect(selTaglia, '');
				annunciaColore(scelta.colore);
				aggiornaImmagine(null);   // torna alla foto di apertura
				render();
				aggiornaSoldout();
				aggiornaReset();
				aggiornaUrl();
			});
		}

		swatches.forEach(function (b) {
			b.addEventListener('click', function () {
				if (b.disabled) return;
				scelta.colore = b.dataset.hmSwatch;
				// se la taglia scelta non ESISTE in questo colore, la si lascia
				// cadere (esiste, non disponibile: una combinazione esaurita
				// deve restare selezionata per mostrare il form restock)
				if (scelta.taglia && !esiste(scelta.colore, scelta.taglia)) {
					scelta.taglia = '';
					setSelect(selTaglia, '');
				}
				setSelect(selColore, scelta.colore);
				annunciaColore(scelta.colore);
				aggiornaImmagine(trovaVariante(scelta.colore, scelta.taglia));
				render();
				aggiornaSoldout();
				aggiornaReset();
				aggiornaUrl();
			});
		});

		sizes.forEach(function (b) {
			b.addEventListener('click', function () {
				if (b.disabled) return;
				scelta.taglia = b.dataset.hmSize;
				setSelect(selTaglia, scelta.taglia);
				aggiornaImmagine(trovaVariante(scelta.colore, scelta.taglia));
				render();
				aggiornaSoldout();
				aggiornaReset();
				aggiornaUrl();
			});
		});

		// ── La taglia consigliata dal size finder del dialog ─────────────────
		//
		// Il finder (hm-sizefinder.js) annuncia la sua taglia con un evento e
		// aspetta un esito: nessuno dei due file chiama l'altro. Qui si cerca il
		// bottone taglia che corrisponde e lo si CLICCA, cosi' passano scelta,
		// render, soldout e URL esattamente come per un tap del cliente.
		//
		// Le taglie del catalogo sono termini pa_taglia numerici (38–58) o a
		// lettere (XS–XXL): il consiglio porta entrambe (IT e internazionale).
		// Prima si prova la IT, poi la lettera, confrontando etichetta e slug.
		document.addEventListener('hm:taglia-consigliata', function (e) {
			var d = (e && e.detail) || {};

			function cerca(valore) {
				var v = String(valore || '').trim().toLowerCase();
				if (!v) return null;
				return sizes.filter(function (b) {
					return b.textContent.trim().toLowerCase() === v || String(b.dataset.hmSize).toLowerCase() === v;
				})[0] || null;
			}

			var bottone = cerca(d.it) || cerca(d.taglia);
			var esito = { it: d.it, taglia: d.taglia };

			if (!bottone || bottone.disabled) {
				// la taglia non esiste per questo capo (o per il colore scelto)
				esito.esito = 'non_disponibile';
				document.dispatchEvent(new CustomEvent('hm:taglia-consigliata-esito', { detail: esito }));
				return;
			}

			// esistente ma esaurita: si seleziona lo stesso, e compare il form "avvisami"
			bottone.click();

			var dlg = document.querySelector('[data-hm-sizeguide]');
			if (dlg && dlg.open) dlg.close();
			bottone.focus();

			esito.esito = 'selezionata';
			document.dispatchEvent(new CustomEvent('hm:taglia-consigliata-esito', { detail: esito }));
		});

		// Lo stato iniziale viene dall'URL, se c'e'. Il PHP ha gia' aperto la
		// galleria sullo stesso colore (hm_gallery_colore_default), quindi qui
		// non c'e' niente da far sfumare: si allineano i select nativi e la UI.
		scelta.colore = daUrl(PARAM.colore, swatches, 'hmSwatch');
		scelta.taglia = daUrl(PARAM.taglia, sizes,    'hmSize');

		// L'URL nomina uno dei parametri? Solo allora si riscrive (pulito, o
		// ripulito da uno slug che non esiste). Senza parametri l'indirizzo non
		// si tocca: la preselezione qui sotto non e' una scelta del cliente.
		var urlParla = ['colore', 'taglia'].some(function (k) {
			var q = new URLSearchParams(window.location.search);
			return q.has(PARAM[k].pulito) || q.has(PARAM[k].woo);
		});

		// La preselezione: il colore di copertina, se e' uno swatch della
		// scheda (esaurito o no: la scheda dice "esaurito" e si cambia colore,
		// come dopo un click). Un ?colore= valido nell'URL vince.
		var PRESELEZIONE = swatches.some(function (b) { return b.dataset.hmSwatch === COLORE_COPERTINA; }) ? COLORE_COPERTINA : '';
		if (!scelta.colore && PRESELEZIONE) {
			scelta.colore = PRESELEZIONE;
		}

		if (scelta.colore || scelta.taglia) {
			// una taglia che in quel colore non esiste proprio si lascia cadere
			if (scelta.colore && scelta.taglia && !esiste(scelta.colore, scelta.taglia)) {
				scelta.taglia = '';
			}
			setSelect(selColore, scelta.colore);
			setSelect(selTaglia, scelta.taglia);
			annunciaColore(scelta.colore);
			aggiornaImmagine(trovaVariante(scelta.colore, scelta.taglia));
		}

		// Con un parametro nell'URL si riscrive SEMPRE, anche quando non si e'
		// applicato niente: uno slug inventato, un colore tolto dal catalogo,
		// lascerebbero nell'indirizzo una scelta che la pagina non ha fatto.
		// Senza parametri si avvisa soltanto chi costruisce link (wishlist),
		// cosi' portano gia' il colore di apertura.
		if (urlParla) aggiornaUrl();
		else          annunciaVariante();

		render();
		aggiornaSoldout();
		aggiornaReset();
	}

	function initAccordion(root) {
		var triggers = Array.prototype.slice.call(root.querySelectorAll('[data-hm-acc-trigger]'));

		function pannello(btn) {
			return document.getElementById(btn.getAttribute('aria-controls'));
		}

		// DA QUI IN POI LO STATO E' LA CLASSE, NON L'ATTRIBUTO.
		//
		// `hidden` non si puo' animare: e' display:none, si spegne e si accende.
		// Lo si toglie una volta sola, adesso, e il pannello passa alla classe
		// .is-open che il CSS sa aprire in 320ms (vedi .hm-acc--js in
		// _single-product.scss).
		//
		// La classe sulla radice arriva PRIMA di togliere `hidden`: e' quella a
		// portarsi dietro display:grid e altezza zero. Nell'ordine inverso i
		// pannelli chiusi lampeggerebbero aperti per un fotogramma.
		//
		// Se questo file non gira, niente di tutto questo succede e i pannelli
		// restano come il PHP li ha stampati: il primo aperto, gli altri chiusi.
		root.classList.add('hm-acc--js');

		triggers.forEach(function (btn) {
			var p = pannello(btn);
			if (!p) return;
			p.classList.toggle('is-open', btn.getAttribute('aria-expanded') === 'true');
			p.hidden = false;
		});

		triggers.forEach(function (btn) {
			btn.addEventListener('click', function () {
				var panel = pannello(btn);
				if (!panel) return;

				var aperto = btn.getAttribute('aria-expanded') === 'true';

				// esclusivo: un pannello alla volta, aprire chiude gli altri
				triggers.forEach(function (altro) {
					var p = pannello(altro);
					if (!p) return;
					altro.setAttribute('aria-expanded', 'false');
					p.classList.remove('is-open');
				});

				btn.setAttribute('aria-expanded', aperto ? 'false' : 'true');
				panel.classList.toggle('is-open', !aperto);
			});
		});
	}

	function init() {
		var pinfo = document.querySelector('[data-hm-pinfo]');
		if (!pinfo) return;

		initVariants(pinfo);

		var acc = pinfo.querySelector('[data-hm-acc]');
		if (acc) initAccordion(acc);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();

/**
 * Guida alle taglie — apertura/chiusura del <dialog> nativo (showModal).
 * Indipendente dalla logica varianti: init separato. Chiusura via bottone,
 * tasto Esc (nativo del <dialog>) e click sul backdrop (area fuori dal panel).
 */
(function () {
	'use strict';

	function initSizeguide() {
		var dlg = document.querySelector('[data-hm-sizeguide]');
		if (!dlg || typeof dlg.showModal !== 'function') return;

		// i trigger possono essere piu' d'uno (riga Taglia + riga vestibilita')
		var openBtns = document.querySelectorAll('[data-hm-sizeguide-open]');
		var closeBtn = dlg.querySelector('[data-hm-sizeguide-close]');

		openBtns.forEach(function (btn) {
			btn.addEventListener('click', function () { dlg.showModal(); });
		});
		if (closeBtn) closeBtn.addEventListener('click', function () { dlg.close(); });

		// click sul backdrop (il <dialog> occupa tutto il viewport, il panel è
		// centrato dentro): un click il cui target è il dialog stesso è fuori dal
		// panel → chiude.
		dlg.addEventListener('click', function (e) {
			if (e.target === dlg) dlg.close();
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initSizeguide);
	} else {
		initSizeguide();
	}
})();
