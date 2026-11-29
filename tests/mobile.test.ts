import { PORTRAIT_PHONE_QUERY, computeScale, uiBoost } from "../src/utils/layout";
import { assert, describe, it } from "./harness";
import { newGame, realFetch, resetWorld } from "./helpers";

/** Fakes window.matchMedia: `matching` says which queries match. */
function fakeMedia(matching: (query: string) => boolean) {
  const original = window.matchMedia;
  const listeners = new Map<string, (event: { matches: boolean }) => void>();

  window.matchMedia = ((query: string) => ({
    matches: matching(query),
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => {
      listeners.set(query, listener);
    },
    removeEventListener() {},
  })) as any;

  return {
    listeners,
    restore: () => {
      window.matchMedia = original;
    },
  };
}

describe("Mobile · fitting the arena to the screen", () => {
  it("computeScale keeps the aspect ratio and the margin", () => {
    // A phone in landscape: the height is the limit.
    assert.approx(computeScale(844, 390, 800, 600, 8), (390 - 8) / 600);
    // A tall screen: the width is the limit.
    assert.approx(computeScale(390, 844, 800, 600, 8), (390 - 8) / 800);
  });

  it("computeScale never goes above 2x, nor below 0.1", () => {
    assert.equal(computeScale(5000, 5000, 800, 600, 24), 2);
    assert.equal(computeScale(10, 10, 800, 600, 24), 0.1);
  });

  it("uiBoost grows as the arena shrinks and stays between 1 and 1.5", () => {
    assert.equal(uiBoost(1), 1);
    assert.equal(uiBoost(2), 1);
    assert.approx(uiBoost(0.61), 0.8 / 0.61);
    assert.equal(uiBoost(0.3), 1.5);
  });
});

describe("Mobile · turn your phone", () => {
  it("the hint is in the page and says what to do", () => {
    resetWorld();
    document.body.innerHTML = '<div id="game" class="game"></div>';
    // The UIManager adds it; build one through a normal game start.
    return newGame({ start: false }).then(() => {
      const hint = document.querySelector<HTMLElement>(".rotate-hint")!;
      assert.ok(hint, "no .rotate-hint");
      assert.equal(hint.querySelector(".rotate-hint__title")!.textContent, "Turn your phone");
      assert.equal(getComputedStyle(hint).display, "none", "a desktop never sees it");
    });
  });

  it("turning a phone upright pauses a running round", async () => {
    const media = fakeMedia(() => false);
    try {
      const t = await newGame();
      const listener = media.listeners.get(PORTRAIT_PHONE_QUERY);
      assert.ok(listener, "the game listens for the phone being turned upright");

      listener!({ matches: false });
      assert.equal(t.game.phase, "playing", "turning it back does nothing");

      listener!({ matches: true });
      assert.equal(t.game.phase, "paused");
    } finally {
      media.restore();
    }
  });
});

describe("Mobile · touch", () => {
  it("slimes get a bigger clickable area on a touch screen only", async () => {
    const mouse = await newGame();
    assert.equal(mouse.enemies()[0].sprite.hitArea, null, "mouse: the slime's own shape");

    const media = fakeMedia((query) => query.includes("pointer: coarse"));
    try {
      const touch = await newGame();
      const area = touch.enemies()[0].sprite.hitArea;
      assert.ok(area.width > 52 && area.height > 32, "bigger than the slime");
      assert.ok(area.x < 0 && area.y < 0, "and centered on it");
    } finally {
      media.restore();
    }
  });
});

describe("Mobile · installable web app", () => {
  it("the manifest is valid and its icons exist", async () => {
    const response = await realFetch("/assets/manifest.webmanifest");
    assert.ok(response.ok, "manifest.webmanifest is missing");

    const manifest = await response.json();
    assert.equal(manifest.orientation, "landscape");
    assert.equal(manifest.display, "fullscreen");
    assert.ok(manifest.icons.length >= 2);

    for (const icon of manifest.icons) {
      const file = await realFetch(`/assets/${icon.src}`);
      assert.ok(file.ok, `icon ${icon.src} is missing`);
    }
  });
});
