// Tiny sound effects generated in code (a WAV data URI), so the game needs no
// extra audio files for them and they follow the same mute/volume as the rest.
type Wave = "sine" | "square" | "saw";

interface ToneOptions {
  from: number; // start frequency, Hz
  to: number; // end frequency, Hz
  durationMs: number;
  wave?: Wave;
  volume?: number; // 0..1
}

const SAMPLE_RATE = 22050;

export function toneDataUri({
  from,
  to,
  durationMs,
  wave = "sine",
  volume = 0.4,
}: ToneOptions): string {
  const count = Math.floor((SAMPLE_RATE * durationMs) / 1000);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);

  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      bytes[offset + i] = text.charCodeAt(i);
    }
  };

  // 16-bit mono PCM header.
  writeText(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, count * 2, true);

  let phase = 0;
  for (let i = 0; i < count; i++) {
    const progress = i / count;
    const frequency = from + (to - from) * progress;
    phase += (2 * Math.PI * frequency) / SAMPLE_RATE;

    const cycle = (phase / (2 * Math.PI)) % 1;
    const raw =
      wave === "square"
        ? cycle < 0.5
          ? 1
          : -1
        : wave === "saw"
        ? 2 * cycle - 1
        : Math.sin(phase);

    // Short attack avoids a click; quadratic decay fades the sound out.
    const attack = Math.min(1, i / (SAMPLE_RATE * 0.005));
    const envelope = attack * Math.pow(1 - progress, 2);

    view.setInt16(44 + i * 2, Math.round(raw * envelope * volume * 32767), true);
  }

  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  return `data:audio/wav;base64,${btoa(binary)}`;
}
