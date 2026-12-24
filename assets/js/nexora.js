// Nexora AI as a letter N: requests climb the left stems, the diagonals carry them over, and the
// right stems are the agents. The diagonals change places, because deciding who gets a request
// is the job of the layer in the middle.

import { calm, clamp, easeInOut, loop, stage, whenSeen } from "./shared.js";

const TOP = 44;
const FOOT = 444;
const WIDE = 32;
const IN = [133, 183, 233]; // left edges of the lanes on the left
const OUT = [375, 425, 475]; // and of the agents on the right
const RISE = 0.75; // seconds on a stem
const FALL = 0.85; // seconds on a diagonal
const GLOW = 1.3; // seconds until an agent has gone dark again
const TAIL = 0.34; // how long a request is, as a share of a stem

// Which lane each request comes from, and which agent gets it. Never the same agent twice in a row.
const ORDER = [[0, 2], [1, 0], [2, 1], [0, 0], [1, 2], [2, 0], [0, 1], [1, 1], [2, 2]];

const NS = "http://www.w3.org/2000/svg";
const slab = (x1, y1, x2, y2) => `M${x1} ${y1}h${WIDE}L${x2 + WIDE} ${y2}h-${WIDE}z`;

export function nexora(root) {
  const { say } = stage(root, send);
  const svg = root.querySelector("[data-lanes]");
  const [, diagonals, numbers] = svg.querySelectorAll("g");

  const add = (parent, attributes) => {
    const node = document.createElementNS(NS, "path");
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    parent.append(node);
    return node;
  };

  const agents = OUT.map((x) => add(svg, { d: slab(x, TOP, x, FOOT), fill: "#f4f4f5", opacity: 0 }));
  svg.append(diagonals); // over the agents, where they meet at the floor
  const folds = [...diagonals.children];
  const light = add(svg, { fill: "#fff" });

  let goal = [0, 1, 2]; // lane → agent
  let from = [0, 1, 2]; // where each diagonal was before the last change
  let turned = 1; // how far that change has got
  let request = null; // the one on its way: { lane, agent, time }
  let waiting = 0;
  let count = 0;
  const glow = [0, 0, 0];

  function show(agent) {
    agents[agent].setAttribute("opacity", (glow[agent] * 0.85).toFixed(3));
    numbers.children[agent].setAttribute("fill", glow[agent] > 0.4 ? "#f4f4f5" : "#b4b3b7");
  }

  const footOf = (lane) => {
    const share = easeInOut(turned);
    return OUT[from[lane]] * (1 - share) + OUT[goal[lane]] * share;
  };

  function next() {
    const [lane, agent] = ORDER[count % ORDER.length];
    count += 1;
    from = goal.slice();
    const other = goal.indexOf(agent);
    goal = goal.slice();
    [goal[lane], goal[other]] = [goal[other], goal[lane]];
    turned = from[lane] === goal[lane] ? 1 : 0;
    request = { lane, agent, time: 0 };
    say(`Request ${count} goes to agent ${agent + 1}.`, true);
  }

  /** The piece of the route between two moments. 0 to 1 is the left stem, to 2 the diagonal, to 3 the agent. */
  function route(start, end) {
    const { lane, agent } = request;
    const y = (share) => TOP + (FOOT - TOP) * share;
    let d = "";
    for (let part = Math.max(0, Math.floor(start)); part < Math.min(3, end); part++) {
      const a = clamp(start - part);
      const b = clamp(end - part);
      if (b <= a) continue;
      if (part === 1) {
        const x = (share) => IN[lane] + (footOf(lane) - IN[lane]) * share;
        d += slab(x(a), y(a), x(b), y(b));
      } else {
        const x = part === 0 ? IN[lane] : OUT[agent];
        d += slab(x, y(1 - b), x, y(1 - a));
      }
    }
    return d;
  }

  function draw(elapsed) {
    turned = clamp(turned + elapsed / 0.7);
    if (request) {
      request.time += elapsed;
      const { time, agent } = request;
      const head = time < RISE ? time / RISE : time < RISE + FALL ? 1 + (time - RISE) / FALL : 2 + (time - RISE - FALL) / RISE;
      light.setAttribute("d", route(Math.max(0, head - TAIL), Math.min(3, head)));
      if (head > 2) glow[agent] = Math.max(glow[agent], clamp((head - 2) * 1.1));
      if (head >= 3 + TAIL) {
        request = null;
        light.removeAttribute("d");
      }
    }
    if (!request && waiting > 0) {
      waiting -= 1;
      next();
    }

    folds.forEach((fold, lane) => fold.setAttribute("d", slab(IN[lane], TOP, footOf(lane), FOOT)));
    glow.forEach((bright, agent) => {
      const busy = request?.agent === agent && request.time > RISE + FALL;
      if (!busy) glow[agent] = clamp(bright - elapsed / GLOW);
      show(agent);
    });
    return Boolean(request) || waiting > 0 || turned < 1 || glow.some((bright) => bright > 0);
  }

  function send() {
    if (!calm()) {
      waiting = Math.min(waiting + 1, 4);
      wake();
      return;
    }
    // Straight to the result: the diagonals are in place, and the agent is lit.
    next();
    turned = 1;
    glow.fill(0);
    glow[request.agent] = 1;
    request = null;
    folds.forEach((fold, lane) => fold.setAttribute("d", slab(IN[lane], TOP, footOf(lane), FOOT)));
    glow.forEach((_, agent) => show(agent));
  }

  const wake = loop(svg, draw);

  if (!calm()) {
    whenSeen(svg, 0.6, () => {
      waiting += 2;
      wake();
    });
  }
}
