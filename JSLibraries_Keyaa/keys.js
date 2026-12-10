// =============================================================
//  keys.js — the map from the laptop keyboard to notes
//
//  The keyboard is read by PHYSICAL position (event.code), so
//  it works on any layout and Shift/Caps don't change anything.
//
//  Four rows, four instruments, low at the bottom:
//      1 2 3 4 5 6 7 8 9 0 - =    glint   (tiny bells)
//      Q W E R T Y U I O P [ ]    chime   (glass FM bells)
//      A S D F G H J K L ; '      pluck   (soft synth plucks)
//      Z X C V B N M , . /        deep    (warm bass pad)
//      ──────── space ────────    swell   (a chord + a wave)
//
//  Every row walks up a 5-note (pentatonic) scale, so the 6th
//  key of a row is the 1st note an octave higher. There are no
//  "wrong" notes in a pentatonic scale: any two keys, any
//  order, at any time, sound good together.
// =============================================================

// Each mood is a scale (5 steps above the root, in semitones)
// and a palette (one color per scale degree, so the same note
// is always the same color in every octave and every row).
const MOODS = [
  {
    id: 'sunrise',
    scale: 'major pentatonic',
    root: 0, // C
    steps: [0, 2, 4, 7, 9],
    bg: [13, 8, 18],
    colors: ['#ff4f79', '#ff9a3c', '#ffd447', '#45e0a5', '#4bb8ff'],
  },
  {
    id: 'midnight',
    scale: 'minor pentatonic',
    root: 2, // D
    steps: [0, 3, 5, 7, 10],
    bg: [5, 6, 16],
    colors: ['#7c5cff', '#3d8bff', '#38e1ff', '#9dffcf', '#ff4fd8'],
  },
  {
    id: 'mist',
    scale: 'suspended pentatonic',
    root: -2, // B♭
    steps: [0, 2, 5, 7, 10],
    flats: true,
    bg: [7, 11, 16],
    colors: ['#3fd6c6', '#7f9cff', '#c08bff', '#6ee7a8', '#ffd27a'],
  },
  {
    id: 'ember',
    scale: 'hirajōshi',
    root: 4, // E
    steps: [0, 2, 3, 7, 8],
    bg: [16, 7, 6],
    colors: ['#ff3d2e', '#ff8a3d', '#ffc94d', '#fff1d6', '#d94dff'],
  },
];

// x0 is where the row's first key sits on a real keyboard, in
// key-widths (the stagger), so the screen layout matches your hands.
const ROWS = [
  {
    id: 'glint', octave: 5, x0: 1.0, y: 0,
    codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6',
            'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'],
    labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  },
  {
    id: 'chime', octave: 4, x0: 1.5, y: 1,
    codes: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY',
            'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
    labels: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']'],
  },
  {
    id: 'pluck', octave: 3, x0: 1.75, y: 2,
    codes: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH',
            'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
    labels: ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'"],
  },
  {
    id: 'deep', octave: 2, x0: 2.25, y: 3,
    codes: ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN',
            'KeyM', 'Comma', 'Period', 'Slash'],
    labels: ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/'],
  },
];

// Flatten into one lookup: KEYS['KeyQ'] → { row, index, degree, … }
const KEYS = {};
const KEY_LIST = [];
ROWS.forEach((row) => {
  row.keys = row.codes.map((code, index) => {
    const k = {
      code,
      label: row.labels[index],
      row: row.id,
      index,
      degree: index % 5, // which of the 5 scale notes
      octaveUp: Math.floor(index / 5), // 0, 1 or 2 octaves above the row's base
      kx: row.x0 + index, // position on the physical keyboard
      ky: row.y,
    };
    KEYS[code] = k;
    KEY_LIST.push(k);
    return k;
  });
});

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const ROOT_NAMES = { '-2': 'B♭', 0: 'C', 2: 'D', 4: 'E' };

// The MIDI note a key plays in a given mood.
function midiFor(k, mood) {
  const base = 12 * (ROWS.find((r) => r.id === k.row).octave + 1); // C of that octave
  return base + mood.root + mood.steps[k.degree] + 12 * k.octaveUp;
}

function noteName(midi, mood) {
  const names = mood && mood.flats ? FLATS : SHARPS;
  return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
