/**
 * hm-loadmore — "Carica altri" dell'archivio prodotti.
 *
 * Il bottone e' un <a> alla pagina successiva (crawlabile, funziona senza JS:
 * naviga alla pagina classica). Qui lo si intercetta: fetch della pagina,
 * append dei figli della .hm-grid (card E tile editoriali: il server le
 * inietta gia' ai posti giusti sull'indice assoluto) e sostituzione di
 * contatore, progress e link col blocco della pagina caricata.
 *
 * Le card appese vengono annunciate con l'evento `hm:grid-append` (detail:
 * array di nodi) per chi osserva le card al load — oggi hm-card-media.js.
 */
(function () {
	'use strict';

	function init() {
		var box = document.querySelector('[data-hm-loadmore]');
		if (!box) return;
		var grid = document.querySelector('.hm-grid');
		if (!grid) return;

		box.addEventListener('click', function (e) {
			var next = e.target.closest('[data-hm-loadmore-next]');
			if (!next || next.classList.contains('is-loading')) return;
			e.preventDefault();

			next.classList.add('is-loading');
			next.setAttribute('aria-busy', 'true');

			window.fetch(next.href, { credentials: 'same-origin' })
				.then(function (r) {
					if (!r.ok) throw new Error(r.status);
					return r.text();
				})
				.then(function (html) {
					var doc = new window.DOMParser().parseFromString(html, 'text/html');
					var newGrid = doc.querySelector('.hm-grid');
					var newBox  = doc.querySelector('[data-hm-loadmore]');
					if (!newGrid) throw new Error('no-grid');

					var aggiunti = Array.prototype.slice.call(newGrid.children);
					aggiunti.forEach(function (el) { grid.appendChild(el); });

					// contatore + progress + prossimo link arrivano gia' pronti
					// dalla pagina caricata: si sostituisce il blocco intero
					if (newBox) {
						while (box.firstChild) box.removeChild(box.firstChild);
						Array.prototype.slice.call(newBox.childNodes).forEach(function (n) {
							box.appendChild(n);
						});
						// il nuovo "Carica altri" arriva col markup roll dal server:
						// hm-buttons.js rifa' il controllo etichetta-a-capo
						document.dispatchEvent(new CustomEvent('hm:buttons:refresh'));
					} else {
						box.remove();
					}

					document.dispatchEvent(new CustomEvent('hm:grid-append', {
						detail: aggiunti.filter(function (el) {
							return el.classList.contains('hm-product-card') || el.querySelector('.hm-product-card');
						})
					}));
				})
				.catch(function () {
					// qualunque intoppo: si degrada alla navigazione classica
					window.location.href = next.href;
				});
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
