/**
 * Tile editoriale dell'archivio — foto alta quanto quella delle card.
 *
 * La tile occupa due colonne della .hm-grid. La sua foto deve finire alla
 * stessa altezza della foto delle card vicine, cosi' titolo e CTA stanno in
 * riga con nome e prezzo delle card. Si misura la foto di una card vera
 * (.hm-product-card__media, che il CSS tiene in $hm-foto-prodotto) e si scrive
 * l'altezza in --hm-tile-media-h sulla griglia: la tile la legge, e in
 * larghezza la foto si stira sulle due colonne (object-fit: cover).
 *
 * ResizeObserver sulla card misurata: segue resize, rotazione e breakpoint
 * senza ascoltare window. Le card appese da "Carica altri" hanno la stessa
 * misura, quindi non serve rimisurare su hm:grid-append.
 */
(function () {
	'use strict';

	var grid = document.querySelector('.hm-grid');
	// niente controllo sulla presenza di una tile: puo' arrivare dopo, con una
	// pagina di "Carica altri"
	if (!grid) return;

	var media = grid.querySelector('.hm-product-card__media');
	if (!media) return;

	function applica() {
		var h = media.getBoundingClientRect().height;
		if (h > 0) grid.style.setProperty('--hm-tile-media-h', h + 'px');
	}

	applica();

	if ('ResizeObserver' in window) {
		new ResizeObserver(applica).observe(media);
	} else {
		window.addEventListener('resize', applica);
	}
})();
