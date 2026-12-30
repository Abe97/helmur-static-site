/**
 * Ruota della temperatura — la fascia d'uso del capo, disegnata dal browser.
 *
 * Era un'immagine per termine (ACF temperatura_immagine). E' diventata un
 * blocchetto HTML per due ragioni che un PNG non risolve: chi compra da un
 * paese a Fahrenheit deve poter leggere 5/32 °F e non -15/0 °C, e la scritta
 * "fascia consigliata" va tradotta. Un'immagine per lingua per unita' per
 * fascia sarebbero dodici file da tenere allineati a mano.
 *
 * ── Geometria ────────────────────────────────────────────────────────────────
 * Stessa impostazione del disegno del grafico: un arco aperto in alto, da
 * -15 °C (in alto a sinistra) a +15 °C (in alto a destra) passando per 0 °C
 * in basso. Tacche ogni 5 gradi. La banda scura e' la fascia del capo.
 *
 *   angolo(t) = 180 - (t / 15) * 125        gradi, in senso orario dall'alto
 *   -15 → 305°   -10 → 263°   -5 → 222°   0 → 180°   +5 → 138°   +10 → 97°   +15 → 55°
 *
 * ── Markup atteso ────────────────────────────────────────────────────────────
 *   <div class="hm-temp" data-hm-temp data-min="-15" data-max="0"
 *        data-label="Fascia consigliata" data-lang="it"
 *        data-unit-c="Celsius" data-unit-f="Fahrenheit">
 *     <p class="hm-temp__frase">Fascia … per questo capo: <strong data-hm-temp-valore>-15/0 °C</strong>.</p>
 *   </div>
 * La frase resta (e' anche il fallback senza JS): il valore dentro <strong>
 * segue l'unita' scelta, come il numero al centro della ruota. Toggle e SVG
 * vengono inseriti PRIMA della frase.
 *
 * ── Unita' ───────────────────────────────────────────────────────────────────
 * Scelta dell'utente in localStorage ('hm-temp-unit'), condivisa da tutte le
 * ruote della pagina. Default °C; °F solo se la lingua della pagina e' inglese
 * e il browser dichiara en-US (gli unici a usare davvero i Fahrenheit).
 *
 * ── Animazione ───────────────────────────────────────────────────────────────
 * La banda si disegna (stroke-dashoffset) la prima volta che la ruota entra in
 * vista — nell'accordion della scheda significa quando il pannello si apre.
 * Con prefers-reduced-motion la ruota nasce gia' disegnata.
 */
(function () {
	'use strict';

	var NS   = 'http://www.w3.org/2000/svg';
	var MIN  = -15, MAX = 15, STEP = 5;   // scala della ruota, in °C
	var SPAN = 125;                        // mezza apertura dell'arco, in gradi
	var CX = 160, CY = 150, R = 108;       // viewBox 0 0 320 300
	var KEY  = 'hm-temp-unit';

	function angolo(t) { return 180 - (t / MAX) * SPAN; }
	function punto(t, r) {
		var a = angolo(t) * Math.PI / 180;
		return { x: CX + r * Math.sin(a), y: CY - r * Math.cos(a) };
	}
	// arco da t1 a t2 (t1 < t2): l'angolo DIMINUISCE, quindi sweep=0
	function arco(t1, t2, r) {
		var a = punto(t1, r), b = punto(t2, r);
		var large = (angolo(t1) - angolo(t2)) > 180 ? 1 : 0;
		return 'M' + a.x.toFixed(2) + ' ' + a.y.toFixed(2) +
			' A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + b.x.toFixed(2) + ' ' + b.y.toFixed(2);
	}
	function el(tag, attrs, parent) {
		var n = document.createElementNS(NS, tag);
		for (var k in attrs) n.setAttribute(k, attrs[k]);
		if (parent) parent.appendChild(n);
		return n;
	}
	function toF(c) { return Math.round(c * 9 / 5 + 32); }
	function segno(v) { return (v > 0 ? '+' : '') + v; }

	// ── Unita' ──────────────────────────────────────────────────────────────

	function unitaDefault(lang) {
		try { var s = localStorage.getItem(KEY); if (s === 'C' || s === 'F') return s; } catch (e) {}
		var nav = (navigator.language || '').toLowerCase();
		return (lang === 'en' && nav === 'en-us') ? 'F' : 'C';
	}
	function salvaUnita(u) { try { localStorage.setItem(KEY, u); } catch (e) {} }

	// ── Costruzione ─────────────────────────────────────────────────────────

	function costruisci(root) {
		var min  = parseFloat(root.getAttribute('data-min'));
		var max  = parseFloat(root.getAttribute('data-max'));
		if (isNaN(min) || isNaN(max)) return;
		min = Math.max(MIN, min); max = Math.min(MAX, max);

		var lang  = root.getAttribute('data-lang') || document.documentElement.lang.slice(0, 2) || 'it';
		var label = root.getAttribute('data-label') || ({ en: 'Recommended range', de: 'Empfohlener Bereich' }[lang] || 'Fascia consigliata');
		var nomeC = root.getAttribute('data-unit-c') || 'Celsius';
		var nomeF = root.getAttribute('data-unit-f') || 'Fahrenheit';

		root.classList.add('hm-temp--js');
		var frase = root.querySelector('[data-hm-temp-valore]');

		// toggle °C / °F
		var tog = document.createElement('div');
		tog.className = 'hm-temp__unita';
		tog.setAttribute('role', 'group');
		tog.setAttribute('aria-label', { en: 'Temperature unit', de: 'Temperatureinheit' }[lang] || 'Unità di temperatura');
		var btnC = document.createElement('button'), btnF = document.createElement('button');
		btnC.type = btnF.type = 'button';
		btnC.className = btnF.className = 'hm-temp__btn';
		btnC.textContent = '°C'; btnF.textContent = '°F';
		btnC.setAttribute('aria-label', nomeC); btnF.setAttribute('aria-label', nomeF);
		tog.appendChild(btnC); tog.appendChild(btnF);
		root.insertBefore(tog, root.firstChild);

		// svg
		var svg = el('svg', { viewBox: '0 0 320 300', class: 'hm-temp__svg', role: 'img', focusable: 'false' });
		var title = el('title', {}, svg);
		var track = el('path', { d: arco(MIN, MAX, R), class: 'hm-temp__track', fill: 'none' }, svg);
		var band  = el('path', { d: arco(min, max, R), class: 'hm-temp__band',  fill: 'none' }, svg);
		var ticks = el('g', { class: 'hm-temp__ticks' }, svg);
		var tickLabels = [];
		for (var t = MIN; t <= MAX; t += STEP) {
			var p1 = punto(t, R + 9), p2 = punto(t, R + 18), p3 = punto(t, R + 34);
			el('line', { x1: p1.x.toFixed(2), y1: p1.y.toFixed(2), x2: p2.x.toFixed(2), y2: p2.y.toFixed(2) }, ticks);
			var anchor = Math.abs(p3.x - CX) < 6 ? 'middle' : (p3.x < CX ? 'end' : 'start');
			var tx = el('text', { x: p3.x.toFixed(2), y: (p3.y + 4).toFixed(2), 'text-anchor': anchor, class: 'hm-temp__tick' }, ticks);
			tx.dataset.c = t;
			tickLabels.push(tx);
		}
		var big = el('text', { x: CX, y: CY + 2, 'text-anchor': 'middle', class: 'hm-temp__valore' }, svg);
		var lab = el('text', { x: CX, y: CY + 28, 'text-anchor': 'middle', class: 'hm-temp__label' }, svg);
		lab.textContent = label;
		root.insertBefore(svg, tog.nextSibling);

		// lunghezza per l'animazione
		var len = band.getTotalLength ? band.getTotalLength() : 0;
		if (len) { band.style.strokeDasharray = len; band.style.strokeDashoffset = len; }

		function applica(u) {
			var f = (u === 'F');
			tickLabels.forEach(function (tx) {
				var c = parseFloat(tx.dataset.c);
				tx.textContent = (f ? toF(c) : segno(c)) + '°';
			});
			var a = f ? toF(min) : segno(min), b = f ? toF(max) : segno(max);
			big.textContent = a + ' / ' + b + ' °' + u;
			if (frase) frase.textContent = a + '/' + b + ' °' + u;
			title.textContent = label + ': ' + a + ' / ' + b + ' °' + u;
			btnC.setAttribute('aria-pressed', f ? 'false' : 'true');
			btnF.setAttribute('aria-pressed', f ? 'true' : 'false');
			root.setAttribute('data-unit', u);
		}
		root._hmTempApplica = applica;
		applica(unitaDefault(lang));

		function cambia(u) {
			salvaUnita(u);
			document.querySelectorAll('[data-hm-temp].hm-temp--js').forEach(function (r) {
				if (r._hmTempApplica) r._hmTempApplica(u);
			});
		}
		btnC.addEventListener('click', function () { cambia('C'); });
		btnF.addEventListener('click', function () { cambia('F'); });

		// animazione al primo ingresso in vista
		var ridotto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		function disegna() { root.classList.add('is-drawn'); if (len) band.style.strokeDashoffset = 0; }
		if (ridotto || !('IntersectionObserver' in window)) { disegna(); return; }
		var io = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) { if (e.isIntersecting) { disegna(); io.disconnect(); } });
		}, { threshold: 0.4 });
		io.observe(root);
	}

	function init(scope) {
		(scope || document).querySelectorAll('[data-hm-temp]:not(.hm-temp--js)').forEach(costruisci);
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
	else init();
	window.hmTemperatura = { init: init };
})();
