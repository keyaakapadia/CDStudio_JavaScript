// =============================================================
//  TENDER — the world's money, woven against yours
//
//  Sender: fawazahmed0/exchange-api, a free daily feed of
//  exchange rates for 340 currencies, crypto and metals.
//  Receiver: you, and whatever money is in your pocket.
//
//  Every currency is a vertical thread. Every thin stripe down
//  that thread is one day (newest at the top, ~6 months deep).
//  The stripe's color is that currency's price, counted in the
//  one YOU are holding, compared to its usual (its 6-month
//  average) — or, in "day to day" mode, to the day before:
//    • warm (plum → red → orange → peach)  pricier for you
//    • cool (navy → blue → cyan → ice)     cheaper for you
//    • black                               nothing moved
//
//  Change what you're holding (or click any thread) and the
//  whole weave re-dyes from that point of view. Your own
//  currency always goes solid black, and so does anything
//  pegged to it — there's no neutral place to stand.
//
//  How the data travels:
//    Every file the API serves is "1 USD = x of everything".
//    We download one of those per day, and any other pair is
//    just a ratio of two numbers in the same file:
//        1 JPY in EUR = usd.eur / usd.jpy
//    So switching what you hold never needs a new download.
// =============================================================

const DAYS = 180; // stripes per thread (one per day)
const CONCURRENCY = 12; // day files downloading at once
const REFRESH_MS = 15 * 60 * 1000; // how often we ask the feed for a new day
const GAP = 1; // px of darkness between threads

// The API mirrors itself; if the first host fails we try the second.
const MIRRORS = [
  (version, file) => `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${version}/v1/${file}`,
  (version, file) => `https://${version}.currency-api.pages.dev/v1/${file}`,
];

// Which currencies get a thread, grouped the way "region" order shows them.
const LINEUP = [
  { region: "americas", kind: "fiat", codes: ["usd", "cad", "mxn", "brl", "ars", "clp", "cop"] },
  { region: "europe", kind: "fiat", codes: ["eur", "gbp", "chf", "sek", "nok", "dkk", "pln", "czk", "huf", "try", "uah", "rub"] },
  { region: "middle east", kind: "fiat", codes: ["aed", "sar", "qar", "kwd", "ils", "irr"] },
  { region: "africa", kind: "fiat", codes: ["zar", "ngn", "egp", "kes", "mad", "xof"] },
  { region: "asia", kind: "fiat", codes: ["jpy", "cny", "hkd", "twd", "krw", "inr", "pkr", "idr", "thb", "myr", "sgd", "php", "vnd"] },
  { region: "oceania", kind: "fiat", codes: ["aud", "nzd"] },
  { region: "crypto", kind: "crypto", codes: ["btc", "eth", "sol", "bnb", "xrp", "doge", "ada", "ltc", "trx", "link", "shib", "usdt"] },
  { region: "metals", kind: "metal", codes: ["xau", "xag", "xpt"] },
];

// The API's names, with a few made friendlier.
const NAME_FIXES = {
  xof: "West African CFA Franc",
  cny: "Chinese Yuan",
  xau: "Gold (ounce)",
  xag: "Silver (ounce)",
  xpt: "Platinum (ounce)",
  twd: "New Taiwan Dollar",
};

// Used once, to guess what's in a first-time visitor's pocket.
const COUNTRY_CURRENCY = {
  US: "usd", CA: "cad", MX: "mxn", BR: "brl", AR: "ars", CL: "clp", CO: "cop",
  GB: "gbp", CH: "chf", SE: "sek", NO: "nok", DK: "dkk", PL: "pln", CZ: "czk",
  HU: "huf", TR: "try", UA: "uah", RU: "rub", AE: "aed", SA: "sar", QA: "qar",
  KW: "kwd", IL: "ils", IR: "irr", ZA: "zar", NG: "ngn", EG: "egp", KE: "kes",
  MA: "mad", SN: "xof", CI: "xof", JP: "jpy", CN: "cny", HK: "hkd", TW: "twd",
  KR: "krw", IN: "inr", PK: "pkr", ID: "idr", TH: "thb", MY: "myr", SG: "sgd",
  PH: "php", VN: "vnd", AU: "aud", NZ: "nzd",
};
const EUROZONE = ["AT", "BE", "BG", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES"];

// ---------- color ----------

// Pulled from the reference: a diverging scale through black.
const COLOR_STOPS = [
  [-1.0, "#e2f1f6"], // ice
  [-0.82, "#5fd0ef"], // bright cyan
  [-0.62, "#26a9d6"], // cyan
  [-0.42, "#43609f"], // slate blue
  [-0.2, "#1b2846"], // navy
  [0.0, "#07080c"], // black: nothing moved
  [0.2, "#45122c"], // plum
  [0.42, "#9a2c58"], // rose
  [0.62, "#d0401b"], // brick
  [0.82, "#f47c22"], // orange
  [1.0, "#fbcaa6"], // peach
];

// How big a move it takes to reach full color. The curve is logarithmic
// so a calm 0.2% day on the yen and a wild 8% day on bitcoin both show up.
//   k    — moves around this size land roughly a third of the way out
//   max  — moves this size (or bigger) get the brightest color
const SCALES = {
  drift: { k: 0.002, max: 0.3 }, // one day vs. its 6-month average
  pulse: { k: 0.0015, max: 0.1 }, // one day vs. the day before
};

const LUT_SIZE = 256;
const COLOR_LUT = buildColorLUT();

function buildColorLUT() {
  const rgb = COLOR_STOPS.map(([t, hex]) => [t, parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  const lut = [];
  for (let i = 0; i <= LUT_SIZE; i++) {
    const t = (i / LUT_SIZE) * 2 - 1;
    let j = 0;
    while (j < rgb.length - 2 && t > rgb[j + 1][0]) j++;
    const [t0, r0, g0, b0] = rgb[j];
    const [t1, r1, g1, b1] = rgb[j + 1];
    const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const mix = (a, b) => Math.round(a + (b - a) * f);
    lut.push(`rgb(${mix(r0, r1)},${mix(g0, g1)},${mix(b0, b1)})`);
  }
  return lut;
}

// A % change (0.01 = +1%) → a position on the scale from -1 to 1.
function toT(change, scale) {
  const t = Math.log1p(Math.abs(change) / scale.k) / Math.log1p(scale.max / scale.k);
  return Math.sign(change) * Math.min(1, t);
}

// The inverse, for labelling the legend.
function fromT(t, scale) {
  return Math.sign(t) * scale.k * Math.expm1(Math.abs(t) * Math.log1p(scale.max / scale.k));
}

function colorFor(change, scale) {
  if (!Number.isFinite(change)) return COLOR_LUT[LUT_SIZE / 2];
  return COLOR_LUT[Math.round(((toT(change, scale) + 1) / 2) * LUT_SIZE)];
}

// ---------- elements + state ----------

const loomEl = document.querySelector("#loom");
const tipEl = document.querySelector("#tip");
const scanEl = document.querySelector("#scan");
const scanDateEl = document.querySelector("#scanDate");
const ticksEl = document.querySelector("#ticks");
const progressEl = document.querySelector("#progress");
const panelEl = document.querySelector("#panel");
const foldBtn = document.querySelector("#foldBtn");
const amountInput = document.querySelector("#amountInput");
const baseSelect = document.querySelector("#baseSelect");
const legendBar = document.querySelector("#legendBar");
const legendTicks = document.querySelector("#legendTicks");
const legendNote = document.querySelector("#legendNote");
const statusDot = document.querySelector("#statusDot");
const statusText = document.querySelector("#statusText");
const aboutBtn = document.querySelector("#aboutBtn");
const aboutDialog = document.querySelector("#about");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  base: "usd",
  amount: 100,
  color: "drift", // drift | pulse
  width: "value", // value | wild | even
  order: "region", // region | value | change | calm
  show: { fiat: true, crypto: true, metal: true },
  labels: false,
};

// One entry per thread: { code, name, region, kind, el, ...stats }
const currencies = [];
const byCode = {};

// The feed, newest first. dates[i] pairs with rates[i] ({ code: units per 1 USD }).
// We keep DAYS + 1 so the oldest stripe still has a "day before" to compare to.
let dates = [];
let rates = [];
let ready = false;
let lastChecked = null;

let hovered = null; // { c, row } under the pointer
let pinned = null; // code tapped once on a touch screen
let lastPointerType = "mouse";
let keyboardInspect = false; // readout opened by tabbing, not hovering

// ---------- fetching ----------

async function getJSON(version, file, fresh = false) {
  for (const mirror of MIRRORS) {
    try {
      const res = await fetch(mirror(version, file), fresh ? { cache: "no-cache" } : undefined);
      if (res.ok) return await res.json();
    } catch (err) {
      // network hiccup — try the next mirror
    }
  }
  return null;
}

// Keep only the numbers we draw, so 180 days stays small in memory.
function pick(usdRates) {
  const row = {};
  for (const c of currencies) {
    const v = usdRates[c.code];
    if (v > 0) row[c.code] = v;
  }
  return row;
}

function isoDaysBefore(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

// Runs `task` over `items`, a few at a time.
async function pool(items, limit, task) {
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      await task(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

// A missing day (the archive has the odd gap) borrows the day before it,
// and a currency missing from one file borrows its own neighbor.
function fillGaps() {
  const last = {};
  for (let i = rates.length - 1; i >= 0; i--) {
    const row = rates[i] || {};
    for (const c of currencies) {
      if (row[c.code] > 0) last[c.code] = row[c.code];
      else if (last[c.code]) row[c.code] = last[c.code];
    }
    rates[i] = row;
  }
  const first = {};
  for (let i = 0; i < rates.length; i++) {
    for (const c of currencies) {
      if (rates[i][c.code] > 0) first[c.code] ??= rates[i][c.code];
    }
  }
  for (const row of rates) {
    for (const c of currencies) {
      if (!(row[c.code] > 0) && first[c.code]) row[c.code] = first[c.code];
    }
  }
}

async function load() {
  setStatus("loading", "asking the feed for today…");
  progress(0.02);

  const [names, latest] = await Promise.all([
    getJSON("latest", "currencies.min.json"),
    getJSON("latest", "currencies/usd.min.json", true),
  ]);

  if (!latest) {
    setStatus("error", "couldn't reach the feed. check your connection —");
    statusText.insertAdjacentHTML("beforeend", ' <button class="ghost" id="retryBtn">retry</button>');
    document.querySelector("#retryBtn").addEventListener("click", load);
    progress(0);
    return;
  }

  for (const c of currencies) {
    c.name = NAME_FIXES[c.code] || (names && names[c.code]) || c.code.toUpperCase();
  }
  fillBaseSelect();

  dates = Array.from({ length: DAYS + 1 }, (_, i) => isoDaysBefore(latest.date, i));
  rates = new Array(DAYS + 1).fill(null);
  rates[0] = pick(latest.usd);
  lastChecked = new Date();

  // Day files arrive newest first, like a feed scrolling back in time.
  let received = 1;
  await pool(dates.slice(1), CONCURRENCY, async (date, i) => {
    const json = await getJSON(date, "currencies/usd.min.json");
    if (json && json.usd) rates[i + 1] = pick(json.usd);
    received++;
    progress(received / dates.length);
    setStatus("loading", `receiving ${received} / ${dates.length} days`);
  });

  fillGaps();
  ready = true;
  progress(1);
  measure();
  layout();
  drawTicks();
  dyeAll({ from: "left" });
  updateLegend();
  setLiveStatus();
}

// Every so often, see whether the feed has published a new day.
async function checkForNewDay() {
  if (!ready) return;
  const latest = await getJSON("latest", "currencies/usd.min.json", true);
  lastChecked = new Date();
  if (!latest) {
    setLiveStatus();
    return;
  }

  if (latest.date > dates[0]) {
    // Fetch anything between the newest day we have and today.
    const fresh = [];
    for (let n = 1; isoDaysBefore(latest.date, n) > dates[0] && n <= DAYS; n++) {
      fresh.push(isoDaysBefore(latest.date, n));
    }
    const freshRates = new Array(fresh.length).fill(null);
    await pool(fresh, CONCURRENCY, async (date, i) => {
      const json = await getJSON(date, "currencies/usd.min.json");
      if (json && json.usd) freshRates[i] = pick(json.usd);
    });
    dates = [latest.date, ...fresh, ...dates].slice(0, DAYS + 1);
    rates = [pick(latest.usd), ...freshRates, ...rates].slice(0, DAYS + 1);
    fillGaps();
    measure();
    layout();
    drawTicks();
    dyeAll({ from: "top" });
    setLiveStatus(`a new day arrived: ${shortDate(latest.date)}`);
  } else {
    // Same day — the latest file can still be revised, so quietly take it.
    rates[0] = pick(latest.usd);
    fillGaps();
    measure();
    for (const c of currencies) currentDye(c).style.background = gradientFor(c);
    setLiveStatus();
  }
}

// ---------- the numbers behind each thread ----------

// For the current base, work out every thread's series and summary stats.
function measure() {
  const N = DAYS;
  for (const c of currencies) {
    // value of 1 unit of `c`, priced in what you're holding, newest first
    const v = rates.map((row) => row[state.base] / row[c.code]);
    let sum = 0;
    for (let i = 0; i < N; i++) sum += v[i];
    const mean = sum / N;

    const pulse = new Array(N);
    const drift = new Array(N);
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < N; i++) {
      pulse[i] = v[i] / v[i + 1] - 1;
      drift[i] = v[i] / mean - 1;
      const step = Math.log(v[i] / v[i + 1]);
      s += step;
      s2 += step * step;
    }

    c.series = v;
    c.pulse = pulse;
    c.drift = drift;
    c.value = v[0];
    c.change = v[0] / v[N] - 1;
    c.vol = Math.sqrt(Math.max(0, s2 / N - (s / N) ** 2));
  }
}

function isVisible(c) {
  return state.show[c.kind] || c.code === state.base;
}

function ordered() {
  const list = [...currencies];
  if (state.order === "value") list.sort((a, b) => b.value - a.value);
  if (state.order === "change") list.sort((a, b) => b.change - a.change);
  if (state.order === "calm") list.sort((a, b) => a.vol - b.vol);
  return list; // "region" is the lineup order
}

// How much room each thread gets, before scaling to the screen.
function weights(visible) {
  if (state.width === "even" || !ready) return visible.map(() => 1);
  const raw = visible.map((c) => (state.width === "value" ? Math.log10(c.value) : Math.log(c.vol + 1e-5)));
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  // widest thread ends up about 8x the thinnest
  return raw.map((r) => 1 + 7 * Math.pow(hi > lo ? (r - lo) / (hi - lo) : 0.5, 1.25));
}

// ---------- drawing ----------

function buildThreads() {
  LINEUP.forEach((group) => {
    group.codes.forEach((code) => {
      const el = document.createElement("div");
      el.className = "thread";
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.dataset.code = code;
      el.innerHTML = `<div class="dye"></div><span class="tag">${code}</span>`;
      loomEl.appendChild(el);

      const c = { code, name: code.toUpperCase(), region: group.region, kind: group.kind, el, x: 0, w: 0 };
      currencies.push(c);
      byCode[code] = c;
    });
  });
}

function layout() {
  const W = loomEl.clientWidth;
  const list = ordered();
  const visible = list.filter(isVisible);
  const w = weights(visible);
  const total = w.reduce((a, b) => a + b, 0);
  const widthOf = new Map(visible.map((c, i) => [c, (w[i] / total) * W]));

  let x = 0;
  for (const c of list) {
    const cw = widthOf.get(c) || 0;
    c.x = x;
    c.w = cw;
    c.el.style.left = `${x}px`;
    c.el.style.width = `${Math.max(cw > 0 ? 1 : 0, cw - (cw > 3 ? GAP : 0))}px`;
    c.el.classList.toggle("gone", cw === 0);
    c.el.setAttribute("aria-label", `${c.name}. Click to hold ${c.code.toUpperCase()}.`);
    x += cw;
  }

  markYou();
}

function markYou() {
  const W = loomEl.clientWidth;
  for (const c of currencies) {
    const isYou = c.code === state.base;
    c.el.classList.toggle("you", isYou);
    let tag = c.el.querySelector(".you-tag");
    if (isYou && !tag) {
      c.el.insertAdjacentHTML("beforeend", `<span class="you-tag">you · ${c.code}</span>`);
      tag = c.el.querySelector(".you-tag");
    }
    if (!isYou && tag) tag.remove();
    if (isYou) {
      // keep the tag on screen when your thread sits at either edge
      const mid = c.x + c.w / 2;
      tag.classList.toggle("edge-left", mid < 50);
      tag.classList.toggle("edge-right", mid > W - 110);
    }
  }
}

// One CSS gradient per thread: a soft-edged band of color per day.
function gradientFor(c) {
  const values = state.color === "pulse" ? c.pulse : c.drift;
  const scale = SCALES[state.color];
  const N = values.length;
  const stops = [];
  let prev = null;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 100;
    const b = ((i + 1) / N) * 100;
    const soft = (b - a) * 0.2;
    const col = colorFor(values[i], scale);
    if (col === prev) {
      stops[stops.length - 1] = `${col} ${(b - soft).toFixed(3)}%`; // same color: stretch the band
    } else {
      stops.push(`${col} ${(a + soft).toFixed(3)}%`, `${col} ${(b - soft).toFixed(3)}%`);
    }
    prev = col;
  }
  return `linear-gradient(180deg, ${stops.join(",")})`;
}

function currentDye(c) {
  const dyes = c.el.querySelectorAll(".dye");
  return dyes[dyes.length - 1];
}

// Re-dye every thread. A fresh layer wipes down over the old one, starting
// from wherever the change came from (a click ripples outward).
function dyeAll({ from = "left", originX = 0 } = {}) {
  const W = loomEl.clientWidth;
  currencies.forEach((c, i) => {
    const old = c.el.querySelectorAll(".dye");
    const dye = document.createElement("div");
    dye.className = "dye";
    dye.style.background = gradientFor(c);
    old[old.length - 1].after(dye);

    // once this layer is fully down, the layers underneath it can go
    const clear = () => {
      let under = dye.previousElementSibling;
      while (under) {
        const next = under.previousElementSibling;
        under.remove();
        under = next;
      }
    };
    if (reduceMotion || c.w === 0) {
      clear();
      return;
    }

    let delay = 0;
    if (from === "left") delay = (c.x / W) * 900;
    if (from === "point") delay = (Math.abs(c.x + c.w / 2 - originX) / W) * 700;
    if (from === "top") delay = 0;

    dye.animate(
      [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)" }],
      { duration: 850, delay, easing: "cubic-bezier(0.6, 0, 0.2, 1)", fill: "backwards" }
    ).finished.then(clear, () => {});

    // never let more than a couple of layers pile up on fast clicking
    if (old.length > 2) old[0].remove();
  });
}

// Month markers down the right edge.
function drawTicks() {
  ticksEl.innerHTML = "";
  for (let i = 0; i < DAYS; i++) {
    const month = dates[i].slice(0, 7);
    if (i > 0 && month === dates[i - 1].slice(0, 7)) continue;
    if ((i > 0 && i < 10) || i > DAYS - 6) continue; // too close to "today" or the bottom to label
    const label = new Date(dates[i] + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    const tick = document.createElement("div");
    tick.className = "tick";
    tick.style.top = `calc(${(i / DAYS) * 100}% - 6px)`;
    tick.style.transform = i === 0 ? "translateY(18px)" : "";
    tick.textContent = i === 0 ? "today" : label;
    ticksEl.appendChild(tick);
  }
}

function progress(f) {
  progressEl.style.width = `${f * 100}%`;
  progressEl.style.opacity = f >= 1 || f === 0 ? "0" : "1";
}

// ---------- reading the weave: hover, tap, keyboard ----------

function rowAt(clientY) {
  const H = loomEl.clientHeight;
  return Math.min(DAYS - 1, Math.max(0, Math.floor((clientY / H) * DAYS)));
}

function inspect(c, row, clientX, clientY) {
  if (!ready) return;
  if (hovered && hovered.c !== c) hovered.c.el.classList.remove("hot");
  hovered = { c, row };
  c.el.classList.add("hot");
  loomEl.classList.add("hovering");

  const H = loomEl.clientHeight;
  const bandH = H / DAYS;
  scanEl.style.top = `${row * bandH - 1}px`;
  scanEl.style.height = `${Math.max(3, bandH) + 2}px`;
  scanDateEl.textContent = longDate(dates[row]);
  scanEl.classList.add("on");

  tipEl.innerHTML = tipHTML(c, row);
  tipEl.classList.add("on");
  placeTip(clientX, clientY);
}

function placeTip(x, y) {
  const pad = 18;
  const w = tipEl.offsetWidth;
  const h = tipEl.offsetHeight;
  let left = x + pad;
  let top = y + pad;
  if (left + w > window.innerWidth - 8) left = x - w - pad;
  if (top + h > window.innerHeight - 8) top = y - h - pad;
  tipEl.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

function clearInspect() {
  if (hovered) hovered.c.el.classList.remove("hot");
  hovered = null;
  pinned = null;
  loomEl.classList.remove("hovering");
  scanEl.classList.remove("on");
  tipEl.classList.remove("on");
}

function tipHTML(c, row) {
  const base = state.base.toUpperCase();
  const code = c.code.toUpperCase();
  const amount = state.amount;
  const swatch = (change, scale) => `<span class="t-swatch" style="background:${colorFor(change, scale)}"></span>`;

  if (c.code === state.base) {
    return `
      <div class="t-head"><span class="t-code">${code}</span><span class="t-name">${c.name}</span><span class="t-region">${c.region}</span></div>
      <div>This is what you're holding.</div>
      <div class="t-foot">From inside your own pocket, your money never moves — so this thread is solid black. Anything pegged to it goes dark too.</div>`;
  }

  const today = amount / c.series[0];
  const then = amount / c.series[row];
  const day = c.pulse[row];
  const usual = c.drift[row];
  const dayLine =
    state.color === "pulse"
      ? `${swatch(day, SCALES.pulse)}<span class="${cls(day)}">${pct(day)}</span> that day`
      : `${swatch(usual, SCALES.drift)}<span class="${cls(usual)}">${pct(usual)}</span> vs. its 6-month usual`;
  const cta = lastPointerType === "touch" ? `tap again to hold ${code}` : `click to hold ${code} instead`;

  return `
    <div class="t-head"><span class="t-code">${code}</span><span class="t-name">${c.name}</span><span class="t-region">${c.region}</span></div>
    <div class="t-label">today</div>
    <div class="t-big">${num(amount)} ${base} → ${num(today)} ${code}</div>
    <div class="t-day">
      <div class="t-label">${longDate(dates[row])}</div>
      <div>${num(amount)} ${base} → ${num(then)} ${code}</div>
      <div>${dayLine}</div>
    </div>
    <div class="t-foot">
      6 months: <span class="${cls(c.change)}">${pct(c.change)}</span> ·
      swings ~${(c.vol * 100).toFixed(c.vol < 0.001 ? 3 : 2)}%/day
      <div class="t-cta">${cta}</div>
    </div>`;
}

function cls(change) {
  if (Math.abs(change) < 0.00005) return "";
  return change > 0 ? "up" : "down";
}

function pct(change) {
  const p = change * 100;
  const a = Math.abs(p);
  const digits = a < 0.1 ? 3 : a < 10 ? 2 : 1;
  return `${p >= 0 ? "+" : "−"}${a.toFixed(digits)}%`;
}

function num(n) {
  const a = Math.abs(n);
  if (a >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (a >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
}

function longDate(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}

function shortDate(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

loomEl.addEventListener("pointerdown", (e) => {
  lastPointerType = e.pointerType;
});

loomEl.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  lastPointerType = e.pointerType;
  const thread = e.target.closest(".thread");
  if (!thread) return clearInspect();
  inspect(byCode[thread.dataset.code], rowAt(e.clientY), e.clientX, e.clientY);
});

loomEl.addEventListener("pointerleave", (e) => {
  if (e.pointerType !== "touch") clearInspect();
});

loomEl.addEventListener("click", (e) => {
  const thread = e.target.closest(".thread");
  if (!thread || !ready) return;
  const code = thread.dataset.code;

  // On a touch screen the first tap reads the thread, the second holds it.
  if (lastPointerType === "touch" && pinned !== code) {
    inspect(byCode[code], rowAt(e.clientY), e.clientX, e.clientY);
    pinned = code;
    return;
  }
  setBase(code, e.clientX);
  inspect(byCode[code], rowAt(e.clientY), e.clientX, e.clientY);
});

// Tap anywhere off the weave to put a pinned readout away.
document.addEventListener("click", (e) => {
  if (pinned && !e.target.closest(".thread")) clearInspect();
});

// Keyboard: tab through the threads, Enter to hold one.
loomEl.addEventListener("focusin", (e) => {
  const thread = e.target.closest(".thread");
  if (!thread || !ready || !thread.matches(":focus-visible")) return;
  const rect = thread.getBoundingClientRect();
  inspect(byCode[thread.dataset.code], 0, rect.left + rect.width / 2, 80);
  keyboardInspect = true;
});

loomEl.addEventListener("focusout", () => {
  if (keyboardInspect) clearInspect();
  keyboardInspect = false;
});

loomEl.addEventListener("keydown", (e) => {
  const thread = e.target.closest(".thread");
  if (!thread || (e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  const rect = thread.getBoundingClientRect();
  setBase(thread.dataset.code, rect.left + rect.width / 2);
  inspect(byCode[thread.dataset.code], 0, rect.left + rect.width / 2, 80);
});

// ---------- changing your point of view ----------

function setBase(code, originX) {
  if (!byCode[code] || code === state.base) return;
  state.base = code;
  baseSelect.value = code;
  history.replaceState(null, "", `#${code}`);
  measure();
  layout();
  const you = byCode[code];
  dyeAll({ from: "point", originX: originX ?? you.x + you.w / 2 });
  updateLegend();
  if (hovered) tipEl.innerHTML = tipHTML(hovered.c, hovered.row);
}

function fillBaseSelect() {
  baseSelect.innerHTML = LINEUP.map(
    (group) =>
      `<optgroup label="${group.region}">${group.codes
        .map((code) => `<option value="${code}">${code.toUpperCase()} · ${byCode[code].name}</option>`)
        .join("")}</optgroup>`
  ).join("");
  baseSelect.value = state.base;
}

baseSelect.addEventListener("change", () => setBase(baseSelect.value));

amountInput.addEventListener("input", () => {
  const n = parseFloat(amountInput.value);
  state.amount = Number.isFinite(n) && n > 0 ? n : 1;
});

// The pill buttons. Each .seg names the state key it controls.
document.querySelectorAll(".seg").forEach((seg) => {
  const key = seg.dataset.key;
  seg.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const value = btn.dataset.value;

    if (key === "show") {
      if (value === "labels") state.labels = !state.labels;
      else {
        state.show[value] = !state.show[value];
        if (!Object.values(state.show).some(Boolean)) state.show[value] = true; // keep at least one
      }
    } else {
      if (state[key] === value) return;
      state[key] = value;
    }

    syncButtons();
    if (!ready) return;
    if (key === "color") {
      dyeAll({ from: "left" });
      updateLegend();
    } else {
      layout();
    }
  });
});

function syncButtons() {
  document.querySelectorAll(".seg").forEach((seg) => {
    const key = seg.dataset.key;
    seg.querySelectorAll("button").forEach((btn) => {
      const v = btn.dataset.value;
      const on = key === "show" ? (v === "labels" ? state.labels : state.show[v]) : state[key] === v;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", on);
    });
  });
  document.body.classList.toggle("labels", state.labels);
}

function updateLegend() {
  const scale = SCALES[state.color];
  legendBar.style.background = `linear-gradient(90deg, ${COLOR_STOPS.map(([t, hex]) => `${hex} ${((t + 1) / 2) * 100}%`).join(",")})`;
  legendTicks.innerHTML = [-1, -0.5, 0, 0.5, 1]
    .map((t) => `<span>${t === 0 ? "0" : (t === 1 ? "≥ " : t === -1 ? "≤ " : "") + pct(fromT(t, scale))}</span>`)
    .join("");
  const base = state.base.toUpperCase();
  legendNote.textContent =
    state.color === "pulse"
      ? `each stripe is one day's move against ${base}. newest day at the top.`
      : `each stripe is that day's price in ${base}, compared to its own 6-month average.`;
}

// ---------- status line ----------

function setStatus(kind, text) {
  statusDot.className = `dot ${kind}`;
  statusText.textContent = text;
}

function setLiveStatus(flash) {
  const checked = lastChecked ? lastChecked.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase() : "";
  setStatus("live", `live · feed of ${shortDate(dates[0]).toLowerCase()} · checked ${checked}`);
  if (flash) {
    statusText.textContent = flash;
    statusText.classList.add("flash");
    setTimeout(() => {
      statusText.classList.remove("flash");
      setLiveStatus();
    }, 6000);
  }
}

// ---------- panel, about, resize ----------

function setFolded(folded) {
  panelEl.classList.toggle("folded", folded);
  foldBtn.textContent = folded ? "tune" : "fold";
  foldBtn.setAttribute("aria-expanded", !folded);
}

foldBtn.addEventListener("click", () => setFolded(!panelEl.classList.contains("folded")));

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, select")) return;
  if (e.key === "h") setFolded(!panelEl.classList.contains("folded"));
});

aboutBtn.addEventListener("click", () => aboutDialog.showModal());
aboutDialog.addEventListener("click", (e) => {
  if (e.target === aboutDialog) aboutDialog.close(); // click outside the card
});

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearInspect();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => ready && layout(), 120);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && lastChecked && Date.now() - lastChecked > REFRESH_MS) checkForNewDay();
});

window.addEventListener("hashchange", () => {
  const code = location.hash.slice(1).toLowerCase();
  if (byCode[code]) setBase(code);
});

// ---------- start ----------

function guessBase() {
  const fromHash = location.hash.slice(1).toLowerCase();
  if (byCode[fromHash]) return fromHash;
  for (const lang of navigator.languages || [navigator.language]) {
    try {
      const region = new Intl.Locale(lang).maximize().region;
      if (EUROZONE.includes(region)) return "eur";
      if (COUNTRY_CURRENCY[region]) return COUNTRY_CURRENCY[region];
    } catch (err) {
      // unusual locale string — keep looking
    }
  }
  return "usd";
}

buildThreads();
state.base = guessBase();
if (window.innerWidth <= 640) setFolded(true);
syncButtons();
updateLegend();
layout(); // even, undyed threads while the data comes in
load();
setInterval(checkForNewDay, REFRESH_MS);
