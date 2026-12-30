/**
 * Card media — "le card respirano" (solo touch, hover: none).
 *
 * Su desktop il crossfade foto1/foto2 e' puro CSS (hover/focus, vedi
 * _product-card.scss). Qui, sui dispositivi touch, le card ATTIVE alternano
 * foto1 <-> foto2 ogni LOOP_MS con lo stesso crossfade, via classe .is-show2.
 *
 * Attivazione:
 * - archivio/griglie: card nella fascia centrale del viewport
 *   (IntersectionObserver, rootMargin -38% sopra e sotto);
 * - caroselli Swiper: slide visibile >= 60% nel container dello slider
 *   (IO con root = .swiper: le istanze ns-swiper non hanno watchSlidesProgress,
 *   e non tocchiamo il componente d'agenzia) E carosello nella fascia
 *   centrale/visibile della pagina (secondo IO). Funziona con N caroselli.
 *
 * Guardie: niente loop senza foto2; niente su prefers-reduced-motion; con
 * document.hidden il tick non cambia foto; il loop riparte SEMPRE da foto1.
 */
(function () {
	'use strict';

	var LOOP_MS = 1250;      // permanenza di ogni foto
	var STAGGER_MS = 0;      // sfasamento opzionale tra card sorelle (0 = sincrone)

	if (!window.matchMedia('(hover: none)').matches) return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	if (!('IntersectionObserver' in window)) return;

	// stato per card: { timer, pre (timeout stagger), slideOk, caroselloOk }
	var stato = new WeakMap();

	function conFoto2(card) {
		return !!card.querySelector('.hm-product-card__img-alt');
	}

	// ritorno a foto1 con dissolvenza breve (classe .is-quiet, vedi SCSS)
	function aFoto1(card) {
		card.classList.add('is-quiet');
		card.classList.remove('is-show2');
		setTimeout(function () { card.classList.remove('is-quiet'); }, 300);
	}

	function accendi(card, indice) {
		var s = stato.get(card);
		if (s.timer || s.pre) return;   // gia' acceso

		// riparte SEMPRE da foto1
		aFoto1(card);

		s.pre = setTimeout(function () {
			s.pre = null;
			s.timer = setInterval(function () {
				if (document.hidden) return;                 // scheda in background
				card.classList.toggle('is-show2');
			}, LOOP_MS);
		}, (indice || 0) * STAGGER_MS);
	}

	function spegni(card) {
		var s = stato.get(card);
		if (s.pre)   { clearTimeout(s.pre);    s.pre = null; }
		if (s.timer) { clearInterval(s.timer); s.timer = null; }
		aFoto1(card);
	}

	// observer della fascia centrale, condiviso: serve anche alle card appese
	// dopo il load ("Carica altri" d'archivio, evento hm:grid-append)
	var ioCentro = null;
	var inGriglia = [];

	function osservaInGriglia(cards) {
		if (!cards.length) return;
		if (!ioCentro) {
			ioCentro = new IntersectionObserver(function (entries) {
				entries.forEach(function (e) {
					if (e.isIntersecting) accendi(e.target, inGriglia.indexOf(e.target));
					else                  spegni(e.target);
				});
			}, { rootMargin: '-38% 0px -38% 0px', threshold: 0 });
		}
		cards.forEach(function (c) {
			inGriglia.push(c);
			ioCentro.observe(c);
		});
	}

	function init() {
		var tutte = Array.prototype.slice.call(document.querySelectorAll('.hm-product-card'))
			.filter(conFoto2);
		if (!tutte.length) return;

		tutte.forEach(function (card) {
			stato.set(card, { timer: null, pre: null, slideOk: false, caroselloOk: false });
		});

		var inSlider = tutte.filter(function (c) { return c.closest('.swiper'); });

		// ── griglie: fascia centrale del viewport ────────────────────────────
		osservaInGriglia(tutte.filter(function (c) { return !c.closest('.swiper'); }));

		// ── caroselli: slide >= 60% visibile E carosello in zona utile ───────
		var caroselli = new Map();   // swiperEl -> card[]
		inSlider.forEach(function (c) {
			var sw = c.closest('.swiper');
			if (!caroselli.has(sw)) caroselli.set(sw, []);
			caroselli.get(sw).push(c);
		});

		caroselli.forEach(function (cards, sw) {

			function valuta(card) {
				var s = stato.get(card);
				if (s.slideOk && s.caroselloOk) accendi(card, cards.indexOf(card));
				else                            spegni(card);
			}

			var ioSlide = new IntersectionObserver(function (entries) {
				entries.forEach(function (e) {
					stato.get(e.target).slideOk = e.isIntersecting;
					valuta(e.target);
				});
			}, { root: sw, threshold: 0.6 });

			cards.forEach(function (c) { ioSlide.observe(c); });

			var ioPagina = new IntersectionObserver(function (entries) {
				var visibile = entries[0].isIntersecting;
				cards.forEach(function (c) {
					stato.get(c).caroselloOk = visibile;
					valuta(c);
				});
			}, { rootMargin: '-25% 0px -25% 0px', threshold: 0 });

			ioPagina.observe(sw);
		});
	}

	// card appese alla griglia dopo il load (hm-loadmore.js). detail = nodi
	// appesi: possono essere card nude o wrapper che le contengono.
	document.addEventListener('hm:grid-append', function (e) {
		var nuovi = (e.detail || []).reduce(function (acc, el) {
			if (el.classList && el.classList.contains('hm-product-card')) acc.push(el);
			else acc.push.apply(acc, Array.prototype.slice.call(el.querySelectorAll ? el.querySelectorAll('.hm-product-card') : []));
			return acc;
		}, []).filter(conFoto2).filter(function (c) { return !stato.has(c); });

		nuovi.forEach(function (card) {
			stato.set(card, { timer: null, pre: null, slideOk: false, caroselloOk: false });
		});
		osservaInGriglia(nuovi.filter(function (c) { return !c.closest('.swiper'); }));
	});

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
