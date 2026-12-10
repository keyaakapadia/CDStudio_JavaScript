# hello world — keyaa kapadia

CDStudio JavaScript · Fall 2026 · Project 1, and the index for everything after it.

A plain page: who I am, then each project by name. The text stays quiet; the
**cursor** is where each project lives. Point at a project's name and the
cursor borrows that project's interaction until you point at another one
(on a phone, tap the "cursor:" button at the bottom to step through them).

| # | project | what the cursor does here |
| --- | --- | --- |
| 01 | an x-ray of me (hello world) | scanner brackets. **click** to re-scan the page in a new colour, or come in from a different edge |
| 02 | bloom log (generative pattern) | leaves blooms on an invisible grid as you move, counts to 100, then clears |
| 03 | glyph garden (garden) | click / drag to plant glyphs; a playhead sweeps across and they play notes |
| 04 | tender (sender receiver) | currency threads dye under the cursor with live rates; click one to hold that currency |
| 05 | tonepool (js libraries) | every key is a note in a pentatonic scale and drops a ripple of light |

## Hello World pt. 2 (click → CSS)

In `script.js`, section **01 · an x-ray of me**: the variable `scanHue` and the
function `rescan()` set the CSS property `--hue` on the page when it's clicked.
`--hue` tints the whole background (see `style.css`, `:root`).

## Links

The project links are relative, so the page works when the whole
`CDStudio_JavaScript` folder is served together:

- 02 → `../Project2_BloomLog/index.html` (copy of Generative_Pattern_Draft/Draft_3)
- 03 → `../Project3_Garden/index.html` (copied from `~/Downloads/garden_1.html`)
- 04 → `../Project4_Tender/index.html` (copy of SenderReceiver_Keyaa)
- 05 → `../JSLibraries_Keyaa/index.html`

If they go up on GitHub Pages, change the `href`s in `index.html`.

## Previewing it

From the `CDStudio_JavaScript` folder (so the links between projects work):

```bash
python3 -m http.server 8760
```

then open `localhost:8760/Project1_SelfIntroduction/`.

## Files

| file | what's in it |
| --- | --- |
| `index.html` | the intro + the project list |
| `style.css` | the page, the tint, each project's cursor marks |
| `script.js` | one section per project's cursor, then the mode switching |
| `v1-xray/` | the first version (the x-ray duffel bag), kept as it was |
