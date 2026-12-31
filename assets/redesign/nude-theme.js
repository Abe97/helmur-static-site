/* HELMUR — skin "Nude Project": enhancement progressivi (copia statica).
   - pill "View More" sulle card
   - barra "Quick size filter" ricavata dai filtri taglia del drawer
   Nessuna dipendenza, nessuna chiamata di rete. */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    document.documentElement.classList.add('np-skin');

    /* 1. View More sulle card prodotto */
    document.querySelectorAll('.hm-product-card__media').forEach(function (media) {
      if (media.querySelector('.np-viewmore')) return;
      var pill = document.createElement('span');
      pill.className = 'np-viewmore';
      pill.setAttribute('aria-hidden', 'true');
      pill.textContent = 'View More';
      media.appendChild(pill);
    });

    /* 2. Quick size filter (solo pagine archivio) */
    var archive = document.querySelector('.hm-archive');
    if (!archive) return;
    var groups = document.querySelectorAll('.hm-fdrawer .hm-fgroup');
    var sizeGroup = null;
    groups.forEach(function (g) {
      var label = g.querySelector('.hm-fgroup__label');
      if (label && /taglia/i.test(label.textContent)) sizeGroup = g;
    });
    if (!sizeGroup) return;

    var bar = document.createElement('div');
    bar.className = 'np-quickfilter';
    var lab = document.createElement('span');
    lab.className = 'np-quickfilter__label';
    lab.textContent = 'Quick size filter';
    bar.appendChild(lab);

    var chips = sizeGroup.querySelectorAll('.hm-fsize');
    var pairs = [];
    chips.forEach(function (orig) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'hm-size' + (orig.classList.contains('is-active') ? ' is-active' : '');
      chip.textContent = orig.textContent.trim();
      chip.setAttribute('aria-pressed', orig.getAttribute('aria-pressed') || 'false');
      /* copia stato attivo/pressed tra chip e filtro originale */
      var sync = function () {
        var active = orig.classList.contains('is-active');
        chip.classList.toggle('is-active', active);
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      };
      orig.addEventListener('click', function () { setTimeout(sync, 0); });
      chip.addEventListener('click', function () {
        var next = !orig.classList.contains('is-active');
        orig.classList.toggle('is-active', next);
        orig.setAttribute('aria-pressed', next ? 'true' : 'false');
        sync();
      });
      pairs.push([chip, orig, sync]);
      bar.appendChild(chip);
    });

    /* inserisce la barra subito sotto l'intestazione della collezione, prima della toolbar */
    var head = document.createElement('div');
    head.className = 'container';
    head.appendChild(bar);
    var coll = document.querySelector('.hm-collection');
    var toolbar = document.querySelector('.hm-toolbar');
    if (coll && coll.parentNode) {
      coll.parentNode.insertBefore(head, coll.nextSibling);
    } else if (toolbar && toolbar.parentNode) {
      toolbar.parentNode.insertBefore(head, toolbar);
    } else {
      archive.parentNode.insertBefore(head, archive);
    }
  });
})();
