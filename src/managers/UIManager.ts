import {
  BOOSTER_TIME,
  STAR_2_THRESHOLD,
  STAR_3_THRESHOLD,
} from "../core/constants";
import { lang, levelName, t, type Lang } from "../i18n";
import { type Color, GameMode } from "../types";
import { createIcon, type IconName } from "../utils/icons";
import { createSlimeSprite } from "../utils/sprite";
import type { Preferences, Settings } from "../storage";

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
  onRestartLevel: () => void;
  onExitToLevels: () => void;
  onChangeLanguage: (language: Lang) => void;
  onTogglePreference: (key: keyof Preferences, value: boolean) => void;
  onResetSettings: () => { settings: Settings; preferences: Preferences };
}

const DEFAULT_PREFERENCES: Preferences = {
  music: true,
  effects: true,
  reduceMotion: false,
};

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

/** 7 -> "07" (String.padStart is newer than this project's TS target). */
const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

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
  private timer: HTMLDivElement;
  private timerValue: HTMLSpanElement;
  private comboChip: HTMLDivElement;
  private comboText: HTMLSpanElement;
  private shownCombo = 0;
  private starsPreview: HTMLDivElement;
  private pauseOverlay: HTMLDivElement;
  private pauseResumeButton: HTMLButtonElement;
  private pauseLevel: HTMLSpanElement;
  private pauseTime: HTMLSpanElement;
  private pauseBar: HTMLDivElement;
  private pauseCaught: HTMLSpanElement;
  private pauseStars: HTMLSpanElement;
  private shownStars = -1;
  private consumedKeys = new WeakSet<Event>();
  private settingsOverlay: HTMLDivElement;
  private settingsButton: HTMLButtonElement;
  private settingsDone: HTMLButtonElement;
  private settingsOpener?: HTMLElement;
  private volumeSliders: HTMLInputElement[] = [];
  private volumeBadge: HTMLSpanElement;
  private toggles = new Map<keyof Preferences, HTMLButtonElement>();
  private renderMute: (muted: boolean) => void = () => {};
  private effectsOn = true;
  private calm = false;
  private hud = { level: 0, killed: 0, total: 0, time: 0, progress: 1, stars: 3 };
  private toast: HTMLDivElement;
  private toastTimeout?: number;

  constructor(
    root: HTMLElement,
    handlers: UIHandlers,
    initialAudio: { muted: boolean; volume: number; preferences?: Preferences }
  ) {
    this.root = root;
    const onVolume = (volume: number) => {
      handlers.onVolumeChange(volume);
      this.setVolumeUI(volume);
    };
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
      this.createVolumeSlider(initialAudio.volume, onVolume)
    );
    this.muteButton = this.createMuteButton(
      handlers.onToggleMute,
      initialAudio.muted
    );
    audioRow.append(this.muteButton);

    this.timer = createElement("div", "timer", toolbar);
    createElement("span", "timer__label", this.timer).textContent =
      t("timeLabel");
    this.timerValue = createElement("span", "timer__value", this.timer);
    this.timerValue.setAttribute("role", "timer");
    this.timer.hidden = true;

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
          this.boosterButton.hidden = true; // one use per round
        }
      },
    });
    toolbar.append(this.pauseButton, this.boosterButton);
    this.pauseButton.hidden = true;
    this.boosterButton.hidden = true;

    this.comboChip = createElement("div", "combo", hud);
    this.comboChip.append(createIcon("target"));
    this.comboText = createElement("span", "combo__text", this.comboChip);
    this.comboChip.hidden = true;

    this.starsPreview = createElement("div", "stars-preview", hud);
    this.starsPreview.setAttribute("aria-hidden", "true");
    this.starsPreview.hidden = true;

    this.settingsButton = this.createButton({
      icon: "settings",
      className: "btn--icon settings-btn",
      ariaLabel: t("settings"),
      onClick: () => this.openSettings(this.settingsButton),
    });
    hud.appendChild(this.settingsButton);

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
      { icon: "retry", label: t("retry"), onClick: handlers.onRetryGame },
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

    const settings = this.createSettings(root, handlers, initialAudio.volume, onVolume);
    this.settingsOverlay = settings.overlay;
    this.settingsDone = settings.done;
    this.volumeBadge = settings.badge;
    this.setVolumeUI(initialAudio.volume);
    this.applyPreferences(initialAudio.preferences ?? DEFAULT_PREFERENCES);

    this.createRotateHint();

    const pause = this.createPauseMenu(root, handlers);
    this.pauseOverlay = pause.overlay;
    this.pauseResumeButton = pause.resume;
    this.pauseLevel = pause.level;
    this.pauseTime = pause.time;
    this.pauseBar = pause.bar;
    this.pauseCaught = pause.caught;
    this.pauseStars = pause.stars;

    this.toast = createElement("div", "toast", root);
    this.toast.setAttribute("role", "alert");
    this.toast.hidden = true;

    // Layout-independent shortcut (works with the Ukrainian layout too).
    document.addEventListener("keydown", (event) => {
      if (event.code === "KeyM" && !event.repeat) this.muteButton.click();

      // Esc closes the settings first; the game is told (see consumedKey) to
      // leave the pause alone for this key press.
      if (event.code === "Escape" && this.isSettingsOpen()) {
        this.consumedKeys.add(event);
        this.closeSettings();
      }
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

  /**
   * "Turn your phone": shown by CSS only on a phone held upright. It sits in
   * <body>, outside the scaled arena, so it covers the whole screen.
   */
  private createRotateHint() {
    const hint = createElement("div", "rotate-hint", document.body);
    hint.setAttribute("role", "alert");
    hint.appendChild(createIcon("rotate", "icon rotate-hint__icon"));
    createElement("p", "rotate-hint__title", hint).textContent =
      t("rotateTitle");
    createElement("p", "rotate-hint__text", hint).textContent = t("rotateHint");
  }

  private createPauseMenu(root: HTMLElement, handlers: UIHandlers) {
    const overlay = createElement("div", "overlay overlay--pause", root);
    overlay.hidden = true;

    const panel = createElement("div", "panel panel--pause", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "pause-title");

    const header = createElement("div", "pause-header", panel);
    const badge = createElement("span", "pause-header__icon", header);
    badge.appendChild(createIcon("pause"));
    const heading = createElement("div", "pause-header__text", header);
    createElement("p", "menu-eyebrow", heading).textContent = t("pausedEyebrow");
    const title = createElement("h2", "panel__title", heading);
    title.id = "pause-title";
    title.textContent = t("pause");

    const card = createElement("div", "pause-card", panel);
    const top = createElement("div", "pause-card__top", card);
    const level = createElement("span", "pause-card__level", top);
    const time = createElement("span", "pause-card__time", top);
    const track = createElement("div", "pause-card__track", card);
    const bar = createElement("div", "pause-card__bar", track);

    const stats = createElement("div", "pause-card__stats", card);
    const stat = (label: string) => {
      const cell = createElement("div", "pause-stat", stats);
      const value = createElement("span", "pause-stat__value", cell);
      createElement("span", "pause-stat__label", cell).textContent = label;

      return value;
    };
    const caught = stat(t("caught"));
    const stars = stat(t("starsLabel"));

    const actions = createElement("div", "actions", panel);
    const resume = this.createButton({
      icon: "play",
      label: t("resume"),
      className: "btn--primary",
      onClick: handlers.onPauseToggle,
    });
    actions.append(
      resume,
      this.createButton({
        icon: "settings",
        label: t("settings"),
        onClick: () => this.openSettings(resume),
      }),
      this.createButton({
        icon: "retry",
        label: t("restartLevel"),
        onClick: handlers.onRestartLevel,
      }),
      this.createButton({
        label: t("exitToLevels"),
        className: "btn--ghost",
        onClick: handlers.onExitToLevels,
      })
    );

    createElement("p", "pause-hint", panel).textContent = t("pauseHint");

    return { overlay, resume, level, time, bar, caught, stars };
  }

  private createSettings(
    root: HTMLElement,
    handlers: UIHandlers,
    initialVolume: number,
    onVolume: (volume: number) => void
  ) {
    const overlay = createElement("div", "overlay overlay--settings", root);
    overlay.hidden = true;
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) this.closeSettings();
    });

    const panel = createElement("div", "panel panel--settings", overlay);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "settings-title");

    const header = createElement("div", "pause-header", panel);
    const badgeIcon = createElement("span", "pause-header__icon settings-icon", header);
    badgeIcon.appendChild(createIcon("settings"));
    const heading = createElement("div", "pause-header__text", header);
    createElement("p", "menu-eyebrow", heading).textContent = t("settingsEyebrow");
    const title = createElement("h2", "panel__title", heading);
    title.id = "settings-title";
    title.textContent = t("settings");
    header.appendChild(
      this.createButton({
        icon: "close",
        className: "btn--icon btn--close",
        ariaLabel: t("close"),
        onClick: () => this.closeSettings(),
      })
    );

    const list = createElement("div", "setting-list", panel);
    const addRow = (
      icon: IconName,
      name: string,
      hint: string,
      tone: string
    ) => {
      const row = createElement("div", "setting", list);
      const lead = createElement("div", "setting__lead", row);
      createElement("span", `setting__icon setting__icon--${tone}`, lead).appendChild(
        createIcon(icon)
      );
      const text = createElement("div", "setting__text", lead);
      createElement("span", "setting__name", text).textContent = name;
      createElement("span", "setting__hint", text).textContent = hint;

      return row;
    };

    // Changing language reloads the page, so it is hidden during a round.
    const languageRow = addRow("language", t("language"), t("languageHint"), "blue");
    languageRow.classList.add("setting--lang");
    const switcher = createElement("div", "lang-switch", languageRow);
    for (const [code, label] of [
      ["en", "English"],
      ["uk", "Українська"],
    ] as const) {
      const button = createElement("button", "btn lang-btn", switcher);
      button.type = "button";
      button.textContent = label;
      button.lang = code;
      button.setAttribute("aria-pressed", String(code === lang));
      button.classList.toggle("lang-btn--on", code === lang);
      button.addEventListener("click", () => {
        if (code !== lang) handlers.onChangeLanguage(code);
      });
    }

    const volumeRow = addRow("volumeOn", t("gameVolume"), t("gameVolumeHint"), "green");
    volumeRow.classList.add("setting--volume");
    const badge = createElement("span", "setting__badge");
    volumeRow.firstElementChild!.after(badge);
    const wide = this.createVolumeSlider(initialVolume, onVolume);
    wide.classList.add("volume--wide");
    volumeRow.appendChild(wide);

    const addToggle = (
      key: keyof Preferences,
      icon: IconName,
      name: string,
      hint: string,
      tone: string
    ) => {
      const row = addRow(icon, name, hint, tone);
      const button = createElement("button", "btn toggle", row);
      button.type = "button";
      button.setAttribute("aria-label", name);
      button.addEventListener("click", () => {
        const next = button.getAttribute("aria-pressed") !== "true";
        handlers.onTogglePreference(key, next);
        this.applyPreferences({ ...this.readPreferences(), [key]: next });
      });
      this.toggles.set(key, button);
    };
    addToggle("music", "music", t("music"), t("musicHint"), "yellow");
    addToggle("effects", "bolt", t("slimeEffects"), t("slimeEffectsHint"), "yellow");
    addToggle("reduceMotion", "monitor", t("reduceMotion"), t("reduceMotionHint"), "blue");

    const footer = createElement("div", "settings-footer", panel);
    const done = this.createButton({
      label: t("done"),
      className: "btn--primary",
      onClick: () => this.closeSettings(),
    });
    footer.append(
      done,
      this.createButton({
        label: t("resetDefaults"),
        onClick: () => {
          const { settings, preferences } = handlers.onResetSettings();
          this.setVolumeUI(settings.volume);
          this.renderMute(settings.muted);
          this.applyPreferences(preferences);
        },
      })
    );

    return { overlay, done, badge };
  }

  // ----- Settings -----

  /** True if the settings screen already used this key press (Esc). */
  public consumedKey(event: KeyboardEvent) {
    return this.consumedKeys.has(event);
  }

  public isSettingsOpen() {
    return !this.settingsOverlay.hidden;
  }

  public openSettings(opener?: HTMLElement) {
    this.settingsOpener = opener;
    this.settingsOverlay.hidden = false;
    this.settingsDone.focus({ preventScroll: true });
  }

  public closeSettings() {
    this.settingsOverlay.hidden = true;
    this.settingsOpener?.focus();
    this.settingsOpener = undefined;
  }

  private readPreferences(): Preferences {
    const on = (key: keyof Preferences) =>
      this.toggles.get(key)?.getAttribute("aria-pressed") === "true";

    return {
      music: on("music"),
      effects: on("effects"),
      reduceMotion: on("reduceMotion"),
    };
  }

  /** Shows the switches' state and applies the two visual ones to the page. */
  public applyPreferences(preferences: Preferences) {
    for (const [key, button] of this.toggles) {
      const on = preferences[key];
      button.setAttribute("aria-pressed", String(on));
      button.classList.toggle("toggle--on", on);
      button.textContent = on ? t("on") : t("off");
    }

    this.effectsOn = preferences.effects;
    this.calm = preferences.reduceMotion;
    this.root.classList.toggle("game--calm", preferences.reduceMotion);
  }

  private setVolumeUI(volume: number) {
    for (const slider of this.volumeSliders) slider.value = String(volume);
    this.volumeBadge.textContent = `${Math.round(volume * 100)}%`;
  }

  private createMuteButton(
    onToggle: () => boolean,
    initialMuted: boolean
  ): HTMLButtonElement {
    const render = (muted: boolean) => {
      this.renderMute = render;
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
    this.volumeSliders.push(slider);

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
          number.textContent = pad2(card.level);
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

  public showGameUI(gameMode: GameMode, level?: number) {
    this.root.classList.add("game--playing");
    this.hud.level = level ?? 0;
    this.enemyCounter.dataset.level =
      level !== undefined ? t("level", { n: level }) : "";
    this.timer.hidden = false;
    this.starsPreview.hidden = false;
    this.updateStarsPreview(3);
    this.updateCombo(0);
    this.timeBar.hidden = false;
    this.enemyCounter.hidden = false;
    this.pauseButton.hidden = false;
    this.boosterButton.hidden = true; // appears after a streak, see showBooster
    this.boosterButton.disabled = false;
    this.colorBar.hidden = gameMode !== GameMode.hard;
  }

  /** The +15 s button; the game shows it once a streak is long enough. */
  public showBooster() {
    this.boosterButton.hidden = false;
    this.boosterButton.disabled = false;
  }

  public hideGameUI(_gameMode?: GameMode) {
    this.root.classList.remove("game--playing", "game--paused");
    this.pauseOverlay.hidden = true;
    this.timer.hidden = true;
    this.comboChip.hidden = true;
    this.starsPreview.hidden = true;
    this.timeBar.hidden = true;
    this.colorBar.hidden = true;
    this.enemyCounter.hidden = true;
    this.pauseButton.hidden = true;
    this.boosterButton.hidden = true;
  }

  public updateEnemyCounter(killed: number, total: number) {
    this.hud.killed = killed;
    this.hud.total = total;
    this.enemyCounter.textContent = t("slimes", { killed, total });
  }

  public updateTimeProgress(progress: number) {
    const value = Math.min(Math.max(progress, 0), 1);

    this.timeBar.style.width = `${value * 100}%`;
    const zone =
      value > STAR_2_THRESHOLD
        ? "high"
        : value > STAR_3_THRESHOLD
        ? "mid"
        : "low";

    this.hud.progress = value;
    this.timeBar.dataset.level = zone;
    this.timer.dataset.level = zone;
    this.pauseBar.dataset.level = zone;
  }

  /** The numeric countdown next to the pause button (m:ss, rounded up). */
  public updateTimeText(seconds: number) {
    const total = Math.max(0, Math.ceil(seconds));
    const text = `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;

    this.hud.time = total;
    if (this.timerValue.textContent !== text) this.timerValue.textContent = text;
  }

  /** Shows the streak chip while a combo of 2+ hits is running. */
  public updateCombo(combo: number) {
    // Called every frame: only touch the DOM when the value changes.
    const shown = combo >= 2 ? combo : 0;
    if (shown === this.shownCombo) return;
    this.shownCombo = shown;

    this.comboChip.hidden = shown === 0;
    if (shown > 0) this.comboText.textContent = t("combo", { n: shown });
  }

  /** The stars you would earn if you finished right now (bottom-right). */
  public updateStarsPreview(stars: number) {
    this.hud.stars = stars;
    if (stars === this.shownStars) return;
    this.shownStars = stars;

    this.starsPreview.replaceChildren(
      ...[0, 1, 2].map((index) =>
        createIcon("star", index < stars ? "star star--on" : "star")
      )
    );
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
    if (!this.effectsOn) return;

    // Force a reflow so the CSS animations restart on rapid repeated clicks.
    void this.flash.offsetWidth;

    this.flash.classList.add("flash--on");
    if (!this.calm) this.root.classList.add("game--shake");
  }

  private renderPauseStats() {
    const { level, killed, total, progress, stars } = this.hud;

    this.pauseLevel.textContent =
      level > 0 ? `${t("level", { n: level })} · ${levelName(level)}` : "";
    this.pauseTime.textContent = `${this.timerValue.textContent} ${t("timeLeft")}`;
    this.pauseBar.style.width = `${progress * 100}%`;
    this.pauseCaught.textContent = `${killed} / ${total}`;
    this.pauseStars.replaceChildren(
      ...[0, 1, 2].map((index) =>
        createIcon("star", index < stars ? "star star--on" : "star")
      )
    );
  }

  public togglePauseText(isPaused: boolean) {
    this.root.classList.toggle("game--paused", isPaused);
    this.pauseOverlay.hidden = !isPaused;
    if (isPaused) {
      this.renderPauseStats();
      this.pauseResumeButton.focus();
    }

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
