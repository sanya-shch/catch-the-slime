import {
  BOOSTER_TIME,
  STAR_2_THRESHOLD,
  STAR_3_THRESHOLD,
} from "../core/constants";
import { levelName, t } from "../i18n";
import { type Color, GameMode } from "../types";
import { createIcon, type IconName } from "../utils/icons";
import { createSlimeSprite } from "../utils/sprite";

export interface UIHandlers {
  onSelectMode: (gameMode: GameMode) => void;
  onPickLevel: (level: number) => void;
  onBackToStart: () => void;
  onPauseToggle: () => void;
  onNextLevel: () => void;
  onRetryGame: () => void;
  onBoosterClick: () => boolean;
  onToggleMute: () => boolean;
  onVolumeChange: (volume: number) => void;
  onBackToLevels: () => void;
}

export interface LevelCard {
  level: number;
  unlocked: boolean;
  stars: number;
  bestTime?: number;
}

export interface WinResult {
  time: number;
  best: number;
  isRecord: boolean;
  /** Shown under the title; omitted in tests that don't care. */
  level?: number;
}

interface ButtonOptions {
  label?: string;
  icon?: IconName;
  className?: string;
  ariaLabel?: string;
  onClick: () => void;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  parent?.appendChild(element);

  return element;
}

/**
 * Builds and updates the DOM interface that sits on top of the canvas.
 * All of the look lives in public/assets/style.css; this class only creates
 * elements, toggles `hidden` and sets a few state attributes.
 */
export class UIManager {
  private root: HTMLElement;
  private startMenu: HTMLDivElement;
  private levelSelect: HTMLDivElement;
  private levelSelectMode: HTMLParagraphElement;
  private levelGrid: HTMLDivElement;
  private flash: HTMLDivElement;
  private winStats: HTMLParagraphElement;
  private muteButton: HTMLButtonElement;
  private pauseButton: HTMLButtonElement;
  private boosterButton: HTMLButtonElement;
  private timeBar: HTMLDivElement;
  private colorBar: HTMLDivElement;
  private enemyCounter: HTMLDivElement;
  private winOverlay: HTMLDivElement;
  private winTitle: HTMLHeadingElement;
  private winLevel: HTMLParagraphElement;
  private loseLevel: HTMLParagraphElement;
  private starsContainer: HTMLDivElement;
  private winNextButton: HTMLButtonElement;
  private winMenuButton: HTMLButtonElement;
  private loseOverlay: HTMLDivElement;
  private loseRetryButton: HTMLButtonElement;
  private toast: HTMLDivElement;
  private toastTimeout?: number;

  constructor(
    root: HTMLElement,
    handlers: UIHandlers,
    initialAudio: { muted: boolean; volume: number }
  ) {
    this.root = root;
    const hud = createElement("div", "hud", root);

    this.timeBar = createElement("div", "bar bar--time", hud);
    this.colorBar = createElement("div", "bar bar--color", hud);
    this.enemyCounter = createElement("div", "counter", hud);
    this.enemyCounter.setAttribute("role", "status");
    this.timeBar.hidden = true;
    this.colorBar.hidden = true;
    this.enemyCounter.hidden = true;

    const toolbar = createElement("div", "toolbar", hud);
    const audioRow = createElement("div", "audio", toolbar);
    audioRow.append(
      this.createVolumeSlider(initialAudio.volume, handlers.onVolumeChange)
    );
    this.muteButton = this.createMuteButton(
      handlers.onToggleMute,
      initialAudio.muted
    );
    audioRow.append(this.muteButton);

    this.pauseButton = this.createButton({
      icon: "pause",
      label: t("pause"),
      onClick: handlers.onPauseToggle,
    });
    this.boosterButton = this.createButton({
      icon: "bolt",
      label: t("booster", { seconds: BOOSTER_TIME }),
      onClick: () => {
        if (handlers.onBoosterClick()) {
          this.boosterButton.disabled = true;
        }
      },
    });
    toolbar.append(this.pauseButton, this.boosterButton);
    this.pauseButton.hidden = true;
    this.boosterButton.hidden = true;

    // Red vignette that flashes on a wrong click.
    this.flash = createElement("div", "flash", root);
    this.flash.addEventListener("animationend", () => {
      this.flash.classList.remove("flash--on");
      root.classList.remove("game--shake");
    });

    this.startMenu = this.createStartMenu(
      root,
      handlers.onSelectMode
    );

    const levels = this.createLevelSelect(
      root,
      handlers.onPickLevel,
      handlers.onBackToStart
    );
    this.levelSelect = levels.overlay;
    this.levelSelectMode = levels.mode;
    this.levelGrid = levels.grid;

    const win = this.createEndScreen(root, "win", [
      {
        icon: "next",
        label: t("nextLevel"),
        className: "btn--primary",
        onClick: handlers.onNextLevel,
      },
      { icon: "retry", label: t("again"), onClick: handlers.onRetryGame },
      { icon: "home", label: t("levels"), onClick: handlers.onBackToLevels },
    ]);
    this.winOverlay = win.overlay;
    this.winTitle = win.title;
    this.winLevel = win.level;
    this.winNextButton = win.buttons[0];
    this.winMenuButton = win.buttons[2];

    this.starsContainer = createElement("div", "stars");
    this.starsContainer.setAttribute("aria-hidden", "true");
    this.winStats = createElement("p", "stats");
    win.level.after(this.starsContainer, this.winStats);

    const lose = this.createEndScreen(root, "lose", [
      {
        icon: "retry",
        label: t("retry"),
        className: "btn--danger",
        onClick: handlers.onRetryGame,
      },
      { icon: "home", label: t("levels"), onClick: handlers.onBackToLevels },
    ]);
    this.loseOverlay = lose.overlay;
    this.loseLevel = lose.level;
    this.loseRetryButton = lose.buttons[0];

    this.toast = createElement("div", "toast", root);
    this.toast.setAttribute("role", "alert");
    this.toast.hidden = true;

    // Layout-independent shortcut (works with the Ukrainian layout too).
    document.addEventListener("keydown", (event) => {
      if (event.code === "KeyM" && !event.repeat) this.muteButton.click();
    });
  }

  private createButton({
    label,
    icon,
    className = "",
    ariaLabel,
    onClick,
  }: ButtonOptions): HTMLButtonElement {
    const button = createElement("button", `btn ${className}`.trim());
    button.type = "button";
    if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
    button.addEventListener("click", onClick);

    this.setButtonContent(button, icon, label);

    return button;
  }

  private setButtonContent(
    button: HTMLButtonElement,
    icon?: IconName,
    label?: string
  ) {
    const children: Node[] = [];
    if (icon) children.push(createIcon(icon));
    if (label) {
      const text = createElement("span", "btn__label");
      text.textContent = label;
      children.push(text);
    }

    button.replaceChildren(...children);
  }

  private createStartMenu(
    root: HTMLElement,
    onStart: (gameMode: GameMode) => void
  ): HTMLDivElement {
    const overlay = createElement("div", "overlay", root);
    const panel = createElement("div", "panel panel--menu", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "menu-title");

    const mascot = createSlimeSprite("green", { scale: 3 });
    mascot.classList.add("slime-sprite--bob");
    panel.appendChild(mascot);

    createElement("p", "menu-eyebrow", panel).textContent = t("eyebrow");

    const title = createElement("h1", "menu-title", panel);
    title.id = "menu-title";
    title.textContent = t("pageTitle");

    const tagline = createElement("p", "menu-tagline", panel);
    tagline.textContent = t("tagline");

    const modes = createElement("div", "menu-modes", panel);

    const addMode = (
      mode: GameMode,
      label: string,
      hint: string,
      className: string
    ) => {
      const wrapper = createElement("div", "mode", modes);
      wrapper.appendChild(
        this.createButton({
          label,
          className: `btn--lg ${className}`,
          onClick: () => onStart(mode),
        })
      );
      const hintElement = createElement("span", "mode__hint", wrapper);
      hintElement.textContent = hint;
    };

    addMode(
      GameMode.normal,
      t("startGame"),
      t("startGameHint"),
      "btn--primary"
    );
    addMode(GameMode.hard, t("hardMode"), t("hardModeHint"), "btn--danger");

    const perks = createElement("ul", "menu-perks", panel);
    for (const [icon, label] of [
      ["star", t("perkStars")],
      ["clock", t("perkRecords")],
    ] as const) {
      const item = createElement("li", `menu-perk menu-perk--${icon}`, perks);
      item.append(createIcon(icon), label);
    }

    return overlay;
  }

  private createEndScreen(
    root: HTMLElement,
    kind: "win" | "lose",
    actions: Omit<ButtonOptions, "ariaLabel">[]
  ) {
    const overlay = createElement("div", "overlay", root);
    overlay.hidden = true;

    const panel = createElement("div", `panel panel--${kind}`, overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", `${kind}-title`);

    // The same slime as in the game: happy on a win, flattened on a loss.
    const mascot = createSlimeSprite(kind === "win" ? "green" : "red", {
      dead: kind === "lose",
      scale: 3,
    });
    if (kind === "win") mascot.classList.add("slime-sprite--bob");
    panel.appendChild(mascot);

    const title = createElement("h2", "panel__title", panel);
    title.id = `${kind}-title`;
    title.textContent = t(kind);

    const level = createElement("p", "panel__level", panel);
    level.hidden = true;

    const actionsContainer = createElement("div", "actions", panel);
    const buttons = actions.map((action) => {
      const button = this.createButton(action);
      actionsContainer.appendChild(button);

      return button;
    });

    return { overlay, title, level, buttons };
  }

  private createMuteButton(
    onToggle: () => boolean,
    initialMuted: boolean
  ): HTMLButtonElement {
    const render = (muted: boolean) => {
      this.setButtonContent(button, muted ? "volumeOff" : "volumeOn");
      button.setAttribute("aria-label", muted ? t("unmute") : t("mute"));
      button.setAttribute("aria-pressed", String(muted));
    };

    const button = this.createButton({
      icon: initialMuted ? "volumeOff" : "volumeOn",
      className: "btn--icon",
      onClick: () => render(onToggle()),
    });
    render(initialMuted);

    return button;
  }

  private createVolumeSlider(
    initialVolume: number,
    onChange: (volume: number) => void
  ): HTMLInputElement {
    const slider = createElement("input", "volume");
    slider.type = "range";
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.05";
    slider.value = String(initialVolume);
    slider.setAttribute("aria-label", t("volume"));
    slider.addEventListener("input", () => onChange(Number(slider.value)));

    return slider;
  }

  // ----- Start menu -----

  public showStartMenu() {
    this.startMenu.hidden = false;
    this.startMenu.querySelector<HTMLElement>(".btn")?.focus();
  }

  public hideStartMenu() {
    this.startMenu.hidden = true;
  }

  // ----- Level select -----

  private createLevelSelect(
    root: HTMLElement,
    onPick: (level: number) => void,
    onBack: () => void
  ) {
    const overlay = createElement("div", "overlay overlay--levels", root);
    overlay.hidden = true;

    const panel = createElement("div", "panel panel--bare", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "levels-title");

    createElement("p", "menu-eyebrow", panel).textContent = t("levelsEyebrow");

    const title = createElement("h2", "panel__title", panel);
    title.id = "levels-title";
    title.textContent = t("selectLevel");

    const mode = createElement("p", "panel__subtitle", panel);
    createElement("p", "panel__hint", panel).textContent = t("levelsHint");
    const grid = createElement("div", "levels", panel);
    this.onPickLevel = onPick;

    const actions = createElement("div", "actions", panel);
    actions.appendChild(
      this.createButton({ icon: "back", label: t("back"), onClick: onBack })
    );

    return { overlay, mode, grid };
  }

  private onPickLevel: (level: number) => void = () => {};

  public showLevelSelect(gameMode: GameMode, cards: LevelCard[]) {
    this.levelSelectMode.textContent =
      gameMode === GameMode.hard ? t("hardMode") : t("modeNormal");
    this.levelSelectMode.dataset.mode = gameMode;

    this.levelGrid.replaceChildren(
      ...cards.map((card) => {
        const done = card.stars > 0;
        const state = !card.unlocked ? "locked" : done ? "done" : "new";
        const name = levelName(card.level);

        const button = createElement("button", `level-card level-card--${state}`);
        button.type = "button";
        button.disabled = !card.unlocked;
        button.setAttribute(
          "aria-label",
          card.unlocked
            ? `${t("level", { n: card.level })}: ${name}`
            : `${t("level", { n: card.level })} (${t("locked")})`
        );
        button.addEventListener("click", () => this.onPickLevel(card.level));

        const head = createElement("span", "level-card__head", button);
        const number = createElement("span", "level-card__number", head);
        if (card.unlocked) {
          number.textContent = String(card.level).padStart(2, "0");
          if (done) {
            createElement("span", "level-card__badge", head).textContent =
              t("levelDone");
          }
        } else {
          number.appendChild(createIcon("lock"));
        }

        createElement("span", "level-card__name", button).textContent =
          card.unlocked
            ? name
            : t("lockedHint", { n: Math.max(card.level - 1, 1) });

        const stars = createElement("span", "level-card__stars", button);
        for (let i = 0; i < 3; i++) {
          stars.appendChild(
            createIcon("star", i < card.stars ? "star star--on" : "star")
          );
        }

        const time = createElement("span", "level-card__time", button);
        time.textContent =
          card.bestTime !== undefined
            ? t("seconds", { n: card.bestTime.toFixed(1) })
            : "";

        if (state === "new") {
          createElement("span", "level-card__tag", button).textContent =
            t("levelNew");
        }

        return button;
      })
    );

    this.levelSelect.hidden = false;
    this.levelGrid.querySelector<HTMLElement>(".level-card:not(:disabled)")?.focus();
  }

  public hideLevelSelect() {
    this.levelSelect.hidden = true;
  }

  // ----- In-game HUD -----

  public showGameUI(gameMode: GameMode) {
    this.timeBar.hidden = false;
    this.enemyCounter.hidden = false;
    this.pauseButton.hidden = false;
    this.boosterButton.hidden = false;
    this.boosterButton.disabled = false;
    this.colorBar.hidden = gameMode !== GameMode.hard;
  }

  public hideGameUI(_gameMode?: GameMode) {
    this.timeBar.hidden = true;
    this.colorBar.hidden = true;
    this.enemyCounter.hidden = true;
    this.pauseButton.hidden = true;
    this.boosterButton.hidden = true;
  }

  public updateEnemyCounter(killed: number, total: number) {
    this.enemyCounter.textContent = t("slimes", { killed, total });
  }

  public updateTimeProgress(progress: number) {
    const value = Math.min(Math.max(progress, 0), 1);

    this.timeBar.style.width = `${value * 100}%`;
    this.timeBar.dataset.level =
      value > STAR_2_THRESHOLD
        ? "high"
        : value > STAR_3_THRESHOLD
        ? "mid"
        : "low";
  }

  public updateColorChangeProgress(progress: number, color: Color) {
    const value = Math.min(Math.max(progress, 0), 1);

    this.colorBar.style.width = `${value * 100}%`;
    this.colorBar.dataset.color = color;
  }

  /** Pulses the color bar shortly before the Hard Mode color changes. */
  public setColorWarning(on: boolean) {
    this.colorBar.classList.toggle("bar--warn", on);
  }

  /** Shakes the arena and flashes it red (wrong click). */
  public flashWrongClick() {
    this.flash.classList.remove("flash--on");
    this.root.classList.remove("game--shake");

    // Force a reflow so the CSS animations restart on rapid repeated clicks.
    void this.flash.offsetWidth;

    this.flash.classList.add("flash--on");
    this.root.classList.add("game--shake");
  }

  public togglePauseText(isPaused: boolean) {
    this.setButtonContent(
      this.pauseButton,
      isPaused ? "play" : "pause",
      isPaused ? t("resume") : t("pause")
    );
  }

  // ----- End screens -----

  public showWinScreen(
    stars: number,
    isLastLevel: boolean,
    result: WinResult
  ) {
    this.starsContainer.replaceChildren(
      ...[0, 1, 2].map((index) => {
        const star = createIcon(
          "star",
          index < stars ? "star star--on" : "star"
        );
        return star;
      })
    );

    this.winTitle.textContent = isLastLevel ? t("winFinal") : t("win");
    this.setLevelLine(this.winLevel, result.level);
    this.winStats.textContent = [
      t("time", { seconds: result.time.toFixed(1) }),
      result.isRecord
        ? t("newRecord")
        : t("best", { seconds: result.best.toFixed(1) }),
    ].join(" · ");
    this.winStats.classList.toggle("stats--record", result.isRecord);
    this.winNextButton.hidden = isLastLevel;
    this.winOverlay.hidden = false;

    (isLastLevel ? this.winMenuButton : this.winNextButton).focus();
  }

  private setLevelLine(element: HTMLElement, level?: number, hint?: string) {
    const parts = [
      level !== undefined ? levelName(level) : "",
      hint ?? "",
    ].filter(Boolean);

    element.textContent = parts.join(" · ");
    element.hidden = parts.length === 0;
  }

  public hideWinScreen() {
    this.winOverlay.hidden = true;
  }

  public showLoseScreen(level?: number) {
    this.setLevelLine(this.loseLevel, level, t("loseHint"));
    this.loseOverlay.hidden = false;
    this.loseRetryButton.focus();
  }

  public hideLoseScreen() {
    this.loseOverlay.hidden = true;
  }

  // ----- Errors -----

  public showError(message: string) {
    this.toast.textContent = message;
    this.toast.hidden = false;

    window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.toast.hidden = true;
    }, 4000);
  }
}
