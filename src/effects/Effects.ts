import { Container, Graphics, Text, type Ticker } from "pixi.js";
import type { Color } from "../types";

export const COLOR_HEX: Record<Color, number> = {
  red: 0xf87171,
  green: 0x33d283,
  blue: 0x5eb6f5,
};

const MAX_ITEMS = 200;
const GRAVITY = 0.0009; // px / ms^2

interface Item {
  display: Graphics | Text;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
}

/** Short-lived particles and floating texts drawn above the slimes. */
export class Effects {
  private layer = new Container();
  private items: Item[] = [];
  private particles = true;

  constructor(stage: Container, ticker: Ticker) {
    this.layer.zIndex = 100000;
    this.layer.eventMode = "none";
    stage.addChild(this.layer);

    ticker.add(({ deltaMS }: Ticker) => this.update(deltaMS));
  }

  /** The "Slime effects" setting: off means no droplets (texts still show). */
  setParticles(on: boolean) {
    this.particles = on;
  }

  /** A burst of colored droplets, e.g. when a slime is defeated. */
  burst(x: number, y: number, color: number, count = 12) {
    if (!this.particles) return;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 0.12 + Math.random() * 0.22;
      const radius = 2.5 + Math.random() * 3;

      const dot = new Graphics().circle(0, 0, radius).fill(color);
      dot.x = x;
      dot.y = y;

      this.add({
        display: dot,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.08,
        gravity: GRAVITY,
        life: 0,
        maxLife: 450 + Math.random() * 200,
      });
    }
  }

  /** Text that floats up and fades out, e.g. "-5s" or "Combo x3". */
  floatText(x: number, y: number, text: string, color: number) {
    const label = new Text({
      text,
      style: {
        fontFamily: "Trebuchet MS, Segoe UI, sans-serif",
        fontSize: 22,
        fontWeight: "800",
        fill: color,
        stroke: { color: 0x000000, width: 5 },
      },
    });
    label.anchor.set(0.5);
    label.x = x;
    label.y = y;

    this.add({
      display: label,
      vx: 0,
      vy: -0.05,
      gravity: 0,
      life: 0,
      maxLife: 900,
    });
  }

  clear() {
    this.items.forEach((item) => this.layer.removeChild(item.display));
    this.items.forEach((item) => item.display.destroy());
    this.items = [];
  }

  private add(item: Item) {
    this.layer.addChild(item.display);
    this.items.push(item);

    // Never let effects pile up if something spams them.
    while (this.items.length > MAX_ITEMS) {
      const oldest = this.items.shift()!;
      this.layer.removeChild(oldest.display);
      oldest.display.destroy();
    }
  }

  private update(deltaMS: number) {
    this.items = this.items.filter((item) => {
      item.life += deltaMS;

      if (item.life >= item.maxLife) {
        this.layer.removeChild(item.display);
        item.display.destroy();
        return false;
      }

      item.vy += item.gravity * deltaMS;
      item.display.x += item.vx * deltaMS;
      item.display.y += item.vy * deltaMS;

      const progress = item.life / item.maxLife;
      item.display.alpha = progress < 0.6 ? 1 : 1 - (progress - 0.6) / 0.4;

      return true;
    });
  }
}
