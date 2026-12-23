// The kill test: a small simulation of what Cadence does when a worker dies.

const STEPS = [0.9, 0.7, 1.0, 1.2, 0.7, 0.9, 1.2, 0.7, 0.9, 0.8]; // seconds per step
const LEASE = 2.2; // seconds until a dead worker's lease runs out. Ten in the real engine.
const TONES = ["#a3a2a7", "#f4f4f5"]; // odd workers, even workers

const sum = (list) => list.reduce((a, b) => a + b, 0);

function element(parent, className, text = "") {
  const node = document.createElement("div");
  node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

function killTest(root) {
  const chart = root.querySelector("[data-run-chart]");
  const button = root.querySelector("[data-run-button]");
  const status = root.querySelector("[data-run-status]");
  const live = root.querySelector("[data-run-live]");

  let state, lane, rows;

  function reset() {
    state = {
      phase: "idle", // idle, running, lost, done
      time: 0,
      step: 0,
      attempts: [],
      workers: [],
      killedAt: 0,
      retried: new Set(),
      width: sum(STEPS), // how many seconds the chart shows
    };
    chart.replaceChildren();
    const laneRow = element(chart, "run-lane");
    element(laneRow, "");
    lane = element(laneRow, "run-track");
    rows = STEPS.map((_, i) => {
      const row = element(chart, "run-step");
      const label = document.createElement("span");
      label.textContent = i + 1;
      row.append(label);
      const track = element(row, "run-track");
      return { row, track, ghost: element(track, "run-ghost") };
    });
  }

  const worker = () => state.workers.at(-1);
  const attempt = () => state.attempts.at(-1);

  function say(text, aloud = false) {
    if (status.textContent !== text) status.textContent = text;
    if (aloud) live.textContent = text;
  }

  function hire() {
    const id = state.workers.length + 1;
    const node = element(lane, "run-worker");
    const name = document.createElement("span");
    name.textContent = `Worker ${id}`;
    node.append(name);
    state.workers.push({ id, start: state.time, end: null, node });
  }

  function begin(step, start) {
    const node = element(rows[step].track, "run-bar");
    node.style.setProperty("--tone", TONES[(worker().id - 1) % 2]);
    state.step = step;
    state.attempts.push({ step, start, end: null, node });
  }

  function start() {
    reset();
    state.phase = "running";
    hire();
    begin(0, 0);
    invite();
    label();
  }

  function invite() {
    say(`Worker ${worker().id} is on step ${state.step + 1} of 10. Kill it and see what happens.`);
  }

  function kill() {
    state.phase = "lost";
    state.killedAt = state.time;
    state.retried.add(state.step + 1);
    worker().end = attempt().end = state.time;
    worker().node.classList.add("lost");
    attempt().node.classList.add("lost");
    say(`Worker ${worker().id} died in the middle of step ${state.step + 1}. Its lease is running out.`, true);
    label();
  }

  function takeOver() {
    state.phase = "running";
    state.time = state.killedAt + LEASE;
    hire();
    begin(state.step, state.time);
    label();
    const before = state.step;
    say(
      `Worker ${worker().id} took over at step ${state.step + 1}. ` +
        (before > 1 ? `Steps 1 to ${before} are not repeated.` : before === 1 ? "Step 1 is not repeated." : "Nothing was finished yet, so nothing is lost."),
      true,
    );
  }

  function finish() {
    state.phase = "done";
    worker().end = state.time;
    const again = [...state.retried];
    say(
      again.length === 0
        ? "All ten steps are done. Run it again, and kill the worker this time."
        : again.length === 1
          ? `All ten steps are done. Only step ${again[0]}, which was cut off, had to start again.`
          : `All ten steps are done. Only steps ${again.slice(0, -1).join(", ")} and ${again.at(-1)}, which were cut off, had to start again.`,
      true,
    );
    label();
  }

  function label() {
    button.disabled = state.phase === "lost";
    button.textContent = {
      idle: "Start the run",
      running: `Kill worker ${state.workers.length}`,
      lost: `Worker ${state.workers.length} killed`,
      done: "Run it again",
    }[state.phase];
  }

  // When the steps that are still to come would run, if nothing else goes wrong.
  function forecast() {
    let at = 0;
    let next = 0;
    if (state.phase === "running") {
      at = attempt().start + STEPS[state.step];
      next = state.step + 1;
    } else if (state.phase === "lost") {
      at = state.killedAt + LEASE;
      next = state.step;
    } else if (state.phase === "done") {
      return { spans: [], end: state.time };
    }
    const spans = [];
    for (let i = next; i < STEPS.length; i++) {
      spans[i] = [at, at + STEPS[i]];
      at += STEPS[i];
    }
    return { spans, end: at };
  }

  function draw(elapsed) {
    const { spans, end } = forecast();
    state.width += (end - state.width) * (1 - Math.exp(-elapsed * 9));
    const percent = (seconds) => `${(seconds / state.width) * 100}%`;
    const place = (node, from, to) => {
      node.style.left = percent(from);
      node.style.width = percent(to - from);
    };

    rows.forEach(({ row, ghost }, i) => {
      const current = state.phase === "running" && i === state.step;
      const span = spans[i] ?? (current ? [attempt().start, attempt().start + STEPS[i]] : null);
      ghost.hidden = !span;
      if (span) place(ghost, ...span);
      row.classList.toggle("done", !span);
    });
    for (const { node, start, end } of [...state.attempts, ...state.workers]) place(node, start, end ?? state.time);
  }

  function advance(elapsed) {
    state.time += elapsed;
    if (state.phase === "lost" && state.time >= state.killedAt + LEASE) takeOver();
    while (state.phase === "running" && state.time >= attempt().start + STEPS[state.step]) {
      attempt().end = attempt().start + STEPS[state.step];
      if (state.step === STEPS.length - 1) {
        state.time = attempt().end;
        finish();
      } else {
        begin(state.step + 1, attempt().end);
        const justTookOver = worker().id > 1 && state.time - worker().start < 3;
        if (!justTookOver) invite();
      }
    }
  }

  let last = 0;
  let visible = true;
  let frame = 0;

  function tick(now) {
    const elapsed = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state.phase === "running" || state.phase === "lost") advance(elapsed);
    draw(elapsed);
    const busy = state.phase === "running" || state.phase === "lost" || Math.abs(forecast().end - state.width) > 0.01;
    frame = busy && visible ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  button.addEventListener("click", () => {
    if (state.phase === "running") kill();
    else start();
    wake();
  });

  // It starts by itself once it is in view, and waits while it is out of view.
  let started = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !started && !still) {
        started = true;
        start();
      }
      if (visible) wake();
    },
    { threshold: 0.6 },
  ).observe(chart);

  reset();
  draw(1);
  label();
  say("Ten steps, one worker. Start the run, then kill the worker.");
  button.hidden = false;
}

document.querySelectorAll("[data-run]").forEach(killTest);

// Copy email

document.querySelectorAll("[data-copy]").forEach((button) => {
  if (!navigator.clipboard) return;
  const label = button.textContent;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Email copied";
    } catch {
      button.textContent = "Could not copy";
    }
    setTimeout(() => (button.textContent = label), 2400);
  });
});
