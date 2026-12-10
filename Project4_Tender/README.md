# tender: the world's money, woven against yours

Keyaa Kapadia · CDStudio JavaScript · Project 4: Sender Receiver

A full-screen weave of exchange rates. Every column is a currency (60 of
them: money, crypto and metals). Every thin stripe down a column is one day
of the last six months, newest at the top. The color says whether that
currency was pricier or cheaper **for you**, depending on what you're holding:

- warm (plum → red → orange → peach): pricier for you
- cool (navy → blue → cyan → ice): cheaper for you
- black: nothing moved

The palette comes from the striped Pinterest reference.

## The idea

There's no neutral place to stand. Pick what's in your pocket, or click any
column, and the whole weave re-dyes from that point of view. Your own
currency always goes solid black, because from inside your pocket your money
never moves. Anything **pegged** to it goes black with it:

- hold **USD**: the UAE dirham, Saudi riyal, Qatari riyal, Hong Kong dollar
  and Tether all go dark.
- hold **EUR**: the Danish krone and West African CFA franc go dark instead.
- hold **BTC**: everything else lights up.

Column **width** is the price of one unit, so a Kuwaiti dinar is wide and a
Vietnamese đồng is a hairline. That's a design choice, not an economic fact:
a thin currency just counts in smaller steps. The width toggle lets you swap
it for *volatility* or *even* and see the same data tell a different story.
This is my answer to "how does the design logic change the meaning."

## Files

| file | what's in it |
| --- | --- |
| `index.html` | the page, the control panel, the about card |
| `style.css` | the ribbon/stripe look, the panel, the hover readout |
| `script.js` | fetching the feed, the math, drawing the weave, all interaction |

## The API (sender)

[fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api):
free, no key, about 3 KB per day.

- `.../currency-api@latest/v1/currencies/usd.min.json` is today's rates
- `.../currency-api@2026-10-01/v1/currencies/usd.min.json` is any past day

The page downloads one file per day for 181 days, all priced in USD. Any
other pair is just a ratio from the same file
(`1 JPY in EUR = usd.eur / usd.jpy`), so switching what you hold never needs
another download. If jsDelivr fails it falls back to the `currency-api.pages.dev`
mirror. The feed publishes once a day; the page checks for a new day every
15 minutes and weaves it in at the top.

Two quirks in the real data show up in the picture:
- **Aug 19, 2026** is missing from the archive, so it borrows the day before.
- **Saudi riyal, Sep 18**: the feed has a one-day 1% glitch in a currency
  that's pegged and should never move. It shows as a tiny blip in an
  otherwise black column. I left it in.

## Interaction (receiver)

- **hover** a column to read it: the date under your cursor, what your money
  bought that day vs. today, the 6-month change and how much it swings
- **click** a column to hold that currency instead (on a phone: tap to read,
  tap again to hold)
- **holding**: set an amount and a currency; the readout converts it
- **color**: *vs. usual* (each day vs. its 6-month average, gives long
  blocks) or *day to day* (each day vs. the day before, a barcode)
- **width**: unit price, volatility, or even
- **order**: region, price, 6-month change, calm → wild
- **show**: money, crypto, metals, and code labels at the bottom
- `h` folds the panel; Tab/Enter works through the columns by keyboard
- the URL remembers what you're holding (`index.html#jpy`), so you can share
  a point of view

## Previewing it

It needs a local server, since it fetches live data:

```bash
python3 -m http.server 8754
```

then open `localhost:8754`. (On first visit it guesses your currency from
your browser's language/region, otherwise USD.)

## Changing things

At the top of `script.js`:

- `DAYS`: how many days deep the weave goes (180 = six months)
- `LINEUP`: which currencies get a column, grouped by region. Any code from
  the API works (`currencies.min.json` lists all 340).
- `COLOR_STOPS`: the palette, from coolest to warmest
- `SCALES`: how big a move it takes to reach full color in each mode
