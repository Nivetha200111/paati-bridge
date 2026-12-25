import { clip, holdToTalk, join, player, turns, voice as loudness } from "./call.js";
import { face, talkWith } from "./faces.js";
import { Lines, clock, line, moodOf, play } from "./lines.js";

const $ = (id) => document.getElementById(id);
const delays = new Map();
let send;

const LOST = {
  hear: "She heard your voice, but the words weren't clear enough to translate.",
  "daily limit": "She heard your voice. Today's translations have run out.",
};

function print(turn) {
  const mine = turn.sender === "child";
  const who = `${mine ? "You" : "Paati"}, ${clock(turn, "en-IN")}`;
  const voice = !mine && play("Her voice", () => player.playNow(clip(turn.voice)));

  if (turn.own_english) {
    return line("english", {
      who,
      text: turn.own_english,
      under: "She said that in English, by herself. She's been practising.",
      actions: [voice],
    });
  }
  if (turn.text) {
    return line(moodOf(turn), {
      who,
      text: mine ? turn.heard : turn.text,
      under: mine ? turn.text : turn.heard,
      note: delays.get(turn.id),
      actions: [voice, !mine && play("In English", () => player.playNow(clip(turn.translation)))],
    });
  }
  const lost = mine
    ? LOST[turn.failed] ?? "She heard your voice, but the translation didn't work."
    : "That one couldn't be translated. Listen to her voice again.";
  const text = turn.failed ? lost : mine ? "She's hearing you now…" : "Paati is speaking…";
  return line(moodOf(turn), { who, text, actions: [voice] });
}

const say = (text) => ($("status").textContent = text);
const hint = (text) => ($("hint").textContent = text);
let lines;

$("join").addEventListener("click", async () => {
  $("join").disabled = true;
  try {
    send = await join({
      turn: (turn, past) => lines.put(turn, past),
      presence: (here) => say(here ? "Paati is here" : "Waiting for Paati to open her link"),
      offline: (lost) => lost && say("Connection lost. Trying again…"),
      demo: () => ($("demo").hidden = false),
      ended: () => {
        say("This call has ended. Start a new one from the home page.");
        $("talk").disabled = true;
      },
      delay(id, part, seconds) {
        const label = part === "voice" ? "voice" : "Tamil";
        const before = delays.get(id);
        delays.set(id, `${before ? `${before}, ` : "Reached her: "}${label} in ${seconds.toFixed(1)}s`);
        if (turns.has(id)) lines.put(turns.get(id));
      },
    });
    $("welcome").hidden = true;
    $("call").hidden = false;
    lines = new Lines($("call"), {
      print,
      first: () => line("child", { who: "Ready", text: "Say hello", under: "She hears your voice first, then the Tamil." }),
      words: { line: "Line" },
    });
  } catch (error) {
    console.error(error);
    $("join").disabled = false;
    $("problem").textContent = "The microphone is blocked. Allow it in your browser settings, then try again.";
  }
});

const link = `${location.origin}${location.pathname.replace(/child$/, "paati")}`;
$("invite").addEventListener("click", async () => {
  const text = "பாட்டி, இதைத் தொட்டு என்கூட பேசுங்க";
  if (navigator.share) {
    await navigator.share({ text, url: link }).catch(() => {});
  } else {
    await navigator.clipboard.writeText(link);
    $("invite").textContent = "Link copied";
  }
});

holdToTalk($("talk"), {
  onStart() {
    hint("Let go to send");
    lines.lay(line("child", { who: "You", text: "Go on, she's all ears" }));
  },
  async onDone(wav, releasedAt) {
    lines.lift();
    hint(wav ? "Hold to talk" : "Keep holding while you talk");
    if (wav) await send(wav, releasedAt);
  },
  onError(error) {
    console.error(error);
    lines.lift();
    hint("That didn't send. Try again.");
  },
});

// Whoever you are about to talk to is already waiting.
document.getElementById("waiting").append(face("paati"));
talkWith(loudness);
