// CodeViva in small: the map of a program, the function that a question is about, and the question.

import { FILES, PINS, QUESTIONS, TILES } from "./codeviva-sample.js";
import { calm, stage, wait, whenSeen } from "./shared.js";

// The same map as in CodeViva (frontend/src/treemap.js): each tile as close to a square as it can be.

function treemap(sizes, { x, y, w, h }) {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const areas = sizes.map((size) => (size / total) * w * h);
  const tiles = [];
  let start = 0;
  while (start < areas.length) {
    const side = Math.min(w, h);
    let end = start + 1;
    let sum = areas[start];
    while (end < areas.length && worst(areas[start], areas[end], sum + areas[end], side) <= worst(areas[start], areas[end - 1], sum, side)) {
      sum += areas[end];
      end += 1;
    }
    const depth = sum / side;
    let along = 0;
    for (let index = start; index < end; index += 1) {
      const length = areas[index] / depth;
      tiles.push(w <= h ? { x: x + along, y, w: length, h: depth } : { x, y: y + along, w: depth, h: length });
      along += length;
    }
    if (w <= h) {
      y += depth;
      h -= depth;
    } else {
      x += depth;
      w -= depth;
    }
    start = end;
  }
  return tiles;
}

function worst(largest, smallest, sum, side) {
  const row = (sum * sum) / (side * side);
  return Math.max(largest / row, row / smallest);
}

const inset = ({ x, y, w, h }, by) => ({ x: x + by, y: y + by, w: Math.max(0, w - 2 * by), h: Math.max(0, h - 2 * by) });

/** Files as blocks, and in them their functions. */
function layOut(width, height) {
  const files = FILES.map((_, file) => TILES.map((tile, number) => ({ number, tile })).filter(({ tile }) => tile[1] === file))
    .map((tiles) => ({ tiles: tiles.sort((a, b) => b.tile[2] - a.tile[2]), size: tiles.reduce((sum, { tile }) => sum + tile[2], 0) }))
    .sort((a, b) => b.size - a.size);
  const places = [];
  treemap(files.map((file) => file.size), { x: 0, y: 0, w: width, h: height }).forEach((block, index) => {
    const { tiles } = files[index];
    treemap(tiles.map(({ tile }) => tile[2]), inset(block, 2)).forEach((place, order) => {
      places[tiles[order].number] = inset(place, 0.75);
    });
  });
  return places;
}

const PARTS = [0x33, 0x4b, 0x3f, 0x57, 0x28]; // how light the parts of the program are
const grey = (part, ways) => {
  const tone = PARTS[part] + ways * 0x0f;
  return `rgb(${tone} ${tone - 1} ${tone + 2})`;
};

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const put = (node, { x, y, w, h }) =>
  Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });

export function codeviva(root) {
  const { hold } = stage(root, () => ask((current + 1) % QUESTIONS.length, !calm()));
  const map = root.querySelector("[data-map]");
  const question = root.querySelector("[data-question]");

  const tiles = TILES.map(([name, , , part, ways]) => {
    const tile = make("div", "tile", name);
    tile.style.setProperty("--shade", grey(part, ways));
    return tile;
  });
  const pins = PINS.map((_, index) => make("span", "pin", index + 1));
  map.append(...tiles, ...pins);

  let places = [];
  let current = -1; // which of the questions is open
  let card = null; // the function on top of the map

  function arrange() {
    const { width, height } = map.getBoundingClientRect();
    if (!width) return;
    places = layOut(width, height);
    tiles.forEach((tile, number) => {
      const { w, h } = places[number];
      put(tile, places[number]);
      const room = w > 44 && h > (PINS.includes(number) ? 46 : 20);
      tile.textContent = room ? TILES[number][0] : "";
    });
    const shared = {};
    PINS.forEach((number, index) => {
      const { x, y, w, h } = places[number];
      const nth = (shared[number] = (shared[number] ?? -1) + 1); // two questions about one function
      const twins = PINS.filter((other) => other === number).length;
      pins[index].style.left = `${x + w / 2 + (nth - (twins - 1) / 2) * 26}px`;
      pins[index].style.top = `${y + h / 2 + (h > 46 ? 7 : 0)}px`;
    });
    if (card) put(card, open(width, height));
  }

  /** Where the open function lies: over the map, with the map still showing around it. */
  const open = (width, height) => {
    const edge = Math.min(32, width * 0.05);
    const h = Math.min(card.firstChild.offsetHeight, height - 2 * edge);
    return { x: edge, y: (height - h) / 2, w: width - 2 * edge, h };
  };

  function listing({ path, rows }) {
    const inner = make("div", "listing-inner");
    inner.append(make("div", "listing-path", path));
    for (const row of rows) {
      if (!row) {
        inner.append(make("div", "line gap"));
        continue;
      }
      const [number, asked, pieces] = row;
      const line = make("div", asked ? "line asked" : "line");
      line.append(make("i", "", number));
      for (const [text, kind] of pieces) line.append(kind ? make("span", kind, text) : text);
      inner.append(line);
    }
    return inner;
  }

  /** Names of functions and files stand in `backticks` in CodeViva's text. */
  function write({ topic, text }) {
    const words = make("p", "stage-status");
    text.split("`").forEach((piece, index) => words.append(index % 2 ? make("code", "", piece) : piece));
    question.replaceChildren(make("p", "topic", topic), words);
  }

  async function ask(index, slowly) {
    hold(true);
    const next = QUESTIONS[index];
    const number = PINS[next.number - 1];
    const { width, height } = map.getBoundingClientRect();

    if (card) {
      const back = places[PINS[QUESTIONS[current].number - 1]];
      if (slowly) {
        card.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
        await card.animate([shape(open(width, height)), shape(back)], { duration: 420, delay: 100, easing: "cubic-bezier(.5, 0, .3, 1)", fill: "forwards" }).finished;
      }
      card.remove();
      card = null;
    }
    tiles.forEach((tile, at) => tile.classList.toggle("asked", at === number));
    map.classList.remove("reading");
    if (slowly) await wait(current < 0 ? 0.9 : 0.35);

    current = index;
    card = make("div", "listing");
    const inner = listing(next);
    const beam = make("div", "listing-beam");
    card.append(inner, beam);
    map.append(card);
    put(card, open(width, height));
    map.classList.add("reading");

    const lines = [...inner.querySelectorAll(".asked")];
    if (slowly) {
      inner.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 380, fill: "backwards" });
      await card.animate([shape(places[number]), shape(open(width, height))], { duration: 520, easing: "cubic-bezier(.4, 0, .1, 1)" }).finished;
      // A check goes over the lines and stops at what is worth asking about.
      const first = inner.children[1].offsetTop;
      const last = lines.at(-1).offsetTop;
      const duration = 260 + (last - first) * 2.6;
      beam.animate(
        [{ opacity: 1, transform: `translateY(${first}px)` }, { opacity: 1, transform: `translateY(${last}px)`, offset: 0.92 }, { opacity: 0, transform: `translateY(${last}px)` }],
        { duration },
      );
      for (const line of lines) setTimeout(() => line.classList.add("found"), ((line.offsetTop - first) / Math.max(1, last - first)) * duration * 0.92);
      await wait(duration / 1000 + 0.1);
    } else {
      lines.forEach((line) => line.classList.add("found"));
    }
    write(next);
    if (slowly) question.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
    hold(false);
  }

  const shape = ({ x, y, w, h }) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });

  new ResizeObserver(arrange).observe(map);
  arrange();

  if (calm()) ask(0, false);
  else whenSeen(map, 0.6, () => current < 0 && ask(0, true));
}
