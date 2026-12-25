// One line fills the screen at a time. Its colour says who spoke, and in whose language.

import { button, element } from "./call.js";
import { face, shower, wear } from "./faces.js";

const PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z"/></svg>';

/** Sets text as large as its box allows, up to a size that still reads as speech. */
export function fit(box) {
  const text = box.firstElementChild;
  if (!text || !box.clientHeight) return;
  let size = Math.min(box.clientWidth * 0.21, 120);
  const tooBig = () => text.offsetHeight > box.clientHeight || text.scrollWidth > box.clientWidth;
  do {
    text.style.fontSize = `${size}px`;
    size *= 0.95;
  } while (size > 18 && tooBig());
}

export function play(label, onClick) {
  const node = button("do", "", onClick);
  node.innerHTML = PLAY;
  node.append(label);
  return node;
}

/** `mood` is paati, child or english: the colour of the whole screen. */
export function line(mood, { who, text, lang, under, note, actions = [] }) {
  const node = element("article", "line");
  node.dataset.mood = mood;
  const box = element("div", "big");
  const spoken = element("p");
  text.split(" ").forEach((word, i) => {
    const piece = element("span", "word", word);
    piece.style.setProperty("--i", i);
    spoken.append(i ? " " : "", piece);
  });
  box.append(spoken);
  if (lang) box.lang = lang;
  node.append(element("p", "who", who), box);
  if (under) node.append(under instanceof Node ? under : element("p", "under", under));
  if (note) node.append(element("p", "note", note));
  const row = element("div", "actions");
  row.append(...actions.filter(Boolean));
  if (row.childElementCount) node.append(row);
  return node;
}

export const clock = (turn, locale) =>
  new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(turn.spoken_at));

export const moodOf = (turn) => (turn.own_english ? "english" : turn.sender);

export class Lines {
  #turns = [];
  #at = -1;
  #over = null;

  /** `app` is the whole call screen. `print` turns a turn into a line. */
  constructor(app, { print, first, words }) {
    this.app = app;
    this.stage = app.querySelector(".stage");
    this.strip = app.querySelector(".strip");
    this.seat = app.querySelector(".seat");
    this.print = print;
    this.first = first;
    this.words = words;
    const refit = () => this.stage.querySelectorAll(".big").forEach(fit);
    new ResizeObserver(refit).observe(this.stage);
    document.fonts?.ready.then(refit);
    this.show();
  }

  put(turn, past = false) {
    const known = this.#turns.findIndex((t) => t.id === turn.id);
    if (known >= 0) {
      this.#turns[known] = turn;
      if (known === this.#at) this.show();
      return;
    }
    this.#turns.push(turn);
    this.#at = this.#turns.length - 1;
    this.show(!past);
  }

  /** Shows something over the conversation, until lift() is called. */
  lay(node) {
    this.#over = node;
    this.show(true);
  }

  lift() {
    this.#over = null;
    this.show();
  }

  /** Seats whoever is talking behind the button. Her sunglasses are for English only. */
  #cast(mood) {
    const who = mood === "child" ? "child" : "paati";
    let seated = this.seat.firstElementChild;
    if (seated?.dataset.who !== who) {
      seated = face(who);
      this.seat.replaceChildren(seated);
    }
    // Start them up on her hair, so they visibly drop.
    if (mood === "english" && !seated.classList.contains("cool")) {
      wear(seated, 0);
      seated.getBoundingClientRect();
      wear(seated, 1);
    } else if (mood !== "english") {
      wear(seated);
    }
  }

  show(arriving = false) {
    const turn = this.#turns[this.#at];
    const node = this.#over ?? (turn ? this.print(turn) : this.first());
    node.classList.toggle("arriving", arriving);
    this.app.dataset.mood = node.dataset.mood;
    this.stage.replaceChildren(node);
    this.#cast(node.dataset.mood);
    if (arriving && turn?.own_english && !this.#over) shower(this.app);
    node.querySelectorAll(".big").forEach(fit);

    // The conversation so far, one bar per line. Tap one to go back to it.
    this.strip.hidden = Boolean(this.#over) || this.#turns.length < 2;
    this.strip.replaceChildren(
      ...this.#turns.slice(-14).map((t) => {
        const at = this.#turns.indexOf(t);
        const bar = button("", "", () => {
          this.#at = at;
          this.show();
        });
        bar.dataset.mood = moodOf(t);
        bar.ariaLabel = `${this.words.line} ${at + 1}`;
        if (at === this.#at) bar.ariaCurrent = "true";
        return bar;
      })
    );
  }
}
