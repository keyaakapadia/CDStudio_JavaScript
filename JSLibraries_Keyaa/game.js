// =============================================================
//  game.js — tonefall, the game mode of tonepool
//
//  Notes fall down the lanes. Press the lane's key as a note
//  crosses the line. Every catch plays its melody note (you ARE
//  the melody); a miss leaves a hole in the song and costs a
//  life. Every 8 bars: level up, faster, and a new mood.
//
//  The song is written live, a few bars ahead of you:
//    A  — a fresh 2-bar idea
//    A' — the same idea, a few notes moved
//    B  — something new
//    A" — the idea again, with a new ending
//  Melodies mostly move one lane at a time, so they sing, and
//  everything is pentatonic, so it always fits the bass and drums.
//
//  Timing runs on the audio clock, not on frames. The picture
//  uses the moment that's coming out of the speakers right now,
//  so a note reaches the line exactly when you hear its beat.
//
//  Uses: Tone.js (through sound.js) and p5.js (through sketch.js,
//  plus the lanes and tiles drawn here into the same canvas).
// =============================================================

(() => {
  const MODES = [
    { id: 'easy', codes: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], first: 2 },
    { id: 'normal', codes: ['KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL'], first: 1 },
    { id: 'hard', codes: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'], first: 0 },
  ];

  const WINDOW = { perfect: 0.05, great: 0.095, good: 0.145 }; // seconds either side of the beat
  const POINTS = { perfect: 300, great: 180, good: 80 };
  const MAX_LIVES = 5;
  const BARS = 8; // bars per level
  const BASS_LINE = [0, 3, 4, 2]; // scale steps, one per bar

  // Rhythms for one bar, in 16th notes (0 = the downbeat, 4 = beat 2 …),
  // easiest first. Higher levels pick from the busier rows.
  const RHYTHMS = [
    [[0, 4, 8, 12], [0, 4, 8], [0, 6, 8, 12], [0, 4, 8, 10, 12], [0, 8, 12], [0, 4, 12]],
    [[0, 4, 6, 8, 12, 14], [0, 2, 4, 8, 12], [0, 4, 8, 10, 12, 14], [0, 6, 8, 12, 14], [0, 2, 4, 6, 8, 12], [0, 4, 6, 8, 10, 12]],
    [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 3, 4, 8, 10, 12], [0, 4, 6, 7, 8, 12, 14], [0, 2, 4, 6, 8, 10, 11, 12, 14], [0, 3, 6, 8, 10, 12, 14]],
    [[0, 2, 3, 4, 6, 8, 9, 10, 12, 14], [0, 1, 2, 4, 6, 8, 10, 12, 13, 14], [0, 2, 4, 5, 6, 8, 10, 12, 14, 15], [0, 2, 3, 4, 6, 7, 8, 10, 12, 14]],
  ];
  const rhythmTiers = (lv) => (lv <= 1 ? [0, 0, 1] : lv === 2 ? [0, 1] : lv === 3 ? [1] : lv === 4 ? [1, 2] : lv <= 6 ? [2] : [2, 3]);
  const bpmFor = (lv) => Math.min(176, 100 + (lv - 1) * 9);
  const leadFor = (lv) => Math.max(1.0, 1.85 - (lv - 1) * 0.11); // seconds a note takes to fall
  const moodFor = (lv) => MOODS[(lv - 1) % MOODS.length];

  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const toWhite = (c, m) => [c[0] + (255 - c[0]) * m, c[1] + (255 - c[1]) * m, c[2] + (255 - c[2]) * m];

  const G = {
    state: 'menu', // menu | play | paused | over
    modeIdx: 1,
    mode: null,
    n: 6,
    laneOf: {},
    held: [],
    laneGlow: [],
    notes: [],
    events: [], // sounds, by audio-context time
    cues: [], // picture changes, by heard time
    chunkTime: 0,
    chunkBar: 1,
    lastLane: 2,
    phraseA: null,
    level: 1,
    levelT0: 0,
    levelLen: 1,
    score: 0,
    shownScore: 0,
    combo: 0,
    maxCombo: 0,
    comboPulse: 0,
    lives: MAX_LIVES,
    counts: { perfect: 0, great: 0, good: 0, miss: 0 },
    pops: [],
    count: null,
    banner: null,
    // layout (set every frame)
    x0: 0, laneW: 80, hitY: 600, travel: 700,
  };

  // =============================================================
  //  The clock
  // =============================================================

  let lastNow = 0;
  let clockOffset = null;
  // extra delay between "played" and "heard" (Bluetooth headphones add a lot),
  // adjustable on the menu with - and =
  let userOffset = +(localStorage.getItem('tonefall-offset') || 0);

  const wall = () => performance.now() / 1000;

  // The audio-context time reaching your ears right now. The audio clock only
  // ticks in small blocks, so it's tied to the smooth frame clock and nudged
  // gently back into line, which keeps the tiles from jittering.
  function now() {
    if (!Sound.ready) return lastNow;
    const c = Tone.getContext().rawContext;
    if (c.state !== 'running') {
      clockOffset = null;
      return lastNow;
    }
    const heard = c.currentTime - (c.outputLatency || c.baseLatency || 0) - userOffset;
    const target = heard - wall();
    if (clockOffset == null || Math.abs(target - clockOffset) > 0.05) clockOffset = target;
    else clockOffset += (target - clockOffset) * 0.03;
    lastNow = Math.max(lastNow, wall() + clockOffset);
    return lastNow;
  }

  const ctxTime = () => Tone.getContext().rawContext.currentTime;

  function ev(t, fn) { G.events.push({ t, fn }); }
  function cue(t, fn) {
    G.cues.push({ t, fn });
    G.cues.sort((a, b) => a.t - b.t);
  }

  // =============================================================
  //  Lanes, notes, colors
  // =============================================================

  const laneIdx = (lane) => G.mode.first + lane; // position in the scale
  const laneDegree = (lane) => laneIdx(lane) % 5;
  const laneMidi = (lane, mood) => {
    const i = laneIdx(lane);
    return 60 + mood.root + mood.steps[i % 5] + 12 * Math.floor(i / 5);
  };
  const lanePan = (lane) => ((lane + 0.5) / G.n) * 1.4 - 0.7;
  const laneX = (lane) => G.x0 + (lane + 0.5) * G.laneW;
  const mult = () => 1 + Math.min(3, Math.floor(G.combo / 12));

  function reflect(lane) {
    const max = G.n - 1;
    if (lane < 0) lane = -lane;
    if (lane > max) lane = 2 * max - lane;
    return clamp(lane, 0, max);
  }

  // =============================================================
  //  Writing the song
  // =============================================================

  // give each note a lane: a walk, mostly one step at a time
  function walk(notes, start) {
    let lane = start;
    let prev = -99;
    for (const nt of notes) {
      const quick = nt.s - prev <= 1; // 16ths alternate, so two fingers can trade
      let step = quick ? pick([-1, 1]) : pick([-2, -1, -1, 0, 1, 1, 2]);
      lane = reflect(lane + step);
      nt.lane = lane;
      prev = nt.s;
    }
    G.lastLane = lane;
  }

  function newPhrase(lv) {
    const notes = [];
    const tiers = rhythmTiers(lv);
    for (let bar = 0; bar < 2; bar++) {
      for (const s of pick(RHYTHMS[pick(tiers)])) notes.push({ s: bar * 16 + s, lane: 0, len: 0 });
    }
    walk(notes, G.lastLane);

    // long notes, where there's room after them (from level 2)
    if (lv >= 2) {
      notes.forEach((nt, i) => {
        const next = i + 1 < notes.length ? notes[i + 1].s : 32;
        const gap = next - nt.s;
        const last = i === notes.length - 1;
        if (gap >= 6 && Math.random() < (last ? 0.65 : 0.22)) nt.len = gap - 2;
      });
    }
    // two-key chords on strong beats (from level 4)
    if (lv >= 4) {
      notes.forEach((nt) => {
        if (!nt.len && nt.s % 8 === 0 && Math.random() < 0.3) nt.chord = true;
      });
    }
    return notes;
  }

  function vary(src, amount, newEnding) {
    const out = src.map((nt) => ({ ...nt }));
    out.forEach((nt) => {
      if (Math.random() < amount) nt.lane = reflect(nt.lane + pick([-1, 1]));
    });
    if (newEnding) {
      const head = out.filter((nt) => nt.s < 24);
      walk(out.filter((nt) => nt.s >= 24), head.length ? head[head.length - 1].lane : G.lastLane);
    }
    G.lastLane = out[out.length - 1].lane;
    return out;
  }

  // write the next two bars: notes to catch + the band underneath
  function writeChunk() {
    const bar = G.chunkBar;
    const lv = Math.floor((bar - 1) / BARS) + 1;
    const inLevel = (bar - 1) % BARS; // 0, 2, 4, 6
    const bpm = bpmFor(lv);
    const six = 60 / bpm / 4; // one 16th note, in seconds
    const T = G.chunkTime;
    const lead = leadFor(lv);
    const mood = moodFor(lv);
    const moodIdx = MOODS.indexOf(mood);

    if (inLevel === 0) {
      G.phraseA = newPhrase(lv);
      const levelLen = BARS * 16 * six;
      cue(T, () => levelUp(lv, T, levelLen));
      if (lv > 1) {
        // a little rising pickup into the new level
        const chime = ROWS[1].keys;
        [5, 6, 7].forEach((k, i) => ev(T - (6 - i * 2) * six, (t) =>
          Sound.attack('chime', midiFor(chime[k], mood), { vel: 0.4, time: t, dur: 0.6 })));
      }
    }

    const part = inLevel / 2;
    const phrase = part === 0 ? G.phraseA
      : part === 1 ? vary(G.phraseA, 0.3, false)
      : part === 2 ? newPhrase(lv)
      : vary(G.phraseA, 0.15, true);

    for (const nt of phrase) {
      const base = { t: T + nt.s * six, six, lead, mood: moodIdx, state: 'wait', ticks: 0 };
      G.notes.push({ ...base, lane: nt.lane, dur: nt.len * six });
      if (nt.chord) {
        const other = (nt.lane + Math.floor(G.n / 2)) % G.n;
        if (other !== nt.lane) G.notes.push({ ...base, lane: other, dur: 0 });
      }
    }

    // the band: bass on the bar, kick, hats and claps as the levels climb
    const deep = ROWS[3].keys;
    for (let b = 0; b < 2; b++) {
      const barT = T + b * 16 * six;
      const step = BASS_LINE[(inLevel + b) % BASS_LINE.length];
      ev(barT, (t) => Sound.attack('deep', midiFor(deep[step], mood), { vel: 0.5, time: t, dur: 15 * six }));
      if (lv >= 3) ev(barT + 8 * six, (t) => Sound.attack('deep', midiFor(deep[step + 5], mood), { vel: 0.28, time: t, dur: 6 * six }));
      for (let beat = 0; beat < 4; beat++) {
        const bt = barT + beat * 4 * six;
        if (beat % 2 === 0 || lv >= 3) ev(bt, (t) => Sound.drum('kick', t, beat % 2 ? 0.55 : 0.9));
        if (lv >= 4 && beat % 2 === 1) ev(bt, (t) => Sound.drum('clap', t, 0.8));
        if (lv >= 2) ev(bt + 2 * six, (t) => Sound.drum('hat', t, 0.75));
        if (lv >= 5) {
          ev(bt + six, (t) => Sound.drum('hat', t, 0.3));
          ev(bt + 3 * six, (t) => Sound.drum('hat', t, 0.3));
        }
      }
    }

    G.events.sort((a, b) => a.t - b.t);
    G.chunkTime = T + 32 * six;
    G.chunkBar += 2;
  }

  function levelUp(lv, t0, len) {
    G.level = lv;
    G.levelT0 = t0;
    G.levelLen = len;
    const mood = moodFor(lv);
    applyMood(mood, lv > 1);
    if (lv > 1) {
      G.lives = Math.min(MAX_LIVES, G.lives + 1);
      G.banner = { txt: `level ${lv}`, sub: `${bpmFor(lv)} bpm · ${mood.id} · +1 life`, born: wall() };
    }
  }

  // =============================================================
  //  Playing
  // =============================================================

  function pressLane(lane) {
    if (G.held[lane]) return;
    G.held[lane] = true;
    G.laneGlow[lane] = 1;
    Sound.start();

    if (G.state !== 'play') {
      // menu / results: just a little instrument to try the keys on
      if (G.state === 'paused') return;
      const mood = MOODS[curMood];
      Sound.start().then(() => Sound.attack('pluck', laneMidi(lane, mood), { vel: 0.7, pan: lanePan(lane), dur: 0.3 }));
      Visuals.spawnAt(laneX(lane), G.hitY, 'pluck', laneDegree(lane), { vel: 0.6, soft: true, scale: 0.8 });
      return;
    }

    const t = now();
    let best = null;
    let bestD = Infinity;
    for (const nt of G.notes) {
      if (nt.t - t > WINDOW.good) break;
      if (nt.lane !== lane || nt.state !== 'wait') continue;
      const d = Math.abs(nt.t - t);
      if (d < bestD) { bestD = d; best = nt; }
    }
    if (best && bestD <= WINDOW.good) hit(best, t);
    else stray(lane);
  }

  function releaseLane(lane) {
    if (!G.held[lane]) return;
    G.held[lane] = false;
    if (G.state !== 'play') return;
    const t = now();
    for (const nt of G.notes) {
      if (nt.lane === lane && nt.state === 'hold') {
        if (t >= nt.t + nt.dur - 0.12) finishHold(nt);
        else breakHold(nt, t);
      }
    }
  }

  function hit(nt, t) {
    const d = nt.t - t; // + = you were early
    const ad = Math.abs(d);
    const grade = ad <= WINDOW.perfect ? 'perfect' : ad <= WINDOW.great ? 'great' : 'good';
    G.counts[grade]++;
    G.combo++;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    G.comboPulse = 1;
    G.score += POINTS[grade] * mult();

    const mood = MOODS[nt.mood];
    const midi = laneMidi(nt.lane, mood);
    const vel = grade === 'perfect' ? 0.9 : grade === 'great' ? 0.75 : 0.55;
    const x = laneX(nt.lane);
    const deg = laneDegree(nt.lane);

    if (nt.dur > 0) {
      nt.state = 'hold';
      nt.midi = midi;
      Sound.attack('lead', midi, { vel, pan: lanePan(nt.lane) });
      Visuals.spawnAt(x, G.hitY, 'deep', deg, { vel: 0.6, soft: true, scale: 0.55, shake: false });
    } else {
      nt.state = 'hit';
      Sound.attack('pluck', midi, { vel, pan: lanePan(nt.lane), dur: 0.3 });
      if (grade === 'perfect') Sound.attack('chime', midi + 12, { vel: 0.22, pan: lanePan(nt.lane), dur: 0.4 });
      Visuals.spawnAt(x, G.hitY, grade === 'good' ? 'glint' : 'pluck', deg, { vel, soft: true, scale: grade === 'perfect' ? 0.95 : 0.75 });
    }
    if (G.combo > 0 && G.combo % 25 === 0) {
      Visuals.spawnAt(x, G.hitY, 'chime', deg, { vel: 1, soft: true, scale: 1.4 });
      G.banner = { txt: `${G.combo} combo`, sub: `×${mult()} points`, born: wall(), small: true };
    }

    const sub = grade === 'perfect' ? '' : d > 0 ? 'early' : 'late';
    popText(nt.lane, grade, sub, Visuals.palette()[deg]);
  }

  function stray(lane) {
    // a key with nothing to catch: you still hear it, but the combo resets
    const mood = MOODS[curMood];
    Sound.attack('pluck', laneMidi(lane, mood), { vel: 0.35, pan: lanePan(lane), dur: 0.2 });
    if (G.combo >= 5) popText(lane, 'combo lost', '', [170, 170, 190]);
    G.combo = 0;
  }

  function miss(nt) {
    nt.state = 'miss';
    G.counts.miss++;
    G.combo = 0;
    G.lives--;
    popText(nt.lane, 'miss', '', [255, 110, 120]);
    Visuals.missAt(laneX(nt.lane), G.hitY);
    Visuals.shake(5);
    Visuals.flash([255, 40, 70], 0.3);
    Sound.drum('thud', undefined, 0.8);
    if (G.lives <= 0) gameOver();
  }

  function holdTick(nt, t) {
    const end = nt.t + nt.dur;
    const ticks = Math.floor((Math.min(t, end) - nt.t) / nt.six);
    if (ticks > nt.ticks) {
      G.score += (ticks - nt.ticks) * 15 * mult();
      nt.ticks = ticks;
      if (ticks % 2 === 0) Visuals.spawnAt(laneX(nt.lane), G.hitY, 'glint', laneDegree(nt.lane), { vel: 0.3, soft: true, scale: 0.45 });
    }
    if (t >= end) finishHold(nt);
  }

  function finishHold(nt) {
    nt.state = 'hit';
    Sound.release('lead', nt.midi);
    G.score += 100 * mult();
    G.comboPulse = 1;
    const deg = laneDegree(nt.lane);
    Visuals.spawnAt(laneX(nt.lane), G.hitY, 'chime', deg, { vel: 0.8, soft: true, scale: 0.8 });
    popText(nt.lane, 'held', '', Visuals.palette()[deg]);
  }

  function breakHold(nt, t) {
    nt.state = 'broken';
    nt.brokeAt = t;
    Sound.release('lead', nt.midi);
    G.combo = 0;
    popText(nt.lane, 'let go', '', [170, 170, 190]);
  }

  function popText(lane, txt, sub, col) {
    G.pops.push({ x: laneX(lane), y: G.hitY - 48 * Visuals.unit(), txt, sub, col: col.slice(), born: wall(), life: 0.7 });
    if (G.pops.length > 24) G.pops.shift();
  }

  // runs ~60×/s: write ahead, send sounds, judge misses
  function tick() {
    if (G.state !== 'play') return;
    const t = now();
    while (G.chunkTime < t + 3.4) writeChunk();

    const ct = ctxTime();
    while (G.events.length && G.events[0].t < ct + 0.2) {
      const e = G.events.shift();
      if (e.t >= ct - 0.03) e.fn(Math.max(e.t, ct + 0.003));
    }
    while (G.cues.length && G.cues[0].t <= t) G.cues.shift().fn();

    for (const nt of G.notes) {
      if (G.state !== 'play') break;
      if (nt.state === 'wait') {
        if (t > nt.t + WINDOW.good) miss(nt);
        else if (nt.t > t + 0.5) break;
      } else if (nt.state === 'hold') {
        holdTick(nt, t);
      }
    }
    if (G.notes.length > 80) G.notes = G.notes.filter((nt) => nt.t + nt.dur > t - 3 || nt.state === 'hold');
  }
  setInterval(tick, 15);

  // =============================================================
  //  Game flow
  // =============================================================

  function startGame() {
    Sound.start().then(() => {
      if (G.state === 'play') return;
      const raw = Tone.getContext().rawContext;
      if (raw.state !== 'running') raw.resume();
      Sound.releaseAll();

      Object.assign(G, {
        notes: [], events: [], cues: [], pops: [],
        score: 0, shownScore: 0, combo: 0, maxCombo: 0, lives: MAX_LIVES,
        counts: { perfect: 0, great: 0, good: 0, miss: 0 },
        level: 1, lastLane: Math.floor(G.n / 2), banner: null, count: null,
      });
      applyMood(MOODS[0], false);

      // a one-bar count-in: 3 · 2 · 1 · go
      const t0 = ctxTime() + 0.5;
      const six = 60 / bpmFor(1) / 4;
      ['3', '2', '1', 'go'].forEach((txt, i) => {
        const bt = t0 + i * 4 * six;
        ev(bt, (t) => Sound.drum('tick', t, i === 3 ? 0.9 : 0.5));
        cue(bt, () => (G.count = { txt, born: wall() }));
      });
      G.chunkTime = t0 + 16 * six;
      G.chunkBar = 1;
      G.levelT0 = G.chunkTime;
      G.levelLen = BARS * 16 * six;
      lastNow = 0;

      G.state = 'play';
      show(null);
      document.body.classList.add('started');
      Visuals.setIdle(false);
    });
  }

  function pause() {
    if (G.state !== 'play') return;
    G.state = 'paused';
    Tone.getContext().rawContext.suspend();
    G.held.fill(false);
    show('pause');
  }

  function resume() {
    if (G.state !== 'paused') return;
    show(null);
    Tone.getContext().rawContext.resume().then(() => {
      if (G.state === 'paused') G.state = 'play';
    });
  }

  function toMenu() {
    const raw = Sound.ready && Tone.getContext().rawContext;
    if (raw && raw.state !== 'running') raw.resume();
    G.notes.forEach((nt) => nt.state === 'hold' && Sound.release('lead', nt.midi));
    Object.assign(G, { state: 'menu', notes: [], events: [], cues: [], banner: null, count: null });
    Sound.releaseAll();
    document.body.classList.remove('started');
    Visuals.setIdle(true);
    applyMood(MOODS[0], false);
    renderModes();
    show('menu');
  }

  function gameOver() {
    G.state = 'over';
    G.events = [];
    G.cues = [];
    G.notes.forEach((nt) => {
      if (nt.state === 'hold') Sound.release('lead', nt.midi);
      if (nt.state === 'wait' || nt.state === 'hold') nt.state = 'miss'; // the rest of the song falls away, grey
    });
    Sound.releaseAll();
    const mood = moodFor(G.level);
    Sound.swell([0, 3, 5].map((i) => midiFor(ROWS[3].keys[i], mood)), []);
    Visuals.swell();

    const c = G.counts;
    const judged = c.perfect + c.great + c.good + c.miss;
    const acc = judged ? (c.perfect + c.great * 0.75 + c.good * 0.4) / judged : 0;
    const grade = acc >= 0.95 ? 'S' : acc >= 0.88 ? 'A' : acc >= 0.78 ? 'B' : acc >= 0.65 ? 'C' : 'D';
    const key = `tonefall-best-${G.mode.id}`;
    const best = +(localStorage.getItem(key) || 0);
    const isBest = G.score > best;
    if (isBest) localStorage.setItem(key, String(G.score));

    $('resMode').textContent = `${G.mode.id} · ${G.n} lanes`;
    $('resGrade').textContent = grade;
    $('resScore').textContent = G.score.toLocaleString();
    $('resBest').hidden = !isBest || G.score === 0;
    $('resLevel').textContent = G.level;
    $('resCombo').textContent = G.maxCombo;
    $('resAcc').textContent = Math.round(acc * 100) + '%';
    $('resPerfect').textContent = c.perfect;
    $('resGreat').textContent = c.great;
    $('resGood').textContent = c.good;
    $('resMiss').textContent = c.miss;

    setTimeout(() => {
      if (G.state !== 'over') return;
      show('results');
      document.body.classList.remove('started'); // tuck the HUD away behind the results
    }, 1400);
  }

  function show(id) {
    ['menu', 'pause', 'results'].forEach((o) => $(o).classList.toggle('hidden', o !== id));
  }

  // =============================================================
  //  Moods and modes
  // =============================================================

  let curMood = 0;

  function applyMood(mood, announce) {
    curMood = MOODS.indexOf(mood);
    const root = document.documentElement;
    mood.colors.forEach((c, j) => root.style.setProperty(`--c${j}`, c));
    root.style.setProperty('--bg', mood.bg.join(' '));
    Visuals.setMood(mood, announce);
    renderModeColors();
  }

  function setMode(i) {
    G.modeIdx = clamp(i, 0, MODES.length - 1);
    G.mode = MODES[G.modeIdx];
    G.n = G.mode.codes.length;
    G.laneOf = {};
    G.mode.codes.forEach((c, j) => (G.laneOf[c] = j));
    G.held = Array(G.n).fill(false);
    G.laneGlow = Array(G.n).fill(0);
    localStorage.setItem('tonefall-mode', G.mode.id);
    modeBtns.forEach((b, j) => b.classList.toggle('on', j === G.modeIdx));
  }

  const modeBtns = MODES.map((m, i) => {
    const b = document.createElement('button');
    b.className = 'mode';
    b.tabIndex = -1;
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      Sound.start();
      if (G.modeIdx === i) startGame();
      else setMode(i);
    });
    $('modes').append(b);
    return b;
  });

  function renderModes() {
    MODES.forEach((m, i) => {
      const best = +(localStorage.getItem(`tonefall-best-${m.id}`) || 0);
      const labels = m.codes.map((c) => KEYS[c].label);
      modeBtns[i].innerHTML = `
        <span class="top"><span class="name">${m.id}</span><span class="count">${m.codes.length} lanes</span></span>
        <span class="mini">${m.codes.map(() => '<i></i>').join('')}</span>
        <span class="keys">${labels.map((l) => `<kbd>${l}</kbd>`).join('')}</span>
        <span class="best">${best ? `best ${best.toLocaleString()}` : 'no score yet'}</span>`;
    });
    renderModeColors();
  }

  function renderOffset() {
    const ms = Math.round(userOffset * 1000);
    $('offset').textContent = `${ms > 0 ? '+' : ''}${ms} ms`;
  }

  function renderModeColors() {
    const mood = MOODS[curMood];
    MODES.forEach((m, i) => {
      modeBtns[i].querySelectorAll('.mini i').forEach((el, j) =>
        el.style.setProperty('--c', mood.colors[(m.first + j) % 5]));
    });
  }

  // =============================================================
  //  Drawing (runs inside the p5 sketch, so it gets the glow too)
  // =============================================================

  function layout() {
    const U = Visuals.unit();
    G.laneW = Math.min(104 * Math.max(U, 0.85), (width * 0.92) / G.n);
    G.x0 = (width - G.laneW * G.n) / 2;
    G.hitY = height - Math.max(110, height * 0.17);
    G.travel = G.hitY + 70;
  }

  const yAt = (time, lead, t) => G.hitY - ((time - t) / lead) * G.travel;

  function rrect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTile(ctx, x, y, w, h, c, dim, heat) {
    const core = dim ? [110, 110, 130] : c;
    const a = dim ? 0.16 : 0.72 + heat * 0.28;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, rgba(core, a * 0.5));
    g.addColorStop(0.5, rgba(toWhite(core, 0.2 + heat * 0.35), a));
    g.addColorStop(1, rgba(core, a * 0.5));
    ctx.fillStyle = g;
    rrect(ctx, x, y, w, h, h * 0.45);
    ctx.fill();
    if (!dim) {
      ctx.fillStyle = rgba([255, 255, 255], 0.45 + heat * 0.45);
      ctx.fillRect(x + h * 0.55, y + 2.5, w - h * 1.1, 1.3);
    }
  }

  function drawBelow() {
    if (!G.mode) return;
    layout();
    const ctx = drawingContext;
    const U = Visuals.unit();
    const pal = Visuals.palette();
    const dt = Math.min(0.05, deltaTime / 1000);
    const t = now();
    const { x0, laneW, hitY, n } = G;
    const th = Math.max(16, 22 * U); // tile height

    // the combo, huge and faint, behind everything
    G.comboPulse *= Math.exp(-dt * 6);
    if (G.state === 'play' && G.combo >= 5) {
      noStroke();
      textFont('Unbounded');
      textStyle(BOLD);
      textAlign(CENTER, CENTER);
      textSize(150 * U * (1 + G.comboPulse * 0.06));
      fill(255, 255, 255, 13 + G.comboPulse * 22);
      text(G.combo, width / 2, height * 0.36);
      textFont('Geist');
      textSize(11 * U);
      fill(255, 255, 255, 55);
      text(`C O M B O   ×${mult()}`, width / 2, height * 0.36 + 92 * U);
    }

    // lanes
    for (let i = 0; i < n; i++) {
      const c = pal[laneDegree(i)];
      const x = x0 + i * laneW;
      G.laneGlow[i] = G.held[i] ? 1 : G.laneGlow[i] * Math.exp(-dt * 8);
      const gl = G.laneGlow[i];

      let g = ctx.createLinearGradient(0, 0, 0, hitY);
      g.addColorStop(0, rgba(c, 0));
      g.addColorStop(1, rgba(c, 0.05 + gl * 0.1));
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, 0, laneW - 2, hitY);

      if (gl > 0.01) {
        const bh = 320 * U;
        g = ctx.createLinearGradient(0, hitY - bh, 0, hitY);
        g.addColorStop(0, rgba(c, 0));
        g.addColorStop(1, rgba(c, 0.34 * gl));
        ctx.fillStyle = g;
        ctx.fillRect(x + 4, hitY - bh, laneW - 8, bh);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, 0, 1, hitY + th);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0 + n * laneW, 0, 1, hitY + th);

    // the line
    const lg = ctx.createLinearGradient(x0 - 30, 0, x0 + n * laneW + 30, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x0 - 30, hitY - 1, n * laneW + 60, 2);

    // targets + key names
    noStroke();
    textFont('Geist');
    textStyle(BOLD);
    textAlign(CENTER, CENTER);
    textSize(Math.max(11, 13 * U));
    for (let i = 0; i < n; i++) {
      const c = pal[laneDegree(i)];
      const gl = G.laneGlow[i];
      const x = x0 + i * laneW + 8;
      ctx.strokeStyle = rgba(toWhite(c, gl * 0.5), 0.3 + gl * 0.6);
      ctx.lineWidth = 1.5;
      rrect(ctx, x, hitY - th / 2, laneW - 16, th, th * 0.45);
      ctx.stroke();
      if (gl > 0.02) {
        ctx.fillStyle = rgba(c, 0.35 * gl);
        ctx.fill();
      }
      fill(255, 255, 255, 110 + gl * 145);
      text(KEYS[G.mode.codes[i]].label, laneX(i), hitY + th / 2 + 22 * U);
    }

    // falling notes
    for (const nt of G.notes) {
      if (nt.state === 'hit') continue;
      const c = pal[laneDegree(nt.lane)];
      let y = yAt(nt.t, nt.lead, t);
      const yEnd = nt.dur ? yAt(nt.t + nt.dur, nt.lead, t) : y;
      if (y < -th * 2) break; // the rest are still above the screen
      if (yEnd > height + th) continue; // gone past the bottom
      const x = x0 + nt.lane * laneW + 8;
      const w = laneW - 16;
      const dim = nt.state === 'miss' || nt.state === 'broken';
      const heat = nt.state === 'wait' ? clamp(1 - (nt.t - t) / 0.45, 0, 1) : 0;
      if (nt.state === 'hold') y = hitY;

      if (nt.dur) {
        const bw = Math.max(8, w * 0.3);
        const top = yEnd;
        const bottom = y;
        if (bottom > top) {
          const g = ctx.createLinearGradient(0, top, 0, bottom);
          g.addColorStop(0, rgba(dim ? [110, 110, 130] : c, dim ? 0.05 : 0.12));
          g.addColorStop(1, rgba(dim ? [110, 110, 130] : c, dim ? 0.1 : nt.state === 'hold' ? 0.75 : 0.4));
          ctx.fillStyle = g;
          rrect(ctx, x + (w - bw) / 2, top, bw, bottom - top, bw / 2);
          ctx.fill();
          if (!dim) { // a bright core thread
            ctx.fillStyle = rgba(toWhite(c, 0.5), nt.state === 'hold' ? 0.8 : 0.35);
            ctx.fillRect(x + w / 2 - 0.75, top + bw / 2, 1.5, Math.max(0, bottom - top - bw / 2));
          }
        }
      }

      if (nt.state === 'hold') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 30);
        drawTile(ctx, x - 2, hitY - th / 2 - 2, w + 4, th + 4, c, false, 0.6 + pulse * 0.4);
      } else {
        drawTile(ctx, x, y - th / 2, w, th, c, dim, heat);
      }
    }
  }

  function drawAbove() {
    if (!G.mode) return;
    const U = Visuals.unit();
    noStroke();

    // grades popping up over the line
    textAlign(CENTER, BASELINE);
    const w = wall();
    for (const p of G.pops) {
      const k = (w - p.born) / p.life;
      if (k >= 1) continue;
      const s = k < 0.12 ? 0.75 + (k / 0.12) * 0.35 : 1.1 - Math.min(0.1, (k - 0.12) * 0.4);
      const a = Math.pow(1 - k, 1.3);
      const y = p.y - k * 24 * U;
      textFont('Unbounded');
      textStyle(BOLD);
      textSize(15 * U * s);
      fill(p.col[0], p.col[1], p.col[2], 255 * a);
      text(p.txt.toUpperCase(), p.x, y);
      if (p.sub) {
        textFont('Geist');
        textStyle(NORMAL);
        textSize(10 * U);
        fill(255, 255, 255, 150 * a);
        text(p.sub.toUpperCase(), p.x, y + 15 * U);
      }
    }
    G.pops = G.pops.filter((p) => w - p.born < p.life);

    // count-in
    if (G.count) {
      const k = (w - G.count.born) / 0.55;
      if (k >= 1) G.count = null;
      else {
        textFont('Unbounded');
        textStyle(BOLD);
        textAlign(CENTER, CENTER);
        textSize(130 * U * (1.25 - 0.25 * Math.min(1, k * 3)));
        const c = Visuals.palette()[0];
        fill(c[0], c[1], c[2], 255 * (1 - k));
        text(G.count.txt, width / 2, height * 0.38);
      }
    }

    // level / combo banner
    if (G.banner) {
      const b = G.banner;
      const life = b.small ? 1.3 : 2.2;
      const k = (w - b.born) / life;
      if (k >= 1) G.banner = null;
      else {
        const a = k < 0.12 ? k / 0.12 : Math.pow(1 - (k - 0.12) / 0.88, 1.5);
        const y = height * (b.small ? 0.2 : 0.24);
        textAlign(CENTER, CENTER);
        textFont('Unbounded');
        textStyle(BOLD);
        textSize((b.small ? 30 : 58) * U * (1 + (1 - a) * 0.05));
        const c = Visuals.palette()[2];
        fill(c[0], c[1], c[2], 255 * a);
        text(b.txt.toUpperCase(), width / 2, y);
        textFont('Geist');
        textStyle(NORMAL);
        textSize(12 * U);
        fill(255, 255, 255, 170 * a);
        text(b.sub, width / 2, y + (b.small ? 30 : 48) * U);
      }
    }
    textFont('Geist');

    updateHud();
  }

  // ---------- the HTML HUD ----------

  const scoreEl = $('score');
  const multEl = $('mult');
  const livesEl = $('lives');
  const infoEl = $('levelInfo');
  const progEl = $('levelProg');
  const hudCache = {};

  function setText(el, key, val) {
    if (hudCache[key] !== val) {
      hudCache[key] = val;
      el.textContent = val;
    }
  }

  function updateHud() {
    G.shownScore += (G.score - G.shownScore) * 0.25;
    if (Math.abs(G.score - G.shownScore) < 1) G.shownScore = G.score;
    setText(scoreEl, 'score', Math.round(G.shownScore).toLocaleString());
    const m = mult();
    setText(multEl, 'mult', `×${m}`);
    multEl.classList.toggle('hot', m >= 4);
    const lifeKey = `${G.lives}`;
    if (hudCache.lives !== lifeKey) {
      hudCache.lives = lifeKey;
      livesEl.innerHTML = Array.from({ length: MAX_LIVES }, (_, i) => `<i class="${i < G.lives ? '' : 'gone'}"></i>`).join('');
    }
    setText(infoEl, 'info', `level ${G.level} · ${bpmFor(G.level)} bpm · ${moodFor(G.level).id}`);
    if (G.state === 'play') {
      const frac = clamp((now() - G.levelT0) / G.levelLen, 0, 1);
      progEl.style.width = (frac * 100).toFixed(2) + '%';
    }
  }

  // =============================================================
  //  Input
  // =============================================================

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.code;
    if (code in G.laneOf) {
      e.preventDefault();
      if (!e.repeat) pressLane(G.laneOf[code]);
      return;
    }
    if (code !== 'Escape') Sound.start(); // any key unlocks audio

    switch (code) {
      case 'Space':
      case 'Enter':
      case 'NumpadEnter':
        e.preventDefault();
        if (e.repeat) break;
        if (G.state === 'menu' || G.state === 'over') startGame();
        else if (G.state === 'paused') resume();
        break;
      case 'Escape':
        if (G.state === 'play') pause();
        else if (G.state === 'paused') resume();
        else if (G.state === 'over') toMenu();
        break;
      case 'KeyQ':
        if (G.state === 'paused') toMenu();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        if (G.state === 'menu') setMode(G.modeIdx + (code === 'ArrowRight' ? 1 : -1));
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        if (G.state === 'menu') setMode(+code.slice(-1) - 1);
        break;
      case 'Minus':
      case 'Equal':
        if (G.state === 'menu') {
          userOffset = clamp(userOffset + (code === 'Equal' ? 0.01 : -0.01), -0.1, 0.4);
          userOffset = Math.round(userOffset * 1000) / 1000;
          localStorage.setItem('tonefall-offset', String(userOffset));
          renderOffset();
        }
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code in G.laneOf) releaseLane(G.laneOf[e.code]);
  });

  window.addEventListener('blur', () => {
    if (G.state === 'play') pause();
    G.held.forEach((h, i) => h && releaseLane(i));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'play') pause();
  });

  // touch / mouse: tap a lane
  const pointerLane = {};
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    Sound.start();
    if (e.clientX < G.x0 || e.clientX > G.x0 + G.n * G.laneW) return;
    e.preventDefault();
    const lane = clamp(Math.floor((e.clientX - G.x0) / G.laneW), 0, G.n - 1);
    pointerLane[e.pointerId] = lane;
    pressLane(lane);
  });
  const lift = (e) => {
    Sound.start();
    const lane = pointerLane[e.pointerId];
    if (lane != null) {
      delete pointerLane[e.pointerId];
      releaseLane(lane);
    }
  };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);

  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', startGame);
  [$('startBtn'), $('againBtn')].forEach((b) => b.addEventListener('pointerdown', (e) => e.preventDefault()));

  // =============================================================
  //  Go
  // =============================================================

  const saved = MODES.findIndex((m) => m.id === localStorage.getItem('tonefall-mode'));
  setMode(saved >= 0 ? saved : 1);
  renderModes();
  renderOffset();
  applyMood(MOODS[0], false);
  Visuals.setLayers(drawBelow, drawAbove);
  Visuals.setScope(false);

  window.tonefall = { G, now }; // for poking at it from the console
})();
