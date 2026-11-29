# 🎮 Catch the Slime

**"Catch the Slime"** is a fast-paced arcade game: catch all the bouncing slimes before time runs out!
Built with **TypeScript**, **PixiJS**, and **Howler.js**.

## ✨ Features

- 5 levels with a level-select screen; progress, stars and best times are saved in the browser (a level opens after you beat the previous one)
- 1–3 star rating based on how fast you finish, and a +15 s time booster (appears once per level, after a streak of 4 quick hits)
- **Hard Mode**: only slimes of the highlighted color count; the color keeps changing (a warning pulse and a tick sound come just before it does)
- **Tough slimes** (the big ones) need two hits: after the first they shrink and speed up
- **Combos**: hit slimes in quick succession and every 3rd hit gives +1 s
- A wrong click costs 5 s and shakes and flashes the arena
- Particles and floating texts for hits, combos and penalties
- Pause (also automatic when the tab is hidden), volume slider and mute; the settings are remembered
- Responsive layout: the arena scales to any window size, works with touch
- English and Ukrainian interface (picked from the browser language, or force it with `?lang=uk` / `?lang=en`)

### Keyboard

| Key | Action |
| --- | --- |
| `P` / `Esc` | Pause / resume |
| `M` | Mute / unmute |

The keys work on any keyboard layout.

## 🚀 Project Setup

```bash
npm install
```

## Run the project

```bash
# Development mode
npm run start

# Type-check without building
npm run typecheck

# Production build (output in dist/)
npm run build

# Tests (see "Tests" below)
npm test
```

## 📁 File Structure

```bash
 ├── 📁public/
 │   ├── 📁assets/
 │   │   ├── 📁levels/        # level1.json ... level5.json
 │   │   ├── 📁sounds/        # bg, kill, win, lose
 │   │   ├── background.jpg
 │   │   ├── style.css        # all UI styles and the color theme
 │   │   └── *.png / *.json   # slime sprite sheets (Idle / Dead, Red / Blue variants)
 │   └── index.html
 ├── 📁src/
 │   ├── 📁core/              # Game (state machine) and constants
 │   ├── 📁effects/           # particles and floating texts
 │   ├── 📁entities/          # Enemy, EnemyAssets, EnemyBehavior
 │   ├── 📁managers/          # AssetManager, LevelManager, SoundManager, UIManager
 │   ├── 📁types/
 │   ├── 📁utils/             # icons, layout (scaling), synth (sound effects), uiUtils
 │   ├── i18n.ts              # UI strings (en / uk)
 │   ├── storage.ts           # saved progress and settings (validated localStorage)
 │   └── index.ts
 ├── .gitignore
 ├── package.json
 ├── package-lock.json
 ├── README.md
 ├── tsconfig.json
 └── webpack.config.js
```

## 📸 Screenshots

![Main](assets/MainScreenshot.png)
![Game](assets/GameScreenshot.png)
![Won](assets/WonScreenshot.png)
![Lose](assets/LoseScreenshot.png)
![HardMode](assets/HardModeScreenshot.png)
