import { Container } from "pixi.js";
import { Enemy } from "../entities/Enemy";
import { EnemyAssets } from "../entities/EnemyAssets";
import { EnemyBehavior } from "../entities/EnemyBehavior";
import { AssetManager } from "./AssetManager";
import { Color, EnemyType, GameMode } from "../types";

export interface EnemyConfig {
  x: number;
  y: number;
  speed: number;
  color: Color;
  type: EnemyType;
}

export interface LevelConfig {
  enemies: EnemyConfig[];
  /** Seconds for the level (Hard Mode, and Normal Mode if it has no own limit). */
  timeLimit: number;
  /** Normal Mode is much easier (no color rule), so it may have less time. */
  normalTimeLimit?: number;
}

/** The time limit of a level in the given mode. */
export function timeLimitFor(level: LevelConfig, mode: GameMode): number {
  return mode === GameMode.normal
    ? level.normalTimeLimit ?? level.timeLimit
    : level.timeLimit;
}

const COLORS: readonly string[] = ["red", "green", "blue"];
const TYPES: readonly string[] = ["normal", "tough"];

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Validates level JSON loaded from the network, so a broken file fails loudly. */
export function parseLevel(data: unknown): LevelConfig {
  if (typeof data !== "object" || data === null) {
    throw new Error("Level data must be an object");
  }

  const { enemies, timeLimit, normalTimeLimit } = data as Record<
    string,
    unknown
  >;

  if (!isFiniteNumber(timeLimit) || timeLimit <= 0) {
    throw new Error("Level timeLimit must be a positive number");
  }
  if (
    normalTimeLimit !== undefined &&
    (!isFiniteNumber(normalTimeLimit) || normalTimeLimit <= 0)
  ) {
    throw new Error("Level normalTimeLimit must be a positive number");
  }
  if (!Array.isArray(enemies) || enemies.length === 0) {
    throw new Error("Level must contain at least one enemy");
  }

  return {
    timeLimit,
    ...(normalTimeLimit !== undefined && { normalTimeLimit }),
    enemies: enemies.map((raw, index) => {
      const { x, y, speed, color, type = "normal" } = (raw ??
        {}) as Record<string, unknown>;

      if (
        !isFiniteNumber(x) ||
        !isFiniteNumber(y) ||
        !isFiniteNumber(speed) ||
        speed <= 0 ||
        typeof color !== "string" ||
        COLORS.indexOf(color) === -1 ||
        typeof type !== "string" ||
        TYPES.indexOf(type) === -1
      ) {
        throw new Error(`Invalid enemy config at index ${index}`);
      }

      return { x, y, speed, color: color as Color, type: type as EnemyType };
    }),
  };
}

export class LevelManager {
  private enemies: Enemy[] = [];

  constructor(
    private container: Container,
    private assetManager: AssetManager,
    private shouldKill: (enemy: Enemy) => boolean,
    private onEnemyKilled: (enemy: Enemy) => void,
    private onWrongColorClick?: (enemy: Enemy) => void,
    private onEnemyHit?: (enemy: Enemy) => void
  ) {
    // Needed for zIndex (depth sorting by Y) to have any effect.
    this.container.sortableChildren = true;
  }

  loadLevel = (levelData: LevelConfig, gameMode: GameMode): void => {
    // Never keep enemies from a previous level, even if the caller forgot to clear.
    this.clearLevel();

    const enemyAssets = new EnemyAssets(
      this.assetManager.getIdleTextures(),
      this.assetManager.getDeadTextures()
    );

    for (const config of levelData.enemies) {
      const enemyBehavior = new EnemyBehavior(
        this.shouldKill,
        this.onEnemyKilled,
        this.onWrongColorClick,
        this.onEnemyHit
      );

      const enemy = new Enemy(
        enemyAssets,
        config.x,
        config.y,
        gameMode === GameMode.normal ? "green" : config.color,
        config.speed,
        config.type,
        enemyBehavior
      );

      this.container.addChild(enemy.shadow);
      this.container.addChild(enemy.sprite);
      this.enemies.push(enemy);
    }
  };

  update = (delta: number) => {
    this.enemies.forEach((enemy) => {
      enemy.update(delta);
    });
  };

  clearLevel = () => {
    this.enemies.forEach((enemy) => {
      this.container.removeChild(enemy.shadow);
      this.container.removeChild(enemy.sprite);
      this.container.removeChild(enemy.deadAnimation);
      enemy.destroy();
    });
    this.enemies = [];
  };

  deactivateEnemies = () => {
    this.enemies.forEach((enemy) => enemy.deactivate());
  };

  activateEnemies = () => {
    this.enemies.forEach((enemy) => enemy.activate());
  };

  getEnemies = () => {
    return this.enemies;
  };
}
