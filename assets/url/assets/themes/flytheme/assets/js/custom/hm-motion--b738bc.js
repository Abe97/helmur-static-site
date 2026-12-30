/**
 * Motion system Helmur (task #19) — sostituisce hm-reveal.js.
 *
 * Due modalità:
 *  - GSAP (front page: gsap + ScrollTrigger enqueued da inc/scripts.php):
 *    pacchetto completo "movimento lento e materico" — hero cinematico,
 *    reveal a maschera dei titoli, banner Apple-style, manifesto a scrub,
 *    micro-coreografie. <html> riceve .hm-gsap: _motion.scss spegne le
 *    transition CSS del fallback e attiva pseudo-elementi (linee, curtain).
 *  - Fallback (GSAP assente): IntersectionObserver + classe .is-revealed,
 *    identico allo storico hm-reveal.js. Vale per tutte le altre pagine.
 *
 * Anti-FOUC: lo stato nascosto sta in _motion.scss sotto .hm-js (classe messa
 * nel <head> prima del paint) — la lista SELECTOR è duplicata lì: TENERLE IN
 * SYNC. Senza JS la pagina è completa e statica.
 * Reduced-motion: tutto visibile e statico, nessun effetto.
 */
(function () {
	'use strict';

	var SELECTOR = [
		'.hm-hero__content',
		'.hm-pcarousel__head',
		'.hm-tiles',
		'.hm-editorial__content',
		'.hm-split__content',
		'.hm-manifesto',
		'.hm-storia__content',
		'.hm-values__item',
		'.hm-newsletter__inner',
		'.hm-collection',
		'.hm-contact-hero',
		'.hm-pinfo',
		'.hm-hubcard',
		// la cella marcata [data-hm-gallery-main] è l'LCP: mai nascosta. Non è
		// detto sia la prima del DOM — la galleria si apre filtrata per colore
		// (inc/single-product-render.php), e il PHP sposta il marcatore sulla
		// prima cella VISIBILE, non sulla prima in assoluto. Selettore duplicato
		// in _motion.scss: TENERLI IN SYNC.
		'.hm-gallery__cell:not([data-hm-gallery-main])'
	].join(',');

	var EASE_OUT = 'power3.out';

	function revealAll(els) {
		for (var i = 0; i < els.length; i++) els[i].classList.add('is-revealed');
	}

	// ── Fallback: IntersectionObserver one-shot (ex hm-reveal.js) ────────────
	function fallback(els) {
		if (!('IntersectionObserver' in window)) { revealAll(els); return; }
		var io = new IntersectionObserver(function (entries) {
			entries.forEach(function (entry) {
				if (entry.isIntersecting) {
					entry.target.classList.add('is-revealed');
					io.unobserve(entry.target);
				}
			});
		}, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
		els.forEach(function (el) { io.observe(el); });
	}

	// ── Split helpers (niente SplitText: wrapping runtime, WPML-safe) ────────
	// Divide il contenuto sugli <br> e avvolge ogni riga in
	// .hm-line > .hm-line__inner (outer overflow:hidden, inner trasla).
	function maskLines(el) {
		if (el.dataset.hmSplit) return el.querySelectorAll('.hm-line__inner');
		var groups = [[]];
		while (el.firstChild) {
			var n = el.firstChild;
			el.removeChild(n);
			if (n.nodeName === 'BR') groups.push([]);
			else groups[groups.length - 1].push(n);
		}
		groups.forEach(function (nodes) {
			if (!nodes.length) return;
			var line = document.createElement('span');
			line.className = 'hm-line';
			var inner = document.createElement('span');
			inner.className = 'hm-line__inner';
			nodes.forEach(function (n) { inner.appendChild(n); });
			line.appendChild(inner);
			el.appendChild(line);
		});
		el.dataset.hmSplit = '1';
		return el.querySelectorAll('.hm-line__inner');
	}

	// Avvolge ogni parola dei nodi testo in <span class="hm-word"> preservando
	// il markup inline (em/strong/a) e gli spazi: l'ordine di lettura resta intatto.
	function splitWords(root) {
		var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
		var textNodes = [];
		while (walker.nextNode()) textNodes.push(walker.currentNode);
		textNodes.forEach(function (node) {
			if (!node.nodeValue || !node.nodeValue.trim()) return;
			var frag = document.createDocumentFragment();
			node.nodeValue.split(/(\s+)/).forEach(function (tok) {
				if (!tok) return;
				if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(tok)); return; }
				var w = document.createElement('span');
				w.className = 'hm-word';
				w.textContent = tok;
				frag.appendChild(w);
			});
			node.parentNode.replaceChild(frag, node);
		});
		return root.querySelectorAll('.hm-word');
	}

	// ScrollTrigger one-shot d'ingresso sezione
	function onEnter(trigger, fn, start) {
		window.ScrollTrigger.create({ trigger: trigger, start: start || 'top 82%', once: true, onEnter: fn });
	}

	// ── Card prodotto: "svelata dal basso" (condivisa da caroselli e griglia) ──
	// Si toccano SOLO clip e transform: le opacity delle img restano a
	// hm-card-media (crossfade prima/seconda foto).
	function prepCard(card) {
		var gsap = window.gsap;
		var media = card.querySelector('.hm-product-card__media');
		var body = card.querySelector('.hm-product-card__body');
		if (media) {
			gsap.set(media, { clipPath: 'inset(100% 0% 0% 0%)' });
			media.querySelectorAll('img').forEach(function (im) {
				im.style.transition = 'none';   // la transition CSS (hover zoom) litigherebbe col tween
			});
			gsap.set(media.querySelectorAll('img'), { scale: 1.08 });
		}
		if (body) gsap.set(body, { autoAlpha: 0 });   // niente y: vedi revealCard
	}

	function revealCard(tl, card, at) {
		var gsap = window.gsap;
		var media = card.querySelector('.hm-product-card__media');
		var body = card.querySelector('.hm-product-card__body');
		if (media) {
			tl.to(media, {
				clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: EASE_OUT,
				clearProps: 'clipPath'
			}, at);
			tl.to(media.querySelectorAll('img'), {
				scale: 1, duration: 1.1, ease: EASE_OUT, clearProps: 'transform',
				onComplete: function () {
					this.targets().forEach(function (im) { im.style.transition = ''; });
				}
			}, at);
		}
		// Il testo entra INSIEME alla foto, non 0.3s dopo. Con lo scarto, per
		// quasi un secondo la card mostrava il proprio titolo mentre la propria
		// immagine era ancora mascherata: su una griglia a quattro colonne il
		// titolo, il prezzo e la categoria sembravano appoggiati sopra la foto
		// della RIGA SOTTO, e l'archivio si leggeva tutto disallineato.
		// Una card e' una cosa sola: o c'e' o non c'e'.
		// Solo dissolvenza, niente y. Un transform sul body ne fa il blocco
		// contenitore dello ::after del link (inset:0, rende cliccabile la card):
		// alto quanto il testo durante il tween, torna alto quanto la card al
		// clearProps. Lighthouse lo contava come layout shift: CLS 0.26 su mobile
		// nell'archivio (audit SEO 22/09/2026).
		if (body) tl.to(body, {
			autoAlpha: 1, duration: 0.6, ease: EASE_OUT, clearProps: 'all'
		}, at);
		// Dichiara di avere finito: e' il segnale che disarma la rete qui sotto.
		// Sta in revealCard e non nei chiamanti perche' ogni card ha il proprio
		// `at` — in un carosello l'ultima finisce anche un secondo dopo la prima.
		tl.call(function () { card.dataset.hmSvelata = '1'; }, null, at + 1.1);
	}

	// ── Rete di sicurezza delle card ─────────────────────────────────────────
	// prepCard() nasconde media e testo con stili INLINE di GSAP, e il reveal e'
	// `once: true`. Tutto il resto del sito si nasconde invece dal CSS sotto
	// .hm-js, che nel peggiore dei casi si limita a non animare: qui no. Se il
	// ticker di GSAP non gira — pagina aperta in una scheda in secondo piano,
	// requestAnimationFrame strozzato dal browser, un refresh di ScrollTrigger
	// capitato nel momento sbagliato — quegli stili inline non vengono mai tolti
	// e il negozio resta VUOTO, senza che nessun errore lo segnali.
	//
	// La rete non passa da GSAP: IntersectionObserver piu' setTimeout, che
	// funzionano anche quando rAF e' fermo. Quando la card entra nel viewport
	// parte il conto alla rovescia; se a fine conto il reveal non e' arrivato in
	// fondo, si scopre la card e basta. L'animazione e' un di piu', il prodotto no.
	var RETE_MS = 3000;   // piu' lunga del reveal piu' lento (cascata del carosello + 1.1)

	function scopriCard(card) {
		if (card.dataset.hmSvelata) return;
		card.dataset.hmSvelata = '1';
		var gsap = window.gsap;
		var media = card.querySelector('.hm-product-card__media');
		var body = card.querySelector('.hm-product-card__body');
		// gsap.set scrive subito, non aspetta il ticker: funziona anche da fermo.
		if (gsap && media) {
			gsap.set(media, { clearProps: 'clipPath' });
			gsap.set(media.querySelectorAll('img'), { clearProps: 'transform' });
		}
		if (gsap && body) gsap.set(body, { clearProps: 'all' });
		// prepCard aveva spento la transition CSS per non litigare col tween:
		// va riaccesa, o l'hover della card resta senza zoom.
		if (media) media.querySelectorAll('img').forEach(function (im) { im.style.transition = ''; });
	}

	function reteDiSicurezza(card) {
		if (!('IntersectionObserver' in window)) { scopriCard(card); return; }
		var io = new IntersectionObserver(function (entries) {
			entries.forEach(function (entry) {
				if (!entry.isIntersecting) return;
				io.unobserve(entry.target);
				setTimeout(function () { scopriCard(card); }, RETE_MS);
			});
		}, { rootMargin: '0px 0px -5% 0px' });
		io.observe(card);
	}

	// ── Curtain reveal: pannello color carta che scivola via (split, tile) ────
	function curtainReveal(cell, delay, start) {
		var gsap = window.gsap;
		var curtain = document.createElement('div');
		curtain.className = 'hm-curtain';
		curtain.setAttribute('aria-hidden', 'true');
		cell.appendChild(curtain);
		onEnter(cell, function () {
			gsap.to(curtain, {
				xPercent: 101, duration: 0.9, delay: delay || 0, ease: 'power2.inOut',
				onComplete: function () { curtain.remove(); }
			});
		}, start || 'top 78%');
	}

	// ── Modalità GSAP ────────────────────────────────────────────────────────
	function motion(els) {
		var gsap = window.gsap;
		document.documentElement.classList.add('hm-gsap');
		gsap.registerPlugin(window.ScrollTrigger);

		var claimed = [];
		function claim(el) { if (el) claimed.push(el); return el; }
		var mm = gsap.matchMedia();
		var isDesktop = function () { return window.matchMedia('(min-width: 992px)').matches; };

		// — A) HERO cinematico —
		var hero = document.querySelector('.hm-hero');
		if (hero) {
			var heroImg = hero.querySelector('.hm-hero__media img');
			var heroMedia = hero.querySelector('.hm-hero__media');
			var heroContent = claim(hero.querySelector('.hm-hero__content'));

			// Ken Burns lentissimo, one-shot al load
			if (heroImg) gsap.fromTo(heroImg, { scale: 1 }, { scale: 1.05, duration: 12, ease: 'none' });

			// Parallax: il media scorre ~10% più lento (solo desktop; il bleed
			// 112% del container sta in _motion.scss sotto .hm-gsap)
			if (heroMedia) {
				mm.add('(min-width: 992px)', function () {
					gsap.fromTo(heroMedia, { yPercent: 0 }, {
						yPercent: 8, ease: 'none',
						scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true }
					});
				});
			}

			// Titolo a maschera + eyebrow + CTA, al load (above the fold)
			if (heroContent) {
				var hLines = [];
				var hTitle = heroContent.querySelector('.hm-hero__title');
				if (hTitle) hLines = maskLines(hTitle);
				var hEyebrow = heroContent.querySelector('.hm-hero__eyebrow');
				var hCtas = heroContent.querySelector('.hm-hero__ctas');
				var tl = gsap.timeline({ delay: 0.15 });
				gsap.set(heroContent, { autoAlpha: 1, y: 0 });
				if (hLines.length) tl.from(hLines, { yPercent: 110, duration: 0.9, stagger: 0.12, ease: EASE_OUT }, 0);
				if (hEyebrow) tl.from(hEyebrow, { autoAlpha: 0, y: 14, duration: 0.7, ease: EASE_OUT }, 0.1);
				if (hCtas) tl.from(hCtas, { autoAlpha: 0, y: 14, duration: 0.7, ease: EASE_OUT }, 0.55);
			}
		}

		// — B4) Titoli di sezione a maschera (pcarousel, tiles, manifesto) —
		function maskTitleIn(title, tl, at) {
			var lines = maskLines(title);
			tl.from(lines, { yPercent: 110, duration: 0.85, stagger: 0.1, ease: EASE_OUT }, at || 0);
			return tl;
		}

		// — Caroselli prodotti: head a maschera + card svelate dal basso (E11) —
		// Per ogni card: la foto si scopre verso l'alto (clip-path sul __media)
		// con un leggero zoom-out, poi il body sale. Si toccano SOLO clip e
		// transform: le opacity delle img restano a hm-card-media (crossfade).
		// vale per i caroselli della home (.hm-pcarousel) e per i correlati
		// della scheda prodotto (.hm-related, stesso pattern di markup)
		document.querySelectorAll('.hm-pcarousel, .hm-related').forEach(function (sec) {
			var head = claim(sec.querySelector('.hm-pcarousel__head, .hm-related__head'));
			var cards = sec.querySelectorAll('.swiper-slide .hm-product-card');
			cards.forEach(prepCard);
			cards.forEach(reteDiSicurezza);
			onEnter(sec, function () {
				var tl = gsap.timeline();
				if (head) {
					var eyebrow = head.querySelector('.hm-pcarousel__eyebrow, .hm-related__eyebrow');
					var title = head.querySelector('.hm-pcarousel__title, .hm-related__title');
					var all = head.querySelector('.hm-pcarousel__all, .hm-related__all');
					gsap.set(head, { autoAlpha: 1, y: 0 });
					if (eyebrow) tl.from(eyebrow, { autoAlpha: 0, y: 12, duration: 0.6, ease: EASE_OUT }, 0);
					if (title) maskTitleIn(title, tl, 0.05);
					if (all) tl.from(all, { autoAlpha: 0, duration: 0.6, ease: EASE_OUT }, 0.35);
				}
				cards.forEach(function (card, i) {
					revealCard(tl, card, 0.2 + i * 0.1);
				});
			});
		});

		// — E9) Tile categorie: scale 0.96→1 + fade, stagger —
		document.querySelectorAll('.hm-tiles').forEach(function (sec) {
			claim(sec);
			var title = sec.querySelector('.hm-pcarousel__title');
			var tiles = sec.querySelectorAll('.hm-tile');
			if (tiles.length) gsap.set(tiles, { autoAlpha: 0, scale: 0.96, y: 16 });
			onEnter(sec, function () {
				var tl = gsap.timeline();
				gsap.set(sec, { autoAlpha: 1, y: 0 });
				if (title) maskTitleIn(title, tl, 0);
				if (tiles.length) tl.to(tiles, {
					autoAlpha: 1, scale: 1, y: 0, duration: 0.8, stagger: 0.1, ease: EASE_OUT,
					clearProps: 'transform,opacity,visibility'
				}, 0.2);
			});
		});

		// — C6) Banner full-width: espansione in scrub all'ingresso, SENZA pin —
		// (decisione 28/07: niente effetto Apple pinnato, niente angoli stondati).
		// L'immagine parte ristretta e si allarga al 100% legata allo scroll:
		// inizia quando il 15% del banner è entrato dal basso, finisce al 40%.
		document.querySelectorAll('.hm-editorial').forEach(function (sec) {
			var content = claim(sec.querySelector('.hm-editorial__content'));
			mm.add({ desktop: '(min-width: 992px)', mobile: '(max-width: 991.98px)' }, function (ctx) {
				var desktop = ctx.conditions.desktop;
				gsap.set(sec, { clipPath: desktop ? 'inset(0% 15%)' : 'inset(0% 7.5%)' });
				if (content) gsap.set(content, { autoAlpha: 0, y: 24 });
				var tl = gsap.timeline({
					scrollTrigger: {
						trigger: sec,
						start: '15% bottom',   // 15% del banner dentro lo schermo
						end: '40% bottom',     // completa quando è dentro il 40%
						scrub: 0.4             // morbido e reversibile, scroll nativo
					}
				});
				tl.to(sec, { clipPath: 'inset(0% 0%)', duration: 0.75, ease: 'none' }, 0);
				if (content) tl.to(content, { autoAlpha: 1, y: 0, duration: 0.25, ease: 'none' }, 0.75);
			});
		});

		// — C7) Split Donna/Uomo: curtain reveal + parallax interno —
		document.querySelectorAll('.hm-split__cell').forEach(function (cell, i) {
			var content = claim(cell.querySelector('.hm-split__content'));
			if (content) gsap.set(content, { autoAlpha: 1, y: 0 });

			curtainReveal(cell, i * 0.12);

			// parallax interno ~12% (solo desktop; bleed in _motion.scss)
			var img = cell.querySelector('.hm-split__media img');
			if (img) {
				mm.add('(min-width: 992px)', function () {
					gsap.fromTo(img, { yPercent: -5 }, {
						yPercent: 5, ease: 'none',
						scrollTrigger: { trigger: cell, start: 'top bottom', end: 'bottom top', scrub: true }
					});
				});
			}
		});

		// — C8) Testo SEO in fondo alla categoria: parallax dell'immagine —
		// Stesso schema di C7, solo desktop; bleed in _motion.scss. Senza GSAP
		// o con reduced-motion l'immagine resta ferma. Audit SEO 24/09/2026.
		document.querySelectorAll('.hm-cstory').forEach(function (sec) {
			var img = sec.querySelector('.hm-cstory__media img');
			if (!img) return;
			mm.add('(min-width: 992px)', function () {
				gsap.fromTo(img, { yPercent: -5 }, {
					yPercent: 5, ease: 'none',
					scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true }
				});
			});
		});

		// — D) Manifesto a scrub —
		document.querySelectorAll('.hm-manifesto').forEach(function (sec) {
			claim(sec);
			gsap.set(sec, { autoAlpha: 1, y: 0 });
			var title = sec.querySelector('.hm-manifesto__title');
			var logo = sec.querySelector('.hm-manifesto__logo');
			var cta = sec.querySelector('a[role="button"]');
			var words = [];
			sec.querySelectorAll('.hm-manifesto__lead, .hm-manifesto__text').forEach(function (p) {
				words = words.concat(Array.prototype.slice.call(splitWords(p)));
			});

			if (logo) gsap.set(logo, { autoAlpha: 0 });
			if (cta) gsap.set(cta, { autoAlpha: 0 });
			onEnter(sec, function () {
				var tl = gsap.timeline();
				if (logo) tl.to(logo, { autoAlpha: 1, duration: 0.8, ease: EASE_OUT }, 0);
				if (title) maskTitleIn(title, tl, 0.1);
			});

			// le parole si "accendono" legate allo scroll, avanti e indietro
			if (words.length) {
				gsap.set(words, { opacity: 0.15 });
				var scrubTl = gsap.timeline({
					scrollTrigger: { trigger: sec, start: 'top 72%', end: 'bottom 78%', scrub: true }
				});
				scrubTl.to(words, { opacity: 1, duration: 1, stagger: 0.4, ease: 'none' });
				if (cta) scrubTl.to(cta, { autoAlpha: 1, duration: 0.6 }, '>-0.3');
			} else if (cta) {
				gsap.set(cta, { autoAlpha: 1 });
			}
		});

		// — E10) Barra valori: cascata item, icona 150ms dopo il testo —
		var values = document.querySelector('.hm-values');
		if (values) {
			var items = values.querySelectorAll('.hm-values__item');
			var icons = values.querySelectorAll('.hm-values__item svg');
			items.forEach(claim);
			gsap.set(icons, { autoAlpha: 0 });
			onEnter(values, function () {
				values.classList.add('is-drawn');   // B5: i bordi si disegnano (CSS scaleX)
				var tl = gsap.timeline();
				tl.to(items, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.15, ease: EASE_OUT }, 0);
				tl.to(icons, { autoAlpha: 1, duration: 0.5, stagger: 0.15, ease: EASE_OUT }, 0.15);
			});
		}

		// — E12) Newsletter: fade dell'inner + linea email che si disegna —
		document.querySelectorAll('.hm-newsletter').forEach(function (sec) {
			var inner = claim(sec.querySelector('.hm-newsletter__inner'));
			onEnter(sec, function () {
				if (inner) gsap.to(inner, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE_OUT });
				var row = sec.querySelector('.hm-newsletter__row');
				if (row) setTimeout(function () { row.classList.add('is-drawn'); }, 250);
			});
		});

		// — ARCHIVIO: header collezione (above the fold, parte al load) —
		var coll = document.querySelector('.hm-collection');
		if (coll) {
			claim(coll);
			gsap.set(coll, { autoAlpha: 1, y: 0 });
			var cTitle = coll.querySelector('.hm-collection__title');
			var cRest = coll.querySelectorAll('.hm-collection__count, .hm-collection__count-line, .hm-collection__desc, .hm-collection__subcats');
			var cTl = gsap.timeline({ delay: 0.1 });
			if (cTitle) maskTitleIn(cTitle, cTl, 0);
			if (cRest.length) cTl.from(cRest, { autoAlpha: 0, y: 12, duration: 0.6, stagger: 0.08, ease: EASE_OUT }, 0.2);
		}

		// — ARCHIVIO: griglia — card svelate a batch quando entrano; le card
		// appese da "Carica altri" (hm-loadmore.js) vengono intercettate dal
		// MutationObserver e ricevono lo stesso trattamento.
		var grid = document.querySelector('.hm-grid');
		if (grid) {
			function hookGridCard(card, delay) {
				prepCard(card);
				reteDiSicurezza(card);
				onEnter(card, function () {
					var tl = gsap.timeline({ delay: delay || 0 });
					revealCard(tl, card, 0);
				}, 'top 92%');
			}
			var gridCards = grid.querySelectorAll('.hm-product-card');
			gridCards.forEach(function (card, i) {
				// la prima riga parte quasi insieme: piccola cascata per indice
				hookGridCard(card, (i % 4) * 0.08);
			});
			grid.querySelectorAll('.hm-archive-tile').forEach(function (tile) {
				curtainReveal(tile, 0, 'top 85%');
			});

			var moDebounce;
			new MutationObserver(function (muts) {
				var idx = 0;
				muts.forEach(function (m) {
					Array.prototype.forEach.call(m.addedNodes, function (n) {
						if (n.nodeType !== 1) return;
						if (n.matches && n.matches('.hm-product-card')) hookGridCard(n, (idx++ % 4) * 0.08);
						else if (n.matches && n.matches('.hm-archive-tile')) curtainReveal(n, 0, 'top 85%');
					});
				});
				clearTimeout(moDebounce);
				moDebounce = setTimeout(function () { window.ScrollTrigger.refresh(); }, 120);
			}).observe(grid, { childList: true });
		}

		// — ARCHIVIO: "Hai visto X di Y" — count fade + track che si disegna —
		var loadmore = document.querySelector('.hm-loadmore');
		if (loadmore) {
			var lmParts = loadmore.querySelectorAll('.hm-loadmore__count, .hm-btn-outline');
			var lmTrack = loadmore.querySelector('.hm-loadmore__track');
			gsap.set(lmParts, { autoAlpha: 0 });
			if (lmTrack) gsap.set(lmTrack, { scaleX: 0, transformOrigin: 'left center' });
			onEnter(loadmore, function () {
				var tl = gsap.timeline();
				tl.to(lmParts, { autoAlpha: 1, duration: 0.6, stagger: 0.12, ease: EASE_OUT }, 0);
				if (lmTrack) tl.to(lmTrack, { scaleX: 1, duration: 0.8, ease: EASE_OUT, clearProps: 'transform' }, 0.1);
			}, 'top 95%');
		}

		// — PDP: colonna info — cascata RAPIDA al load (la CTA deve arrivare subito)
		var pinfo = document.querySelector('.hm-pinfo');
		if (pinfo) {
			claim(pinfo);
			gsap.set(pinfo, { autoAlpha: 1, y: 0 });
			var pTitle = pinfo.querySelector('.hm-pinfo__title');
			var pChildren = Array.prototype.filter.call(pinfo.children, function (el) {
				return !el.contains(pTitle);
			});
			var pTl = gsap.timeline({ delay: 0.1 });
			if (pTitle) maskTitleIn(pTitle, pTl, 0);
			if (pChildren.length) pTl.from(pChildren, {
				autoAlpha: 0, y: 10, duration: 0.5, stagger: 0.06, ease: EASE_OUT, clearProps: 'all'
			}, 0.15);
		}

		// — PDP: galleria — fade-up al load di tutte le celle TRANNE quella
		// marcata [data-hm-gallery-main]: è l'LCP della scheda (non
		// necessariamente la prima del DOM — vedi il commento su SELECTOR sopra)
		// e resta visibile dal primo paint (CWV intatti)
		var galCells = document.querySelectorAll('.hm-gallery__cell:not([data-hm-gallery-main])');
		if (galCells.length) {
			galCells.forEach(claim);
			// niente clearProps: lo stato nascosto sta nel CSS (.hm-js) e
			// tornerebbe ad applicarsi; l'inline opacity/transform resta
			gsap.to(galCells, {
				autoAlpha: 1, y: 0, duration: 0.7, delay: 0.05, stagger: 0.06,
				ease: EASE_OUT
			});
		}

		// — Elementi della lista non coperti da un effetto dedicato: reveal generico —
		var leftovers = Array.prototype.filter.call(els, function (el) {
			return claimed.indexOf(el) === -1;
		});
		leftovers.forEach(function (el) {
			onEnter(el, function () {
				gsap.to(el, { autoAlpha: 1, y: 0, duration: 0.8, ease: EASE_OUT });
			});
		});

		// refresh quando le immagini (lazy) sono caricate: le altezze cambiano
		if (document.readyState === 'complete') window.ScrollTrigger.refresh();
		else window.addEventListener('load', function () { window.ScrollTrigger.refresh(); });
	}

	function init() {
		var els = document.querySelectorAll(SELECTOR);

		var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) { revealAll(els); return; }          // tutto statico e visibile

		if (window.gsap && window.ScrollTrigger) motion(els);
		else if (els.length) fallback(els);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
