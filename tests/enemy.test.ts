import { Container, Ticker } from "pixi.js";
import {
  ANGRY_SPEED_MULTIPLIER,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SLIME_FRAME,
  SLIME_SCALE,
  TOUGH_SCALE,
} from "../src/core/constants";
import { Effects } from "../src/effects/Effects";
import { LevelManager, parseLevel } from "../src/managers/LevelManager";
import { GameMode } from "../src/types";
import { assert, describe, it } from "./harness";
import { fakeAssets, levelOf, slime } from "./helpers";

/** A LevelManager on a bare container, with spies for every callback. */
function setup(enemies: unknown[], mode = GameMode.hard, shouldKill = (_e: any) => true) {
  const container = new Container();
  const events = { killed: [] as any[], wrong: [] as any[], hit: [] as any[] };

  const manager = new LevelManager(
    container as any,
    fakeAssets(),
    shouldKill,
    (enemy) => events.killed.push(enemy),
    (enemy) => events.wrong.push(enemy),
    (enemy) => events.hit.push(enemy)
  );
  manager.loadLevel(parseLevel(levelOf(enemies)), mode);

  const list = (): any[] => manager.getEnemies();
  const step = (ms: number, times = 1) => {
    for (let i = 0; i < times; i++) manager.update(ms);
  };

  return { container, manager, events, list, step };
}

const maxX = (scale: number) => SCREEN_WIDTH - SLIME_FRAME.width * scale;
const maxY = (scale: number) => SCREEN_HEIGHT - SLIME_FRAME.height * scale;
const centerOf = (e: any) => e.getCenter();

describe("LevelManager", () => {
  it("turns on depth sorting, so slimes overlap by their Y position", () => {
    const { container } = setup([slime(100, 100)]);
    assert.equal(container.sortableChildren, true);
  });

  it("puts a slime and its shadow on the stage", () => {
    const { container, list } = setup([slime(100, 100), slime(200, 200)]);

    assert.equal(container.children.length, 4);
    list().forEach((e) => {
      assert.ok(container.children.includes(e.sprite), "sprite");
      assert.ok(container.children.includes(e.shadow), "shadow");
    });
  });

  it("loading a level replaces the previous one", () => {
    const { container, manager } = setup([slime(100, 100), slime(200, 200)]);
    manager.loadLevel(parseLevel(levelOf([slime(300, 300)])), GameMode.hard);

    assert.equal(manager.getEnemies().length, 1);
    assert.equal(container.children.length, 2);
  });

  it("clearLevel removes and destroys everything", () => {
    const { container, manager, list } = setup([slime(100, 100)]);
    const [enemy] = list();
    manager.clearLevel();

    assert.equal(container.children.length, 0);
    assert.equal(manager.getEnemies().length, 0);
    assert.ok(enemy.sprite.destroyed && enemy.shadow.destroyed && enemy.deadAnimation.destroyed);
  });

  it("normal mode paints every slime green, Hard Mode keeps the colors", () => {
    const level = [slime(100, 100, "red"), slime(200, 200, "blue")];

    const normal = setup(level, GameMode.normal).list();
    assert.deepEqual(normal.map((e) => e.getColor()), ["green", "green"]);

    const hard = setup(level, GameMode.hard).list();
    assert.deepEqual(hard.map((e) => e.getColor()), ["red", "blue"]);
  });

  it("routes clicks: kill, wrong color, tough hit", () => {
    const { list, events } = setup([slime(100, 100), slime(200, 200, "red", "tough")], GameMode.hard,
      (e) => e.getColor() === "green");
    const [green, red] = list();

    red.sprite.handlers.pointerdown();
    assert.deepEqual([events.wrong.length, events.killed.length, events.hit.length], [1, 0, 0]);
    assert.equal(events.wrong[0], red, "callback receives the slime");
    assert.ok(!red.getIsDead());

    green.sprite.handlers.pointerdown();
    assert.deepEqual([events.wrong.length, events.killed.length, events.hit.length], [1, 1, 0]);
    assert.ok(green.getIsDead());
  });

  it("a defeated slime ignores further clicks", () => {
    const { list, events } = setup([slime(100, 100)]);
    const [enemy] = list();

    enemy.sprite.handlers.pointerdown();
    enemy.sprite.handlers.pointerdown();
    assert.equal(events.killed.length, 1);
  });
});

describe("Enemy · position", () => {
  it("is moved inside the arena if the level puts it outside", () => {
    const { list } = setup([slime(5000, 5000), slime(-50, -50), slime(9999, 0, "green", "tough")]);
    const [far, negative, tough] = list();

    assert.deepEqual([far.sprite.x, far.sprite.y], [maxX(SLIME_SCALE), maxY(SLIME_SCALE)]);
    assert.deepEqual([negative.sprite.x, negative.sprite.y], [0, 0]);
    assert.equal(tough.sprite.x, maxX(TOUGH_SCALE));
  });

  it("the whole slime stays in the arena, even with lag spikes", () => {
    const { list, step } = setup([
      slime(0, 0),
      slime(700, 500),
      slime(300, 300, "red", "tough"),
      slime(640, 500, "blue", "tough"),
    ]);

    for (let i = 0; i < 5000; i++) {
      step(i % 7 === 0 ? 2000 : 16);

      for (const e of list()) {
        const scale = e.scale;
        assert.ok(e.sprite.x >= 0 && e.sprite.x <= maxX(scale) + 1e-6, `x ${e.sprite.x}`);
        assert.ok(e.sprite.y >= 0 && e.sprite.y <= maxY(scale) + 1e-6, `y ${e.sprite.y}`);
      }
    }
  });

  it("actually moves", () => {
    const { list, step } = setup([slime(300, 300)]);
    const [enemy] = list();
    step(500);

    assert.ok(enemy.sprite.x !== 300 || enemy.sprite.y !== 300);
  });

  it("depth: a slime lower on screen is drawn in front, always above the background", () => {
    const { list, step } = setup([slime(100, 50), slime(100, 400)]);
    step(16);
    const [top, bottom] = list();

    assert.ok(bottom.sprite.zIndex > top.sprite.zIndex);
    assert.ok(top.sprite.zIndex > 0);
  });

  it("getCenter() is the middle of the slime", () => {
    const { list } = setup([slime(100, 200)]);
    const [enemy] = list();
    const c = centerOf(enemy);

    assert.equal(c.x, enemy.sprite.x + (SLIME_FRAME.width * SLIME_SCALE) / 2);
    assert.equal(c.y, enemy.sprite.y + (SLIME_FRAME.height * SLIME_SCALE) / 2);
  });
});

describe("Enemy · look", () => {
  it("fades in over 300 ms, shadow included", () => {
    const { list, step } = setup([slime(100, 100)]);
    const [enemy] = list();
    assert.deepEqual([enemy.sprite.alpha, enemy.shadow.alpha], [0, 0]);

    step(150);
    assert.approx(enemy.sprite.alpha, 0.5, 0.01);
    assert.equal(enemy.shadow.alpha, enemy.sprite.alpha);

    step(300);
    assert.equal(enemy.sprite.alpha, 1);
  });

  it("the shadow sits at the slime's feet, below it, and follows it", () => {
    const { list, step } = setup([slime(100, 100)]);
    const [enemy] = list();
    step(200);

    assert.approx(enemy.shadow.x, enemy.sprite.x + (SLIME_FRAME.width * SLIME_SCALE) / 2);
    assert.approx(enemy.shadow.y, enemy.sprite.y + (SLIME_FRAME.height - 1) * SLIME_SCALE);
    assert.ok(enemy.shadow.zIndex < enemy.sprite.zIndex);
    assert.equal(enemy.shadow.scale, SLIME_SCALE);
  });

  it("slimes start on different animation frames", () => {
    const row = Array.from({ length: 40 }, (_, i) => slime(10 + i * 15, 100));
    const starts = new Set(setup(row).list().map((e) => e.sprite.startFrame));

    assert.ok(starts.size > 3, `only ${starts.size} distinct start frames`);
    starts.forEach((frame) => assert.ok(frame >= 0 && frame < 8, `frame ${frame}`));
  });

  it("deactivate() freezes and un-clicks, activate() restores", () => {
    const { list } = setup([slime(100, 100)]);
    const [enemy] = list();

    enemy.deactivate();
    assert.deepEqual([enemy.sprite.eventMode, enemy.sprite.playing], ["none", false]);

    enemy.activate();
    assert.deepEqual([enemy.sprite.eventMode, enemy.sprite.playing], ["static", true]);
  });
});

describe("Enemy · defeat", () => {
  it("hides the slime and its shadow, plays the death animation in place", () => {
    const { container, list } = setup([slime(100, 100)]);
    const [enemy] = list();
    enemy.kill();

    assert.equal(enemy.sprite.visible, false);
    assert.equal(enemy.shadow.visible, false);
    assert.equal(enemy.sprite.playing, false);
    assert.ok(enemy.deadAnimation.visible && enemy.deadAnimation.playing);
    assert.deepEqual([enemy.deadAnimation.x, enemy.deadAnimation.y], [enemy.sprite.x, enemy.sprite.y]);
    assert.equal(enemy.deadAnimation.parent, container);
  });

  it("the death animation hides itself when it finishes", () => {
    const { list } = setup([slime(100, 100)]);
    const [enemy] = list();
    enemy.kill();
    enemy.deadAnimation.onComplete();

    assert.equal(enemy.deadAnimation.visible, false);
  });

  it("a dead slime stays dead: no movement, no reactivation", () => {
    const { list, step } = setup([slime(100, 100)]);
    const [enemy] = list();
    enemy.kill();
    const at = [enemy.sprite.x, enemy.sprite.y];

    step(1000);
    enemy.activate();

    assert.deepEqual([enemy.sprite.x, enemy.sprite.y], at);
    assert.equal(enemy.sprite.eventMode, "none");
    assert.equal(enemy.sprite.playing, false);
  });
});

describe("Enemy · tough", () => {
  const toughAt = (x: number, y: number) => setup([slime(x, y, "green", "tough")]).list()[0];

  it("is bigger than a normal slime", () => {
    assert.equal(toughAt(300, 300).scale, TOUGH_SCALE);
    assert.ok(TOUGH_SCALE > SLIME_SCALE);
  });

  it("survives the first hit: shrinks, flashes, speeds up", () => {
    const enemy = toughAt(300, 300);
    const speedBefore = Math.hypot(enemy.dx, enemy.dy);

    assert.equal(enemy.hit(), false);
    assert.equal(enemy.getIsDead(), false);
    assert.equal(enemy.scale, SLIME_SCALE);
    assert.equal(enemy.sprite.scale, SLIME_SCALE);
    assert.equal(enemy.sprite.tint, 0xff7070);
    assert.approx(Math.hypot(enemy.dx, enemy.dy), speedBefore * ANGRY_SPEED_MULTIPLIER, 1e-9);
    assert.equal(enemy.shadow.scale, SLIME_SCALE, "shadow shrinks too");
  });

  it("shrinks around its center instead of jumping", () => {
    const enemy = toughAt(300, 300);
    const before = centerOf(enemy);
    enemy.hit();
    const after = centerOf(enemy);

    assert.approx(after.x, before.x, 0.001);
    assert.approx(after.y, before.y, 0.001);
  });

  it("the red flash wears off", () => {
    const { list, step } = setup([slime(300, 300, "green", "tough")]);
    const [enemy] = list();
    enemy.hit();

    step(200);
    assert.equal(enemy.sprite.tint, 0xffffff);
  });

  it("the second hit defeats it", () => {
    const enemy = toughAt(300, 300);
    assert.equal(enemy.hit(), false);
    assert.equal(enemy.hit(), true);
    assert.ok(enemy.getIsDead());
  });

  it("stays inside the arena when hit in the bottom-right corner", () => {
    const enemy = toughAt(5000, 5000);
    enemy.hit();

    assert.ok(enemy.sprite.x <= maxX(SLIME_SCALE));
    assert.ok(enemy.sprite.y <= maxY(SLIME_SCALE));
  });
});

describe("Effects", () => {
  const make = () => {
    const stage = new Container();
    const ticker = new Ticker();
    const effects: any = new Effects(stage as any, ticker as any);

    return { stage, ticker, effects, layer: effects.layer as Container };
  };

  it("draws above the slimes", () => {
    const { stage, layer } = make();
    assert.ok(stage.children.includes(layer));
    assert.ok(layer.zIndex > 10000);
  });

  it("a burst creates the requested number of particles", () => {
    const { effects } = make();
    effects.burst(100, 100, 0xff0000);
    effects.burst(100, 100, 0xff0000, 5);

    assert.equal(effects.items.length, 17);
  });

  it("particles fall under gravity and fade out", () => {
    const { effects, ticker } = make();
    effects.burst(100, 100, 0xff0000, 1);
    const item = effects.items[0];
    item.maxLife = 1000; // the real lifetime is random; fix it so the test is exact
    const vy = item.vy;

    ticker.tick(500);
    assert.ok(item.vy > vy, "pulled down");
    assert.equal(item.display.alpha, 1, "fully opaque for the first 60% of its life");

    ticker.tick(200); // 70% of the way through
    assert.approx(item.display.alpha, 0.75, 1e-9, "fading");

    ticker.tick(299);
    assert.ok(item.display.alpha < 0.01 && effects.items.length === 1, "almost gone");
    ticker.tick(1);
    assert.equal(effects.items.length, 0, "removed at the end of its life");
  });

  it("particles live between 450 and 650 ms", () => {
    const { effects } = make();
    effects.burst(0, 0, 0xffffff, 200);

    for (const item of effects.items) {
      assert.ok(item.maxLife >= 450 && item.maxLife <= 650, `lifetime ${item.maxLife}`);
    }
  });

  it("floating text rises, then everything expires and is destroyed", () => {
    const { effects, ticker, layer } = make();
    effects.floatText(50, 50, "+1", 0xffffff);
    const item = effects.items[0];

    ticker.tick(400);
    assert.ok(item.display.y < 50, "moved up");

    ticker.tick(600);
    assert.equal(effects.items.length, 0);
    assert.ok(item.display.destroyed);
    assert.equal(layer.children.length, 0);
  });

  it("never keeps more than 200 effects alive", () => {
    const { effects, layer } = make();
    for (let i = 0; i < 300; i++) effects.floatText(0, 0, String(i), 0xffffff);

    assert.equal(effects.items.length, 200);
    assert.equal(layer.children.length, 200);
  });

  it("clear() removes and destroys all effects", () => {
    const { effects, layer } = make();
    effects.burst(0, 0, 0xffffff);
    const displays = effects.items.map((item: any) => item.display);
    effects.clear();

    assert.equal(effects.items.length, 0);
    assert.equal(layer.children.length, 0);
    assert.ok(displays.every((d: any) => d.destroyed));
  });
});
