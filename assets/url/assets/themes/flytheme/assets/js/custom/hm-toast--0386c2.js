/**
 * hm-toast — il messaggio di conferma breve, in basso al centro.
 *
 * UN modulo, piu' consumatori: la wishlist ("Aggiunto alla wishlist") e, su
 * mobile, l'aggiunta al carrello dalla scheda ("Tokyo aggiunto al carrello",
 * al posto del drawer). Nessuno dei due costruisce il proprio toast.
 *
 *   window.hmToast.show( testo, { linkUrl, linkLabel } )
 *
 * Il contenitore e' aria-live e resta nel DOM: gli screen reader annunciano
 * ogni toast inserito dopo. Ogni toast resta 6 secondi, si chiude dalla X.
 * Etichetta della X da hmToastCfg (ft_t in inc/scripts.php); lo stile sta in
 * sass/custom/_wishlist.scss (.hm-toast-stack, .hm-toast).
 */
(function () {
	'use strict';

	var cfg = window.hmToastCfg || {};
	var DURATA_MS = 6000;

	/** Il contenitore in basso al centro, creato la prima volta che serve. */
	function stack() {
		var s = document.querySelector('.hm-toast-stack');
		if (!s) {
			s = document.createElement('div');
			// aria-live sul CONTENITORE, presente da subito: gli screen reader
			// annunciano i toast inseriti dopo. In basso centrato, ma GRANDE
			// e per 6s (iterazione con l'utente: centro schermo troppo, basso
			// piccolo troppo poco).
			s.className = 'hm-toast-stack position-fixed bottom-0 start-50 translate-middle-x d-flex flex-column align-items-center';
			s.setAttribute('aria-live', 'polite');
			document.body.appendChild(s);
		}
		return s;
	}

	/**
	 * Mostra un toast.
	 *
	 * @param {string} testo
	 * @param {{linkUrl?: string, linkLabel?: string}} [opz] link a destra del testo (es. "Vai al carrello")
	 */
	function show(testo, opz) {
		opz = opz || {};
		var el = document.createElement('div');
		el.className = 'hm-toast d-flex align-items-center bg-white';
		el.setAttribute('role', 'status');

		var span = document.createElement('span');
		span.textContent = testo;
		el.appendChild(span);

		if (opz.linkUrl && opz.linkLabel) {
			var a = document.createElement('a');
			a.className = 'hm-toast__link';
			a.href = opz.linkUrl;
			a.textContent = opz.linkLabel;
			el.appendChild(a);
		}

		var close = document.createElement('button');
		close.type = 'button';
		close.className = 'hm-toast__close btn p-0 border-0';
		close.setAttribute('aria-label', (cfg.labels && cfg.labels.chiudi) || 'Chiudi');
		close.innerHTML = '×';
		close.addEventListener('click', function () { via(); });
		el.appendChild(close);

		stack().appendChild(el);
		requestAnimationFrame(function () { el.classList.add('is-in'); });

		var timer = setTimeout(via, DURATA_MS);

		function via() {
			clearTimeout(timer);
			el.classList.remove('is-in');
			setTimeout(function () { el.remove(); }, 300);
		}

		return el;
	}

	window.hmToast = { show: show };
})();
