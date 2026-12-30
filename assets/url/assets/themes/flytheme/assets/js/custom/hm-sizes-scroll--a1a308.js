/**
 * Selettore taglie: barra di avanzamento della riga scorrevole.
 *
 * Sotto i 480px le taglie non vanno più a capo — la lista diventa una riga
 * sola che scorre in orizzontale (CSS, in _single-product.scss). Una riga che
 * scorre senza dirlo è una riga che sembra finita: questo script accende la
 * barra sotto i quadratini e la muove, così si vede che a destra c'è altro.
 *
 * LA BARRA È QUELLA DEI CAROSELLI. Stesso markup, stesso CSS, stessa formula:
 * la fill parte larga quanto la porzione visibile e cresce fino al 100% man
 * mano che si scorre (vedi updateProgress in ns-swiper.js). Solo larghezza,
 * nessuna traslazione — è la convenzione del tema e cambiarla qui avrebbe
 * dato due barre che si muovono in modo diverso nella stessa pagina.
 *
 * QUANDO NON COMPARE
 * Solo se c'è davvero qualcosa da scorrere (`scrollWidth > clientWidth + 2`).
 * Quindi mai su desktop, e mai sui prodotti con poche taglie: Braies ne ha 4 e
 * ci stanno, Nottingham ne ha una sola. Il controllo si rifà al resize e ogni
 * volta che hm-variants.js ridisegna i bottoni.
 *
 * NON TOCCA LA SELEZIONE. I bottoni, `data-hm-size`, `aria-pressed` e lo stato
 * esaurito restano di hm-variants.js: qui si legge soltanto.
 */
(function () {
	'use strict';

	var LENTO = window.matchMedia
		? window.matchMedia('(prefers-reduced-motion: reduce)')
		: { matches: false };

	var liste = [];

	function avvia(ul) {

		var gruppo = ul.parentNode;
		if (!gruppo) return;

		var barra = gruppo.querySelector('.hm-sizes__progress');
		var fill  = barra && barra.querySelector('.ns-swiper-progress-fill');
		if (!barra || !fill) return;

		/** C'è qualcosa da scorrere? I 2px sono il margine per gli arrotondamenti. */
		function scorre() {
			return ul.scrollWidth > ul.clientWidth + 2;
		}

		function disegna() {

			if (!scorre()) {
				barra.hidden = true;
				return;
			}

			barra.hidden = false;

			// Stessa formula di ns-swiper.js: visibile + progresso * il resto.
			var visibile = Math.min(1, ul.clientWidth / ul.scrollWidth);
			var corsa    = ul.scrollWidth - ul.clientWidth;
			var p        = corsa > 0 ? Math.min(1, Math.max(0, ul.scrollLeft / corsa)) : 0;

			fill.style.width = ((visibile + p * (1 - visibile)) * 100) + '%';
		}

		/**
		 * Porta una taglia al centro della riga.
		 *
		 * ⚠ Non `scrollIntoView`. Quello scorre TUTTI gli antenati scrollabili,
		 *   documento compreso: su una scheda prodotto il selettore taglie sta
		 *   sotto la piega, e aprire un link `?taglia=48` avrebbe fatto saltare
		 *   la pagina giù al selettore prima ancora che si vedesse il capo.
		 *   Qui si muove solo `scrollLeft` della lista, che è l'unica cosa che
		 *   deve muoversi.
		 */
		function centra(bottone, animato) {

			if (!bottone || !scorre()) return;

			var cella = bottone.parentNode || bottone;
			var meta  = (ul.clientWidth - cella.offsetWidth) / 2;
			var dove  = Math.max(0, Math.min(cella.offsetLeft - meta, ul.scrollWidth - ul.clientWidth));

			if (animato && !LENTO.matches && typeof ul.scrollTo === 'function') {
				ul.scrollTo({ left: dove, behavior: 'smooth' });
			} else {
				ul.scrollLeft = dove;
			}

			disegna();
		}

		ul.addEventListener('scroll', disegna, { passive: true });

		// hm-variants.js può ridisegnare i bottoni quando cambia il colore
		// (taglie diverse, o esaurite): la barra si rifà i conti da sola.
		if ('MutationObserver' in window) {
			new MutationObserver(disegna).observe(ul, { childList: true });
		}

		// La taglia consigliata dal sizefinder deve restare sotto gli occhi:
		// la selezione la fa hm-variants.js, qui si porta solo in vista.
		document.addEventListener('hm:taglia-consigliata-esito', function (e) {
			if (!e.detail || 'selezionata' !== e.detail.esito) return;
			centra(ul.querySelector('[aria-pressed="true"]'), true);
		});

		liste.push({ ul: ul, disegna: disegna, centra: centra });

		disegna();

		// All'avvio, senza animazione: se si arriva da un link con la taglia
		// già scelta, quella dev'essere visibile subito, non dopo uno scorrimento.
		centra(ul.querySelector('[aria-pressed="true"]'), false);
	}

	// Il resize cambia sia se la riga scorre sia di quanto: si rifà tutto,
	// ma non a ogni pixel trascinato.
	var attesa;
	window.addEventListener('resize', function () {
		clearTimeout(attesa);
		attesa = setTimeout(function () {
			liste.forEach(function (l) { l.disegna(); });
		}, 150);
	});

	function tutte() {
		var trovate = document.querySelectorAll('[data-hm-sizes]');
		for (var i = 0; i < trovate.length; i++) avvia(trovate[i]);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', tutte);
	} else {
		tutte();
	}
})();
