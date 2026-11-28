import { toneDataUri } from "../src/utils/synth";
import { assert, describe, it } from "./harness";

/** Decodes the data URI back into bytes. */
function bytesOf(uri: string) {
  const [header, base64] = uri.split(",");
  assert.equal(header, "data:audio/wav;base64");

  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const text = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

function samplesOf(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer);
  const out: number[] = [];
  for (let i = 44; i < bytes.length; i += 2) out.push(view.getInt16(i, true));

  return out;
}

const sine = { from: 900, to: 900, durationMs: 70, wave: "sine", volume: 0.35 } as const;

describe("toneDataUri · WAV file", () => {
  it("has a valid 16-bit mono PCM header", () => {
    const bytes = bytesOf(toneDataUri(sine));
    const view = new DataView(bytes.buffer);
    const samples = Math.floor((22050 * 70) / 1000);

    assert.equal(text(bytes, 0, 4), "RIFF");
    assert.equal(text(bytes, 8, 4), "WAVE");
    assert.equal(text(bytes, 12, 4), "fmt ");
    assert.equal(view.getUint16(20, true), 1, "PCM");
    assert.equal(view.getUint16(22, true), 1, "mono");
    assert.equal(view.getUint32(24, true), 22050, "sample rate");
    assert.equal(view.getUint32(28, true), 22050 * 2, "byte rate");
    assert.equal(view.getUint16(34, true), 16, "bits per sample");
    assert.equal(text(bytes, 36, 4), "data");
    assert.equal(view.getUint32(40, true), samples * 2, "data size");
    assert.equal(view.getUint32(4, true), bytes.length - 8, "RIFF size");
    assert.equal(bytes.length, 44 + samples * 2);
  });

  it("is deterministic", () => {
    assert.equal(toneDataUri(sine), toneDataUri({ ...sine }));
  });

  it("different waves sound different", () => {
    const uris = (["sine", "square", "saw"] as const).map((wave) => toneDataUri({ ...sine, wave }));
    assert.equal(new Set(uris).size, 3);
  });

  it("the browser decodes it as audio of the right length", async () => {
    const context = new OfflineAudioContext(1, 1, 22050);

    for (const options of [
      { from: 240, to: 110, durationMs: 220, wave: "square", volume: 0.3 },
      { from: 520, to: 260, durationMs: 110, wave: "saw", volume: 0.3 },
      sine,
    ] as const) {
      const buffer = await context.decodeAudioData(bytesOf(toneDataUri(options)).buffer);

      assert.approx(buffer.duration * 1000, options.durationMs, 2, `${options.wave} duration`);
      assert.equal(buffer.sampleRate, 22050);
    }
  });
});

describe("toneDataUri · the sound itself", () => {
  it("never gets louder than the requested volume", () => {
    for (const volume of [0.1, 0.35, 0.8]) {
      const peak = Math.max(...samplesOf(bytesOf(toneDataUri({ ...sine, volume }))).map(Math.abs));

      assert.ok(peak <= volume * 32767 + 1, `peak ${peak} for volume ${volume}`);
      assert.ok(peak >= volume * 32767 * 0.8, `peak ${peak} is too quiet for volume ${volume}`);
    }
  });

  it("starts and ends softly, so it doesn't click", () => {
    for (const wave of ["sine", "square", "saw"] as const) {
      const samples = samplesOf(bytesOf(toneDataUri({ from: 300, to: 200, durationMs: 100, wave, volume: 0.5 })));
      const peak = Math.max(...samples.map(Math.abs));

      assert.ok(Math.abs(samples[0]) < peak * 0.1, `${wave}: start ${samples[0]}`);
      assert.ok(Math.abs(samples[samples.length - 1]) < peak * 0.01, `${wave}: end ${samples[samples.length - 1]}`);
    }
  });

  it("has the requested pitch", () => {
    // A sine of f Hz crosses zero 2 * f times per second.
    const samples = samplesOf(bytesOf(toneDataUri({ from: 900, to: 900, durationMs: 200, wave: "sine", volume: 0.5 })));
    let crossings = 0;
    for (let i = 1; i < samples.length; i++) {
      if ((samples[i - 1] < 0) !== (samples[i] < 0)) crossings++;
    }

    assert.approx(crossings, 2 * 900 * 0.2, 6, "zero crossings");
  });

  it("a falling tone really falls", () => {
    const crossings = (from: number, to: number) => {
      const samples = samplesOf(bytesOf(toneDataUri({ from, to, durationMs: 200, wave: "sine", volume: 0.5 })));
      const half = Math.floor(samples.length / 2);
      const count = (part: number[]) => part.reduce((n, v, i) => n + (i > 0 && (part[i - 1] < 0) !== (v < 0) ? 1 : 0), 0);

      return [count(samples.slice(0, half)), count(samples.slice(half))];
    };

    const [early, late] = crossings(800, 200);
    assert.ok(early > late * 1.5, `${early} vs ${late}`);
  });
});
