// Two drawings for the achievements, made of the numbers they are about.

import { calm, clamp, dice, easeInOut, fit, loop, whenSeen } from "./shared.js";

const SLOPE = 0.606;

/**
 * The load test: 500 runs on four workers. After 8 seconds one worker is killed. Its 128 runs
 * wait until the lease has run out, then the others take them over. The clock runs 7 times faster.
 */
function runs(pen, size) {
  const COLUMNS = 25;
  const ROWS = 20;
  const KILLED = 8;
  const TAKEN = 16.5;
  const LOST = 128;
  const random = dice(500);
  const cells = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const steps = [];
    let at = random() * 1.2;
    for (let step = 0; step < 10; step++) steps.push((at += 1 + random() * 2)); // a step takes 1 to 3 seconds
    return { column: i % COLUMNS, row: Math.floor(i / COLUMNS), steps };
  });
  // The runs of a worker lie next to each other, along the diagonal. The third one is killed.
  const order = [...cells].sort((a, b) => a.column - a.row * SLOPE * 0.85 - (b.column - b.row * SLOPE * 0.85));
  order.slice(230, 230 + LOST).forEach((cell) => {
    cell.lost = true;
    const done = cell.steps.filter((end) => end <= KILLED).length;
    const shift = TAKEN - KILLED + random() * 0.4;
    cell.steps = cell.steps.map((end, step) => (step < done ? end : end + shift));
  });
  const length = Math.max(...cells.map((cell) => cell.steps.at(-1)));

  return {
    length: length / 7,
    draw(time) {
      const now = time * 7;
      // From edge to edge: the last column has no gap behind it, and the last row none below it.
      const wide = size.width / (COLUMNS + (COLUMNS - 1) * 0.34);
      const high = size.height / (ROWS + (ROWS - 1) * 0.34);
      for (const { column, row, steps, lost } of cells) {
        const x = column * wide * 1.34;
        const y = row * high * 1.34;
        const share = steps.filter((end) => end <= now).length / 10;
        const dead = lost && now > KILLED && now < TAKEN;
        if (dead) {
          pen.strokeStyle = "#8f8e93";
          pen.lineWidth = 1;
          pen.strokeRect(x + 0.5, y + 0.5, wide - 1, high - 1);
        } else {
          pen.fillStyle = share === 1 ? "#f4f4f5" : `rgb(207 206 210 / ${(0.1 + share * 0.55).toFixed(3)})`;
          pen.fillRect(x, y, wide, high);
        }
      }
    },
  };
}

/** 26 guarantees. Each one is taken out, the tests notice, and it goes back in. */
function faults(pen, size) {
  const COUNT = 26;
  return {
    length: 3.2,
    draw(time) {
      const wide = size.width / (COUNT + (COUNT - 1) * 0.8);
      const gap = wide * 1.8;
      for (let i = 0; i < COUNT; i++) {
        const age = clamp((time - i * 0.09) / 0.85);
        const fall = Math.sin(clamp(age) * Math.PI); // out of the row, and back
        const x = i * gap;
        const y = size.height * 0.28 * easeInOut(fall);
        const height = size.height;
        // Cut off at the top along the diagonal, like everything else here
        const cut = Math.min(wide / SLOPE, height);
        pen.fillStyle = age >= 1 ? "#f4f4f5" : age > 0 ? "#8f8e93" : "#5d5c61";
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + wide, y + cut);
        pen.lineTo(x + wide, height);
        pen.lineTo(x, height);
        pen.fill();
      }
    },
  };
}

export function field(canvas) {
  const size = { width: 0, height: 0 };
  let time = 0;
  let going = false;
  let drawing = null;

  const show = () => {
    if (!drawing) return;
    pen.clearRect(0, 0, size.width, size.height);
    drawing.draw(time);
  };
  const pen = fit(canvas, (width, height) => {
    Object.assign(size, { width, height });
    show();
  });
  drawing = { runs, faults }[canvas.dataset.field](pen, size);
  if (calm()) time = drawing.length;

  const wake = loop(canvas, (elapsed) => {
    if (going) time = Math.min(drawing.length, time + elapsed);
    show();
    return going && time < drawing.length;
  });
  whenSeen(canvas, 0.7, () => {
    if (calm()) return;
    going = true;
    wake();
  });
}
