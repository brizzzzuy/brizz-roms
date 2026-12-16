/* ============================================================
   enhance.js  —  quiet motion for BrizZ (dark + Mont-fort restraint)
   - .js-enh on <html> activates enhance.css
   - Intro loader (0->100%), smooth scroll reveals,
     sticky-navbar state, thin scroll progress bar.
   - No parallax / glow / sheen. Honors reduced-motion.
   ============================================================ */
(function () {
    'use strict';

    var root = document.documentElement;
    root.classList.add('js-enh');

    var reduceMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function onReady(fn) {
        if (document.readyState !== 'loading') fn();
        else document.addEventListener('DOMContentLoaded', fn);
    }

    /* ---- Intro loader ---- */
    runLoader();
    function runLoader() {
        var loader = document.getElementById('loader');
        if (!loader) return;
        var num  = document.getElementById('loaderNum');
        var fill = document.getElementById('loaderFill');

        function finish() {
            if (num)  num.textContent = '100';
            if (fill) fill.style.width = '100%';
            setTimeout(function () { loader.classList.add('done'); }, 380);
            setTimeout(function () { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 1200);
        }

        if (reduceMotion) { finish(); return; }

        var p = 0;
        var timer = setInterval(function () {
            p += Math.random() * 9 + 4;       // smooth, unhurried climb
            if (p >= 94) p = 94;
            if (num)  num.textContent = Math.floor(p);
            if (fill) fill.style.width = p + '%';
        }, 120);

        window.addEventListener('load', function () {
            setTimeout(function () { clearInterval(timer); finish(); }, 300);
        });
        setTimeout(function () { clearInterval(timer); finish(); }, 4500); // safety
    }

    onReady(function () {
        setupSplitReveal();      // run before generic reveal (it removes data-reveal on headings)
        injectScrollProgress();
        setupNavbarState();
        setupScrollReveal();
        setupHud();
        if (!reduceMotion) { setupParallax(); setupCursor(); }
    });

    /* ---- Staggered word reveal on headings ---- */
    function setupSplitReveal() {
        var sel = '.hero-title, .statement p, .features-head h2, .cta-band h2,' +
                  '.page-container > h1, .tweaks-header h1, .blog-header h1,' +
                  '.about-container > h1, .device-title-header h1, .post-detail-content > h1';
        var heads = Array.prototype.slice.call(document.querySelectorAll(sel));
        if (!heads.length) return;

        heads.forEach(function (el) {
            if (el.classList.contains('split-done')) return;
            splitWords(el);
            el.removeAttribute('data-reveal');   // word reveal replaces block reveal
            el.classList.add('split-done');
        });

        var all = document.querySelectorAll('.split-done');
        if (reduceMotion || !('IntersectionObserver' in window)) {
            all.forEach(function (el) { el.classList.add('in'); });
            return;
        }
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
            });
        }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
        all.forEach(function (el) {
            if (el.getBoundingClientRect().top < window.innerHeight * 0.95) {
                requestAnimationFrame(function () { el.classList.add('in'); });
            } else { io.observe(el); }
        });
    }

    function splitWords(root) {
        var idx = 0;
        walk(root);
        function walk(parent) {
            Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
                if (node.nodeType === 3) {                 // text node
                    var text = node.nodeValue;
                    if (!text || !text.trim()) return;
                    var frag = document.createDocumentFragment();
                    text.split(/(\s+)/).forEach(function (part) {
                        if (part === '') return;
                        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
                        var w = document.createElement('span'); w.className = 'w';
                        var inner = document.createElement('span'); inner.className = 'w-in';
                        inner.textContent = part;
                        inner.style.transitionDelay = Math.min(idx, 24) * 35 + 'ms';
                        idx++;
                        w.appendChild(inner);
                        frag.appendChild(w);
                    });
                    parent.replaceChild(frag, node);
                } else if (node.nodeType === 1 && node.tagName !== 'BR') {
                    walk(node);                            // recurse, keep <em>/<span> wrappers
                }
            });
        }
    }

    /* ---- Live HUD readout ---- */
    function setupHud() {
        var hud = document.getElementById('hud');
        if (!hud) return;
        var hx = document.getElementById('hudX'), hy = document.getElementById('hudY'),
            hs = document.getElementById('hudS'), ht = document.getElementById('hudT');
        var mx = 0, my = 0;
        window.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
        var start = performance.now();
        function pad(n) { n = Math.max(0, Math.round(n)); return (n < 10 ? '00' : n < 100 ? '0' : '') + n; }
        function tick(now) {
            if (hx) hx.textContent = pad(mx);
            if (hy) hy.textContent = pad(my);
            var h = document.documentElement;
            var max = h.scrollHeight - h.clientHeight;
            var p = max > 0 ? Math.round((h.scrollTop || window.pageYOffset) / max * 100) : 0;
            if (hs) hs.textContent = p;
            if (ht) ht.textContent = ((now - start) / 1000).toFixed(1);
            requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    }

    /* ---- Custom trailing cursor ---- */
    function setupCursor() {
        if (!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches)) return;
        var cur = document.getElementById('cursor');
        if (!cur) return;
        var dot = cur.querySelector('.cursor-dot');
        var ring = cur.querySelector('.cursor-ring');
        root.classList.add('has-cursor');
        var mx = window.innerWidth / 2, my = window.innerHeight / 2, rx = mx, ry = my, raf = null;
        window.addEventListener('mousemove', function (e) {
            mx = e.clientX; my = e.clientY;
            dot.style.transform = 'translate(' + mx + 'px,' + my + 'px) translate(-50%,-50%)';
            if (!raf) raf = requestAnimationFrame(loop);
        }, { passive: true });
        function loop() {
            rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
            ring.style.transform = 'translate(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px) translate(-50%,-50%)';
            if (Math.abs(mx - rx) > 0.1 || Math.abs(my - ry) > 0.1) raf = requestAnimationFrame(loop);
            else raf = null;
        }
        var hoverSel = 'a, button, .btn, .filter-btn, .build-filter-btn, .tweak-card, .device-card, .post-list-card, .hamburger';
        document.addEventListener('mouseover', function (e) {
            if (e.target.closest(hoverSel)) cur.classList.add('is-hover');
        });
        document.addEventListener('mouseout', function (e) {
            if (e.target.closest(hoverSel)) cur.classList.remove('is-hover');
        });
    }

    /* ---- Scroll parallax: hero phones/chips drift & overlap ---- */
    function setupParallax() {
        var anchor = document.querySelector('.hero-visual');
        if (!anchor) return;
        // [selector, factor] — opposite signs make layers separate/overlap on scroll
        var map = [
            ['.phone-front', 0.10],
            ['.phone-back', -0.14],
            ['.chip-1', 0.22],
            ['.chip-2', -0.18],
            ['.chip-3', 0.26],
            ['.hero-glow', -0.07]
        ];
        var items = [];
        map.forEach(function (m) {
            var el = document.querySelector(m[0]);
            if (el) items.push({ el: el, f: m[1] });
        });
        if (!items.length) return;

        var ticking = false;
        function update() {
            var r = anchor.getBoundingClientRect();
            var off = (r.top + r.height / 2) - window.innerHeight / 2;
            for (var i = 0; i < items.length; i++) {
                items[i].el.style.setProperty('--par', (off * items[i].f).toFixed(1) + 'px');
            }
            ticking = false;
        }
        window.addEventListener('scroll', function () {
            if (!ticking) { ticking = true; requestAnimationFrame(update); }
        }, { passive: true });
        window.addEventListener('resize', update, { passive: true });
        update();
    }

    /* ---- Thin scroll progress ---- */
    function injectScrollProgress() {
        if (reduceMotion) return;
        var bar = document.createElement('div');
        bar.className = 'scroll-progress';
        document.body.appendChild(bar);
        var ticking = false;
        function update() {
            var h = document.documentElement;
            var max = h.scrollHeight - h.clientHeight;
            var p = max > 0 ? (h.scrollTop || window.pageYOffset) / max : 0;
            bar.style.transform = 'scaleX(' + p + ')';
            ticking = false;
        }
        window.addEventListener('scroll', function () {
            if (!ticking) { ticking = true; requestAnimationFrame(update); }
        }, { passive: true });
        update();
    }

    /* ---- Navbar condense on scroll ---- */
    function setupNavbarState() {
        var nav = document.getElementById('navbar');
        if (!nav) return;
        function update() { nav.classList.toggle('scrolled', (window.pageYOffset || 0) > 30); }
        window.addEventListener('scroll', update, { passive: true });
        update();
    }

    /* ---- Scroll reveal ---- */
    function setupScrollReveal() {
        var auto = [
            '.page-container > h1', '.page-container > .subtitle', '.brand-filters',
            '.device-card', '.tweak-card', '.team-member-card', '.post-list-card',
            '.tweaks-header', '.blog-header', '.about-container > *',
            '.build-details-card', '.device-title-header', '.build-filters',
            '.post-detail-content > *'
        ];
        auto.forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                if (!el.hasAttribute('data-reveal') && !el.classList.contains('split-done')) {
                    el.setAttribute('data-reveal', '');
                }
            });
        });

        var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
        if (!nodes.length) return;

        if (reduceMotion || !('IntersectionObserver' in window)) {
            nodes.forEach(function (el) { el.classList.add('is-visible'); });
            return;
        }

        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target;
                var sibs = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
                el.style.transitionDelay = Math.min(sibs, 6) * 90 + 'ms';
                el.classList.add('is-visible');
                io.unobserve(el);
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

        nodes.forEach(function (el) {
            var rect = el.getBoundingClientRect();
            if (rect.top < window.innerHeight * 0.92) {
                var sibs = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
                el.style.transitionDelay = Math.min(sibs, 6) * 90 + 'ms';
                requestAnimationFrame(function () { el.classList.add('is-visible'); });
            } else {
                io.observe(el);
            }
        });
    }
})();
