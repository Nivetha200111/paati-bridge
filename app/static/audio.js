// Microphone in, 16 kHz WAV out, and a queue so two voices never talk over each other.

const RATE = 16000;
const LONGEST_MS = 28000;

let context;

/** Must run inside a tap, or phones refuse to play sound. */
export async function unlock() {
  context ??= new (window.AudioContext || window.webkitAudioContext)();
  await context.resume();
}

async function toWav(blob) {
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);

  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const s = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  });
  return new Blob([view], { type: "audio/wav" });
}

/** How loud a meter is right now, 0 to 1. */
function loudness(meter) {
  const wave = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(wave);
  return Math.min(1, Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length) * 6);
}

export class Microphone {
  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.meter = context.createAnalyser();
    this.meter.fftSize = 512;
    context.createMediaStreamSource(this.stream).connect(this.meter);
  }

  level() {
    return this.meter ? loudness(this.meter) : 0;
  }

  /** Records until stop() is called or the time limit. Resolves to a WAV, or null if too short. */
  record() {
    context.resume(); // Phones pause sound when the screen locks.
    const recorder = new MediaRecorder(this.stream);
    const parts = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const started = performance.now();
    const done = new Promise((resolve, reject) => {
      recorder.onerror = () => reject(new Error("recording failed"));
      recorder.onstop = () => {
        clearTimeout(timer);
        if (performance.now() - started < 500) return resolve(null);
        toWav(new Blob(parts, { type: recorder.mimeType })).then(resolve, reject);
      };
    });
    const stop = () => recorder.state !== "inactive" && recorder.stop();
    const timer = setTimeout(stop, LONGEST_MS);
    recorder.start();
    return { stop, done };
  }
}

export class Player {
  #queue = [];
  #busy = false;
  #held = false;
  #source = null;
  #meter = null;

  level() {
    return this.#source && this.#meter ? loudness(this.#meter) : 0;
  }

  /** Adds a clip to the queue. `data` returns a promise of an ArrayBuffer. */
  add(data, onStart) {
    // Fetch now, so the wait is over by the time its turn comes.
    const audio = data();
    audio.catch(() => {});
    this.#queue.push({ audio, onStart });
    this.#next();
  }

  /** Plays one clip straight away, for a tap on "listen". */
  playNow(data) {
    this.#queue.unshift({ audio: data() });
    this.#queue[0].audio.catch(() => {});
    if (this.#source) this.#source.stop();
    else this.#next();
  }

  /** Stay quiet while the microphone is on. */
  hold(on) {
    this.#held = on;
    if (!on) this.#next();
  }

  async #next() {
    if (this.#busy || this.#held || !this.#queue.length) return;
    this.#busy = true;
    const { audio, onStart } = this.#queue.shift();
    try {
      const buffer = await context.decodeAudioData((await audio).slice(0));
      if (this.#held) {
        this.#queue.unshift({ audio, onStart });
      } else {
        await new Promise((resolve) => {
          this.#source = context.createBufferSource();
          this.#source.buffer = buffer;
          if (!this.#meter) {
            this.#meter = context.createAnalyser();
            this.#meter.fftSize = 512;
            this.#meter.connect(context.destination);
          }
          this.#source.connect(this.#meter);
          this.#source.onended = resolve;
          this.#source.start();
          onStart?.();
        });
      }
    } catch (error) {
      console.warn("Could not play a clip", error);
    }
    this.#source = null;
    this.#busy = false;
    this.#next();
  }
}
