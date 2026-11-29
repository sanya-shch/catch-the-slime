import { Application, Texture } from "pixi.js";
import { Game } from "../src/core/Game";
import { resetStorageCache } from "../src/storage";
import { GameMode } from "../src/types";

export type SlimeColor = "red" | "green" | "blue";

export const slime = (
  x: number,
  y: number,
  color: SlimeColor = "green",
  type?: "tough"
) => ({ x, y, speed: 0.1, color, ...(type ? { type } : {}) });

export const DEFAULT_ENEMIES = [
  slime(100, 200),
  slime(200, 250, "red"),
  slime(300, 150, "blue"),
  slime(400, 300),
  slime(500, 200, "red"),
  slime(600, 300, "blue"),
];

export const levelOf = (
  enemies: unknown[],
  timeLimit = 60,
  normalTimeLimit?: number
) => ({
  enemies,
  timeLimit,
  ...(normalTimeLimit !== undefined && { normalTimeLimit }),
});

// ---- fetch: the game loads assets/levels/levelN.json; tests serve their own level ----

const nativeFetch = window.fetch.bind(window);
const served = { level: levelOf(DEFAULT_ENEMIES) as unknown, offline: false };

/** Fetch that bypasses the level interception (for reading the real shipped files). */
export const realFetch = nativeFetch;

export function installFakeFetch() {
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (/assets\/levels\/level\d+\.json/.test(String(input))) {
      if (served.offline) return Promise.reject(new Error("offline"));
      // A plain object (not a real Response): resolves in microtasks, so tests
      // never race against Chromium's asynchronous body streaming.
      const body = JSON.parse(JSON.stringify(served.level));
      return Promise.resolve({ ok: true, status: 200, json: async () => body });
    }
    return nativeFetch(input, init);
  }) as typeof window.fetch;
}

export function uninstallFakeFetch() {
  window.fetch = nativeFetch;
}

export const goOffline = (offline = true) => {
  served.offline = offline;
};

export const serveLevel = (level: unknown) => {
  served.level = level;
  served.offline = false;
};

// ---- environment ----

export function resetWorld() {
  document.body.innerHTML = '<div id="game" class="game"></div>';
  document.body.removeAttribute("data-color");
  window.localStorage.clear();
  resetStorageCache();
}

export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Waits until the game has finished loading a level (successfully or not). */
export async function settle(game: any) {
  await flush();
  for (let i = 0; i < 100 && game.phase === "loading"; i++) await flush();
}

export const pressKey = (code: string) =>
  document.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));

// ---- fakes ----

const frames = (count: number) => {
  const make = () => Array.from({ length: count }, () => new Texture());
  return { green: make(), red: make(), blue: make() };
};

export const fakeAssets = (): any => ({
  getIdleTextures: () => frames(8),
  getDeadTextures: () => frames(3),
});

/** A SoundManager look-alike that counts calls (unknown calls read as 0). */
export function createSound() {
  const counts: Record<string, number> = {};
  const count = (name: string) => {
    counts[name] = (counts[name] ?? 0) + 1;
  };

  let muted = false;
  let volume = 0.5;

  const sound: any = {
    isMuted: () => muted,
    getVolume: () => volume,
    toggleMute: () => {
      count("toggleMute");
      muted = !muted;
      return muted;
    },
    setVolume: (value: number) => {
      count("setVolume");
      volume = value;
    },
  };
  for (const method of [
    "playBg",
    "stopBg",
    "pauseBg",
    "playKill",
    "playWin",
    "playLose",
    "playWrong",
    "playHit",
    "playTick",
  ]) {
    sound[method] = () => count(method);
  }

  const calls = new Proxy(counts, { get: (target, key) => target[key as string] ?? 0 });

  return { sound, calls: calls as Record<string, number> };
}

// ---- a game ready to play ----

export interface NewGameOptions {
  mode?: GameMode;
  level?: number;
  enemies?: unknown[];
  timeLimit?: number;
  /** Time for Normal Mode only (Hard Mode uses timeLimit). */
  normalTimeLimit?: number;
  /** false: stop at the main menu instead of starting the level. */
  start?: boolean;
}

export async function newGame(options: NewGameOptions = {}) {
  const {
    mode = GameMode.normal,
    level = 1,
    enemies = DEFAULT_ENEMIES,
    timeLimit = 60,
    normalTimeLimit,
    start = true,
  } = options;

  document.body.innerHTML = '<div id="game" class="game"></div>';
  serveLevel(levelOf(enemies, timeLimit, normalTimeLimit));

  const root = document.getElementById("game")!;
  const app: any = new Application();
  const { sound, calls } = createSound();
  const game: any = new Game(app, root, sound, fakeAssets());

  if (start) {
    game.onSelectMode(mode);
    game.onPickLevel(level);
    await settle(game);

    // Fail loudly: a test on a game that never started would pass for the wrong reason.
    if (game.phase !== "playing") {
      throw new Error(`newGame(): level ${level} did not start (phase "${game.phase}")`);
    }
  }

  return {
    app,
    game,
    root,
    sound,
    calls,
    enemies: (): any[] => game.levelManager.getEnemies(),
    /** Advance game time by `ms`, `times` times. */
    tick: (ms: number, times = 1) => {
      for (let i = 0; i < times; i++) app.ticker.tick(ms);
    },
  };
}

/** Clicks a slime until it is defeated (tough slimes need two clicks). */
export function clickUntilDead(enemy: any) {
  for (let i = 0; i < 5 && !enemy.getIsDead(); i++) enemy.behavior.onClick(enemy);
}

export const killAll = (enemies: any[]) => enemies.forEach(clickUntilDead);
