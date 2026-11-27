import { type Application, Ticker } from "pixi.js";
import {
  type LevelConfig,
  LevelManager,
  parseLevel,
} from "../managers/LevelManager";
import { UIManager } from "../managers/UIManager";
import type { AssetManager } from "../managers/AssetManager";
import {
  BOOSTER_TIME,
  COLOR_CHANGE_INTERVAL,
  MAX_LEVEL,
  STAR_2_THRESHOLD,
  STAR_3_THRESHOLD,
  WRONG_CLICK_PENALTY,
} from "./constants";
import { resetBodyBackground, updateBodyBackground } from "../utils/uiUtils";
import type { SoundManager } from "../managers/SoundManager";
import type { Enemy } from "../entities/Enemy";
import { t } from "../i18n";
import { type Color, GameMode } from "../types";

type Phase = "menu" | "loading" | "playing" | "paused" | "ended";

export class Game {
  private levelManager: LevelManager;
  private uiManager: UIManager;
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
  private gameMode: GameMode = GameMode.normal;
  private gameColor: Color = "green";
  private colorTimer = 0;

  constructor(
    private app: Application,
    root: HTMLElement,
    private soundManager: SoundManager,
    assetManager: AssetManager
  ) {
    this.levelManager = new LevelManager(
      this.app.stage,
      assetManager,
      this.shouldKill,
      this.onEnemyKilled,
      this.onWrongColorClick
    );
    this.uiManager = new UIManager(
      root,
      this.onClickStartGame,
      this.togglePause,
      this.loadNextLevel,
      this.retryGame,
      this.useBooster,
      this.soundManager.toggleMute,
      this.backToMenu
    );

    // Browsers throttle/stop rendering in background tabs: pause instead of
    // letting the player lose while they are away.
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private async startGame(levelNumber = this.currentLevel) {
    if (this.phase === "loading") return;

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
    this.uiManager.hideStartMenu();
    this.uiManager.hideWinScreen();
    this.uiManager.hideLoseScreen();

    this.enemyKilledCount = 0;
    this.totalEnemies = levelData.enemies.length;
    this.levelTimeLimit = levelData.timeLimit;
    this.totalTime = levelData.timeLimit;
    this.remainingTime = levelData.timeLimit;
    this.elapsedTime = 0;
    this.boosterUsed = false;
    this.colorTimer = 0;

    this.levelManager.loadLevel(levelData, this.gameMode);

    this.soundManager.playBg();

    this.uiManager.togglePauseText(false);
    this.uiManager.updateEnemyCounter(this.enemyKilledCount, this.totalEnemies);
    this.updateProgressBar();
    this.uiManager.showGameUI(this.gameMode);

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

  private onClickStartGame = (gameMode: GameMode) => {
    this.gameMode = gameMode;
    this.currentLevel = 1;

    this.startGame(1);
  };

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

  private onVisibilityChange = () => {
    if (document.hidden && this.phase === "playing") {
      this.togglePause();
    }
  };

  private update = ({ deltaMS }: Ticker) => {
    if (this.phase !== "playing") return;

    // Time is driven by the ticker only, so it can never run while the game
    // is paused or the tab is in the background.
    const deltaSeconds = deltaMS / 1000;
    this.elapsedTime += deltaSeconds;
    this.remainingTime -= deltaSeconds;

    if (this.gameMode === GameMode.hard) {
      this.colorTimer += deltaMS;

      if (this.colorTimer >= COLOR_CHANGE_INTERVAL) {
        this.colorTimer = 0;

        const newColor = this.pickColor(true);
        if (newColor) {
          this.gameColor = newColor;
          updateBodyBackground(newColor);
        }
      }

      this.updateColorChangeProgressBar();
    }

    this.updateProgressBar();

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

  private shouldKill = (enemy: Enemy) => {
    return (
      this.gameMode === GameMode.normal || enemy.getColor() === this.gameColor
    );
  };

  private onWrongColorClick = () => {
    if (this.phase !== "playing") return;

    this.remainingTime = Math.max(0, this.remainingTime - WRONG_CLICK_PENALTY);
    this.updateProgressBar();
  };

  private onEnemyKilled = () => {
    if (this.phase !== "playing") return;

    this.soundManager.playKill();
    this.enemyKilledCount++;

    this.uiManager.updateEnemyCounter(this.enemyKilledCount, this.totalEnemies);

    if (this.enemyKilledCount >= this.totalEnemies) {
      this.endGame(true);
    }
  };

  private endGame = (win: boolean) => {
    // Guarantees exactly one outcome: a win and a loss can never both fire.
    if (this.phase === "ended") return;
    this.phase = "ended";

    this.stopTicker();
    this.levelManager.deactivateEnemies();
    this.soundManager.stopBg();

    this.uiManager.hideGameUI(this.gameMode);

    if (win) {
      // Stars depend on real elapsed time, so the booster can't inflate them.
      let stars = 1;
      if (this.elapsedTime < this.levelTimeLimit * STAR_2_THRESHOLD) stars = 2;
      if (this.elapsedTime < this.levelTimeLimit * STAR_3_THRESHOLD) stars = 3;

      this.uiManager.showWinScreen(stars, this.currentLevel >= MAX_LEVEL);
      this.soundManager.playWin();
    } else {
      this.uiManager.showLoseScreen();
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

  private backToMenu = () => {
    if (this.phase !== "ended") return;

    this.stopTicker();
    this.levelManager.clearLevel();
    this.uiManager.hideWinScreen();
    this.uiManager.hideLoseScreen();
    resetBodyBackground();

    this.currentLevel = 1;
    this.phase = "menu";
    this.uiManager.showStartMenu();
  };

  private useBooster = (): boolean => {
    if (this.phase !== "playing" || this.boosterUsed) return false;

    this.boosterUsed = true;
    this.totalTime += BOOSTER_TIME;
    this.remainingTime += BOOSTER_TIME;

    this.updateProgressBar();

    return true;
  };

  private updateProgressBar() {
    const progress = this.remainingTime / this.totalTime;
    this.uiManager.updateTimeProgress(progress);
  }

  private updateColorChangeProgressBar() {
    const progress = this.colorTimer / COLOR_CHANGE_INTERVAL;
    this.uiManager.updateColorChangeProgress(progress, this.gameColor);
  }
}
