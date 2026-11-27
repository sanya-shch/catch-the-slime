import { type Application, Assets, Sprite } from "pixi.js";
import type { Color } from "../types";

// Tints the page and the arena frame; the colors themselves live in style.css.
export function updateBodyBackground(color: Color) {
  document.body.dataset.color = color;
}

export function resetBodyBackground() {
  delete document.body.dataset.color;
}

export const loadBackground = async (app: Application) => {
  Assets.add({ alias: "bg", src: "assets/background.jpg" });
  const texture = await Assets.load("bg");

  const bg = new Sprite(texture);

  // "Cover" fit: fill the arena without stretching the picture.
  const scale = Math.max(app.screen.width / texture.width, app.screen.height / texture.height);
  bg.scale.set(scale);
  bg.x = (app.screen.width - texture.width * scale) / 2;
  bg.y = (app.screen.height - texture.height * scale) / 2;

  app.stage.addChildAt(bg, 0);
};
