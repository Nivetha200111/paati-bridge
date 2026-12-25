import { button, clip, element, holdToTalk, join, player, prepareLine, voice as loudness } from "./call.js";
import { face, talkWith, wear } from "./faces.js";
import { Lines, clock, fit, line, moodOf, play } from "./lines.js";

const $ = (id) => document.getElementById(id);
const SAVED = "paati-bridge-my-english";
const TRIES = 3; // How many tries bring her sunglasses all the way down. Nothing judges them.
const LONGEST_LINE = 10; // Words. Longer lines are too much to learn at once.
let send;
let current = null; // The line open in the practice sheet.
let tries = 0;
let ready = null; // The line she is about to say to her grandchild.
let lines;

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(SAVED)) ?? [];
  } catch {
    return [];
  }
};
const store = (lines) => {
  localStorage.setItem(SAVED, JSON.stringify(lines));
  showSaved();
};

const HOLD = "அழுத்திப் பிடிச்சு பேசுங்க";
const say = (text) => ($("status").textContent = text);
const hint = (text) => ($("hint").textContent = text);

function print(turn) {
  const mine = turn.sender === "paati";
  const who = `${mine ? "நீங்க" : "பேரப்பிள்ளை"}, ${clock(turn, "ta-IN")}`;
  const voice = !mine && play("அவங்க குரல்", () => player.playNow(clip(turn.voice)));

  if (turn.own_english) {
    return line("english", { who, text: turn.own_english, lang: "en", under: "நீங்களே இங்கிலீஷ்ல சொன்னீங்க!" });
  }
  if (turn.text) {
    const short = turn.text.split(/\s+/).length <= LONGEST_LINE;
    return line(moodOf(turn), {
      who,
      text: mine ? turn.heard : turn.text,
      actions: mine
        ? [short && turn.translation && button("do learn", "இங்கிலீஷ்ல பழகலாம்", () => openPractice(turn.id))]
        : [play("தமிழ்ல கேட்க", () => player.playNow(clip(turn.translation))), voice],
    });
  }
  const lost = mine ? "மொழிபெயர்க்க முடியல. ஆனா உங்க குரல் அங்க கேட்டுச்சு." : "இதை மொழிபெயர்க்க முடியல.";
  const text = turn.failed ? lost : mine ? "உங்க குரல் போயிட்டு இருக்கு…" : "பேசிட்டு இருக்காங்க…";
  return line(moodOf(turn), { who, text, actions: [voice] });
}

const toDataUrl = (buffer) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(new Blob([buffer]));
  });

async function openPractice(turnId) {
  const before = $("status").textContent;
  say("தயார் ஆகுது…");
  try {
    const line = await prepareLine(turnId);
    // Kept with the line, so she can practise long after this call is over.
    line.audio = await toDataUrl(await clip(line.clip)());
    delete line.clip;
    say(before);
    openSheet(line);
  } catch (error) {
    console.error(error);
    say("இப்போ முடியல. கொஞ்ச நேரம் கழிச்சு பாருங்க.");
  }
}

function openSheet(line) {
  current = line;
  tries = 0;
  $("coach").replaceChildren(face("paati", 0));
  $("slips").close();
  $("letters").replaceChildren(element("p", "", line.tamil_letters));
  $("tamil").textContent = line.tamil;
  $("keep").hidden = saved().some((s) => s.english === line.english);
  $("practice").showModal();
  fit($("letters"));
  listen();
}

const listen = () => player.playNow(async () => (await fetch(current.audio)).arrayBuffer());

function showSaved() {
  const kept = saved();
  $("open-slips").hidden = !kept.length;
  $("open-slips").textContent = `😎 ${kept.length}`;
  $("open-slips").ariaLabel = `என் இங்கிலீஷ் ${kept.length}`;
  $("saved-lines").replaceChildren(
    ...kept.map((line) => {
      const row = element("li");
      row.append(
        button("words", line.tamil_letters, () => openSheet(line)),
        button("say", "இப்போ சொல்றேன்", () => getReady(line))
      );
      return row;
    })
  );
}

/** Her line fills the screen, so she can read it while she says it. */
function getReady(practised) {
  ready = practised;
  $("slips").close();
  lines.lay(
    line("english", {
      who: "இங்கிலீஷ்ல சொல்லுங்க",
      text: practised.tamil_letters,
      under: practised.tamil,
      actions: [button("do", "வேண்டாம்", notReady)],
    })
  );
  $("open-slips").hidden = true;
  hint("அழுத்திப் பிடிச்சு சொல்லுங்க");
  $("talk").focus();
}

function notReady() {
  if (ready) lines.lift();
  ready = null;
  hint(HOLD);
  showSaved();
}

$("join").addEventListener("click", async () => {
  $("join").disabled = true;
  try {
    send = await join({
      turn: (turn, past) => lines.put(turn, past),
      presence: (here) => say(here ? "பேரப்பிள்ளை வந்தாச்சு" : "பேரப்பிள்ளை இன்னும் வரல"),
      offline: (lost) => lost && say("இணைப்பு போயிடுச்சு. மறுபடியும் முயற்சி பண்ணுது…"),
      demo: () => ($("demo").hidden = false),
      ended: () => {
        say("இந்த அழைப்பு முடிஞ்சிடுச்சு. புது லிங்க் கேளுங்க.");
        $("talk").disabled = true;
      },
      delay: () => {},
    });
    $("welcome").hidden = true;
    $("call").hidden = false;
    lines = new Lines($("call"), {
      print,
      first: () => line("paati", { who: "தயார்", text: "சொல்லுங்க பாட்டி", under: "கீழ அழுத்திப் பிடிச்சு பேசுங்க" }),
      words: { line: "வரி" },
    });
    showSaved();
  } catch (error) {
    console.error(error);
    $("join").disabled = false;
    $("problem").textContent = "மைக் வேலை செய்யல. மைக்குக்கு அனுமதி குடுங்க.";
  }
});

holdToTalk($("talk"), {
  onStart() {
    hint("பேசி முடிச்சதும் விடுங்க");
    if (!ready) lines.lay(line("paati", { who: "நீங்க", text: "சொல்லுங்க, கேட்டுட்டு இருக்கு" }));
  },
  async onDone(wav, releasedAt) {
    if (!ready) lines.lift();
    if (!wav) return hint("பேசும்போது அழுத்திப் பிடிச்சுக்கோங்க");
    const line = ready;
    await send(wav, releasedAt, line?.english);
    notReady();
  },
  onError(error) {
    console.error(error);
    if (!ready) lines.lift();
    hint("போகல. மறுபடியும் சொல்லுங்க.");
  },
});

holdToTalk($("try"), {
  async onDone(wav) {
    if (!wav) return;
    // She hears herself back. The recording never leaves this phone.
    player.playNow(() => wav.arrayBuffer());
    tries += 1;
    wear($("coach").firstElementChild, Math.min(1, tries / TRIES));
  },
  onError: console.error,
});

$("listen").addEventListener("click", listen);
$("keep").addEventListener("click", () => {
  store([...saved(), current].slice(-20));
  $("practice").close();
});
$("close").addEventListener("click", () => $("practice").close());
new ResizeObserver(() => fit($("letters"))).observe($("letters"));
$("open-slips").addEventListener("click", () => $("slips").showModal());
$("close-slips").addEventListener("click", () => $("slips").close());

// Whoever she is about to talk to is already waiting.
$("waiting").append(face("child"));
talkWith(loudness);
