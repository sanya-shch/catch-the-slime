const en = {
  pageTitle: "Catch the Slime",
  tagline: "Catch every slime before time runs out!",
  startGame: "Start Game",
  startGameHint: "Click all the slimes.",
  hardMode: "Hard Mode",
  hardModeHint: "Only the highlighted color counts.",
  pause: "Pause",
  resume: "Resume",
  mute: "Mute",
  unmute: "Unmute",
  booster: "+{seconds}s",
  slimes: "Slimes: {killed} / {total}",
  win: "You Win!",
  winFinal: "You finished the game!",
  lose: "You Lose",
  nextLevel: "Next Level",
  retry: "Retry",
  levels: "Levels",
  back: "Back",
  selectLevel: "Select level",
  modeNormal: "Normal mode",
  level: "Level {n}",
  locked: "Locked",
  volume: "Volume",
  seconds: "{n} s",
  time: "Time: {seconds} s",
  best: "Best: {seconds} s",
  newRecord: "New record!",
  combo: "Combo x{n}",
  timeBonus: "+{seconds}s",
  penalty: "-{seconds}s",
  loadError: "Could not load the level. Please try again.",
  startError: "Failed to start the game. Please reload the page.",
};

export type MessageKey = keyof typeof en;

const uk: Record<MessageKey, string> = {
  pageTitle: "Злови слайма",
  tagline: "Спіймай усіх слаймів, поки не вийшов час!",
  startGame: "Грати",
  startGameHint: "Клікайте по всіх слаймах.",
  hardMode: "Складний режим",
  hardModeHint: "Зараховується лише підсвічений колір.",
  pause: "Пауза",
  resume: "Продовжити",
  mute: "Вимкнути звук",
  unmute: "Увімкнути звук",
  booster: "+{seconds} с",
  slimes: "Слайми: {killed} / {total}",
  win: "Перемога!",
  winFinal: "Ви пройшли гру!",
  lose: "Поразка",
  nextLevel: "Наступний рівень",
  retry: "Ще раз",
  levels: "Рівні",
  back: "Назад",
  selectLevel: "Оберіть рівень",
  modeNormal: "Звичайний режим",
  level: "Рівень {n}",
  locked: "Закрито",
  volume: "Гучність",
  seconds: "{n} с",
  time: "Час: {seconds} с",
  best: "Рекорд: {seconds} с",
  newRecord: "Новий рекорд!",
  combo: "Комбо x{n}",
  timeBonus: "+{seconds} с",
  penalty: "-{seconds} с",
  loadError: "Не вдалося завантажити рівень. Спробуйте ще раз.",
  startError: "Не вдалося запустити гру. Перезавантажте сторінку.",
};

export type Lang = "en" | "uk";

export const messages: Record<Lang, Record<MessageKey, string>> = { en, uk };

function detectLanguage(): Lang {
  // `?lang=uk` / `?lang=en` overrides the browser language.
  const fromQuery = new URLSearchParams(window.location.search).get("lang");
  if (fromQuery === "uk" || fromQuery === "en") return fromQuery;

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
