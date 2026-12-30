/* ==========================================================================
 * NAV PILL — contrasto adattivo (on-light / on-dark) in base alla sezione
 * dietro la pill. Rileva sezioni scure: .bg-dark, <footer>, hero scuri, o
 * background con luminanza bassa. Sempre visibile.
 * ========================================================================== */
( function () {
    var pill = document.getElementById( 'pill-nav' );
    if ( ! pill ) return;

    pill.classList.add( 'is-visible' );

    // Sezione effettivamente dietro il centro della pill (ignorando la pill).
    function sectionBehind() {
        var r = pill.getBoundingClientRect();
        var cx = r.left + r.width / 2;
        var cy = r.top + r.height / 2;
        var prev = pill.style.pointerEvents;
        pill.style.pointerEvents = 'none';
        var el = document.elementFromPoint( cx, cy );
        pill.style.pointerEvents = prev;
        return el ? el.closest( 'section, footer, header, .ue-hero, .ue-evento-hero' ) : null;
    }

    function isDark( sec ) {
        if ( ! sec ) return false;
        if ( sec.tagName === 'FOOTER' ) return true;
        if ( sec.classList.contains( 'bg-dark' ) ) return true;
        if ( /ue-hero|ue-evento-hero/.test( sec.className ) ) return true;
        // Fallback: luminanza del background della sezione.
        var bg = getComputedStyle( sec ).backgroundColor || '';
        var m  = bg.match( /(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/ );
        if ( m ) {
            var alpha = m[4] === undefined ? 1 : parseFloat( m[4] );
            var lum   = 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3];
            if ( alpha > 0.5 && lum < 100 ) return true;
        }
        return false;
    }

    function update() {
        var dark = isDark( sectionBehind() );
        pill.classList.toggle( 'on-dark', dark );
        pill.classList.toggle( 'on-light', ! dark );
    }

    window.addEventListener( 'scroll', update, { passive: true } );
    window.addEventListener( 'resize', update );
    window.addEventListener( 'load', update );

    // Primo calcolo robusto: il layout/paint dell'hero può non essere pronto
    // al defer dello script, quindi rieseguiamo qualche volta dopo il paint.
    function primeUpdate() {
        update();
        var delays = [ 60, 200, 500 ];
        delays.forEach( function ( d ) { window.setTimeout( update, d ); } );
    }
    if ( 'requestAnimationFrame' in window ) {
        requestAnimationFrame( primeUpdate );
    } else {
        primeUpdate();
    }
} () );
