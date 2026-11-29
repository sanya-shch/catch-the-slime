import { type Application, Ticker } from "pixi.js";
import {
  type LevelConfig,
  LevelManager,
  parseLevel,
  timeLimitFor,
} from "../managers/LevelManager";
import { UIManager, type LevelCard } from "../managers/UIManager";
import type { AssetManager } from "../managers/AssetManager";
import {
  BOOSTER_TIME,
  BOOSTER_UNLOCK_COMBO,
  COLOR_CHANGE_INTERVAL,
  COLOR_WARNING_MS,
  COMBO_BONUS_EVERY,
  COMBO_BONUS_TIME,
  COMBO_WINDOW,
  MAX_LEVEL,
  STAR_2_THRESHOLD,
  STAR_3_THRESHOLD,
  WRONG_CLICK_PENALTY,
} from "./constants";
import { resetBodyBackground, updateBodyBackground } from "../utils/uiUtils";
import type { SoundManager } from "../managers/SoundManager";
import type { Enemy } from "../entities/Enemy";
import { COLOR_HEX, Effects } from "../effects/Effects";
import {
  getLevelRecord,
  getPreferences,
  getSettings,
  saveLanguage,
  isLevelUnlocked,
  saveLevelResult,
  savePreferences,
} from "../storage";
import { t } from "../i18n";
import { PORTRAIT_PHONE_QUERY } from "../utils/layout";
import { type Color, GameMode } from "../types";

type Phase = "menu" | "loading" | "playing" | "paused" | "ended";

const YELLOW = 0xf7c948;
const RED = 0xf87171;
const GREEN = 0x33d283;

export class Game {
  private levelManager: LevelManager;
  private uiManager: UIManager;
  private effects: Effects;
  private phase: Phase = "menu";
  private tickerActive = false;
  private enemyKilledCount = 0;
  private totalEnemies = 0;
  private levelTimeLimit = 0;
  private totalTime = 0;
  private remainingTime = 0;
  private elapsedTime = 0;
  private currentLevel = 1;
  private boosterUsed = false;
  private boosterUnlocked = false;
  private gameMode: GameMode = GameMode.normal;
  private gameColor: Color = "green";
  private colorTimer = 0;
  private colorWarned = false;
  private combo = 0;
  private lastHitTime = 0;

  constructor(
    private app: Application,
    root: HTMLElement,
    private soundManager: SoundManager,
    assetManager: AssetManager
  ) {
    this.effects = new Effects(this.app.stage, this.app.ticker);
    this.levelManager = new LevelManager(
      this.app.stage,
      assetManager,
      this.shouldKill,
      this.onEnemyKilled,
      this.onWrongColorClick,
      this.onEnemyHit
    );
    this.uiManager = new UIManager(
      root,
      {
        onSelectMode: this.onSelectMode,
        onPickLevel: this.onPickLevel,
        onBackToStart: this.backToStart,
        onPauseToggle: this.togglePause,
        onNextLevel: this.loadNextLevel,
        onRetryGame: this.retryGame,
        onBoosterClick: this.useBooster,
        onToggleMute: this.soundManager.toggleMute,
        onVolumeChange: this.soundManager.setVolume,
        onBackToLevels: this.backToLevels,
        onRestartLevel: this.restartFromPause,
        onExitToLevels: this.exitFromPause,
        onChangeLanguage: this.onChangeLanguage,
        onTogglePreference: this.onTogglePreference,
        onResetSettings: this.onResetSettings,
      },
      {
        muted: this.soundManager.isMuted(),
        volume: this.soundManager.getVolume(),
        preferences: getPreferences(),
      }
    );
    this.effects.setParticles(getPreferences().effects);

    // Browsers throttle/stop rendering in background tabs: pause instead of
    // letting the player lose while they are away.
    document.addEventListener("visibilitychange", this.onVisibilityChange);

    // Same for a phone turned upright: the game asks to turn it back.
    window
      .matchMedia?.(PORTRAIT_PHONE_QUERY)
      ?.addEventListener?.("change", this.onOrientationChange);

    // Layout-independent keys (event.code), so they work on any keyboard layout.
    document.addEventListener("keydown", this.onKeyDown);
  }

  private async startGame(levelNumber = this.currentLevel) {
    if (this.phase === "loading") return;
    if (!isLevelUnlocked(this.gameMode, levelNumber)) return;

    const previousPhase = this.phase;
    this.phase = "loading";

    let levelData: LevelConfig;
    try {
      const response = await fetch(`assets/levels/level${levelNumber}.json`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      levelData = parseLevel(await response.json());
    } catch (error) {
      console.error(`Failed to load level ${levelNumber}`, error);
      this.phase = previousPhase;
      this.uiManager.showError(t("loadError"));
      return;
    }

    this.currentLevel = levelNumber;

    this.levelManager.clearLevel();
    this.effects.clear();
    this.uiManager.hideStartMenu();
    this.uiManager.hideLevelSelect();
    this.uiManager.hideWinScreen();
    this.uiManager.hideLoseScreen();

    this.enemyKilledCount = 0;
    this.totalEnemies = levelData.enemies.length;
    const timeLimit = timeLimitFor(levelData, this.gameMode);
    this.levelTimeLimit = timeLimit;
    this.totalTime = timeLimit;
    this.remainingTime = timeLimit;
    this.elapsedTime = 0;
    this.boosterUsed = false;
    this.boosterUnlocked = false;
    this.colorTimer = 0;
    this.colorWarned = false;
    this.combo = 0;
    this.lastHitTime = 0;

    this.levelManager.loadLevel(levelData, this.gameMode);

    this.soundManager.playBg();

    this.uiManager.togglePauseText(false);
    this.uiManager.setColorWarning(false);
    this.uiManager.updateEnemyCounter(this.enemyKilledCount, this.totalEnemies);
    this.updateProgressBar();
    this.uiManager.showGameUI(this.gameMode, this.currentLevel);

    if (this.gameMode === GameMode.hard) {
      this.gameColor = this.pickColor(false) ?? this.gameColor;
      updateBodyBackground(this.gameColor);
      this.updateColorChangeProgressBar();
    }

    this.phase = "playing";
    this.startTicker();
  }

  private startTicker() {
    if (this.tickerActive) return;

    this.app.ticker.add(this.update);
    this.tickerActive = true;
  }

  private stopTicker() {
    if (!this.tickerActive) return;

    this.app.ticker.remove(this.update);
    this.tickerActive = false;
  }

  // ----- Menus -----

  private onSelectMode = (gameMode: GameMode) => {
    if (this.phase !== "menu") return;

    this.gameMode = gameMode;
    this.uiManager.hideStartMenu();
    this.showLevelSelect();
  };

  private showLevelSelect() {
    const cards: LevelCard[] = [];

    for (let level = 1; level <= MAX_LEVEL; level++) {
      const record = getLevelRecord(this.gameMode, level);

      cards.push({
        level,
        unlocked: isLevelUnlocked(this.gameMode, level),
        stars: record?.stars ?? 0,
        bestTime: record?.bestTime,
      });
    }

    this.uiManager.showLevelSelect(this.gameMode, cards);
  }

  private onPickLevel = (level: number) => {
    if (this.phase !== "menu") return;

    this.startGame(level);
  };

  private backToStart = () => {
    if (this.phase !== "menu") return;

    this.uiManager.hideLevelSelect();
    this.uiManager.showStartMenu();
  };

  private backToLevels = () => {
    if (this.phase !== "ended") return;

    this.stopTicker();
    this.levelManager.clearLevel();
    this.effects.clear();
    this.uiManager.hideWinScreen();
    this.uiManager.hideLoseScreen();
    resetBodyBackground();

    this.phase = "menu";
    this.showLevelSelect();
  };

  // ----- Pause -----

  private togglePause = () => {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.levelManager.deactivateEnemies();
      this.soundManager.pauseBg();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.levelManager.activateEnemies();
      this.soundManager.playBg();
    } else {
      return;
    }

    this.uiManager.togglePauseText(this.phase === "paused");
  };

  // ----- Settings -----

  private onTogglePreference = (
    key: "music" | "effects" | "reduceMotion",
    value: boolean
  ) => {
    if (key === "music") this.soundManager.setMusic(value);
    else if (key === "effects") this.effects.setParticles(value);

    savePreferences({ [key]: value });
  };

  private onChangeLanguage = (language: "en" | "uk") => {
    saveLanguage(language);

    // A ?lang= in the address would override the saved choice: drop it.
    const url = new URL(window.location.href);
    url.searchParams.delete("lang");
    window.location.replace(url.toString());
  };

  private onResetSettings = () => {
    this.soundManager.resetAudio();
    this.effects.setParticles(true);

    return { settings: getSettings(), preferences: getPreferences() };
  };

  private restartFromPause = () => {
    if (this.phase !== "paused") return;

    this.startGame(this.currentLevel);
  };

  private exitFromPause = () => {
    if (this.phase !== "paused") return;

    this.soundManager.stopBg();
    this.uiManager.hideGameUI(this.gameMode);
    this.uiManager.setColorWarning(false);
    this.phase = "ended";
    this.backToLevels();
  };

  private onOrientationChange = (event: { matches: boolean }) => {
    if (event.matches && this.phase === "playing") this.togglePause();
  };

  private onVisibilityChange = () => {
    if (document.hidden && this.phase === "playing") {
      this.togglePause();
    }
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    // The settings screen already used this key (Esc closes it), and while it
    // is open the game must not pause or resume behind it.
    if (this.uiManager.consumedKey(event) || this.uiManager.isSettingsOpen()) {
      return;
    }

    if (event.code === "KeyP" || event.code === "Escape") {
      if (this.phase === "playing" || this.phase === "paused") {
        event.preventDefault();
        this.togglePause();
      }
    }
  };

  // ----- Main loop -----

  private update = ({ deltaMS }: Ticker) => {
    if (this.phase !== "playing") return;

    // Time is driven by the ticker only, so it can never run while the game
    // is paused or the tab is in the background.
    const deltaSeconds = deltaMS / 1000;
    this.elapsedTime += deltaSeconds;
    this.remainingTime -= deltaSeconds;

    if (this.gameMode === GameMode.hard) {
      this.colorTimer += deltaMS;

      if (
        !this.colorWarned &&
        COLOR_CHANGE_INTERVAL - this.colorTimer <= COLOR_WARNING_MS
      ) {
        this.colorWarned = true;
        this.uiManager.setColorWarning(true);
        this.soundManager.playTick();
      }

      if (this.colorTimer >= COLOR_CHANGE_INTERVAL) {
        this.colorTimer = 0;
        this.colorWarned = false;
        this.uiManager.setColorWarning(false);

        const newColor = this.pickColor(true);
        if (newColor) {
          this.gameColor = newColor;
          updateBodyBackground(newColor);
        }
      }

      this.updateColorChangeProgressBar();
    }

    this.updateProgressBar();
    this.uiManager.updateStarsPreview(this.currentStars());
    this.uiManager.updateCombo(
      this.elapsedTime - this.lastHitTime <= COMBO_WINDOW ? this.combo : 0
    );

    if (this.remainingTime <= 0) {
      this.remainingTime = 0;
      this.endGame(false);
      return;
    }

    this.levelManager.update(deltaMS);
  };

  /** Picks a random color among the slimes that are still alive. */
  private pickColor(excludeCurrent: boolean): Color | undefined {
    const alive = Array.from(
      new Set(
        this.levelManager
          .getEnemies()
          .filter((enemy) => !enemy.getIsDead())
          .map((enemy) => enemy.getColor())
      )
    );

    const candidates = excludeCurrent
      ? alive.filter((color) => color !== this.gameColor)
      : alive;
    const pool = candidates.length > 0 ? candidates : alive;

    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ----- Clicks -----

  private shouldKill = (enemy: Enemy) => {
    return (
      this.gameMode === GameMode.normal || enemy.getColor() === this.gameColor
    );
  };

  private onWrongColorClick = (enemy: Enemy) => {
    if (this.phase !== "playing") return;

    this.combo = 0;
    this.remainingTime = Math.max(0, this.remainingTime - WRONG_CLICK_PENALTY);
    this.updateProgressBar();

    this.soundManager.playWrong();
    this.uiManager.flashWrongClick();

    const { x, y } = enemy.getCenter();
    this.effects.floatText(
      x,
      y - 20,
      t("penalty", { seconds: WRONG_CLICK_PENALTY }),
      RED
    );
  };

  /** A tough slime took a hit but is still alive. */
  private onEnemyHit = (enemy: Enemy) => {
    if (this.phase !== "playing") return;

    this.soundManager.playHit();

    const { x, y } = enemy.getCenter();
    this.effects.burst(x, y, COLOR_HEX[enemy.getColor()], 6);
    this.registerHit(x, y);
  };

  private onEnemyKilled = (enemy: Enemy) => {
    if (this.phase !== "playing") return;

    this.soundManager.playKill();
    this.enemyKilledCount++;

    const { x, y } = enemy.getCenter();
    this.effects.burst(x, y, COLOR_HEX[enemy.getColor()]);
    this.registerHit(x, y);

    this.uiManager.updateEnemyCounter(this.enemyKilledCount, this.totalEnemies);

    if (this.enemyKilledCount >= this.totalEnemies) {
      this.endGame(true);
    }
  };

  /** Builds a streak of quick hits; every few hits in a row give bonus time. */
  private registerHit(x: number, y: number) {
    const inStreak =
      this.combo > 0 && this.elapsedTime - this.lastHitTime <= COMBO_WINDOW;

    this.combo = inStreak ? this.combo + 1 : 1;
    this.lastHitTime = this.elapsedTime;

    if (this.combo >= 2) {
      this.effects.floatText(x, y - 20, t("combo", { n: this.combo }), YELLOW);
    }

    // A long enough streak earns the booster (once per round).
    if (!this.boosterUnlocked && this.combo >= BOOSTER_UNLOCK_COMBO) {
      this.boosterUnlocked = true;
      this.uiManager.showBooster();
      this.effects.floatText(x, y - 72, t("boosterReady"), YELLOW);
    }

    if (this.combo % COMBO_BONUS_EVERY === 0) {
      this.remainingTime += COMBO_BONUS_TIME;
      this.totalTime = Math.max(this.totalTime, this.remainingTime);
      this.updateProgressBar();

      this.effects.floatText(
        x,
        y - 46,
        t("timeBonus", { seconds: COMBO_BONUS_TIME }),
        GREEN
      );
    }
  }

  // ----- End of a level -----

  private endGame = (win: boolean) => {
    // Guarantees exactly one outcome: a win and a loss can never both fire.
    if (this.phase === "ended") return;
    this.phase = "ended";

    this.stopTicker();
    this.levelManager.deactivateEnemies();
    this.soundManager.stopBg();

    this.uiManager.hideGameUI(this.gameMode);
    this.uiManager.setColorWarning(false);

    if (win) {
      // Stars depend on real elapsed time, so the booster can't inflate them.
      const stars = this.currentStars();

      const { isRecord, record } = saveLevelResult(
        this.gameMode,
        this.currentLevel,
        stars,
        this.elapsedTime
      );

      this.uiManager.showWinScreen(stars, this.currentLevel >= MAX_LEVEL, {
        time: this.elapsedTime,
        best: record.bestTime,
        isRecord,
        level: this.currentLevel,
      });
      this.soundManager.playWin();
    } else {
      this.uiManager.showLoseScreen(this.currentLevel);
      this.soundManager.playLose();
    }
  };

  private loadNextLevel = () => {
    if (this.phase !== "ended" || this.currentLevel >= MAX_LEVEL) return;

    this.startGame(this.currentLevel + 1);
  };

  private retryGame = () => {
    if (this.phase !== "ended") return;

    this.startGame(this.currentLevel);
  };

  private useBooster = (): boolean => {
    if (this.phase !== "playing" || !this.boosterUnlocked || this.boosterUsed) {
      return false;
    }

    this.boosterUsed = true;
    this.totalTime += BOOSTER_TIME;
    this.remainingTime += BOOSTER_TIME;

    this.updateProgressBar();

    return true;
  };

  /** Stars for the time spent so far (real elapsed time, not the booster). */
  private currentStars(): number {
    if (this.elapsedTime < this.levelTimeLimit * STAR_3_THRESHOLD) return 3;
    if (this.elapsedTime < this.levelTimeLimit * STAR_2_THRESHOLD) return 2;

    return 1;
  }

  private updateProgressBar() {
    const progress = this.remainingTime / this.totalTime;
    this.uiManager.updateTimeProgress(progress);
    this.uiManager.updateTimeText(this.remainingTime);
  }

  private updateColorChangeProgressBar() {
    const progress = this.colorTimer / COLOR_CHANGE_INTERVAL;
    this.uiManager.updateColorChangeProgress(progress, this.gameColor);
  }
}
