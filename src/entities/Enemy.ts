import { AnimatedSprite, Rectangle } from "pixi.js";
import {
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SLIME_BODY,
  SLIME_SCALE,
} from "../core/constants";
import type { Color } from "../types";
import { EnemyAssets } from "./EnemyAssets";
import type { EnemyBehavior } from "./EnemyBehavior";

// Allowed sprite positions so the *visible* slime stays inside the arena.
const MIN_X = -SLIME_BODY.x * SLIME_SCALE;
const MAX_X = SCREEN_WIDTH - (SLIME_BODY.x + SLIME_BODY.width) * SLIME_SCALE;
const MIN_Y = -SLIME_BODY.y * SLIME_SCALE;
const MAX_Y = SCREEN_HEIGHT - (SLIME_BODY.y + SLIME_BODY.height) * SLIME_SCALE;

// Keeps zIndex positive so slimes are never sorted below the background.
const Z_OFFSET = 100;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export class Enemy {
  public sprite: AnimatedSprite;
  public deadAnimation: AnimatedSprite;
  private isDead = false;
  private dx: number;
  private dy: number;

  constructor(
    assets: EnemyAssets,
    x: number,
    y: number,
    private color: Color,
    private speed: number,
    private behavior: EnemyBehavior
  ) {
    this.sprite = new AnimatedSprite(assets.getIdleTextures(color));
    this.sprite.animationSpeed = speed;
    this.sprite.x = clamp(x, MIN_X, MAX_X);
    this.sprite.y = clamp(y, MIN_Y, MAX_Y);
    this.sprite.zIndex = this.sprite.y + Z_OFFSET;
    this.sprite.eventMode = "static";
    this.sprite.cursor = "pointer";
    this.sprite.scale = SLIME_SCALE;
    this.sprite.hitArea = new Rectangle(
      SLIME_BODY.x,
      SLIME_BODY.y,
      SLIME_BODY.width,
      SLIME_BODY.height
    );
    this.sprite.play();

    this.deadAnimation = new AnimatedSprite(assets.getDeadTextures(color));
    this.deadAnimation.animationSpeed = 0.2;
    this.deadAnimation.loop = false;
    this.deadAnimation.visible = false;
    this.deadAnimation.scale = SLIME_SCALE;
    this.deadAnimation.onComplete = () => {
      this.deadAnimation.visible = false;
    };

    const angle = Math.random() * Math.PI * 2;
    this.dx = Math.cos(angle) * this.speed;
    this.dy = Math.sin(angle) * this.speed;

    this.sprite.on("pointerdown", this.handleClick);
  }

  update(delta: number) {
    if (this.isDead) return;

    let x = this.sprite.x + this.dx * delta;
    let y = this.sprite.y + this.dy * delta;

    // Clamp and reflect, so a long frame can never leave the slime stuck outside.
    if (x < MIN_X) {
      x = MIN_X;
      this.dx = Math.abs(this.dx);
    } else if (x > MAX_X) {
      x = MAX_X;
      this.dx = -Math.abs(this.dx);
    }

    if (y < MIN_Y) {
      y = MIN_Y;
      this.dy = Math.abs(this.dy);
    } else if (y > MAX_Y) {
      y = MAX_Y;
      this.dy = -Math.abs(this.dy);
    }

    this.sprite.x = x;
    this.sprite.y = y;
    this.sprite.zIndex = y + Z_OFFSET;
  }

  private handleClick = () => {
    if (this.isDead) return;

    this.behavior.onClick(this);
  };

  kill() {
    if (this.isDead) return;
    this.isDead = true;

    this.sprite.eventMode = "none";
    this.sprite.cursor = "auto";
    this.sprite.stop();
    this.sprite.visible = false;

    this.deadAnimation.x = this.sprite.x;
    this.deadAnimation.y = this.sprite.y;
    this.deadAnimation.zIndex = this.sprite.zIndex;
    this.deadAnimation.visible = true;

    this.sprite.parent?.addChild(this.deadAnimation);
    this.deadAnimation.gotoAndPlay(0);
  }

  deactivate() {
    this.sprite.eventMode = "none";
    this.sprite.cursor = "auto";
    this.sprite.stop();
  }

  activate() {
    if (this.isDead) return;

    this.sprite.eventMode = "static";
    this.sprite.cursor = "pointer";
    this.sprite.play();
  }

  destroy() {
    this.sprite.removeAllListeners();
    this.deadAnimation.onComplete = undefined;
    this.sprite.destroy();
    this.deadAnimation.destroy();
  }

  getColor() {
    return this.color;
  }

  getIsDead() {
    return this.isDead;
  }
}
