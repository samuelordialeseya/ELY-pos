// Short chimes for rider updates.
//
// The tones are generated in code as small WAV files and played with a normal <audio>
// player, not Web Audio: on iPhone and iPad, Web Audio is silenced by the mute switch
// (and Control Center mute), which kept the store iPad silent. iPad Safari only lets a
// page play sound after a tap, so each player is unlocked on the first tap in the app
// (see unlockDeliveryChime).

const STORAGE_KEY = "ely.deliverySound";
export const DELIVERY_SOUND_EVENT = "ely-delivery-sound-setting";

const TUNES = {
  // Rising two notes: good news.
  delivered: [659.25, 987.77],
  // Falling two notes: a stop went back to pending.
  pending: [783.99, 523.25]
};

const SAMPLE_RATE = 22050;
const NOTE_GAP = 0.18; // seconds between note starts
const NOTE_LENGTH = 0.34; // seconds each note rings
const PEAK = 0.35;

const players = {};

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

/** Builds a mono 16-bit WAV of the given notes and returns an object URL for it. */
function makeChimeUrl(notes) {
  const total = NOTE_GAP * (notes.length - 1) + NOTE_LENGTH + 0.02;
  const count = Math.ceil(total * SAMPLE_RATE);
  const samples = new Float32Array(count);
  notes.forEach((freq, i) => {
    const start = Math.floor(i * NOTE_GAP * SAMPLE_RATE);
    const length = Math.floor(NOTE_LENGTH * SAMPLE_RATE);
    for (let n = 0; n < length && start + n < count; n += 1) {
      const t = n / SAMPLE_RATE;
      // Quick 20 ms fade-in, then an exponential fade-out.
      const envelope = t < 0.02 ? t / 0.02 : Math.exp(-(t - 0.02) * 14);
      samples[start + n] += Math.sin(2 * Math.PI * freq * t) * envelope * PEAK;
    }
  });

  const buffer = new ArrayBuffer(44 + count * 2);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeText(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s * 0x7fff, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function getPlayer(kind) {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  const key = TUNES[kind] ? kind : "delivered";
  if (!players[key]) {
    const audio = new Audio(makeChimeUrl(TUNES[key]));
    audio.preload = "auto";
    players[key] = { audio, unlocked: false };
  }
  return players[key];
}

/** Call from a tap handler so iPad Safari allows later chimes. Cheap once unlocked. */
export function unlockDeliveryChime() {
  if (!isDeliverySoundOn()) return;
  Object.keys(TUNES).forEach((kind) => {
    const player = getPlayer(kind);
    if (!player || player.unlocked) return;
    const { audio } = player;
    // A muted play during the tap is what unlocks this player for later, untapped plays.
    audio.muted = true;
    const attempt = audio.play();
    if (attempt && typeof attempt.then === "function") {
      attempt
        .then(() => {
          // If a real chime started meanwhile (it unmutes), leave it playing.
          if (audio.muted) {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
          }
          player.unlocked = true;
        })
        .catch(() => {
          audio.muted = false;
        });
    } else {
      audio.pause();
      audio.muted = false;
      player.unlocked = true;
    }
  });
}

/** Plays the chime for "delivered" or "pending". Silently does nothing if audio is locked. */
export function playDeliveryChime(kind = "delivered", { force = false } = {}) {
  if (!force && !isDeliverySoundOn()) return;
  const player = getPlayer(kind);
  if (!player) return;
  const { audio } = player;
  try {
    audio.muted = false;
    audio.currentTime = 0;
    const attempt = audio.play();
    if (attempt && typeof attempt.then === "function") {
      attempt.then(() => {
        player.unlocked = true;
      }).catch(() => {});
    }
  } catch {
    // Not unlocked yet: the next tap unlocks it.
  }
}
