// A sticky page and one native scroll interval between each pair of stops.
// Measuring the runway keeps the stops independent of mobile toolbar height.
function createProjects(work, motion, request, smooth, clamp) {
  const wrap = work.querySelector('.work-wrap'), list = wrap.querySelector('.work-list');
  const pages = [...list.querySelectorAll('.model')];
  const steps = pages.length - 1;
  work.style.setProperty('--steps', Math.max(0, steps));
  for (const page of pages) {
    [...page.querySelectorAll('dt')].forEach((label, i) => {
      const delay = Math.min(.32, i * .085);
      label.style.setProperty('--delay', delay);
      label.nextElementSibling.style.setProperty('--delay', delay);
    });
  }
  let paged = false, current = -1;
  const turns = new Map();

  function finish(page) {
    page.style.removeProperty('opacity');
    page.style.removeProperty('translate');
    page.style.removeProperty('--turn');
    page.style.removeProperty('pointer-events');
    turns.delete(page);
  }
  function turn(page, enter, sign) {
    // Reverse a half-finished turn from the last frame on screen.
    const alpha = turns.get(page)?.alpha ?? Number(!enter);
    const y = turns.get(page)?.y ?? (enter ? sign*3 : 0);
    const reveal = turns.get(page)?.reveal ?? alpha;
    turns.set(page, { enter, sign, alpha, y, reveal, from:alpha, startY:y, startReveal:reveal });
  }
  function show(index, immediate) {
    if (immediate) for (const page of turns.keys()) finish(page);
    if (index === current) return;
    const out = pages[current], next = pages[index];
    out?.classList.remove('current');
    next?.classList.add('current');
    if (out && next && !immediate) {
      const sign = Math.sign(index-current);
      turn(out, false, sign);
      turn(next, true, sign);
    }
    current = index;
  }
  function advance(time) {
    for (const [page, p] of turns) {
      p.start ??= time;
      const age = time - p.start;
      const k = p.enter ? smooth(.1,.65,age) : smooth(0,.18,age);
      if (k === 1) { finish(page); continue; }
      p.alpha = p.enter ? p.from + (1-p.from)*smooth(.14,.36,age) : p.from*(1-k);
      p.y = p.startY*(1-k) - (p.enter ? 0 : p.sign*k*3);
      p.reveal = p.startReveal + (Number(p.enter)-p.startReveal)*k;
      page.style.setProperty('--turn', p.reveal.toFixed(3));
      // A rapid reversal must not make an invisible destination clickable.
      page.style.pointerEvents = p.alpha < .5 ? 'none' : '';
      page.style.opacity = p.alpha;
      page.style.translate = '0 ' + p.y + 'svh';
    }
    return turns.size > 0;
  }
  function layout() {
    paged = !motion.matches && pages.length > 0;
    work.classList.toggle('paged', paged);
    // At extreme zoom or with unusually long imported copy, keep every
    // detail readable in normal flow instead of cropping a sticky page.
    const minRoom = matchMedia('(max-width: 800px)').matches ? 96 : 12;
    if (paged && list.firstElementChild.offsetTop < minRoom) {
      paged = false;
      work.classList.remove('paged');
    }
    if (!paged) {
      show(-1, true);
      list.style.removeProperty('opacity');
      list.style.removeProperty('translate');
      list.style.removeProperty('pointer-events');
      list.style.removeProperty('--turn');
    }
  }
  function stride(box, height) {
    return steps > 0 ? (box.height - height) / steps : height;
  }
  function align(index) {
    if (!pages[index]) return;
    if (paged) {
      const box = wrap.getBoundingClientRect();
      scrollBy({ top:box.top + index * stride(box,list.getBoundingClientRect().height), behavior:'instant' });
      show(index, true);
    } else pages[index].scrollIntoView({ block:'center', behavior:'instant' });
    request();
  }
  list.addEventListener('focusin', event => {
    const index = pages.indexOf(event.target.closest('.model'));
    if (!paged || index < 0) return;
    if (index !== current || event.target.matches(':focus-visible') ||
        Math.abs(list.getBoundingClientRect().top) > 1) align(index);
  });
  function read(w, h, compact, hood) {
    const box = wrap.getBoundingClientRect();
    if (!paged) {
      const prints = [];
      let index = -1;
      if (box.top < h && box.bottom > 0) pages.forEach((page, i) => {
        const {top, height} = page.getBoundingClientRect();
        const y = top + (compact ? hood : height) / 2;
        const r = compact ? Math.min(hood * .43, w * .39) : Math.min(height * .36, w * .19);
        if (y + 1.3*r > 0 && y - 1.3*r < h) prints.push({ page, eye:[w*(compact ? .5 : .747), y, r] });
        if (top <= h/2 && top + height > h/2) index = i;
      });
      return { index, amount:0, prints, inList:box.top < h && box.bottom > 0 };
    }
    // On phones the visible page can be shorter than the fixed canvas.
    // Release only when the bottom of that page actually starts to move.
    const height = list.getBoundingClientRect().height;
    const position = clamp(-box.top / stride(box,height), 0, steps);
    const index = Math.round(position);
    const bottom = box.bottom/height;
    // On phones let Skills clear the mask before growing the field.
    const amount = compact ? smooth(hood*.88, 0, box.top) * smooth(.45,1,bottom)
                           : smooth(.75,.04,box.top/height) * smooth(.31,.98,bottom);
    show(index, amount < .05);
    // As the last page releases, clear the copy before the mobile dock
    // can pass over it. The GitHub link follows in regular document flow.
    const exit = compact ? smooth(.995, .8, bottom) : 0;
    const shift = exit * height * .125;
    const heading = list.firstElementChild.offsetTop;
    const room = heading - clamp(height-box.bottom-shift, 0, height*.075);
    list.style.setProperty('--turn', smooth(height-heading, .12*height, box.top).toFixed(3));
    list.style.opacity = 1 - exit;
    list.style.translate = '0 ' + shift + 'px';
    list.style.pointerEvents = exit > .5 ? 'none' : '';
    return {
      index, amount, page:box.top < height*.52 && bottom > .32 ? pages[index] : null,
      room, position
    };
  }
  layout();
  return { layout, read, align, advance };
}

// Read the document once on scroll. Both edges of the paper, the type,
// the light and the field use these same positions, in either direction.
function createJourney({ hero, art, smooth, mix, clamp, request, motion }) {
  const select = selector => document.querySelector(selector);
  const paper = select('#about'), skills = select('.skills-wrap');
  const work = select('#work'), now = select('#now'), footer = select('footer');
  const guard = select('.guard'), landing = select('.landing');
  const projects = createProjects(work, motion, request, smooth, clamp);
  const rows = [...document.querySelectorAll('.details article, .guide li, footer ul a')];
  const titles = [...document.querySelectorAll('.statement, .me h2, .tested h2, .guide h2, footer .brand')];
  const items = [...titles, ...rows];
  const facts = [...select('.facts').querySelectorAll('dt')];
  const skillRows = skills.querySelectorAll('article').length;
  const nowRows = now.querySelectorAll('li').length;
  let hovered, focused, active, engaged;
  const presses = new Map();

  for (const row of rows) {
    // Contact links lift off their baseline. Track their stationary list
    // items so the motion cannot trigger a spurious pointerleave.
    const hit = footer.contains(row) ? row.parentElement : row;
    hit.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') { hovered = row; request(); }
    });
    hit.addEventListener('pointerleave', () => {
      if (hovered === row) { hovered = null; request(); }
    });
    row.addEventListener('focusin', () => { focused = row; request(); });
    row.addEventListener('focusout', () => { focused = null; request(); });
  }
  document.addEventListener('focusin', ({target}) => {
    if (!target.matches(':is(a,button):focus-visible') || target.closest('.paged .model')) return;
    // The browser can scroll a sticky child to the end of its runway
    // on Shift+Tab. Restore the interactive shot before focusing its controls.
    if (hero.contains(target) && hero.getBoundingClientRect().top < 0) {
      hero.scrollIntoView({block:'start', behavior:'instant'});
    }
    const {top, bottom} = target.getBoundingClientRect();
    const mask = !hero.contains(target) && guard.classList.contains('cover') ? guard.offsetHeight : 0;
    // Native tab scrolling can stop flush with the viewport, hiding the
    // 3px outline and its 5px offset even when the link is fully visible.
    if (top < mask + 8 || bottom > innerHeight - 8) {
      target.scrollIntoView({ block:'center', behavior:'instant' });
    }
  });

  // Measure the layout before the heading tilts up. Reading its translated
  // box here would feed the last reveal back into the next scroll sample.
  function layoutBox(el) {
    let top = -scrollY;
    for (let node = el; node; node = node.offsetParent) top += node.offsetTop;
    const height = el.offsetHeight;
    return { top, height, bottom:top + height };
  }

  // The rule, title and arrow start on the same frame as the impression.
  // Reverse from the displayed position even on rapid changes of focus.
  function press(row, to) {
    if (!row) return;
    const value = presses.get(row)?.value ?? 0;
    presses.set(row, { from:value, value, to, start:null });
    row.classList.toggle('pressed', to > 0);
  }
  function advanceRows(time, still) {
    let moving = projects.advance(time);
    for (const [row, p] of presses) {
      if (p.start === null) p.start = time;
      if (p.value !== p.to) {
        const k = still ? 1 : smooth(.03, p.to ? .58 : .38, time - p.start);
        p.value = k === 1 ? p.to : p.from + (p.to - p.from) * k;
        row.style.setProperty('--press', p.value.toFixed(3));
        moving ||= k < 1;
      }
      if (!p.value && !p.to) {
        row.style.removeProperty('--press');
        presses.delete(row);
      }
    }
    return moving;
  }

  // The edge meets the field first, then rolls across the blank margin.
  // Its depth and the camera bank share the section's eased progress.
  function edge(section, y, w, h, compact, still, phase) {
    const depth = still ? 0 : Math.min(w * .19, h * .16) * (1 - phase);
    if (depth < .5 || y > h) {
      section.style.removeProperty('--rim');
      return;
    }
    const center = (compact ? .5 : .74) * (1 - .72 * phase);
    const points = Array.from({length: 41}, (_, i) => {
      const d = i / 40 - center;
      const arc = 1 - Math.sqrt(1 - d*d);
      const roll = 4 * phase * (1 - phase) * (1 - Math.cos(8 * d));
      return depth * (arc * 2.45 + roll * .33);
    });
    const polygon = top => 'polygon(0 0,' + points.map((dy,i) =>
      i * 2.5 + '% ' + (top + dy).toFixed(1) + 'px').join(',') + ',100% 0)';
    section.style.setProperty('--rim', polygon(0));
    // Continue the same curved edge through the opening in the mobile dock.
    if (compact && section === now) return polygon(y);
  }

  // One stroke between adjacent row centers, including unequal row heights.
  // The copy can wrap, or a row can be added, without retiming the camera.
  function rowPosition(boxes, first, count, line) {
    let previous;
    for (let i = 0; i < count; i++) {
      const box = boxes[titles.length + first + i];
      const center = box.top + box.height / 2;
      if (center >= line) return i ? i - 1 + (line - previous) / (center - previous) : 0;
      previous = center;
    }
    return Math.max(0, count - 1);
  }

  // Alternate ends of one arc. At each integer stop both the bank and
  // the derivative vanish, so a reversal retraces the same route.
  function stroke(position) {
    const stop = Math.floor(position);
    const k = smooth(.08, .92, position - stop);
    const sign = stop % 2 ? -1 : 1;
    return { side:sign * (1 - 2*k), bank:sign * 4*k*(1-k) };
  }

  // Compose the framing in CSS pixels, once per scroll sample. Radius
  // here describes the outside of the assembly, even with the cuts open.
  function frameDisc(w, h, compact, boxes, line, path) {
    const { start, hood, enter, skillsIn, workIn, night, close, target, project } = path;
    const dock = compact ? Math.min(hood*.39, w*.38) : Math.min(w*.211, h*.388);
    const endRadius = Math.min(w*.439, target.height*.55);
    const endY = compact ? h*.415 : target.top + target.height*.55;
    let x = w*(compact ? .5 : .75), y = compact ? hood*.43 : h*.5;
    let radius = dock, tilt = .94, yaw = -.08, roll = .04;
    function to(k, cx, cy, size, pitch, turn, bank) {
      x = mix(x, cx, k); y = mix(y, cy, k); radius = mix(radius, size, k);
      tilt = mix(tilt, pitch, k); yaw = mix(yaw, turn, k); roll = mix(roll, bank, k);
    }
    if (motion.matches) {
      // No interpolation or scroll-dependent angles in the still version.
      if (skillsIn || night) tilt = 1.16;
      if (close) to(1, w*.5, compact ? endY : h*.4, endRadius, 1.02, 0, 0);
      return { x, y, radius, tilt, yaw, roll, aperture:0 };
    }

    const crest = k => 4*k*(1-k);
    const [, biography, tested] = boxes;
    const approach = smooth(h*.97, h*.34, biography.top);
    const inspect = smooth(h*1.02, line, tested.top);
    const open = inspect*(1-skillsIn);
    const seam = crest(night);
    const aperture = .64*open + .57*seam;

    // Catch the rising paper, climb to a small bowl, then make a long
    // reverse sweep down to the facts. On phones the sweep runs sideways.
    to(1, w*(compact ? .27 : .805), compact ? hood*.43 : h*.313,
       dock*.69, .56, -.72, .4);
    to(1-enter, w*(compact ? .56 : .714), Math.min(start-.06*h, h*.78),
       dock*.94, .43, .38, -.32);
    to(approach, w*(compact ? .63 : .728), compact ? hood*.44 : h*.636,
       dock*(compact ? .93 : .97), .93, .52, -.29);
    to(inspect, w*(compact ? .5 : .756), compact ? hood*.426 : h*.477,
       dock*1.06, 1.35, 1.28, .42);

    function follow(k, row, amplitude) {
      const { side, bank } = stroke(row);
      to(k, w*(compact ? .5-.162*side : .75-.034*side),
         compact ? hood*.43 : h*(.5+.102*side*amplitude),
         dock*(.864+.106*side-.085*Math.abs(bank)), 1.128-.28*Math.abs(bank),
         .15*side+.54*bank, -.09*side-.31*bank);
    }
    follow(skillsIn, rowPosition(boxes, 0, skillRows, line), 1);

    // Push past the far rim only at the entrance. Page turns trade height
    // for bank, with a broad face left for the scene at either end.
    const { side, bank } = stroke(project.position || 0);
    const room = project.room ?? hood;
    const pageRadius = compact ? Math.min(room*.405, w*.41) : Math.min(w*.216, h*.429);
    to(project.amount, w*(compact ? .5-.054*side : .751+.03*side),
       compact ? room*(.48+.047*side) : h*(.5+.103*side),
       pageRadius*(.93+.07*side), 1.22, .13*side, -.068*side);
    const push = crest(workIn);
    to(push, w*(compact ? .88 : .956), compact ? hood*.432 : h*.51,
       compact ? dock*1.51 : Math.min(w*.422,h*.73), .42, -.48, .12);

    follow(night, rowPosition(boxes, skillRows, nowRows, line), .57);
    to(seam, w*(compact ? .5 : .764), compact ? hood*.431 : h*.49,
       dock*1.045, 1.31, -1.29, -.41);

    // Stay on the outside of the last link until the blank landing
    // reaches the disc. Cross the page low, then roll up into the name.
    const cross = compact ? close : smooth(.52*h, 0, target.top);
    const bend = crest(cross);
    if (!compact) y = mix(y, .697*h, smooth(.92*h, .54*h, target.top));
    to(cross, w*.5, endY, endRadius, 1.02, 0, 0);
    x += (compact ? .16 : .032)*w*bend;
    y += (compact ? -.056 : .036)*h*bend;
    tilt -= .55*bend; yaw += .78*bend; roll -= .59*bend;
    // Bank only while moving. Keep the lateral position tied to the page,
    // so a pause between centers leaves a full face for the current scene.
    const rock = bank*project.amount*(1-push)*(1-night)*(1-cross);
    const bottomLimit = compact && enter === 1 && !cross ? mix(hood*.81, room*.96, project.amount) : null;
    return { x, y, radius:radius/(1+aperture), tilt, yaw, roll, aperture, rock, bottomLimit };
  }

  function read(w, h, compact) {
    const still = motion.matches;
    const a = art.getBoundingClientRect(), opening = hero.getBoundingClientRect();
    const travel = opening.height - hero.firstElementChild.offsetHeight;
    const start = paper.getBoundingClientRect().top;
    const skillTop = skills.getBoundingClientRect().top;
    const workTop = work.getBoundingClientRect().top;
    const dark = now.getBoundingClientRect().top;
    const {top:end, bottom, height:footHeight} = footer.getBoundingClientRect();
    const target = landing.getBoundingClientRect();
    const hood = guard.offsetHeight;
    const boxes = items.map(layoutBox);
    const factBoxes = facts.map(layoutBox);
    const project = projects.read(w, h, compact, hood);
    const progress = still || travel <= 1 ? 0 : clamp(-opening.top / travel);
    const onPage = (h - start) / h;
    const leave = still ? Number(start <= h * .45) :
      travel <= 1 ? smooth(0, .52, onPage) : smooth(.76, 1, progress);
    const focusLine = compact ? (h + hood) * .5 : h * .5;
    // Keep the sculpture docked until the last link has cleared its path.
    const finish = Math.max(0, h - footHeight);
    const release = compact ? finish + h * .33 : h;
    const close = still ? Number(end < finish + h*.05) : smooth(release, finish, end);
    const enter = still ? leave : smooth(.09, compact ? .64 : .79, onPage);
    const arrive = (y, from, to) => still ? Number(y < h * .77) : smooth(from, to, y);
    const skillsIn = arrive(skillTop, h*.89, focusLine);
    const workIn = arrive(workTop, compact ? hood*1.61 : h*.68, 0);
    const night = arrive(dark, compact ? hood*.98 : h*.91, compact ? -hood*.1 : h*.07);
    edge(paper, start, w, h, compact, still, enter);
    const rim = edge(now, dark, w, h, compact, still, night);
    const cover = compact && leave === 1 && start < hood + 15 && end > 0 && !project.inList && project.amount < .95;
    guard.classList.toggle('cover', cover);
    if (cover) guard.style.setProperty('--paper', rim || 'inset(' + Math.max(0, start) + 'px 0 ' + Math.max(0, hood - dark) + 'px)');
    const hide = smooth(.04, .23, progress);
    hero.style.setProperty('--fold', hide);
    hero.style.setProperty('--flash', smooth(.68, .8, progress));
    hero.classList.toggle('folded', hide === 1);
    hero.classList.toggle('closing', progress >= .8);

    const fronts = [];
    factBoxes.forEach(({top, bottom}, i) => {
      if (top > h || bottom < 0) return;
      const k = still ? 1 : smooth(0, .14, 1 - top/h);
      facts[i].style.setProperty('--reveal', k.toFixed(3));
      facts[i].nextElementSibling.style.setProperty('--reveal', k.toFixed(3));
    });
    let closest, priority, distance = Infinity;
    items.forEach((el, i) => {
      const {top, bottom, height} = boxes[i];
      if (bottom < 0 || top > h) return;
      const title = i < titles.length, contact = footer.contains(el);
      const span = contact ? .12 : title ? .26 : .19;
      const shown = still ? 1 : smooth(0, span, 1 - top / h);
      el.style.setProperty('--reveal', shown.toFixed(3));
      // The same crest travels from the type column through the far rim.
      if (shown > 0 && shown < 1 && (title || !contact)) {
        fronts.push({ x:2.6 * shown - 1.3, power:(title ? 1 : .72) * 4 * shown * (1 - shown) });
      }
      if (title) return;
      const d = Math.abs(top + height * .5 - focusLine);
      if (el === focused || (el === hovered && !priority)) priority = el;
      if (!contact && d < distance && top < focusLine + h * .14 && bottom > focusLine - h * .14) {
        closest = el;
        distance = d;
      }
    });
    const row = project.page ? null : priority || (close > .46 ? null : closest);
    const direct = Boolean(priority && row);
    if (row !== active || direct !== engaged) {
      if (row !== active) press(active, 0);
      active = row;
      engaged = direct;
      press(active, direct ? 1 : .6);
    }
    let mark = '';
    if (skillsIn > .5) mark = rows[0]?.dataset.glyph;
    if (workIn > .35) mark = work.dataset.glyph;
    if (dark < h * .77) mark = now.dataset.glyph;
    if (close > .46) mark = footer.dataset.glyph;
    mark = project.page?.dataset.glyph ?? row?.dataset.glyph ?? mark;

    const path = {
      artTop:a.top, progress, leave, enter, start, hood, close, target,
      skillsIn, workIn, night, mark, fronts, direct, project, dark,
      distance:scrollY / h,
      travel: Math.max(0, onPage), visible: opening.top < h && bottom > 0
    };
    path.disc = frameDisc(w, h, compact, boxes, focusLine, path);
    return path;
  }
  return { read, advanceRows, projects };
}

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
