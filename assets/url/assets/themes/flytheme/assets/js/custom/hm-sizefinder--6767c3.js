/**
 * Guida alle taglie — tab a due viste + size finder (task #26).
 *
 * TUTTO CLIENT-SIDE: le tabelle taglie reali arrivano dal server come JSON
 * nel data-attribute del form (stessa fonte ACF della guida); il calcolo
 * avviene qui e NESSUN dato lascia il browser (niente fetch). Solo altezza,
 * peso e preferenza restano nel localStorage di questo browser, per non
 * riscriverli a ogni scheda.
 *
 * ── Algoritmo (semplice e onesto, facile da tarare) ──────────────────────────
 * 1. STATURA → riga base: la riga della tabella del genere scelto la cui
 *    fascia statura contiene l'altezza (fuori fascia: la riga più vicina).
 * 2. PESO → correzione di corporatura via BMI (le tabelle non hanno il peso;
 *    il BMI stima quanto il torace reale si discosta da quello "atteso" per
 *    l'altezza). Bande BMI_ADJUST qui sotto.
 * 3. PREFERENZA → Aderente −1 · Normale 0 · Comodo +1 (mezza scala
 *    dichiarata nel testo del risultato).
 * 4. Somma con clamp ai bordi della tabella; se si esce dalla tabella il
 *    risultato porta la nota "misure al limite".
 * L'ANNO DI NASCITA del riferimento grafico è omesso di proposito: le
 * tabelle non hanno una dimensione per età (vedi inc/sizeguide-page.php).
 */
(function () {
	'use strict';

	// bande BMI → scarti di taglia rispetto alla riga trovata per statura.
	// Tarabile: allargare/stringere le bande o gli scarti qui.
	var BMI_ADJUST = [
		{ max: 19,       adj: -1 },
		{ max: 25,       adj: 0 },
		{ max: 28,       adj: 1 },
		{ max: 31,       adj: 2 },
		{ max: Infinity, adj: 3 }
	];

	var PREF_ADJUST = { aderente: -1, normale: 0, comodo: 1 };

	function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

	// riga per statura: dentro fascia, altrimenti la più vicina
	function rigaPerStatura(righe, h) {
		for (var i = 0; i < righe.length; i++) {
			if (h >= righe[i].statura[0] && h <= righe[i].statura[1]) return i;
		}
		if (h < righe[0].statura[0]) return 0;
		if (h > righe[righe.length - 1].statura[1]) return righe.length - 1;
		// nei "buchi" tra fasce: la riga col centro fascia più vicino
		var best = 0, dist = Infinity;
		righe.forEach(function (r, i) {
			var centro = (r.statura[0] + r.statura[1]) / 2;
			if (Math.abs(h - centro) < dist) { dist = Math.abs(h - centro); best = i; }
		});
		return best;
	}

	function calcola(righe, h, kg, pref) {
		var base = rigaPerStatura(righe, h);
		var bmi = kg / Math.pow(h / 100, 2);
		var adj = BMI_ADJUST.find(function (b) { return bmi < b.max; }).adj;
		var idx = base + adj + (PREF_ADJUST[pref] || 0);
		var clamped = idx < 0 || idx > righe.length - 1;
		idx = clamp(idx, 0, righe.length - 1);
		return { riga: righe[idx], limite: clamped };
	}

	// ── Il contratto con la scheda prodotto ─────────────────────────────────
	//
	// Il finder non conosce hm-variants.js, e hm-variants.js non conosce il
	// finder: si parlano solo con due eventi sul document.
	//   → 'hm:taglia-consigliata'  { it: '44', taglia: 'M', genere: 'donna' }
	//     lanciato qui al click su "Seleziona la 44";
	//   ← 'hm:taglia-consigliata-esito'  { esito: 'selezionata'|'non_disponibile', it, taglia }
	//     lanciato dalla scheda, che sa se il capo ha quella taglia.
	// Senza la scheda (pagina guida) il bottone non esiste e non parte niente.

	var EVENTO       = 'hm:taglia-consigliata';
	var EVENTO_ESITO = 'hm:taglia-consigliata-esito';

	// Altezza, peso e preferenza restano in questo browser e basta, per non
	// doverli riscrivere a ogni scheda. Nessun dato lascia il browser.
	var MEMORIA = 'hm-sizefinder';

	function leggiMemoria() {
		try { return JSON.parse(window.localStorage.getItem(MEMORIA)) || {}; } catch (e) { return {}; }
	}

	function scriviMemoria(valori) {
		try { window.localStorage.setItem(MEMORIA, JSON.stringify(valori)); } catch (e) {}
	}

	/** Il testo di un bottone roll: le due copie dell'etichetta insieme. */
	function etichetta(btn, testo) {
		var copie = btn.querySelectorAll('.hm-btn__roll i');
		if (copie.length) copie.forEach(function (i) { i.textContent = testo; });
		else btn.textContent = testo;
		// il roll misura di nuovo se l'etichetta nuova va a capo (hm-buttons.js)
		document.dispatchEvent(new CustomEvent('hm:buttons:refresh'));
	}

	function conTaglia(testo, it) {
		return String(testo || '').replace('{taglia}', it);
	}

	function initFinder(form) {
		var dati, testi;
		try {
			dati = JSON.parse(form.getAttribute('data-hm-sizedata'));
			testi = JSON.parse(form.getAttribute('data-hm-sizetext'));
		} catch (e) { return; }

		var errore = form.querySelector('[data-hm-sizefinder-error]');
		var result = form.querySelector('[data-hm-sizefinder-result]');
		var outSize = form.querySelector('[data-hm-sizefinder-size]');
		var outNote = form.querySelector('[data-hm-sizefinder-note]');
		var seleziona = form.querySelector('[data-hm-sizefinder-seleziona]');
		var avviso = form.querySelector('[data-hm-sizefinder-avviso]');

		var consigliata = null;   // { it, taglia, genere } dell'ultimo calcolo riuscito
		var timerSelezionata = null;

		function nascondiSelezione() {
			consigliata = null;
			clearTimeout(timerSelezionata);
			if (seleziona) seleziona.hidden = true;
			if (avviso) avviso.hidden = true;
		}

		// i valori ricordati dall'ultima volta (anche di un'altra scheda)
		var ricordati = leggiMemoria();
		['altezza', 'peso', 'preferenza'].forEach(function (nome) {
			if (ricordati[nome] && form.elements[nome]) form.elements[nome].value = ricordati[nome];
		});

		// Cambiare una misura rende vecchio il consiglio a schermo: via il
		// risultato e il bottone, finche' non si ricalcola.
		['altezza', 'peso', 'preferenza'].forEach(function (nome) {
			var campo = form.elements[nome];
			if (!campo) return;
			campo.addEventListener('input', function () {
				result.hidden = true;
				errore.hidden = true;
				nascondiSelezione();
			});
		});

		form.addEventListener('submit', function (e) {
			e.preventDefault();   // nessuna richiesta di rete: tutto qui

			var genere = form.elements.genere.value;
			var h = parseFloat(form.elements.altezza.value);
			var kg = parseFloat(form.elements.peso.value);
			var pref = form.elements.preferenza.value;

			var righe = dati[genere] || [];
			var valido = righe.length && h >= 140 && h <= 210 && kg >= 40 && kg <= 160;

			nascondiSelezione();

			if (!valido) {
				result.hidden = true;
				errore.textContent = testi.errore;
				errore.hidden = false;
				return;
			}
			errore.hidden = true;

			var esito = calcola(righe, h, kg, pref);
			// maglieria: la taglia IT e' gia' la lettera (M, L…), niente "L (L)"
			outSize.textContent = esito.riga.it === esito.riga.taglia ? esito.riga.it : esito.riga.it + ' (' + esito.riga.taglia + ')';
			outNote.textContent = (testi[pref] || '') + (esito.limite ? ' ' + testi.limite : '');
			result.hidden = false;

			scriviMemoria({ altezza: form.elements.altezza.value, peso: form.elements.peso.value, preferenza: pref });

			if (seleziona) {
				consigliata = { it: String(esito.riga.it), taglia: String(esito.riga.taglia), genere: genere };
				etichetta(seleziona, conTaglia(testi.seleziona, consigliata.it));
				seleziona.hidden = false;
				// nel dialog il bottone puo' finire sotto il bordo del pannello:
				// lo si porta in vista, senza animazione
				seleziona.scrollIntoView({ block: 'nearest' });
			}
		});

		if (!seleziona) return;

		seleziona.addEventListener('click', function () {
			if (!consigliata) return;
			if (avviso) avviso.hidden = true;
			document.dispatchEvent(new CustomEvent(EVENTO, { detail: consigliata }));
		});

		document.addEventListener(EVENTO_ESITO, function (e) {
			var d = e.detail || {};
			if (!consigliata || d.it !== consigliata.it) return;

			if (d.esito === 'non_disponibile') {
				if (avviso) {
					avviso.textContent = conTaglia(testi.non_disponibile, consigliata.it);
					avviso.hidden = false;
				}
				return;
			}

			if (d.esito === 'selezionata') {
				// il cliente che riapre il dialog trova il risultato ancora li',
				// con la conferma per un attimo e poi il bottone di prima
				var it = consigliata.it;
				etichetta(seleziona, conTaglia(testi.selezionata, it));
				seleziona.classList.add('is-selezionata');
				clearTimeout(timerSelezionata);
				timerSelezionata = setTimeout(function () {
					seleziona.classList.remove('is-selezionata');
					etichetta(seleziona, conTaglia(testi.seleziona, it));
				}, 2000);
			}
		});
	}

	function initTabs(root) {
		var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-hm-tab]'));
		var viste = Array.prototype.slice.call(root.querySelectorAll('[data-hm-vista]'));

		function attiva(nome) {
			tabs.forEach(function (t) { t.setAttribute('aria-selected', t.getAttribute('data-hm-tab') === nome ? 'true' : 'false'); });
			viste.forEach(function (v) { v.hidden = v.getAttribute('data-hm-vista') !== nome; });
		}

		tabs.forEach(function (t) {
			t.addEventListener('click', function () { attiva(t.getAttribute('data-hm-tab')); });
		});

		// deep-link: /guida-alle-taglie/#trova-la-taglia apre direttamente il finder
		// (è l'anchor usata dal link "Qual è la mia taglia?" nel dialog della scheda)
		if (window.location.hash === '#trova-la-taglia') attiva('finder');
		window.addEventListener('hashchange', function () {
			if (window.location.hash === '#trova-la-taglia') attiva('finder');
		});
	}

	// Il form vive in due posti: la vista finder di /guida-alle-taglie/ e il
	// dialog "Guida alle taglie" della scheda prodotto. Si inizializza OGNI form
	// presente, una volta sola (la classe marca quelli gia' fatti): cosi' un
	// pannello aggiunto dopo si puo' reinizializzare con hmSizefinder.init().
	function init() {
		var page = document.querySelector('[data-hm-sizepage]');
		if (page && !page.classList.contains('hm-sizepage--js')) {
			page.classList.add('hm-sizepage--js');
			initTabs(page);
		}
		document.querySelectorAll('form[data-hm-sizefinder]:not(.hm-sizefinder--js)').forEach(function (form) {
			form.classList.add('hm-sizefinder--js');
			initFinder(form);
		});
	}

	window.hmSizefinder = { init: init };

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
