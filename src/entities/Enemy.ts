import { AnimatedSprite, Rectangle } from "pixi.js";
import {
  ANGRY_SPEED_MULTIPLIER,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SLIME_BODY,
  SLIME_SCALE,
  TOUGH_HP,
  TOUGH_SCALE,
} from "../core/constants";
import type { Color, EnemyType } from "../types";
import { EnemyAssets } from "./EnemyAssets";
import type { EnemyBehavior } from "./EnemyBehavior";

// Keeps zIndex positive so slimes are never sorted below the background.
const Z_OFFSET = 100;
const HIT_FLASH_MS = 160;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

// Allowed sprite positions so the *visible* slime stays inside the arena.
const boundsFor = (scale: number) => ({
  minX: -SLIME_BODY.x * scale,
  maxX: SCREEN_WIDTH - (SLIME_BODY.x + SLIME_BODY.width) * scale,
  minY: -SLIME_BODY.y * scale,
  maxY: SCREEN_HEIGHT - (SLIME_BODY.y + SLIME_BODY.height) * scale,
});

export class Enemy {
  public sprite: AnimatedSprite;
  public deadAnimation: AnimatedSprite;
  private isDead = false;
  private dx: number;
  private dy: number;
  private hp: number;
  private scale: number;
  private bounds: ReturnType<typeof boundsFor>;
  private flashLeft = 0;

  constructor(
    assets: EnemyAssets,
    x: number,
    y: number,
    private color: Color,
    private speed: number,
    private type: EnemyType,
    private behavior: EnemyBehavior
  ) {
    this.hp = type === "tough" ? TOUGH_HP : 1;
    this.scale = type === "tough" ? TOUGH_SCALE : SLIME_SCALE;
    this.bounds = boundsFor(this.scale);

    this.sprite = new AnimatedSprite(assets.getIdleTextures(color));
    this.sprite.animationSpeed = speed;
    this.sprite.x = clamp(x, this.bounds.minX, this.bounds.maxX);
    this.sprite.y = clamp(y, this.bounds.minY, this.bounds.maxY);
    this.sprite.zIndex = this.sprite.y + Z_OFFSET;
    this.sprite.eventMode = "static";
    this.sprite.cursor = "pointer";
    this.sprite.scale = this.scale;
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
    this.deadAnimation.scale = this.scale;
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

    if (this.flashLeft > 0) {
      this.flashLeft -= delta;
      if (this.flashLeft <= 0) this.sprite.tint = 0xffffff;
    }

    const { minX, maxX, minY, maxY } = this.bounds;
    let x = this.sprite.x + this.dx * delta;
    let y = this.sprite.y + this.dy * delta;

    // Clamp and reflect, so a long frame can never leave the slime stuck outside.
    if (x < minX) {
      x = minX;
      this.dx = Math.abs(this.dx);
    } else if (x > maxX) {
      x = maxX;
      this.dx = -Math.abs(this.dx);
    }

    if (y < minY) {
      y = minY;
      this.dy = Math.abs(this.dy);
    } else if (y > maxY) {
      y = maxY;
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

  /** Registers a correct click. Returns true if the slime is defeated. */
  hit(): boolean {
    if (this.isDead) return false;

    this.hp -= 1;
    if (this.hp <= 0) {
      this.kill();
      return true;
    }

    // Survived: shrink to normal size (around its center), speed up and flash.
    const before = this.getCenter();
    this.scale = SLIME_SCALE;
    this.bounds = boundsFor(this.scale);
    this.sprite.scale = this.scale;
    this.deadAnimation.scale = this.scale;
    const after = this.getCenter();
    this.sprite.x = clamp(
      this.sprite.x + before.x - after.x,
      this.bounds.minX,
      this.bounds.maxX
    );
    this.sprite.y = clamp(
      this.sprite.y + before.y - after.y,
      this.bounds.minY,
      this.bounds.maxY
    );
    this.dx *= ANGRY_SPEED_MULTIPLIER;
    this.dy *= ANGRY_SPEED_MULTIPLIER;
    this.sprite.tint = 0xff7070;
    this.flashLeft = HIT_FLASH_MS;

    return false;
  }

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

  /** Center of the visible slime body, in arena coordinates. */
  getCenter() {
    return {
      x: this.sprite.x + (SLIME_BODY.x + SLIME_BODY.width / 2) * this.scale,
      y: this.sprite.y + (SLIME_BODY.y + SLIME_BODY.height / 2) * this.scale,
    };
  }

  getColor() {
    return this.color;
  }

  getType() {
    return this.type;
  }

  getIsDead() {
    return this.isDead;
  }
}
