/**
 * ns-swiper — init generica degli slider Swiper da data-attributes.
 *
 * Componente riusabile di agenzia: TUTTA la configurazione vive nell'HTML
 * (editabile da LiveCanvas), niente PHP. Contratto sul wrapper .swiper.ns-swiper:
 *
 *   data-slides      slidesPerView mobile (float, default 1)
 *   data-slides-md   slidesPerView da 768px
 *   data-slides-lg   slidesPerView da 1200px
 *   data-gap         spaceBetween px (default 24)
 *   data-loop        "true"/"false" (default false)
 *   data-rewind      "true"/"false" (default false) — alla fine torna in testa
 *                    SENZA duplicare le slide: e' l'opzione giusta quando gli
 *                    elementi sono pochi (vedi sotto)
 *   data-autoplay    "true"/"false" (default false)
 *   data-delay       delay autoplay ms (default 4000)
 *   data-speed       velocita' transizione ms (default 600)
 *   data-effect      "slide"/"fade" (default slide)
 *   data-centered    "true"/"false" (default false)
 *   data-free-mode   "true"/"false" (default false — logo marquee)
 *   data-mousewheel  "false" per spegnere lo scorrimento col trackpad
 *                    (default: acceso, solo sull'asse dello slider)
 *
 * Moduli condizionali — si inizializzano SOLO se l'elemento esiste nel wrapper:
 *   .swiper-button-prev/.swiper-button-next  → navigation
 *   .swiper-pagination                       → pagination (bullet cliccabili)
 *   .ns-swiper-progress > .ns-swiper-progress-fill → progress-line 2px
 *
 * Scope opzionale: se un antenato del .ns-swiper porta l'attributo
 * data-ns-scope, i tre controlli qui sopra vengono cercati DENTRO QUELLO
 * SCOPE (non dentro lo swiper): servono per posizionarli fuori dal box
 * overflow:hidden, es. frecce sopra il carosello e progress sotto.
 * I controlli interni allo swiper hanno comunque la precedenza sullo scope.
 *
 * prefers-reduced-motion: reduce → autoplay spento (lo swipe resta: e' azione
 * dell'utente). Nell'editor LC gli script non girano: le slide restano impilate
 * (stile in _ns-swiper.scss) — comportamento desiderato, non un bug.
 */
(function () {
	'use strict';

	function toBool(v) { return v === 'true' || v === '1'; }

	function initOne(el) {
		if (el.dataset.nsInit === '1' || typeof Swiper === 'undefined') return;

		var d = el.dataset;
		var effect   = d.effect === 'fade' ? 'fade' : 'slide';
		var slides   = parseFloat(d.slides) || 1;
		var slidesMd = parseFloat(d.slidesMd) || 0;
		var slidesLg = parseFloat(d.slidesLg) || 0;

		// Col fade Swiper sovrappone le slide se slidesPerView > 1:
		// si forza 1 su tutti i breakpoint, alla radice e non nei blocchi.
		if (effect === 'fade') { slides = 1; slidesMd = 0; slidesLg = 0; }

		var reduce = window.matchMedia &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		// Controlli: di norma dentro el; con un antenato [data-ns-scope] la
		// ricerca si allarga allo scope, cosi' frecce e progress possono stare
		// FUORI dal box overflow:hidden dello swiper (layout Helmur: nav sopra
		// il carosello, progress sotto). Lo scope delimita anche la ricerca
		// quando piu' caroselli convivono vicini.
		var scope = el.closest('[data-ns-scope]') || el;
		// Precedenza ai controlli INTERNI allo swiper: un blocco autonomo
		// annidato per sbaglio dentro uno scope Helmur usa i SUOI controlli,
		// senza dirottare quelli dello scope. Lo scope serve solo a chi i
		// controlli li tiene fuori dal box (nav sopra, progress sotto).
		var prev = el.querySelector('.swiper-button-prev') || scope.querySelector('.swiper-button-prev');
		var next = el.querySelector('.swiper-button-next') || scope.querySelector('.swiper-button-next');
		var pag  = el.querySelector('.swiper-pagination')  || scope.querySelector('.swiper-pagination');
		var fill = el.querySelector('.ns-swiper-progress-fill') || scope.querySelector('.ns-swiper-progress-fill');

		// Progress-line: la barra parte larga quanto la porzione visibile e
		// cresce fino al 100% in sync con lo scorrimento (formula dei mockup):
		//   width = (visible + p * (1 - visible)) * 100
		function updateProgress(s) {
			if (!fill) return;
			if (s.isLocked) { fill.style.width = '100%'; return; }
			var perView = s.params.slidesPerView;
			if (perView === 'auto' || !perView) perView = 1;
			var visible = Math.min(1, perView / s.slides.length);
			var p = Math.min(1, Math.max(0, s.progress));
			fill.style.width = ((visible + p * (1 - visible)) * 100) + '%';
		}

		var config = {
			slidesPerView: slides,
			spaceBetween: parseInt(d.gap || '24', 10),
			speed: parseInt(d.speed || '600', 10),
			loop: toBool(d.loop),
			effect: effect,
			centeredSlides: toBool(d.centered),
			watchOverflow: true
		};

		// ⚠ `loop` e `rewind` non convivono: se c'e' loop, Swiper ignora rewind.
		//
		//   Con POCHE slide il loop non e' la scelta giusta. Per far girare il
		//   nastro Swiper duplica le slide, e gliene servono almeno il doppio
		//   di quante ne mostra: le quattro categorie della home con 2,3 per
		//   vista ne producono UNA sola duplicata, e al momento di ripartire si
		//   vede il buco. `rewind` invece torna in testa senza duplicare
		//   niente — un salto netto invece di un vuoto.
		if (toBool(d.rewind) && !toBool(d.loop)) config.rewind = true;

		if (effect === 'fade') config.fadeEffect = { crossFade: true };
		if (toBool(d.freeMode)) config.freeMode = { enabled: true, momentumRatio: 0.6 };

		// Scorrimento col trackpad: due dita in orizzontale muovono il carosello.
		//
		// `forceToAxis` è la chiave, ed è il motivo per cui questo si può
		// accendere ovunque senza pensarci: Swiper ascolta SOLO i gesti
		// sull'asse dello slider. Un gesto verticale — cioè lo scroll normale
		// della pagina — non viene toccato, e la pagina non resta mai
		// "incastrata" dentro un carosello mentre si scorre.
		//
		// `releaseOnEdges`: arrivato in fondo, la ruota torna alla pagina,
		// invece di inghiottire il gesto su uno slider che non può più muoversi.
		//
		// `thresholdDelta`: i trackpad mandano una raffica di eventi piccoli;
		// senza una soglia lo slider parte al primo sfioramento.
		//
		// Si spegne con data-mousewheel="false" su un singolo slider.
		if (d.mousewheel !== 'false') {
			config.mousewheel = {
				forceToAxis: true,
				releaseOnEdges: true,
				thresholdDelta: 6
			};
		}

		if (toBool(d.autoplay) && !reduce) {
			config.autoplay = {
				delay: parseInt(d.delay || '4000', 10),
				// chi ha appena scorreso a mano non deve vedersi portare via la
				// slide: l'autoplay riprende, ma dopo il suo gesto
				disableOnInteraction: false,
				// fermo mentre il mouse è sopra: se uno sta guardando una card,
				// spostargliela sotto gli occhi è il modo più veloce di fargli
				// perdere quello che stava leggendo
				pauseOnMouseEnter: true
			};
		}

		if (slidesMd || slidesLg) {
			config.breakpoints = {};
			if (slidesMd) config.breakpoints[768]  = { slidesPerView: slidesMd };
			if (slidesLg) config.breakpoints[1200] = { slidesPerView: slidesLg };
		}

		if (prev && next) config.navigation = { prevEl: prev, nextEl: next };
		if (pag) config.pagination = { el: pag, clickable: true };
		if (fill) {
			config.on = {
				setTranslate: updateProgress,
				init: updateProgress,
				resize: updateProgress,
				breakpoint: updateProgress
			};
		}

		var swiper = new Swiper(el, config);
		el.dataset.nsInit = '1';

		// Autoplay fermo quando il carosello non è sullo schermo.
		//
		// Swiper il timer lo tiene acceso comunque: su una home lunga un
		// carosello a metà pagina continuerebbe a far scorrere slide che
		// nessuno guarda, per tutta la sessione — lavoro di layout e di
		// composizione a vuoto, e batteria sul telefono. Qui gira solo mentre
		// è in vista.
		if (config.autoplay && swiper.autoplay && 'IntersectionObserver' in window) {
			new IntersectionObserver(function (voci) {
				voci.forEach(function (v) {
					if (v.isIntersecting) swiper.autoplay.start();
					else swiper.autoplay.stop();
				});
			}, { threshold: 0 }).observe(el);
		}
	}

	function initAll() {
		document.querySelectorAll('.ns-swiper').forEach(initOne);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initAll);
	} else {
		initAll();
	}

	// Re-init per contenuti iniettati dopo il load (live-refresh, futuri usi)
	window.nsSwiperInit = initAll;
})();
