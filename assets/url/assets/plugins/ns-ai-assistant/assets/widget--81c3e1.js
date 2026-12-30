/**
 * NS AI Assistant — widget chat (vanilla JS, v0.2).
 * Streaming SSE con fallback non-streaming, card prodotto, quick replies,
 * nuvoletta proattiva, form lead. Config da window.nsAiConfig.
 */
(function () {
	'use strict';

	if (typeof window.nsAiConfig === 'undefined') return;
	var cfg = window.nsAiConfig;

	var STORAGE_KEY = 'nsAiChat';
	var NUDGE_KEY = 'nsAiNudgeShown';

	/* ---------- Stato (sessionStorage) ---------- */

	function loadState() {
		try {
			var raw = sessionStorage.getItem(STORAGE_KEY);
			if (raw) return JSON.parse(raw);
		} catch (e) { /* storage non disponibile */ }
		return { uuid: '', messages: [], open: false };
	}

	function saveState() {
		// Tetto allo storico locale: le conversazioni lunghe non gonfiano lo storage.
		if (state.messages.length > 60) {
			state.messages = state.messages.slice(-60);
		}
		try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* noop */ }
	}

	var state = loadState();

	/* ---------- Nonce: rinnovo automatico ----------
	 * Con la cache di pagina il nonce stampato può essere scaduto: alla prima
	 * risposta "cookie/nonce non valido" se ne chiede uno fresco e si ritenta. */

	function isNonceError(data) {
		return data && (data.code === 'rest_cookie_invalid_nonce' || data.code === 'rest_forbidden');
	}

	function refreshNonce() {
		return fetch(cfg.restUrl.replace(/chat$/, 'boot'), { credentials: 'same-origin' })
			.then(function (res) { return res.json(); })
			.then(function (data) {
				if (data && data.nonce) cfg.nonce = data.nonce;
				return cfg.nonce;
			});
	}

	/* ---------- Attribuzione conversioni ----------
	 * Cookie first-party con l'uuid della conversazione (finestra 7 giorni):
	 * il server lo usa per attribuire add-to-cart e ordini all'assistente. */

	function setAttrCookie() {
		if (!state.uuid) return;
		try {
			document.cookie = 'ns_ai_attr=' + encodeURIComponent(state.uuid + '|' + Math.floor(Date.now() / 1000)) +
				'; path=/; max-age=' + (7 * 86400) + '; SameSite=Lax';
		} catch (e) { /* noop */ }
	}

	function trackCardClick(productId) {
		setAttrCookie();
		try {
			fetch(cfg.restUrl.replace(/chat$/, 'track'), {
				method: 'POST',
				credentials: 'same-origin',
				keepalive: true, // sopravvive alla navigazione verso la scheda prodotto
				headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce },
				body: JSON.stringify({ uuid: state.uuid, product_id: productId })
			}).catch(function () { /* best effort */ });
		} catch (e) { /* noop */ }
	}

	/* ---------- Helpers DOM ---------- */

	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) node.className = className;
		if (text) node.textContent = text;
		return node;
	}

	/* ---------- Mini parser markdown (M1) ----------
	 * SICUREZZA: escape HTML dell'intero testo PRIMA del parsing.
	 * Whitelist rigida: grassetto, corsivo, link http(s) — nessun HTML passante. */

	function escapeHtml(s) {
		return s
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function renderMarkdown(text) {
		var html = escapeHtml(text);
		// [testo](https://…) — solo http/https, apre in nuova tab
		html = html.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g,
			'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
		// **grassetto**
		html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
		// *corsivo* (non dentro parole)
		html = html.replace(/(^|[\s(>])\*([^*\n]+)\*(?=$|[\s<).,;:!?])/g, '$1<em>$2</em>');
		return html.replace(/\n/g, '<br>');
	}

	/* ---------- Struttura ---------- */

	var root = el('div', 'ns-ai');
	root.classList.add(cfg.position === 'bottom-left' ? 'ns-ai--left' : 'ns-ai--right');
	root.style.setProperty('--ns-ai-offset-x', (cfg.offsetX || 24) + 'px');
	root.style.setProperty('--ns-ai-offset-y', (cfg.offsetY || 24) + 'px');

	// Trasparenza AI (AI Act art. 50): la natura automatica dell'assistente è
	// dichiarata anche a chi naviga da screen reader, già sul launcher.
	function withNotice(label) {
		return cfg.aiNotice ? label + ' — ' + cfg.aiNotice : label;
	}

	var launcher = el('button', 'ns-ai-launcher');
	launcher.type = 'button';
	launcher.setAttribute('aria-label', withNotice(cfg.openLabel));
	// Un'immagine se il negozio ne ha caricata una, il carattere altrimenti.
	// L'alt resta vuoto di proposito: quello che il tondino significa lo dice
	// gia' l'aria-label del bottone, e ripeterlo lo farebbe leggere due volte.
	if (cfg.iconUrl) {
		var img = document.createElement('img');
		img.className = 'ns-ai-launcher-img';
		img.src = cfg.iconUrl;
		img.alt = '';
		img.setAttribute('aria-hidden', 'true');
		img.width = 28;
		img.height = 28;
		launcher.appendChild(img);
	} else {
		launcher.appendChild(el('span', 'ns-ai-launcher-icon', cfg.icon || '?'));
	}

	var panel = el('div', 'ns-ai-panel');
	panel.setAttribute('role', 'dialog');
	panel.setAttribute('aria-label', withNotice(cfg.assistantName));

	var header = el('div', 'ns-ai-header');
	var headerText = el('div', 'ns-ai-header-text');
	headerText.appendChild(el('strong', 'ns-ai-header-name', cfg.assistantName));
	headerText.appendChild(el('span', 'ns-ai-header-notice', cfg.aiNotice));
	var headerActions = el('div', 'ns-ai-header-actions');
	var resetBtn = el('button', 'ns-ai-reset', '↺');
	resetBtn.type = 'button';
	resetBtn.setAttribute('aria-label', cfg.resetLabel);
	resetBtn.title = cfg.resetLabel;
	var closeBtn = el('button', 'ns-ai-close', '×');
	closeBtn.type = 'button';
	closeBtn.setAttribute('aria-label', cfg.closeLabel);
	headerActions.appendChild(resetBtn);
	headerActions.appendChild(closeBtn);
	header.appendChild(headerText);
	header.appendChild(headerActions);

	var body = el('div', 'ns-ai-body');

	// Link permanente al form lead.
	var leadLink = el('button', 'ns-ai-lead-link', cfg.lead.linkLabel);
	leadLink.type = 'button';

	var form = el('form', 'ns-ai-form');
	var input = el('textarea', 'ns-ai-input');
	input.placeholder = cfg.placeholder;
	input.rows = 1;
	input.maxLength = cfg.maxLen || 1000;
	var hp = el('input', 'ns-ai-hp');
	hp.type = 'text';
	hp.name = 'hp';
	hp.tabIndex = -1;
	hp.setAttribute('autocomplete', 'off');
	hp.setAttribute('aria-hidden', 'true');
	var sendBtn = el('button', 'ns-ai-send', cfg.sendLabel);
	sendBtn.type = 'submit';
	form.appendChild(input);
	form.appendChild(hp);
	form.appendChild(sendBtn);

	panel.appendChild(header);
	panel.appendChild(body);
	panel.appendChild(leadLink);
	panel.appendChild(form);
	root.appendChild(panel);
	root.appendChild(launcher);
	document.body.appendChild(root);

	/* ---------- Messaggi ---------- */

	function addBubble(role, text, persist) {
		var bubble = el('div', 'ns-ai-msg ns-ai-msg--' + role);
		if (role === 'assistant') {
			bubble.innerHTML = renderMarkdown(text); // testo già escapato dentro renderMarkdown
		} else {
			bubble.textContent = text;
		}
		body.appendChild(bubble);
		scrollDown();
		if (persist !== false) {
			state.messages.push({ role: role, text: text });
			saveState();
		}
		return bubble;
	}

	function addCards(products, persist) {
		if (!products || !products.length) return;
		var wrap = el('div', 'ns-ai-cards');
		products.forEach(function (p) {
			var shell = el('div', 'ns-ai-card');
			var card = el('a', 'ns-ai-card-link');
			card.href = p.url || '#';
			if (p.id) {
				card.addEventListener('click', function () { trackCardClick(p.id); });
			}
			if (p.thumb) {
				var img = document.createElement('img');
				img.src = p.thumb;
				img.alt = p.name || '';
				img.loading = 'lazy';
				img.className = 'ns-ai-card-img';
				card.appendChild(img);
			}
			var info = el('div', 'ns-ai-card-info');
			info.appendChild(el('span', 'ns-ai-card-name', p.name || ''));
			info.appendChild(el('span', 'ns-ai-card-price', p.price || ''));
			if (p.colors && p.colors.length) {
				info.appendChild(el('span', 'ns-ai-card-colors', p.colors.join(' · ')));
			}
			card.appendChild(info);
			shell.appendChild(card);

			// Salva in wishlist: solo se la feature del sito è attiva (delega su document).
			if (window.nsWishlist && p.id) {
				var save = el('button', 'ns-ai-card-save', '♡');
				save.type = 'button';
				save.setAttribute('data-ns-wishlist-toggle', String(p.id));
				save.setAttribute('aria-label', cfg.saveLabel || 'Save');
				if (window.nsWishlist.has && window.nsWishlist.has(String(p.id))) {
					save.classList.add('is-active');
				}
				shell.appendChild(save);
			}
			wrap.appendChild(shell);
		});
		body.appendChild(wrap);
		if (persist !== false) {
			scrollHint(wrap); // affaccio: si vede che ci sono le card, poi scorre l'utente
			state.messages.push({ role: 'cards', products: products });
			saveState();
		}
	}

	/* Scroll "umano": mai salti — una deriva lenta (leggibile) verso il basso.
	 * Se l'utente risale a leggere, il widget molla la presa finché non torna
	 * vicino al fondo. Le card, dopo il testo, si affacciano appena: il resto
	 * dello scorrimento lo decide l'utente. */
	var autoScroll = true;
	var scrollAnim = null;
	var lastProgrammatic = 0;
	var SCROLL_SPEED = 220; // px/sec della deriva

	body.addEventListener('scroll', function () {
		if (performance.now() - lastProgrammatic < 250) return; // scroll nostro, non dell'utente
		autoScroll = (body.scrollHeight - body.scrollTop - body.clientHeight) < 80;
		if (!autoScroll) stopScrollAnim();
	});

	function stopScrollAnim() {
		if (scrollAnim) {
			cancelAnimationFrame(scrollAnim);
			scrollAnim = null;
		}
	}

	function animateScrollTo(targetFn) {
		stopScrollAnim();
		var last = performance.now();
		function step(now) {
			var dt = Math.min(0.1, (now - last) / 1000);
			last = now;
			var target = targetFn();
			var delta = target - body.scrollTop;
			if (delta <= 1) {
				scrollAnim = null;
				return;
			}
			lastProgrammatic = now;
			body.scrollTop = body.scrollTop + Math.min(delta, SCROLL_SPEED * dt);
			scrollAnim = requestAnimationFrame(step);
		}
		scrollAnim = requestAnimationFrame(step);
	}

	function scrollDown(force) {
		if (force) autoScroll = true;
		if (!autoScroll) return;
		animateScrollTo(function () {
			return Math.max(0, body.scrollHeight - body.clientHeight);
		});
	}

	// Porta il fondo in vista subito, senza animazione (riaperture/ripristini).
	function scrollBottomInstant() {
		stopScrollAnim();
		lastProgrammatic = performance.now();
		body.scrollTop = body.scrollHeight;
	}

	// Le card si "affacciano" (si vede il primo pezzo), poi scorre l'utente.
	function scrollHint(elNode) {
		if (!autoScroll) return;
		animateScrollTo(function () {
			var peek = elNode.offsetTop + 110 - body.clientHeight;
			return Math.max(0, Math.min(peek, body.scrollHeight - body.clientHeight));
		});
		autoScroll = false; // da qui in poi comanda l'utente
	}

	function showQuickReplies() {
		if (!cfg.quickReplies || !cfg.quickReplies.length) return;
		var wrap = el('div', 'ns-ai-quick');
		cfg.quickReplies.forEach(function (label) {
			var btn = el('button', 'ns-ai-quick-btn', label);
			btn.type = 'button';
			btn.addEventListener('click', function () {
				wrap.remove();
				send(label);
			});
			wrap.appendChild(btn);
		});
		body.appendChild(wrap);
		scrollDown();
	}

	/* Informativa AI in cima alla conversazione (AI Act art. 50 §1): sempre
	 * presente, prima di qualsiasi messaggio, anche riaprendo una chat in corso.
	 * Non è chiudibile: è un obbligo informativo, non una notifica. */
	function aiDisclosureNode() {
		if (!cfg.aiDisclosure) return null;
		var box = el('div', 'ns-ai-disclosure');
		box.appendChild(el('span', 'ns-ai-disclosure-text', cfg.aiDisclosure));
		if (cfg.aiDisclosureUrl && cfg.aiDisclosureLink) {
			var a = el('a', 'ns-ai-disclosure-link', cfg.aiDisclosureLink);
			a.href = cfg.aiDisclosureUrl;
			a.target = '_blank';
			a.rel = 'noopener noreferrer';
			box.appendChild(a);
		}
		return box;
	}

	function restoreMessages() {
		body.replaceChildren();
		var disclosure = aiDisclosureNode();
		if (disclosure) body.appendChild(disclosure);
		if (!state.messages.length) {
			if (cfg.welcome) addBubble('assistant', cfg.welcome, false);
			showQuickReplies();
			return;
		}
		state.messages.forEach(function (m) {
			if (m.role === 'cards') addCards(m.products, false);
			else addBubble(m.role, m.text, false);
		});
	}

	/* ---------- Apertura/chiusura ---------- */

	function openPanel() {
		root.classList.add('ns-ai--open');
		hideNudge();
		state.open = true;
		autoScroll = true;
		saveState();
		restoreMessages();
		setTimeout(function () {
			scrollBottomInstant();
			input.focus();
		}, 50);
	}

	function closePanel() {
		root.classList.remove('ns-ai--open');
		state.open = false;
		saveState();
	}

	launcher.addEventListener('click', function () {
		if (root.classList.contains('ns-ai--open')) closePanel(); else openPanel();
	});
	closeBtn.addEventListener('click', closePanel);

	// Nuova conversazione: azzera uuid e storico locale, riparte dal benvenuto.
	resetBtn.addEventListener('click', function () {
		if (busy) return;
		state = { uuid: '', messages: [], open: true };
		saveState();
		autoScroll = true;
		restoreMessages();
		input.focus();
	});

	if (state.open) openPanel();

	/* ---------- Nuvoletta proattiva ---------- */

	var nudge = null;
	var nudgeTimer = null;

	function hideNudge() {
		if (nudgeTimer) { clearTimeout(nudgeTimer); nudgeTimer = null; }
		if (nudge) { nudge.remove(); nudge = null; }
	}

	(function setupNudge() {
		if (!cfg.nudgeEnabled || !cfg.nudgeTexts || !cfg.nudgeTexts.length) return;
		try {
			if (sessionStorage.getItem(NUDGE_KEY)) return; // max 1 per sessione
		} catch (e) { return; }
		if (state.open || state.messages.length) return;

		setTimeout(function () {
			if (root.classList.contains('ns-ai--open')) return;
			var text = cfg.nudgeTexts[Math.floor(Math.random() * cfg.nudgeTexts.length)];
			nudge = el('div', 'ns-ai-nudge');
			var nudgeText = el('div', 'ns-ai-nudge-body');
			nudgeText.appendChild(el('span', 'ns-ai-nudge-text', text));
			// La nuvoletta è spesso il primo contatto: dichiara subito che è AI.
			if (cfg.aiNotice) {
				nudgeText.appendChild(el('span', 'ns-ai-nudge-notice', cfg.aiNotice));
			}
			nudge.appendChild(nudgeText);
			var x = el('button', 'ns-ai-nudge-close', '×');
			x.type = 'button';
			x.setAttribute('aria-label', cfg.closeLabel);
			x.addEventListener('click', function (e) {
				e.stopPropagation();
				hideNudge();
			});
			nudge.appendChild(x);
			nudge.addEventListener('click', openPanel);
			root.appendChild(nudge);
			try { sessionStorage.setItem(NUDGE_KEY, '1'); } catch (e) { /* noop */ }

			// Poi se ne va da sola. Una nuvoletta che resta li' per sempre
			// diventa un adesivo sull'angolo della pagina: dopo il primo
			// sguardo non la si legge piu' e copre il contenuto. Chi la vuole
			// la clicca entro il tempo; chi non la vuole non deve fare niente,
			// e soprattutto non deve cercare la × per togliersela di mezzo.
			// Il lanciatore resta dov'e': l'assistente non sparisce, sparisce
			// solo l'invito.
			nudgeTimer = setTimeout(hideNudge, Math.max(3, cfg.nudgeDuration || 10) * 1000);
		}, Math.max(3, cfg.nudgeDelay || 15) * 1000);
	})();

	/* ---------- Turnstile (anti-bot, opzionale) ---------- */

	var turnstileToken = '';

	(function setupTurnstile() {
		if (!cfg.turnstileSiteKey) return;
		var holder = el('div', 'ns-ai-turnstile');
		panel.insertBefore(holder, form);
		window.nsAiTurnstileLoad = function () {
			if (!window.turnstile) return;
			window.turnstile.render(holder, {
				sitekey: cfg.turnstileSiteKey,
				appearance: 'interaction-only',
				callback: function (token) { turnstileToken = token; },
				'expired-callback': function () { turnstileToken = ''; }
			});
		};
		var s = document.createElement('script');
		s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=nsAiTurnstileLoad';
		s.async = true;
		s.defer = true;
		document.head.appendChild(s);
	})();

	/* ---------- Rating risposta ---------- */

	function showRating(messageId) {
		if (!state.uuid || !cfg.rateUrl) return;
		var old = body.querySelector('.ns-ai-rate');
		if (old) old.remove();

		var wrap = el('div', 'ns-ai-rate');
		wrap.appendChild(el('span', 'ns-ai-rate-q', cfg.ratingLabels.question));
		[['up', '👍', cfg.ratingLabels.up], ['down', '👎', cfg.ratingLabels.down]].forEach(function (opt) {
			var btn = el('button', 'ns-ai-rate-btn', opt[1]);
			btn.type = 'button';
			btn.setAttribute('aria-label', opt[2]);
			btn.addEventListener('click', function () {
				fetch(cfg.rateUrl, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce },
					body: JSON.stringify({ uuid: state.uuid, message_id: messageId || 0, rating: opt[0] })
				}).catch(function () { /* best effort */ });
				wrap.replaceChildren(el('span', 'ns-ai-rate-q', cfg.ratingLabels.thanks));
				setTimeout(function () { wrap.remove(); }, 2500);
			});
			wrap.appendChild(btn);
		});
		body.appendChild(wrap);
		scrollDown();
	}

	/* ---------- Invio: streaming SSE con fallback ---------- */

	var busy = false;
	var streamingSupported = typeof window.ReadableStream !== 'undefined' && typeof window.TextDecoder !== 'undefined';

	function payload(text) {
		return JSON.stringify({
			message: text,
			uuid: state.uuid || '',
			page_url: window.location.href,
			lang: cfg.lang,
			hp: hp.value || '',
			turnstile: turnstileToken || ''
		});
	}

	function finishTurn() {
		busy = false;
		sendBtn.disabled = false;
		input.focus();
	}

	function send(text) {
		if (busy) return;
		text = (text || '').trim();
		if (!text) return;

		busy = true;
		sendBtn.disabled = true;
		input.value = '';
		var quick = body.querySelector('.ns-ai-quick');
		if (quick) quick.remove();
		addBubble('user', text);
		scrollDown(true); // l'invio riaggancia sempre il fondo

		if (streamingSupported) {
			sendStreaming(text);
		} else {
			sendPlain(text);
		}
	}

	// Caratteri al secondo con cui il testo compare (0 = istantaneo).
	var CPS = Math.max(0, parseInt(cfg.typingSpeed, 10) || 0);
	var TICK_MS = 33;

	function charsPerTick(pending) {
		return CPS > 0 ? Math.max(1, Math.round(CPS * TICK_MS / 1000)) : pending;
	}

	function sendStreaming(text, retried) {
		var typing = el('div', 'ns-ai-msg ns-ai-msg--assistant ns-ai-typing', '…');
		body.appendChild(typing);
		scrollDown();

		// Coda di rendering: gli eventi di rete si accodano e il testo viene
		// rivelato a velocità di lettura, nell'ordine giusto (testo → card → done).
		var queue = [];
		var netEnded = false;
		var finished = false;
		var currentBubble = null;
		var target = '';
		var shown = 0;

		function ensureBubble() {
			if (!currentBubble) {
				typing.remove();
				currentBubble = el('div', 'ns-ai-msg ns-ai-msg--assistant');
				body.appendChild(currentBubble);
			}
			return currentBubble;
		}

		function closeBubble() {
			if (currentBubble && target.trim()) {
				state.messages.push({ role: 'assistant', text: target });
				saveState();
			}
			currentBubble = null;
			target = '';
			shown = 0;
		}

		function finalize() {
			if (finished) return;
			finished = true;
			clearInterval(ticker);
			typing.remove();
			closeBubble();
			finishTurn();
		}

		var ticker = setInterval(function () {
			// 1. rivela il testo in coda alla velocità impostata
			if (shown < target.length) {
				shown = Math.min(target.length, shown + charsPerTick(target.length - shown));
				ensureBubble().innerHTML = renderMarkdown(target.slice(0, shown));
				scrollDown();
				return;
			}
			// 2. testo al passo: processa la prossima operazione
			var op = queue.shift();
			if (!op) {
				if (netEnded) finalize();
				return;
			}
			if (op.t === 'text') {
				target += op.s;
			} else if (op.t === 'break') {
				closeBubble();
			} else if (op.t === 'cards') {
				closeBubble();
				addCards(op.p);
			} else if (op.t === 'error') {
				typing.remove();
				closeBubble();
				addBubble('assistant', op.m);
				finalize();
			} else if (op.t === 'done') {
				typing.remove();
				closeBubble();
				setAttrCookie();
				showRating(op.id);
				finalize();
			}
		}, TICK_MS);

		function onEvent(type, data) {
			if (type === 'start' && data.uuid) {
				state.uuid = data.uuid;
				saveState();
			} else if (type === 'delta' && data.text) {
				queue.push({ t: 'text', s: data.text });
			} else if (type === 'break') {
				queue.push({ t: 'break' });
			} else if (type === 'products') {
				queue.push({ t: 'cards', p: data.products });
			} else if (type === 'error') {
				queue.push({ t: 'error', m: data.message || cfg.errorText });
			} else if (type === 'done') {
				if (data.uuid) state.uuid = data.uuid;
				queue.push({ t: 'done', id: data.message_id || 0 });
			}
		}

		fetch(cfg.streamUrl, {
			method: 'POST',
			credentials: 'same-origin',
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': cfg.nonce,
				'Accept': 'text/event-stream'
			},
			body: payload(text)
		})
			.then(function (res) {
				var ct = res.headers.get('Content-Type') || '';
				if (!res.ok || ct.indexOf('text/event-stream') === -1) {
					// Errore JSON (rate limit, validazione) o streaming non disponibile.
					return res.json().then(function (data) {
						clearInterval(ticker);
						finished = true;
						typing.remove();
						if (isNonceError(data) && !retried) {
							return refreshNonce().then(function () { sendStreaming(text, true); });
						}
						if (data && data.message) {
							addBubble('assistant', data.message);
							finishTurn();
						} else {
							throw new Error('fallback');
						}
					});
				}
				var reader = res.body.getReader();
				var decoder = new TextDecoder();
				var buffer = '';

				function pump() {
					return reader.read().then(function (r) {
						if (r.done) {
							netEnded = true; // il ticker finalizza quando la coda è svuotata
							return;
						}
						buffer += decoder.decode(r.value, { stream: true });
						var idx;
						while ((idx = buffer.indexOf('\n\n')) !== -1) {
							var raw = buffer.slice(0, idx);
							buffer = buffer.slice(idx + 2);
							var evType = '';
							var evData = '';
							raw.split('\n').forEach(function (line) {
								if (line.indexOf('event:') === 0) evType = line.slice(6).trim();
								else if (line.indexOf('data:') === 0) evData += line.slice(5).trim();
							});
							if (evType) {
								var parsed = {};
								try { parsed = JSON.parse(evData || '{}'); } catch (e) { /* noop */ }
								onEvent(evType, parsed);
							}
						}
						return pump();
					});
				}
				return pump();
			})
			.catch(function () {
				// Fallback automatico al non-streaming.
				clearInterval(ticker);
				finished = true;
				typing.remove();
				sendPlainRetry(text);
			});
	}

	function sendPlainRetry(text) {
		streamingSupported = false;
		sendPlainRequest(text);
	}

	function sendPlain(text) {
		sendPlainRequest(text);
	}

	// Rivela un testo alla velocità impostata (per il fallback non-streaming).
	function typePaced(text, done) {
		var bubble = el('div', 'ns-ai-msg ns-ai-msg--assistant');
		body.appendChild(bubble);
		if (CPS <= 0) {
			bubble.innerHTML = renderMarkdown(text);
			scrollDown();
			state.messages.push({ role: 'assistant', text: text });
			saveState();
			if (done) done();
			return;
		}
		var shown = 0;
		var iv = setInterval(function () {
			shown = Math.min(text.length, shown + charsPerTick(text.length - shown));
			bubble.innerHTML = renderMarkdown(text.slice(0, shown));
			scrollDown();
			if (shown >= text.length) {
				clearInterval(iv);
				state.messages.push({ role: 'assistant', text: text });
				saveState();
				if (done) done();
			}
		}, TICK_MS);
	}

	function sendPlainRequest(text, retried) {
		var typing = el('div', 'ns-ai-msg ns-ai-msg--assistant ns-ai-typing', '…');
		body.appendChild(typing);
		scrollDown();

		fetch(cfg.restUrl, {
			method: 'POST',
			credentials: 'same-origin',
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': cfg.nonce
			},
			body: payload(text)
		})
			.then(function (res) {
				return res.json().then(function (data) { return { ok: res.ok, data: data }; });
			})
			.then(function (r) {
				typing.remove();
				if (r.ok && r.data && r.data.reply) {
					if (r.data.uuid) state.uuid = r.data.uuid;
					setAttrCookie();
					typePaced(r.data.reply, function () {
						showRating(r.data.message_id || 0);
						finishTurn();
					});
				} else if (isNonceError(r.data) && !retried) {
					refreshNonce().then(function () { sendPlainRequest(text, true); });
				} else {
					addBubble('assistant', (r.data && r.data.message) ? r.data.message : cfg.errorText);
					finishTurn();
				}
			})
			.catch(function () {
				typing.remove();
				addBubble('assistant', cfg.errorText);
				finishTurn();
			});
	}

	form.addEventListener('submit', function (e) {
		e.preventDefault();
		send(input.value);
	});

	input.addEventListener('keydown', function (e) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			send(input.value);
		}
	});

	/* ---------- Form lead ---------- */

	var leadOpen = false;

	leadLink.addEventListener('click', function () {
		if (leadOpen) return;
		leadOpen = true;

		var overlay = el('div', 'ns-ai-lead');
		var lf = el('form', 'ns-ai-lead-form');
		lf.appendChild(el('strong', 'ns-ai-lead-title', cfg.lead.title));

		function field(name, label, type) {
			var f = document.createElement('input');
			f.type = type || 'text';
			f.name = name;
			f.placeholder = label;
			f.required = true;
			f.className = 'ns-ai-lead-field';
			lf.appendChild(f);
			return f;
		}
		var fNome = field('first_name', cfg.lead.firstName);
		var fCognome = field('last_name', cfg.lead.lastName);
		var fEmail = field('email', cfg.lead.email, 'email');
		var fTel = field('phone', cfg.lead.phone, 'tel');

		lf.appendChild(el('span', 'ns-ai-lead-label', cfg.lead.prefLabel));
		var prefWrap = el('div', 'ns-ai-lead-prefs');
		[['chiamata', cfg.lead.prefChiamata], ['whatsapp', cfg.lead.prefWhatsapp], ['email', cfg.lead.prefEmail]].forEach(function (opt, i) {
			var lab = el('label', 'ns-ai-lead-pref');
			var radio = document.createElement('input');
			radio.type = 'radio';
			radio.name = 'ns_ai_pref';
			radio.value = opt[0];
			if (i === 0) radio.checked = true;
			lab.appendChild(radio);
			lab.appendChild(document.createTextNode(' ' + opt[1]));
			prefWrap.appendChild(lab);
		});
		lf.appendChild(prefWrap);

		var fMsg = document.createElement('textarea');
		fMsg.name = 'message_text';
		fMsg.placeholder = cfg.lead.messageText;
		fMsg.rows = 2;
		fMsg.className = 'ns-ai-lead-field';
		lf.appendChild(fMsg);

		var consentLab = el('label', 'ns-ai-lead-consent');
		var consent = document.createElement('input');
		consent.type = 'checkbox';
		consent.required = true;
		consentLab.appendChild(consent);
		consentLab.appendChild(document.createTextNode(' ' + (cfg.lead.privacyText || '') + ' '));
		var privacyA = el('a', '', cfg.lead.privacyLink);
		privacyA.href = cfg.lead.privacyUrl;
		privacyA.target = '_blank';
		privacyA.rel = 'noopener noreferrer';
		consentLab.appendChild(privacyA);
		lf.appendChild(consentLab);

		var submit = el('button', 'ns-ai-send ns-ai-lead-submit', cfg.lead.submit);
		submit.type = 'submit';
		lf.appendChild(submit);

		var back = el('button', 'ns-ai-lead-back', cfg.lead.back);
		back.type = 'button';
		back.addEventListener('click', function () {
			overlay.remove();
			leadOpen = false;
		});
		lf.appendChild(back);

		var feedback = el('div', 'ns-ai-lead-feedback');
		lf.appendChild(feedback);

		var leadRetried = false;
		lf.addEventListener('submit', function (e) {
			e.preventDefault();
			submit.disabled = true;
			feedback.textContent = '';
			var pref = lf.querySelector('input[name="ns_ai_pref"]:checked');

			fetch(cfg.leadUrl, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': cfg.nonce
				},
				body: JSON.stringify({
					first_name: fNome.value,
					last_name: fCognome.value,
					email: fEmail.value,
					phone: fTel.value,
					preference: pref ? pref.value : 'email',
					message_text: fMsg.value,
					consent: consent.checked,
					uuid: state.uuid || '',
					hp: hp.value || '',
					turnstile: turnstileToken || ''
				})
			})
				.then(function (res) {
					return res.json().then(function (data) { return { ok: res.ok, data: data }; });
				})
				.then(function (r) {
					if (r.ok && r.data && r.data.ok) {
						overlay.remove();
						leadOpen = false;
						addBubble('assistant', r.data.message);
					} else if (isNonceError(r.data) && !leadRetried) {
						leadRetried = true;
						refreshNonce().then(function () {
							feedback.textContent = '';
							submit.disabled = false;
							lf.requestSubmit ? lf.requestSubmit() : lf.dispatchEvent(new Event('submit', { cancelable: true }));
						});
					} else {
						feedback.textContent = (r.data && r.data.message) ? r.data.message : cfg.errorText;
						submit.disabled = false;
					}
				})
				.catch(function () {
					feedback.textContent = cfg.errorText;
					submit.disabled = false;
				});
		});

		overlay.appendChild(lf);
		panel.appendChild(overlay);
		fNome.focus();
	});
})();
