export const BOOSTER_TIME = 15;
export const WRONG_CLICK_PENALTY = 5;
export const COLOR_CHANGE_INTERVAL = 3000;
export const MAX_LEVEL = 3;

export const STAR_2_THRESHOLD = 0.66;
export const STAR_3_THRESHOLD = 0.33;

export const SCREEN_WIDTH = 800;
export const SCREEN_HEIGHT = 600;

export const SLIME_SCALE = 1.5;

// The visible part of the slime inside its 64x64 sprite frame (in frame pixels,
// before scaling). Used for the hit area and for the arena bounds, so the slime
// bounces off the walls with its real edges and transparent pixels are not clickable.
export const SLIME_BODY = { x: 6, y: 32, width: 47, height: 32 };
