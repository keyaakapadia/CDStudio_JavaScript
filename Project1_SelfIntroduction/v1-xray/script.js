// =====================================================================
//  keyaa kapadia  ·  an x-ray of my stuff
//  ---------------------------------------------------------------------
//  every item lives in the `stuff` list below.
//
//  to add one of your own:
//   1. cut a photo out (transparent background) and save it as a .png
//      next to this file, e.g.  skating.png
//   2. add an entry with  img: "skating.png"
//      (no photo yet? use  shape: "cassette"  for a drawn placeholder.)
//   3. write `title` + `note` in your own words.
//   4. nudge x / y / size (all percentages of the bag), tilt.
//
//  the whole scan shares a colour, chosen by the side you enter from.
// =====================================================================

const stuff = [
  {
    id: "sealink",
    label: "a place i love",
    img: "sealink.png",
    light: true, // pale photo — gets an extra contrast push
    x: 17, y: 46, size: 19, tilt: -6,
    title: "the bandra–worli sea link",
    note: "TODO: why this place? when were you last there, who with, how did it feel to drive across it?"
  },
  {
    id: "music",
    label: "music, always",
    img: "music.png",
    x: 43, y: 33, size: 21, tilt: 4,
    title: "two people folded into a boombox",
    note: "TODO: what you listen to, what it does for you, a song you'd put on right now."
  },
  {
    id: "f1",
    label: "race weekends",
    img: "f1.png",
    x: 75, y: 26, size: 12, tilt: 6,
    title: "an f1 car, seen from above",
    note: "TODO: when you got into it, your team / driver, sunday-morning ritual."
  },
  {
    id: "airpods",
    label: "in my ears",
    img: "airpods.png",
    x: 26, y: 83, size: 12, tilt: -10,
    title: "a pair of wired earbuds",
    note: "TODO: podcast, playlist, or silence-with-something-on? why they're always in."
  },
  {
    id: "boardgames",
    label: "how i hang out",
    img: "boardgames.png",
    x: 77, y: 62, size: 20, tilt: -3,
    title: "a card table, mid-hand",
    note: "TODO: which games, which people, what a good night actually looks like."
  },
  {
    id: "cooking",
    label: "a thing i do",
    img: "cooking.png",
    x: 50, y: 78, size: 14, tilt: 5,
    title: "the \"i am the secret ingredient\" jar",
    note: "TODO: what you cook, who taught you, and yes — the towel is real. explain it."
  }
];

// little hand-drawn shapes, used when an item has no photo.
// [data-line] = outline, [data-fill] = faint fill. both styled in css.
const shapes = {
  headphones: `<svg viewBox="4 14 92 78">
    <path data-line d="M18 62 V52 a32 32 0 0 1 64 0 V62" />
    <rect data-line data-fill x="8" y="58" width="18" height="30" rx="6" />
    <rect data-line data-fill x="74" y="58" width="18" height="30" rx="6" />
  </svg>`,

  cassette: `<svg viewBox="8 22 84 56">
    <rect data-line data-fill x="12" y="26" width="76" height="48" rx="6" />
    <path data-line d="M20 36 H80" />
    <circle data-line cx="38" cy="52" r="9" />
    <circle data-line cx="62" cy="52" r="9" />
    <path data-line d="M30 66 H70" />
  </svg>`,

  camera: `<svg viewBox="8 20 84 64">
    <rect data-line data-fill x="12" y="34" width="76" height="46" rx="8" />
    <path data-line d="M34 34 l6 -10 h20 l6 10" />
    <circle data-line data-fill cx="50" cy="57" r="15" />
    <circle data-line cx="76" cy="44" r="3" />
  </svg>`,

  book: `<svg viewBox="18 18 60 66">
    <path data-line data-fill d="M22 22 h42 a8 8 0 0 1 8 8 v50 H30 a8 8 0 0 1 -8 -8 Z" />
    <path data-line d="M22 72 a8 8 0 0 1 8 -8 h42" />
    <path data-line d="M34 36 H58 M34 46 H58" />
  </svg>`
};

// ---------------------------------------------------------------------

const bag = document.getElementById("bag-items");
const card = document.getElementById("card");
const backdrop = document.getElementById("backdrop");
const cardTitle = document.getElementById("card-title");
const cardNote = document.getElementById("card-note");
const cardKicker = document.getElementById("card-kicker");
const closeBtn = document.getElementById("card-close");

let openItemEl = null; // the item button that's currently "open"

// build every item and drop it in the bag
stuff.forEach(function (item) {
  const btn = document.createElement("button");
  btn.className = "item" + (item.light ? " is-light" : "");
  btn.dataset.label = item.label;
  btn.setAttribute("aria-label", item.label);

  btn.style.left = item.x + "%";
  btn.style.top = item.y + "%";
  btn.style.width = item.size + "%"; // % of the bag, so it scales with the page
  btn.style.setProperty("--tilt", item.tilt + "deg");

  // start each float at a random point so they don't bob in sync
  btn.style.animationDelay = (Math.random() * -7).toFixed(2) + "s";

  if (item.img) {
    const img = new Image();
    img.alt = "";
    img.src = item.img;
    btn.appendChild(img);
  } else {
    btn.innerHTML = shapes[item.shape] || "";
  }

  btn.addEventListener("click", function () {
    if (openItemEl === btn) {
      closeCard();
    } else {
      openCard(item, btn);
    }
  });

  bag.appendChild(btn);
});

// ---------------------------------------------------------------------

function openCard(item, btn) {
  cardKicker.textContent = item.label;
  cardTitle.textContent = item.title;
  cardNote.textContent = item.note;

  card.hidden = false;
  backdrop.hidden = false;

  if (openItemEl) openItemEl.classList.remove("is-active");
  btn.classList.add("is-active");
  openItemEl = btn;

  closeBtn.focus();
}

function closeCard() {
  card.hidden = true;
  backdrop.hidden = true;

  if (openItemEl) {
    openItemEl.classList.remove("is-active");
    openItemEl.focus();
    openItemEl = null;
  }
}

closeBtn.addEventListener("click", closeCard);
backdrop.addEventListener("click", closeCard);

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && !card.hidden) {
    closeCard();
  }
});

// Enter from a different edge to change the colour of the whole scan.
const scene = document.querySelector(".scene");
const root = document.documentElement;
const colours = { left: 205, right: 325, top: 265, bottom: 165 };

function changeScan(event) {
  const bounds = scene.getBoundingClientRect();
  const distances = {
    left: Math.abs(event.clientX - bounds.left),
    right: Math.abs(bounds.right - event.clientX),
    top: Math.abs(event.clientY - bounds.top),
    bottom: Math.abs(bounds.bottom - event.clientY)
  };
  let side = "left";
  for (const edge in distances) {
    if (distances[edge] < distances[side]) side = edge;
  }
  root.style.setProperty("--scan-hue", colours[side]);
  scene.dataset.entry = side;
}

scene.addEventListener("pointerenter", changeScan);
// On a phone, tap near an edge to choose that side's colour.
scene.addEventListener("pointerdown", function (event) {
  if (event.pointerType !== "mouse") changeScan(event);
});
