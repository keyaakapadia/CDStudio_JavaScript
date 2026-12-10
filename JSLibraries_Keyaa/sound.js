// =============================================================
//  sound.js — the synths (Tone.js)
//
//  Four instruments, one per keyboard row, all feeding the same
//  little studio chain so everything sits in one shared room:
//
//    glint ┐
//    chime ├─ panner ─ bus ─ ping-pong delay ─┐
//    pluck ┘                                  ├─ reverb ─ compressor ─ limiter ─ speakers
//    deep ── filter ─ panner ─────────────────┘                          └─ meter + waveform
//                                                                           (feed the visuals)
//
//  Browsers only let audio start after a click or key press, so
//  nothing is built until Sound.start() is called from one.
// =============================================================

const Sound = (() => {
  let ready = false;
  let starting = null;

  const synth = {};
  const panner = {};
  const drums = {};
  let whoosh, whooshFilter, meter, scope;

  // drift (autoplay) state
  let loop = null;
  let driftOn = false;
  let onDriftStep = null;

  const transport = () => (Tone.getTransport ? Tone.getTransport() : Tone.Transport);
  const draw = () => (Tone.getDraw ? Tone.getDraw() : Tone.Draw);
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  function build() {
    // ---- the room ----
    const limiter = new Tone.Limiter(-1).toDestination();
    const comp = new Tone.Compressor({ threshold: -16, ratio: 3, attack: 0.008, release: 0.3 }).connect(limiter);
    const makeup = new Tone.Gain(Tone.dbToGain(17)).connect(comp); // the wet/dry mixes eat a lot of level
    const reverb = new Tone.Reverb({ decay: 6.5, preDelay: 0.03, wet: 0.4 }).connect(makeup);
    const delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.34, wet: 0.24 }).connect(reverb);
    const bus = new Tone.Gain(1).connect(delay);

    meter = new Tone.Meter({ normalRange: true, smoothing: 0.82 });
    scope = new Tone.Waveform(256);
    limiter.connect(meter);
    limiter.connect(scope);

    // ---- glint: tiny, bright FM bells ----
    synth.glint = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 3.01,
      modulationIndex: 12,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.8, sustain: 0, release: 0.9 },
      modulation: { type: 'sine' },
      modulationEnvelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.2 },
      volume: -17,
    });

    // ---- chime: rounder, glassy FM bells with a long tail ----
    synth.chime = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 3.2,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 2.2, sustain: 0, release: 1.8 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.003, decay: 0.7, sustain: 0.05, release: 0.8 },
      volume: -13,
    });

    // ---- pluck: a sawtooth with a snappy filter, like a soft harp/synth ----
    synth.pluck = new Tone.PolySynth(Tone.MonoSynth, {
      oscillator: { type: 'fatsawtooth', count: 2, spread: 16 },
      filter: { type: 'lowpass', Q: 2.5, rolloff: -24 },
      envelope: { attack: 0.002, decay: 0.55, sustain: 0, release: 0.6 },
      filterEnvelope: { attack: 0.001, decay: 0.24, sustain: 0.04, release: 0.5, baseFrequency: 200, octaves: 4.2 },
      volume: -17,
    });

    // ---- deep: warm detuned pad-bass that holds while the key is down ----
    synth.deep = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 24 },
      envelope: { attack: 0.04, decay: 0.7, sustain: 0.5, release: 2.4 },
      volume: -19,
    });
    const deepFilter = new Tone.Filter({ type: 'lowpass', frequency: 950, Q: 0.8, rolloff: -24 });

    // ---- lead: a sustained voice for the game's long notes ----
    synth.lead = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fattriangle', count: 3, spread: 18 },
      envelope: { attack: 0.012, decay: 0.4, sustain: 0.6, release: 0.7 },
      volume: -12,
    });

    // keep the polyphony sane if someone mashes the whole keyboard
    Object.values(synth).forEach((s) => (s.maxPolyphony = 24));

    for (const id of ['glint', 'chime', 'pluck', 'lead']) {
      panner[id] = new Tone.Panner(0).connect(bus);
      synth[id].connect(panner[id]);
    }
    panner.deep = new Tone.Panner(0).connect(reverb);
    synth.deep.chain(deepFilter, panner.deep);

    // ---- swell: a breath of filtered noise under the space-bar chord ----
    whooshFilter = new Tone.Filter({ type: 'lowpass', frequency: 300, Q: 1.5 }).connect(reverb);
    whoosh = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.5, decay: 0.9, sustain: 0, release: 0.8 },
      volume: -24,
    }).connect(whooshFilter);

    // ---- a small drum kit for the game (kept dry, out of the reverb) ----
    const drumBus = new Tone.Gain(1).connect(makeup);
    drums.kick = new Tone.MembraneSynth({
      pitchDecay: 0.035, octaves: 6,
      envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.1 },
      volume: -19,
    }).connect(drumBus);
    drums.thud = new Tone.MembraneSynth({ // the "miss" sound
      pitchDecay: 0.08, octaves: 3,
      envelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.1 },
      volume: -17,
    }).connect(drumBus);
    const hatFilter = new Tone.Filter({ type: 'highpass', frequency: 7000 }).connect(drumBus);
    drums.hat = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 },
      volume: -31,
    }).connect(hatFilter);
    const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1500, Q: 0.9 }).connect(reverb);
    drums.clap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.05 },
      volume: -23,
    }).connect(clapFilter);
  }

  // Called from every key press / click until the audio is running.
  // (Tone.start() is asked again each time: a touch only unlocks audio on
  // the lift, and Esc never does, so the first ask might not count.)
  function start() {
    if (ready) return Promise.resolve();
    const resumed = Tone.start();
    if (!starting) {
      starting = resumed.then(() => {
        Tone.getContext().lookAhead = 0.05; // only matters for drift; live notes use Tone.immediate()
        build();
        ready = true;
      });
    }
    return starting;
  }

  // pan: -1 (left of the keyboard) … 1 (right)
  function attack(row, midi, { vel = 0.8, pan = 0, time, dur } = {}) {
    if (!ready) return;
    const t = time ?? Tone.immediate();
    const width = row === 'deep' ? 0.35 : 0.8; // keep the bass near the middle
    panner[row].pan.setValueAtTime(pan * width, t);
    if (dur) synth[row].triggerAttackRelease(hz(midi), dur, t, vel);
    else synth[row].triggerAttack(hz(midi), t, vel);
  }

  function release(row, midi) {
    if (!ready) return;
    synth[row].triggerRelease(hz(midi), Tone.immediate());
  }

  function releaseAll() {
    if (!ready) return;
    Object.values(synth).forEach((s) => s.releaseAll());
  }

  // space bar: an open chord on the pad, two bells on top, and a breath of noise
  function swell(midis, bells) {
    if (!ready) return;
    const t = Tone.immediate();
    panner.deep.pan.setValueAtTime(0, t);
    panner.chime.pan.setValueAtTime(0, t);
    synth.deep.triggerAttackRelease(midis.map(hz), 2.6, t, 0.7);
    bells.forEach((m, i) => synth.chime.triggerAttackRelease(hz(m), 2, t + 0.06 + i * 0.09, 0.45));
    whooshFilter.frequency.cancelScheduledValues(t);
    whooshFilter.frequency.setValueAtTime(250, t);
    whooshFilter.frequency.exponentialRampToValueAtTime(5200, t + 0.6);
    whooshFilter.frequency.exponentialRampToValueAtTime(400, t + 2.2);
    whoosh.triggerAttackRelease(1.2, t);
  }

  // kind: 'kick' | 'hat' | 'clap' | 'tick' | 'thud'
  function drum(kind, time, vel = 1) {
    if (!ready) return;
    const t = time ?? Tone.immediate();
    if (kind === 'kick') drums.kick.triggerAttackRelease('C1', 0.2, t, vel);
    else if (kind === 'thud') drums.thud.triggerAttackRelease('G1', 0.15, t, vel);
    else if (kind === 'hat') drums.hat.triggerAttackRelease(0.03, t, vel);
    else if (kind === 'tick') drums.hat.triggerAttackRelease(0.06, t, Math.min(1, vel * 2.5));
    else if (kind === 'clap') drums.clap.triggerAttackRelease(0.1, t, vel);
  }

  // ---- drift: the keyboard plays itself, gently ----
  function setDrift(on, stepFn) {
    if (stepFn) onDriftStep = stepFn;
    if (!ready) return;
    const T = transport();
    if (!loop) {
      let step = 0;
      loop = new Tone.Loop((time) => onDriftStep && onDriftStep(time, step++), '8n');
      T.bpm.value = 84;
    }
    driftOn = on;
    if (on) {
      loop.start(0);
      if (T.state !== 'started') T.start('+0.05');
    } else {
      loop.stop();
      T.stop();
    }
  }

  // run a function at the moment a scheduled note is heard (for visuals)
  function atTime(fn, time) {
    draw().schedule(fn, time);
  }

  // 0..1 loudness, for making the picture breathe
  function level() {
    if (!ready) return 0;
    const v = meter.getValue();
    return Math.min(1, (Array.isArray(v) ? v[0] : v) * 2.5);
  }

  function waveform() {
    return ready ? scope.getValue() : null;
  }

  return {
    start, attack, release, releaseAll, swell, drum, setDrift, atTime, level, waveform,
    get ready() { return ready; },
    get drifting() { return driftOn; },
  };
})();
