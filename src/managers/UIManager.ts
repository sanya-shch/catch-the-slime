import {
  BOOSTER_TIME,
  STAR_2_THRESHOLD,
  STAR_3_THRESHOLD,
} from "../core/constants";
import { t } from "../i18n";
import { type Color, GameMode } from "../types";
import { createIcon, type IconName } from "../utils/icons";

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
  private startMenu: HTMLDivElement;
  private muteButton: HTMLButtonElement;
  private pauseButton: HTMLButtonElement;
  private boosterButton: HTMLButtonElement;
  private timeBar: HTMLDivElement;
  private colorBar: HTMLDivElement;
  private enemyCounter: HTMLDivElement;
  private winOverlay: HTMLDivElement;
  private winTitle: HTMLHeadingElement;
  private starsContainer: HTMLDivElement;
  private winNextButton: HTMLButtonElement;
  private winMenuButton: HTMLButtonElement;
  private loseOverlay: HTMLDivElement;
  private loseRetryButton: HTMLButtonElement;
  private toast: HTMLDivElement;
  private toastTimeout?: number;

  constructor(
    root: HTMLElement,
    onStart: (gameMode: GameMode) => void,
    onPauseToggle: () => void,
    onNextLevel: () => void,
    onRetryGame: () => void,
    onBoosterClick: () => boolean,
    toggleMute: () => boolean,
    onBackToMenu: () => void
  ) {
    const hud = createElement("div", "hud", root);

    this.timeBar = createElement("div", "bar bar--time", hud);
    this.colorBar = createElement("div", "bar bar--color", hud);
    this.enemyCounter = createElement("div", "counter", hud);
    this.enemyCounter.setAttribute("role", "status");
    this.timeBar.hidden = true;
    this.colorBar.hidden = true;
    this.enemyCounter.hidden = true;

    const toolbar = createElement("div", "toolbar", hud);
    this.muteButton = this.createMuteButton(toggleMute);
    this.pauseButton = this.createButton({
      icon: "pause",
      label: t("pause"),
      onClick: onPauseToggle,
    });
    this.boosterButton = this.createButton({
      icon: "bolt",
      label: t("booster", { seconds: BOOSTER_TIME }),
      onClick: () => {
        if (onBoosterClick()) {
          this.boosterButton.disabled = true;
        }
      },
    });
    toolbar.append(this.muteButton, this.pauseButton, this.boosterButton);
    this.pauseButton.hidden = true;
    this.boosterButton.hidden = true;

    this.startMenu = this.createStartMenu(root, onStart);

    const win = this.createEndScreen(root, "win", [
      {
        icon: "next",
        label: t("nextLevel"),
        className: "btn--primary",
        onClick: onNextLevel,
      },
      { icon: "home", label: t("mainMenu"), onClick: onBackToMenu },
    ]);
    this.winOverlay = win.overlay;
    this.winTitle = win.title;
    this.winNextButton = win.buttons[0];
    this.winMenuButton = win.buttons[1];

    this.starsContainer = createElement("div", "stars");
    this.starsContainer.setAttribute("aria-hidden", "true");
    win.title.after(this.starsContainer);

    const lose = this.createEndScreen(root, "lose", [
      {
        icon: "retry",
        label: t("retry"),
        className: "btn--danger",
        onClick: onRetryGame,
      },
      { icon: "home", label: t("mainMenu"), onClick: onBackToMenu },
    ]);
    this.loseOverlay = lose.overlay;
    this.loseRetryButton = lose.buttons[0];

    this.toast = createElement("div", "toast", root);
    this.toast.setAttribute("role", "alert");
    this.toast.hidden = true;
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
    const panel = createElement("div", "panel", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "menu-title");

    const title = createElement("h1", "menu-title", panel);
    title.id = "menu-title";
    title.append(createIcon("slime"), t("pageTitle"));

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

    return overlay;
  }

  private createEndScreen(
    root: HTMLElement,
    kind: "win" | "lose",
    actions: Omit<ButtonOptions, "ariaLabel">[]
  ) {
    const overlay = createElement("div", "overlay", root);
    overlay.hidden = true;

    const panel = createElement("div", "panel", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", `${kind}-title`);

    const title = createElement("h2", "panel__title", panel);
    title.id = `${kind}-title`;
    title.textContent = t(kind);

    const actionsContainer = createElement("div", "actions", panel);
    const buttons = actions.map((action) => {
      const button = this.createButton(action);
      actionsContainer.appendChild(button);

      return button;
    });

    return { overlay, title, buttons };
  }

  private createMuteButton(onToggle: () => boolean): HTMLButtonElement {
    const button = this.createButton({
      icon: "volumeOn",
      ariaLabel: t("mute"),
      className: "btn--icon",
      onClick: () => {
        const muted = onToggle();

        this.setButtonContent(button, muted ? "volumeOff" : "volumeOn");
        button.setAttribute("aria-label", muted ? t("unmute") : t("mute"));
        button.setAttribute("aria-pressed", String(muted));
      },
    });
    button.setAttribute("aria-pressed", "false");

    return button;
  }

  // ----- Start menu -----

  public showStartMenu() {
    this.startMenu.hidden = false;
    this.startMenu.querySelector<HTMLElement>(".btn")?.focus();
  }

  public hideStartMenu() {
    this.startMenu.hidden = true;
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

  public togglePauseText(isPaused: boolean) {
    this.setButtonContent(
      this.pauseButton,
      isPaused ? "play" : "pause",
      isPaused ? t("resume") : t("pause")
    );
  }

  // ----- End screens -----

  public showWinScreen(stars: number, isLastLevel = false) {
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
    this.winNextButton.hidden = isLastLevel;
    this.winOverlay.hidden = false;

    (isLastLevel ? this.winMenuButton : this.winNextButton).focus();
  }

  public hideWinScreen() {
    this.winOverlay.hidden = true;
  }

  public showLoseScreen() {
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
