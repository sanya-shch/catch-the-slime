const MARGIN = 24;
const MAX_SCALE = 2;

/**
 * Scales the fixed-size game container down (or up) to fit the browser window,
 * keeping the aspect ratio. The scale is exposed as the CSS variable `--scale`.
 * Pointer coordinates stay correct because PixiJS maps them through the
 * canvas' real on-screen rectangle.
 */
export function fitToViewport(
  element: HTMLElement,
  width: number,
  height: number
) {
  const update = () => {
    const scale = Math.min(
      (window.innerWidth - MARGIN) / width,
      (window.innerHeight - MARGIN) / height,
      MAX_SCALE
    );

    element.style.setProperty("--scale", String(Math.max(scale, 0.1)));
  };

  update();
  window.addEventListener("resize", update);
  window.addEventListener("orientationchange", update);
}
