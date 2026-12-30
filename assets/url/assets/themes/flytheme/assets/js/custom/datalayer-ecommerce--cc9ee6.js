/**
 * dataLayer e-commerce GA4 — lato browser (Helmur).
 *
 * Legge window.hmDL (stampato da modules/datalayer-ecommerce.php) e:
 *  - spinge gli eventi di pagina (view_item, view_cart, begin_checkout, purchase)
 *  - osserva le card [data-gtm-item] per view_item_list / select_item,
 *    anche quelle iniettate dopo (carica altri, filtri, ricerca, wishlist)
 *  - ascolta 'hm:fragments' (hm-minicart.js): add_to_cart / remove_from_cart
 *    dal mini-cart, con l'item calcolato dal server
 *  - ascolta 'ns:wishlist-change' (ns-wishlist): add_to_wishlist
 *  - ascolta 'cwginstock_success_ajax' (Back In Stock Notifier): join_waitlist
 *  - sul carrello/checkout a blocchi fa il diff dello store wc/store/cart
 *    (add_to_cart / remove_from_cart) e intercetta spedizione e pagamento
 *    (add_shipping_info / add_payment_info)
 *
 * Nessun riferimento a GA4 o a ID di misurazione: e' tutto in GTM.
 */
(function () {
    'use strict';

    window.dataLayer = window.dataLayer || [];

    var DL       = window.hmDL || {};
    var CURRENCY = DL.currency || 'EUR';

    function push(eventName, ecommerce) {
        // Azzerare l'oggetto evita che GA4 erediti item dall'evento precedente.
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({ event: eventName, ecommerce: ecommerce });
    }

    function value(items) {
        var v = items.reduce(function (s, i) {
            return s + (parseFloat(i.price) || 0) * (parseInt(i.quantity, 10) || 1);
        }, 0);
        return Math.round(v * 100) / 100;
    }

    function clone(o) { return JSON.parse(JSON.stringify(o)); }

    /* ------------------------------------------------------------------ */
    /* 1. Eventi di pagina                                                 */
    /* ------------------------------------------------------------------ */
    (DL.events || []).forEach(function (e) {
        if (e && e.event && e.ecommerce) push(e.event, e.ecommerce);
    });

    /* ------------------------------------------------------------------ */
    /* 2. Card: view_item_list + select_item                               */
    /* ------------------------------------------------------------------ */
    var seen       = new WeakSet();
    var counters   = {};   // indice progressivo per lista
    var queue      = {};   // lista -> items in attesa di invio
    var flushTimer = null;

    function parseItem(card) {
        try { return JSON.parse(card.getAttribute('data-gtm-item')); } catch (e) { return null; }
    }

    function listOf(card) {
        if (card.getAttribute('data-gtm-list')) return card.getAttribute('data-gtm-list');
        var wrap = card.closest('[data-gtm-list]');
        if (wrap) return wrap.getAttribute('data-gtm-list');
        return document.title;
    }

    function flush() {
        flushTimer = null;
        Object.keys(queue).forEach(function (list) {
            var items = queue[list];
            if (!items.length) return;
            push('view_item_list', { item_list_name: list, items: items });
        });
        queue = {};
    }

    function enqueueImpression(card) {
        if (seen.has(card)) return;
        seen.add(card);
        var item = parseItem(card);
        if (!item) return;
        var list = listOf(card);
        counters[list] = (counters[list] || 0) + 1;
        item.item_list_name = list;
        item.index = counters[list];
        card.setAttribute('data-gtm-index', String(item.index));
        (queue[list] = queue[list] || []).push(item);
        if (!flushTimer) flushTimer = setTimeout(flush, 700);
    }

    var io = ('IntersectionObserver' in window)
        ? new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                io.unobserve(en.target);
                enqueueImpression(en.target);
            });
        }, { threshold: 0.5 })
        : null;

    function observeCards(root) {
        var cards = (root || document).querySelectorAll('[data-gtm-item]');
        cards.forEach(function (c) {
            if (c.__gtmObserved) return;
            c.__gtmObserved = true;
            if (io) io.observe(c); else enqueueImpression(c);
        });
    }

    observeCards(document);

    if ('MutationObserver' in window) {
        new MutationObserver(function (muts) {
            var need = false;
            for (var i = 0; i < muts.length && !need; i++) {
                if (muts[i].addedNodes && muts[i].addedNodes.length) need = true;
            }
            if (need) observeCards(document);
        }).observe(document.body, { childList: true, subtree: true });
    }

    document.addEventListener('click', function (e) {
        var link = e.target.closest('a');
        if (!link) return;
        var card = link.closest('[data-gtm-item]');
        if (!card) return;
        var item = parseItem(card);
        if (!item) return;
        var list = listOf(card);
        item.item_list_name = list;
        var idx = parseInt(card.getAttribute('data-gtm-index'), 10);
        if (idx) item.index = idx;
        push('select_item', { item_list_name: list, items: [item] });
    }, true);

    /* ------------------------------------------------------------------ */
    /* 3. Mini-cart: l'item aggiunto/rimosso arriva nei fragment          */
    /* ------------------------------------------------------------------ */
    document.addEventListener('hm:fragments', function (e) {
        var f = e.detail || {};
        if (f.hm_gtm_added && typeof f.hm_gtm_added === 'object') {
            push('add_to_cart', { currency: CURRENCY, value: value([f.hm_gtm_added]), items: [f.hm_gtm_added] });
        }
        if (f.hm_gtm_removed && typeof f.hm_gtm_removed === 'object') {
            push('remove_from_cart', { currency: CURRENCY, value: value([f.hm_gtm_removed]), items: [f.hm_gtm_removed] });
        }
    });

    /* ------------------------------------------------------------------ */
    /* 4. Wishlist (ns-wishlist): add_to_wishlist                          */
    /* ------------------------------------------------------------------ */
    function itemForProductId(id) {
        if (DL.product && String(DL.product.id) === String(id)) return clone(DL.product.item);
        var card = document.querySelector('[data-gtm-pid="' + id + '"]');
        return card ? parseItem(card) : null;
    }

    document.addEventListener('ns:wishlist-change', function (e) {
        var d = e.detail || {};
        if (d.azione !== 'add' || !d.id) return;
        var item = itemForProductId(d.id);
        if (!item) return;
        delete item.index; delete item.item_list_name;
        push('add_to_wishlist', { currency: CURRENCY, value: value([item]), items: [item] });
    });

    /* ------------------------------------------------------------------ */
    /* 5. Lista d'attesa (Back In Stock Notifier): join_waitlist           */
    /* ------------------------------------------------------------------ */
    function itemForVariation(vid, pid) {
        var p = DL.product;
        if (p && p.variations && vid && p.variations[String(vid)]) return clone(p.variations[String(vid)]);
        return itemForProductId(pid || (p && p.id));
    }

    function bindWaitlist() {
        if (!window.jQuery || !window.jQuery.fn) return false;
        jQuery(document).on('cwginstock_success_ajax', function (e, data) {
            data = data || {};
            var item = itemForVariation(data.variation_id, data.product_id);
            if (!item) return;
            delete item.index; delete item.item_list_name;
            push('join_waitlist', { currency: CURRENCY, value: value([item]), items: [item] });
        });
        return true;
    }
    if (!bindWaitlist()) {
        // jQuery e' caricato dal plugin, puo' arrivare dopo di noi
        var jqTries = 0;
        var jqWaiter = setInterval(function () {
            if (bindWaitlist() || ++jqTries > 50) clearInterval(jqWaiter);
        }, 200);
    }

    /* ------------------------------------------------------------------ */
    /* 6. Carrello / checkout a blocchi                                    */
    /* ------------------------------------------------------------------ */
    if (!DL.isCart && !DL.isCheckout) return;

    function storeReady() {
        return window.wp && wp.data && typeof wp.data.select === 'function' && wp.data.select('wc/store/cart');
    }

    var tries = 0;
    var waiter = setInterval(function () {
        tries++;
        if (storeReady()) { clearInterval(waiter); startStoreSync(); }
        else if (tries > 75) { clearInterval(waiter); } // 15 s: niente blocchi in pagina
    }, 200);

    function storeItems() {
        var data = wp.data.select('wc/store/cart').getCartData();
        var base = DL.cartItems || {};
        return (data.items || []).map(function (ci) {
            var known = base[String(ci.id)] ? clone(base[String(ci.id)]) : {
                item_id: ci.sku || String(ci.id),
                item_name: ci.name,
                item_brand: 'Helmur'
            };
            var mu = Math.pow(10, (ci.prices && ci.prices.currency_minor_unit) || 2);
            known.price    = Math.round((parseInt(ci.prices && ci.prices.price, 10) || 0) / mu * 100) / 100;
            known.quantity = parseInt(ci.quantity, 10) || 1;
            return known;
        });
    }

    function snapshot(items) {
        var m = {};
        items.forEach(function (i) { m[i.item_id] = i; });
        return m;
    }

    function selectedShipping() {
        var rates = wp.data.select('wc/store/cart').getCartData().shippingRates || [];
        var names = [];
        rates.forEach(function (pkg) {
            (pkg.shipping_rates || []).forEach(function (r) { if (r.selected) names.push(r.name); });
        });
        return names.join(' | ');
    }

    function activePayment() {
        try {
            var sel = wp.data.select('wc/store/payment');
            return sel && sel.getActivePaymentMethod ? sel.getActivePaymentMethod() : '';
        } catch (e) { return ''; }
    }

    function startStoreSync() {
        // Il punto di partenza e' il carrello stampato dal server, non lo store:
        // cosi' l'idratazione iniziale dei blocchi non viene letta come "aggiunta".
        var prev = snapshot(Object.keys(DL.cartItems || {}).map(function (k) { return DL.cartItems[k]; }));
        var prevShipping   = null;
        var prevPayment    = null;
        var pushedShipping = false;
        var pushedPayment  = false;
        var wasProcessing  = false;

        wp.data.subscribe(function () {
            var cartSel = wp.data.select('wc/store/cart');
            if (!cartSel) return;

            var cur = snapshot(storeItems());

            Object.keys(cur).forEach(function (k) {
                var c = cur[k], p = prev[k];
                if (!p) {
                    push('add_to_cart', { currency: CURRENCY, value: value([c]), items: [c] });
                } else if (c.quantity > p.quantity) {
                    var d = clone(c); d.quantity = c.quantity - p.quantity;
                    push('add_to_cart', { currency: CURRENCY, value: value([d]), items: [d] });
                } else if (c.quantity < p.quantity) {
                    var r = clone(c); r.quantity = p.quantity - c.quantity;
                    push('remove_from_cart', { currency: CURRENCY, value: value([r]), items: [r] });
                }
            });
            Object.keys(prev).forEach(function (k) {
                if (!cur[k]) push('remove_from_cart', { currency: CURRENCY, value: value([prev[k]]), items: [prev[k]] });
            });
            prev = cur;

            if (!DL.isCheckout) return;

            // add_shipping_info: quando l'utente cambia tariffa (non al primo render)
            var ship = selectedShipping();
            if (prevShipping === null) {
                prevShipping = ship;
            } else if (ship && ship !== prevShipping) {
                prevShipping = ship;
                pushedShipping = true;
                var itemsS = Object.keys(cur).map(function (k) { return cur[k]; });
                push('add_shipping_info', { currency: CURRENCY, value: value(itemsS), shipping_tier: ship, items: itemsS });
            }

            // add_payment_info: quando l'utente sceglie un metodo diverso da quello
            // iniziale (Revolut Pay / carta), una volta sola
            var pay = activePayment();
            if (prevPayment === null) {
                if (pay) prevPayment = pay;
            } else if (pay && pay !== prevPayment && !pushedPayment) {
                prevPayment = pay;
                pushedPayment = true;
                var itemsP = Object.keys(cur).map(function (k) { return cur[k]; });
                push('add_payment_info', { currency: CURRENCY, value: value(itemsP), payment_type: pay, items: itemsP });
            }

            // Al click su "Effettua ordine": spedizione (se mai spinta) e pagamento
            var checkoutSel = wp.data.select('wc/store/checkout');
            var processing  = false;
            try {
                processing = !!(checkoutSel && ((checkoutSel.isProcessing && checkoutSel.isProcessing()) ||
                    (checkoutSel.isBeforeProcessing && checkoutSel.isBeforeProcessing()) ||
                    (checkoutSel.getCheckoutStatus && /processing|before_processing/.test(checkoutSel.getCheckoutStatus()))));
            } catch (e) {}
            if (processing && !wasProcessing) {
                var items = Object.keys(cur).map(function (k) { return cur[k]; });
                if (!pushedShipping) {
                    pushedShipping = true;
                    push('add_shipping_info', { currency: CURRENCY, value: value(items), shipping_tier: selectedShipping(), items: items });
                }
                if (!pushedPayment) {
                    pushedPayment = true;
                    push('add_payment_info', { currency: CURRENCY, value: value(items), payment_type: activePayment(), items: items });
                }
            }
            wasProcessing = processing;
        });
    }
})();
