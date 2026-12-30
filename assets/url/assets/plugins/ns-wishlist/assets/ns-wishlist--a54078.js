/**
 * ns-wishlist — API client. Vanilla, zero dipendenze.
 *
 * La verita' immediata e' SEMPRE localStorage (anche da loggati: mirror
 * sincronizzato col server via sync/toggle). Ogni modifica emette
 * 'ns:wishlist-change' su document: il tema ci aggancia quello che vuole.
 */
(function () {
	'use strict';

	var KEY = 'ns_wishlist';
	var cfg = window.nsWishlistCfg || {};

	function read() {
		try {
			var v = JSON.parse(localStorage.getItem(KEY));
			return Array.isArray(v) ? v.map(Number).filter(Boolean) : [];
		} catch (e) { return []; }
	}

	function write(ids, extra) {
		try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) {}
		// extra: {id, azione:'add'|'remove'} SOLO per i gesti dell'utente
		// (toggle) — i write del sync non lo portano, cosi' chi ascolta puo'
		// distinguere un'azione da una riconciliazione (es. i toast del tema)
		var detail = { ids: read() };
		if (extra) { detail.id = extra.id; detail.azione = extra.azione; }
		document.dispatchEvent(new CustomEvent('ns:wishlist-change', { detail: detail }));
	}

	function post(url, params) {
		var body = new URLSearchParams();
		Object.keys(params).forEach(function (k) {
			if (Array.isArray(params[k])) {
				params[k].forEach(function (v) { body.append(k + '[]', v); });
			} else {
				body.set(k, params[k]);
			}
		});
		body.set('nonce', cfg.nonce || '');
		return fetch(url, { method: 'POST', credentials: 'same-origin', body: body });
	}

	var api = {
		ids: read,
		has: function (id) { return read().indexOf(Number(id)) !== -1; },
		count: function () { return read().length; },
		toggle: function (id) {
			id = Number(id);
			if (!id) return;
			var ids = read();
			var i = ids.indexOf(id);
			var aggiunto = i === -1;
			if (aggiunto) ids.push(id); else ids.splice(i, 1);
			write(ids, { id: id, azione: aggiunto ? 'add' : 'remove' });

			// persistenza per i loggati: client-first, ma se il server dice NO
			// si torna indietro (revert senza azione) e si avvisa chi ascolta
			if (cfg.loggedIn && cfg.toggleUrl) {
				post(cfg.toggleUrl, { id: id })
					.then(function (r) {
						if (!r.ok) throw new Error('http ' + r.status);
						return r.json();
					})
					.then(function (res) { if (!res || !res.success) throw new Error('ko'); })
					.catch(function () {
						var attuali = read();
						var j = attuali.indexOf(id);
						if (aggiunto && j !== -1) attuali.splice(j, 1);
						if (!aggiunto && j === -1) attuali.push(id);
						write(attuali);   // niente azione: e' un ripristino
						document.dispatchEvent(new CustomEvent('ns:wishlist-error', { detail: { id: id } }));
					});
			}
		},
		// riallinea is-active/aria-pressed/contatori sui nodi correnti del DOM:
		// serve a chi inietta markup via AJAX (es. la griglia della pagina wishlist)
		refreshUI: function () { refresh(); },
		// sostituisce la lista con quella canonica che arriva dal server (es. i
		// soli prodotti ancora pubblicati): scrive solo se l'insieme cambia,
		// cosi' il contatore in header non resta a N con la pagina a N-1
		replace: function (ids) {
			var nuovi = (Array.isArray(ids) ? ids : []).map(Number).filter(Boolean);
			var attuali = read();
			if (nuovi.slice().sort().join(',') !== attuali.slice().sort().join(',')) write(nuovi);
		}
	};

	window.nsWishlist = api;

	// merge SOLO al primo load dopo il login (marker per-utente): i load
	// successivi SPECCHIANO la lista canonica del server, cosi' una rimozione
	// fatta altrove non "risorge" per colpa dell'unione.
	var UID_KEY = 'ns_wishlist_uid';

	function marker() { try { return localStorage.getItem(UID_KEY); } catch (e) { return null; } }
	function setMarker(v) { try { localStorage.setItem(UID_KEY, v); } catch (e) {} }

	function syncIfLogged() {
		if (!cfg.loggedIn || !cfg.syncUrl) return;

		var first = marker() !== String(cfg.uid);
		// primo giro: unione client+server (porta dentro la lista da ospite);
		// giri successivi: ids vuoti -> il server risponde la sua canonica
		post(cfg.syncUrl, { ids: first ? read() : [] })
			.then(function (r) { return r.json(); })
			.then(function (res) {
				if (res && res.success && res.data && Array.isArray(res.data.ids)) {
					var nuovi = res.data.ids.map(Number);
					var attuali = read();
					// niente write (= niente evento/re-render) se il contenuto e' identico:
					// il confronto e' per insieme, l'ordine server puo' differire
					if (nuovi.slice().sort().join(',') !== attuali.slice().sort().join(',')) {
						write(nuovi);
					}
					setMarker(String(cfg.uid));
				}
			})
			.catch(function () {});
	}

	function refresh() {
		var n = api.count();
		document.querySelectorAll('[data-ns-wishlist-toggle]').forEach(function (el) {
			var on = api.has(el.getAttribute('data-ns-wishlist-toggle'));
			el.classList.toggle('is-active', on);
			el.setAttribute('aria-pressed', on ? 'true' : 'false');
		});
		document.querySelectorAll('[data-ns-wishlist-count]').forEach(function (el) {
			el.textContent = n;
			el.hidden = n === 0;
		});
	}

	document.addEventListener('click', function (e) {
		var btn = e.target.closest('[data-ns-wishlist-toggle]');
		if (!btn) return;
		e.preventDefault();
		api.toggle(btn.getAttribute('data-ns-wishlist-toggle'));
	});

	document.addEventListener('ns:wishlist-change', refresh);

	function init() {
		// browser condiviso: da ospite, il mirror di un utente uscito non
		// deve restare visibile -> si riparte da lista vuota
		if (!cfg.loggedIn && marker() !== null) {
			try { localStorage.removeItem(UID_KEY); } catch (e) {}
			write([]);
		}
		refresh();
		syncIfLogged();
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
