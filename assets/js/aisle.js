// The race for one seat, sold in two ways. The room is Aisle's own sample event, and the results
// are what scripts/race-demo.ts in its repository prints: with 50 connections to Postgres,
// 50 buyers read "free" before the first of them has written "sold".

import { calm, clamp, dice, easeInOut, easeOut, fit, loop, mix, stage, whenSeen } from "./shared.js";

// a: free, x: sold. The first number is the part of the room: front stalls, stalls, balcony.
const ROOM = [
  [0, "aaxxxxxxxxxxxxxx"],
  [0, "xxxxxxxxaaaaaaaa"],
  [0, "xxxaaxxxxxxxxaaa"],
  [0, "xxxaaaaaaaaaxxxx"],
  [1, "xxxxxaaaaaaxxaaxxa"],
  [1, "xxxxxxxxxaaaaxxaaa"],
  [1, "aaaaxxxxaaaaxxxxxx"],
  [1, "xxxaaaaaaaaaxxxxaa"],
  [1, "xxxxaaaaxxxxxxaaaa"],
  [2, "aaaxxaaaaxxxaaaaxxxa"],
  [2, "xxxxxxxxxxxxxxxaaaxx"],
  [2, "aaaaaaaxxxaaaxxxxxxx"],
  [2, "aaaaaaaxxxaaxxxxaaaa"],
];
const BEND = 0.0063; // the rows bend around the stage
const WANTED = { row: 1, place: 15, name: "B16" };
const BUYERS = 200;
const FREE = ["#8f8e93", "#6d6c71", "#545357"]; // by part of the room

const WAYS = [
  {
    winners: 50,
    label: "Sold 50 times",
    code: "SELECT status FROM seat WHERE id = 1\nUPDATE seat SET status = 'sold', buyer = $1\nWHERE id = 1",
    start: "The usual way: first look whether the seat is free, then buy it.",
    end: "50 people were told that the seat is theirs. They had all looked before the first of them had bought it.",
    next: "Now the way Aisle does it",
  },
  {
    winners: 1,
    label: "Sold once",
    code: "UPDATE seat SET status = 'sold', buyer = $1\nWHERE id = 1 ",
    marked: "AND status = 'free'",
    start: "Aisle's way: look and buy in one statement.",
    end: "One person has the seat. The other 199 were told at once that it is taken.",
    next: "Start over",
  },
];

export function aisle(root) {
  const { button, hold, say } = stage(root, run);
  const canvas = root.querySelector("[data-room]");
  const statement = root.querySelector("[data-statement] code");

  let width = 0;
  let unit = 1; // from one seat to the next
  let dot = 4;
  let seats = [];
  let target = { x: 0, y: 0 };
  let stageBox = { x: 0, y: 0, w: 0, h: 0 };

  let way = 0;
  let time = 0;
  let phase = "idle"; // idle, running, done
  let length = 0;
  let sold = "";

  const random = dice(16);
  const buyers = Array.from({ length: BUYERS }, () => ({
    seed: Array.from({ length: 7 }, random),
    home: { x: 0, y: 0 },
    before: null, // where it stood when the last race was over
    won: false,
    spot: 0,
  }));

  const pen = fit(canvas, (w, h) => {
    width = w;
    layOut(w, h);
    draw(0);
  });

  function layOut(w, h) {
    const roomy = w > 460;
    unit = Math.min(w / (roomy ? 23 : 21.6), (h - (roomy ? 92 : 108)) / 17);
    stageBox = { w: unit * 11, h: unit * 1.15, x: w / 2 - unit * 5.5, y: 1 };

    seats = [];
    let y = stageBox.h + unit * 1.5;
    ROOM.forEach(([part, places], row) => {
      if (row && ROOM[row - 1][0] !== part) y += unit * 0.7;
      [...places].forEach((state, place) => {
        const off = place - (places.length - 1) / 2;
        const x = w / 2 + (off + Math.sign(off) * 0.4) * unit;
        const seat = { x, y: y - BEND * off * off * unit + unit / 2, part, free: state === "a" };
        if (row === WANTED.row && place === WANTED.place) target = seat;
        else seats.push(seat);
      });
      y += unit;
    });

    const columns = roomy ? 40 : 25;
    const lines = BUYERS / columns;
    const gap = Math.min((unit * 20.8) / columns, (h - y - unit * 0.6) / lines);
    dot = gap * 0.31;
    const left = w / 2 - ((columns - 1) * gap) / 2;
    const top = h - lines * gap + gap / 2 - 1;
    buyers.forEach((buyer, i) => {
      buyer.home = { x: left + (i % columns) * gap, y: top + Math.floor(i / columns) * gap };
    });
  }

  function start() {
    phase = "running";
    const away = buyers.some((buyer) => buyer.won);
    const { winners, code, marked, start: words } = WAYS[way];
    for (const buyer of buyers) {
      const [a, b] = buyer.seed;
      buyer.before = away && buyer.won ? { spot: buyer.spot, alone: buyer.alone } : null;
      buyer.leaves = a * 0.55;
      buyer.arrives = buyer.leaves + 0.75 + b * 0.35;
    }
    const inOrder = [...buyers].sort((a, b) => a.arrives - b.arrives);
    const first = inOrder[0].arrives;
    inOrder.forEach((buyer, rank) => {
      buyer.won = rank < winners;
      buyer.alone = winners === 1;
      buyer.spot = rank;
      // Who loses is told at once, and goes back.
      buyer.turns = Math.max(buyer.arrives, first) + 0.08 + buyer.seed[2] * 0.3;
      buyer.back = buyer.turns + 0.8 + buyer.seed[3] * 0.3;
    });
    length = Math.max(...buyers.map((buyer) => (buyer.won ? buyer.arrives + 0.5 : buyer.back)));
    time = away ? -0.8 : 0;
    statement.textContent = code;
    if (marked) {
      const mark = document.createElement("mark");
      mark.textContent = marked;
      statement.append(mark);
    }
    say(words);
    hold(true);
    button.textContent = `200 people press ${WANTED.name}`;
  }

  function finish() {
    phase = "done";
    time = length;
    sold = WAYS[way].label;
    say(WAYS[way].end, true);
    hold(false);
    button.textContent = WAYS[way].next;
    way = (way + 1) % WAYS.length;
  }

  /** The winners crowd onto the seat, in a spiral. One alone sits in the middle of it. */
  function onSeat({ spot, alone }) {
    if (alone) return target;
    const far = Math.sqrt(spot + 0.4) * Math.max(dot * 1.62, unit * 0.26);
    const angle = spot * 2.39996;
    return { x: target.x + Math.cos(angle) * far, y: target.y + Math.sin(angle) * far };
  }

  const along = (from, to, bow, share) => {
    const middle = { x: (from.x + to.x) / 2 + bow, y: (from.y + to.y) / 2 };
    const rest = 1 - share;
    return {
      x: rest * rest * from.x + 2 * rest * share * middle.x + share * share * to.x,
      y: rest * rest * from.y + 2 * rest * share * middle.y + share * share * to.y,
    };
  };

  /** Where a buyer is now, and how bright. */
  function place(buyer) {
    const { home, seed, before } = buyer;
    if (phase === "idle") return { ...home, bright: 0.7 };
    if (time < buyer.leaves) {
      const share = easeInOut(clamp(1 + time / 0.8));
      if (before) return { ...along(onSeat(before), home, 0, share), bright: 0.7 };
      return { ...home, bright: 0.7 };
    }
    const far = unit * (0.9 + seed[4] * 1.6);
    const angle = seed[5] * Math.PI * 2;
    const near = { x: target.x + Math.cos(angle) * far, y: target.y + Math.sin(angle) * far };
    const bow = (seed[6] - 0.5) * width * 0.5;
    if (time < buyer.arrives) {
      const share = easeInOut(clamp((time - buyer.leaves) / (buyer.arrives - buyer.leaves)));
      return { ...along(home, near, bow, share), bright: mix(0.7, 1, share) };
    }
    if (buyer.won) {
      const share = easeOut(clamp((time - buyer.arrives) / 0.4));
      const seat = onSeat(buyer);
      return { x: mix(near.x, seat.x, share), y: mix(near.y, seat.y, share), bright: 1, won: true };
    }
    if (time < buyer.turns) return { ...near, bright: 1 };
    const share = easeInOut(clamp((time - buyer.turns) / (buyer.back - buyer.turns)));
    return { ...along(near, home, -bow * 0.6, share), bright: mix(1, 0.3, clamp(share * 1.6)) };
  }

  function box(x, y, side, radius) {
    pen.beginPath();
    if (pen.roundRect) pen.roundRect(x - side / 2, y - side / 2, side, side, [radius, radius, radius * 0.6, radius * 0.6]);
    else pen.rect(x - side / 2, y - side / 2, side, side);
  }

  function disc(x, y, radius) {
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
  }

  function draw(elapsed) {
    if (phase === "running") {
      time += elapsed;
      if (time >= length) finish();
    }
    const { height } = canvas.getBoundingClientRect();
    pen.clearRect(0, 0, width, height);

    // The stage
    const { x, y, w, h } = stageBox;
    pen.fillStyle = "#0f0e10";
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + w, y);
    pen.lineTo(x + w, y + h * 0.72);
    pen.quadraticCurveTo(x + w / 2, y + h * 1.3, x, y + h * 0.72);
    pen.fill();
    pen.fillStyle = "#cfced2";
    pen.font = `500 ${Math.max(11, unit * 0.5)}px Poppins, sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("Stage", x + w / 2, y + h * 0.52);

    const side = unit * 0.86;
    for (const seat of seats) {
      box(seat.x, seat.y, side, side * 0.22);
      pen.fillStyle = seat.free ? FREE[seat.part] : "rgb(12 11 13 / .34)";
      pen.fill();
    }

    // The seat that everybody wants
    const alone = buyers.find((buyer) => buyer.won && buyer.alone);
    const taken = phase !== "idle" && alone && time > alone.arrives;
    box(target.x, target.y, side, side * 0.22);
    pen.fillStyle = taken ? "#f4f4f5" : "#1a191b";
    pen.fill();
    pen.lineWidth = Math.max(1.5, unit * 0.07);
    pen.strokeStyle = "#f4f4f5";
    pen.stroke();
    pen.fillStyle = "#f4f4f5";
    pen.font = `600 ${Math.max(12, unit * 0.54)}px Poppins, sans-serif`;
    if (phase === "idle" || time < 0.5 || taken) {
      pen.textAlign = "left";
      pen.fillText(WANTED.name, target.x + unit * 0.75, target.y + 1);
    }
    if (phase === "done") {
      pen.textAlign = "right";
      pen.fillText(sold, target.x + unit * 2.4, h * 0.5);
    }

    for (const buyer of buyers) {
      const { x: at, y: over, bright, won } = place(buyer);
      if (won && buyer.alone) {
        disc(at, over, Math.max(dot * 1.15, side * 0.24));
        pen.fillStyle = "#161517";
        pen.fill();
        continue;
      }
      disc(at, over, dot);
      pen.fillStyle = `rgb(244 244 245 / ${bright.toFixed(2)})`;
      if (won) {
        pen.fillStyle = "#f4f4f5";
        pen.lineWidth = 1.5;
        pen.strokeStyle = "#1a191b";
        pen.stroke();
      }
      pen.fill();
    }
    return phase === "running";
  }

  const wake = loop(canvas, draw);

  function run() {
    start();
    if (calm()) {
      finish();
      draw(0);
    } else {
      wake();
    }
  }

  statement.textContent = WAYS[0].code;
  say(`200 people want seat ${WANTED.name}, and all of them press it at the same moment.`);
  document.fonts?.ready.then(() => draw(0));
  if (!calm()) whenSeen(canvas, 0.6, () => phase === "idle" && run());
}
