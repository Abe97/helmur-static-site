/**
 * hm-header — comportamenti dell'header Helmur (vanilla).
 *
 * - shrink 88→64px oltre 60px di scroll (solo >= lg)
 * - mega menu: hover come i mockup, MA anche tastiera (i mockup sono
 *   hover-only e non accessibili)
 * - overlay ricerca
 */
(function () {
	'use strict';

	var LG = 992;
	var header = document.querySelector('[data-hm-header]');
	if (!header) return;

	var overlay  = document.querySelector('[data-hm-overlay]');
	var triggers = Array.prototype.slice.call(header.querySelectorAll('[data-hm-mega-trigger]'));
	var closers  = Array.prototype.slice.call(header.querySelectorAll('[data-hm-mega-close]'));
	var searchPanel = header.querySelector('[data-hm-search-panel]');
	var searchInput = header.querySelector('[data-hm-search-input]');
	var searchOpeners = Array.prototype.slice.call(document.querySelectorAll('[data-hm-search-open]'));

	var openPanel = null;
	var openTrigger = null;
	// true quando openPanel e' stato aperto da hover/focus e attende un click
	// di conferma (vedi openMega/click handler): evita che hover->click o
	// focus->Enter richiudano all'istante cio' che hanno appena aperto
	var awaitingClickConfirm = false;
	// bottone che ha aperto la ricerca: serve per restituirgli il focus alla chiusura
	var searchReturnFocus = null;

	function isDesktop() { return window.innerWidth >= LG; }

	function showOverlay(on) {
		if (overlay) overlay.classList.toggle('is-open', !!on);
	}

	function closeMega() {
		if (!openPanel) return;
		var panel = openPanel;
		var trigger = openTrigger;
		// se il focus e' dentro al pannello che si sta chiudendo va restituito
		// al trigger PRIMA di nasconderlo: settare hidden su un elemento che
		// contiene ancora il focus lo fa cadere sul <body>, perdendo la
		// posizione da tastiera
		var restoreFocus = panel.contains(document.activeElement);
		panel.classList.remove('is-open');
		// hidden dopo la transizione: prima serve visibile per animare
		window.setTimeout(function () {
			if (!panel.classList.contains('is-open')) panel.hidden = true;
		}, 280);
		triggers.forEach(function (t) { t.setAttribute('aria-expanded', 'false'); });
		openPanel = null;
		openTrigger = null;
		if (restoreFocus && trigger) trigger.focus();
	}

	function closeSearch() {
		if (!searchPanel || !searchPanel.classList.contains('is-open')) return;
		var opener = searchReturnFocus;
		var restoreFocus = searchPanel.contains(document.activeElement);
		searchPanel.classList.remove('is-open');
		window.setTimeout(function () {
			if (!searchPanel.classList.contains('is-open')) searchPanel.hidden = true;
		}, 280);
		searchOpeners.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
		searchReturnFocus = null;
		if (restoreFocus && opener) opener.focus();
	}

	function closeAll() {
		closeMega();
		closeSearch();
		showOverlay(false);
	}

	// Coordinamento coi pannelli laterali (mini-cart): quando un altro pannello
	// si apre, chiudi ricerca e mega. Il drawer nav non serve chiuderlo qui:
	// per z-index non puo' coesistere col mini-cart.
	document.addEventListener('hm:panel-open', function (e) {
		if (e.detail !== 'header') closeAll();
	});

	function openMega(trigger, viaClick) {
		var panel = document.getElementById(trigger.getAttribute('aria-controls'));
		if (!panel) return;
		if (panel === openPanel) {
			// click su un trigger il cui pannello e' gia' aperto (via hover/focus):
			// conferma l'apertura invece di riaprirlo
			if (viaClick) awaitingClickConfirm = false;
			return;
		}

		closeSearch();
		closeMega();

		panel.hidden = false;
		// forza il reflow: senza, la transizione da hidden non parte
		void panel.offsetWidth;
		panel.classList.add('is-open');
		trigger.setAttribute('aria-expanded', 'true');
		openPanel = panel;
		openTrigger = trigger;
		// hover/focus aprono "in attesa di conferma": il click che segue nello
		// stesso gesto (mouseenter->click, focus->Enter) deve confermare
		// l'apertura, non richiuderla — vedi il click handler qui sotto
		awaitingClickConfirm = !viaClick;
		showOverlay(true);
	}

	// ─── Mega menu ────────────────────────────────────────────────────────
	triggers.forEach(function (trigger) {
		// hover (desktop, come i mockup)
		trigger.addEventListener('mouseenter', function () {
			if (isDesktop()) openMega(trigger);
		});
		// tastiera e click: i mockup non lo prevedono, ma senza non è accessibile.
		// mouseenter precede sempre click (mouse) e focus precede sempre il click
		// sintetizzato da Enter (tastiera): senza awaitingClickConfirm, questo
		// click richiuderebbe all'istante il pannello appena aperto da hover/focus
		trigger.addEventListener('click', function (e) {
			e.preventDefault();
			if (trigger.getAttribute('aria-expanded') === 'true') {
				if (awaitingClickConfirm) {
					awaitingClickConfirm = false;
					return;
				}
				closeAll();
			} else {
				openMega(trigger, true);
			}
		});
		trigger.addEventListener('focus', function () {
			if (isDesktop()) openMega(trigger);
		});
	});

	// Le voci senza figli chiudono il pannello aperto
	closers.forEach(function (link) {
		link.addEventListener('mouseenter', function () {
			if (isDesktop()) closeAll();
		});
		// tab da un trigger aperto a una voce senza figli: senza focus, il
		// pannello resta visibile e aria-expanded resta "true" per la tastiera
		link.addEventListener('focus', function () {
			if (isDesktop()) closeAll();
		});
	});

	// Uscendo dall'header si chiude tutto
	header.addEventListener('mouseleave', function () {
		if (isDesktop()) closeAll();
	});

	if (overlay) overlay.addEventListener('click', closeAll);

	// ─── Ricerca ──────────────────────────────────────────────────────────
	searchOpeners.forEach(function (btn) {
		btn.setAttribute('aria-expanded', 'false');
		btn.addEventListener('click', function (e) {
			e.preventDefault();
			if (!searchPanel) return;

			if (searchPanel.classList.contains('is-open')) {
				closeAll();
				return;
			}

			closeMega();
			searchReturnFocus = btn;
			searchPanel.hidden = false;
			void searchPanel.offsetWidth;
			searchPanel.classList.add('is-open');
			btn.setAttribute('aria-expanded', 'true');
			showOverlay(true);
			// ─── Il focus nel campo ────────────────────────────────────────
			//
			// Si prova DUE volte, e non è una cintura di sicurezza superflua.
			//
			// Prima sincrono. `visibility` in transizione passa a `visible`
			// subito — non a metà né alla fine — quindi appena aggiunta la
			// classe il campo è già focusabile; il reflow qui sotto forza il
			// ricalcolo perché il browser non lo farebbe da solo.
			//
			// Poi al frame successivo, per il browser che al momento del click
			// considerasse l'input ancora non raggiungibile.
			//
			// ⚠ Prima c'era SOLO il requestAnimationFrame, ed era un punto
			//   unico di rottura: in una scheda che non sta disegnando — in
			//   secondo piano, o in una finestra coperta — rAF non scatta mai
			//   e il campo restava senza focus, in silenzio. Il tentativo
			//   sincrono non dipende da nessun frame.
			//
			// `preventScroll` perché il pannello è in cima alla pagina: senza,
			// aprire la ricerca da metà catalogo riportava su la vista.
			//
			// Si riverifica `is-open` a ogni tentativo per non rubare il focus
			// se nel frattempo la ricerca è stata richiusa (apri/chiudi rapido).
			if (searchInput) {
				var daiIlFocus = function () {
					if (!searchPanel.classList.contains('is-open')) return;
					if (document.activeElement === searchInput) return;
					try {
						searchInput.focus({ preventScroll: true });
					} catch (err) {
						searchInput.focus();
					}
				};

				void searchPanel.offsetWidth;
				daiIlFocus();
				requestAnimationFrame(daiIlFocus);
			}
		});
	});

	// ─── Escape chiude tutto ──────────────────────────────────────────────
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape') closeAll();
	});

	// ─── Shrink allo scroll (solo desktop) ────────────────────────────────
	var compact = false;
	function onScroll() {
		if (!isDesktop()) {
			if (compact) { header.querySelector('.hm-header').classList.remove('hm-header--compact'); compact = false; }
			return;
		}
		var next = window.scrollY > 60;
		if (next === compact) return;      // guardia: evita lavoro inutile a ogni tick
		compact = next;
		header.querySelector('.hm-header').classList.toggle('hm-header--compact', compact);
	}
	window.addEventListener('scroll', onScroll, { passive: true });
	window.addEventListener('resize', onScroll);
	onScroll();

	// ─── Drawer mobile ────────────────────────────────────────────────────
	var drawer = document.querySelector('[data-hm-drawer]');
	var drawerOpeners = Array.prototype.slice.call(document.querySelectorAll('[data-hm-drawer-open]'));
	var drawerLevel1 = drawer ? drawer.querySelector('[data-hm-drawer-level="1"]') : null;
	var drawerLevel2 = drawer ? drawer.querySelector('[data-hm-drawer-level="2"]') : null;
	// bottone che ha aperto il drawer: serve per restituirgli il focus alla chiusura
	var drawerReturnFocus = null;

	// elementi raggiungibili da tastiera dentro il pannello, in ordine DOM: esclude
	// cio' che e' display:none (offsetParent nullo — i .hm-drawer__sub non attivi,
	// il back button quando hidden) e cio' che sta dentro un antenato inert (il
	// livello non attivo, vedi drawerToLevel1 e l'handler [data-hm-drawer-to])
	function drawerFocusable() {
		var panel = drawer.querySelector('.hm-drawer__panel');
		if (!panel) return [];
		var sel = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
		return Array.prototype.slice.call(panel.querySelectorAll(sel)).filter(function (el) {
			return el.offsetParent !== null && !el.closest('[inert]');
		});
	}

	// Tab/Shift+Tab non devono mai uscire dal pannello finche' il drawer e' aperto
	function trapDrawerTab(e) {
		var panel = drawer.querySelector('.hm-drawer__panel');
		var items = drawerFocusable();
		if (!panel || !items.length) return;
		var first = items[0];
		var last  = items[items.length - 1];
		var withinPanel = panel.contains(document.activeElement);

		if (e.shiftKey) {
			if (!withinPanel || document.activeElement === first) { e.preventDefault(); last.focus(); }
		} else {
			if (!withinPanel || document.activeElement === last) { e.preventDefault(); first.focus(); }
		}
	}

	function openDrawer(trigger) {
		if (!drawer) return;
		closeAll();                                  // mai drawer e mega menu insieme
		drawerReturnFocus = trigger || null;
		drawer.hidden = false;
		void drawer.offsetWidth;
		drawer.classList.add('is-open');
		document.body.style.overflow = 'hidden';     // blocca lo scroll di fondo
		drawerOpeners.forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
		// focus() a t=0 e' un no-op silenzioso se il pannello non e' ancora
		// interattivo (stessa insidia della ricerca, vedi searchOpeners sopra): si
		// rimanda al frame successivo, riverificando is-open per non rubare il
		// focus a un'apertura/chiusura rapida.
		requestAnimationFrame(function () {
			if (!drawer.classList.contains('is-open')) return;
			var items = drawerFocusable();
			if (items.length) items[0].focus();
		});
	}

	function closeDrawer() {
		if (!drawer || !drawer.classList.contains('is-open')) return;
		var trigger = drawerReturnFocus;
		var restoreFocus = drawer.contains(document.activeElement);
		drawer.classList.remove('is-open');
		document.body.style.overflow = '';
		drawerOpeners.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
		drawerReturnFocus = null;
		window.setTimeout(function () {
			if (!drawer.classList.contains('is-open')) {
				drawer.hidden = true;
				drawerToLevel1();                    // riapre sempre dal livello 1
			}
		}, 350);
		if (restoreFocus && trigger) trigger.focus();
	}

	function drawerToLevel1() {
		if (!drawer) return;
		var track = drawer.querySelector('[data-hm-drawer-track]');
		var back  = drawer.querySelector('[data-hm-drawer-back]');
		var logo  = drawer.querySelector('[data-hm-drawer-logo]');
		if (track) track.classList.remove('is-level-2');
		if (back) back.hidden = true;
		if (logo) logo.hidden = false;
		// richiude il sotto-livello eventualmente aperto: senza, resta nel DOM
		// visibile e tabbabile fuori dal bordo del pannello (fuga dal tab order)
		drawer.querySelectorAll('[data-hm-drawer-sub]').forEach(function (s) { s.hidden = true; });
		drawer.querySelectorAll('[data-hm-drawer-to]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
		if (drawerLevel1) drawerLevel1.inert = false;
		if (drawerLevel2) drawerLevel2.inert = true;
	}

	if (drawer) {
		if (drawerLevel2) drawerLevel2.inert = true;   // al render iniziale si parte dal livello 1

		drawerOpeners.forEach(function (b) {
			b.setAttribute('aria-expanded', 'false');
			b.addEventListener('click', function (e) { e.preventDefault(); openDrawer(b); });
		});
		drawer.querySelectorAll('[data-hm-drawer-close]').forEach(function (b) {
			b.addEventListener('click', function (e) { e.preventDefault(); closeDrawer(); });
		});

		drawer.querySelectorAll('[data-hm-drawer-to]').forEach(function (b) {
			b.addEventListener('click', function () {
				var idx   = b.getAttribute('data-hm-drawer-to');
				var track = drawer.querySelector('[data-hm-drawer-track]');
				var back  = drawer.querySelector('[data-hm-drawer-back]');
				var logo  = drawer.querySelector('[data-hm-drawer-logo]');

				drawer.querySelectorAll('[data-hm-drawer-sub]').forEach(function (s) {
					s.hidden = s.getAttribute('data-hm-drawer-sub') !== idx;
				});
				drawer.querySelectorAll('[data-hm-drawer-to]').forEach(function (btn) {
					btn.setAttribute('aria-expanded', btn === b ? 'true' : 'false');
				});
				if (track) track.classList.add('is-level-2');
				if (back) back.hidden = false;
				if (logo) logo.hidden = true;
				// il livello 1 esce dal tab order finche' e' mostrato il livello 2:
				// il transform non lo fa da solo (vedi overflow:hidden in _drawer.scss)
				if (drawerLevel1) drawerLevel1.inert = true;
				if (drawerLevel2) drawerLevel2.inert = false;
			});
		});

		var backBtn = drawer.querySelector('[data-hm-drawer-back]');
		if (backBtn) backBtn.addEventListener('click', drawerToLevel1);

		document.addEventListener('keydown', function (e) {
			if (!drawer.classList.contains('is-open')) return;
			if (e.key === 'Escape') { closeDrawer(); return; }
			if (e.key === 'Tab') trapDrawerTab(e);
		});

		// se il viewport passa a lg+ (rotazione tablet, resize finestra) col drawer
		// aperto, .hm-drawer sparisce (d-lg-none) ma senza chiuderlo esplicitamente
		// lo scroll-lock e aria-expanded restano bloccati: l'hamburger che li
		// sbloccherebbe e' a sua volta d-lg-none a quella larghezza
		window.addEventListener('resize', function () {
			if (isDesktop()) closeDrawer();
		});
	}

	window.hmHeader = { closeAll: closeAll, openDrawer: openDrawer, closeDrawer: closeDrawer };
})();

/**
 * Fascia annuncio a rotazione: una faccia del cubo ogni 2 secondi.
 * Si ferma col mouse sopra (per leggere con calma) e a scheda nascosta.
 */
(function () {
	'use strict';

	var bar = document.querySelector('[data-hm-announcement]');
	if (!bar) return;

	var faces = Array.prototype.slice.call(bar.querySelectorAll('.hm-announcement__face'));
	if (faces.length < 2) return;

	var INTERVAL = 2000;
	var current = 0;
	var timer = null;
	var paused = false;

	function next() {
		var out = faces[current];
		current = (current + 1) % faces.length;
		var inc = faces[current];
		out.classList.remove('is-active');
		out.classList.add('is-leaving');
		inc.classList.add('is-active');
		// a giro finito la faccia uscita torna sotto senza transizione (CSS)
		out.addEventListener('transitionend', function done(e) {
			if (e.propertyName !== 'transform' && e.propertyName !== 'opacity') return;
			out.removeEventListener('transitionend', done);
			out.classList.remove('is-leaving');
		});
	}

	function start() {
		if (timer || paused || document.hidden) return;
		timer = window.setInterval(next, INTERVAL);
	}

	function stop() {
		window.clearInterval(timer);
		timer = null;
	}

	bar.addEventListener('mouseenter', function () { paused = true; stop(); });
	bar.addEventListener('mouseleave', function () { paused = false; start(); });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) stop(); else start();
	});

	start();
})();
