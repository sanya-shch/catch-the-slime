import {
  getLevelRecord,
  getLanguage,
  getPreferences,
  getSettings,
  saveLanguage,
  resetSettings,
  savePreferences,
  isLevelUnlocked,
  resetStorageCache,
  saveLevelResult,
  saveSettings,
} from "../src/storage";
import { GameMode } from "../src/types";
import { assert, beforeEach, describe, it } from "./harness";
import { resetWorld } from "./helpers";

const KEY = "catch-the-slime:v1";
const normal = GameMode.normal;
const hard = GameMode.hard;

beforeEach(resetWorld);

/** Pretends the browser saved `raw` earlier, then starts "a new page load". */
function reload(raw: string | null) {
  if (raw === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, raw);
  resetStorageCache();
}

/** Makes every localStorage access throw (private mode, blocked cookies...). */
function withBlockedStorage(run: () => void) {
  const { getItem, setItem } = Storage.prototype;
  const fail = () => {
    throw new DOMException("blocked", "SecurityError");
  };

  Storage.prototype.getItem = fail;
  Storage.prototype.setItem = fail;
  try {
    run();
  } finally {
    Storage.prototype.getItem = getItem;
    Storage.prototype.setItem = setItem;
  }
}

describe("storage · defaults", () => {
  it("starts empty: level 1 open, nothing else, half volume, not muted", () => {
    assert.equal(getLevelRecord(normal, 1), undefined);
    assert.ok(isLevelUnlocked(normal, 1));
    assert.ok(!isLevelUnlocked(normal, 2));
    assert.deepEqual(getSettings(), { muted: false, volume: 0.5 });
  });
});

describe("storage · results", () => {
  it("keeps the most stars and the fastest time", () => {
    const first = saveLevelResult(normal, 1, 2, 20);
    const slowerButBetterStars = saveLevelResult(normal, 1, 3, 25);
    const fasterButFewerStars = saveLevelResult(normal, 1, 1, 15);

    assert.ok(first.isRecord);
    assert.ok(!slowerButBetterStars.isRecord, "25 s is slower than 20 s");
    assert.ok(fasterButFewerStars.isRecord);
    assert.deepEqual(fasterButFewerStars.record, { stars: 3, bestTime: 15 });
  });

  it("an equal time is not a new record", () => {
    saveLevelResult(normal, 1, 2, 20);
    assert.ok(!saveLevelResult(normal, 1, 2, 20).isRecord);
  });

  it("beating a level unlocks the next one only", () => {
    saveLevelResult(normal, 1, 1, 50);

    assert.ok(isLevelUnlocked(normal, 2));
    assert.ok(!isLevelUnlocked(normal, 3));
  });

  it("Normal and Hard progress are separate", () => {
    saveLevelResult(normal, 1, 3, 10);

    assert.ok(isLevelUnlocked(normal, 2));
    assert.ok(!isLevelUnlocked(hard, 2));
    assert.equal(getLevelRecord(hard, 1), undefined);
  });

  it("is written to localStorage and survives a reload", () => {
    saveLevelResult(hard, 2, 2, 33.5);
    saveSettings({ muted: true, volume: 0.2 });

    assert.deepEqual(JSON.parse(localStorage.getItem(KEY)!), {
      levels: { "hard:2": { stars: 2, bestTime: 33.5 } },
      muted: true,
      volume: 0.2,
      music: true,
      effects: true,
      reduceMotion: false,
    });

    resetStorageCache();
    assert.deepEqual(getLevelRecord(hard, 2), { stars: 2, bestTime: 33.5 });
    assert.deepEqual(getSettings(), { muted: true, volume: 0.2 });
  });

  it("saving settings does not touch the results", () => {
    saveLevelResult(normal, 1, 2, 20);
    saveSettings({ volume: 0.9 });

    assert.deepEqual(getLevelRecord(normal, 1), { stars: 2, bestTime: 20 });
  });
});

describe("storage · untrusted data", () => {
  it("broken JSON or the wrong type falls back to the defaults", () => {
    for (const raw of ["{not json", "null", "42", '"text"', "[]"]) {
      reload(raw);
      assert.deepEqual(getSettings(), { muted: false, volume: 0.5 }, raw);
      assert.equal(getLevelRecord(normal, 1), undefined, raw);
    }
  });

  it("invalid settings are ignored, valid ones kept", () => {
    reload(JSON.stringify({ muted: "yes", volume: 7 }));
    assert.deepEqual(getSettings(), { muted: false, volume: 0.5 });

    reload(JSON.stringify({ muted: true, volume: 0 }));
    assert.deepEqual(getSettings(), { muted: true, volume: 0 }, "0 is a valid volume");
  });

  it("tampered records are dropped one by one", () => {
    reload(
      JSON.stringify({
        levels: {
          "normal:1": { stars: 3, bestTime: 12.5 }, // valid
          "normal:2": { stars: 9, bestTime: 5 }, // too many stars
          "normal:3": { stars: 2, bestTime: -1 }, // negative time
          "normal:4": { stars: 1.5, bestTime: 5 }, // fractional stars
          "normal:5": { stars: 1, bestTime: 99999 }, // absurd time
          "normal:6": null,
          "normal:7": "x",
          "evil:1": { stars: 1, bestTime: 5 }, // unknown mode
          "hard:one": { stars: 1, bestTime: 5 }, // bad level number
        },
      })
    );

    assert.deepEqual(getLevelRecord(normal, 1), { stars: 3, bestTime: 12.5 });
    for (const level of [2, 3, 4, 5, 6, 7]) {
      assert.equal(getLevelRecord(normal, level), undefined, `normal:${level}`);
    }
    assert.equal(getLevelRecord(hard, 1), undefined);
  });

  it("forged records are not written back to localStorage", () => {
    reload(
      JSON.stringify({
        levels: {
          "normal:1": { stars: 2, bestTime: 20 },
          "evil:1": { stars: 1, bestTime: 5 },
          "normal:999": { stars: 1, bestTime: 5 },
          "hard:one": { stars: 1, bestTime: 5 },
        },
      })
    );
    saveSettings({ volume: 0.4 }); // any save rewrites the stored copy

    assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem(KEY)!).levels), ["normal:1"]);
  });

  it("a __proto__ key can't pollute anything", () => {
    reload('{"levels":{"__proto__":{"stars":1,"bestTime":1}}}');
    getLevelRecord(normal, 1);

    assert.equal(({} as any).stars, undefined);
    assert.equal(({} as any).bestTime, undefined);
  });

  it("level 2 is not unlocked by a forged record for level 5", () => {
    reload(JSON.stringify({ levels: { "normal:5": { stars: 3, bestTime: 5 } } }));
    assert.ok(!isLevelUnlocked(normal, 2));
  });
});

describe("storage · blocked", () => {
  it("reading a blocked storage gives the defaults without throwing", () => {
    resetStorageCache();
    withBlockedStorage(() => {
      assert.deepEqual(getSettings(), { muted: false, volume: 0.5 });
      assert.ok(isLevelUnlocked(normal, 1));
    });
  });

  it("saving to a blocked storage doesn't throw, and memory still works", () => {
    resetStorageCache();
    withBlockedStorage(() => {
      saveLevelResult(normal, 1, 2, 10);
      saveSettings({ volume: 0.2 });

      assert.deepEqual(getLevelRecord(normal, 1), { stars: 2, bestTime: 10 });
      assert.equal(getSettings().volume, 0.2);
      assert.ok(isLevelUnlocked(normal, 2));
    });
  });
});

describe("storage · preferences", () => {
  it("default to music and effects on, reduced motion off", () => {
    assert.deepEqual(getPreferences(), { music: true, effects: true, reduceMotion: false });
  });

  it("are saved, survive a reload and ignore wrong types", () => {
    savePreferences({ music: false, reduceMotion: true });
    resetStorageCache();
    assert.deepEqual(getPreferences(), { music: false, effects: true, reduceMotion: true });

    localStorage.setItem(KEY, JSON.stringify({ music: "no", effects: 0, reduceMotion: true }));
    resetStorageCache();
    assert.deepEqual(getPreferences(), { music: true, effects: true, reduceMotion: true });
  });

  it("resetSettings puts volume, mute and the switches back, but keeps the progress", () => {
    saveLevelResult(normal, 1, 3, 10);
    saveSettings({ muted: true, volume: 0.1 });
    savePreferences({ music: false, effects: false, reduceMotion: true });

    const result = resetSettings();
    assert.deepEqual(result.settings, { muted: false, volume: 0.5 });
    assert.deepEqual(result.preferences, { music: true, effects: true, reduceMotion: false });
    assert.deepEqual(getLevelRecord(normal, 1), { stars: 3, bestTime: 10 });
  });
});

describe("storage · language", () => {
  it("is none by default, is saved, and a wrong value is ignored", () => {
    assert.equal(getLanguage(), undefined);

    saveLanguage("uk");
    resetStorageCache();
    assert.equal(getLanguage(), "uk");

    localStorage.setItem(KEY, JSON.stringify({ language: "de" }));
    resetStorageCache();
    assert.equal(getLanguage(), undefined);
  });

  it("is kept when the settings are reset", () => {
    saveLanguage("en");
    resetSettings();
    assert.equal(getLanguage(), "en");
  });
});

describe("storage · reduce motion follows the system by default", () => {
  it("is on when the system asks for less motion, until the player decides", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes("reduce") })) as any;
    try {
      resetStorageCache();
      assert.equal(getPreferences().reduceMotion, true);

      savePreferences({ reduceMotion: false });
      resetStorageCache();
      assert.equal(getPreferences().reduceMotion, false, "the saved choice wins");
    } finally {
      window.matchMedia = original;
    }
  });
});
