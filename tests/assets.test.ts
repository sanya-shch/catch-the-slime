import { Assets, Texture } from "pixi.js";
import { SLIME_FRAME } from "../src/core/constants";
import { AssetManager } from "../src/managers/AssetManager";
import { afterEach, assert, describe, it } from "./harness";
import { realFetch } from "./helpers";

const COLORS = ["green", "red", "blue"];
const IDLE_FRAMES = 8;
const DEAD_FRAMES = 3;

describe("AssetManager", () => {
  const nativeLoad = (Assets as any).load;
  afterEach(() => {
    (Assets as any).load = nativeLoad;
  });

  const fakeSheet = (skip?: string) => {
    const textures: Record<string, Texture> = {};
    for (const color of COLORS) {
      for (let i = 0; i < IDLE_FRAMES; i++) textures[`idle_${color}_${i}`] = Object.assign(new Texture(), { label: `idle_${color}_${i}` });
      for (let i = 0; i < DEAD_FRAMES; i++) textures[`dead_${color}_${i}`] = Object.assign(new Texture(), { label: `dead_${color}_${i}` });
    }
    if (skip) delete textures[skip];
    (Assets as any).load = async () => ({ textures });

    return textures;
  };

  it("picks 8 idle and 3 dead frames per color, in order", async () => {
    fakeSheet();
    const manager = new AssetManager();
    await manager.load();
    const idle: any = manager.getIdleTextures();
    const dead: any = manager.getDeadTextures();

    for (const color of COLORS) {
      assert.equal(idle[color].length, IDLE_FRAMES, `${color} idle`);
      assert.equal(dead[color].length, DEAD_FRAMES, `${color} dead`);
      assert.deepEqual(idle[color].map((t: any) => t.label), Array.from({ length: IDLE_FRAMES }, (_, i) => `idle_${color}_${i}`));
    }
    assert.equal(dead.blue[2].label, "dead_blue_2");
  });

  it("scales the pixel art with hard edges", async () => {
    const textures = fakeSheet();
    await new AssetManager().load();

    for (const texture of Object.values(textures)) {
      assert.equal(texture.source.scaleMode, "nearest");
    }
  });

  it("names the missing frame when the atlas is incomplete", async () => {
    fakeSheet("idle_red_5");
    await assert.rejects(new AssetManager().load(), "idle_red_5");
  });

  it("asks for the atlas by its path", async () => {
    fakeSheet();
    const added: any[] = [];
    const nativeAdd = Assets.add;
    Assets.add = (asset: any) => added.push(asset);

    try {
      await new AssetManager().load();
    } finally {
      Assets.add = nativeAdd;
    }
    assert.deepEqual(added, [{ alias: "slimes", src: "./assets/slimes.json" }]);
  });
});

describe("slime atlas (public/assets/slimes.*)", () => {
  const loadAtlas = async () => {
    const json = await (await realFetch("/assets/slimes.json")).json();
    const image = new Image();
    image.src = "/assets/slimes.png";
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);

    return { json, image, context };
  };

  it("has every frame the game asks for, and nothing else", async () => {
    const { json } = await loadAtlas();
    const expected: string[] = [];
    for (const color of COLORS) {
      for (let i = 0; i < IDLE_FRAMES; i++) expected.push(`idle_${color}_${i}`);
      for (let i = 0; i < DEAD_FRAMES; i++) expected.push(`dead_${color}_${i}`);
    }

    assert.deepEqual(Object.keys(json.frames).sort(), expected.sort());
  });

  it("every frame is SLIME_FRAME in size, so the constants match the art", async () => {
    const { json } = await loadAtlas();

    for (const [name, data] of Object.entries<any>(json.frames)) {
      assert.deepEqual([data.frame.w, data.frame.h], [SLIME_FRAME.width, SLIME_FRAME.height], name);
      assert.deepEqual([data.sourceSize.w, data.sourceSize.h], [SLIME_FRAME.width, SLIME_FRAME.height], `${name} sourceSize`);
      assert.equal(data.trimmed, false, `${name} trimmed`);
    }
  });

  it("the json describes the actual image, and frames fit inside it", async () => {
    const { json, image } = await loadAtlas();

    assert.equal(json.meta.image, "slimes.png");
    assert.deepEqual([json.meta.size.w, json.meta.size.h], [image.width, image.height]);
    for (const [name, data] of Object.entries<any>(json.frames)) {
      const f = data.frame;
      assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= image.width && f.y + f.h <= image.height, `${name} is inside`);
    }
  });

  it("frames never overlap", async () => {
    const { json } = await loadAtlas();
    const frames = Object.entries<any>(json.frames).map(([name, d]) => ({ name, ...d.frame }));

    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) {
        const a = frames[i];
        const b = frames[j];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `${a.name} overlaps ${b.name}`);
      }
    }
  });

  it("no frame is blank, and idle slimes stand on the bottom row (the shadow relies on it)", async () => {
    const { json, context } = await loadAtlas();

    for (const [name, data] of Object.entries<any>(json.frames)) {
      const { x, y, w, h } = data.frame;
      const pixels = context.getImageData(x, y, w, h).data;
      const opaque = (px: number, py: number) => pixels[(py * w + px) * 4 + 3] > 0;

      let any = false;
      let bottom = false;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          if (opaque(px, py)) {
            any = true;
            if (py === h - 1) bottom = true;
          }
        }
      }

      assert.ok(any, `${name} is blank`);
      assert.ok(bottom, `${name} doesn't touch the bottom row`);
    }
  });

  it("the three colors really differ", async () => {
    const { json, context } = await loadAtlas();
    const average = (name: string) => {
      const { x, y, w, h } = json.frames[name].frame;
      const data = context.getImageData(x, y, w, h).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 0) {
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
      }
      return { r: r / count, g: g / count, b: b / count };
    };

    const green = average("idle_green_0");
    const red = average("idle_red_0");
    const blue = average("idle_blue_0");

    assert.ok(green.g > green.r && green.g > green.b, "green is greenish");
    assert.ok(red.r > red.g && red.r > red.b, "red is reddish");
    assert.ok(blue.b > blue.r, "blue is bluish");
  });

  it("the files the code refers to exist", async () => {
    for (const path of [
      "/assets/background.jpg",
      "/assets/sounds/bg.mp3",
      "/assets/sounds/kill.mp3",
      "/assets/sounds/win.mp3",
      "/assets/sounds/lose.mp3",
      "/assets/style.css",
    ]) {
      assert.ok((await realFetch(path)).ok, path);
    }
  });
});
