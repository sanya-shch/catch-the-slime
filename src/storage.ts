import type { GameMode } from "./types";

// Progress and settings live in localStorage. Everything read back is
// validated, because the value can be missing, corrupted or edited by hand.
const STORAGE_KEY = "catch-the-slime:v1";

export interface LevelRecord {
  stars: number;
  bestTime: number;
}

export interface Settings {
  muted: boolean;
  volume: number;
}

/** Extra switches from the settings screen (the audio ones are in Settings). */
export interface Preferences {
  music: boolean;
  effects: boolean;
  reduceMotion: boolean;
}

/** The language picked on the settings screen (none: follow the browser). */
export type SavedLanguage = "en" | "uk";

interface SaveData extends Settings, Preferences {
  language?: SavedLanguage;
  levels: Record<string, LevelRecord>;
}

/** The system's "reduce motion" setting, the default for our own switch. */
const systemPrefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

const createDefaults = (): SaveData => ({
  levels: {},
  muted: false,
  volume: 0.5,
  music: true,
  effects: true,
  reduceMotion: systemPrefersReducedMotion(),
});

let cache: SaveData | undefined;

function sanitize(raw: unknown): SaveData {
  const data = createDefaults();
  if (typeof raw !== "object" || raw === null) return data;

  const { levels, muted, volume, music, effects, reduceMotion } = raw as Record<
    string,
    unknown
  >;

  if (typeof muted === "boolean") data.muted = muted;
  const { language } = raw as Record<string, unknown>;
  if (language === "en" || language === "uk") data.language = language;
  if (typeof music === "boolean") data.music = music;
  if (typeof effects === "boolean") data.effects = effects;
  if (typeof reduceMotion === "boolean") data.reduceMotion = reduceMotion;
  if (typeof volume === "number" && volume >= 0 && volume <= 1) {
    data.volume = volume;
  }

  if (typeof levels === "object" && levels !== null) {
    for (const key of Object.keys(levels)) {
      const value = (levels as Record<string, unknown>)[key];
      const { stars, bestTime } = (value ?? {}) as Record<string, unknown>;

      if (
        /^(normal|hard):\d{1,2}$/.test(key) &&
        typeof stars === "number" &&
        Number.isInteger(stars) &&
        stars >= 1 &&
        stars <= 3 &&
        typeof bestTime === "number" &&
        Number.isFinite(bestTime) &&
        bestTime > 0 &&
        bestTime < 3600
      ) {
        data.levels[key] = { stars, bestTime };
      }
    }
  }

  return data;
}

function load(): SaveData {
  if (cache) return cache;

  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    cache = sanitize(text ? JSON.parse(text) : null);
  } catch {
    // Storage blocked (private mode) or the JSON is broken: start fresh.
    cache = createDefaults();
  }

  return cache;
}

function persist() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore: the game still works, progress just isn't remembered.
  }
}

const levelKey = (mode: GameMode, level: number) => `${mode}:${level}`;

export function getLevelRecord(
  mode: GameMode,
  level: number
): LevelRecord | undefined {
  return load().levels[levelKey(mode, level)];
}

/** Level 1 is always open; every other level opens after beating the previous one. */
export function isLevelUnlocked(mode: GameMode, level: number): boolean {
  return level <= 1 || getLevelRecord(mode, level - 1) !== undefined;
}

export function saveLevelResult(
  mode: GameMode,
  level: number,
  stars: number,
  time: number
): { isRecord: boolean; record: LevelRecord } {
  const data = load();
  const key = levelKey(mode, level);
  const previous = data.levels[key];

  const record: LevelRecord = {
    stars: Math.max(stars, previous?.stars ?? 0),
    bestTime: Math.min(time, previous?.bestTime ?? Infinity),
  };

  data.levels[key] = record;
  persist();

  return { isRecord: !previous || time < previous.bestTime, record };
}

export function getSettings(): Settings {
  const { muted, volume } = load();

  return { muted, volume };
}

export function saveSettings(settings: Partial<Settings>) {
  Object.assign(load(), settings);
  persist();
}

export function getLanguage(): SavedLanguage | undefined {
  return load().language;
}

export function saveLanguage(language: SavedLanguage) {
  load().language = language;
  persist();
}

export function getPreferences(): Preferences {
  const { music, effects, reduceMotion } = load();

  return { music, effects, reduceMotion };
}

export function savePreferences(preferences: Partial<Preferences>) {
  Object.assign(load(), preferences);
  persist();
}

/** Puts every setting (volume, mute and the switches) back to its default. */
export function resetSettings(): { settings: Settings; preferences: Preferences } {
  const { muted, volume, music, effects, reduceMotion } = createDefaults();
  Object.assign(load(), { muted, volume, music, effects, reduceMotion });
  persist();

  return {
    settings: { muted, volume },
    preferences: { music, effects, reduceMotion },
  };
}

/** Forgets the in-memory copy so the next call re-reads localStorage (used by tests). */
export function resetStorageCache() {
  cache = undefined;
}
