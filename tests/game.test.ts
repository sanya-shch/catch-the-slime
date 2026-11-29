import { COMBO_BONUS_TIME, MAX_LEVEL } from "../src/core/constants";
import { GameMode } from "../src/types";
import { afterEach, assert, beforeEach, describe, it } from "./harness";
import {
  clickUntilDead,
  goOffline,
  installFakeFetch,
  killAll,
  newGame,
  pressKey,
  resetWorld,
  settle,
  slime,
  uninstallFakeFetch,
} from "./helpers";

beforeEach(() => {
  resetWorld();
  installFakeFetch();
});
afterEach(uninstallFakeFetch);

/** An overlay (menu / level select / win / lose) is identified by its title id. */
const overlay = (titleId: string) =>
  document.getElementById(titleId)!.closest(".overlay") as HTMLElement;
const isShown = (titleId: string) => !overlay(titleId).hidden;
const earnedStars = () => document.querySelectorAll(".stars .star--on").length;
const cards = () => Array.from(document.querySelectorAll<HTMLButtonElement>(".level-card"));

describe("Game · ending a level", () => {
  it("a win on the very last moment never also fires 'lose'", async () => {
    const t = await newGame();
    t.game.remainingTime = 0.05;
    killAll(t.enemies());
    t.tick(100, 2);

    assert.equal(t.calls.playWin, 1, "win sound");
    assert.equal(t.calls.playLose, 0, "lose sound");
    assert.ok(isShown("win-title") && !isShown("lose-title"), "only the win screen is shown");
  });

  it("an outcome can only be decided once, even if asked twice", async () => {
    const t = await newGame();
    t.game.endGame(true);
    t.game.endGame(false);
    t.game.endGame(true);

    assert.equal(t.calls.playWin, 1);
    assert.equal(t.calls.playLose, 0);
    assert.ok(isShown("win-title") && !isShown("lose-title"));
    assert.equal(
      JSON.parse(localStorage.getItem("catch-the-slime:v1")!).levels["normal:1"].stars,
      3,
      "the (instant) win is what was saved, not overwritten by a later call"
    );
  });

  it("stops its own ticker callback when the level ends", async () => {
    const t = await newGame();
    assert.equal(t.app.ticker.fns.length, 2, "game loop + particles while playing");

    killAll(t.enemies());
    assert.equal(t.app.ticker.fns.length, 1, "only the particles callback remains");
  });

  it("running out of time shows only the lose screen", async () => {
    const t = await newGame();
    t.game.remainingTime = 0;
    t.tick(16);

    assert.equal(t.calls.playLose, 1);
    assert.equal(t.calls.playWin, 0);
    assert.ok(isShown("lose-title") && !isShown("win-title"));
  });

  it("the final level shows 'Next' hidden and the finale title", async () => {
    // Unlock everything first by "beating" levels 1..MAX_LEVEL-1.
    const t = await newGame({ start: false });
    t.game.onSelectMode(GameMode.normal);
    for (let level = 1; level < MAX_LEVEL; level++) {
      t.game.onPickLevel(level);
      await settle(t.game);
      assert.equal(t.game.phase, "playing", `level ${level} started`);
      t.game.elapsedTime = 1;
      t.game.endGame(true);
      t.game.backToLevels();
    }

    t.game.onPickLevel(MAX_LEVEL);
    await settle(t.game);
    assert.equal(t.game.currentLevel, MAX_LEVEL);
    killAll(t.enemies());

    const next = document.querySelector<HTMLButtonElement>("#win-title ~ .actions .btn")!;
    assert.ok(isShown("win-title"));
    assert.ok(next.hidden, "'Next' is hidden");
    assert.equal(document.getElementById("win-title")!.textContent, "You finished the game!");
  });
});

describe("Game · time limit per mode", () => {
  it("Normal Mode uses normalTimeLimit, Hard Mode uses timeLimit", async () => {
    const normal = await newGame({ mode: GameMode.normal, timeLimit: 60, normalTimeLimit: 25 });
    assert.equal(normal.game.remainingTime, 25);
    assert.equal(normal.game.levelTimeLimit, 25);

    const hard = await newGame({ mode: GameMode.hard, timeLimit: 60, normalTimeLimit: 25 });
    assert.equal(hard.game.remainingTime, 60);
  });

  it("without normalTimeLimit both modes use timeLimit", async () => {
    const normal = await newGame({ mode: GameMode.normal, timeLimit: 40 });
    assert.equal(normal.game.remainingTime, 40);
  });

  it("the stars of Normal Mode are measured against its own limit", async () => {
    const t = await newGame({ timeLimit: 60, normalTimeLimit: 20 });
    t.game.elapsedTime = 8; // 8 s of 20 s is 40 %: 2 stars (it would be 3 of 60 s)
    t.game.endGame(true);
    assert.equal(earnedStars(), 2);
  });
});

describe("Game · stars", () => {
  const starsFor = async (elapsed: number, limit = 60) => {
    const t = await newGame({ timeLimit: limit });
    t.game.elapsedTime = elapsed;
    t.game.endGame(true);
    return earnedStars();
  };

  it("3 stars when fast, 2 when medium, 1 when slow", async () => {
    assert.equal(await starsFor(10), 3);
    assert.equal(await starsFor(30), 2);
    assert.equal(await starsFor(50), 1);
  });

  it("the booster does not inflate the rating", async () => {
    const t = await newGame();
    t.tick(100, 400); // 40 s of play
    t.game.boosterUnlocked = true;
    assert.ok(t.game.useBooster());
    killAll(t.enemies());

    assert.equal(earnedStars(), 1);
  });
});

describe("Game · booster", () => {
  it("works once and adds time to both the budget and what is left", async () => {
    const t = await newGame();
    t.game.boosterUnlocked = true;
    const before = t.game.remainingTime;

    assert.equal(t.game.useBooster(), true);
    assert.equal(t.game.useBooster(), false, "second use is refused");
    assert.approx(t.game.remainingTime, before + 15);
    assert.approx(t.game.totalTime, 75);
  });

  it("is refused while paused and after the level ended", async () => {
    const t = await newGame();
    t.game.boosterUnlocked = true;
    pressKey("KeyP");
    assert.equal(t.game.useBooster(), false, "paused");

    pressKey("KeyP");
    t.game.endGame(false);
    assert.equal(t.game.useBooster(), false, "ended");
  });

  it("the HUD button disables itself after use", async () => {
    const t = await newGame();
    const button = document.querySelectorAll<HTMLButtonElement>(".toolbar .btn")[2];
    t.game.boosterUnlocked = true;
    t.game.uiManager.showBooster();

    button.click();
    assert.ok(button.disabled);
    assert.ok(button.hidden);
  });

  it("is hidden and refused until a streak of 4 hits, then appears once", async () => {
    const t = await newGame();
    const button = document.querySelectorAll<HTMLButtonElement>(".toolbar .btn")[2];
    const [a, b, c, d, e] = t.enemies();
    assert.ok(button.hidden);
    assert.equal(t.game.useBooster(), false, "not earned yet");

    clickUntilDead(a);
    clickUntilDead(b);
    clickUntilDead(c);
    assert.ok(button.hidden, "3 hits are not enough");

    clickUntilDead(d);
    assert.equal(t.game.combo, 4);
    assert.ok(!button.hidden, "the 4th hit in a row earns it");

    button.click();
    assert.ok(button.hidden, "used");
    clickUntilDead(e);
    assert.ok(button.hidden, "only once per round");
    assert.equal(t.game.useBooster(), false);
  });

  it("a broken streak does not earn it, and every new round starts without it", async () => {
    const t = await newGame();
    const button = document.querySelectorAll<HTMLButtonElement>(".toolbar .btn")[2];
    const [a, b, c, d] = t.enemies();

    clickUntilDead(a);
    clickUntilDead(b);
    t.tick(100, 20); // 2 s pause: the streak is over
    clickUntilDead(c);
    clickUntilDead(d);
    assert.ok(button.hidden);

    t.game.boosterUnlocked = true;
    await t.game.startGame(1);
    assert.equal(t.game.boosterUnlocked, false);
  });
});

describe("Game · pause", () => {
  it("P and Esc pause and resume, and the timer stands still", async () => {
    const t = await newGame();
    t.tick(1000);
    const remaining = t.game.remainingTime;

    pressKey("KeyP");
    assert.equal(t.game.phase, "paused");
    t.tick(5000);
    assert.equal(t.game.remainingTime, remaining, "timer frozen");
    assert.equal(t.calls.pauseBg, 1, "music paused");

    pressKey("Escape");
    assert.equal(t.game.phase, "playing");
    assert.equal(t.calls.playBg, 2, "music resumed");
  });

  it("a hidden tab pauses the game by itself", async () => {
    const t = await newGame();

    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete (document as any).hidden;

    assert.equal(t.game.phase, "paused");
  });

  it("slimes can't be clicked while paused", async () => {
    const t = await newGame();
    pressKey("KeyP");
    assert.ok(t.enemies().every((e) => e.sprite.eventMode === "none"));

    pressKey("KeyP");
    assert.ok(t.enemies().every((e) => e.sprite.eventMode === "static"));
  });

  it("the keys do nothing on an end screen or in the menu", async () => {
    const t = await newGame();
    t.game.endGame(false);
    pressKey("KeyP");
    assert.equal(t.game.phase, "ended");

    const menu = await newGame({ start: false });
    pressKey("KeyP");
    assert.equal(menu.game.phase, "menu");
  });

  it("the pause button toggles its label", async () => {
    await newGame();
    const pause = document.querySelectorAll<HTMLButtonElement>(".toolbar .btn")[1];
    assert.equal(pause.textContent, "Pause");

    pause.click();
    assert.equal(pause.textContent, "Resume");
  });

  it("the pause menu: Restart starts the level again, Exit goes to the levels", async () => {
    const t = await newGame();
    const buttons = () =>
      Array.from(document.querySelectorAll<HTMLButtonElement>(".panel--pause .actions .btn"));

    pressKey("KeyP");
    assert.equal(t.game.phase, "paused");
    buttons()[2].click(); // restart
    await Promise.resolve();
    assert.ok(["loading", "playing"].includes(t.game.phase), t.game.phase);
  });

  it("the pause menu: Exit leaves the round for the level select", async () => {
    const t = await newGame();

    pressKey("KeyP");
    document.querySelectorAll<HTMLButtonElement>(".panel--pause .actions .btn")[3].click();

    assert.equal(t.game.phase, "menu");
    assert.ok(!document.getElementById("levels-title")!.closest<HTMLElement>(".overlay")!.hidden);
    assert.ok(document.getElementById("pause-title")!.closest<HTMLElement>(".overlay")!.hidden);
  });
});

describe("Game · pause with the settings open", () => {
  it("P and Esc leave the pause alone while the settings are on top of it", async () => {
    const t = await newGame();
    pressKey("KeyP");
    assert.equal(t.game.phase, "paused");

    t.game.uiManager.openSettings();
    pressKey("KeyP");
    assert.equal(t.game.phase, "paused", "P is ignored");

    pressKey("Escape"); // closes the settings only
    assert.ok(!t.game.uiManager.isSettingsOpen());
    assert.equal(t.game.phase, "paused");

    pressKey("Escape");
    assert.equal(t.game.phase, "playing");
  });
});

describe("Game · wrong clicks (Hard Mode)", () => {
  const wrongEnemy = (t: any) =>
    t.enemies().find((e: any) => e.getColor() !== t.game.gameColor);

  it("costs 5 seconds and resets the combo", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.combo = 2;
    const before = t.game.remainingTime;

    const enemy = wrongEnemy(t);
    enemy.behavior.onClick(enemy);

    assert.approx(t.game.remainingTime, before - 5);
    assert.equal(t.game.combo, 0);
    assert.ok(!enemy.getIsDead(), "the slime survives");
  });

  it("gives feedback: sound, shake, flash and a floating '-5s'", async () => {
    const t = await newGame({ mode: GameMode.hard });
    const enemy = wrongEnemy(t);
    enemy.behavior.onClick(enemy);

    assert.equal(t.calls.playWrong, 1);
    assert.ok(t.root.classList.contains("game--shake"), "shake");
    assert.ok(document.querySelector(".flash")!.classList.contains("flash--on"), "flash");
    assert.equal(t.game.effects.items.length, 1);
    assert.equal(t.game.effects.items[0].display.text, "-5s");
  });

  it("can't push the timer below zero", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.remainingTime = 2;
    const enemy = wrongEnemy(t);
    enemy.behavior.onClick(enemy);

    assert.equal(t.game.remainingTime, 0);
    t.tick(16);
    assert.ok(isShown("lose-title"));
  });

  it("normal mode has no colors: every slime is green and any click kills", async () => {
    const t = await newGame({ mode: GameMode.normal });
    assert.ok(t.enemies().every((e) => e.getColor() === "green"));

    const before = t.game.remainingTime;
    const enemy = t.enemies()[1]; // configured as "red" in the level file
    enemy.behavior.onClick(enemy);

    assert.ok(enemy.getIsDead());
    assert.equal(t.game.remainingTime, before, "no penalty");
  });
});

describe("Game · combo", () => {
  it("every 3rd quick hit gives bonus time", async () => {
    const t = await newGame();
    const start = t.game.remainingTime;
    const [a, b, c] = t.enemies();

    clickUntilDead(a);
    clickUntilDead(b);
    assert.equal(t.game.remainingTime, start, "no bonus after 2 hits");

    clickUntilDead(c);
    assert.approx(t.game.remainingTime, start + COMBO_BONUS_TIME);
    assert.equal(t.game.combo, 3);
  });

  it("a pause of more than 1.5 s restarts the streak", async () => {
    const t = await newGame();
    const [a, b, c, d] = t.enemies();
    clickUntilDead(a);
    clickUntilDead(b);
    clickUntilDead(c);

    t.tick(2000);
    const before = t.game.remainingTime;
    clickUntilDead(d);

    assert.equal(t.game.combo, 1);
    assert.equal(t.game.remainingTime, before);
  });

  it("kills spawn particles and floating texts that later expire", async () => {
    const t = await newGame();
    const [a, b, c] = t.enemies();
    clickUntilDead(a);
    clickUntilDead(b);
    clickUntilDead(c);

    assert.ok(t.game.effects.items.length > 30, "bursts + combo texts");
    t.tick(1500);
    assert.equal(t.game.effects.items.length, 0, "all gone after 1.5 s");
  });

  it("bonus time never makes the progress bar overflow", async () => {
    const t = await newGame();
    killAll(t.enemies().slice(0, 3));

    const bar = document.querySelector<HTMLElement>(".bar--time")!;
    assert.ok(parseFloat(bar.style.width) <= 100);
  });
});

describe("Game · tough slimes", () => {
  const toughLevel = [slime(300, 300, "green", "tough"), slime(100, 100)];

  it("take two hits and count as one kill", async () => {
    const t = await newGame({ enemies: toughLevel });
    const tough = t.enemies()[0];

    tough.behavior.onClick(tough);
    assert.ok(!tough.getIsDead());
    assert.equal(t.game.enemyKilledCount, 0);
    assert.equal(t.calls.playHit, 1);
    assert.equal(t.calls.playKill, 0);

    tough.behavior.onClick(tough);
    assert.ok(tough.getIsDead());
    assert.equal(t.game.enemyKilledCount, 1);
    assert.equal(t.calls.playKill, 1);
  });

  it("a hit on a tough slime also counts for the combo", async () => {
    const t = await newGame({ enemies: toughLevel });
    const tough = t.enemies()[0];
    tough.behavior.onClick(tough);

    assert.equal(t.game.combo, 1);
  });
});

describe("Game · Hard Mode color", () => {
  it("always changes to another color that is still alive", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.remainingTime = t.game.totalTime = 1e9;

    for (let i = 0; i < 200; i++) {
      const before = t.game.gameColor;
      t.tick(3000);
      assert.notEqual(t.game.gameColor, before, `change #${i}`);
    }
  });

  it("keeps a defined color when no slimes are left alive", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.remainingTime = t.game.totalTime = 1e9;
    t.enemies().forEach((e) => e.kill());

    const before = t.game.gameColor;
    t.tick(3000);
    assert.equal(t.game.gameColor, before);
  });

  it("starts on a color that exists in the level", async () => {
    const t = await newGame({ mode: GameMode.hard, enemies: [slime(100, 100, "blue")] });
    assert.equal(t.game.gameColor, "blue");
    assert.equal(document.body.dataset.color, "blue");
  });

  it("warns shortly before the change: pulsing bar and a tick", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.remainingTime = t.game.totalTime = 1e9;
    const bar = document.querySelector(".bar--color")!;

    t.tick(2000);
    assert.ok(!bar.classList.contains("bar--warn"), "quiet at 2.0 s");

    t.tick(400);
    assert.ok(bar.classList.contains("bar--warn"), "warning at 2.4 s");
    assert.equal(t.calls.playTick, 1);

    t.tick(100);
    assert.equal(t.calls.playTick, 1, "ticks once per cycle");

    t.tick(600);
    assert.ok(!bar.classList.contains("bar--warn"), "cleared after the change");
  });

  it("the color bar is shown in Hard Mode only", async () => {
    await newGame({ mode: GameMode.normal });
    assert.ok(document.querySelector<HTMLElement>(".bar--color")!.hidden);

    await newGame({ mode: GameMode.hard });
    assert.ok(!document.querySelector<HTMLElement>(".bar--color")!.hidden);
  });

  it("normal mode never tints the page", async () => {
    await newGame({ mode: GameMode.normal });
    assert.equal(document.body.dataset.color, undefined);
  });
});

describe("Game · loading levels", () => {
  it("a failed download returns to the menu and shows an error", async () => {
    const t = await newGame({ start: false });
    goOffline();

    t.game.onSelectMode(GameMode.normal);
    t.game.onPickLevel(1);
    await settle(t.game);

    assert.equal(t.game.phase, "menu");
    assert.ok(!document.querySelector<HTMLElement>(".toast")!.hidden, "error toast");
    assert.ok(isShown("levels-title"), "level select is still there to retry");

    goOffline(false);
    t.game.onPickLevel(1);
    await settle(t.game);
    assert.equal(t.game.phase, "playing", "retry works");
  });

  it("double-clicking a level loads it once", async () => {
    const t = await newGame({ start: false });
    t.game.onSelectMode(GameMode.normal);
    t.game.onPickLevel(1);
    t.game.onPickLevel(1);
    await settle(t.game);

    assert.equal(t.enemies().length, 6);
  });

  it("an invalid level file is rejected", async () => {
    const bad = [
      { timeLimit: -1, enemies: [] },
      { timeLimit: 60, enemies: [{ x: 1, y: 1, speed: 0.1, color: "pink" }] },
      "not a level",
    ];

    for (const level of bad) {
      const t = await newGame({ start: false, enemies: [] });
      const { serveLevel } = await import("./helpers");
      serveLevel(level);
      t.game.onSelectMode(GameMode.normal);
      t.game.onPickLevel(1);
      await settle(t.game);

      assert.equal(t.game.phase, "menu", JSON.stringify(level));
    }
  });

  it("Retry restarts the same level with fresh slimes", async () => {
    const t = await newGame();
    killAll(t.enemies().slice(0, 2));
    t.game.endGame(false);
    t.game.retryGame();
    await settle(t.game);

    assert.equal(t.game.phase, "playing");
    assert.equal(t.enemies().length, 6);
    assert.equal(t.enemies().filter((e) => e.getIsDead()).length, 0);
    assert.equal(t.game.enemyKilledCount, 0);
  });

  it("Next Level loads the following level", async () => {
    const t = await newGame();
    t.game.elapsedTime = 5;
    killAll(t.enemies());
    t.game.loadNextLevel();
    await settle(t.game);

    assert.equal(t.game.currentLevel, 2);
    assert.equal(t.game.phase, "playing");
  });
});

describe("Game · menus, progress and unlocking", () => {
  it("Hard Mode level select starts with only level 1 open", async () => {
    const t = await newGame({ start: false });
    t.game.onSelectMode(GameMode.hard);

    assert.equal(cards().length, MAX_LEVEL);
    assert.ok(!cards()[0].disabled);
    assert.ok(cards().slice(1).every((card) => card.disabled));
  });

  it("a locked level can't be started", async () => {
    const t = await newGame({ start: false });
    t.game.onSelectMode(GameMode.hard);
    t.game.onPickLevel(3);
    await settle(t.game);

    assert.equal(t.game.phase, "menu");
  });

  it("beating a level unlocks the next one, saves stars and best time", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.elapsedTime = 30;
    t.game.endGame(true);

    assert.ok(document.querySelector(".stats--record"), "first clear is a record");
    assert.ok(document.querySelector(".stats")!.textContent!.includes("30.0"));

    t.game.backToLevels();
    assert.ok(!cards()[1].disabled, "level 2 open");
    assert.ok(cards()[2].disabled, "level 3 still locked");
    assert.equal(cards()[0].querySelectorAll(".star--on").length, 2);
    assert.equal(
      JSON.parse(localStorage.getItem("catch-the-slime:v1")!).levels["hard:1"].bestTime,
      30
    );
  });

  it("only a faster time counts as a new record", async () => {
    const t = await newGame({ mode: GameMode.hard });
    const play = async (seconds: number) => {
      t.game.onPickLevel(1);
      await settle(t.game);
      t.game.elapsedTime = seconds;
      t.game.endGame(true);
      const text = document.querySelector(".stats")!.textContent!;
      const record = !!document.querySelector(".stats--record");
      t.game.backToLevels();
      return { text, record };
    };

    t.game.elapsedTime = 30;
    t.game.endGame(true);
    t.game.backToLevels();

    const slower = await play(45);
    assert.ok(!slower.record, "45 s is no record");
    assert.ok(slower.text.includes("Best: 30.0"), slower.text);

    const faster = await play(12);
    assert.ok(faster.record, "12 s is a record");
    assert.ok(faster.text.includes("12.0"), faster.text);
  });

  it("progress is kept separately for Normal and Hard", async () => {
    const t = await newGame({ mode: GameMode.normal });
    t.game.elapsedTime = 5;
    t.game.endGame(true);

    const hard = await newGame({ start: false });
    hard.game.onSelectMode(GameMode.hard);
    assert.ok(cards()[1].disabled, "hard level 2 is still locked");
  });

  it("a level can be picked after returning to the level list", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.elapsedTime = 5;
    t.game.endGame(true);
    t.game.backToLevels();
    t.game.onPickLevel(2);
    await settle(t.game);

    assert.equal(t.game.phase, "playing");
    assert.equal(t.game.currentLevel, 2);
  });

  it("'Back' on the level list returns to the main menu", async () => {
    const t = await newGame({ start: false });
    t.game.onSelectMode(GameMode.normal);
    assert.ok(isShown("levels-title") && !isShown("menu-title"));

    t.game.backToStart();
    assert.ok(isShown("menu-title") && !isShown("levels-title"));
  });

  it("'Levels' on an end screen clears the field and tint", async () => {
    const t = await newGame({ mode: GameMode.hard });
    t.game.endGame(false);
    t.game.backToLevels();

    assert.equal(t.game.phase, "menu");
    assert.equal(t.enemies().length, 0);
    assert.equal(document.body.dataset.color, undefined);
    assert.ok(isShown("levels-title"));
  });
});
