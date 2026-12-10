# tonepool: a keyboard you can't play wrong

Keyaa Kapadia · CDStudio JavaScript · Project 5: JS Libraries

Every key on a laptop keyboard is a note. Pressing one plays a synth and
drops a ripple of light where that key sits on the keyboard. All the notes
are locked to a **pentatonic scale** (5 notes per octave, no half-step
clashes), so any keys in any order sound like music. You don't need any
musical skill.

## Libraries

| library | what it does here |
| --- | --- |
| [**Tone.js**](https://tonejs.github.io/) 15 | the sound: four polyphonic synths, a ping-pong delay, reverb, compressor and limiter, the "drift" autoplay clock, and a meter + waveform that feed the visuals |
| [**p5.js**](https://p5js.org/) 1.11 | the picture: the draw loop, the dot field, every ripple and shape, additive blending |

Both load from jsDelivr, and the fonts (Unbounded + Geist, both sans) come
from Google Fonts.

## How it maps

The screen is laid out like the keyboard: number row at the top, Z row at
the bottom, left is left. The sound pans the same way.

| row | instrument | sound | shape |
| --- | --- | --- | --- |
| `1` … `=` | **glint** | tiny bright FM bells | sparks with tails + a lens flare |
| `Q` … `]` | **chime** | glassy FM bells, long tail | two nested polygons spinning opposite ways (3–7 sides) |
| `A` … `'` | **pluck** | sawtooth through a snappy filter | a crisp ring + a starburst of ticks |
| `Z` … `/` | **deep** | warm detuned pad-bass that holds while the key is down | a soft bloom + slow heavy rings, small screen shake |
| `space` | **swell** | an open chord, bells on top, a breath of noise | a shockwave from the middle, a mandala, a flash |

- **color** = which of the 5 scale notes it is. The same note is always the
  same color, in every octave and every row.
- **size** = how hard it "hit." Velocity is a little random, like a real player.
- Each row climbs 2+ octaves, so the 6th key of a row is the 1st note again,
  an octave up.
- **Hold** a key and it keeps sending out quieter rings while the note rings.

Behind everything is a field of dots, like the surface of a pond. Every ring
is also a wave in that surface: dots bunch up along the crest and take on its
color as it passes. Your cursor pushes them too.

## Moods

`←` `→` (or the buttons at the top) switch the scale and the palette together.
All four are pentatonic, so they all stay "unbreakable":

| mood | scale | notes |
| --- | --- | --- |
| sunrise | C major pentatonic | C D E G A |
| midnight | D minor pentatonic | D F G A C |
| mist | B♭ suspended pentatonic | B♭ C E♭ F A♭ |
| ember | E hirajōshi | E F♯ G B C |

The URL remembers the mood (`index.html#midnight`).

## Controls

- **letters / numbers / punctuation**: play (hold to sustain)
- **space**: swell
- **← →**: change mood
- **enter**: *drift*: the keyboard plays itself, a slow random walk in time
  (good for leaving it running during a crit)
- **esc**: hide the interface for a clean screen
- **click, tap or drag** anywhere: plays the nearest key, so dragging across
  the screen strums. The on-screen keyboard works the same way.

Keys are read by physical position (`event.code`), so it works on any
keyboard layout and Shift/Caps Lock don't change anything.

## tonefall: the game version (`game.html`)

A falling-notes rhythm game built on the same synths and visuals. Notes fall
down the lanes; hit each lane's key as its note crosses the line. **Every hit
plays the melody note**, so you're the one playing the song. Miss and that
note goes silent and you lose a life.

- **Modes:** easy (4 lanes: `D F J K`), normal (6: `S D F J K L`), hard
  (8: `A S D F J K L ;`). Pick with `←` `→` on the menu, then `space`. You can
  try the keys on the menu before starting.
- **Judging:** within 50 ms of the beat is *perfect*, 95 ms *great*, 145 ms
  *good*. Pops show *early* / *late* so you can adjust.
- **Long notes:** hold the key until the tail passes. Letting go early
  breaks your combo.
- **Chords:** from level 4, two lanes at once.
- **Combo multiplier:** ×1 → ×4 (every 12 hits in a row). A key pressed with
  nothing to catch still plays its note, but resets the combo.
- **Levels:** every 8 bars the tempo goes up (100 → 176 bpm), notes fall
  faster, the rhythms get busier, the band adds hats and claps, the mood
  changes (sunrise → midnight → mist → ember), and you get a life back.
- **5 lives**, then a results screen: grade (S–D, from accuracy), score,
  best score per mode (saved in the browser), max combo, and hit counts.
- `esc` pauses (the whole audio clock stops, so nothing drifts), `q` quits
  from pause. It pauses itself if you switch tabs.
- On a phone, tap the lanes.

**The song is written as you play**, a few bars ahead. Each level is
A / A′ / B / A″: a 2-bar idea, the same idea with a few notes moved,
something new, then the idea again with a new ending. Melodies mostly move
one lane at a time, so they sound like tunes, and it's all pentatonic over a
bass line, so every hit fits. No two runs are the same.

**Timing runs on the audio clock**, not on frames. Notes, drums and bass are
scheduled at exact Web Audio times, and the picture is drawn at the moment
that's reaching your ears, so a tile crosses the line exactly when you hear
its beat. Bluetooth headphones add their own delay: nudge it on the menu
with `-` / `=` (saved).

## Files

| file | what's in it |
| --- | --- |
| `index.html` | free play: layers, top bar, intro screen |
| `style.css` | shared styling: glass keycaps, the bloom layers, grain, vignette |
| `keys.js` | the key → note map, the four moods (scales + palettes) |
| `sound.js` | everything Tone.js (incl. the game's lead voice and drum kit) |
| `sketch.js` | everything p5.js (the game draws its lanes into it through `Visuals.setLayers`) |
| `main.js` | free play: input, moods, the on-screen keyboard, drift |
| `game.html` | tonefall: HUD, menu, pause and results screens |
| `game.css` | tonefall's extra styles |
| `game.js` | tonefall: song writer, audio-clock timing, judging, scoring, lanes and tiles |

## A few decisions

- **Glow without WebGL.** Each frame the p5 canvas is copied, tiny, into two
  extra canvases that CSS blurs (`blur(10px)` and `blur(34px)`) and blends
  on top with `mix-blend-mode: screen`. Cheap, and it works in every browser.
- **Exposure.** Shapes are drawn additively, so mashing the keyboard would
  pile up into plain white. The sketch measures how busy the screen is and
  dims everything to match, like a camera stopping down. It stays colorful
  however hard you mash.
- **Loudness.** The delay and reverb mixes eat a lot of level, so there's
  +17 dB of makeup gain into a compressor and a limiter. Single notes are
  comfortable and the whole keyboard at once doesn't clip.
- **Latency.** Live notes are triggered with `Tone.immediate()` so they
  sound the moment the key goes down. Only drift uses the scheduled clock.

## Previewing it

Run a local server from this folder:

```bash
python3 -m http.server 8765
```

then open `localhost:8765` for free play, or `localhost:8765/game.html` for
the game. Turn the sound on; headphones are nice.
(Nothing in it fetches data, so double-clicking `index.html` should work
too, but it was tested through the server.)
