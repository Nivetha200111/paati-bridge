import { button, clip, element, holdToTalk, join, player, prepareLine } from "./call.js";

const $ = (id) => document.getElementById(id);
const SAVED = "paati-bridge-my-english";
const LONGEST_LINE = 10; // Words. Longer lines are too much to learn at once.
let send;
let current = null; // The line open in the practice sheet.
let attempt = null; // Her last try. It never leaves this phone.
let ready = null; // The line she is about to say to her grandchild.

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

function show(turn) {
  const mine = turn.sender === "paati";
  const row = element("li", `line ${mine ? "mine" : "theirs"}`);
  row.id = `turn-${turn.id}`;

  if (turn.own_english) {
    row.classList.add("herself");
    row.append(element("p", "tag", "நீங்களே இங்கிலீஷ்ல சொன்னீங்க!"), element("p", "big", turn.own_english));
  } else if (turn.text) {
    row.append(element("p", "big", mine ? turn.heard : turn.text));
  } else if (turn.failed) {
    row.append(
      element("p", "small", mine ? "மொழிபெயர்க்க முடியல. ஆனா உங்க குரல் அங்க கேட்டுச்சு." : "இதை மொழிபெயர்க்க முடியல.")
    );
  } else {
    row.append(element("p", "small waiting", mine ? "உங்க குரல் போயிட்டு இருக்கு…" : "பேசிட்டு இருக்காங்க…"));
  }

  const tools = element("div", "tools");
  if (!mine) {
    if (turn.translation) tools.append(button("quiet", "தமிழ்ல கேட்க", () => player.playNow(clip(turn.translation))));
    tools.append(button("quiet", "அவங்க குரல்", () => player.playNow(clip(turn.voice))));
  } else if (turn.translation && turn.text.split(/\s+/).length <= LONGEST_LINE) {
    tools.append(button("quiet", "இதை இங்கிலீஷ்ல பழகலாம்", () => openPractice(turn.id)));
  }
  if (tools.childElementCount) row.append(tools);

  const old = $(row.id);
  if (old) old.replaceWith(row);
  else $("lines").append(row);
  $("empty").hidden = true;
  row.scrollIntoView({ block: "end", behavior: "smooth" });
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
  attempt = null;
  $("letters").textContent = line.tamil_letters;
  $("english").textContent = line.english;
  $("tamil").textContent = line.tamil;
  $("mine").hidden = true;
  $("try-hint").textContent = "அழுத்திப் பிடிச்சு சொல்லிப் பாருங்க";
  $("keep").hidden = saved().some((s) => s.english === line.english);
  $("practice").showModal();
  listen();
}

const listen = () => player.playNow(async () => (await fetch(current.audio)).arrayBuffer());

function showSaved() {
  const lines = saved();
  $("saved").hidden = !lines.length;
  $("saved-lines").replaceChildren(
    ...lines.map((line) => {
      const row = element("li");
      const words = button("words", line.tamil_letters, () => openSheet(line));
      row.append(words, button("say", "இப்போ சொல்றேன்", () => getReady(line)));
      return row;
    })
  );
}

function getReady(line) {
  ready = line;
  $("ready-letters").textContent = line.tamil_letters;
  $("ready").hidden = false;
  $("talk").classList.add("english");
  hint("அழுத்திப் பிடிச்சு, இங்கிலீஷ்ல சொல்லுங்க");
  $("talk").focus();
}

function notReady() {
  ready = null;
  $("ready").hidden = true;
  $("talk").classList.remove("english");
  hint(HOLD);
}

$("join").addEventListener("click", async () => {
  $("join").disabled = true;
  try {
    send = await join({
      turn: show,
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
    showSaved();
  } catch (error) {
    console.error(error);
    $("join").disabled = false;
    $("problem").textContent = "மைக் வேலை செய்யல. மைக்குக்கு அனுமதி குடுங்க.";
  }
});

holdToTalk($("talk"), {
  onStart: () => hint("கேட்டுட்டு இருக்கு… பேசி முடிச்சதும் விடுங்க"),
  async onDone(wav, releasedAt) {
    if (!wav) return hint("பேசும்போது அழுத்திப் பிடிச்சுக்கோங்க");
    const line = ready;
    await send(wav, releasedAt, line?.english);
    notReady();
  },
  onError(error) {
    console.error(error);
    hint("போகல. மறுபடியும் சொல்லுங்க.");
  },
});

holdToTalk($("try"), {
  async onDone(wav) {
    if (!wav) return;
    attempt = wav;
    $("mine").hidden = false;
    $("try-hint").textContent = "நல்லா இருக்கு! எத்தனை தடவை வேணும்னாலும் சொல்லலாம்";
    player.playNow(() => attempt.arrayBuffer());
  },
  onError: console.error,
});

$("listen").addEventListener("click", listen);
$("mine").addEventListener("click", () => player.playNow(() => attempt.arrayBuffer()));
$("keep").addEventListener("click", () => {
  store([...saved(), current].slice(-20));
  $("practice").close();
});
$("close").addEventListener("click", () => $("practice").close());
$("cancel-ready").addEventListener("click", notReady);
