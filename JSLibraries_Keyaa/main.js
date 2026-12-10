// =============================================================
//  main.js — wiring: keys and pointer in, sound and picture out
//
//  keys.js   what each key means (row, scale degree, note)
//  sound.js  Tone.js synths            → Sound.*
//  sketch.js p5.js visuals             → Visuals.*
//  main.js   this file: input, moods, the on-screen keyboard
//
//  Controls
//    letters / numbers / punctuation   play (hold to sustain)
//    space                             swell
//    ← →                               change mood (scale + colors)
//    enter                             drift: let it play itself
//    esc                               hide / show the interface
//    click / tap / drag                play the nearest key
// =============================================================

(() => {
  const body = document.body;
  const root = document.documentElement;

  let moodIndex = 0;
  let mood = MOODS[0];
  let started = false;
  let uiHidden = false;
  const held = {}; // code → midi note it's sounding

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---------------------------------------------------------------
  //  Build the mood picker and the on-screen keyboard
  // ---------------------------------------------------------------

  const moodsEl = document.getElementById('moods');
  const moodBtns = MOODS.map((m, i) => {
    const b = document.createElement('button');
    b.className = 'mood';
    b.tabIndex = -1;
    b.innerHTML = `<span class="swatch">${m.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${m.id}`;
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      begin();
      setMood(i, true);
    });
    moodsEl.append(b);
    return b;
  });

  const kb = document.getElementById('keyboard');
  const caps = {};

  ROWS.forEach((row) => {
    const r = document.createElement('div');
    r.className = 'krow';
    r.style.setProperty('--indent', (row.x0 - 1).toFixed(2));
    r.innerHTML = `<span class="tag">${row.id}</span>`;
    row.keys.forEach((k) => {
      const cap = document.createElement('button');
      cap.className = 'cap';
      cap.tabIndex = -1;
      cap.dataset.code = k.code;
      cap.innerHTML = `<b>${k.label}</b><i></i>`;
      caps[k.code] = cap;
      r.append(cap);
    });
    kb.append(r);
  });

  {
    const r = document.createElement('div');
    r.className = 'krow';
    r.style.setProperty('--indent', '2.75');
    r.innerHTML = '<span class="tag">swell</span>';
    const cap = document.createElement('button');
    cap.className = 'cap space';
    cap.tabIndex = -1;
    cap.dataset.code = 'Space';
    cap.innerHTML = '<b>space</b>';
    caps.Space = cap;
    r.append(cap);
    kb.append(r);
  }

  const driftBtn = document.getElementById('driftBtn');
  const hideBtn = document.getElementById('hideBtn');
  [driftBtn, hideBtn].forEach((b) => b.addEventListener('pointerdown', (e) => e.preventDefault()));
  driftBtn.addEventListener('click', toggleDrift);
  hideBtn.addEventListener('click', toggleUi);

  // ---------------------------------------------------------------
  //  Moods
  // ---------------------------------------------------------------

  function setMood(i, announce) {
    moodIndex = (i + MOODS.length) % MOODS.length;
    mood = MOODS[moodIndex];

    mood.colors.forEach((c, j) => root.style.setProperty(`--c${j}`, c));
    root.style.setProperty('--bg', mood.bg.join(' '));

    KEY_LIST.forEach((k) => {
      const cap = caps[k.code];
      cap.style.setProperty('--c', mood.colors[k.degree]);
      cap.querySelector('i').textContent = noteName(midiFor(k, mood), mood);
    });

    moodBtns.forEach((b, j) => b.classList.toggle('on', j === moodIndex));
    document.getElementById('rootName').textContent = ROOT_NAMES[mood.root];
    document.getElementById('scaleName').textContent = mood.scale;
    history.replaceState(null, '', '#' + mood.id);

    Visuals.setMood(mood, announce);
  }

  // ---------------------------------------------------------------
  //  Playing
  // ---------------------------------------------------------------

  function begin() {
    Sound.start(); // safe to call on every gesture; the browser needs one to allow audio
    if (started) return;
    started = true;
    body.classList.add('started');
    Visuals.start();
  }

  function panOf(k) {
    return (Visuals.slotOf(k).x / window.innerWidth) * 2 - 1;
  }

  function press(code) {
    const k = KEYS[code];
    if (!k || held[code] != null) return;
    begin();
    const midi = midiFor(k, mood);
    const vel = rand(0.62, 0.92);
    const pan = panOf(k);
    held[code] = midi;

    Sound.start().then(() => {
      // if it was already let go before the audio woke up, play a short one
      if (held[code] === midi) Sound.attack(k.row, midi, { vel, pan });
      else Sound.attack(k.row, midi, { vel, pan, dur: 0.25 });
    });

    Visuals.key(k, { vel, name: noteName(midi, mood) });
    Visuals.hold(code, true);
    caps[code].classList.add('on');
  }

  function release(code) {
    const midi = held[code];
    if (midi == null) return;
    delete held[code];
    Sound.release(KEYS[code].row, midi);
    Visuals.hold(code, false);
    caps[code].classList.remove('on');
  }

  function releaseEverything() {
    Object.keys(held).forEach(release);
    Sound.releaseAll();
    Visuals.releaseAll();
  }

  function flashCap(code, ms = 180) {
    const cap = caps[code];
    cap.classList.add('on');
    setTimeout(() => {
      if (held[code] == null) cap.classList.remove('on');
    }, ms);
  }

  function swell() {
    begin();
    const deep = ROWS[3].keys;
    const chime = ROWS[1].keys;
    const chord = [0, 3, 5, 7].map((i) => midiFor(deep[i], mood)); // root, fifth, octave, and the 3rd note up top
    const bells = [2, 5, 8].map((i) => midiFor(chime[i], mood));
    Sound.start().then(() => Sound.swell(chord, bells));
    Visuals.swell();
    flashCap('Space', 260);
  }

  // ---------------------------------------------------------------
  //  Drift: a slow random walk around the keyboard, in time
  // ---------------------------------------------------------------

  let walk = 4; // where the pluck melody is, along the A row

  function autoNote(code, time, dur, vel = rand(0.45, 0.75)) {
    const k = KEYS[code];
    const midi = midiFor(k, mood);
    Sound.attack(k.row, midi, { vel, pan: panOf(k), time, dur });
    const name = noteName(midi, mood);
    Sound.atTime(() => {
      Visuals.key(k, { vel, name });
      flashCap(code);
    }, time);
  }

  function driftStep(time, step) {
    const beat = step % 8; // eighth notes in a bar
    const bar = Math.floor(step / 8);
    const deep = ROWS[3].keys, pluck = ROWS[2].keys, chime = ROWS[1].keys, glint = ROWS[0].keys;

    if (beat === 0 && bar % 2 === 0) {
      autoNote(deep[pick([0, 0, 3, 2, 5])].code, time, '1m', 0.6);
    }
    if (Math.random() < (beat % 2 === 0 ? 0.7 : 0.35)) {
      walk = Math.max(0, Math.min(pluck.length - 1, walk + pick([-2, -1, -1, 1, 1, 2])));
      autoNote(pluck[walk].code, time, '8n');
    }
    if (beat === 4 && Math.random() < 0.5) {
      autoNote(chime[Math.min(chime.length - 1, walk + pick([0, 2, 5]))].code, time, '4n', 0.5);
    }
    if (Math.random() < 0.06) {
      autoNote(pick(glint).code, time, '16n', 0.4);
    }
  }

  function toggleDrift() {
    begin();
    Sound.start().then(() => {
      const on = !Sound.drifting;
      Sound.setDrift(on, driftStep);
      driftBtn.setAttribute('aria-pressed', String(on));
    });
  }

  function toggleUi() {
    uiHidden = !uiHidden;
    body.classList.toggle('hide-ui', uiHidden);
    Visuals.setUiHidden(uiHidden);
  }

  // ---------------------------------------------------------------
  //  Keyboard
  // ---------------------------------------------------------------

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; // leave browser shortcuts alone
    const code = e.code;

    if (KEYS[code]) {
      e.preventDefault();
      if (!e.repeat) press(code);
      return;
    }

    switch (code) {
      case 'Space':
        e.preventDefault();
        if (!e.repeat) swell();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        begin();
        setMood(moodIndex + (code === 'ArrowRight' ? 1 : -1), true);
        break;
      case 'Enter':
      case 'NumpadEnter':
        e.preventDefault();
        if (!e.repeat) toggleDrift();
        break;
      case 'Escape':
        if (started) toggleUi();
        break;
      default:
        if (!started && !e.repeat && !code.startsWith('F')) begin();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (KEYS[e.code]) release(e.code);
  });

  // switching tabs/windows would otherwise leave notes stuck on
  window.addEventListener('blur', releaseEverything);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseEverything();
  });

  // ---------------------------------------------------------------
  //  Pointer: click, tap or drag to strum (on the screen or the keycaps)
  // ---------------------------------------------------------------

  let pointerDown = false;
  let pointerKey = null;

  function strumTo(code) {
    if (code === pointerKey) return;
    if (pointerKey) release(pointerKey);
    pointerKey = code;
    press(code);
  }

  function pointerAt(e) {
    const cap = e.target.closest && e.target.closest('.cap');
    if (cap) {
      if (cap.dataset.code === 'Space') {
        if (pointerKey !== 'Space') {
          if (pointerKey) release(pointerKey);
          pointerKey = 'Space';
          swell();
        }
      } else {
        strumTo(cap.dataset.code);
      }
      return;
    }
    if (e.target.closest && e.target.closest('#top, #credit')) return;
    const k = Visuals.nearestKey(e.clientX, e.clientY);
    if (k) strumTo(k.code);
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#top, a')) return;
    if (e.button > 0) return;
    e.preventDefault();
    if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) {
      e.target.releasePointerCapture(e.pointerId); // so a touch-drag can slide onto other keys
    }
    begin();
    pointerDown = true;
    pointerAt(e);
  });

  window.addEventListener('pointermove', (e) => {
    if (pointerDown) pointerAt(e);
  });

  const lift = () => {
    Sound.start(); // on phones, the lift is what unlocks audio
    pointerDown = false;
    if (pointerKey && pointerKey !== 'Space') release(pointerKey);
    pointerKey = null;
  };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);

  // ---------------------------------------------------------------
  //  Go
  // ---------------------------------------------------------------

  const fromHash = MOODS.findIndex((m) => '#' + m.id === location.hash);
  setMood(fromHash >= 0 ? fromHash : 0, false);
})();
