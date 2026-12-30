/**
 * Galleria scheda prodotto — un solo markup, due nature.
 *
 * Sotto lg le celle del mosaico (che sono anche .swiper-slide) diventano un
 * carosello Swiper con peek dell'immagine successiva (1.15) e progress-line;
 * da lg lo slider viene DISTRUTTO (destroy con pulizia degli stili inline) e
 * il grid CSS sul .swiper-wrapper riprende il mosaico. Niente immagini
 * duplicate: stesse celle, stesso DOM.
 *
 * La progress-line usa la stessa formula di ns-swiper.js (la barra parte
 * larga quanto la porzione visibile e cresce fino al 100%).
 */
(function () {
	'use strict';

	var DESKTOP = window.matchMedia('(min-width: 992px)');

	function init() {
		var el = document.querySelector('[data-hm-gallery]');
		if (!el || typeof Swiper === 'undefined') return;

		var wrap = el.closest('[data-hm-gallery-wrap]') || el.parentElement;

		// Il colore su cui il PHP ha gia' aperto la galleria (vedi
		// hm_gallery_colore_default in inc/single-product-render.php). Da qui in
		// avanti e' lo STATO DI RIPOSO: "nessun colore scelto" non vuol piu' dire
		// "tutte le foto", vuol dire questo. Altrimenti azzerando la selezione la
		// scheda si riaprirebbe a ventiquattro scatti, che e' proprio la cosa da
		// cui il filtro all'apertura ci ha tolti.
		var COLORE_RIPOSO = (wrap && wrap.getAttribute('data-hm-colore-default')) || '';

		var fill = wrap ? wrap.querySelector('.ns-swiper-progress-fill') : null;
		var slider = null;

		function updateProgress(s) {
			if (!fill) return;
			if (s.isLocked) { fill.style.width = '100%'; return; }
			var perView = s.params.slidesPerView;
			if (perView === 'auto' || !perView) perView = 1;
			// s.slides conta TUTTE le celle nel DOM, comprese quelle che il
			// filtro colore ha messo a display:none. Dopo un filtro la barra
			// diceva 4% (1.15/24) su un carosello che di slide ne aveva quattro.
			// slidesSizesGrid ha una voce per ogni slide che Swiper misura
			// davvero, cioe' solo quelle visibili: e' quello il conto giusto.
			var quante = (s.slidesSizesGrid && s.slidesSizesGrid.length) || s.slides.length;
			var visible = Math.min(1, perView / quante);
			var p = Math.min(1, Math.max(0, s.progress));
			fill.style.width = ((visible + p * (1 - visible)) * 100) + '%';
		}

		/**
		 * La galleria si prende in carico la visibilita' delle sue celle.
		 *
		 * IL BUG CHE QUESTA FUNZIONE CHIUDE, E PERCHE' NON BASTAVA IL FILTRO.
		 *
		 * Il motion system (_motion.scss + hm-motion.js) tiene
		 * `.hm-gallery__cell:not(:first-child)` a opacity 0 come stato
		 * anti-FOUC, in attesa che il reveal le scopra. Il ragionamento vale
		 * per una colonna che scorre: la cella entra dal basso, interseca il
		 * viewport, si rivela.
		 *
		 * Sotto lg pero' la galleria e' un CAROSELLO: le celle dalla seconda in
		 * poi stanno fuori schermo DI LATO, non sotto la piega. Non
		 * interseccheranno mai niente, quindi non si rivelano mai. E gli inline
		 * con cui GSAP le rivelerebbe al load non sopravvivono: Swiper, quando
		 * si distrugge con cleanStyles, fa removeAttribute('style') su ogni
		 * slide e se li porta via tutti.
		 *
		 * Risultato: su mobile si vedeva solo la prima foto — l'unica esente
		 * dalla regola — e le altre erano riquadri trasparenti. Il peek a fianco
		 * sembrava un fondo grigio. Il filtro colore non causava niente: si
		 * limitava a nascondere la prima cella, e a quel punto restavano solo
		 * celle mai rivelate, cioe' il vuoto.
		 *
		 * Da qui in avanti la visibilita' delle celle e' affare di questo file.
		 * Si toglie anche l'eventuale inline lasciato a meta' da GSAP: la classe
		 * e' CSS e da sola non batterebbe uno style attribute.
		 */
		function prendiInCarico() {
			if (el.classList.contains('is-pronta')) return;
			el.classList.add('is-pronta');
			celle.forEach(function (c) {
				c.style.removeProperty('opacity');
				c.style.removeProperty('visibility');
				c.style.removeProperty('transform');
			});
		}

		function crea() {
			if (slider) return;
			// Prima di montare lo slider: appena la galleria e' un carosello il
			// reveal allo scroll non ha piu' senso per le sue celle.
			prendiInCarico();

			slider = new Swiper(el, {
				slidesPerView: 1.15,
				spaceBetween: 12,
				speed: 600,
				watchOverflow: true,
				// Pinch-to-zoom dentro la slide. Il doppio tap (toggle) qui e'
				// SPENTO: dal 21/09/2026 un tap sulla foto apre la modale a
				// schermo intero, e un doppio tap sarebbe anche due tap — la
				// modale si aprirebbe a meta' zoom. Il doppio tap vive dentro la
				// modale, dove non c'e' nient'altro da aprire. Finche' la foto e'
				// ingrandita il modulo blocca lo swipe da solo; tornati a 1x si
				// scorre di nuovo — per questo allowTouchMove non va toccato.
				zoom: {
					maxRatio: 3,
					minRatio: 1,
					toggle: false
				},
				on: {
					setTranslate: updateProgress,
					init: updateProgress,
					resize: updateProgress,
					// Una foto lasciata ingrandita non deve esserlo ancora quando
					// ci si torna: si esce dallo zoom appena si cambia slide.
					slideChange: function (s) {
						if (s.zoom && s.zoom.scale !== 1) s.zoom.out();
					},
					// il primo pizzico spegne il segnale: ha capito
					zoomChange: function (s, scale) {
						if (scale > 1) hintSpegni();
					}
				}
			});
		}

		function distruggi() {
			if (!slider) return;
			slider.destroy(true, true);   // true, true = via l'istanza E gli stili inline
			slider = null;
		}

		function applica(mq) {
			if (mq.matches) distruggi();
			else crea();
		}

		// ── Filtro per colore ────────────────────────────────────────────────
		//
		// Le celle escono dal PHP con data-hm-colore. Al cambio colore restano
		// solo le foto di quel capo: mostrare ventiquattro scatti di sei colori
		// mentre se ne e' scelto uno e' esattamente quello che il cliente non
		// ha chiesto.
		//
		// La regola, in ordine: il colore chiesto, se ha scatti propri;
		// altrimenti il colore di riposo che il PHP ha gia' applicato al primo
		// render (COLORE_RIPOSO, sotto — vedi hm_gallery_colore_default in
		// inc/single-product-render.php); altrimenti la galleria intera. Due
		// fallback, non uno: il primo e' lo stato con cui la galleria e' nata,
		// il secondo e' per un colore — chiesto o di riposo — che di scatti
		// suoi non ne ha.

		var celle  = Array.prototype.slice.call(el.querySelectorAll('.hm-gallery__cell'));
		var badge  = el.querySelector('.hm-gallery__badge');
		var LENTO  = window.matchMedia('(prefers-reduced-motion: reduce)');
		var USCITA = 320;   // quanto dura l'uscita, e quindi quando si cambia il contenuto

		/**
		 * Intera o a meta'.
		 *
		 * DUPLICA hm_gallery_is_half() in inc/single-product-render.php, e deve
		 * restare identica: il PHP disegna il mosaico sulle celle totali, qui si
		 * ridisegna su quelle rimaste. Con quattro foto per colore il risultato
		 * coincide, ma basta un colore con tre o cinque scatti perche' una cella
		 * a meta' resti spaiata e il mosaico si sfasci.
		 */
		function meta(index, total) {
			var pos = index % 4;
			if (pos !== 1 && pos !== 2) return false;
			var compagna = (pos === 1) ? index + 1 : index - 1;
			return compagna < total;
		}

		function ridisegnaMosaico(visibili) {
			visibili.forEach(function (cella, i) {
				var half = meta(i, visibili.length);
				cella.classList.toggle('hm-gallery__cell--half', half);
				cella.classList.toggle('hm-gallery__cell--full', !half);
			});

			// Il badge appartiene al PRODOTTO, non alla foto: segue la prima
			// cella rimasta, altrimenti sparirebbe ogni volta che il colore
			// della featured non e' quello scelto.
			if (badge && visibili.length && badge.parentElement !== visibili[0]) {
				visibili[0].appendChild(badge);
			}
		}

		/** Sotto lg lo Swiper va rifatto: con slide nascoste le posizioni e la
		 *  progress-line mentirebbero. Su quattro slide costa niente. */
		function rifaiSwiper() {
			if (DESKTOP.matches) return;
			distruggi();
			crea();
		}

		/**
		 * Le foto di queste celle, scaricate e decodificate.
		 *
		 * IL PUNTO PIU' IMPORTANTE DI TUTTO IL FILTRO.
		 *
		 * All'apertura della scheda una sola immagine su ventiquattro e'
		 * caricata: le altre hanno loading="lazy" e stanno sotto la piega, quindi
		 * il browser non le ha mai chieste. Filtrando, le celle di quel colore
		 * entravano VUOTE — fondo grigio, e la foto che compariva di colpo un
		 * istante dopo. Nessuna transizione puo' essere fluida se al momento di
		 * mostrarla il contenuto non c'e' ancora.
		 *
		 * Si toglie il lazy (fa partire il download anche a cella nascosta) e si
		 * aspetta decode(): non basta che il file sia arrivato, deve essere
		 * pronto a dipingere, altrimenti il primo fotogramma salta lo stesso.
		 *
		 * L'attesa ha un tetto: su una connessione lenta si preferisce
		 * un'immagine che arriva tardi a una galleria che resta bloccata.
		 */
		function precarica(gruppo, tettoMs) {
			var attese = gruppo.map(function (c) {
				var img = c.querySelector('img');
				if (!img) return Promise.resolve();

				img.loading = 'eager';
				img.removeAttribute('loading');

				if (img.complete && img.naturalWidth > 0) {
					return Promise.resolve();
				}
				if (img.decode) {
					return img.decode().catch(function () {});
				}
				return new Promise(function (ok) {
					img.addEventListener('load', ok, { once: true });
					img.addEventListener('error', ok, { once: true });
				});
			});

			return Promise.race([
				Promise.all(attese),
				new Promise(function (ok) { setTimeout(ok, tettoMs); })
			]);
		}

		/**
		 * Le foto di un colore, chieste in anticipo.
		 *
		 * Si chiama al passaggio del mouse sullo swatch: quando poi arriva il
		 * click il download e' gia' in corso, e spesso finito. Costa nulla e
		 * cambia tutto sul primo cambio colore, che e' quello che si nota.
		 */
		function scalda(slug) {
			precarica(daMostrare(slug), 0);
		}

		function daMostrare(slug) {
			// Lo stato di riposo non e' piu' la galleria intera: e' il colore su
			// cui il PHP l'ha aperta (vedi COLORE_RIPOSO sopra). Resta intera solo
			// dove ne' il colore chiesto ne' quello di riposo hanno scatti propri.
			if (!slug) slug = COLORE_RIPOSO;
			if (!slug) return celle;

			// Le celle che appartengono DAVVERO al colore chiesto. Se sono zero, e'
			// un colore senza scatti propri: si ripiega sulla galleria intera, non
			// su una galleria vuota — e non basta guardare se "suoi" (sotto) non e'
			// vuoto, perche' potrebbe contenere solo foto SENZA colore: quelle non
			// contano come uno scatto proprio del colore chiesto.
			var proprie = celle.filter(function (c) {
				var v = c.getAttribute('data-hm-colore');
				return v && v.split(/\s+/).indexOf(slug) !== -1;
			});
			if (!proprie.length) return celle;

			// Le foto del colore scelto, PIU' quelle senza data-hm-colore: una foto
			// generica (un dettaglio del tessuto, un'ambientazione) non appartiene a
			// nessuna variazione, quindi appartiene al CAPO e non a un colore — resta
			// visibile qualunque colore sia scelto. Stessa regola di $si_vede in
			// inc/single-product-render.php.
			var suoi = celle.filter(function (c) {
				var v = c.getAttribute('data-hm-colore');
				return !v || v.split(/\s+/).indexOf(slug) !== -1;
			});

			return suoi;
		}

		function applicaFiltro(visibili) {
			// Anche da lg: il filtro puo' lasciare in campo celle che il reveal
			// non aveva ancora scoperto, e le mostrerebbe trasparenti.
			prendiInCarico();
			celle.forEach(function (c) {
				c.classList.toggle('is-nascosta', visibili.indexOf(c) === -1);
			});
			ridisegnaMosaico(visibili);
			rifaiSwiper();
		}

		var inCorso = null;

		/**
		 * ─────────────────────────────────────────────────────────────────────
		 * SI ANIMA IL CONTENITORE, NON LE CELLE.
		 *
		 * La prima versione animava ogni cella per conto suo, sfalsate di qualche
		 * decina di millisecondi. Sembrava piu' ricco e non lo era: ogni cella
		 * che entra chiede al browser tre cose insieme — un layout nuovo (si
		 * sposta di migliaia di pixel), il primo paint di un'immagine grande, e
		 * la composizione per animare opacity e transform. Moltiplicato per
		 * cinque, sfasato nel tempo, subito dopo che il documento si e'
		 * accorciato di tredicimila pixel. Il risultato era irregolare a ogni
		 * cambio colore.
		 *
		 * Qui si muove UN elemento solo: la galleria intera sfuma scendendo, il
		 * contenuto cambia mentre nessuno lo vede, e la galleria rientra dal
		 * basso. Un layer, una transizione, niente da sincronizzare. Non e' una
		 * semplificazione dell'effetto: e' l'effetto che si vede davvero.
		 *
		 * Da qui e' sparita anche la logica che nascondeva in anticipo le celle
		 * sotto la piega: serviva a difendere l'animazione dal reflow, e adesso
		 * il reflow avviene mentre la galleria e' gia' trasparente.
		 */
		function filtra(slug) {
			var visibili = daMostrare(slug);
			var attuali  = celle.filter(function (c) { return !c.classList.contains('is-nascosta'); });

			// gia' cosi': non si anima niente per niente
			if (attuali.length === visibili.length && attuali.every(function (c, i) { return c === visibili[i]; })) {
				return;
			}

			if (LENTO.matches) {
				applicaFiltro(visibili);
				return;
			}

			clearTimeout(inCorso);

			// Le foto del colore scelto partono SUBITO, in parallelo all'uscita:
			// i millisecondi della dissolvenza sono tempo utile, non tempo perso.
			// Senza, le celle rientrerebbero vuote e la foto comparirebbe di
			// colpo un istante dopo — che e' il modo piu' sicuro di rendere a
			// scatti qualunque transizione.
			var pronte = precarica(visibili, 1200);

			el.classList.add('is-filtrando');
			el.classList.add('is-fuori');

			inCorso = setTimeout(function () {
				pronte.then(function () {
					applicaFiltro(visibili);

					// Il contenuto e' cambiato mentre era invisibile. La lettura
					// forzata del layout fa registrare al browser lo stato di
					// partenza; senza, i due stati verrebbero accorpati e la
					// risalita non partirebbe. E' una lettura sincrona e non un
					// requestAnimationFrame di proposito: i rAF non girano se la
					// pagina non e' visibile, e chi cambiasse scheda a meta'
					// cambio colore troverebbe al ritorno una galleria
					// trasparente, ferma li' per sempre.
					void el.offsetHeight;

					el.classList.remove('is-fuori');

					setTimeout(function () {
						el.classList.remove('is-filtrando');
					}, USCITA + 120);
				});
			}, USCITA);
		}

		document.addEventListener('hm:colore', function (e) {
			filtra((e.detail && e.detail.colore) || '');
		});

		// Chiedere le foto gia' al passaggio del mouse (o al focus da tastiera):
		// quando arriva il click il download e' in corso da qualche centinaio di
		// millisecondi, che sul primo cambio colore e' la differenza fra una
		// dissolvenza e uno scatto. Si legge il markup degli swatch, senza
		// passare da hm-variants.js: i due file restano estranei.
		var scaldati = {};

		function anticipa(e) {
			var b = e.target.closest ? e.target.closest('[data-hm-swatch]') : null;
			if (!b) return;
			var slug = b.dataset.hmSwatch;
			if (!slug || scaldati[slug]) return;
			scaldati[slug] = true;
			scalda(slug);
		}

		document.addEventListener('mouseover', anticipa, { passive: true });
		document.addEventListener('focusin', anticipa);

		// ── Il segnale dello zoom ────────────────────────────────────────────
		//
		// Un'etichetta in alto a destra della galleria (markup in
		// inc/single-product-render.php): "pizzica" dove c'e' il tocco,
		// "clicca" dove c'e' il mouse. Si spegne al primo zoom o alla prima
		// apertura della modale, e resta spenta per la sessione: chi ha capito
		// non va avvisato a ogni scheda.

		var CFG    = window.hmGalleryCfg && window.hmGalleryCfg.labels ? window.hmGalleryCfg.labels : {};
		var TOCCO  = window.matchMedia('(hover: none), (pointer: coarse)').matches;
		var hint   = wrap ? wrap.querySelector('[data-hm-gallery-hint]') : null;
		var HINT_KEY = 'hm_zoom_hint';

		function hintVisto() {
			try { return window.sessionStorage.getItem(HINT_KEY) === '1'; } catch (e) { return false; }
		}

		function hintSpegni() {
			if (hint) hint.hidden = true;
			try { window.sessionStorage.setItem(HINT_KEY, '1'); } catch (e) { /* storage negato: pazienza */ }
		}

		if (hint && !hintVisto()) {
			var testo = hint.querySelector('[data-hm-gallery-hint-text]');
			if (testo) testo.textContent = TOCCO ? (CFG.hintTouch || '') : (CFG.hintPointer || '');
			hint.hidden = false;
		}

		// ── La modale a schermo intero ───────────────────────────────────────
		//
		// <dialog> nativo (showModal), stesso meccanismo della guida alle
		// taglie. Le slide si costruiscono a ogni apertura clonando le <img>
		// delle celle visibili (quindi gia' filtrate per colore) piu' quelle dei
		// Dettagli: nessuna seconda copia del markup, e le foto grandi partono
		// solo quando servono. sizes="100vw" fa scegliere al browser il file piu'
		// grande del srcset, che a 3x su un telefono e' quello giusto.

		var dlg      = document.querySelector('[data-hm-lightbox]');
		var box      = null;   // lo Swiper dentro la modale, vivo solo da aperta

		function celleDettagli() {
			return Array.prototype.slice.call(document.querySelectorAll('[data-hm-dettagli-cell]'));
		}

		/** Tutte le celle che la modale mostra, nell'ordine: galleria filtrata, poi dettagli. */
		function celleModale() {
			return celle.filter(function (c) { return !c.classList.contains('is-nascosta'); }).concat(celleDettagli());
		}

		function apri(cella) {
			if (!dlg || typeof dlg.showModal !== 'function' || typeof Swiper === 'undefined') return;

			if (box) chiudi();   // uno stato lasciato a meta' non deve sommarsi

			var lista = celleModale();
			var da    = Math.max(0, lista.indexOf(cella));
			var elSw  = dlg.querySelector('[data-hm-lightbox-swiper]');
			var wr    = elSw.querySelector('.swiper-wrapper');
			var count = dlg.querySelector('[data-hm-lightbox-count]');
			var avviso = dlg.querySelector('[data-hm-lightbox-hint]');

			wr.innerHTML = '';
			lista.forEach(function (c) {
				var img = c.querySelector('img');
				if (!img) return;
				var copia = img.cloneNode(false);
				copia.removeAttribute('loading');
				copia.removeAttribute('fetchpriority');
				copia.removeAttribute('width');
				copia.removeAttribute('height');
				copia.removeAttribute('class');
				copia.setAttribute('sizes', '100vw');
				var slide = document.createElement('div');
				slide.className = 'swiper-slide';
				var zc = document.createElement('div');
				zc.className = 'swiper-zoom-container';
				zc.appendChild(copia);
				slide.appendChild(zc);
				wr.appendChild(slide);
			});

			function contatore(s) {
				if (count) count.textContent = (s.activeIndex + 1) + ' / ' + s.slides.length;
			}

			hintSpegni();
			if (avviso) {
				avviso.textContent = TOCCO ? (CFG.boxTouch || '') : (CFG.boxPointer || '');
				avviso.hidden = false;
			}

			document.documentElement.classList.add('hm-lightbox-open');
			dlg.showModal();

			box = new Swiper(elSw, {
				initialSlide: da,
				slidesPerView: 1,
				spaceBetween: 0,
				speed: 400,
				watchOverflow: true,
				zoom: { maxRatio: 3, minRatio: 1, toggle: true },
				keyboard: { enabled: true },
				navigation: {
					prevEl: dlg.querySelector('[data-hm-lightbox-prev]'),
					nextEl: dlg.querySelector('[data-hm-lightbox-next]')
				},
				on: {
					init: contatore,
					slideChange: function (s) {
						if (s.zoom && s.zoom.scale !== 1) s.zoom.out();
						contatore(s);
					},
					zoomChange: function (s, scale) {
						if (scale > 1 && avviso) avviso.hidden = true;
					}
				}
			});
		}

		/**
		 * Pulizia e chiusura, idempotente.
		 *
		 * NON si affida all'evento `close` del <dialog>: in prova (Chrome 140)
		 * il dialog aperto da apri() cambiava attributo e sparava `toggle`, ma
		 * `close` non arrivava mai — e lo Swiper restava vivo dietro un dialog
		 * chiuso, con la pagina bloccata (html.hm-lightbox-open). Quindi ogni
		 * via d'uscita chiama chiudi() da sola: bottone, sfondo, Esc. L'ascolto
		 * di `close` resta come rete, per una chiusura che non passa di qui.
		 */
		function chiudi() {
			document.documentElement.classList.remove('hm-lightbox-open');
			if (box) { box.destroy(true, true); box = null; }
			var wr = dlg && dlg.querySelector('[data-hm-lightbox-swiper] .swiper-wrapper');
			if (wr) wr.innerHTML = '';
			if (dlg && dlg.open) dlg.close();
		}

		if (dlg) {
			var chiudiBtn = dlg.querySelector('[data-hm-lightbox-close]');
			if (chiudiBtn) chiudiBtn.addEventListener('click', chiudi);
			// click fuori dallo stage (sul dialog stesso) = chiudi, come la guida taglie
			dlg.addEventListener('click', function (e) { if (e.target === dlg) chiudi(); });
			// Esc: il dialog lo chiuderebbe da solo, ma senza passare da chiudi()
			dlg.addEventListener('keydown', function (e) {
				if (e.key === 'Escape') { e.preventDefault(); chiudi(); }
			});
			dlg.addEventListener('cancel', function (e) { e.preventDefault(); chiudi(); });
			dlg.addEventListener('close', chiudi);
		}

		// Il tap/click su una cella. Sotto lg le celle sono slide: dopo un
		// trascinamento Swiper mette allowClick a false, e quel click non e'
		// un'intenzione di aprire. Le celle dei Dettagli hanno il loro swiper
		// (sotto), stessa regola.
		document.addEventListener('click', function (e) {
			var cella = e.target.closest ? e.target.closest('.hm-gallery__cell, [data-hm-dettagli-cell]') : null;
			if (!cella) return;
			var sw = cella.closest('.swiper');
			if (sw && sw.swiper && sw.swiper.allowClick === false) return;
			apri(cella);
		});

		// ── I Dettagli: stesso doppio stato della galleria ───────────────────
		//
		// Da lg griglia CSS (due colonne), sotto un carosello con peek e barra.
		// Nessun filtro colore: i dettagli sono del capo, non di un colore.

		var det = document.querySelector('[data-hm-dettagli-swiper]');
		var detSlider = null;
		var detFill = det ? det.parentElement.querySelector('.hm-dettagli__progress .ns-swiper-progress-fill') : null;

		function detProgress(s) {
			if (!detFill) return;
			if (s.isLocked) { detFill.style.width = '100%'; return; }
			var visible = Math.min(1, s.params.slidesPerView / s.slides.length);
			var p = Math.min(1, Math.max(0, s.progress));
			detFill.style.width = ((visible + p * (1 - visible)) * 100) + '%';
		}

		function detApplica(mq) {
			if (!det) return;
			if (mq.matches) {
				if (detSlider) { detSlider.destroy(true, true); detSlider = null; }
				return;
			}
			if (detSlider) return;
			detSlider = new Swiper(det, {
				slidesPerView: 1.15,
				spaceBetween: 12,
				speed: 600,
				watchOverflow: true,
				zoom: { maxRatio: 3, minRatio: 1, toggle: false },
				on: {
					setTranslate: detProgress,
					init: detProgress,
					resize: detProgress,
					slideChange: function (s) { if (s.zoom && s.zoom.scale !== 1) s.zoom.out(); },
					zoomChange: function (s, scale) { if (scale > 1) hintSpegni(); }
				}
			});
		}

		applica(DESKTOP);
		detApplica(DESKTOP);
		DESKTOP.addEventListener('change', applica);
		DESKTOP.addEventListener('change', detApplica);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
