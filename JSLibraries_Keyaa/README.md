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

## Files

| file | what's in it |
| --- | --- |
| `index.html` | the page: layers, top bar, intro screen |
| `style.css` | all styling: glass keycaps, the bloom layers, grain, vignette |
| `keys.js` | the key → note map, the four moods (scales + palettes) |
| `sound.js` | everything Tone.js |
| `sketch.js` | everything p5.js |
| `main.js` | input (keys, pointer), moods, the on-screen keyboard, drift |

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

then open `localhost:8765`. Turn the sound on; headphones are nice.
(Nothing in it fetches data, so double-clicking `index.html` should work
too, but it was tested through the server.)
