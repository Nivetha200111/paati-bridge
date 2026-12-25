// What both phones share: the connection, sending a voice, and the hold-to-talk button.

import { Microphone, Player, unlock } from "./audio.js";

const [, , code, role] = location.pathname.split("/");
const api = `/api/rooms/${code}`;

export const player = new Player();
export const microphone = new Microphone();
export const turns = new Map();

let speaking = false;
/** The loudness of whoever is talking: you while you hold the button, otherwise what is playing. */
export const voice = () => (speaking ? microphone.level() : player.level());

export const clip = (id) => async () => {
  const response = await fetch(`${api}/clips/${id}`);
  if (!response.ok) throw new Error("clip missing");
  return response.arrayBuffer();
};

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(className, text, onClick) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export async function prepareLine(turnId) {
  const response = await fetch(`${api}/turns/${turnId}/practice`, { method: "POST" });
  if (!response.ok) throw new Error("not ready");
  return response.json();
}

/**
 * Joins the call. `on` holds the page's handlers:
 * turn(turn, past), presence(bool), ended(), offline(bool), demo(), delay(part, seconds)
 */
export async function join(on) {
  await unlock();
  await microphone.open();
  const other = role === "paati" ? "child" : "paati";
  const released = new Map(); // When each of my lines left my mouth.
  const early = new Map(); // Played over there before my own upload had even returned.
  let socket;
  let wait = 500;

  const playIncoming = (turn, part) =>
    player.add(clip(turn[part]), () => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "playing", id: turn.id, part }));
      }
    });

  const handlers = {
    history({ turns: past, demo }) {
      if (demo) on.demo();
      for (const turn of past) {
        turns.set(turn.id, turn);
        on.turn(turn, true);
      }
    },
    turn({ turn }) {
      turns.set(turn.id, turn);
      on.turn(turn);
      if (turn.sender === other) playIncoming(turn, "voice");
    },
    translated({ turn }) {
      turns.set(turn.id, turn);
      on.turn(turn);
      if (turn.sender === other) playIncoming(turn, "translation");
    },
    failed({ turn }) {
      turns.set(turn.id, turn);
      on.turn(turn);
    },
    presence(message) {
      on.presence(message[other]);
    },
    playing({ id, part }) {
      const now = performance.now();
      if (released.has(id)) on.delay(id, part, (now - released.get(id)) / 1000);
      else early.set(id, { part, now });
    },
  };

  const connect = () => {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    socket = new WebSocket(`${scheme}://${location.host}/ws/${code}/${role}`);
    socket.onopen = () => {
      wait = 500;
      on.offline(false);
    };
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      handlers[message.type]?.(message);
    };
    socket.onclose = ({ code: reason }) => {
      if (reason === 4404) return on.ended();
      on.offline(true);
      setTimeout(connect, wait);
      wait = Math.min(wait * 2, 8000);
    };
  };
  connect();

  /** Sends a recording. `releasedAt` is when the speaker let go of the button. */
  return async function send(wav, releasedAt, ownEnglish = "") {
    const form = new FormData();
    form.append("audio", wav, "turn.wav");
    form.append("sender", role);
    form.append("own_english", ownEnglish);
    const response = await fetch(`${api}/turns`, { method: "POST", body: form });
    if (response.status === 404) on.ended();
    if (!response.ok) throw new Error(`send failed: ${response.status}`);
    const { id } = await response.json();
    released.set(id, releasedAt);
    const first = early.get(id);
    if (first) on.delay(id, first.part, (first.now - releasedAt) / 1000);
    early.delete(id);
  };
}

/** Hold to record, let go to finish. Works with a finger, a mouse, Space or Enter. */
export function holdToTalk(node, { onStart, onDone, onError }) {
  const bars = Array.from({ length: 27 }, () => element("i"));
  const wave = element("span", "wave");
  wave.append(...bars);
  node.prepend(wave);
  const levels = bars.map(() => 0);
  let recording = null;

  // The speaker's own voice, running across the button as they talk.
  const showLevel = () => {
    levels.shift();
    levels.push(recording ? microphone.level() : 0);
    if (!recording) levels.fill(0);
    bars.forEach((bar, i) => bar.style.setProperty("--level", levels[i].toFixed(2)));
    if (recording) requestAnimationFrame(showLevel);
  };

  const finish = () => {
    recording = null;
    speaking = false;
    node.classList.remove("on");
    player.hold(false);
  };

  const start = () => {
    if (recording || node.disabled) return;
    player.hold(true);
    let mine;
    try {
      mine = recording = microphone.record();
    } catch (error) {
      player.hold(false);
      return onError(error);
    }
    speaking = true;
    node.classList.add("on");
    onStart?.();
    showLevel();
    mine.done
      .then((wav) => {
        // The time limit can stop a recording while the button is still held.
        if (recording === mine) finish();
        return onDone(wav, mine.releasedAt ?? performance.now());
      })
      .catch((error) => {
        if (recording === mine) finish();
        onError(error);
      });
  };

  const stop = () => {
    if (!recording) return;
    recording.releasedAt = performance.now();
    recording.stop();
    finish();
  };

  node.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    node.setPointerCapture(event.pointerId);
    start();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    node.addEventListener(name, stop);
  }
  node.addEventListener("keydown", (event) => {
    if (![" ", "Enter"].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) start();
  });
  node.addEventListener("keyup", stop);
  node.addEventListener("blur", stop);
  node.addEventListener("contextmenu", (event) => event.preventDefault());
}
