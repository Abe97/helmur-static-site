/**
 * Accordion FAQ (task #24) — comportamento dei moduli [data-hm-faq-accordion].
 *
 * Stesso pattern dell'accordion scheda prodotto (hm-variants.js): button con
 * aria-expanded + pannello che si apre in 320ms, ESCLUSIVO per modulo (aprire
 * un pannello chiude gli altri dello stesso modulo, non quelli di altri moduli
 * in pagina).
 *
 * Lo stato e' la classe .is-open, non l'attributo `hidden`: `hidden` e'
 * display:none e non si anima — si spegne e si accende. L'apertura morbida e'
 * la stessa della scheda prodotto e vive nello stesso CSS (.hm-acc--js in
 * _single-product.scss), perche' e' lo stesso accordion: qui cambia solo chi
 * lo piloti.
 * Tastiera: sono <button> nativi, Tab/Invio/Spazio funzionano da soli.
 *
 * Deep-link: se l'URL porta l'anchor di un item (#faq-{id}), il pannello si
 * apre da solo e la pagina scorre lì (anche su hashchange).
 */
(function () {
	'use strict';

	function chiudi(triggers) {
		triggers.forEach(function (btn) {
			var p = document.getElementById(btn.getAttribute('aria-controls'));
			btn.setAttribute('aria-expanded', 'false');
			if (p) p.classList.remove('is-open');
		});
	}

	function apri(btn) {
		var panel = document.getElementById(btn.getAttribute('aria-controls'));
		btn.setAttribute('aria-expanded', 'true');
		if (panel) panel.classList.add('is-open');
	}

	function initModulo(root) {
		var triggers = Array.prototype.slice.call(root.querySelectorAll('[data-hm-faq-trigger]'));

		// La classe sulla radice PRIMA di togliere `hidden`: e' quella a portarsi
		// dietro display:grid e altezza zero. Nell'ordine inverso i pannelli
		// chiusi lampeggerebbero aperti per un fotogramma.
		//
		// Senza questo file non succede niente di tutto cio' e i pannelli
		// restano come il PHP li ha stampati: tutti chiusi con `hidden`.
		root.classList.add('hm-acc--js');

		triggers.forEach(function (btn) {
			var p = document.getElementById(btn.getAttribute('aria-controls'));
			if (!p) return;
			p.classList.toggle('is-open', btn.getAttribute('aria-expanded') === 'true');
			p.hidden = false;
		});

		triggers.forEach(function (btn) {
			btn.addEventListener('click', function () {
				var aperto = btn.getAttribute('aria-expanded') === 'true';
				chiudi(triggers);            // esclusivo dentro questo modulo
				if (!aperto) apri(btn);
			});
		});
	}

	// #faq-{id} nell'URL: apre il pannello giusto e scorre all'item
	function deepLink() {
		var hash = window.location.hash;
		if (!hash || hash.indexOf('#faq-') !== 0) return;

		var item = document.getElementById(hash.slice(1));
		if (!item) return;
		var btn = item.querySelector('[data-hm-faq-trigger]');
		if (!btn) return;

		var root = item.closest('[data-hm-faq-accordion]');
		if (root) chiudi(Array.prototype.slice.call(root.querySelectorAll('[data-hm-faq-trigger]')));
		apri(btn);
		item.scrollIntoView({ block: 'start' });   // :target ha già scroll-margin-top (_legal.scss)
	}

	function init() {
		var moduli = document.querySelectorAll('[data-hm-faq-accordion]');
		if (!moduli.length) return;
		moduli.forEach(initModulo);
		deepLink();
		window.addEventListener('hashchange', deepLink);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
