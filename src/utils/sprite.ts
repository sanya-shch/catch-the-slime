import type { Color } from "../types";

/**
 * A slime from the sprite atlas for the DOM interface (menus, end screens).
 * It is a plain <span> with a CSS background (see `.slime-sprite` in
 * style.css), so the in-game art is reused as-is and stays pixel-sharp.
 */
export function createSlimeSprite(
  color: Color = "green",
  { dead = false, scale = 3 }: { dead?: boolean; scale?: number } = {}
): HTMLSpanElement {
  const sprite = document.createElement("span");
  sprite.className = `slime-sprite slime-sprite--${color}${
    dead ? " slime-sprite--dead" : ""
  }`;
  sprite.style.setProperty("--s", String(scale));
  sprite.setAttribute("aria-hidden", "true");

  return sprite;
}
