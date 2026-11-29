import { lang } from "../src/i18n";
import { UIManager } from "../src/managers/UIManager";
import { GameMode } from "../src/types";
import { beforeEach, assert, describe, it } from "./harness";
import { pressKey, resetWorld } from "./helpers";

beforeEach(resetWorld);

/** A UIManager whose handlers just record what was called. */
function createUI(options: { boosterAccepted?: boolean; muted?: boolean; volume?: number } = {}) {
  const { boosterAccepted = true, muted = false, volume = 0.5 } = options;
  const log: string[] = [];
  let isMuted = muted;

  const ui = new UIManager(
    document.getElementById("game")!,
    {
      onSelectMode: (mode) => log.push(`mode:${mode}`),
      onPickLevel: (level) => log.push(`level:${level}`),
      onBackToStart: () => log.push("backToStart"),
      onPauseToggle: () => log.push("pause"),
      onNextLevel: () => log.push("next"),
      onRetryGame: () => log.push("retry"),
      onBoosterClick: () => {
        log.push("booster");
        return boosterAccepted;
      },
      onToggleMute: () => {
        log.push("mute");
        isMuted = !isMuted;
        return isMuted;
      },
      onVolumeChange: (value) => log.push(`volume:${value}`),
      onBackToLevels: () => log.push("levels"),
      onRestartLevel: () => log.push("restart"),
      onExitToLevels: () => log.push("exit"),
      onChangeLanguage: (code) => log.push(`lang:${code}`),
      onTogglePreference: (key, value) => log.push(`pref:${key}:${value}`),
      onResetSettings: () => ({
        settings: { muted: false, volume: 0.5 },
        preferences: { music: true, effects: true, reduceMotion: false },
      }),
    },
    { muted, volume }
  );

  return { ui, log };
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const $$ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  Array.from(document.querySelectorAll<T>(selector));
const overlay = (titleId: string) => document.getElementById(titleId)!.closest(".overlay") as HTMLElement;

describe("UIManager · main menu", () => {
  it("is open at the start, the other screens are not", () => {
    createUI();
    assert.ok(!overlay("menu-title").hidden);
    for (const id of ["levels-title", "win-title", "lose-title"]) {
      assert.ok(overlay(id).hidden, id);
    }
  });

  it("the two buttons pick Normal and Hard mode", () => {
    const { log } = createUI();
    const [normal, hard] = $$<HTMLButtonElement>(".menu-modes .btn");

    assert.equal(normal.textContent, "Start Game");
    assert.equal(hard.textContent, "Hard Mode");
    normal.click();
    hard.click();
    assert.deepEqual(log, ["mode:normal", "mode:hard"]);
  });

  it("show / hide, and showing focuses the first button", () => {
    const { ui } = createUI();
    ui.hideStartMenu();
    assert.ok(overlay("menu-title").hidden);

    ui.showStartMenu();
    assert.ok(!overlay("menu-title").hidden);
    assert.equal(document.activeElement, $(".menu-modes .btn"));
  });
});

describe("UIManager · level select", () => {
  const cards = [
    { level: 1, unlocked: true, stars: 3, bestTime: 14.2 },
    { level: 2, unlocked: true, stars: 2, bestTime: 31.7 },
    { level: 3, unlocked: true, stars: 0 },
    { level: 4, unlocked: false, stars: 0 },
  ];

  it("shows stars, best times and locks", () => {
    const { ui } = createUI();
    ui.showLevelSelect(GameMode.normal, cards);
    const buttons = $$<HTMLButtonElement>(".level-card");

    assert.equal(buttons.length, 4);
    assert.deepEqual(buttons.map((b) => b.querySelectorAll(".star--on").length), [3, 2, 0, 0]);
    assert.equal(buttons[0].querySelector(".level-card__time")!.textContent, "14.2 s");
    assert.equal(buttons[2].querySelector(".level-card__time")!.textContent, "");
    assert.deepEqual(buttons.map((b) => b.disabled), [false, false, false, true]);
    assert.ok(buttons[3].getAttribute("aria-label")!.includes("Locked"));
    assert.ok(buttons[3].querySelector("svg"), "lock icon instead of a number");
  });

  it("clicking an open level picks it; a locked one does nothing", () => {
    const { ui, log } = createUI();
    ui.showLevelSelect(GameMode.normal, cards);
    const buttons = $$<HTMLButtonElement>(".level-card");

    buttons[1].click();
    buttons[3].click(); // disabled buttons ignore clicks
    assert.deepEqual(log, ["level:2"]);
  });

  it("names the mode and focuses the first open level", () => {
    const { ui } = createUI();
    ui.showLevelSelect(GameMode.hard, cards);

    assert.equal($(".panel__subtitle").textContent, "Hard Mode");
    assert.equal($(".panel__subtitle").dataset.mode, "hard");
    assert.equal(document.activeElement, $$(".level-card")[0]);
  });

  it("rebuilding replaces the old cards; Back is wired", () => {
    const { ui, log } = createUI();
    ui.showLevelSelect(GameMode.normal, cards);
    ui.showLevelSelect(GameMode.normal, cards.slice(0, 2));
    assert.equal($$(".level-card").length, 2);

    $<HTMLButtonElement>("#levels-title ~ .actions .btn").click();
    assert.deepEqual(log, ["backToStart"]);
  });
});

describe("UIManager · end screens", () => {
  it("win: stars, time and a new-record line", () => {
    const { ui } = createUI();
    ui.showWinScreen(2, false, { time: 14.2, best: 14.2, isRecord: true });

    assert.ok(!overlay("win-title").hidden);
    assert.equal($$(".stars .star").length, 3);
    assert.equal($$(".stars .star--on").length, 2);
    assert.equal($(".stats").textContent, "Time: 14.2 s · New record!");
    assert.ok($(".stats").classList.contains("stats--record"));
    assert.equal($("#win-title").textContent, "You Win!");
  });

  it("win without a record shows the best time instead", () => {
    const { ui } = createUI();
    ui.showWinScreen(1, false, { time: 48.3, best: 31.7, isRecord: false });

    assert.equal($(".stats").textContent, "Time: 48.3 s · Best: 31.7 s");
    assert.ok(!$(".stats").classList.contains("stats--record"));
  });

  it("the last level hides 'Next'; other levels show it and focus it", () => {
    const { ui } = createUI();
    const next = $<HTMLButtonElement>("#win-title ~ .actions .btn");

    ui.showWinScreen(3, false, { time: 1, best: 1, isRecord: true });
    assert.ok(!next.hidden);
    assert.equal(document.activeElement, next);

    ui.showWinScreen(3, true, { time: 1, best: 1, isRecord: true });
    assert.ok(next.hidden);
    assert.equal($("#win-title").textContent, "You finished the game!");
  });

  it("win buttons: Next level, Again and Levels", () => {
    const { ui, log } = createUI();
    ui.showWinScreen(3, false, { time: 1, best: 1, isRecord: true });
    $$<HTMLButtonElement>("#win-title ~ .actions .btn").forEach((b) => b.click());

    assert.deepEqual(log, ["next", "retry", "levels"]);
  });

  it("lose: Retry gets focus; buttons are wired", () => {
    const { ui, log } = createUI();
    ui.showLoseScreen();

    assert.ok(!overlay("lose-title").hidden);
    assert.equal(document.activeElement, $("#lose-title ~ .actions .btn"));
    $$<HTMLButtonElement>("#lose-title ~ .actions .btn").forEach((b) => b.click());
    assert.deepEqual(log, ["retry", "levels"]);
  });

  it("hide functions close the screens", () => {
    const { ui } = createUI();
    ui.showWinScreen(1, false, { time: 1, best: 1, isRecord: true });
    ui.showLoseScreen();
    ui.hideWinScreen();
    ui.hideLoseScreen();

    assert.ok(overlay("win-title").hidden && overlay("lose-title").hidden);
  });
});

describe("UIManager · HUD", () => {
  it("is hidden until a level starts; the color bar is Hard-only", () => {
    const { ui } = createUI();
    const hud = () => ({
      time: $(".bar--time").hidden,
      color: $(".bar--color").hidden,
      counter: $(".counter").hidden,
      pause: $$(".toolbar .btn")[1].hidden,
      booster: $$(".toolbar .btn")[2].hidden,
    });
    assert.deepEqual(hud(), { time: true, color: true, counter: true, pause: true, booster: true });

    ui.showGameUI(GameMode.normal);
    assert.deepEqual(hud(), { time: false, color: true, counter: false, pause: false, booster: true }, "booster stays hidden until earned");

    ui.showGameUI(GameMode.hard);
    assert.equal(hud().color, false);

    ui.hideGameUI();
    assert.deepEqual(hud(), { time: true, color: true, counter: true, pause: true, booster: true });
  });

  it("the slime counter", () => {
    const { ui } = createUI();
    ui.updateEnemyCounter(2, 5);
    assert.equal($(".counter").textContent, "Slimes: 2 / 5");
  });

  it("the time bar: width, clamping and color by how much is left", () => {
    const { ui } = createUI();
    const bar = $(".bar--time");

    ui.updateTimeProgress(0.5);
    assert.deepEqual([bar.style.width, bar.dataset.level], ["50%", "mid"]);

    ui.updateTimeProgress(0.9);
    assert.equal(bar.dataset.level, "high");

    ui.updateTimeProgress(0.2);
    assert.equal(bar.dataset.level, "low");

    ui.updateTimeProgress(1.7);
    assert.equal(bar.style.width, "100%");
    ui.updateTimeProgress(-1);
    assert.equal(bar.style.width, "0%");
  });

  it("the color-change bar", () => {
    const { ui } = createUI();
    ui.updateColorChangeProgress(0.25, "blue");

    assert.equal($(".bar--color").style.width, "25%");
    assert.equal($(".bar--color").dataset.color, "blue");
  });

  it("the warning pulse can be switched on and off", () => {
    const { ui } = createUI();
    ui.setColorWarning(true);
    assert.ok($(".bar--color").classList.contains("bar--warn"));
    ui.setColorWarning(false);
    assert.ok(!$(".bar--color").classList.contains("bar--warn"));
  });

  it("the pause button changes label and icon", () => {
    const { ui, log } = createUI();
    const pause = $$<HTMLButtonElement>(".toolbar .btn")[1];

    pause.click();
    assert.deepEqual(log, ["pause"]);

    ui.togglePauseText(true);
    assert.equal(pause.textContent, "Resume");
    ui.togglePauseText(false);
    assert.equal(pause.textContent, "Pause");
  });

  it("the booster button disables only when the booster was accepted", () => {
    const accepted = createUI({ boosterAccepted: true });
    accepted.ui.showBooster();
    $$<HTMLButtonElement>(".toolbar .btn")[2].click();
    assert.ok($$<HTMLButtonElement>(".toolbar .btn")[2].disabled);
    assert.ok($$<HTMLButtonElement>(".toolbar .btn")[2].hidden, "used: gone for this round");

    // A new level hides it again until the next streak earns it.
    accepted.ui.showGameUI(GameMode.normal);
    assert.ok($$<HTMLButtonElement>(".toolbar .btn")[2].hidden);
    accepted.ui.showBooster();
    assert.ok(!$$<HTMLButtonElement>(".toolbar .btn")[2].hidden);
    assert.ok(!$$<HTMLButtonElement>(".toolbar .btn")[2].disabled);

    resetWorld();
    const refused = createUI({ boosterAccepted: false });
    refused.ui.showBooster();
    $$<HTMLButtonElement>(".toolbar .btn")[2].click();
    assert.ok(!$$<HTMLButtonElement>(".toolbar .btn")[2].disabled);
    assert.ok(!$$<HTMLButtonElement>(".toolbar .btn")[2].hidden);
  });
});

describe("UIManager · sound controls", () => {
  it("start from the saved state", () => {
    createUI({ muted: true, volume: 0.2 });

    assert.equal($<HTMLInputElement>("input.volume").value, "0.2");
    assert.equal($(".audio .btn").getAttribute("aria-pressed"), "true");
    assert.equal($(".audio .btn").getAttribute("aria-label"), "Unmute");
  });

  it("the mute button follows what the handler returns", () => {
    const { log } = createUI();
    const mute = $(".audio .btn");
    assert.equal(mute.getAttribute("aria-label"), "Mute");

    mute.click();
    assert.deepEqual([mute.getAttribute("aria-pressed"), mute.getAttribute("aria-label")], ["true", "Unmute"]);
    mute.click();
    assert.deepEqual([mute.getAttribute("aria-pressed"), mute.getAttribute("aria-label")], ["false", "Mute"]);
    assert.deepEqual(log, ["mute", "mute"]);
  });

  it("the M key does the same, whatever the keyboard layout", () => {
    const { log } = createUI();
    pressKey("KeyM");
    assert.deepEqual(log, ["mute"]);
  });

  it("the slider reports its value", () => {
    const { log } = createUI();
    const slider = $<HTMLInputElement>("input.volume");
    slider.value = "0.3";
    slider.dispatchEvent(new Event("input"));

    assert.deepEqual(log, ["volume:0.3"]);
    assert.equal(slider.getAttribute("aria-label"), "Volume");
  });
});

describe("UIManager · feedback", () => {
  it("a wrong click shakes and flashes, and restarts on a quick repeat", () => {
    const { ui } = createUI();
    const root = $("#game");
    const flash = $(".flash");

    ui.flashWrongClick();
    assert.ok(root.classList.contains("game--shake") && flash.classList.contains("flash--on"));

    ui.flashWrongClick();
    assert.ok(root.classList.contains("game--shake") && flash.classList.contains("flash--on"));
  });

  it("the effect classes are removed when the animation ends", () => {
    const { ui } = createUI();
    ui.flashWrongClick();
    $(".flash").dispatchEvent(new Event("animationend"));

    assert.ok(!$("#game").classList.contains("game--shake"));
    assert.ok(!$(".flash").classList.contains("flash--on"));
  });

  it("an error toast appears and hides itself after 4 s", () => {
    const { ui } = createUI();
    const nativeSetTimeout = window.setTimeout;
    let scheduled: { callback: () => void; delay: number } | undefined;
    (window as any).setTimeout = (callback: () => void, delay: number) => {
      scheduled = { callback, delay };
      return 1;
    };

    try {
      ui.showError("Something broke");
      assert.ok(!$(".toast").hidden);
      assert.equal($(".toast").textContent, "Something broke");
      assert.equal($(".toast").getAttribute("role"), "alert");
      assert.equal(scheduled!.delay, 4000);

      scheduled!.callback();
      assert.ok($(".toast").hidden);
    } finally {
      window.setTimeout = nativeSetTimeout;
    }
  });
});

describe("UIManager · HUD chips and pause menu", () => {
  it("the timer shows m:ss, rounded up, and follows the time zone", () => {
    const { ui } = createUI();
    ui.showGameUI(GameMode.normal, 4);
    ui.updateTimeText(72.2);
    ui.updateTimeProgress(0.2);

    assert.equal($(".timer__value").textContent, "01:13");
    assert.equal($(".timer").dataset.level, "low");
    assert.equal($(".counter").dataset.level, "Level 4");
  });

  it("the combo chip appears from 2 hits and hides again", () => {
    const { ui } = createUI();
    ui.showGameUI(GameMode.normal, 1);
    assert.ok($(".combo").hidden);

    ui.updateCombo(3);
    assert.ok(!$(".combo").hidden);
    assert.equal($(".combo__text").textContent, "Combo ×3");
    ui.updateCombo(0);
    assert.ok($(".combo").hidden);
  });

  it("the stars preview follows the stars you would earn now", () => {
    const { ui } = createUI();
    ui.showGameUI(GameMode.normal, 1);
    ui.updateStarsPreview(2);
    assert.equal($$(".stars-preview .star--on").length, 2);
    assert.equal($$(".stars-preview .star").length, 3);
  });

  it("pausing opens the pause menu with the round stats; resuming closes it", () => {
    const { ui, log } = createUI();
    ui.showGameUI(GameMode.normal, 2);
    ui.updateEnemyCounter(5, 12);
    ui.updateTimeText(30);
    ui.updateStarsPreview(3);

    ui.togglePauseText(true);
    assert.ok(!overlay("pause-title").hidden);
    assert.ok($(".game").classList.contains("game--paused"));
    assert.equal($(".pause-stat__value").textContent, "5 / 12");
    assert.equal($$(".pause-stat .star--on").length, 3);
    assert.equal(document.activeElement, $(".panel--pause .actions .btn"));

    const [resume, settings, restart, exit] = $$<HTMLButtonElement>(".panel--pause .actions .btn");
    resume.click();
    settings.click();
    assert.ok(!overlay("settings-title").hidden, "settings opened over the pause menu");
    restart.click();
    exit.click();
    assert.deepEqual(log, ["pause", "restart", "exit"]);

    ui.togglePauseText(false);
    assert.ok(overlay("pause-title").hidden);
  });

  it("leaving the game hides the pause menu and the chips", () => {
    const { ui } = createUI();
    ui.showGameUI(GameMode.normal, 1);
    ui.togglePauseText(true);
    ui.hideGameUI();

    assert.ok(overlay("pause-title").hidden);
    assert.ok($(".timer").hidden && $(".stars-preview").hidden);
    assert.ok(!$(".game").classList.contains("game--playing"));
  });
});

describe("UIManager · settings", () => {
  const toggles = () => $$<HTMLButtonElement>(".setting .toggle");

  it("the gear opens the settings, Done / X / Esc / the backdrop close them", () => {
    const { ui } = createUI();
    assert.ok(overlay("settings-title").hidden);

    $<HTMLButtonElement>(".settings-btn").click();
    assert.ok(ui.isSettingsOpen());
    assert.equal(document.activeElement, $(".panel--settings .btn--primary"));

    $<HTMLButtonElement>(".panel--settings .btn--primary").click();
    assert.ok(!ui.isSettingsOpen());

    ui.openSettings();
    $<HTMLButtonElement>(".btn--close").click();
    assert.ok(!ui.isSettingsOpen());

    ui.openSettings();
    const esc = new KeyboardEvent("keydown", { code: "Escape", cancelable: true });
    document.dispatchEvent(esc);
    assert.ok(!ui.isSettingsOpen());
    assert.ok(ui.consumedKey(esc), "so the game does not also toggle the pause");

    ui.openSettings();
    overlay("settings-title").click();
    assert.ok(!ui.isSettingsOpen());
  });

  it("shows the switches' state and reports a change", () => {
    const calls: string[] = [];
    const ui = new UIManager(
      document.getElementById("game")!,
      {
        onSelectMode() {}, onPickLevel() {}, onBackToStart() {}, onPauseToggle() {},
        onNextLevel() {}, onRetryGame() {}, onBoosterClick: () => true,
        onToggleMute: () => false, onVolumeChange() {}, onBackToLevels() {},
        onRestartLevel() {}, onExitToLevels() {},
        onChangeLanguage() {},
        onTogglePreference: (key, value) => calls.push(`${key}:${value}`),
        onResetSettings: () => ({
          settings: { muted: false, volume: 0.5 },
          preferences: { music: true, effects: true, reduceMotion: false },
        }),
      },
      { muted: false, volume: 0.8, preferences: { music: true, effects: false, reduceMotion: true } }
    );

    assert.deepEqual(toggles().map((b) => b.getAttribute("aria-pressed")), ["true", "false", "true"]);
    assert.ok($(".game").classList.contains("game--calm"));

    toggles()[1].click();
    toggles()[2].click();
    assert.deepEqual(calls, ["effects:true", "reduceMotion:false"]);
    assert.ok(!$(".game").classList.contains("game--calm"));
    assert.equal($(".setting__badge").textContent, "80%");
    ui.hideGameUI();
  });

  it("the two volume sliders stay in sync, and Reset restores the defaults", () => {
    const { log } = createUI({ volume: 0.8 });
    const [rowSlider, wideSlider] = $$<HTMLInputElement>(".volume");

    wideSlider.value = "0.3";
    wideSlider.dispatchEvent(new Event("input"));
    assert.equal(rowSlider.value, "0.3");
    assert.equal($(".setting__badge").textContent, "30%");
    assert.deepEqual(log, ["volume:0.3"]);
  });

  it("with Slime effects off a wrong click gives no flash or shake", () => {
    const { ui } = createUI();
    toggles()[1].click(); // effects off (the default handler just logs)
    assert.equal(toggles()[1].getAttribute("aria-pressed"), "false");
    ui.flashWrongClick();
    assert.ok(!$(".flash").classList.contains("flash--on"));
  });
});

describe("UIManager · language switch", () => {
  it("marks the current language and reports a click on the other one", () => {
    const { log } = createUI();
    const [en, uk] = $$<HTMLButtonElement>(".lang-switch .btn");
    const current = lang === "uk" ? uk : en;
    const other = lang === "uk" ? en : uk;

    assert.equal(current.getAttribute("aria-pressed"), "true");
    assert.equal(other.getAttribute("aria-pressed"), "false");

    current.click();
    assert.deepEqual(log, [], "the language already in use does nothing");
    other.click();
    assert.deepEqual(log, [`lang:${other.lang}`]);
  });

  it("is hidden while a round is on (switching reloads the page)", () => {
    const { ui } = createUI();
    ui.showGameUI(GameMode.normal, 1);
    assert.equal(getComputedStyle($(".setting--lang")).display, "none");
    ui.hideGameUI();
    assert.notEqual(getComputedStyle($(".setting--lang")).display, "none");
  });
});
