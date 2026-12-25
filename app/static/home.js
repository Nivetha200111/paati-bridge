import { face, shower, talkWith, wear } from "./faces.js";

const app = document.querySelector(".app");
const paati = face("paati");
document.getElementById("poke").append(paati);

// What she says when poked. The last one is the whole point of the app.
const LINES = [
  ["சாப்டியா?", `That's "did you eat?" She'll ask. Every time.`],
  ["இளைச்சு போயிட்ட!", "You've got so thin! (You haven't.)"],
  ["எப்ப வருவ?", "When are you coming? She asked yesterday too."],
  ["I love you, da.", "She's been practising English. Don't tell her we told you."],
];
let at = 0;
let talkingUntil = performance.now() + 1200;
talkWith(() =>
  performance.now() < talkingUntil ? Math.abs(Math.sin(performance.now() / 70) * Math.sin(performance.now() / 190)) : 0
);

document.getElementById("poke").addEventListener("click", () => {
  at = (at + 1) % LINES.length;
  const [says, means] = LINES[at];
  const english = at === LINES.length - 1;
  document.getElementById("says").textContent = says;
  document.getElementById("says").lang = english ? "en" : "ta";
  document.getElementById("means").textContent = means;
  app.dataset.mood = english ? "english" : "paati";
  if (english) {
    wear(paati, 0);
    paati.getBoundingClientRect();
    wear(paati, 1);
    shower(app);
  } else wear(paati);
  talkingUntil = performance.now() + 1100;
});

const start = document.getElementById("start");

start.addEventListener("click", async () => {
  start.disabled = true;
  try {
    const response = await fetch("/api/rooms", { method: "POST" });
    if (!response.ok) throw new Error(response.status);
    location.href = `/call/${(await response.json()).code}/child`;
  } catch (error) {
    console.error(error);
    start.disabled = false;
    document.getElementById("problem").textContent = "Couldn't start a call. Try again in a moment.";
  }
});
