// Paati and the grandchild, drawn in SVG. Their mouths move with whoever is really talking.

const EYES = (lx, rx, y, r) => `
  <g class="eyes" style="transform-origin:160px ${y}px">
    <circle cx="${lx}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${rx}" cy="${y}" r="${r}" fill="#fff"/>
    <g class="look"><circle cx="${lx}" cy="${y}" r="${r * 0.52}" fill="#2b0b2e"/><circle cx="${rx}" cy="${y}" r="${r * 0.52}" fill="#2b0b2e"/>
    <circle cx="${lx + 4}" cy="${y - 4}" r="3" fill="#fff"/><circle cx="${rx + 4}" cy="${y - 4}" r="3" fill="#fff"/></g>
  </g>`;

const MOUTH = (teeth) => `
  <path d="M126 211Q160 236 194 211" fill="none" stroke="#5a0f2b" stroke-width="7" stroke-linecap="round"/>
  <g class="mouth"><path d="M124 209Q160 222 196 209Q192 253 160 253Q128 253 124 209Z" fill="#5a0f2b"/>
  <path d="M141 243Q160 226 179 243Q171 253 160 253Q149 253 141 243Z" fill="#ff7a9c"/>${teeth}</g>`;

const SHADES = `
  <g class="shades"><path d="M66 140h188" stroke="#111" stroke-width="9" stroke-linecap="round"/>
  <path d="M80 138h70q5 0 4 7l-6 27q-5 19-29 19-27 0-33-20l-8-26q-2-7 2-7zM240 138h-70q-5 0-4 7l6 27q5 19 29 19 27 0 33-20l8-26q2-7-2-7z" fill="#111"/>
  <path d="M96 148l-6 0 12 30M112 148l10 26M186 148l-6 0 12 30M202 148l10 26" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".45"/></g>`;

const jasmine = [112, 124, 137, 151, 165, 179, 192, 204]
  .map((x, i) => `<circle cx="${x}" cy="${72 - Math.sin((i / 7) * Math.PI) * 12}" r="8" fill="${i % 2 ? "#fff" : "#fff3d6"}"/>`)
  .join("");

const PAATI = `
  <path d="M8 340C14 282 84 258 160 258S306 282 312 340Z" fill="#12b5a6"/>
  <path d="M132 226h56v36q-28 24-56 0z" fill="#9c5a35"/>
  <path d="M62 276Q150 280 214 344" stroke="#c8055c" stroke-width="26" fill="none"/>
  <path d="M62 276Q150 280 214 344" stroke="#ffb000" stroke-width="6" stroke-dasharray="3 11" stroke-linecap="round" fill="none"/>
  <g class="bounce"><g class="head">
    <circle cx="160" cy="38" r="35" fill="#e4dfea"/><path d="M138 28q22-18 44 0M134 42q26-18 52 0" stroke="#c0b8ca" stroke-width="4" fill="none"/>
    <ellipse cx="160" cy="150" rx="101" ry="100" fill="#e4dfea"/>
    <circle cx="64" cy="172" r="17" fill="#b06a40"/><circle cx="256" cy="172" r="17" fill="#b06a40"/>
    <g class="ring" fill="#ffcf3f" stroke="#a86a00" stroke-width="2"><circle cx="61" cy="191" r="6"/><path d="M46 212q1-13 15-13t15 13q-15 6-30 0z"/><circle cx="51" cy="219" r="3.5"/><circle cx="61" cy="221" r="3.5"/><circle cx="71" cy="219" r="3.5"/><circle cx="259" cy="191" r="6"/><path d="M244 212q1-13 15-13t15 13q-15 6-30 0z"/><circle cx="249" cy="219" r="3.5"/><circle cx="259" cy="221" r="3.5"/><circle cx="269" cy="219" r="3.5"/></g>
    <path d="M74 150C74 92 110 74 160 74S246 92 246 150C246 226 208 264 160 264S74 226 74 150Z" fill="#c07a4d"/>
    <path d="M68 156C64 92 108 62 160 62S256 92 252 156C240 112 204 98 160 84 116 98 80 112 68 156Z" fill="#e4dfea"/>
    ${jasmine}
    <circle cx="160" cy="114" r="9" fill="#c8055c"/>
    <g class="brows" stroke="#9a90a6" stroke-width="8" stroke-linecap="round" fill="none"><path d="M96 126q20-14 40-4"/><path d="M184 122q20-10 40 4"/></g>
    ${EYES(118, 202, 156, 19)}
    <g class="specs" fill="none" stroke="#2b0b2e" stroke-width="7"><circle cx="118" cy="156" r="29"/><circle cx="202" cy="156" r="29"/><path d="M147 152q13-10 26 0"/></g>
    <path d="M154 172q-12 20 0 24 6 2 12 0 12-4 0-24" stroke="#96532e" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="145" cy="189" r="4.5" fill="#ffcf3f"/><circle cx="175" cy="189" r="4.5" fill="#ffcf3f"/>
    <circle cx="92" cy="204" r="15" fill="#e0507a" opacity=".4"/><circle cx="228" cy="204" r="15" fill="#e0507a" opacity=".4"/>
    <path d="M112 200q-7 14 0 28M208 200q7 14 0 28" stroke="#96532e" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${MOUTH('<path d="M136 212h15v11h-15zM171 212h13v11h-13z" fill="#fff"/>')}
    ${SHADES}
  </g></g>`;

const curls = [[84, 112, 30], [104, 78, 32], [140, 58, 34], [182, 58, 34], [218, 80, 32], [238, 114, 28], [76, 142, 20], [246, 142, 20]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`)
  .join("");

const CHILD = `
  <path d="M14 340C20 286 88 262 160 262S300 286 306 340Z" fill="#3f7cf5"/>
  <path d="M96 272q64 44 128 0l-8 34q-56 28-112 0z" fill="#2a5cc4"/>
  <path d="M134 228h52v36q-26 22-52 0z" fill="#a9653b"/>
  <path d="M136 296v30M184 296v30" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
  <g class="bounce"><g class="head">
    <g fill="#5d3470">${curls}</g>
    <path d="M78 148C78 96 112 78 160 78S242 96 242 148C242 224 206 262 160 262S78 224 78 148Z" fill="#d08e5e"/>
    <g fill="#5d3470"><circle cx="112" cy="94" r="21"/><circle cx="146" cy="84" r="22"/><circle cx="182" cy="86" r="21"/><circle cx="212" cy="100" r="17"/></g>
    <path d="M62 160C52 16 268 16 258 160" fill="none" stroke="#fff" stroke-width="12"/>
    <rect x="46" y="140" width="32" height="58" rx="15" fill="#12b5a6"/><rect x="242" y="140" width="32" height="58" rx="15" fill="#12b5a6"/>
    <g class="brows" stroke="#1c1030" stroke-width="8" stroke-linecap="round" fill="none"><path d="M100 126q18-10 34-2"/><path d="M186 124q18-8 34 2"/></g>
    ${EYES(120, 200, 156, 21)}
    <path d="M152 188q8 8 16 0" stroke="#a9653b" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="98" cy="198" r="14" fill="#e0507a" opacity=".35"/><circle cx="222" cy="198" r="14" fill="#e0507a" opacity=".35"/>
    ${MOUTH('<path d="M136 212q24 6 48 0v9q-24 6-48 0z" fill="#fff"/>')}
  </g></g>`;

/** `shades` runs from 0, up on her hair, to 1, over her eyes. Leave it out and she has none. */
export function face(who, shades) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 340");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("face");
  svg.dataset.who = who;
  svg.innerHTML = who === "paati" ? PAATI : CHILD;
  wear(svg, shades);
  return svg;
}

export function wear(svg, shades) {
  svg.classList.toggle("has-shades", shades !== undefined);
  svg.classList.toggle("cool", shades >= 1);
  svg.style.setProperty("--shade", shades ?? -1);
}

/** Moves every mouth on the page with `level`, a function giving loudness from 0 to 1. */
export function talkWith(level) {
  let open = 0;
  const step = () => {
    // Open fast and close slower, the way a mouth does.
    const now = level();
    open = now > open ? now : open * 0.8;
    document.documentElement.style.setProperty("--mouth", open.toFixed(2));
    requestAnimationFrame(step);
  };
  step();
  // They watch your finger.
  addEventListener("pointermove", ({ clientX, clientY }) => {
    const { style } = document.documentElement;
    style.setProperty("--look-x", `${((clientX / innerWidth) * 2 - 1) * 8}px`);
    style.setProperty("--look-y", `${((clientY / innerHeight) * 2 - 1) * 6}px`);
  });
}

/** Jasmine, thrown the way it is at weddings. */
export function shower(app) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rain = document.createElement("div");
  rain.className = "shower";
  rain.ariaHidden = "true";
  for (let i = 0; i < 26; i += 1) {
    const flower = document.createElement("i");
    flower.style.cssText = `left:${Math.random() * 100}%;animation-delay:${Math.random() * 1.6}s;--drift:${Math.random() * 8 - 4}rem;scale:${0.6 + Math.random() * 0.9}`;
    rain.append(flower);
  }
  app.append(rain);
  setTimeout(() => rain.remove(), 5200);
}
