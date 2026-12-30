/**
 * hm-minicart — drawer del carrello.
 *
 * Aggiunge in AJAX senza reload e apre il drawer; se il fetch fallisce lascia
 * procedere il submit nativo del form (reload completo), cosi' l'utente non
 * resta mai bloccato. Nessun jQuery, nessun wc-cart-fragments: leggiamo noi i
 * fragment che il gancio PHP espone e sostituiamo i nodi corrispondenti.
 *
 * Nota sull'endpoint: ?wc-ajax=add_to_cart IGNORA variation_id/variation[] e
 * legge solo product_id. Una variazione e' essa stessa un prodotto (type
 * 'variation'), quindi si passa IL variation_id COME product_id.
 */
(function () {
	'use strict';

	var cfg = window.hmMinicart || {};

	// ─── L'HTML puo' essere vecchio ───────────────────────────────────────
	//
	// Il numero dell'header e il carrello a blocchi nascono nell'HTML. Se
	// quell'HTML arriva da una cache — la cache di pagina del server, o il
	// back/forward del browser, che WooCommerce 10.x lascia attivo di proposito
	// per gli ospiti anche su carrello e checkout — racconta il carrello di un
	// altro momento, o di un altro visitatore: "1" nell'header e "Il tuo
	// carrello e' vuoto" in pagina.
	//
	// Il cookie woocommerce_cart_hash invece e' sempre quello vero di QUESTO
	// browser. Si confronta con l'impronta scritta nell'HTML (hm_cart_count_html
	// in inc/header-render.php): uguali = niente da fare, nessuna richiesta.
	function cookie(nome) {
		var m = document.cookie.match('(?:^|; )' + nome + '=([^;]*)');
		return m ? decodeURIComponent(m[1]) : '';
	}

	function htmlVecchio() {
		var el = document.querySelector('[data-hm-cart-hash]');
		return !!el && el.getAttribute('data-hm-cart-hash') !== cookie('woocommerce_cart_hash');
	}

	// Carrello e checkout sono blocchi React che partono dai dati stampati
	// nella pagina: un fragment non li aggiorna, va ricaricata la pagina.
	var paginaCarrello = document.body.classList.contains('woocommerce-cart') ||
	                     document.body.classList.contains('woocommerce-checkout');

	// Una volta sola per coppia di impronte: se una cache del server servisse
	// SEMPRE lo stesso HTML vecchio, ricaricare non lo cambierebbe e la pagina
	// entrerebbe in un giro infinito di reload.
	function riallinea() {
		if (!htmlVecchio()) return;
		if (paginaCarrello) {
			var chiave = 'hm_cart_reload:' + cookie('woocommerce_cart_hash');
			try {
				if (window.sessionStorage.getItem(chiave)) return;
				window.sessionStorage.setItem(chiave, '1');
			} catch (e) { return; }   // senza sessionStorage niente reload: meglio vecchio che in loop
			window.location.reload();
			return;
		}
		refresh();
	}

	var drawer = document.querySelector('[data-hm-minicart]');
	if (!drawer) return;

	var panel   = drawer.querySelector('.hm-minicart__panel');
	var openers = Array.prototype.slice.call(document.querySelectorAll('[data-hm-cart-open]'));
	var cartLabel = document.querySelector('[data-hm-cart-label]');
	var returnFocus = null;

	// ─── Fragment refresh ─────────────────────────────────────────────────
	// Ogni valore ri-contiene il proprio selettore, quindi outerHTML lo ritrova
	// al giro dopo. I listener su close/remove sono per delega (vedi sotto),
	// quindi sopravvivono alla sostituzione del contenuto.
	function applyFragments(fragments) {
		// il dataLayer (datalayer-ecommerce.js) legge da qui l'item aggiunto/rimosso
		if (fragments) document.dispatchEvent(new CustomEvent('hm:fragments', { detail: fragments }));
		if (!fragments) return;
		Object.keys(fragments).forEach(function (sel) {
			document.querySelectorAll(sel).forEach(function (node) {
				node.outerHTML = fragments[sel];
			});
		});
		// l'aria-label dell'icona carrello: copiata dal carrier nascosto
		var aria = document.querySelector('[data-hm-cart-aria]');
		if (aria && cartLabel) cartLabel.setAttribute('aria-label', aria.textContent.trim());

		// i bottoni del footer del drawer arrivano col markup roll dal server:
		// hm-buttons.js rifa' il controllo etichetta-a-capo
		document.dispatchEvent(new CustomEvent('hm:buttons:refresh'));
	}

	// stato "in corso" del sistema bottoni sulle azioni di rete
	function setBusy(el, on) {
		if (!el) return;
		el.classList.toggle('is-busy', !!on);
		if (on) el.setAttribute('aria-busy', 'true');
		else el.removeAttribute('aria-busy');
	}

	function refresh() {
		return fetch(cfg.refreshUrl, { method: 'GET', credentials: 'same-origin' })
			.then(function (r) { return r.json(); })
			.then(function (d) { applyFragments(d && d.fragments); })
			.catch(function () {
				// rete offline o risposta non valida: il chiamante apre comunque
				// il drawer (vedi .finally nel wire-up), che restera' con
				// l'ultimo contenuto noto in pagina - stale ma non rotto
			});
	}

	// ─── Apertura / chiusura ──────────────────────────────────────────────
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
		// coordinamento: chiude ricerca/mega dell'header (vedi hm-header.js).
		// drawer nav e mini-cart non possono essere aperti insieme (z-index).
		document.dispatchEvent(new CustomEvent('hm:panel-open', { detail: 'minicart' }));

		returnFocus = trigger || null;
		drawer.hidden = false;
		void drawer.offsetWidth;                    // forza il reflow prima della transizione
		drawer.classList.add('is-open');
		document.body.style.overflow = 'hidden';
		openers.forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });

		// focus() a t=0 e' un no-op se il pannello non e' ancora interattivo:
		// si rimanda al frame successivo (stessa insidia gia' vista sul drawer)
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
		}, 350);
		if (restore && trigger) trigger.focus();
	}

	// ─── Conferma dopo l'aggiunta ─────────────────────────────────────────
	// Su desktop si apre il drawer. Sotto i 768px (breakpoint md di Bootstrap,
	// lo stesso del tema) il drawer copre tutta la scheda: chi vuole aggiungere
	// anche un secondo colore dovrebbe prima chiuderlo. Li' basta un toast
	// "Tokyo aggiunto al carrello" col link al carrello; il contatore
	// nell'header, aggiornato dai fragment, e' il secondo segnale.
	var MOBILE = '(max-width: 767.98px)';

	function confermaAggiunta() {
		var mobile = window.matchMedia && window.matchMedia(MOBILE).matches;
		if (!mobile || !window.hmToast) {
			open(null);
			return;
		}
		var l = cfg.labels || {};
		var titolo = document.querySelector('.hm-pinfo__title');   // il modello, senza variante: "Tokyo"
		var nome = titolo ? titolo.textContent.trim() : '';
		var testo = (l.aggiunto || '{nome}').replace('{nome}', nome).trim();
		window.hmToast.show(testo, { linkUrl: cfg.cartUrl, linkLabel: l.vaiAlCarrello });
	}

	// ─── Aggiunta dalla scheda prodotto ───────────────────────────────────
	function bindAddToCart() {
		var form = document.querySelector('.variations_form');
		if (!form || !cfg.addUrl) return;

		form.addEventListener('submit', function (e) {
			var vidInput = form.querySelector('input[name="variation_id"]');
			var vid = vidInput ? parseInt(vidInput.value, 10) : 0;

			// nessuna variante scelta: lascia la validazione nativa di WooCommerce
			if (!vid) return;

			e.preventDefault();

			// feedback immediato tra il click e l'apertura del drawer, e niente
			// doppio submit: il bottone resta spento fino all'esito
			var addBtn = form.querySelector('.single_add_to_cart_button');
			if (addBtn && addBtn.classList.contains('is-busy')) return;
			setBusy(addBtn, true);

			var qtyInput = form.querySelector('input[name="quantity"]');
			var qty = qtyInput ? (parseInt(qtyInput.value, 10) || 1) : 1;

			var body = new URLSearchParams();
			body.set('product_id', vid);            // la variazione va passata come product_id
			body.set('quantity', qty);

			fetch(cfg.addUrl, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body: body.toString()
			})
				.then(function (r) { return r.json(); })
				.then(function (d) {
					if (!d || d.error || !d.fragments) {
						// errore lato WooCommerce (prima che l'aggiunta sia avvenuta):
						// fallback al submit nativo (reload); il busy resta acceso
						// fino al reload, coerente col caricamento pagina
						form.submit();
						return;
					}
					// a questo punto il prodotto e' GIA' stato aggiunto lato server:
					// applyFragments/open sono solo aggiornamento UI. Isolati in un
					// try/catch cosi' un loro errore non raggiunge il .catch sotto,
					// che altrimenti li scambierebbe per un fallimento di rete e
					// richiamerebbe form.submit(), causando una SECONDA aggiunta
					// reale al carrello (doppio add: uno via AJAX, uno via reload)
					try {
						applyFragments(d.fragments);
						confermaAggiunta();
					} catch (uiError) {
						// al peggio il drawer non si aggiorna/apre: niente re-submit,
						// l'aggiunta lato server resta comunque valida
					}
					setBusy(addBtn, false);
				})
				.catch(function () {
					// rete irraggiungibile o JSON non parsabile PRIMA dell'aggiunta:
					// qui il fallback e' sicuro, il server non ha ancora aggiunto nulla
					form.submit();
				});
		});
	}

	// ─── Rimozione (per delega, sopravvive al refresh del contenuto) ───────
	function bindDelegation() {
		drawer.addEventListener('click', function (e) {
			var closeBtn = e.target.closest('[data-hm-minicart-close]');
			if (closeBtn) { e.preventDefault(); close(); return; }

			var removeBtn = e.target.closest('[data-hm-minicart-remove]');
			if (removeBtn) {
				e.preventDefault();
				if (removeBtn.classList.contains('is-busy')) return;   // doppio click
				var key = removeBtn.getAttribute('data-hm-minicart-remove');
				if (!key || !cfg.removeUrl) return;

				setBusy(removeBtn, true);   // il nodo sparisce col refresh dei fragment

				var body = new URLSearchParams();
				body.set('cart_item_key', key);

				fetch(cfg.removeUrl, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
					body: body.toString()
				})
					.then(function (r) { return r.json(); })
					.then(function (d) { applyFragments(d && d.fragments); })
					.catch(function () { setBusy(removeBtn, false); /* al peggio il carrello resta invariato a schermo */ });
			}
		});
	}

	// ─── Wire-up ──────────────────────────────────────────────────────────
	openers.forEach(function (b) {
		b.setAttribute('aria-expanded', 'false');
		b.addEventListener('click', function (e) {
			e.preventDefault();                     // l'href /cart/ resta il fallback no-JS
			refresh().finally(function () { open(b); });
		});
	});

	document.addEventListener('keydown', function (e) {
		if (!drawer.classList.contains('is-open')) return;
		if (e.key === 'Escape') { close(); return; }
		if (e.key === 'Tab') trapTab(e);
	});

	// se un altro pannello si apre, il mini-cart si chiude (simmetria del
	// coordinamento; in pratica irraggiungibile per z-index, ma innocuo)
	document.addEventListener('hm:panel-open', function (e) {
		if (e.detail !== 'minicart') close();
	});

	bindAddToCart();
	bindDelegation();

	riallinea();
	// pagina ripescata dal back/forward cache: lo script non rigira, l'evento si'
	window.addEventListener('pageshow', function (e) { if (e.persisted) riallinea(); });
})();
