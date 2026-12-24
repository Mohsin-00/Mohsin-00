// MeritGate checks a CV: first it hides who it is, then it compares the skills with the job.
//
// The people are made up. What is hidden, which skills are found and the match in percent are
// what parseAndRedactCv() in MeritGate's repository gives for these texts and this job.

import { calm, stage, wait, whenSeen } from "./shared.js";

const JOB = ["React", "TypeScript", "Node.js", "PostgreSQL", "REST APIs"];

// {hidden} and [skill of the job]
const PEOPLE = [
  {
    id: "CAND-53817",
    text: `{Taha Siddiqui}
{taha.siddiqui@example.test}
{+92 300 0000168}
{linkedin.com/in/taha-siddiqui-example}
# Experience
Web developer, {2022} - 2026
Moved an old shop to [React] and [TypeScript]
Wrote the [REST APIs] of its app in [Node.js]
Trained two new colleagues
# Education
BS Software Engineering
{Example Institute of Technology}, {2022}`,
  },
  {
    id: "CAND-52447",
    text: `{Usman Tariq}
{usman.tariq@example.test}
{+92 300 0000117}
{linkedin.com/in/usman-tariq-example}
# Experience
Junior web developer, {2025} - 2026
Built pages for a clothing shop in [React]
Wrote small tools in [Node.js] and Python
Answered questions from the shop's staff
# Education
BS Information Technology
{Example College}, {2025}`,
  },
  {
    id: "CAND-52310",
    text: `{Hira Javed}
{hira.javed@example.test}
{+92 300 0000142}
{linkedin.com/in/hira-javed-example}
# Experience
Full stack developer, {2021} - 2026
Built a booking site in [React] and [TypeScript]
Wrote its [REST APIs] in [Node.js] on [PostgreSQL]
Cut the loading time of the search by 40%
# Education
BS Computer Science
{Example University}, {2021}`,
  },
];

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** One line of a CV, with the hidden parts and the skills as elements of their own. */
function line(text, id, first) {
  const heading = text.startsWith("# ");
  const node = make(heading ? "h5" : "p", first ? "name" : "");
  for (const piece of (heading ? text.slice(2) : text).split(/({[^}]+}|\[[^\]]+\])/)) {
    if (piece[0] === "{") {
      const cover = make("span", "cover", piece.slice(1, -1));
      cover.dataset.id = first ? id : "";
      node.append(cover);
    } else if (piece[0] === "[") {
      const skill = make("span", "skill", piece.slice(1, -1));
      skill.dataset.skill = piece.slice(1, -1);
      node.append(skill);
    } else {
      node.append(piece);
    }
  }
  return node;
}

export function meritgate(root) {
  const { button, hold, say } = stage(root, () => check(!calm()));
  const desk = root.querySelector("[data-desk]");

  const sheet = make("div", "sheet");
  const job = make("div", "job");
  const wanted = make("div");
  const needs = make("ul", "needs");
  needs.append(...JOB.map((skill) => make("li", "", skill)));
  wanted.append(make("p", "caption", "The job asks for"), needs);
  const ranked = make("div");
  const ranking = make("ul", "ranking");
  ranked.append(make("p", "caption", "Candidates, best match first"), ranking);
  job.append(wanted, ranked);
  desk.append(sheet, job);

  let next = 0;
  let checked = 0; // how many are in the ranking
  let started = false;

  function lay({ id, text }) {
    sheet.replaceChildren(...text.split("\n").map((words, index) => line(words, id, index === 0)));
    for (const need of needs.children) need.classList.remove("found");
  }

  /** Puts the candidate where the match says, and lets the others make room. */
  function rank(person, match, slowly) {
    const before = new Map([...ranking.children].map((row) => [row, row.offsetTop]));
    const row = make("li");
    const meter = make("span", "meter");
    row.append(make("span", "", person.id), make("b", "", `${match}%`), meter);
    row.dataset.match = match;
    const below = [...ranking.children].find((other) => Number(other.dataset.match) < match);
    ranking.insertBefore(row, below ?? null);
    if (slowly) {
      meter.getBoundingClientRect(); // so that the bar grows from nothing
      for (const [other, top] of before) {
        const moved = top - other.offsetTop;
        if (moved) other.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: 450, easing: "cubic-bezier(.3, .7, .2, 1)" });
      }
      row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    }
    meter.style.setProperty("--match", `${match}%`);
  }

  async function check(slowly) {
    hold(true);
    started = true;
    if (next === 0) {
      ranking.replaceChildren();
      checked = 0;
    }
    const person = PEOPLE[next];
    const pause = (seconds) => (slowly ? wait(seconds) : null);

    lay(person);
    if (slowly) {
      say("A CV comes in, with a name, contact details and a school.");
      sheet.animate(
        [{ clipPath: "polygon(0 0, 0 0, 0 100%, 0 100%)" }, { clipPath: "polygon(0 0, 160% 0, 100% 100%, 0 100%)" }],
        { duration: 600, easing: "cubic-bezier(.3, .7, .2, 1)" },
      );
    }
    await pause(checked ? 0.9 : 1.4);

    if (slowly) say("Everything that shows who it is gets hidden.");
    for (const cover of sheet.querySelectorAll(".cover")) {
      cover.classList.add("shut");
      await pause(0.11);
    }
    await pause(0.55);

    if (slowly) say("Then the skills are compared with the job.");
    const found = new Set();
    for (const skill of sheet.querySelectorAll(".skill")) {
      skill.classList.add("found");
      found.add(skill.dataset.skill);
      needs.children[JOB.indexOf(skill.dataset.skill)].classList.add("found");
      await pause(0.24);
    }
    await pause(0.35);

    const match = Math.round((found.size / JOB.length) * 100);
    rank(person, match, slowly);
    checked += 1;
    const missing = JOB.filter((skill) => !found.has(skill));
    say(
      `${person.id} has ${found.size} of the 5 skills, a match of ${match}%. ` +
        (missing.length ? `Not in the CV: ${missing.join(", ")}.` : "Nothing is missing."),
      true,
    );
    next = (next + 1) % PEOPLE.length;
    button.textContent = next ? "Check the next CV" : "Start over";
    hold(false);
  }

  button.textContent = "Check a CV";
  lay(PEOPLE[0]);
  say("Three people apply for the job. MeritGate gets their CVs ready for a fair review.");
  if (!calm()) whenSeen(desk, 0.5, () => started || check(true));
}
