/**
 * Sistema bottoni Helmur — degrado automatico ROLL → WIPE.
 *
 * ROLL (etichetta che scorre) regge solo etichette su UNA riga: se il testo va
 * a capo (traduzioni lunghe, viewport stretti) il box a maschera taglierebbe
 * la seconda riga. Qui si misura l'etichetta reale e, se e' andata a capo, si
 * aggiunge .is-wrapped: il CSS (sass/custom/_buttons.scss) spegne il roll e
 * accende il wipe. Rimossa la causa (resize), il bottone torna roll.
 *
 * Vanilla JS, nessuna dipendenza.
 */
(function () {
	'use strict';

	// ── Enhance ROLL sul markup che il tema NON controlla ─────────────────────
	// WooCommerce stampa l'add-to-cart come testo piatto: qui gli si costruisce
	// la copia duplicata (aria-hidden) e la classe roll. Senza JS il bottone
	// resta nel registro box (scambio di colore coi token): nessuna rottura.
	function enhance() {
		document.querySelectorAll('.single_add_to_cart_button:not(.hm-btn--roll)').forEach(function (btn) {
			if (btn.children.length) return;          // gia' strutturato: non si tocca
			var label = (btn.textContent || '').trim();
			if (!label) return;

			var roll = document.createElement('span');
			roll.className = 'hm-btn__roll';

			var a = document.createElement('i');
			a.textContent = label;
			var b = document.createElement('i');
			b.textContent = label;
			b.setAttribute('aria-hidden', 'true');

			roll.appendChild(a);
			roll.appendChild(b);
			btn.textContent = '';
			btn.appendChild(roll);
			btn.classList.add('hm-btn--roll');
		});
	}

	function checkAll() {
		enhance();
		document.querySelectorAll('.hm-btn--roll .hm-btn__roll').forEach(function (roll) {
			var btn   = roll.closest('.hm-btn--roll');
			var label = roll.querySelector('i');
			if (!btn || !label) return;

			// misura SENZA il degrado applicato, cosi' il controllo e' reversibile
			btn.classList.remove('is-wrapped');

			// l'<i> e' block ad altezza naturale (il clip lo fa il wrapper):
			// piu' alto di una riga e mezza = l'etichetta e' andata a capo.
			// Il secondo controllo copre i bottoni white-space:nowrap, dove
			// un'etichetta lunga non va a capo ma sborda (e il clip orizzontale
			// del roll la taglierebbe).
			var line = parseFloat(getComputedStyle(label).lineHeight) || 0;
			var wrapped  = line && label.offsetHeight > line * 1.5;
			var overflow = label.scrollWidth > roll.clientWidth + 1;
			if (wrapped || overflow) {
				btn.classList.add('is-wrapped');
			}
		});
	}

	var raf = null;
	function schedule() {
		if (raf) return;
		raf = requestAnimationFrame(function () {
			raf = null;
			checkAll();
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', checkAll);
	} else {
		checkAll();
	}

	// le metriche cambiano quando arrivano i font e ai resize
	if (document.fonts && document.fonts.ready) {
		document.fonts.ready.then(schedule);
	}
	window.addEventListener('resize', schedule);

	// contenuto iniettato dopo il load (minicart, load more, frammenti Woo)
	document.addEventListener('hm:buttons:refresh', checkAll);
})();
