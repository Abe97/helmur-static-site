/**
 * Anteprima live della ricerca prodotti.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * PERCHE' LA RICERCA E' QUI E NON SUL SERVER
 *
 * Il catalogo e' piccolo: l'indice completo (nome, colori, categoria, prezzo,
 * foto, url) arriva in una sola richiesta al primo click sulla lente, e da li'
 * in poi ogni tasto e' un filtro su un array in memoria. Nessuna richiesta per
 * lettera, nessuna attesa, e nessun limite di tre caratteri: con una sola
 * lettera l'anteprima ha gia' qualcosa da dire.
 *
 * L'indice si scarica quando si APRE il pannello, non al caricamento della
 * pagina: cosi' non pesa su chi non cerca, e parte mentre le dita stanno
 * ancora andando sulla tastiera.
 *
 * Il form sotto continua a funzionare da solo: senza JS, o mentre l'indice sta
 * arrivando, si preme Invio e si finisce sulla pagina dei risultati di sempre.
 */
( function () {
	'use strict';

	var cfg = window.hmSearchCfg || {};

	var pannello = document.querySelector( '[data-hm-search-panel]' );
	var input    = document.querySelector( '[data-hm-search-input]' );
	var box      = document.querySelector( '[data-hm-search-results]' );
	var lista    = document.querySelector( '[data-hm-search-list]' );
	var stato    = document.querySelector( '[data-hm-search-status]' );
	var tutti    = document.querySelector( '[data-hm-search-all]' );

	if ( ! pannello || ! input || ! box || ! lista ) { return; }

	var MAX     = 6;   // righe mostrate: oltre, si va alla pagina dei risultati
	var SUGGER  = 3;   // capi proposti quando non si trova niente

	var indice   = null;
	var caricato = false;
	var attivo   = -1;  // riga evidenziata dalle frecce

	/**
	 * Minuscolo e senza accenti: chi cerca "caffe" deve trovare "Caffè", e chi
	 * scrive "CAPPOTTI" la stessa cosa di "cappotti".
	 */
	function piatto( testo ) {
		return String( testo || '' )
			.toLowerCase()
			.normalize( 'NFD' )
			.replace( /[\u0300-\u036f]/g, '' )
			.trim();
	}

	/** Vero se una delle parole di `campo` comincia per `q`. */
	function iniziaPer( campo, q ) {
		var parole = piatto( campo ).split( /[\s\-\/]+/ );
		for ( var i = 0; i < parole.length; i++ ) {
			if ( parole[ i ].indexOf( q ) === 0 ) { return true; }
		}
		return false;
	}

	/**
	 * I capi che corrispondono, in ordine di pertinenza.
	 *
	 * Prima chi ha il NOME che comincia cosi' (chi scrive "at" cerca Atene, non
	 * un capo antracite), poi il colore, poi la categoria. A parita' resta
	 * l'ordine alfabetico dell'indice.
	 */
	function cerca( q ) {
		var nome = [], colore = [], categoria = [];

		for ( var i = 0; i < indice.length; i++ ) {
			var v = indice[ i ];

			if ( iniziaPer( v.nome, q ) ) { nome.push( { v: v, perche: '' } ); continue; }

			var c = trovaColore( v.colori, q );
			if ( c ) { colore.push( { v: v, perche: c } ); continue; }

			if ( iniziaPer( v.cat, q ) ) { categoria.push( { v: v, perche: v.cat } ); }
		}

		return nome.concat( colore, categoria );
	}

	/** Il primo colore del capo che comincia per q, se c'e'. */
	function trovaColore( colori, q ) {
		for ( var i = 0; i < ( colori || [] ).length; i++ ) {
			if ( iniziaPer( colori[ i ], q ) ) { return colori[ i ]; }
		}
		return '';
	}

	function riga( v, perche, indiceRiga ) {
		var li = document.createElement( 'li' );
		li.className = 'hm-search__item';
		li.setAttribute( 'role', 'option' );
		li.setAttribute( 'aria-selected', 'false' );
		li.dataset.index = String( indiceRiga );

		var a = document.createElement( 'a' );
		a.className = 'hm-search__link';
		a.href = v.url;

		var img = document.createElement( 'img' );
		img.className = 'hm-search__img';
		img.src = v.img;
		img.alt = '';
		img.width = 48;
		img.height = 64;
		img.loading = 'lazy';
		img.decoding = 'async';

		var testo = document.createElement( 'span' );
		testo.className = 'hm-search__text';

		var nome = document.createElement( 'span' );
		nome.className = 'hm-search__name';
		nome.textContent = v.nome;

		var meta = document.createElement( 'span' );
		meta.className = 'hm-search__meta';
		// `perche'` dice per quale motivo la riga e' qui: il colore che ha fatto
		// match, o la categoria. Su corrispondenza di nome basta la categoria.
		meta.textContent = perche || v.cat;

		testo.appendChild( nome );
		testo.appendChild( meta );

		var prezzo = document.createElement( 'span' );
		prezzo.className = 'hm-search__price';
		// Markup generato da WooCommerce (range, prezzo barrato), non dall'utente.
		// vuoto per chi non vede i prezzi (inc/prezzi-paese.php toglie il campo dall'indice)
		prezzo.innerHTML = v.prezzo || '';

		a.appendChild( img );
		a.appendChild( testo );
		a.appendChild( prezzo );
		li.appendChild( a );

		return li;
	}

	function svuota() {
		lista.textContent = '';
		if ( tutti ) { tutti.hidden = true; tutti.textContent = ''; }
		attivo = -1;
	}

	function mostraNiente( q ) {
		svuota();

		var li = document.createElement( 'li' );
		li.className = 'hm-search__empty';
		li.textContent = ( cfg.nessuno || 'Nessun capo per «%s»' ).replace( '%s', q );
		lista.appendChild( li );

		// Un vicolo cieco fa uscire dal sito: si propone qualcosa da guardare.
		if ( indice.length ) {
			var titolo = document.createElement( 'li' );
			titolo.className = 'hm-search__group';
			titolo.textContent = cfg.suggeriti || 'Guarda intanto';
			lista.appendChild( titolo );

			for ( var i = 0; i < Math.min( SUGGER, indice.length ); i++ ) {
				lista.appendChild( riga( indice[ i ], '', i ) );
			}
		}

		annuncia( 0 );
	}

	function annuncia( n ) {
		if ( ! stato ) { return; }
		stato.textContent = n === 1
			? ( cfg.unRisultato || '1 capo trovato' )
			: ( cfg.nRisultati || '%d capi trovati' ).replace( '%d', n );
	}

	function disegna( q ) {
		if ( ! indice ) { return; }

		var trovati = cerca( q );

		if ( ! trovati.length ) {
			mostraNiente( q );
			box.hidden = false;
			return;
		}

		svuota();

		var quanti = Math.min( MAX, trovati.length );
		for ( var i = 0; i < quanti; i++ ) {
			lista.appendChild( riga( trovati[ i ].v, trovati[ i ].perche, i ) );
		}

		if ( trovati.length > quanti && tutti ) {
			tutti.textContent = '';

			var a = document.createElement( 'a' );
			a.href = ( cfg.urlRicerca || '/' ) + '?post_type=product&s=' + encodeURIComponent( q );
			a.textContent = ( cfg.vediTutti || 'Vedi tutti i %d risultati' ).replace( '%d', trovati.length );
			tutti.appendChild( a );
			tutti.hidden = false;
		} else if ( tutti ) {
			tutti.hidden = true;
		}

		annuncia( trovati.length );
		box.hidden = false;
	}

	function chiudiRisultati() {
		box.hidden = true;
		svuota();
	}

	// ── navigazione da tastiera ───────────────────────────────────────────────

	function righeNavigabili() {
		return lista.querySelectorAll( '.hm-search__item' );
	}

	function evidenzia( n ) {
		var righe = righeNavigabili();
		if ( ! righe.length ) { return; }

		if ( n < 0 ) { n = righe.length - 1; }
		if ( n >= righe.length ) { n = 0; }

		for ( var i = 0; i < righe.length; i++ ) {
			var sel = i === n;
			righe[ i ].classList.toggle( 'is-active', sel );
			righe[ i ].setAttribute( 'aria-selected', sel ? 'true' : 'false' );
		}

		attivo = n;
		righe[ n ].scrollIntoView( { block: 'nearest' } );
	}

	input.addEventListener( 'keydown', function ( e ) {
		if ( box.hidden ) { return; }

		if ( e.key === 'ArrowDown' ) { e.preventDefault(); evidenzia( attivo + 1 ); return; }
		if ( e.key === 'ArrowUp' )   { e.preventDefault(); evidenzia( attivo - 1 ); return; }

		if ( e.key === 'Enter' && attivo > -1 ) {
			var riga = righeNavigabili()[ attivo ];
			var link = riga && riga.querySelector( 'a' );
			if ( link ) { e.preventDefault(); window.location.href = link.href; }
			return;
		}

		if ( e.key === 'Escape' ) { chiudiRisultati(); }
	} );

	// ── indice e digitazione ──────────────────────────────────────────────────

	function carica() {
		if ( caricato ) { return Promise.resolve(); }
		caricato = true;

		return window.fetch( cfg.restUrl, { credentials: 'same-origin' } )
			.then( function ( r ) { return r.ok ? r.json() : []; } )
			.then( function ( dati ) {
				indice = Array.isArray( dati ) ? dati : [];
				// Se nel frattempo si e' gia' scritto qualcosa, si disegna subito.
				var q = piatto( input.value );
				if ( q ) { disegna( q ); }
			} )
			.catch( function () {
				// L'indice non e' arrivato: il form resta quello che era.
				indice = null;
				caricato = false;
			} );
	}

	input.addEventListener( 'input', function () {
		var q = piatto( input.value );

		if ( ! q ) { chiudiRisultati(); return; }
		if ( ! indice ) { carica(); return; }

		disegna( q );
	} );

	// L'apertura del pannello e' gestita da hm-header.js: qui si osserva
	// l'attributo hidden per sapere quando cominciare a scaricare l'indice.
	new MutationObserver( function () {
		if ( pannello.hasAttribute( 'hidden' ) ) {
			chiudiRisultati();
		} else {
			carica();
		}
	} ).observe( pannello, { attributes: true, attributeFilter: [ 'hidden' ] } );

	// Il pannello potrebbe essere gia' aperto (ritorno indietro nel browser).
	if ( ! pannello.hasAttribute( 'hidden' ) ) { carica(); }
} )();
