import { panels } from "./panels.js";
import { calm } from "./shared.js";
import { aisle } from "./aisle.js";
import { cadence } from "./cadence.js";
import { codeviva } from "./codeviva.js";
import { field } from "./field.js";
import { meritgate } from "./meritgate.js";
import { nexora } from "./nexora.js";

const all = (selector) => document.querySelectorAll(selector);

// The banner and the contact details, with a lamp that follows the pointer

for (const banner of all("[data-panels]")) {
  const lit = banner.querySelector("h1, .address a");
  let box;
  const place = () => (box = { x: lit.offsetLeft, y: lit.offsetTop });
  place();
  new ResizeObserver(place).observe(banner);
  panels(banner, {
    arrives: banner.dataset.panels === "contact",
    still: calm(),
    onLight(x, y) {
      lit.style.setProperty("--x", `${Math.round(x - box.x)}px`);
      lit.style.setProperty("--y", `${Math.round(y - box.y)}px`);
    },
  });
}

// Demos

const demos = { nexora, cadence, aisle, codeviva, meritgate };
for (const root of all("[data-demo]")) {
  try {
    demos[root.dataset.demo](root);
  } catch (error) {
    console.error(`The ${root.dataset.demo} demo did not start:`, error); // the page is fine without it
  }
}
all("[data-field]").forEach(field);

// Things that light up once, when they come into view

const seen = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("seen");
      seen.unobserve(entry.target);
    }
  },
  { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
);
all(".sweep, .shot, .row").forEach((element) => seen.observe(element));

// The bar: your name appears once you leave the first screen, and a line shows how far you have read

const bar = document.querySelector("[data-bar]");
const hero = document.querySelector(".hero");
const everything = [...bar.querySelectorAll("nav a")].map((link) => ({ link, section: document.querySelector(link.hash) }));
let queued = false;

function read() {
  queued = false;
  const parts = everything.filter(({ link }) => link.offsetParent); // a phone has no room for all of them
  bar.classList.toggle("away", hero.getBoundingClientRect().bottom < innerHeight * 0.45);
  const line = innerHeight * 0.4; // a section counts once it has come up to here
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  let current = null;
  for (const part of parts) if (part.section.getBoundingClientRect().top <= line) current = part;
  if (atEnd) current = parts.at(-1);
  parts.forEach((part, index) => {
    const from = part.section.getBoundingClientRect().top;
    const next = parts[index + 1]?.section.getBoundingClientRect().top ?? part.section.getBoundingClientRect().bottom;
    const share = part !== current ? 0 : atEnd ? 1 : Math.min(1, Math.max(0.04, (line - from) / (next - from)));
    part.link.style.setProperty("--read", share.toFixed(3));
    if (part === current) part.link.setAttribute("aria-current", "true");
    else part.link.removeAttribute("aria-current");
  });
}

function queue() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(read);
}
addEventListener("scroll", queue, { passive: true });
addEventListener("resize", queue);
read();

// Skills: which ones a project used

const used = document.querySelector("[data-used]");
const skills = document.querySelector("[data-skills]");
used.hidden = false;
used.addEventListener("click", ({ target }) => {
  const button = target.closest("button");
  if (!button) return;
  const on = button.getAttribute("aria-pressed") !== "true";
  for (const other of used.querySelectorAll("button")) other.setAttribute("aria-pressed", String(on && other === button));
  skills.classList.toggle("chosen", on);
  const names = [];
  for (const skill of skills.querySelectorAll("li")) {
    const match = on && (skill.dataset.in ?? "").split(" ").includes(button.value);
    skill.classList.toggle("on", match);
    if (match) names.push(skill.textContent);
  }
  used.querySelector("[data-live]").textContent = on ? `${button.textContent}: ${names.join(", ")}` : "All skills are shown.";
});

// Copy email

for (const button of all("[data-copy]")) {
  if (!navigator.clipboard) continue;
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
}
