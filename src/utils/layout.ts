const MARGIN = 24;
const SMALL_SCREEN_MARGIN = 8;
const SMALL_SCREEN = 700; // px: below this the shorter side counts as a phone
const MAX_SCALE = 2;

/** Below this scale the arena is small enough that the HUD needs to grow. */
export const COMPACT_SCALE = 0.8;
/** The HUD is enlarged so its text is about this big on screen (scale 1 = 100%). */
const UI_TARGET_SCALE = 0.8;
const MAX_UI_BOOST = 1.5;

/**
 * A phone held upright: the game asks to turn it (see `.rotate-hint` in
 * style.css, which uses the same media query) and pauses.
 */
export const PORTRAIT_PHONE_QUERY =
  "(orientation: portrait) and (max-width: 600px) and (pointer: coarse)";

export const isTouchDevice = (): boolean => {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
};

/** The largest scale at which the width x height arena fits the free area. */
export function computeScale(
  freeWidth: number,
  freeHeight: number,
  width: number,
  height: number,
  margin: number
): number {
  const scale = Math.min(
    (freeWidth - margin) / width,
    (freeHeight - margin) / height,
    MAX_SCALE
  );

  return Math.max(scale, 0.1);
}

/** How much to enlarge HUD elements so they stay readable on a small arena. */
export function uiBoost(scale: number): number {
  return Math.min(MAX_UI_BOOST, Math.max(1, UI_TARGET_SCALE / scale));
}

/** Notch / rounded-corner insets, read through an invisible probe element. */
function createInsetsProbe() {
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;" +
    "padding:env(safe-area-inset-top) env(safe-area-inset-right) " +
    "env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);

  return () => {
    const style = getComputedStyle(probe);
    const px = (value: string) => parseFloat(value) || 0;

    return {
      horizontal: px(style.paddingLeft) + px(style.paddingRight),
      vertical: px(style.paddingTop) + px(style.paddingBottom),
    };
  };
}

/**
 * Scales the fixed-size game container down (or up) to fit the browser window,
 * keeping the aspect ratio. The scale is exposed as the CSS variable `--scale`.
 * Pointer coordinates stay correct because PixiJS maps them through the
 * canvas' real on-screen rectangle.
 *
 * On phones it uses the visible area (the address bar may be showing), keeps
 * clear of the notch, uses smaller margins, and on a small arena it adds the
 * `game--compact` class and `--ui-boost` so the HUD stays big enough to read
 * and to tap.
 */
export function fitToViewport(
  element: HTMLElement,
  width: number,
  height: number
) {
  const readInsets = createInsetsProbe();

  const update = () => {
    const viewport = window.visualViewport;
    const insets = readInsets();
    const viewWidth = viewport?.width ?? window.innerWidth;
    const viewHeight = viewport?.height ?? window.innerHeight;

    const margin =
      Math.min(viewWidth, viewHeight) < SMALL_SCREEN
        ? SMALL_SCREEN_MARGIN
        : MARGIN;
    const scale = computeScale(
      viewWidth - insets.horizontal,
      viewHeight - insets.vertical,
      width,
      height,
      margin
    );

    element.style.setProperty("--scale", String(scale));
    element.style.setProperty("--ui-boost", String(uiBoost(scale)));
    element.classList.toggle("game--compact", scale < COMPACT_SCALE);
  };

  update();
  window.addEventListener("resize", update);
  window.addEventListener("orientationchange", update);
  // The visible area also changes when a mobile browser's toolbar moves.
  window.visualViewport?.addEventListener("resize", update);
}
