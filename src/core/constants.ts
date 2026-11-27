export const BOOSTER_TIME = 15;
export const WRONG_CLICK_PENALTY = 5;
export const COLOR_CHANGE_INTERVAL = 3000;
export const MAX_LEVEL = 5;

export const STAR_2_THRESHOLD = 0.66;
export const STAR_3_THRESHOLD = 0.33;

export const SCREEN_WIDTH = 800;
export const SCREEN_HEIGHT = 600;

export const SLIME_SCALE = 1.5;

// The visible part of the slime inside its 64x64 sprite frame (in frame pixels,
// before scaling). Used for the hit area and for the arena bounds, so the slime
// bounces off the walls with its real edges and transparent pixels are not clickable.
export const SLIME_BODY = { x: 6, y: 32, width: 47, height: 32 };

// Combo: hits that follow each other within COMBO_WINDOW seconds build a streak.
export const COMBO_WINDOW = 1.5;
export const COMBO_BONUS_EVERY = 3; // every 3rd hit of a streak...
export const COMBO_BONUS_TIME = 1; // ...gives this many extra seconds

// Hard Mode: how long before a color change the warning starts (ms).
export const COLOR_WARNING_MS = 700;

// "Tough" slimes need two hits; the first hit makes them smaller and faster.
export const TOUGH_HP = 2;
export const TOUGH_SCALE = SLIME_SCALE * 1.35;
export const ANGRY_SPEED_MULTIPLIER = 1.5;
