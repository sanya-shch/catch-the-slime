import { getLanguage } from "./storage";

const en = {
  pageTitle: "Catch the Slime",
  tagline: "Catch every slime before time runs out!",
  eyebrow: "Ready. Set. Squish.",
  perkStars: "Collect stars",
  perkRecords: "Beat records",
  startGame: "Start Game",
  startGameHint: "Click all the slimes.",
  hardMode: "Hard Mode",
  hardModeHint: "Only the highlighted color counts.",
  pause: "Pause",
  rotateTitle: "Turn your phone",
  rotateHint: "Catch the Slime is played in landscape.",
  boosterReady: "Booster ready!",
  settings: "Settings",
  settingsEyebrow: "Play your way",
  gameVolume: "Game volume",
  gameVolumeHint: "Effects and music",
  music: "Music",
  musicHint: "Arcade soundtrack",
  slimeEffects: "Slime effects",
  slimeEffectsHint: "Animations and splashes",
  reduceMotion: "Reduce motion",
  reduceMotionHint: "Softer animations on the field",
  on: "On",
  off: "Off",
  done: "Done",
  resetDefaults: "Reset to defaults",
  close: "Close",
  language: "Language",
  languageHint: "English / Ukrainian",
  pausedEyebrow: "Round paused",
  pauseHint: "Press Esc to resume",
  restartLevel: "Restart level",
  exitToLevels: "Exit to levels",
  caught: "caught",
  starsLabel: "stars",
  timeLeft: "left",
  timeLabel: "Time",
  resume: "Resume",
  mute: "Mute",
  unmute: "Unmute",
  booster: "+{seconds}s",
  slimes: "Slimes: {killed} / {total}",
  win: "You Win!",
  winFinal: "You finished the game!",
  lose: "Time's up!",
  loseHint: "Try again!",
  nextLevel: "Next Level",
  retry: "Retry",
  levels: "Levels",
  back: "Back",
  selectLevel: "Select level",
  levelsEyebrow: "Your adventure",
  levelsHint: "Catch every slime, earn stars and unlock the next challenge.",
  levelName1: "First Jump",
  levelName2: "Sticky Dash",
  levelName3: "Bubble Boom",
  levelName4: "Quick Wave",
  levelName5: "Royal Finale",
  levelDone: "Done",
  levelNew: "New level",
  lockedHint: "Beat level {n} first",
  modeNormal: "Normal mode",
  level: "Level {n}",
  locked: "Locked",
  volume: "Volume",
  seconds: "{n} s",
  time: "Time: {seconds} s",
  best: "Best: {seconds} s",
  newRecord: "New record!",
  combo: "Combo ×{n}",
  timeBonus: "+{seconds}s",
  penalty: "-{seconds}s",
  loadError: "Could not load the level. Please try again.",
  startError: "Failed to start the game. Please reload the page.",
};

export type MessageKey = keyof typeof en;

const uk: Record<MessageKey, string> = {
  pageTitle: "Злови слайма",
  tagline: "Спіймай усіх слаймів, поки не вийшов час!",
  eyebrow: "На старт. Увага. Хлюп!",
  perkStars: "Збирай зірки",
  perkRecords: "Бий рекорди",
  startGame: "Грати",
  startGameHint: "Клікай по всіх слаймах.",
  hardMode: "Складний режим",
  hardModeHint: "Зараховується лише підсвічений колір.",
  pause: "Пауза",
  rotateTitle: "Поверни телефон",
  rotateHint: "У «Злови слайма» грають у горизонтальному положенні.",
  boosterReady: "Бустер готовий!",
  settings: "Налаштування",
  settingsEyebrow: "Грай по-своєму",
  gameVolume: "Гучність гри",
  gameVolumeHint: "Ефекти та музика",
  music: "Музика",
  musicHint: "Аркадний саундтрек",
  slimeEffects: "Ефекти слаймів",
  slimeEffectsHint: "Анімації та спалахи",
  reduceMotion: "Зменшити рух",
  reduceMotionHint: "М’якші анімації на полі",
  on: "Увімкнено",
  off: "Вимкнено",
  done: "Готово",
  resetDefaults: "Скинути за замовчуванням",
  close: "Закрити",
  language: "Мова",
  languageHint: "Англійська / українська",
  pausedEyebrow: "Раунд призупинено",
  pauseHint: "Натисни Esc, щоб продовжити",
  restartLevel: "Почати рівень спочатку",
  exitToLevels: "Вийти до рівнів",
  caught: "зловлено",
  starsLabel: "зірки",
  timeLeft: "залишилось",
  timeLabel: "Час",
  resume: "Продовжити",
  mute: "Вимкнути звук",
  unmute: "Увімкнути звук",
  booster: "+{seconds} с",
  slimes: "Слайми: {killed} / {total}",
  win: "Перемога!",
  winFinal: "Ти пройшов гру!",
  lose: "Час вийшов!",
  loseHint: "Спробуй ще раз!",
  nextLevel: "Наступний рівень",
  retry: "Знову",
  levels: "Рівні",
  back: "Назад",
  selectLevel: "Обери рівень",
  levelsEyebrow: "Твоя пригода",
  levelsHint: "Злови всіх слаймів, зароби зірки й відкрий наступні випробування.",
  levelName1: "Перший стрибок",
  levelName2: "Липкий ривок",
  levelName3: "Бульбашковий бум",
  levelName4: "Швидка хвиля",
  levelName5: "Королівський фінал",
  levelDone: "Готово",
  levelNew: "Новий рівень",
  lockedHint: "Спершу пройди рівень {n}",
  modeNormal: "Звичайний режим",
  level: "Рівень {n}",
  locked: "Закрито",
  volume: "Гучність",
  seconds: "{n} с",
  time: "Час: {seconds} с",
  best: "Рекорд: {seconds} с",
  newRecord: "Новий рекорд!",
  combo: "Комбо ×{n}",
  timeBonus: "+{seconds} с",
  penalty: "-{seconds} с",
  loadError: "Не вдалося завантажити рівень. Спробуй ще раз.",
  startError: "Не вдалося запустити гру. Перезавантаж сторінку.",
};

export type Lang = "en" | "uk";

/** The name of a level, or "Level N" for a level without a name. */
export function levelName(n: number): string {
  const key = `levelName${n}`;

  return key in en ? t(key as MessageKey) : t("level", { n });
}

export const messages: Record<Lang, Record<MessageKey, string>> = { en, uk };

function detectLanguage(): Lang {
  // `?lang=uk` / `?lang=en` wins, then the choice saved in the settings,
  // then the browser language.
  const fromQuery = new URLSearchParams(window.location.search).get("lang");
  if (fromQuery === "uk" || fromQuery === "en") return fromQuery;

  const saved = getLanguage();
  if (saved) return saved;

  return (navigator.language || "").toLowerCase().indexOf("uk") === 0
    ? "uk"
    : "en";
}

export const lang: Lang = detectLanguage();

export function t(
  key: MessageKey,
  vars: Record<string, string | number> = {}
): string {
  return messages[lang][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}
