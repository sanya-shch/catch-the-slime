import { Application } from "pixi.js";
import { Game } from "./core/Game";
import { SoundManager } from "./managers/SoundManager";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./core/constants";
import { AssetManager } from "./managers/AssetManager";
import { loadBackground } from "./utils/uiUtils";
import { fitToViewport } from "./utils/layout";
import { lang, t } from "./i18n";

const main = async () => {
  document.documentElement.lang = lang;
  document.title = t("pageTitle");

  const root = document.getElementById("game");
  if (!root) {
    throw new Error('Missing <div id="game"> in index.html');
  }

  const app = new Application();

  await app.init({
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    backgroundColor: 0x12142a,
    // Sharp rendering on HiDPI screens and when the arena is scaled up.
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  });

  root.appendChild(app.canvas);
  fitToViewport(root, SCREEN_WIDTH, SCREEN_HEIGHT);

  const assetManager = new AssetManager();
  await assetManager.load();

  await loadBackground(app);

  const soundManager = new SoundManager();

  new Game(app, root, soundManager, assetManager);
};

main().catch((error) => {
  console.error("Failed to start the game", error);
  document.body.textContent = t("startError");
});
