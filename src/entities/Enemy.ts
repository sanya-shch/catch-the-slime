import { AnimatedSprite, Graphics, Rectangle } from "pixi.js";
import {
  ANGRY_SPEED_MULTIPLIER,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SLIME_FRAME,
  SLIME_SCALE,
  TOUGH_HP,
  TOUGH_SCALE,
} from "../core/constants";
import type { Color, EnemyType } from "../types";
import { EnemyAssets } from "./EnemyAssets";
import { isTouchDevice } from "../utils/layout";

// A finger is much less precise than a mouse and the arena is small on a
// phone, so on touch screens the clickable area is bigger than the slime
// (in texture pixels, so x2 / x3 on screen).
const TOUCH_HIT_PADDING = 8;
import type { EnemyBehavior } from "./EnemyBehavior";

// Keeps zIndex positive so slimes are never sorted below the background.
const Z_OFFSET = 100;
const HIT_FLASH_MS = 160;
const FADE_IN_MS = 300;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// Allowed sprite positions so the whole slime stays inside the arena.
const boundsFor = (scale: number) => ({
  minX: 0,
  maxX: SCREEN_WIDTH - SLIME_FRAME.width * scale,
  minY: 0,
  maxY: SCREEN_HEIGHT - SLIME_FRAME.height * scale,
});

export class Enemy {
  public sprite: AnimatedSprite;
  public deadAnimation: AnimatedSprite;
  public shadow: Graphics;
  private isDead = false;
  private dx: number;
  private dy: number;
  private hp: number;
  private scale: number;
  private bounds: ReturnType<typeof boundsFor>;
  private flashLeft = 0;
  private fadeLeft = FADE_IN_MS;

  constructor(
    assets: EnemyAssets,
    x: number,
    y: number,
    private color: Color,
    private speed: number,
    private type: EnemyType,
    private behavior: EnemyBehavior,
  ) {
    this.hp = type === "tough" ? TOUGH_HP : 1;
    this.scale = type === "tough" ? TOUGH_SCALE : SLIME_SCALE;
    this.bounds = boundsFor(this.scale);

    const idleTextures = assets.getIdleTextures(color);

    this.sprite = new AnimatedSprite(idleTextures);
    this.sprite.animationSpeed = speed;
    this.sprite.x = clamp(x, this.bounds.minX, this.bounds.maxX);
    this.sprite.y = clamp(y, this.bounds.minY, this.bounds.maxY);
    this.sprite.zIndex = this.sprite.y + Z_OFFSET;
    this.sprite.eventMode = "static";
    this.sprite.cursor = "pointer";
    if (isTouchDevice()) {
      this.sprite.hitArea = new Rectangle(
        -TOUCH_HIT_PADDING,
        -TOUCH_HIT_PADDING,
        SLIME_FRAME.width + TOUCH_HIT_PADDING * 2,
        SLIME_FRAME.height + TOUCH_HIT_PADDING * 2
      );
    }
    this.sprite.scale = this.scale;
    this.sprite.alpha = 0; // fades in, see update()
    // Start on a random frame so the slimes don't all wobble in sync.
    this.sprite.gotoAndPlay(Math.floor(Math.random() * idleTextures.length));

    // Soft blob shadow under the slime (sorted just below it).
    this.shadow = new Graphics()
      .ellipse(0, 0, SLIME_FRAME.width * 0.46, 4)
      .fill({ color: 0x000000, alpha: 0.3 });
    this.shadow.alpha = 0;
    this.syncShadow();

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

    if (this.fadeLeft > 0) {
      this.fadeLeft = Math.max(this.fadeLeft - delta, 0);
      this.sprite.alpha = 1 - this.fadeLeft / FADE_IN_MS;
      this.shadow.alpha = this.sprite.alpha;
    }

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
    this.syncShadow();
  }

  // Keeps the shadow under the slime, in front of the floor, behind the body.
  private syncShadow() {
    this.sprite.zIndex = this.sprite.y + Z_OFFSET;
    this.shadow.zIndex = this.sprite.zIndex - 0.5;
    this.shadow.scale = this.scale;
    this.shadow.x = this.sprite.x + (SLIME_FRAME.width * this.scale) / 2;
    this.shadow.y = this.sprite.y + (SLIME_FRAME.height - 1) * this.scale;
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
    this.sprite.x = clamp(this.sprite.x + before.x - after.x, this.bounds.minX, this.bounds.maxX);
    this.sprite.y = clamp(this.sprite.y + before.y - after.y, this.bounds.minY, this.bounds.maxY);
    this.syncShadow();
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
    this.shadow.visible = false;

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
    this.shadow.destroy();
  }

  /** Center of the visible slime body, in arena coordinates. */
  getCenter() {
    return {
      x: this.sprite.x + (SLIME_FRAME.width * this.scale) / 2,
      y: this.sprite.y + (SLIME_FRAME.height * this.scale) / 2,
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
