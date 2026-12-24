// What the demos have in common.

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** True for people who asked their device for less motion: demos then jump to the result. */
export const calm = () => reduced.matches;

export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (from, to, share) => from + (to - from) * share;
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
export const easeOut = (t) => 1 - (1 - t) ** 3;

/** The parts that every stage has. `press` is called when somebody uses its button. */
export function stage(root, press) {
  const button = root.querySelector("[data-button]");
  const status = root.querySelector("[data-status]");
  const live = root.querySelector("[data-live]");
  button.hidden = false;
  let held = false;
  button.addEventListener("click", () => held || press());
  return {
    button,
    /** While something is under way, the button waits. It keeps the focus, unlike a disabled one. */
    hold(on) {
      held = on;
      button.setAttribute("aria-disabled", on);
    },
    /** Shows a sentence. `aloud`: read it to people who cannot see the picture, too. */
    say(text, aloud = false) {
      if (status.textContent !== text) status.textContent = text;
      if (aloud) live.textContent = text;
    },
  };
}

/**
 * Calls `enter` once, when `share` of the element is on the screen and stays there. A demo that
 * only flies past, because somebody jumped to another project, waits until it is looked at.
 */
export function whenSeen(element, share, enter) {
  let timer = 0;
  const observer = new IntersectionObserver(
    (entries) => {
      clearTimeout(timer);
      if (!entries.at(-1).isIntersecting) return;
      timer = setTimeout(() => {
        observer.disconnect();
        enter();
      }, 250);
    },
    { threshold: share },
  );
  observer.observe(element);
}

/**
 * A loop that draws only while the element is on the screen, and only for as long as `draw`
 * says that there is more to come. Gives a function that starts it again.
 */
export function loop(element, draw) {
  let frame = 0;
  let last = 0;
  let visible = false;

  function tick(now) {
    const elapsed = Math.min((now - last) / 1000, 0.05);
    last = now;
    frame = 0;
    if (draw(elapsed) && visible) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(element);
  return wake;
}

/** Gives a canvas as many points as its box has on this screen. */
export function fit(canvas, onSize) {
  const pen = canvas.getContext("2d");
  new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    onSize(width, height);
  }).observe(canvas);
  return pen;
}

/** The same "random" numbers on every visit, so that a drawing never surprises. */
export function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
