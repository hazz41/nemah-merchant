// A two-note chime synthesised with the Web Audio API rather than shipped as
// an audio file — no asset to host, and nothing to fail at load time.

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioContext) {
    try {
      audioContext = new AudioContext();
    } catch {
      return null;
    }
  }
  return audioContext;
}

/**
 * Browsers hold a new AudioContext suspended until the page has been
 * interacted with, so an order arriving before the merchant has clicked
 * anything would chime silently. Call this from the first input event.
 */
export function unlockOrderChime(): void {
  const ctx = getContext();
  if (ctx?.state === 'suspended') void ctx.resume();
}

const NOTES = [
  { frequency: 880, offset: 0 }, // A5
  { frequency: 1174.7, offset: 0.15 }, // D6
];

const PEAK_GAIN = 0.25;
const NOTE_DURATION = 0.45;

export function playOrderChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();

  const now = ctx.currentTime;

  for (const { frequency, offset } of NOTES) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;

    // Ramped rather than switched on and off, which would click audibly.
    const start = now + offset;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_DURATION);

    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + NOTE_DURATION + 0.05);
  }
}
