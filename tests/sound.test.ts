import { Howl, Howler } from "howler";
import { SoundManager } from "../src/managers/SoundManager";
import { getSettings, saveSettings } from "../src/storage";
import { assert, beforeEach, describe, it } from "./harness";
import { resetWorld } from "./helpers";

beforeEach(() => {
  resetWorld();
  Howl.created.length = 0;
  Howler.mute(false);
  Howler.volume(1);
});

const bgOf = () => Howl.created.find((howl) => howl.options.loop === true)!;

describe("SoundManager", () => {
  it("loads the four sound files and creates three synthesized effects", () => {
    new SoundManager();
    const files = Howl.created.flatMap((howl) => howl.options.src as string[]).filter((src) => src.startsWith("assets/"));

    assert.deepEqual(files.sort(), [
      "assets/sounds/bg.mp3",
      "assets/sounds/kill.mp3",
      "assets/sounds/lose.mp3",
      "assets/sounds/win.mp3",
    ]);
    assert.equal(Howl.created.length, 7);
    assert.ok(Howl.created.filter((howl) => howl.options.src[0].startsWith("data:audio/wav")).length === 3);
  });

  it("starts from the defaults when nothing was saved", () => {
    const sound = new SoundManager();

    assert.equal(sound.isMuted(), false);
    assert.equal(sound.getVolume(), 0.5);
    assert.equal(Howler.masterVolume, 0.5);
  });

  it("restores the saved mute and volume on startup", () => {
    saveSettings({ muted: true, volume: 0.2 });
    const sound = new SoundManager();

    assert.equal(sound.isMuted(), true);
    assert.equal(Howler.muted, true);
    assert.equal(Howler.masterVolume, 0.2);
  });

  it("toggleMute() flips, returns the new state, and remembers it", () => {
    const sound = new SoundManager();

    assert.equal(sound.toggleMute(), true);
    assert.equal(Howler.muted, true);
    assert.equal(getSettings().muted, true);

    assert.equal(sound.toggleMute(), false);
    assert.equal(Howler.muted, false);
    assert.equal(getSettings().muted, false);
  });

  it("setVolume() applies, clamps to 0..1 and remembers", () => {
    const sound = new SoundManager();

    sound.setVolume(0.3);
    assert.deepEqual([sound.getVolume(), Howler.masterVolume, getSettings().volume], [0.3, 0.3, 0.3]);

    sound.setVolume(7);
    assert.equal(sound.getVolume(), 1);
    sound.setVolume(-2);
    assert.equal(sound.getVolume(), 0);
    assert.equal(getSettings().volume, 0);
  });

  it("the background music doesn't restart while it is already playing", () => {
    const sound = new SoundManager();
    sound.playBg();
    sound.playBg();
    assert.equal(bgOf().playCount, 1);

    sound.pauseBg();
    sound.playBg();
    assert.equal(bgOf().playCount, 2, "resumes after a pause");

    sound.stopBg();
    assert.equal(bgOf().playing(), false);
  });

  it("starting the music silences leftover result jingles", () => {
    const sound = new SoundManager();
    const [, kill, win, lose] = Howl.created;
    for (const howl of [kill, win, lose]) howl.play();

    sound.playBg();
    assert.deepEqual([kill, win, lose].map((howl) => howl.playing()), [false, false, false]);
  });

  it("every effect has a play method that plays its sound", () => {
    const sound = new SoundManager();
    const before = Howl.created.map((howl) => howl.playCount);

    sound.playKill();
    sound.playWin();
    sound.playLose();
    sound.playWrong();
    sound.playHit();
    sound.playTick();

    const played = Howl.created.filter((howl, i) => howl.playCount > before[i]);
    assert.equal(played.length, 6, "six different sounds played");
  });
});
