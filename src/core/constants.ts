export const BOOSTER_TIME = 15;
// The booster button appears once per round, when a streak reaches this length.
export const BOOSTER_UNLOCK_COMBO = 4;
export const WRONG_CLICK_PENALTY = 5;
export const COLOR_CHANGE_INTERVAL = 3000;
export const MAX_LEVEL = 5;

export const STAR_2_THRESHOLD = 0.66;
export const STAR_3_THRESHOLD = 0.33;

export const SCREEN_WIDTH = 800;
export const SCREEN_HEIGHT = 600;

// Size of one slime texture in the atlas (see tools/pack_slimes.py). The frames
// are cropped to the slime, so the texture *is* the slime's body.
export const SLIME_FRAME = { width: 52, height: 32 };

// The art is pixel art: whole-number scales keep every pixel the same size.
export const SLIME_SCALE = 2;

// Combo: hits that follow each other within COMBO_WINDOW seconds build a streak.
export const COMBO_WINDOW = 1.5;
export const COMBO_BONUS_EVERY = 3; // every 3rd hit of a streak...
export const COMBO_BONUS_TIME = 1; // ...gives this many extra seconds

// Hard Mode: how long before a color change the warning starts (ms).
export const COLOR_WARNING_MS = 700;

// "Tough" slimes need two hits; the first hit makes them smaller and faster.
export const TOUGH_HP = 2;
export const TOUGH_SCALE = 3;
export const ANGRY_SPEED_MULTIPLIER = 1.5;
