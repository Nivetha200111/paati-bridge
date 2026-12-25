// Fills the style sheet with the app's own parts, so it always matches the app.

import { button, element } from "./call.js";
import { face } from "./faces.js";
import { fit, line, play } from "./lines.js";

const nothing = () => {};

function talk(label, loud = false) {
  const node = element("button", `talk${loud ? " on" : ""}`);
  node.type = "button";
  const wave = element("span", "wave");
  for (let i = 0; i < 27; i += 1) {
    const bar = element("i");
    const level = loud ? Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31)) : 0;
    bar.style.setProperty("--level", level.toFixed(2));
    wave.append(bar);
  }
  node.append(wave, element("span", "", label));
  return node;
}

function strip(moods) {
  const node = element("div", "strip");
  moods.forEach((mood, i) => {
    const bar = button("", "", nothing);
    bar.dataset.mood = mood;
    bar.ariaLabel = `Line ${i + 1}`;
    if (i === moods.length - 1) bar.ariaCurrent = "true";
    node.append(bar);
  });
  return node;
}

function part(mood, title, ...nodes) {
  const node = element("div", "part");
  node.dataset.mood = mood;
  node.append(element("p", "who", title), ...nodes);
  return node;
}

function seat(who, shades, mouth = 0) {
  const node = element("div", "seat");
  const seated = face(who, shades);
  seated.style.setProperty("--mouth", mouth);
  node.append(seated);
  return node;
}

function phone(caption, { mood, paati, status, moods, said, hold, loud }) {
  const app = element("div", `app${paati ? " paati" : ""}`);
  app.dataset.mood = mood;
  if (paati) app.lang = "ta";
  const top = element("div", "top");
  top.append(element("p", "", status));
  const stage = element("div", "stage");
  stage.append(line(mood, said));
  app.append(top, strip(moods), stage);
  app.append(seat(mood === "child" ? "child" : "paati", mood === "english" ? 1 : undefined, loud ? 0.8 : 0), talk(hold, loud));
  const figure = element("figure");
  figure.append(app, element("figcaption", "", caption));
  return figure;
}

function practice() {
  const panel = element("div", "panel paati");
  panel.lang = "ta";
  const top = element("div", "top");
  top.append(element("p", "", "ரகசியப் பயிற்சி. யாருக்கும் கேட்காது"), button("close", "மூடு", nothing));
  const letters = element("div", "big");
  letters.append(element("p", "", "டிட் யூ ஈட், டியர்?"));
  const actions = element("div", "actions");
  actions.append(button("do", "மெதுவா கேளுங்க", nothing), button("do learn", "வெச்சுக்கலாம்", nothing));
  panel.append(
    top,
    letters,
    element("p", "under", "சாப்டியா கண்ணா?"),
    actions,
    seat("paati", 0.66),
    talk("சொல்லிப் பாருங்க")
  );
  const figure = element("figure");
  figure.append(panel, element("figcaption", "", "Her phone: practising in private"));
  return figure;
}

document.getElementById("faces").append(
  ...[
    ["paati", "Listening", "paati"],
    ["paati", "Talking: her mouth follows her real voice", "paati", undefined, 0.9],
    ["paati", "Practising: each try brings the sunglasses down", "paati", 0.5],
    ["english", "Ready: she is about to say it in English", "paati", 1, 0.6],
    ["child", "The grandchild, who does the same", "child", undefined, 0.8],
  ].map(([mood, title, who, shades, mouth]) => part(mood, title, seat(who, shades, mouth)))
);

document.getElementById("parts").append(
  part("paati", "Hold to talk, at rest", talk("Hold to talk")),
  part("child", "While speaking, it draws your voice", talk("Let go to send", true)),
  part("child", "Listen again", play("Her voice", nothing), play("In English", nothing)),
  part("paati", "The way into English is always pink", button("do learn", "இங்கிலீஷ்ல பழகலாம்", nothing)),
  part("child", "The call so far. Tap a bar to go back", strip(["paati", "child", "paati", "english", "child"]))
);

document.getElementById("phones").append(
  phone("Your phone: Paati speaks", {
    mood: "paati",
    status: "Paati is here",
    moods: ["paati", "child", "paati"],
    said: {
      who: "Paati, 6:42 pm",
      text: "When will you come home?",
      under: "எப்ப வீட்டுக்கு வருவ?",
      actions: [play("Her voice", nothing), play("In English", nothing)],
    },
    hold: "Hold to talk",
  }),
  phone("Your phone: you answer", {
    mood: "child",
    status: "Paati is here",
    moods: ["paati", "child", "paati", "child"],
    said: { who: "You, 6:43 pm", text: "I will come in January!", under: "ஜனவரில வர்றேன்!" },
    hold: "Let go to send",
    loud: true,
  }),
  phone("Your phone: she says it herself", {
    mood: "english",
    status: "Paati is here",
    moods: ["paati", "child", "paati", "child", "english"],
    said: {
      who: "Paati, 6:51 pm",
      text: "Did you eat, dear?",
      under: "She said that in English, by herself. She's been practising.",
      actions: [play("Her voice", nothing)],
    },
    hold: "Hold to talk",
  }),
  phone("Her phone: her own line", {
    mood: "paati",
    paati: true,
    status: "பேரப்பிள்ளை வந்தாச்சு",
    moods: ["child", "paati"],
    said: {
      who: "நீங்க, 6:42",
      text: "சாப்டியா கண்ணா?",
      actions: [button("do learn", "இங்கிலீஷ்ல பழகலாம்", nothing)],
    },
    hold: "அழுத்திப் பிடிச்சு பேசுங்க",
  }),
  practice(),
  phone("Her phone: ready to surprise you", {
    mood: "english",
    paati: true,
    status: "பேரப்பிள்ளை வந்தாச்சு",
    moods: ["child", "paati", "child"],
    said: {
      who: "இங்கிலீஷ்ல சொல்லுங்க",
      text: "டிட் யூ ஈட், டியர்?",
      under: "சாப்டியா கண்ணா?",
      actions: [button("do", "வேண்டாம்", nothing)],
    },
    hold: "அழுத்திப் பிடிச்சு சொல்லுங்க",
  })
);

const refit = () => document.querySelectorAll(".phones .big").forEach(fit);
refit();
document.fonts?.ready.then(refit);
addEventListener("resize", refit);
