import { Assets, type Spritesheet, type Texture } from "pixi.js";
import type { Color } from "../types";

const COLORS: Color[] = ["green", "red", "blue"];
const IDLE_FRAMES = 8;
const DEAD_FRAMES = 3;

type Frames = Record<Color, Texture[]>;

/**
 * Loads the slime atlas (public/assets/slimes.json, built by
 * tools/pack_slimes.py). Frames are named `idle_<color>_<n>` / `dead_<color>_<n>`.
 */
export class AssetManager {
  private idleFrames = {} as Frames;
  private deadFrames = {} as Frames;

  async load(): Promise<void> {
    Assets.add({ alias: "slimes", src: "./assets/slimes.json" });
    const sheet = await Assets.load<Spritesheet>("slimes");

    this.idleFrames = this.pickFrames(sheet, "idle", IDLE_FRAMES);
    this.deadFrames = this.pickFrames(sheet, "dead", DEAD_FRAMES);
  }

  private pickFrames(sheet: Spritesheet, kind: string, count: number): Frames {
    const frames = {} as Frames;

    for (const color of COLORS) {
      frames[color] = [];

      for (let i = 0; i < count; i++) {
        const name = `${kind}_${color}_${i}`;
        const texture = sheet.textures[name];
        if (!texture) {
          throw new Error(`Missing sprite frame "${name}" in slimes.json`);
        }

        // Pixel art: scale with hard edges instead of blurring.
        texture.source.scaleMode = "nearest";
        frames[color].push(texture);
      }
    }

    return frames;
  }

  getIdleTextures = (): Frames => {
    return this.idleFrames;
  };

  getDeadTextures = (): Frames => {
    return this.deadFrames;
  };
}
