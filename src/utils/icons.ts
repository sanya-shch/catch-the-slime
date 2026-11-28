// Inline SVG icons (24x24 viewBox), built with the DOM API so they inherit the
// text color (fill: currentColor) and look the same on every OS, unlike emoji.
const SVG_NS = "http://www.w3.org/2000/svg";

const ICONS = {
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  play: "M8 5v14l11-7z",
  volumeOn:
    "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  volumeOff:
    "M3 9v6h4l5 5V4L7 9H3zm13.59 3L19 14.41 17.59 15.83 15.17 13.41 12.76 15.83 11.34 14.41 13.76 12 11.34 9.59 12.76 8.17 15.17 10.59 17.59 8.17 19 9.59z",
  bolt: "M13 2 4 14h6l-1 8 9-12h-6z",
  home: "M12 3 2 12h3v8h5v-6h4v6h5v-8h3z",
  retry:
    "M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z",
  next: "M5 11h10.17l-3.58-3.59L13 6l6 6-6 6-1.41-1.41L15.17 13H5z",
  star: "M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.3L12 17.8 5.7 21.5l1.7-7.3L2 9.5l7.1-.6z",
  back: "M19 11H8.83l3.58-3.59L11 6l-6 6 6 6 1.41-1.41L8.83 13H19z",
  lock: "M12 2a5 5 0 0 0-5 5v3H5v12h14V10h-2V7a5 5 0 0 0-5-5zm-3 5a3 3 0 0 1 6 0v3H9zm3 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  slime:
    "M3 19c0-5 3.5-10 9-10s9 5 9 10v1H3z",
  clock:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.2 3.2.8-1.3-4.5-2.7z",
} as const;

export type IconName = keyof typeof ICONS;

export function createIcon(name: IconName, className = "icon"): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", className);

  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", ICONS[name]);
  svg.appendChild(path);

  return svg;
}
