// Short chimes for rider updates, generated with Web Audio (no sound files to load).
// iPad Safari only lets a page play sound after a tap, so the audio is unlocked on the
// first tap anywhere in the app (see unlockDeliveryChime).

const STORAGE_KEY = "ely.deliverySound";
export const DELIVERY_SOUND_EVENT = "ely-delivery-sound-setting";

let audioCtx = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

/** Sound is on unless this device has turned it off in Settings. */
export function isDeliverySoundOn() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setDeliverySoundOn(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Private mode or storage full: the setting just won't persist.
  }
  window.dispatchEvent(new Event(DELIVERY_SOUND_EVENT));
}

/** Call from a tap handler so iPad Safari allows later chimes. */
export function unlockDeliveryChime() {
  if (!isDeliverySoundOn()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "running") return;
  ctx.resume().catch(() => {});
  // A silent blip completes the unlock on older iOS versions.
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore: the next tap will try again.
  }
}

const TUNES = {
  // Rising two notes: good news.
  delivered: [659.25, 987.77],
  // Falling two notes: a stop went back to pending.
  pending: [783.99, 523.25]
};

/** Plays the chime for "delivered" or "pending". Silently does nothing if audio is locked. */
export function playDeliveryChime(kind = "delivered", { force = false } = {}) {
  if (!force && !isDeliverySoundOn()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});

  const notes = TUNES[kind] || TUNES.delivered;
  const start = ctx.currentTime + 0.02;
  notes.forEach((freq, i) => {
    const t = start + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.34);
  });
}
