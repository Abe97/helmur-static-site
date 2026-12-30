/**
 * Video dell'hero in homepage: si carica DOPO, non al posto dell'immagine.
 *
 * L'IMMAGINE RESTA L'LCP. Nell'HTML c'è un <img> vero, eager e
 * fetchpriority="high", con srcset: è quella che il browser dipinge e che
 * misura Core Web Vitals. Il <video> nasce senza `src` — `preload="none"` non
 * basta, Safari scarica lo stesso qualche byte di manifest — e la sorgente
 * gliela mette questo script solo quando l'immagine ha già finito. Un video da
 * 4 MB che parte insieme all'hero si porta via la banda proprio nell'istante
 * in cui serve all'LCP: è il modo più comune di rovinare un hero bello.
 *
 * QUANDO NON SI CARICA AFFATTO
 *   - `prefers-reduced-motion: reduce` — chi lo imposta ha un motivo, spesso
 *     medico. Resta l'immagine, che non è un ripiego: è la stessa inquadratura.
 *   - `saveData` attivo, o connessione 2g/slow-2g — 4 MB su una rete così sono
 *     minuti, e l'utente ha già detto che non li vuole spendere.
 * *
 * L'immagine NON viene rimossa quando il video parte: ci resta sotto. Così il
 * primo fotogramma non è mai nero, e se il video si rompe a metà — rete che
 * cade, codec non supportato — sotto c'è sempre qualcosa da guardare.
 *
 * Niente `poster`: il poster scaricherebbe una seconda copia della stessa
 * immagine che sta già nell'<img>.
 *
 * NIENTE CSS SU MISURA. Il video si veste con le utility Bootstrap direttamente
 * nel markup LiveCanvas (`position-absolute top-0 start-0 w-100 h-100
 * object-fit-cover`), e la dissolvenza è la coppia `.fade` / `.show` di
 * Bootstrap: questo script aggiunge `show`, il resto lo fa il framework — che
 * fra l'altro annulla da solo la transizione con prefers-reduced-motion.
 */
(function () {
	'use strict';

	var video = document.querySelector('[data-hm-hero-video]');
	if (!video) return;

	var wrap = video.parentNode;
	var src  = video.getAttribute('data-src');
	if (!src) return;

	// ── Chi non lo vuole ────────────────────────────────────────────────────
	if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		return;
	}

	var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
	if (conn) {
		if (conn.saveData) return;
		if (/(^|\b)(slow-2g|2g)$/.test(conn.effectiveType || '')) return;
	}

	var partito = false;

	function avvia() {
		if (partito) return;
		partito = true;

		video.src = src;
		video.load();

		// play() torna una Promise solo dai browser moderni; su rifiuto (policy
		// autoplay, batteria scarica su iOS) non si fa niente di rumoroso:
		// l'immagine sotto è già quello che si deve vedere.
		var p = video.play();
		if (p && typeof p.catch === 'function') p.catch(function () { /* resta l'immagine */ });
	}

	// La classe arriva a riproduzione avviata, non a `canplay`: fra "posso
	// riprodurre" e "il primo fotogramma è sullo schermo" passa abbastanza da
	// vedere un lampo nero se si sfuma prima.
	video.addEventListener('playing', function () {
		video.classList.add('show');
	}, { once: true });

	// ── Quando ─────────────────────────────────────────────────────────────
	//
	// Dopo il `load` della pagina (l'LCP è già stato dipinto e misurato) e poi
	// nel primo momento di calma. requestIdleCallback non c'è su Safari: lì si
	// ripiega su un timeout breve.
	function quandoCalmo(fn) {
		if ('requestIdleCallback' in window) {
			window.requestIdleCallback(fn, { timeout: 2000 });
		} else {
			setTimeout(fn, 200);
		}
	}

	function dopoIlLoad(fn) {
		if (document.readyState === 'complete') fn();
		else window.addEventListener('load', fn, { once: true });
	}

	// L'hero è la prima cosa della home: è in viewport per definizione, e
	// mettere un IntersectionObserver a guardia della PARTENZA aggiungeva un
	// pezzo di macchinario che può solo rompersi (se per qualsiasi ragione la
	// callback non arriva, il video non parte mai). Si parte e basta; l'IO
	// resta sotto, dove serve davvero: mettere in pausa quando si scrolla via.
	dopoIlLoad(function () {
		quandoCalmo(avvia);
	});

	// ── Mentre gira ────────────────────────────────────────────────────────
	//
	// Fuori dallo schermo si mette in pausa: un video in loop che continua a
	// decodificare dietro tre schermate di catalogo scalda il telefono e
	// consuma batteria per niente. `muted` + `playsinline` restano nell'HTML,
	// sono la condizione perché l'autoplay sia permesso.
	if ('IntersectionObserver' in window) {
		new IntersectionObserver(function (voci) {
			voci.forEach(function (v) {
				if (!partito) return;
				if (v.isIntersecting) {
					var p = video.play();
					if (p && typeof p.catch === 'function') p.catch(function () {});
				} else if (!video.paused) {
					video.pause();
				}
			});
		}, { threshold: 0 }).observe(wrap);
	}

	// Scheda in secondo piano: stessa ragione.
	document.addEventListener('visibilitychange', function () {
		if (!partito) return;
		if (document.hidden) {
			video.pause();
		} else if (video.getBoundingClientRect().bottom > 0) {
			var p = video.play();
			if (p && typeof p.catch === 'function') p.catch(function () {});
		}
	});
})();
