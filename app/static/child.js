import { button, clip, element, holdToTalk, join, player, turns } from "./call.js";

const $ = (id) => document.getElementById(id);
const delays = new Map();
let send;

const FAILED = {
  hear: "Paati heard your voice, but the words weren't clear enough to translate.",
  "daily limit": "Paati heard your voice. Today's translations have run out.",
};

function show(turn) {
  const mine = turn.sender === "child";
  const row = element("li", `line ${mine ? "mine" : "theirs"}`);
  row.id = `turn-${turn.id}`;

  if (turn.own_english) {
    row.classList.add("herself");
    row.append(
      element("p", "tag", "Paati said this herself"),
      element("p", "big", turn.own_english),
      element("p", "small", "No translator. She practised it for you.")
    );
  } else if (turn.text) {
    row.append(
      element("p", "big", mine ? turn.heard : turn.text),
      element("p", "small", mine ? turn.text : turn.heard)
    );
    row.lastChild.lang = "ta";
  } else if (turn.failed) {
    const lost = mine ? FAILED[turn.failed] ?? "Paati heard your voice, but the translation didn't work." : "";
    row.append(element("p", "small", lost || "That one couldn't be translated. Play her voice again?"));
  } else {
    row.append(element("p", "small waiting", mine ? "Paati is hearing your voice…" : "Paati is speaking…"));
  }

  if (!mine) {
    const tools = element("div", "tools");
    tools.append(button("quiet", "Her voice", () => player.playNow(clip(turn.voice))));
    if (turn.translation) {
      tools.append(button("quiet", "In English", () => player.playNow(clip(turn.translation))));
    }
    row.append(tools);
  }
  if (delays.has(turn.id)) row.append(element("p", "delay", delays.get(turn.id)));

  const old = $(row.id);
  if (old) old.replaceWith(row);
  else $("lines").append(row);
  $("empty").hidden = true;
  row.scrollIntoView({ block: "end", behavior: "smooth" });
}

const say = (text) => ($("status").textContent = text);

$("join").addEventListener("click", async () => {
  $("join").disabled = true;
  try {
    send = await join({
      turn: show,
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
        if (turns.has(id)) show(turns.get(id));
      },
    });
    $("welcome").hidden = true;
    $("call").hidden = false;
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
  onStart: () => ($("hint").textContent = "Listening. Let go to send."),
  async onDone(wav, releasedAt) {
    $("hint").textContent = wav ? "Hold to talk" : "Hold the button while you talk";
    if (wav) await send(wav, releasedAt);
  },
  onError(error) {
    console.error(error);
    $("hint").textContent = "That didn't send. Try again.";
  },
});
