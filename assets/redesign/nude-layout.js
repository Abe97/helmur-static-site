/* HELMUR — layout Nude Project: interazioni gallery, colori, taglie, preferiti.
   Nessuna dipendenza, nessuna chiamata di rete. */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    /* ---------- gallery: miniature + scrollspy ---------- */
    document.querySelectorAll('[data-np-gallery]').forEach(function (g) {
      var data = {};
      try { data = JSON.parse(g.getAttribute('data-images') || '{}'); } catch (e) {}
      var color = g.getAttribute('data-color') || '';
      var thumbs = g.querySelector('[data-np-thumbs]');
      var stage = g.querySelector('[data-np-stage]');

      function render(imgs, activeIndex) {
        if (!imgs || !imgs.length) return;
        stage.innerHTML = imgs.map(function (src, i) {
          return '<figure class="np-shot" data-shot="' + i + '"><img src="' + src + '" alt="" loading="' + (i === 0 ? 'eager' : 'lazy') + '" decoding="async"></figure>';
        }).join('');
        thumbs.innerHTML = imgs.map(function (src, i) {
          return '<button type="button" class="np-thumb' + (i === (activeIndex || 0) ? ' is-active' : '') + '" data-thumb="' + i + '" aria-label="Foto ' + (i + 1) + '"><img src="' + src + '" alt="" loading="lazy"></button>';
        }).join('');
        bind();
      }

      function setActive(i) {
        thumbs.querySelectorAll('.np-thumb').forEach(function (b, j) {
          b.classList.toggle('is-active', j === i);
        });
      }

      function bind() {
        var shots = Array.prototype.slice.call(stage.querySelectorAll('.np-shot'));
        thumbs.querySelectorAll('.np-thumb').forEach(function (b) {
          b.addEventListener('click', function () {
            var i = parseInt(b.getAttribute('data-thumb'), 10);
            setActive(i);
            var target = shots[i];
            if (!target) return;
            var mobile = window.matchMedia('(max-width: 1023.98px)').matches;
            if (mobile) {
              stage.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
            } else {
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
        });
        if ('IntersectionObserver' in window && shots.length > 1) {
          var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
              if (e.isIntersecting) setActive(parseInt(e.target.getAttribute('data-shot'), 10));
            });
          }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
          shots.forEach(function (s) { io.observe(s); });
        }
      }

      /* cambio colore: ricostruisce la gallery */
      document.querySelectorAll('.np-swatch').forEach(function (sw) {
        sw.addEventListener('click', function () {
          var c = sw.getAttribute('data-color');
          document.querySelectorAll('.np-swatch').forEach(function (s) { s.classList.toggle('is-active', s === sw); });
          if (data[c] && data[c].length) {
            color = c;
            render(data[c], 0);
            setActive(0);
          }
        });
      });

      bind();
    });

    /* ---------- taglie: selezione singola ---------- */
    document.querySelectorAll('.np-sizes__row').forEach(function (row) {
      row.querySelectorAll('.np-size').forEach(function (b) {
        b.addEventListener('click', function () {
          row.querySelectorAll('.np-size').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        });
      });
    });

    /* ---------- cuore preferiti ---------- */
    document.querySelectorAll('.np-heart').forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.classList.toggle('is-active');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });

    /* ---------- quick size filter: selezione singola ---------- */
    document.querySelectorAll('.np-qsf__panel').forEach(function (panel) {
      panel.querySelectorAll('.np-qsf__chip').forEach(function (c) {
        c.addEventListener('click', function () {
          panel.querySelectorAll('.np-qsf__chip').forEach(function (x) { x.classList.toggle('is-active', x === c); });
        });
      });
    });
  });
})();
