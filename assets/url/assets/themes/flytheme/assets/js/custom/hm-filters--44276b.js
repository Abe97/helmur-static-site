/**
 * hm-filters — drawer dei filtri d'archivio.
 *
 * I filtri sono server-side: "Applica" compone l'URL dai toggle scelti e naviga.
 * Il drawer replica la meccanica gia' collaudata di drawer nav e mini-cart
 * (focus trap, ESC, scroll-lock, restituzione del focus). E' il terzo pannello
 * con questa meccanica: la consolidazione e' un debito annotato nella spec.
 */
(function () {
	'use strict';

	// ─── Drawer ───────────────────────────────────────────────────────────
	var drawer = document.querySelector('[data-hm-filter-drawer]');

	function initDrawer() {
		if (!drawer) return;

		var panel   = drawer.querySelector('.hm-fdrawer__panel');
		var openers = Array.prototype.slice.call(document.querySelectorAll('[data-hm-filter-open]'));
		var returnFocus = null;

		function focusables() {
			if (!panel) return [];
			var sel = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
			return Array.prototype.slice.call(panel.querySelectorAll(sel)).filter(function (el) {
				return el.offsetParent !== null;
			});
		}

		function trapTab(e) {
			var items = focusables();
			if (!items.length) return;
			var first = items[0], last = items[items.length - 1];
			var within = panel.contains(document.activeElement);
			if (e.shiftKey) {
				if (!within || document.activeElement === first) { e.preventDefault(); last.focus(); }
			} else {
				if (!within || document.activeElement === last) { e.preventDefault(); first.focus(); }
			}
		}

		function open(trigger) {
			document.dispatchEvent(new CustomEvent('hm:panel-open', { detail: 'filters' }));
			returnFocus = trigger || null;
			drawer.hidden = false;
			void drawer.offsetWidth;
			drawer.classList.add('is-open');
			document.body.style.overflow = 'hidden';
			openers.forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
			requestAnimationFrame(function () {
				if (!drawer.classList.contains('is-open')) return;
				var items = focusables();
				if (items.length) items[0].focus();
			});
		}

		function close() {
			if (!drawer.classList.contains('is-open')) return;
			var trigger = returnFocus;
			var restore = drawer.contains(document.activeElement);
			drawer.classList.remove('is-open');
			document.body.style.overflow = '';
			openers.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
			returnFocus = null;
			window.setTimeout(function () {
				if (!drawer.classList.contains('is-open')) drawer.hidden = true;
			}, 380);
			if (restore && trigger) trigger.focus();
		}

		// toggle multi (taglia, colore): aria-pressed + is-active
		Array.prototype.slice.call(drawer.querySelectorAll('[data-hm-filter]')).forEach(function (b) {
			b.addEventListener('click', function () {
				var on = b.getAttribute('aria-pressed') === 'true';
				b.setAttribute('aria-pressed', on ? 'false' : 'true');
				b.classList.toggle('is-active', !on);
			});
		});

		// prezzo (radio): selezione singola
		Array.prototype.slice.call(drawer.querySelectorAll('[data-hm-price]')).forEach(function (b) {
			b.addEventListener('click', function () {
				var giaAttivo = b.getAttribute('aria-pressed') === 'true';
				drawer.querySelectorAll('[data-hm-price]').forEach(function (o) {
					o.setAttribute('aria-pressed', 'false');
					o.classList.remove('is-active');
				});
				if (!giaAttivo) { b.setAttribute('aria-pressed', 'true'); b.classList.add('is-active'); }
			});
		});

		// categoria (radio-like): selezione singola, cambia il path base
		Array.prototype.slice.call(drawer.querySelectorAll('[data-hm-cat]')).forEach(function (b) {
			b.addEventListener('click', function () {
				var giaAttivo = b.getAttribute('aria-pressed') === 'true';
				drawer.querySelectorAll('[data-hm-cat]').forEach(function (o) {
					o.setAttribute('aria-pressed', 'false');
					o.classList.remove('is-active');
				});
				if (!giaAttivo) { b.setAttribute('aria-pressed', 'true'); b.classList.add('is-active'); }
			});
		});

		function raccogli(attr) {
			return Array.prototype.slice.call(drawer.querySelectorAll('[data-hm-filter="' + attr + '"][aria-pressed="true"]'))
				.map(function (b) { return b.getAttribute('data-value'); });
		}

		function componiUrl() {
			// base: la categoria scelta nel gruppo Categoria, o l'archivio corrente
			var catSel = drawer.querySelector('[data-hm-cat][aria-pressed="true"]');
			var base = catSel ? catSel.getAttribute('data-url') : drawer.getAttribute('data-base-url');

			var params = new URLSearchParams();
			var taglia = raccogli('taglia');
			var colore = raccogli('colore');
			if (taglia.length) params.set('filter_taglia', taglia.join(','));
			if (colore.length) params.set('filter_colore', colore.join(','));

			var priceSel = drawer.querySelector('[data-hm-price][aria-pressed="true"]');
			if (priceSel) {
				var min = priceSel.getAttribute('data-min');
				var max = priceSel.getAttribute('data-max');
				if (min) params.set('min_price', min);
				if (max) params.set('max_price', max);
			}

			// preserva l'ordinamento corrente; paged si azzera (non lo si mette)
			var orderby = drawer.getAttribute('data-orderby');
			if (orderby) params.set('orderby', orderby);

			var qs = params.toString();
			return qs ? base + (base.indexOf('?') === -1 ? '?' : '&') + qs : base;
		}

		// stato "in corso" del sistema bottoni: la navigazione full-page non e'
		// istantanea — il bottone si spegne e non e' ricliccabile (doppi tap)
		function busy(b) {
			b.classList.add('is-busy');
			b.setAttribute('aria-busy', 'true');
		}

		drawer.querySelectorAll('[data-hm-filter-apply]').forEach(function (b) {
			b.addEventListener('click', function () {
				busy(b);
				window.location.href = componiUrl();
			});
		});

		drawer.querySelectorAll('[data-hm-filter-clear]').forEach(function (b) {
			b.addEventListener('click', function () {
				busy(b);
				// pulisce i filtri ma resta sull'archivio corrente, preservando l'ordinamento
				var base = drawer.getAttribute('data-base-url');
				var orderby = drawer.getAttribute('data-orderby');
				window.location.href = orderby ? base + (base.indexOf('?') === -1 ? '?' : '&') + 'orderby=' + encodeURIComponent(orderby) : base;
			});
		});

		openers.forEach(function (b) {
			b.setAttribute('aria-expanded', 'false');
			b.addEventListener('click', function () { open(b); });
		});

		drawer.querySelectorAll('[data-hm-filter-close]').forEach(function (b) {
			b.addEventListener('click', function (e) { e.preventDefault(); close(); });
		});

		document.addEventListener('keydown', function (e) {
			if (!drawer.classList.contains('is-open')) return;
			if (e.key === 'Escape') { close(); return; }
			if (e.key === 'Tab') trapTab(e);
		});

		document.addEventListener('hm:panel-open', function (e) {
			if (e.detail !== 'filters') close();
		});
	}

	function init() {
		initDrawer();
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
