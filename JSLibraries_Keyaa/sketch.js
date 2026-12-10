// =============================================================
//  sketch.js — the picture (p5.js)
//
//  Where a shape appears = where that key sits on your keyboard
//  (number row at the top, Z row at the bottom, left is left).
//
//    color  = which of the 5 scale notes it is (same note,
//             same color, in every octave)
//    shape  = which row / instrument:
//               glint → sparks and a lens flare
//               chime → spinning nested polygons (3–7 sides)
//               pluck → a crisp ring and a starburst of ticks
//               deep  → a soft bloom and slow, heavy rings
//    size   = how hard it hit (a little random, like a real player)
//
//  Behind everything is a field of dots, like the surface of a
//  pond. Every ring is also a wave in that surface: dots bunch
//  up along its crest and take on its color as it passes.
//
//  Bloom/glow: after each frame the canvas is copied, small,
//  into two extra canvases that CSS blurs and screens on top.
//  Cheap, and it works in every browser.
// =============================================================

const Visuals = (() => {
  const TAU_ = Math.PI * 2;
  const WHITE = [255, 255, 255];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const V = {
    pal: MOODS[0].colors.map(hexToRgb), // current palette (eases toward target)
    target: MOODS[0].colors.map(hexToRgb),
    ents: [], // everything on screen
    dots: [],
    lit: [],
    held: {}, // code → seconds since its last echo ring
    shake: 0,
    flash: 0,
    flashCol: WHITE,
    wash: { col: [255, 79, 121], target: [255, 79, 121], a: 0, x: 0.5, y: 0.45 },
    lvl: 0,
    started: false,
    idle: 0,
    bottom: 0.66, // where the lowest row sits (fraction of height)
    bottomTarget: 0.66,
    mouseAge: 99,
    mx: -9999,
    my: -9999,
  };

  let U = 1; // size unit: 1 on a ~900px-tall window
  let layerBelow = null; // extra drawing hooks (the game draws its lanes here)
  let layerAbove = null;
  let scopeOn = true;
  // Exposure: everything is drawn additively, so a dozen shapes in one spot
  // would add up to plain white. EXPO dims the whole picture as it gets busy
  // (like a camera stopping down), so mashing stays colorful.
  let EXPO = 1;
  let canvasEl, glowEl, haloEl, gctx, hctx, bgEl;

  // ---------- small helpers ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const easeOut = (t, p = 3) => 1 - Math.pow(1 - t, p);
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mixWhite = (c, m) => [c[0] + (255 - c[0]) * m, c[1] + (255 - c[1]) * m, c[2] + (255 - c[2]) * m];

  // =============================================================
  //  The shapes. Each has update(dt), draw(), and sets .dead.
  // =============================================================

  // An expanding circle. If it has .push it's also a wave in the dot field.
  class Ring {
    constructor(o) {
      Object.assign(this, {
        x: 0, y: 0, col: WHITE, maxR: 200, life: 1.6, lineW: 2, alpha: 1,
        delay: 0, push: 0, band: 40, ease: 2.2, visible: true,
      }, o);
      this.age = -this.delay;
      this.r = 0;
      this.k = 0; // current strength, 0..1
      this.t = 0;
    }
    update(dt) {
      this.age += dt;
      if (this.age < 0) return;
      this.t = this.age / this.life;
      if (this.t >= 1) { this.dead = true; this.k = 0; return; }
      this.r = this.maxR * easeOut(this.t, this.ease);
      this.k = Math.pow(1 - this.t, 1.6) * this.alpha;
    }
    draw() {
      if (!this.visible || this.k <= 0.002) return;
      noFill();
      stroke(this.col[0], this.col[1], this.col[2], 255 * this.k * EXPO);
      strokeWeight(Math.max(0.6, this.lineW * (1 - this.t * 0.6)));
      circle(this.x, this.y, this.r * 2);
    }
    weight() { return this.k * 0.5; }
  }

  // A soft radial light that swells and fades (deep notes, the swell).
  class Bloom {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, col: WHITE, R: 240, life: 2.6, alpha: 0.5 }, o);
      this.age = 0;
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) this.dead = true;
    }
    draw() {
      const t = this.age / this.life;
      const r = this.R * (0.3 + 0.7 * easeOut(t));
      const a = (t < 0.05 ? t / 0.05 : Math.pow(1 - (t - 0.05) / 0.95, 2.2)) * this.alpha * EXPO * EXPO;
      const ctx = drawingContext;
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
      g.addColorStop(0, rgba(mixWhite(this.col, 0.25), a));
      g.addColorStop(0.3, rgba(this.col, a * 0.5));
      g.addColorStop(1, rgba(this.col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, TAU_);
      ctx.fill();
    }
    weight() { return (1 - this.age / this.life) * this.alpha * 4; }
  }

  // A starburst of radial ticks, alternating long and short, like a clock face exploding.
  class Burst {
    constructor(o) {
      Object.assign(this, {
        x: 0, y: 0, col: WHITE, R: 90, n: 16, life: 1.1, lineW: 1.6,
        rot: Math.random() * TAU_, spin: pick([-1, 1]) * 0.5,
      }, o);
      this.age = 0;
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) this.dead = true;
    }
    draw() {
      const t = this.age / this.life;
      const e = easeOut(t, 4);
      const a = Math.pow(1 - t, 1.3) * EXPO;
      stroke(this.col[0], this.col[1], this.col[2], 255 * a);
      strokeWeight(this.lineW);
      for (let i = 0; i < this.n; i++) {
        const ang = this.rot + (i * TAU_) / this.n + this.spin * t;
        const long = i % 2 === 0;
        const r1 = this.R * e * (long ? 0.42 : 0.68) + 4;
        const r2 = this.R * e * (long ? 1 : 0.84) + 6;
        const c = Math.cos(ang), s = Math.sin(ang);
        line(this.x + c * r1, this.y + s * r1, this.x + c * r2, this.y + s * r2);
      }
      noStroke();
      fill(255, 255, 255, 230 * a);
      circle(this.x, this.y, 9 * (1 - t) + 2);
    }
    weight() { return (1 - this.age / this.life) * 0.6; }
  }

  // Two nested polygons spinning opposite ways, threaded together (chime notes).
  class Poly {
    constructor(o) {
      Object.assign(this, {
        x: 0, y: 0, col: WHITE, col2: WHITE, R: 120, sides: 5, life: 2.2, lineW: 1.4,
        alpha: 1, rot: Math.random() * TAU_, spin: pick([-1, 1]) * 1.3,
      }, o);
      this.age = 0;
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) this.dead = true;
    }
    pts(r, ang) {
      const p = [];
      for (let i = 0; i < this.sides; i++) {
        const a = ang + (i * TAU_) / this.sides;
        p.push(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r);
      }
      return p;
    }
    draw() {
      const t = this.age / this.life;
      const e = easeOut(t, 4);
      const a = Math.pow(1 - t, 1.25) * this.alpha * EXPO;
      const r = this.R * (0.12 + 0.88 * e);
      const ang = this.rot + this.spin * t * 2;
      const outer = this.pts(r, ang);
      const inner = this.pts(r * 0.56, -ang * 1.4 + Math.PI / this.sides);
      const n = this.sides;

      // threads from each outer corner to the two nearest inner corners
      stroke(this.col[0], this.col[1], this.col[2], 70 * a);
      strokeWeight(0.8);
      for (let i = 0; i < n; i++) {
        line(outer[i * 2], outer[i * 2 + 1], inner[i * 2], inner[i * 2 + 1]);
        const j = (i + n - 1) % n;
        line(outer[i * 2], outer[i * 2 + 1], inner[j * 2], inner[j * 2 + 1]);
      }

      // inner: faint glassy fill
      fill(this.col2[0], this.col2[1], this.col2[2], 26 * a);
      stroke(this.col2[0], this.col2[1], this.col2[2], 190 * a);
      strokeWeight(this.lineW * 0.8);
      beginShape();
      for (let i = 0; i < n; i++) vertex(inner[i * 2], inner[i * 2 + 1]);
      endShape(CLOSE);

      // outer
      noFill();
      stroke(this.col[0], this.col[1], this.col[2], 240 * a);
      strokeWeight(this.lineW);
      beginShape();
      for (let i = 0; i < n; i++) vertex(outer[i * 2], outer[i * 2 + 1]);
      endShape(CLOSE);

      // bright corners
      noStroke();
      fill(255, 255, 255, 230 * a);
      for (let i = 0; i < n; i++) circle(outer[i * 2], outer[i * 2 + 1], 3.4);
    }
    weight() { return (1 - this.age / this.life) * this.alpha; }
  }

  // A spark that flies out and slows down, dragging a tail (glint notes).
  class Spark {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, col: WHITE }, o);
      const ang = Math.random() * TAU_;
      const sp = rand(120, 460) * U;
      this.vx = Math.cos(ang) * sp;
      this.vy = Math.sin(ang) * sp;
      this.life = rand(0.6, 1.3);
      this.age = 0;
      this.tail = [];
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) { this.dead = true; return; }
      this.tail.unshift(this.x, this.y);
      if (this.tail.length > 16) this.tail.length = 16;
      const drag = Math.exp(-3.2 * dt);
      this.vx *= drag;
      this.vy = this.vy * drag - 14 * U * dt; // drifts up a little, like embers
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }
    draw() {
      const a = (1 - this.age / this.life) * EXPO;
      noFill();
      stroke(this.col[0], this.col[1], this.col[2], 200 * a);
      strokeWeight(1.3);
      beginShape();
      vertex(this.x, this.y);
      for (let i = 0; i < this.tail.length; i += 2) vertex(this.tail[i], this.tail[i + 1]);
      endShape();
      noStroke();
      fill(255, 255, 255, 255 * a);
      circle(this.x, this.y, 2.4);
    }
    weight() { return 0.04; }
  }

  // A thin horizontal + vertical streak, like light catching a lens.
  class Flare {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, col: WHITE, L: 160, life: 0.75 }, o);
      this.age = 0;
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) this.dead = true;
    }
    draw() {
      const t = this.age / this.life;
      const a = Math.pow(1 - t, 2.2) * EXPO;
      const L = this.L * (0.5 + 0.5 * easeOut(t));
      const { x, y, col } = this;
      const ctx = drawingContext;

      const gh = ctx.createLinearGradient(x - L, 0, x + L, 0);
      gh.addColorStop(0, rgba(col, 0));
      gh.addColorStop(0.5, rgba(WHITE, a));
      gh.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gh;
      ctx.fillRect(x - L, y - 0.8, L * 2, 1.6);

      const Lv = L * 0.42;
      const gv = ctx.createLinearGradient(0, y - Lv, 0, y + Lv);
      gv.addColorStop(0, rgba(col, 0));
      gv.addColorStop(0.5, rgba(WHITE, a * 0.8));
      gv.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gv;
      ctx.fillRect(x - 0.8, y - Lv, 1.6, Lv * 2);

      const rc = 22 * U;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rc);
      g.addColorStop(0, rgba(WHITE, a));
      g.addColorStop(0.35, rgba(col, a * 0.5));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rc, 0, TAU_);
      ctx.fill();
    }
  }

  // The note name floating up beside its shape.
  class Label {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, col: WHITE, txt: '', sub: '', life: 1.7 }, o);
      this.age = 0;
      this.right = this.x > width * 0.86; // flip to the left near the right edge
    }
    update(dt) {
      this.age += dt;
      if (this.age >= this.life) this.dead = true;
    }
    draw() {
      const t = this.age / this.life;
      const a = t < 0.08 ? t / 0.08 : Math.pow(1 - (t - 0.08) / 0.92, 1.6);
      const dx = (this.right ? -24 : 24) * U;
      const y = this.y - 22 * U - t * 14;
      noStroke();
      textAlign(this.right ? RIGHT : LEFT, BASELINE);
      textStyle(BOLD);
      textSize(13);
      fill(this.col[0], this.col[1], this.col[2], 255 * a);
      text(this.txt, this.x + dx, y);
      textStyle(NORMAL);
      textSize(9);
      fill(255, 255, 255, 120 * a);
      text(this.sub.toUpperCase(), this.x + dx, y + 12);
    }
  }

  const add = (e) => V.ents.push(e);

  // =============================================================
  //  Layout: where each key lives on screen
  // =============================================================

  function slotOf(k) {
    const x = lerp(width * 0.09, width * 0.91, (k.kx - 1) / 11.5);
    const y = lerp(height * 0.17, height * V.bottom, k.ky / 3);
    return { x, y };
  }

  function nearestKey(px, py) {
    let best = null, bestD = Infinity;
    for (const k of KEY_LIST) {
      const p = slotOf(k);
      const d = (p.x - px) ** 2 + ((p.y - py) * 1.3) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }

  // =============================================================
  //  Spawning
  // =============================================================

  function key(k, opts = {}) {
    const p = slotOf(k);
    const x = p.x + rand(-1, 1) * 14 * U;
    const y = p.y + rand(-1, 1) * 14 * U;
    spawnAt(x, y, k.row, k.degree, { ...opts, sub: k.row });
  }

  // kind: 'deep' | 'pluck' | 'chime' | 'glint'  (the four row looks)
  function spawnAt(x, y, kind, degree, { vel = 0.8, name = '', sub = '', soft = false, scale = 1, shake = true } = {}) {
    const col = V.pal[degree].slice();
    const s = (0.7 + vel * 0.5) * U * scale;

    switch (kind) {
      case 'deep':
        add(new Bloom({ x, y, col, R: 320 * s, alpha: 0.55, life: 2.8 }));
        for (let i = 0; i < 3; i++) {
          add(new Ring({
            x, y, col, maxR: (400 - i * 70) * s, life: 3, delay: i * 0.17, lineW: 3.4 - i * 0.9,
            alpha: 0.95 - i * 0.22, push: (i === 0 ? 14 : 6) * U, band: 74 * U, ease: 1.7,
          }));
        }
        if (shake && !reducedMotion) V.shake = Math.max(V.shake, 3.2 * vel);
        break;

      case 'pluck':
        add(new Ring({ x, y, col, maxR: 220 * s, life: 1.7, lineW: 2.2, push: 9 * U, band: 40 * U, ease: 2.4 }));
        add(new Ring({ x, y, col, maxR: 140 * s, life: 1.3, lineW: 1, alpha: 0.5, delay: 0.07, ease: 2.4 }));
        add(new Burst({ x, y, col, R: 96 * s, n: 16, life: 1.05 }));
        break;

      case 'chime':
        add(new Poly({ x, y, col, col2: V.pal[(degree + 2) % 5].slice(), R: 135 * s, sides: 3 + degree, life: 2.3 }));
        add(new Ring({ x, y, col, maxR: 270 * s, life: 2.4, lineW: 1, alpha: 0.55, push: 6 * U, band: 32 * U, ease: 2 }));
        break;

      case 'glint':
        for (let i = 0; i < 16; i++) add(new Spark({ x, y, col: i % 4 === 0 ? WHITE : col }));
        add(new Flare({ x, y, col, L: 180 * s, life: 0.8 }));
        add(new Ring({ x, y, col, maxR: 95 * s, life: 0.9, lineW: 1.2, alpha: 0.8, push: 4 * U, band: 20 * U, ease: 3 }));
        break;
    }

    if (!soft) add(new Label({ x, y, col, txt: name, sub }));

    V.wash.target = col;
    V.wash.a = Math.min(0.34, V.wash.a + (kind === 'deep' ? 0.13 : 0.06) * Math.min(1, scale));
    V.wash.x = x / width;
    V.wash.y = y / height;
    trim();
  }

  // a held key keeps sending out quieter rings
  function echo(k) {
    const p = slotOf(k);
    const col = V.pal[k.degree].slice();
    const big = k.row === 'deep';
    add(new Ring({
      x: p.x, y: p.y, col, maxR: (big ? 260 : 130) * U, life: big ? 2.2 : 1.4, lineW: 1,
      alpha: 0.4, push: (big ? 7 : 3.5) * U, band: (big ? 60 : 28) * U, ease: 2,
    }));
  }

  // space bar: everything at once, from the middle
  function swell() {
    const x = width / 2, y = height * 0.42;
    const diag = Math.hypot(width, height);
    [0, 2, 4].forEach((d, i) => add(new Ring({
      x, y, col: V.pal[d].slice(), maxR: diag * 0.62, life: 3.4, delay: i * 0.22,
      lineW: 4 - i, alpha: 0.9, push: (17 - i * 4) * U, band: 120 * U, ease: 1.6,
    })));
    add(new Bloom({ x, y, col: V.pal[0].slice(), R: 560 * U, alpha: 0.42, life: 3.2 }));
    add(new Poly({ x, y, col: V.pal[1].slice(), col2: V.pal[3].slice(), R: 320 * U, sides: 5, life: 3, lineW: 1.8 }));
    add(new Poly({ x, y, col: V.pal[4].slice(), col2: V.pal[0].slice(), R: 210 * U, sides: 3, life: 2.6, spin: -1.6 }));
    add(new Burst({ x, y, col: V.pal[2].slice(), R: 360 * U, n: 48, life: 1.9, lineW: 1.2 }));
    for (let i = 0; i < 28; i++) add(new Spark({ x, y, col: V.pal[i % 5].slice() }));
    V.flash = reducedMotion ? 0.3 : 1;
    V.flashCol = mixWhite(V.pal[2], 0.4);
    if (!reducedMotion) V.shake = 7;
    V.wash.target = V.pal[0].slice();
    V.wash.a = 0.42;
    V.wash.x = 0.5;
    V.wash.y = 0.42;
    trim();
  }

  // ambient rings behind the title screen, before any sound
  function idleDrop() {
    const k = pick(KEY_LIST);
    const p = slotOf(k);
    const col = V.pal[k.degree].slice();
    add(new Ring({ x: p.x, y: p.y, col, maxR: rand(160, 300) * U, life: 2.6, lineW: 1.2, alpha: 0.55, push: 8 * U, band: 46 * U, ease: 2 }));
    if (Math.random() < 0.35) add(new Poly({ x: p.x, y: p.y, col, col2: V.pal[(k.degree + 2) % 5].slice(), R: 90 * U, sides: 3 + k.degree, life: 2.4, alpha: 0.5 }));
  }

  function trim() {
    if (V.ents.length > 900) V.ents.splice(0, V.ents.length - 900);
  }

  // =============================================================
  //  The dot field
  // =============================================================

  function buildGrid() {
    const s = Math.max(20, Math.sqrt((width * height) / 2600));
    const cols = Math.floor(width / s) + 2;
    const rows = Math.floor(height / s) + 2;
    const ox = (width - (cols - 1) * s) / 2;
    const oy = (height - (rows - 1) * s) / 2;
    V.dots = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = ox + i * s, y = oy + j * s;
        V.dots.push({ x, y, ph: noise(x * 0.0035, y * 0.0035) * 14 });
      }
    }
  }

  function drawGrid(t, lvl) {
    const ctx = drawingContext;
    const waves = [];
    for (const e of V.ents) if (e.push && e.k > 0.01) waves.push(e);

    const mouseOn = V.mouseAge < 1.2;
    const mFade = mouseOn ? 1 - V.mouseAge / 1.2 : 0;
    const mR = 110 * U;
    const mx = V.mx, my = V.my;

    const lit = V.lit;
    lit.length = 0;
    ctx.beginPath();

    for (const d of V.dots) {
      let ox = 0, oy = 0, e = 0, cr = 0, cg = 0, cb = 0;

      for (const w of waves) {
        const vx = d.x - w.x, vy = d.y - w.y;
        const reach = w.r + w.band;
        if (vx > reach || vx < -reach || vy > reach || vy < -reach) continue;
        const dist = Math.sqrt(vx * vx + vy * vy) + 0.001;
        const off = (dist - w.r) / w.band; // -1 … 1 across the crest
        if (off <= -1 || off >= 1) continue;
        let k = 1 - off * off;
        k = k * k * w.k;
        // dots on both sides slide toward the crest (it bunches up), plus a small outward shove
        const disp = (0.35 - Math.sin(off * Math.PI)) * k * w.push;
        ox += (vx / dist) * disp;
        oy += (vy / dist) * disp;
        e += k;
        cr += w.col[0] * k;
        cg += w.col[1] * k;
        cb += w.col[2] * k;
      }

      if (mouseOn) {
        const vx = d.x - mx, vy = d.y - my;
        if (vx < mR && vx > -mR && vy < mR && vy > -mR) {
          const dist = Math.sqrt(vx * vx + vy * vy) + 0.001;
          if (dist < mR) {
            const f = (1 - dist / mR) ** 2 * 12 * U * mFade;
            ox += (vx / dist) * f;
            oy += (vy / dist) * f;
          }
        }
      }

      const x = d.x + ox, y = d.y + oy;
      if (e < 0.04) {
        const sz = 0.8 + 1.0 * (0.5 + 0.5 * Math.sin(t * 0.9 + d.ph)) + lvl * 1.4;
        ctx.rect(x - sz / 2, y - sz / 2, sz, sz);
      } else {
        lit.push(x, y, e, cr / e, cg / e, cb / e);
      }
    }

    ctx.fillStyle = `rgba(255,255,255,${0.11 + lvl * 0.12})`;
    ctx.fill();

    for (let i = 0; i < lit.length; i += 6) {
      const e = Math.min(lit[i + 2], 1.5);
      const hot = Math.max(0, e - 1) * 0.4 * EXPO; // the brightest crests go toward white
      const c = mixWhite([lit[i + 3], lit[i + 4], lit[i + 5]], hot);
      ctx.fillStyle = rgba(c, Math.min(1, 0.18 + e * 0.85) * (0.45 + 0.55 * EXPO));
      const r = 0.8 + e * 1.5;
      ctx.beginPath();
      ctx.arc(lit[i], lit[i + 1], r, 0, TAU_);
      ctx.fill();
    }
  }

  // a faint oscilloscope line through the middle, alive only while sound is playing
  function drawScope(lvl) {
    const w = Sound.waveform();
    if (!w || lvl < 0.01) return;
    const y0 = height * 0.5;
    const amp = height * 0.16;
    const c = V.wash.col;
    noFill();
    stroke(c[0], c[1], c[2], 255 * Math.min(0.55, 0.06 + lvl * 0.9));
    strokeWeight(1.2);
    beginShape();
    const n = w.length;
    for (let i = 0; i < n; i += 2) {
      const u = i / (n - 1);
      const taper = Math.sin(Math.PI * u);
      vertex(u * width, y0 + w[i] * amp * taper * taper);
    }
    endShape();
  }

  // =============================================================
  //  Lifecycle
  // =============================================================

  function init() {
    const c = createCanvas(windowWidth, windowHeight);
    c.parent('stage');
    pixelDensity(Math.min(2, window.devicePixelRatio || 1));
    canvasEl = c.elt;
    glowEl = document.getElementById('glow');
    haloEl = document.getElementById('halo');
    gctx = glowEl.getContext('2d');
    hctx = haloEl.getContext('2d');
    bgEl = document.getElementById('bg');
    textFont('Geist');
    window.addEventListener('pointermove', (e) => {
      V.mx = e.clientX;
      V.my = e.clientY;
      V.mouseAge = 0;
    });
    resize();
  }

  function resize() {
    U = Math.min(width, height) / 900;
    U = Math.max(0.55, Math.min(U, 1.4));
    buildGrid();
    glowEl.width = Math.ceil(width / 4);
    glowEl.height = Math.ceil(height / 4);
    haloEl.width = Math.ceil(width / 10);
    haloEl.height = Math.ceil(height / 10);
  }

  function frame() {
    const dt = Math.min(0.05, deltaTime / 1000);
    const t = millis() / 1000;

    // palette crossfade
    const ease = 1 - Math.exp(-dt * 3);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) V.pal[i][j] += (V.target[i][j] - V.pal[i][j]) * ease;
    V.bottom += (V.bottomTarget - V.bottom) * ease;
    V.mouseAge += dt;

    // title screen: drops of light with no sound
    if (!V.started) {
      V.idle += dt;
      if (V.idle > 0.75) { V.idle = 0; idleDrop(); }
    }

    // held keys keep rippling
    for (const code in V.held) {
      V.held[code] += dt;
      const k = KEYS[code];
      if (V.held[code] > (k.row === 'deep' ? 0.5 : 0.36)) { V.held[code] = 0; echo(k); }
    }

    V.lvl += (Sound.level() - V.lvl) * 0.3;

    for (const e of V.ents) e.update(dt);
    V.ents = V.ents.filter((e) => !e.dead);

    let load = 0;
    for (const e of V.ents) if (e.weight) load += e.weight();
    const expoTarget = Math.max(0.32, Math.min(1, 1 / (1 + Math.max(0, load - 5) * 0.1)));
    EXPO += (expoTarget - EXPO) * (1 - Math.exp(-dt * (expoTarget < EXPO ? 10 : 1.5)));

    clear();
    blendMode(ADD);
    push();
    if (V.shake > 0.05) translate(rand(-1, 1) * V.shake, rand(-1, 1) * V.shake);
    V.shake *= Math.exp(-dt * 7);
    drawGrid(t, V.lvl);
    if (scopeOn) drawScope(V.lvl);
    if (layerBelow) layerBelow();
    for (const e of V.ents) e.draw();
    if (layerAbove) layerAbove();
    pop();
    if (V.flash > 0.01) {
      noStroke();
      fill(V.flashCol[0], V.flashCol[1], V.flashCol[2], 60 * V.flash);
      rect(0, 0, width, height);
      V.flash *= Math.exp(-dt * 5);
    }
    blendMode(BLEND);

    // the room's light follows the last note
    const w = V.wash;
    for (let j = 0; j < 3; j++) w.col[j] += (w.target[j] - w.col[j]) * (1 - Math.exp(-dt * 6));
    w.a *= Math.exp(-dt * 0.9);
    const bs = bgEl.style;
    bs.setProperty('--wash', `${w.col[0] | 0} ${w.col[1] | 0} ${w.col[2] | 0}`);
    bs.setProperty('--wash-a', (w.a + V.lvl * 0.08).toFixed(3));
    bs.setProperty('--wash-x', (w.x * 100).toFixed(1) + '%');
    bs.setProperty('--wash-y', (w.y * 100).toFixed(1) + '%');

    // bloom: small copies of this frame, blurred by CSS
    gctx.clearRect(0, 0, glowEl.width, glowEl.height);
    gctx.drawImage(canvasEl, 0, 0, glowEl.width, glowEl.height);
    hctx.clearRect(0, 0, haloEl.width, haloEl.height);
    hctx.drawImage(canvasEl, 0, 0, haloEl.width, haloEl.height);
    haloEl.style.opacity = ((0.55 + V.lvl * 0.3) * (0.4 + 0.6 * EXPO)).toFixed(3);
    glowEl.style.opacity = (0.95 * (0.6 + 0.4 * EXPO)).toFixed(3);
  }

  // ---------- controls from main.js ----------

  function hold(code, on) {
    if (on) V.held[code] = 0;
    else delete V.held[code];
  }

  function releaseAll() {
    V.held = {};
  }

  function setMood(mood, announce) {
    V.target = mood.colors.map(hexToRgb);
    if (announce && width) {
      const c = hexToRgb(mood.colors[0]);
      add(new Ring({
        x: width / 2, y: height * 0.42, col: c, maxR: Math.hypot(width, height) * 0.6,
        life: 2.6, lineW: 1.6, alpha: 0.75, push: 11 * U, band: 100 * U, ease: 1.8,
      }));
      V.wash.target = c;
      V.wash.a = Math.max(V.wash.a, 0.2);
    }
  }

  function start() {
    V.started = true;
  }

  // ---------- extra controls used by the game page ----------

  function setLayers(below, above) {
    layerBelow = below;
    layerAbove = above;
  }

  function setScope(on) {
    scopeOn = on;
  }

  function setIdle(on) {
    V.started = !on;
  }

  // a dull grey ring: a missed note
  function missAt(x, y) {
    add(new Ring({ x, y, col: [150, 150, 170], maxR: 120 * U, life: 1.1, lineW: 1.4, alpha: 0.6, push: 6 * U, band: 30 * U, ease: 2.6 }));
  }

  function shake(n) {
    if (!reducedMotion) V.shake = Math.max(V.shake, n);
  }

  function flash(col, amount) {
    V.flash = Math.max(V.flash, reducedMotion ? amount * 0.3 : amount);
    V.flashCol = col;
  }

  function setUiHidden(hidden) {
    V.bottomTarget = hidden ? 0.83 : 0.66;
  }

  return {
    init, frame, resize, key, swell, hold, releaseAll, setMood, start, setUiHidden, nearestKey, slotOf,
    spawnAt, setLayers, setScope, setIdle, missAt, shake, flash,
    unit: () => U,
    palette: () => V.pal,
  };
})();

// p5 runs these for us (global mode)
function setup() {
  Visuals.init();
}

function draw() {
  Visuals.frame();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  Visuals.resize();
}
