// =============================================================
//  BLOOM LOG — a generative pattern
//
//  One module (a "bloom": a soft, glowing circle) is repeated
//  exactly 100 times, one per cell of an invisible 10x10 grid.
//  The grid never draws itself — only the blooms are visible —
//  but every unit's row/column comes from that grid, not from
//  free placement.
//
//  Generation plays out over real time (one bloom roughly every
//  35ms) instead of appearing all at once, so the piece is live
//  while it builds. During that window, wherever the mouse is
//  RIGHT NOW pulls extra size into whichever bloom is spawning
//  near it — move the cursor across the screen while it's
//  generating and you visibly steer which units bloom bigger.
//
//  Variables that change with every iteration:
//    • size      — a weighted base size, then boosted live by
//                  how close the cursor is to that cell at the
//                  moment it spawns (0% boost far away, up to
//                  +90% right on top of it)
//    • color     — 2-3 hues picked from a curated palette
//    • position  — fixed grid cell, plus a small random jitter
//    • rotation  — turns the internal color splash
// =============================================================

const GRID_SIZE = 10;
const TOTAL_UNITS = GRID_SIZE * GRID_SIZE; // 100
const STEP_MS = 35; // real time between each unit's spawn
const CURSOR_RADIUS_IN_CELLS = 3; // how far the cursor's pull reaches

// Curated so any pair looks intentional against black.
const PALETTE = [
  { name: "Coral",   hex: "#ff5d7a" },
  { name: "Ember",   hex: "#ff6a3d" },
  { name: "Gold",    hex: "#ffc94d" },
  { name: "Chartreuse", hex: "#c7e34d" },
  { name: "Teal",    hex: "#3fe0c8" },
  { name: "Sky",     hex: "#4fa8ff" },
  { name: "Violet",  hex: "#9b6bff" },
  { name: "Magenta", hex: "#e764c4" },
];

const patternEl = document.querySelector("#pattern");
const stageEl = document.querySelector("#stage");
const regenBtn = document.querySelector("#regenBtn");

let seed = 1;
let resizeTimer = null;
let generationToken = 0;

// Live cursor position, updated continuously — read at spawn time.
let mouseX = null;
let mouseY = null;
window.addEventListener("mousemove", (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});

// ---------- seeded randomness (so a resize can reproduce the run) ----------

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(runSeed) {
  return mulberry32(xmur3(`bloom_${runSeed}`)());
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ---------- decision log (console only — open devtools to read it) ----------

function logDecision(i, text) {
  console.log(`#${String(i).padStart(3, "0")} ${text}`);
}

// ---------- one bloom's background: 2-3 color patches on black ----------

function bloomBackground(rng, colors) {
  const layers = colors.map((c) => {
    const x = 15 + rng() * 70;
    const y = 15 + rng() * 70;
    const spread = 50 + rng() * 35;
    return `radial-gradient(circle at ${x.toFixed(0)}% ${y.toFixed(0)}%, ${c.hex} 0%, transparent ${spread.toFixed(0)}%)`;
  });
  layers.push("radial-gradient(circle, rgba(0,0,0,0.85) 0%, rgba(0,0,0,1) 100%)");
  return layers.join(", ");
}

// ---------- plan every cell's non-cursor decisions up front ----------
//
// Position (grid cell + jitter), color, and rotation are all decided
// here from the seed, so the layout is reproducible. Size is only
// decided as a *base* value here — the live cursor boost is applied
// later, at the moment each unit actually spawns.

function planUnits(runSeed, cellSize) {
  const rng = makeRng(runSeed);
  const units = [];

  for (let i = 0; i < TOTAL_UNITS; i++) {
    const col = i % GRID_SIZE;
    const row = Math.floor(i / GRID_SIZE);

    // SIZE (base) — weighted so small/medium units are common, large rare.
    const sizeRoll = rng();
    let baseSize, sizeLabel;
    if (sizeRoll < 0.32) {
      baseSize = cellSize * (0.32 + rng() * 0.18); // small
      sizeLabel = "small";
    } else if (sizeRoll < 0.75) {
      baseSize = cellSize * (0.5 + rng() * 0.28);  // medium
      sizeLabel = "medium";
    } else {
      baseSize = cellSize * (0.78 + rng() * 0.35); // large
      sizeLabel = "large";
    }

    // COLOR — 2 or 3 hues pulled from the palette, never repeating.
    const hueCount = rng() < 0.35 ? 3 : 2;
    const chosen = [];
    const pool = PALETTE.slice();
    for (let h = 0; h < hueCount; h++) {
      const idx = Math.floor(rng() * pool.length);
      chosen.push(pool.splice(idx, 1)[0]);
    }

    // POSITION — the grid cell's center, nudged by a small jitter.
    const jitterX = (rng() - 0.5) * cellSize * 0.3;
    const jitterY = (rng() - 0.5) * cellSize * 0.3;

    // ROTATION — turns the internal color splash, not the circle outline.
    const rotation = Math.floor(rng() * 360);

    units.push({
      i, col, row, baseSize, sizeLabel, colors: chosen,
      jitterX, jitterY, rotation, bgRng: makeRng(`${runSeed}_${i}`),
    });
  }

  return units;
}

// ---------- place one unit, applying the live cursor boost ----------

function ensureVisible(el) {
  const rect = el.getBoundingClientRect();
  const margin = 40;
  if (rect.bottom > window.innerHeight - margin) {
    window.scrollBy({ top: rect.bottom - window.innerHeight + margin, behavior: "smooth" });
  }
}

function placeUnit(unit, cellSize, autoScroll) {
  const cx = unit.col * cellSize + cellSize / 2 + unit.jitterX;
  const cy = unit.row * cellSize + cellSize / 2 + unit.jitterY;

  // CURSOR — how close the mouse is to this cell RIGHT NOW. Units that
  // happen to spawn near wherever the cursor currently sits bloom bigger;
  // far away (or before the mouse has moved at all) they stay at base size.
  let cursorBoost = 0;
  if (mouseX !== null) {
    const rect = patternEl.getBoundingClientRect();
    const targetX = rect.left + cx;
    const targetY = rect.top + cy;
    const dist = Math.hypot(mouseX - targetX, mouseY - targetY);
    const radius = cellSize * CURSOR_RADIUS_IN_CELLS;
    cursorBoost = Math.max(0, 1 - dist / radius);
  }
  const size = unit.baseSize * (1 + cursorBoost * 0.9);

  const bloom = document.createElement("div");
  bloom.className = "blob";
  bloom.style.width = `${size.toFixed(1)}px`;
  bloom.style.height = `${size.toFixed(1)}px`;
  bloom.style.left = `${(cx - size / 2).toFixed(1)}px`;
  bloom.style.top = `${(cy - size / 2).toFixed(1)}px`;
  bloom.style.setProperty("--rot", `${unit.rotation}deg`);
  bloom.style.background = bloomBackground(unit.bgRng, unit.colors);
  bloom.style.filter = `blur(${(1.5 + size * 0.02).toFixed(1)}px)`;
  bloom.style.boxShadow = `0 0 ${(size * 0.25).toFixed(0)}px ${hexToRgba(unit.colors[0].hex, 0.35)}`;
  bloom.dataset.index = unit.i;

  patternEl.appendChild(bloom);

  if (autoScroll) {
    ensureVisible(bloom);
  }

  const hueNames = unit.colors.map((c) => c.name).join(" + ");
  const cursorNote = cursorBoost > 0.05 ? ` · cursor +${Math.round(cursorBoost * 90)}%` : "";
  logDecision(
    unit.i,
    `cell (${unit.col}, ${unit.row}) · ${unit.sizeLabel} ${size.toFixed(0)}px · ${hueNames} · rot ${unit.rotation}°${cursorNote}`
  );
}

// ---------- build the pattern ----------

function buildPattern(runSeed, animate) {
  generationToken++;
  const myToken = generationToken;

  patternEl.innerHTML = "";

  const maxWidth = patternEl.clientWidth || stageEl.clientWidth;
  const cellSize = maxWidth / GRID_SIZE;
  patternEl.style.height = `${(cellSize * GRID_SIZE).toFixed(0)}px`;

  const units = planUnits(runSeed, cellSize);

  if (!animate) {
    for (let idx = 0; idx < units.length; idx++) {
      placeUnit(units[idx], cellSize, false);
    }
    return;
  }

  let idx = 0;
  function step() {
    if (myToken !== generationToken) return; // superseded by a newer run
    if (idx >= units.length) return;
    placeUnit(units[idx], cellSize, true);
    idx++;
    setTimeout(step, STEP_MS);
  }
  step();
}

// ---------- interaction ----------

regenBtn.addEventListener("click", () => {
  seed = Date.now() ^ Math.floor(Math.random() * 1e9);
  buildPattern(seed, true);
});

window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => buildPattern(seed, false), 200);
});

// ---------- start ----------

buildPattern(seed, true);
