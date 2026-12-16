/* Glide: smooth, speed-limited mouse-wheel scrolling.
   A hard flick eases the page along instead of flinging it.
   Touch, keyboard, scrollbar and anchor jumps stay native.
   Off when the visitor asks for reduced motion. */
(() => {
  if (window.__glide || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.__glide = true;

  const EASE = 0.09;        // share of the remaining distance covered per 60 Hz frame
  const MAX_SPEED = 2.4;    // viewport heights per second, at most
  const MAX_AHEAD = 1.4;    // the target never runs more than this many viewports ahead
  const doc = document.documentElement;
  let target = 0, current = 0, written = -1, last = 0, running = false;

  const limit = () => Math.max(0, doc.scrollHeight - innerHeight);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // A wheel over a box that can still scroll itself belongs to that box.
  function ownedByInner(node, dy) {
    for (; node && node !== document.body && node !== doc; node = node.parentElement) {
      if (!(node instanceof Element)) continue;
      const oy = getComputedStyle(node).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
        if (dy < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
      }
    }
    return false;
  }

  function onWheel(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= innerHeight;
    if (!dy || ownedByInner(e.target, dy)) return;
    e.preventDefault();
    if (!running) { current = target = scrollY; written = -1; }
    const ahead = MAX_AHEAD * innerHeight;
    target = clamp(target + dy, Math.max(0, current - ahead), Math.min(limit(), current + ahead));
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); }
  }

  function step(now) {
    // Something else moved the page (keys, scrollbar, a link, a script): hand over.
    if (written >= 0 && Math.abs(scrollY - written) > 2) { running = false; return; }
    const dt = Math.min(64, now - last); last = now;
    target = clamp(target, 0, limit());
    const gap = target - current;
    let move = gap * (1 - Math.pow(1 - EASE, dt / 16.667));
    const cap = MAX_SPEED * innerHeight * dt / 1000;
    move = clamp(move, -cap, cap);
    current = Math.abs(gap) < 0.5 ? target : current + move;
    window.scrollTo({ top: current, behavior: 'instant' });
    written = scrollY;
    if (current === target) { running = false; return; }
    requestAnimationFrame(step);
  }

  addEventListener('wheel', onWheel, { passive: false });
})();
