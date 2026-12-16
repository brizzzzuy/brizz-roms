// The marks are impressions in the hero's hexagonal bed. Only rasterize a mark
// when it changes. The mesh, picking, glaze and lighting stay with the hero.
function createImpressions(smooth) {
  const size = 512;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const ctx = tile.getContext('2d', { willReadFrequently: true });
  let bed, mark, current, from, target, pulse, residual, delay, started, moving, pressed;
  let page, scene, action;
  const stamps = new Map(), finished = new Map();

  function print(text) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#fff';
    if (text === '@phone') {
      ctx.beginPath();
      ctx.roundRect(171, 93, 170, 326, 31);
      ctx.roundRect(191, 115, 130, 282, 13);
      ctx.fill('evenodd');
      ctx.beginPath();
      ctx.arc(256, 144, 10, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillRect(228, 370, 56, 9);
    } else if (text === '@bars') {
      [88, 148, 113, 206, 167, 254].forEach((height, i) => {
        ctx.fillRect(106 + i * 52, 380 - height, 40, height);
      });
    } else if (text) {
      ctx.save();
      ctx.font = '800 200px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.letterSpacing = '-6px';
      const m = ctx.measureText(text);
      const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const scale = Math.min(367 / width, 208 / height);
      if (Number.isFinite(scale)) {
        ctx.translate(size / 2, size / 2);
        // Compensate for the foreshortening of the camera.
        ctx.scale(scale, scale * 1.19);
        ctx.fillText(text, m.actualBoundingBoxLeft - width / 2, m.actualBoundingBoxAscent - height / 2);
      }
      ctx.restore();
    }
    const pixels = ctx.getImageData(0, 0, size, size).data;
    const values = new Float32Array(current.length);
    for (let i = 0; i < values.length; i++) {
      const u = Math.round((bed.grid[4*i] + 1) * .5 * (size - 1));
      const v = Math.round((bed.grid[4*i+1] + 1) * .5 * (size - 1));
      values[i] = pixels[4 * (u + v * size) + 3] / 255;
    }
    return values;
  }

  function stamp(text) {
    if (!stamps.has(text)) stamps.set(text, print(text));
    return stamps.get(text);
  }

  // Coordinates are on the bed itself, in radii. Sample only once per
  // head, with a soft edge about one pin wide on both pitches. Each scene
  // writes the turn into target and its local throw into action.
  function draw(sample) {
    const {grid, form} = bed;
    for (let i = 0; i < target.length; i++) {
      target[i] = sample(grid[4*i], grid[4*i+1], i, form[4*i+3]);
    }
  }
  const edge = d => smooth(bed.pitch * .67, -bed.pitch * .67, d);
  const dot = (x, y, radius) => edge(Math.sqrt(x*x + y*y) - radius);
  function box(x, y, w, h, r = 0) {
    const dx = Math.abs(x) - w + r, dy = Math.abs(y) - h + r;
    if (dx <= 0 || dy <= 0) return edge(Math.max(dx, dy) - r);
    return edge(Math.sqrt(dx*dx + dy*dy) - r);
  }
  const crest = k => 4*k*(1-k);
  const scenes = {
    gonext(t) {
      const run = smooth(.08, .68, t), stop = smooth(.48, .81, t);
      draw((x, y, i) => {
        const u = x + .22*(1-run) + .68*Math.abs(y);
        const queue = Math.max(box(u+.37,y,.102,.35), box(u+.018,y,.102,.35));
        const lead = box(u-.344,y,.102,.35) * (1-stop);
        const bars = box(Math.abs(x-.477)-.132,y,.079,.35,.025) * stop;
        action[i] = .28*queue*crest(run) + .63*bars*crest(smooth(.6, 1, t));
        return Math.max(queue, lead, bars);
      });
    },
    tilt(t) {
      // Illustrative bins, mirrored around the baseline for EU and NA.
      const dots = [];
      for (const sign of [-1,1]) {
        const bins = sign < 0 ? [1,2,3,5,4,3,2,2,1] : [1,1,3,4,5,4,3,2,1];
        bins.forEach((count, col) => {
          for (let j = 0; j < count; j++) {
            const seed = col*13 + j*7 + sign;
            const k = smooth(.07 + j*.083, .59 + j*.083, t);
            dots.push({
              x:(col-4)*.154 + (1-k)*.17*Math.sin(seed),
              y:sign*(.124 + j*.13 + (1-k)*(.14+.1*Math.cos(3*seed))),
              lift:.34*crest(k)
            });
          }
        });
      }
      draw((x, y, i) => {
        let ink = box(x,y,.74,.027);
        for (const d of dots) {
          if (Math.abs(y-d.y) > .08 || Math.abs(x-d.x) > .08) continue;
          ink = Math.max(ink, dot(x-d.x,y-d.y,.052));
          action[i] = ink*d.lift;
        }
        return ink;
      });
    },
    'mu-silicium'(t) {
      const select = smooth(.63, .9, t);
      draw((x, y, i) => {
        const up = smooth(.03, .48, t + y*.28);
        const rim = box(x,y,.421,.755,.14) - box(x,y,.348,.675,.07);
        const usb = box(x,y-.603,.112,.031,.02);
        const buttons = box(x-.44,y+.23,.031,.127,.02);
        const menu = Math.max(box(x-.06,y+.21,.184,.05),box(x-.06,y,.184,.05),
                              box(x-.008,y-.21,.132,.05));
        const cursor = edge(Math.max(-x-.28, x+.139+Math.abs(y+.21*(1-select))*1.38));
        action[i] = .51*crest(up) + .39*cursor*crest(select);
        return Math.max(up*Math.max(rim, buttons, usb), menu*smooth(.29,.6,t+y*.36),
                        cursor*smooth(.44,.59,t));
      });
    },
    hakios(t) {
      const boot = stamp('h.'), kernel = stamp('XNU');
      draw((x, y, i, r) => {
        const launch = smooth(.36, .64, t - .32*r);
        action[i] = .76*crest(launch);
        return boot[i] + (kernel[i]-boot[i])*launch;
      });
    },
    hyperos(t) {
      const product = crest(smooth(.61, .98, t));
      draw((x, y, i) => {
        const fold = .43*Math.abs(x);
        let ink = 0;
        for (let n = 0; n < 5; n++) {
          const k = smooth(.02+n*.092, .32+n*.092, t);
          const v = y - .33 + n*.165 - .115*(1-k);
          const sheet = n === 4 ? edge(Math.abs(v)+fold-.295) :
            box(x, v+fold-.295, .68, .052, .025);
          action[i] += sheet*(.33*crest(k) + (n === 4 ? .74*product : 0));
          ink = Math.max(ink, sheet*k);
        }
        return ink;
      });
    },
    'nothing-os'(t) {
      draw((x, y, i) => {
        const col = Math.round(x/.151);
        if (Math.abs(col) > 3) return 0;
        const k = smooth(.06, .59, t - .035*(col+3));
        const v = y + .25*(1-k), row = Math.round(v/.151);
        if (Math.abs(row) > 4 || (Math.abs(col) < 2 && Math.abs(row-1.42*col) > 1.25)) return 0;
        const ink = dot(x-col*.151,v-row*.151,.059);
        action[i] = ink*(.42*crest(k) + .48*crest(smooth(.67,.86,t-.145*y)));
        return ink;
      });
    },
    coloros(t) {
      const stall = smooth(.02,.32,t), reset = smooth(.37,.55,t), boot = smooth(.46,.93,t);
      draw((x, y, i, r) => {
        const angle = Math.atan2(y,x);
        const a = ((angle < 0 ? angle + 2*Math.PI : angle)-.7)/(2*Math.PI-1.4);
        const arc = edge(Math.abs(r-.515)-.127)*smooth(-.01,.01,a);
        const first = (1-reset)*smooth(-.024,.024,.61*stall-a);
        const second = smooth(-.024,.024,boot-a);
        action[i] = arc*(.58*crest(second) - .36*first*crest(reset));
        return Math.max(arc*Math.max(first,second), dot(x,y,.143)*smooth(.82,1,t));
      });
    },
    magisk(t) {
      const left = smooth(.08,.65,t), right = smooth(.25,.81,t);
      draw((x, y, i) => {
        const a = x+.23*(1-left), b = x-.23*(1-right);
        const tab = Math.max(box(a-.03,y,.12,.089),dot(a-.128,y,.158));
        const socket = Math.max(box(b-.03,y,.12,.154),dot(b-.128,y,.223));
        const one = Math.max(box(a+.345,y,.309,.431,.067),tab);
        const two = box(b-.345,y,.309,.431,.067)*(1-socket);
        action[i] = .4*(one*crest(left) + two*crest(right)) +
          .46*crest(smooth(.76,1,t))*edge(Math.abs(x)-.33);
        return Math.max(one,two);
      });
    },
    discord(t) {
      const live = smooth(.18,.36,t)*(1-smooth(.75,.96,t));
      const bars = Array.from({length:6}, (_, j) => .14+.26*(.5+.5*Math.sin(t*35+j*4)));
      draw((x, y, i) => {
        const avatar = dot(x+.455,y,.253)*(1-dot(x+.271,y-.172,.129));
        const presence = dot(x+.271,y-.172,.084);
        const bio = Math.max(box(x-.298,y+.108,.389,.065,.04),box(x-.191,y-.108,.282,.065,.04));
        const j = Math.round((x+.04)/.135);
        const audio = j < 0 || j >= bars.length ? 0 : box(x+.04-j*.135,y,.044,bars[j],.04);
        action[i] = live*(presence*.69 + audio*.34);
        return Math.max(avatar,presence,bio+(audio-bio)*live);
      });
    }
  };

  function update(field, text, time, still, refresh, direct, project) {
    const reset = field !== bed;
    if (reset) {
      bed = field;
      const n = field.grid.length / 4;
      current = new Float32Array(n);
      from = new Float32Array(n);
      target = new Float32Array(n);
      pulse = new Float32Array(n);
      action = new Float32Array(n);
      residual = new Float32Array(n);
      delay = new Float32Array(n);
    }
    if (reset || refresh) { stamps.clear(); finished.clear(); }
    const changed = reset || refresh || mark !== text || page !== project;
    if (changed) {
      page = project;
      const id = page?.dataset.scene;
      scene = Object.hasOwn(scenes, id) ? scenes[id] : null;
      if (!scene) target.set(stamp(text));
      const direction = text ? 1 : -1;
      mark = text;
      for (let i = 0; !still && i < target.length; i++) {
        const x = bed.grid[4*i], z = bed.grid[4*i+1];
        delay[i] = .25 * Math.hypot(x + .74 * direction, z + .26) + .007 * bed.grid[4*i+2];
      }
    }
    // Pressing an already selected row still sends a wave, without
    // rasterizing its mark again. Preserve both the turn and the height.
    if (changed || (direct && !pressed)) {
      started = time;
      moving = true;
      from.set(current);
      residual.set(pulse);
    }
    pressed = direct;
    if (!moving) return;
    const age = time - started;
    const done = still || (scene ? age >= 2.42 : reset || refresh || age >= 1.36);
    if (scene) {
      action.fill(0);
      if (done && finished.has(scene)) target.set(finished.get(scene));
      else {
        scene(done ? 1 : Math.max(0, (age-.27)/2.15));
        if (done) finished.set(scene, target.slice());
      }
    }
    if (done) {
      current.set(target);
      pulse.fill(0);
      moving = false;
      return;
    }
    const settle = 1 - smooth(0, .26, age);
    for (let i = 0; i < current.length; i++) {
      const t = age - delay[i];
      const k = smooth(.07, .53, t);
      current[i] = from[i] + (target[i] - from[i]) * k;
      // The near edge compresses before launch. After the far edge lands,
      // a circular wave runs back down the relief and closes at its center.
      const dent = 1 - smooth(0, .09, Math.abs(t - .09));
      const back = age - 1.17 + .48 * bed.form[4*i+3];
      const echo = 1 - smooth(0, .17, Math.abs(back));
      pulse[i] = residual[i] * settle + 4 * k * (1 - k) - .42 * dent + .56 * echo +
        (scene ? action[i]*k : 0);
    }
  }
  return {
    update,
    get ink() { return current; },
    get wave() { return pulse; },
    get moving() { return moving; }
  };
}
