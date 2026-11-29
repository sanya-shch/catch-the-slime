import { MAX_LEVEL, SCREEN_HEIGHT, SCREEN_WIDTH, SLIME_FRAME, SLIME_SCALE, TOUGH_SCALE } from "../src/core/constants";
import { parseLevel, timeLimitFor } from "../src/managers/LevelManager";
import { GameMode } from "../src/types";
import { assert, describe, it } from "./harness";
import { realFetch } from "./helpers";

const enemy = (overrides: Record<string, unknown> = {}) => ({
  x: 10,
  y: 20,
  speed: 0.1,
  color: "red",
  ...overrides,
});
const level = (overrides: Record<string, unknown> = {}) => ({
  timeLimit: 30,
  enemies: [enemy()],
  ...overrides,
});

describe("parseLevel", () => {
  it("accepts a valid level and defaults the type to 'normal'", () => {
    const parsed = parseLevel(level());

    assert.equal(parsed.timeLimit, 30);
    assert.deepEqual(parsed.enemies, [{ x: 10, y: 20, speed: 0.1, color: "red", type: "normal" }]);
  });

  it("accepts the tough type", () => {
    assert.equal(parseLevel(level({ enemies: [enemy({ type: "tough" })] })).enemies[0].type, "tough");
  });

  it("normalTimeLimit is optional, kept when valid and rejected otherwise", () => {
    assert.equal(parseLevel(level({ normalTimeLimit: 20 })).normalTimeLimit, 20);
    assert.equal("normalTimeLimit" in parseLevel(level()), false);

    for (const normalTimeLimit of [0, -5, "20", null, NaN, Infinity]) {
      assert.throws(
        () => parseLevel(level({ normalTimeLimit })),
        "normalTimeLimit",
        `normalTimeLimit ${normalTimeLimit}`
      );
    }
  });

  it("timeLimitFor: Normal Mode uses its own limit, Hard Mode the main one", () => {
    const own = parseLevel(level({ timeLimit: 60, normalTimeLimit: 25 }));
    assert.equal(timeLimitFor(own, GameMode.normal), 25);
    assert.equal(timeLimitFor(own, GameMode.hard), 60);

    const plain = parseLevel(level({ timeLimit: 60 }));
    assert.equal(timeLimitFor(plain, GameMode.normal), 60);
    assert.equal(timeLimitFor(plain, GameMode.hard), 60);
  });

  it("drops unknown fields instead of passing them on", () => {
    const parsed = parseLevel(level({ enemies: [enemy({ evil: "x" })], extra: 1 }));

    assert.deepEqual(Object.keys(parsed).sort(), ["enemies", "timeLimit"]);
    assert.equal("evil" in parsed.enemies[0], false);
  });

  it("rejects things that are not levels", () => {
    for (const value of [null, undefined, 42, "level", []]) {
      assert.throws(() => parseLevel(value), undefined, `value ${JSON.stringify(value)}`);
    }
  });

  it("rejects a bad time limit", () => {
    for (const timeLimit of [0, -5, "60", null, NaN, Infinity]) {
      assert.throws(() => parseLevel(level({ timeLimit })), "timeLimit", `timeLimit ${timeLimit}`);
    }
  });

  it("rejects missing or empty enemy lists", () => {
    assert.throws(() => parseLevel(level({ enemies: [] })), "at least one enemy");
    assert.throws(() => parseLevel(level({ enemies: "many" })), "at least one enemy");
    assert.throws(() => parseLevel({ timeLimit: 30 }), "at least one enemy");
  });

  it("rejects a bad enemy and says which one", () => {
    const bad: Record<string, unknown>[] = [
      { color: "pink" },
      { color: 3 },
      { type: "boss" },
      { type: 7 },
      { speed: 0 },
      { speed: -1 },
      { speed: "fast" },
      { x: "10" },
      { y: NaN },
      { x: Infinity },
    ];

    for (const overrides of bad) {
      assert.throws(
        () => parseLevel(level({ enemies: [enemy(), enemy(overrides)] })),
        "index 1",
        JSON.stringify(overrides)
      );
    }
    assert.throws(() => parseLevel(level({ enemies: [null] })), "index 0");
  });
});

describe("shipped levels", () => {
  const load = async (n: number) => {
    const response = await realFetch(`/assets/levels/level${n}.json`);
    assert.ok(response.ok, `level${n}.json is served`);
    return parseLevel(await response.json());
  };

  for (let n = 1; n <= MAX_LEVEL; n++) {
    it(`level ${n} is valid and every slime starts inside the arena`, async () => {
      const parsed = await load(n);

      for (const slime of parsed.enemies) {
        const scale = slime.type === "tough" ? TOUGH_SCALE : SLIME_SCALE;
        const right = SCREEN_WIDTH - SLIME_FRAME.width * scale;
        const bottom = SCREEN_HEIGHT - SLIME_FRAME.height * scale;

        assert.ok(slime.x >= 0 && slime.x <= right, `x=${slime.x} (max ${right})`);
        assert.ok(slime.y >= 0 && slime.y <= bottom, `y=${slime.y} (max ${bottom})`);
        assert.ok(slime.speed > 0 && slime.speed < 1, `speed ${slime.speed}`);
      }
    });

    it(`level ${n} has all three colors (Hard Mode needs a choice) and no stacked slimes`, async () => {
      const { enemies } = await load(n);
      const colors = new Set(enemies.map((e) => e.color));
      assert.equal(colors.size, 3, `colors: ${[...colors]}`);

      const spots = new Set(enemies.map((e) => `${e.x},${e.y}`));
      assert.equal(spots.size, enemies.length, "two slimes share a start position");
    });
  }

  it("there are exactly MAX_LEVEL level files", async () => {
    const extra = await realFetch(`/assets/levels/level${MAX_LEVEL + 1}.json`);
    assert.equal(extra.ok, false, `level${MAX_LEVEL + 1}.json exists but MAX_LEVEL is ${MAX_LEVEL}`);
  });

  it("difficulty never drops: clicks per second and slime speed only go up", async () => {
    // A tough slime needs two clicks, so it counts twice. Checked per mode,
    // because the two modes have different time limits.
    for (const mode of [GameMode.normal, GameMode.hard]) {
      const stats = [];
      for (let n = 1; n <= MAX_LEVEL; n++) {
        const level = await load(n);
        const clicks = level.enemies.reduce((sum, e) => sum + (e.type === "tough" ? 2 : 1), 0);
        const speed = level.enemies.reduce((sum, e) => sum + e.speed, 0) / level.enemies.length;
        stats.push({ pace: clicks / timeLimitFor(level, mode), speed });
      }

      for (let i = 1; i < stats.length; i++) {
        assert.ok(stats[i].pace >= stats[i - 1].pace, `${mode}: level ${i + 1} needs fewer clicks per second`);
        assert.ok(stats[i].speed >= stats[i - 1].speed, `level ${i + 1} has slower slimes`);
      }
    }
  });

  it("Normal Mode never has more time than Hard Mode", async () => {
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const level = await load(n);
      assert.ok(
        timeLimitFor(level, GameMode.normal) <= timeLimitFor(level, GameMode.hard),
        `level ${n}: Normal has more time than Hard`
      );
    }
  });
});
