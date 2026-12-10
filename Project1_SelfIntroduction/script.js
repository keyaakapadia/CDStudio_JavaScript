// =====================================================================
//  keyaa kapadia · cd studio: javascript · fall 2026
//  project 1: hello world, and the index for everything after it
//  ---------------------------------------------------------------------
//  the text stays plain. the cursor is where each project lives: point
//  at a project's name and the cursor borrows that project's interaction
//  until you point at another one.
//
//    01 an x-ray of me → scanner brackets. click to re-scan the page in a
//                        new colour, or come in from a different edge.
//    02 bloom log      → leaves blooms on an invisible grid, counts to 100
//    03 glyph garden   → click / drag to plant glyphs that play notes
//    04 tender         → sweep to dye currency threads with live rates
//    05 tonepool       → every key is a note that drops a ripple of light
//
//  the old bag version of this page is saved in v1-xray/.
// =====================================================================

const root = document.documentElement;
const marks = document.getElementById("marks");
const cursorEl = document.getElementById("cursor");
const modeBtn = document.getElementById("modeBtn");
const modeNameEl = document.getElementById("modeName");
const modeHintEl = document.getElementById("modeHint");
const tallyEl = document.getElementById("tally");
const rows = [...document.querySelectorAll(".row[data-mode]")];

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

// where the pointer is, and how fast it's going (px per ms)
const pointer = { x: innerWidth / 2, y: innerHeight / 2, t: 0, speed: 0, inside: false };

let mode = null;

// ---------- little helpers ----------

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function make(tag, className, parent) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (parent) parent.appendChild(el);
  return el;
}

// fade an element out (css .leaving), then take it off the page
function retire(el, ms = 1100) {
  el.classList.add("leaving");
  setTimeout(() => el.remove(), ms);
}

// restart a css animation class
function replay(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function nearestEdge(x, y) {
  const d = { left: x, right: innerWidth - x, top: y, bottom: innerHeight - y };
  return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
}


// =====================================================================
//  01 · an x-ray of me
//  ---------------------------------------------------------------------
//  hello world pt. 2: a variable (scanHue) and a function (rescan) change
//  a css property (--hue, the tint of the whole page) when it's clicked.
//  the four colours are the ones the x-ray bag used, one per edge.
// =====================================================================

const EDGE_HUES = { left: 205, top: 265, right: 325, bottom: 165 };
const SCAN_ORDER = ["left", "top", "right", "bottom"];

let scanHue = EDGE_HUES.left;
let scanSide = "left";
let scans = 1;

function rescan(side) {
  scanSide = side;
  scanHue = EDGE_HUES[side];
  root.style.setProperty("--hue", scanHue); // ← the css property
  scans++;
  sweep(side);
  if (mode === "xray") tally();
}

// a thin scan line crosses the page from the side the colour came from
function sweep(side) {
  if (CALM) return;
  const across = side === "left" || side === "right";
  const line = make("div", "sweep " + (across ? "v" : "h"), document.body);
  const distance = across ? innerWidth : innerHeight;
  const start = side === "left" || side === "top" ? 0 : distance;
  const axis = across ? "translateX" : "translateY";
  line.animate(
    [
      { transform: `${axis}(${start}px)`, opacity: 1 },
      { transform: `${axis}(${distance - start}px)`, opacity: 0.15 },
    ],
    { duration: 900, easing: "cubic-bezier(.6,0,.2,1)" }
  ).onfinish = () => line.remove();
}

// coming in from a different edge re-tints the page (in every mode),
// the same way the bag changed colour in v1
document.addEventListener("mouseover", (e) => {
  if (e.relatedTarget !== null) return;
  pointer.inside = true;
  const side = nearestEdge(e.clientX, e.clientY);
  const nearEdge = Math.min(e.clientX, e.clientY, innerWidth - e.clientX, innerHeight - e.clientY) < 90;
  if (nearEdge && side !== scanSide) rescan(side);
});

document.addEventListener("mouseout", (e) => {
  if (e.relatedTarget === null) {
    pointer.inside = false;
    cursorEl.classList.add("away");
  }
});

const xrayMode = {
  name: "an x-ray of me",
  hint: "click to re-scan in a new colour, or come in from another edge",
  cursor: `
    <svg class="c-brackets" width="44" height="44" viewBox="-22 -22 44 44">
      <path d="M-20 -9 V-20 H-9 M9 -20 H20 V-9 M20 9 V20 H9 M-9 20 H-20 V9" />
      <path d="M-5 0 H5 M0 -5 V5" />
    </svg>
    <span class="c-label" data-label></span>`,
  tally: () => `scan ${String(scans).padStart(3, "0")} · in from the ${scanSide}`,
  down(e) {
    // a click re-scans with the next colour. on a phone, tap near an edge
    // to pick that side's colour, like v1.
    const next = e.pointerType === "mouse"
      ? SCAN_ORDER[(SCAN_ORDER.indexOf(scanSide) + 1) % SCAN_ORDER.length]
      : nearestEdge(e.clientX, e.clientY);
    rescan(next);
  },
  frame() {
    const label = cursorEl.querySelector("[data-label]");
    if (label) {
      label.textContent = `x ${String(Math.round(pointer.x)).padStart(4, "0")}  y ${String(Math.round(pointer.y)).padStart(4, "0")}`;
    }
  },
};


// =====================================================================
//  02 · bloom log
//  ---------------------------------------------------------------------
//  the generative pattern's unit (a soft, glowing bloom) gets planted on
//  an invisible grid as the cursor moves: one per cell, 2-3 hues each,
//  small / medium / large, and bigger the slower you go (in the original
//  the cursor's nearness made them bigger). it counts to 100, then the
//  pattern clears and starts over.
// =====================================================================

const BLOOM_COLORS = ["#ff5d7a", "#ff6a3d", "#ffc94d", "#c7e34d", "#3fe0c8", "#4fa8ff", "#9b6bff", "#e764c4"];
const BLOOMS_PER_PATTERN = 100;
const bloom = { count: 0, lastCell: null, els: [], resting: false };

function bloomCell() {
  return clamp(Math.min(innerWidth, innerHeight) / 10, 56, 110);
}

function spawnBloom(x, y) {
  if (bloom.resting) return;
  const cell = bloomCell();
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const key = col + "," + row;
  if (key === bloom.lastCell) return;
  bloom.lastCell = key;

  // SIZE: weighted so small and medium are common, large is rare
  const roll = Math.random();
  let base;
  if (roll < 0.32) {
    base = 0.32 + Math.random() * 0.18;
  } else if (roll < 0.75) {
    base = 0.5 + Math.random() * 0.28;
  } else {
    base = 0.78 + Math.random() * 0.35;
  }
  const slow = clamp(1 - pointer.speed / 1.6, 0, 1);
  const size = cell * base * (1 + slow * 0.9);

  // POSITION: the cell's centre, nudged
  const cx = col * cell + cell / 2 + (Math.random() - 0.5) * cell * 0.3;
  const cy = row * cell + cell / 2 + (Math.random() - 0.5) * cell * 0.3;

  // COLOUR: 2 or 3 hues, never the same one twice
  const pool = BLOOM_COLORS.slice();
  const hues = [];
  const hueCount = Math.random() < 0.35 ? 3 : 2;
  for (let h = 0; h < hueCount; h++) {
    hues.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }

  const el = make("div", "bloom", marks);
  el.style.width = el.style.height = size.toFixed(1) + "px";
  el.style.left = (cx - size / 2).toFixed(1) + "px";
  el.style.top = (cy - size / 2).toFixed(1) + "px";
  el.style.setProperty("--rot", Math.floor(Math.random() * 360) + "deg"); // ROTATION
  el.style.background = hues
    .map((hex) => {
      const px = 15 + Math.random() * 70;
      const py = 15 + Math.random() * 70;
      const spread = 50 + Math.random() * 35;
      return `radial-gradient(circle at ${px.toFixed(0)}% ${py.toFixed(0)}%, ${hex} 0%, transparent ${spread.toFixed(0)}%)`;
    })
    .join(", ");
  el.style.filter = `blur(${(1.5 + size * 0.02).toFixed(1)}px)`;
  bloom.els.push(el);

  bloom.count++;
  tally();

  // a full pattern: hold it for a beat, then let it go
  if (bloom.count >= BLOOMS_PER_PATTERN) {
    bloom.resting = true;
    setTimeout(() => {
      clearBlooms();
      bloom.resting = false;
      tally();
    }, 900);
  }
}

function clearBlooms() {
  bloom.els.forEach((el, i) => setTimeout(() => retire(el), CALM ? 0 : i * 6));
  bloom.els = [];
  bloom.count = 0;
  bloom.lastCell = null;
}

const bloomMode = {
  name: "bloom log",
  hint: "move slowly: the slower you go, the bigger they bloom",
  cursor: `<i class="c-ring"></i><span class="c-label" data-label></span>`,
  tally: () => (bloom.resting ? "100 / 100 · pattern complete" : `${String(bloom.count).padStart(3, "0")} / 100`),
  move: () => spawnBloom(pointer.x, pointer.y),
  down: (e) => {
    if (e.pointerType !== "mouse") spawnBloom(pointer.x, pointer.y);
  },
  frame() {
    const label = cursorEl.querySelector("[data-label]");
    if (label) label.textContent = "#" + String(bloom.count).padStart(3, "0");
  },
  leave: clearBlooms,
};


// =====================================================================
//  03 · glyph garden
//  ---------------------------------------------------------------------
//  click (or drag) to plant a glyph in the cell under the mouse. its row
//  picks the note (high at the top), its shape picks the instrument, and
//  a playhead sweeps across so the garden plays itself.
// =====================================================================

const G_CELL = 48;
const G_STEP_MS = 200;
const G_PALETTE = ["#1d1a6b", "#1f6fa8", "#ff2e93", "#e6e23a", "#1f6b4a", "#e8503a"];
const G_SCALE = [0, 2, 4, 7, 9]; // major pentatonic: every note sounds good together
const G_TYPES = ["rings", "cross", "triangle", "wedges", "petals"];
const G_WAVES = { rings: "sine", cross: "square", triangle: "triangle", wedges: "sawtooth", petals: "sine" };

const garden = { planted: new Map(), drawing: false, col: -1, timer: null, head: null, hoverKey: null };
let audio = null;

function makeGlyph(type) {
  let s = "";
  let color = null;
  if (type === "rings") {
    let r = 46;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const c = pick(G_PALETTE);
      if (!color) color = c;
      s += `<circle cx="50" cy="50" r="${r}" fill="${c}"/>`;
      r *= 0.62;
    }
  } else if (type === "cross") {
    const a = pick(G_PALETTE);
    const b = pick(G_PALETTE);
    color = a;
    for (let d = -2; d <= 2; d++) {
      const c = d % 2 === 0 ? a : b;
      s += `<rect x="${42 + d * 16}" y="42" width="16" height="16" fill="${c}"/>`;
      if (d !== 0) s += `<rect x="42" y="${42 + d * 16}" width="16" height="16" fill="${c}"/>`;
    }
    s += `<circle cx="50" cy="50" r="9" fill="${pick(G_PALETTE)}"/>`;
  } else if (type === "triangle") {
    const rot = pick([0, 60, 180, 240]);
    color = pick(G_PALETTE);
    s += `<circle cx="50" cy="50" r="46" fill="${color}"/>`;
    s += `<polygon points="50,16 84,74 16,74" fill="${pick(G_PALETTE)}" transform="rotate(${rot} 50 50)"/>`;
    s += `<circle cx="50" cy="50" r="9" fill="${pick(G_PALETTE)}"/>`;
  } else if (type === "wedges") {
    const n = pick([4, 8]);
    color = pick(G_PALETTE);
    s += `<circle cx="50" cy="50" r="46" fill="${color}"/>`;
    for (let i = 0; i < n; i += 2) {
      const a0 = (i / n) * 2 * Math.PI;
      const a1 = ((i + 1) / n) * 2 * Math.PI;
      const x0 = 50 + 46 * Math.cos(a0);
      const y0 = 50 + 46 * Math.sin(a0);
      const x1 = 50 + 46 * Math.cos(a1);
      const y1 = 50 + 46 * Math.sin(a1);
      s += `<path d="M50 50 L${x0} ${y0} A46 46 0 0 1 ${x1} ${y1} Z" fill="${pick(G_PALETTE)}"/>`;
    }
  } else {
    const n = pick([4, 6, 8]);
    color = pick(G_PALETTE);
    for (let i = 0; i < n; i++) {
      s += `<ellipse cx="50" cy="26" rx="10" ry="22" fill="${color}" transform="rotate(${(i * 360) / n} 50 50)"/>`;
    }
    s += `<circle cx="50" cy="50" r="10" fill="${pick(G_PALETTE)}"/>`;
  }
  return { svg: `<svg viewBox="0 0 100 100">${s}</svg>`, color };
}

// row → pitch (top of the screen = high), shape → waveform, size → volume
function playNote(row, type, size, lift = 0) {
  if (!audio) return;
  const rowCount = Math.floor(innerHeight / G_CELL);
  const idx = Math.max(0, rowCount - 1 - row);
  const semitones = Math.floor(idx / G_SCALE.length) * 12 + G_SCALE[idx % G_SCALE.length] + lift;
  let freq = 130.8 * Math.pow(2, semitones / 12); // starts at C3
  while (freq > 2400) freq /= 2;

  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = G_WAVES[type];
  osc.frequency.value = freq;
  const harsh = type === "cross" || type === "wedges";
  const vol = (0.03 + size * 0.05) * (harsh ? 0.45 : 1);
  const t = audio.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 0.55);
}

function plant(x, y) {
  const c = Math.floor(x / G_CELL);
  const r = Math.floor(y / G_CELL);
  const key = c + "," + r;

  // clicking a glyph again pulls it out
  if (garden.planted.has(key)) {
    if (!garden.drawing) {
      retire(garden.planted.get(key).el, 400);
      garden.planted.delete(key);
      tally();
    }
    return;
  }

  const type = pick(G_TYPES);
  const size = 0.45 + Math.random() * 0.55;
  const px = G_CELL * size;
  const glyph = makeGlyph(type);

  const el = make("div", "glyph", marks); // create…
  el.innerHTML = glyph.svg;
  el.style.width = el.style.height = px + "px";
  el.style.left = c * G_CELL + (G_CELL - px) / 2 + "px"; // …place it from the mouse coordinates…
  el.style.top = r * G_CELL + (G_CELL - px) / 2 + "px"; // …and it's already appended

  garden.planted.set(key, { el, type, size, c, r });
  garden.hoverKey = key;
  playNote(r, type, size);
  startPlayhead();
  tally();
}

function startPlayhead() {
  if (garden.timer) return;
  garden.head = make("div", "playhead", marks);
  garden.timer = setInterval(() => {
    const columns = Math.ceil(innerWidth / G_CELL);
    garden.col = (garden.col + 1) % columns;
    garden.head.style.transform = `translateX(${garden.col * G_CELL + G_CELL / 2}px)`;
    garden.planted.forEach((g) => {
      if (g.c === garden.col) {
        playNote(g.r, g.type, g.size);
        replay(g.el, "pulse");
      }
    });
  }, G_STEP_MS);
}

function stopPlayhead() {
  clearInterval(garden.timer);
  garden.timer = null;
  garden.col = -1;
  if (garden.head) retire(garden.head, 400);
  garden.head = null;
}

const gardenMode = {
  name: "glyph garden",
  hint: "click or drag to plant, click a glyph to pull it (sound on)",
  cursor: `<i class="c-ghost" data-ghost></i><i class="c-dot"></i>`,
  tally: () => (garden.planted.size ? `${garden.planted.size} planted` : ""),
  down(e) {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); // sound needs a click first
    if (audio.state === "suspended") audio.resume();
    e.preventDefault();
    garden.drawing = false;
    plant(pointer.x, pointer.y);
    garden.drawing = true;
  },
  up() {
    garden.drawing = false;
  },
  move() {
    if (garden.drawing) {
      plant(pointer.x, pointer.y);
      return;
    }
    // brushing past a glyph makes it move and hum an octave up
    const key = Math.floor(pointer.x / G_CELL) + "," + Math.floor(pointer.y / G_CELL);
    if (key === garden.hoverKey) return;
    garden.hoverKey = key;
    const g = garden.planted.get(key);
    if (g) {
      playNote(g.r, g.type, g.size * 0.6, 12);
      replay(g.el, "hov-" + g.type);
    }
  },
  frame() {
    const ghost = cursorEl.querySelector("[data-ghost]");
    if (!ghost) return;
    const gx = Math.floor(pointer.x / G_CELL) * G_CELL - pointer.x;
    const gy = Math.floor(pointer.y / G_CELL) * G_CELL - pointer.y;
    ghost.style.transform = `translate(${gx}px, ${gy}px)`;
  },
  leave() {
    stopPlayhead();
    garden.drawing = false;
    garden.planted.forEach((g) => retire(g.el, 400));
    garden.planted.clear();
  },
};


// =====================================================================
//  04 · tender
//  ---------------------------------------------------------------------
//  the page becomes a loom of currency threads (same api as tender:
//  fawazahmed0/exchange-api). a thread only shows while the cursor is on
//  it. each stripe is a day, newest at the top, ~3 months deep, coloured
//  by whether that currency was pricier (warm) or cheaper (cool) for
//  you than usual. width is the price of one unit. click a thread to
//  hold that currency: it goes black, because your own money never moves.
// =====================================================================

const T_CODES = [
  "usd", "cad", "mxn", "brl", "ars",
  "eur", "gbp", "chf", "sek", "pln", "try",
  "aed", "sar", "kwd", "ils",
  "zar", "ngn", "egp", "kes",
  "jpy", "cny", "hkd", "krw", "inr", "idr", "thb", "sgd", "vnd",
  "aud",
  "btc", "eth", "sol", "doge", "usdt",
  "xau", "xag",
];

const T_NAMES = {
  usd: "us dollar", cad: "canadian dollar", mxn: "mexican peso", brl: "brazilian real",
  ars: "argentine peso", eur: "euro", gbp: "british pound", chf: "swiss franc",
  sek: "swedish krona", pln: "polish złoty", try: "turkish lira", aed: "uae dirham",
  sar: "saudi riyal", kwd: "kuwaiti dinar", ils: "israeli shekel", zar: "south african rand",
  ngn: "nigerian naira", egp: "egyptian pound", kes: "kenyan shilling", jpy: "japanese yen",
  cny: "chinese yuan", hkd: "hong kong dollar", krw: "south korean won", inr: "indian rupee",
  idr: "indonesian rupiah", thb: "thai baht", sgd: "singapore dollar", vnd: "vietnamese đồng",
  aud: "australian dollar", btc: "bitcoin", eth: "ether", sol: "solana", doge: "dogecoin",
  usdt: "tether", xau: "gold, per ounce", xag: "silver, per ounce",
};

const T_SAMPLES = 24; // stripes per thread
const T_STEP_DAYS = 4; // days between stripes (24 × 4 ≈ 3 months)
const T_GAP = 1; // px between threads
const T_MIRRORS = [
  (version, file) => `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${version}/v1/${file}`,
  (version, file) => `https://${version}.currency-api.pages.dev/v1/${file}`,
];

// tender's palette: a diverging scale through black
const T_STOPS = [
  [-1.0, "#e2f1f6"], [-0.82, "#5fd0ef"], [-0.62, "#26a9d6"], [-0.42, "#43609f"], [-0.2, "#1b2846"],
  [0.0, "#07080c"],
  [0.2, "#45122c"], [0.42, "#9a2c58"], [0.62, "#d0401b"], [0.82, "#f47c22"], [1.0, "#fbcaa6"],
];
const T_SCALE = { k: 0.002, max: 0.3 }; // log curve: a 0.2% wobble and a 30% swing both read

const tender = {
  holding: "usd",
  status: "idle", // idle → loading → live | offline
  dates: [],
  rates: [],
  threads: [],
  weave: null,
  hovered: null,
};

function colorFor(change) {
  if (!Number.isFinite(change)) return T_STOPS[5][1];
  const s = T_SCALE;
  const t = Math.sign(change) * Math.min(1, Math.log1p(Math.abs(change) / s.k) / Math.log1p(s.max / s.k));
  let j = 0;
  while (j < T_STOPS.length - 2 && t > T_STOPS[j + 1][0]) j++;
  const [t0, c0] = T_STOPS[j];
  const [t1, c1] = T_STOPS[j + 1];
  const f = clamp((t - t0) / (t1 - t0), 0, 1);
  const mix = (i) => Math.round(parseInt(c0.slice(i, i + 2), 16) * (1 - f) + parseInt(c1.slice(i, i + 2), 16) * f);
  return `rgb(${mix(1)},${mix(3)},${mix(5)})`;
}

function isoDaysBefore(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function shortDate(iso) {
  return new Date(iso + "T00:00:00Z")
    .toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "UTC" })
    .toLowerCase();
}

async function getJSON(version, file) {
  for (const url of T_MIRRORS) {
    try {
      const res = await fetch(url(version, file));
      if (res.ok) return await res.json();
    } catch (err) {
      // try the next mirror
    }
  }
  return null;
}

async function loadRates() {
  if (tender.status !== "idle") return;
  tender.status = "loading";
  if (mode === "tender") tally();

  const latest = await getJSON("latest", "currencies/usd.min.json");
  if (!latest || !latest.usd) {
    tender.status = "offline";
    if (mode === "tender") tally();
    return;
  }

  const dates = Array.from({ length: T_SAMPLES }, (_, i) => isoDaysBefore(latest.date, i * T_STEP_DAYS));
  const older = await Promise.all(dates.slice(1).map((d) => getJSON(d, "currencies/usd.min.json")));
  tender.dates = dates;
  tender.rates = [latest.usd, ...older.map((json) => (json && json.usd) || null)];
  tender.status = "live";

  if (mode === "tender") {
    layoutThreads();
    dyeThreads();
    tally();
  }
}

// 1 usd = rate units of `code`, on stripe i (a missing day borrows a neighbour)
function rateAt(i, code) {
  for (let j = i; j >= 0; j--) if (tender.rates[j] && tender.rates[j][code] > 0) return tender.rates[j][code];
  for (let j = i + 1; j < tender.rates.length; j++) if (tender.rates[j] && tender.rates[j][code] > 0) return tender.rates[j][code];
  return NaN;
}

// each stripe: that day's price (in what you hold) vs. its own average
function threadValues(code) {
  if (tender.status !== "live") return madeUpValues(code);
  const prices = tender.dates.map((_, i) => rateAt(i, tender.holding) / rateAt(i, code));
  const usual = prices.reduce((a, b) => a + b, 0) / prices.length;
  return prices.map((p) => p / usual - 1);
}

// while the feed is loading (or offline) the threads are dyed with noise,
// and the readout says so
function madeUpValues(code) {
  let seed = [...code].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 7);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let v = 0;
  return Array.from({ length: T_SAMPLES }, () => (v += (rnd() - 0.5) * 0.012));
}

// wider thread = pricier unit (a kuwaiti dinar is wide, a đồng is a hairline)
function threadWeights() {
  if (tender.status !== "live") return T_CODES.map(() => 1);
  const raw = T_CODES.map((code) => Math.log10(1 / rateAt(0, code)));
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  return raw.map((r) => 1 + 7 * Math.pow(hi > lo ? (r - lo) / (hi - lo) : 0.5, 1.25));
}

function buildWeave() {
  tender.weave = make("div", "weave", marks);
  tender.threads = T_CODES.map((code) => ({ code, el: make("div", "thread", tender.weave), x: 0, w: 0, vals: [] }));
  layoutThreads();
  dyeThreads();
}

function layoutThreads() {
  if (!tender.weave) return;
  const weights = threadWeights();
  const total = weights.reduce((a, b) => a + b, 0);
  const room = innerWidth - T_GAP * (weights.length - 1);
  let x = 0;
  tender.threads.forEach((t, i) => {
    t.x = x;
    t.w = (room * weights[i]) / total;
    t.el.style.left = x.toFixed(1) + "px";
    t.el.style.width = Math.max(1, t.w).toFixed(1) + "px";
    x += t.w + T_GAP;
  });
}

function dyeThreads() {
  tender.threads.forEach((t) => {
    t.vals = threadValues(t.code);
    const n = t.vals.length;
    const stripes = t.vals.map((v, i) => `${colorFor(v)} ${((i / n) * 100).toFixed(2)}% ${(((i + 1) / n) * 100).toFixed(2)}%`);
    t.el.style.background = `linear-gradient(to bottom, ${stripes.join(", ")})`;
  });
}

function threadAt(x) {
  return tender.threads.find((t) => x >= t.x && x < t.x + t.w + T_GAP) || null;
}

function light(t, hold = 650) {
  if (!t) return;
  t.el.classList.add("lit");
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.el.classList.remove("lit"), hold);
}

// the whole weave flashes up, rippling out from one thread
function lightAll(from) {
  const start = from ? tender.threads.indexOf(from) : 0;
  tender.threads.forEach((t, i) => {
    setTimeout(() => light(t, 700), CALM ? 0 : Math.abs(i - start) * 22);
  });
}

function amount(v) {
  if (!Number.isFinite(v)) return "?";
  if (v >= 1000) return Math.round(v).toLocaleString("en-US");
  if (v >= 1) return v.toFixed(2);
  return Number(v.toPrecision(3)).toString();
}

function readout() {
  const t = tender.hovered;
  if (!t) return "";
  const code = t.code;
  const head = `<b>${code}</b> <span class="dim">${T_NAMES[code]}</span>`;

  if (tender.status !== "live") {
    const why = tender.status === "offline" ? "the feed is offline: these colours are made up" : "asking the feed for 3 months of rates…";
    return `${head}<br><span class="dim">${why}</span>`;
  }

  const i = clamp(Math.floor((pointer.y / innerHeight) * tender.dates.length), 0, tender.dates.length - 1);
  const hold = tender.holding;
  if (code === hold) {
    return `${head}<br>you're holding ${hold}<br><span class="dim">from inside your pocket, it never moves</span>`;
  }

  const bought = (100 * rateAt(i, code)) / rateAt(i, hold);
  const v = t.vals[i];
  const pct = (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(1) + "%";
  let feel = `<span class="dim">right where it usually is</span>`;
  if (v > 0.0005) feel = `<span class="warm">${pct} pricier for you than usual</span>`;
  if (v < -0.0005) feel = `<span class="cool">${pct} cheaper for you than usual</span>`;

  return `${head}<br>${shortDate(tender.dates[i])} · 100 ${hold} bought ${amount(bought)} ${code}<br>${feel}<br><span class="dim">click to hold ${code}</span>`;
}

const tenderMode = {
  name: "tender",
  hint: "sweep sideways to dye the threads, click one to hold that currency",
  cursor: `<i class="c-dot"></i><div class="c-chip" data-chip></div>`,
  tally() {
    if (tender.status === "loading") return "connecting to the feed…";
    if (tender.status === "offline") return "feed offline";
    return `holding ${tender.holding} · live rates`;
  },
  enter() {
    buildWeave();
    loadRates();
    // a few threads around the cursor show up, so you can see what's there
    const here = tender.threads.indexOf(threadAt(pointer.x));
    tender.threads.forEach((t, i) => {
      const d = Math.abs(i - here);
      if (here !== -1 && d <= 3) setTimeout(() => light(t, 500), d * 40);
    });
  },
  move() {
    tender.hovered = threadAt(pointer.x);
    light(tender.hovered);
  },
  down(e) {
    tender.hovered = threadAt(pointer.x);
    if (!tender.hovered) return;
    if (tender.status === "live" && e.pointerType === "mouse") {
      tender.holding = tender.hovered.code;
      dyeThreads();
      lightAll(tender.hovered);
      tally();
    } else {
      light(tender.hovered, 1600); // on a phone, a tap reads the thread
    }
  },
  frame() {
    const chip = cursorEl.querySelector("[data-chip]");
    if (!chip) return;
    chip.innerHTML = readout();
    chip.style.display = tender.hovered ? "" : "none";
    chip.classList.toggle("flip-x", pointer.x > innerWidth - 320);
    chip.classList.toggle("flip-y", pointer.y > innerHeight - 120);
  },
  resize: layoutThreads,
  leave() {
    tender.hovered = null;
    const weave = tender.weave;
    tender.threads.forEach((t) => {
      clearTimeout(t.timer);
      t.el.classList.remove("lit");
    });
    tender.weave = null;
    tender.threads = [];
    if (weave) setTimeout(() => weave.remove(), 1900);
  },
};


// =====================================================================
//  05 · tonepool
//  ---------------------------------------------------------------------
//  every key is a note in c major pentatonic, so nothing sounds wrong.
//  like tonepool, keys are read by physical row (low at the bottom):
//  number row = glint, qwerty = chime, asdf = pluck, zxcv = deep, space =
//  a chord. each note drops a ripple of light where the cursor is, in
//  that note's colour. clicking drops one too (higher up = higher note).
// =====================================================================

const P_STEPS = [0, 2, 4, 7, 9];
const P_NAMES = ["c", "d", "e", "g", "a"];
const P_COLORS = ["#ff4f79", "#ff9a3c", "#ffd447", "#45e0a5", "#4bb8ff"]; // one per scale degree
const P_ROWS = [
  { voice: "deep", base: 36, keys: ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"] },
  { voice: "pluck", base: 48, keys: ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"] },
  { voice: "chime", base: 60, keys: ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight"] },
  { voice: "glint", base: 72, keys: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"] },
];
// how each voice sounds and ripples: wave, length (s), loudness, ripple size + life
const P_VOICES = {
  deep: { wave: "sine", dur: 1.8, vol: 0.16, size: 300, life: 2400 },
  pluck: { wave: "triangle", dur: 0.7, vol: 0.11, size: 200, life: 1500 },
  chime: { wave: "sine", dur: 1.4, vol: 0.09, size: 170, life: 1700 },
  glint: { wave: "sine", dur: 0.5, vol: 0.06, size: 100, life: 1000 },
};

const pool = { played: 0, last: "" };

function ensureAudio() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume();
}

function poolNote(voiceName, degree, octave) {
  const v = P_VOICES[voiceName];
  const midi = P_ROWS.find((r) => r.voice === voiceName).base + octave * 12 + P_STEPS[degree];
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const t = audio.currentTime;

  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = v.wave;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(v.vol, t + (voiceName === "deep" ? 0.06 : 0.005));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + v.dur + 0.05);

  // bells get a quiet, slightly sharp overtone
  if (voiceName === "chime" || voiceName === "glint") {
    const over = audio.createOscillator();
    const overGain = audio.createGain();
    over.frequency.value = freq * 2.76;
    overGain.gain.setValueAtTime(v.vol * 0.25, t);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t + v.dur * 0.5);
    over.connect(overGain).connect(audio.destination);
    over.start(t);
    over.stop(t + v.dur);
  }

  pool.played++;
  pool.last = `${P_NAMES[degree]}${Math.floor(midi / 12) - 1} · ${voiceName}`;
  tally();
}

function ripple(x, y, color, size, life, delay = 0) {
  const rings = CALM ? 1 : 2;
  for (let i = 0; i < rings; i++) {
    const ring = make("div", "ripple", marks);
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    ring.style.setProperty("--c", color);
    ring.animate(
      [
        { width: "0px", height: "0px", opacity: 0.95 },
        { width: size * (1 - i * 0.4) + "px", height: size * (1 - i * 0.4) + "px", opacity: 0 },
      ],
      { duration: life, delay: delay + i * 90, easing: "cubic-bezier(.15,.7,.3,1)", fill: "backwards" }
    ).onfinish = () => ring.remove();
  }
}

function playKey(rowIndex, keyIndex) {
  const row = P_ROWS[rowIndex];
  const degree = keyIndex % 5;
  const octave = Math.floor(keyIndex / 5);
  const v = P_VOICES[row.voice];
  poolNote(row.voice, degree, octave);
  const x = pointer.inside ? pointer.x : innerWidth * (0.2 + Math.random() * 0.6);
  const y = pointer.inside ? pointer.y : innerHeight * (0.2 + Math.random() * 0.6);
  ripple(x, y, P_COLORS[degree], v.size, v.life);
}

addEventListener("keydown", (e) => {
  if (mode !== "pool" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.code === "Space") {
    e.preventDefault(); // don't scroll
    ensureAudio();
    [0, 2, 4].forEach((degree, i) => {
      poolNote("chime", degree, 0);
      ripple(pointer.x, pointer.y, P_COLORS[degree], 260 + i * 60, 2000, i * 80);
    });
    return;
  }

  for (let r = 0; r < P_ROWS.length; r++) {
    const k = P_ROWS[r].keys.indexOf(e.code);
    if (k !== -1) {
      ensureAudio();
      playKey(r, k);
      return;
    }
  }
});

const poolMode = {
  name: "tonepool",
  hint: "press any key: every one is a note, and none of them are wrong",
  cursor: `<i class="c-ring"></i><span class="c-label" data-label></span>`,
  tally: () => (pool.played ? `${pool.played} notes · ${pool.last}` : "press any key"),
  down() {
    // a click is a note too: higher on the page, higher the row
    ensureAudio();
    const rowIndex = clamp(3 - Math.floor((pointer.y / innerHeight) * 4), 0, 3);
    playKey(rowIndex, Math.floor(Math.random() * 10));
  },
  frame() {
    const label = cursorEl.querySelector("[data-label]");
    if (label) label.textContent = pool.played ? pool.last : "press a key";
  },
};


// =====================================================================
//  switching between projects
// =====================================================================

const MODES = { xray: xrayMode, bloom: bloomMode, garden: gardenMode, tender: tenderMode, pool: poolMode };
const ORDER = Object.keys(MODES);

function tally() {
  tallyEl.textContent = MODES[mode].tally ? MODES[mode].tally() : "";
}

function setMode(key) {
  if (!MODES[key] || key === mode) return;
  if (mode && MODES[mode].leave) MODES[mode].leave();

  mode = key;
  const m = MODES[key];
  document.body.dataset.mode = key;
  rows.forEach((row) => row.classList.toggle("current", row.dataset.mode === key));
  modeNameEl.textContent = m.name;
  modeHintEl.textContent = m.hint;
  cursorEl.dataset.mode = key;
  cursorEl.innerHTML = m.cursor;
  if (m.enter) m.enter();
  tally();
}

// pointing at a name (for a moment, so brushing past doesn't count)
rows.forEach((row) => {
  let timer = null;
  row.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return;
    timer = setTimeout(() => setMode(row.dataset.mode), 140);
  });
  row.addEventListener("pointerleave", () => clearTimeout(timer));
  row.addEventListener("focus", () => setMode(row.dataset.mode));
});

// the footer button steps through them too (how a phone gets to them)
modeBtn.addEventListener("click", () => {
  setMode(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]);
});


// =====================================================================
//  pointer → whichever project is on
// =====================================================================

function track(e) {
  const now = performance.now();
  const dt = Math.max(1, now - pointer.t);
  const dist = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
  pointer.speed = pointer.speed * 0.7 + (dist / dt) * 0.3;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.t = now;
  pointer.inside = true;
  cursorEl.classList.remove("away");
}

addEventListener(
  "pointermove",
  (e) => {
    track(e);
    if (MODES[mode].move) MODES[mode].move(e);
  },
  { passive: true }
);

addEventListener("pointerdown", (e) => {
  track(e);
  if (e.button !== 0) return;
  if (e.target instanceof Element && e.target.closest("a, button, .row")) return; // links and buttons do their own thing
  if (MODES[mode].down) MODES[mode].down(e);
});

addEventListener("pointerup", () => {
  if (MODES[mode].up) MODES[mode].up();
});

addEventListener("resize", () => {
  if (MODES[mode].resize) MODES[mode].resize();
});

function frame() {
  cursorEl.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
  if (MODES[mode].frame) MODES[mode].frame();
  requestAnimationFrame(frame);
}

setMode("xray");
requestAnimationFrame(frame);
