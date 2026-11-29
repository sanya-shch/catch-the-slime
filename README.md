# 🎮 Catch the Slime

**"Catch the Slime"** is a fast-paced arcade game: catch all the bouncing slimes before time runs out!
Built with **TypeScript**, **PixiJS**, and **Howler.js**.

## Screenshots

![Main](assets/Main.png)
![Game](assets/SelectLevel.png)
![Won](assets/NormalMode.png)
![Lose](assets/GameSettings.png)
![HardMode](assets/HardMode.png)

## Features

- 5 levels with a level-select screen; progress, stars and best times are saved in the browser (a level opens after you beat the previous one)
- 1–3 star rating based on how fast you finish, and a +15 s time booster (appears once per level, after a streak of 4 quick hits)
- **Hard Mode**: only slimes of the highlighted color count; the color keeps changing (a warning pulse and a tick sound come just before it does)
- **Tough slimes** (the big ones) need two hits: after the first they shrink and speed up
- **Combos**: hit slimes in quick succession and every 3rd hit gives +1 s; a combo of 4 earns the booster
- A wrong click costs 5 s and shakes and flashes the arena
- Particles and floating texts for hits, combos and penalties
- Pause menu (also automatic when the tab is hidden) with the round stats, *Restart level* and *Exit to levels*
- Settings screen: volume, music on/off, slime effects (particles and the wrong-click flash), reduce motion, and the language; everything is remembered
- Responsive layout: the arena scales to any window size, works with touch
- Works on phones in landscape: the arena fits the visible screen (notch, address bar), the HUD is enlarged on small screens, slimes have a bigger tap area, a phone held upright shows a "turn your phone" notice and pauses the round. "Add to Home Screen" opens it full screen
- English and Ukrainian interface: switch it in the settings (the page reloads, and it is not offered during a round). Without a saved choice it follows the browser language; `?lang=uk` / `?lang=en` overrides both

### Keyboard

| Key | Action |
| --- | --- |
| `P` / `Esc` | Pause / resume (Esc closes the settings first, if they are open) |
| `M` | Mute / unmute |

The keys work on any keyboard layout.

## Project Setup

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

## File Structure

```bash
 ├── 📁.github/workflows/     # ci.yml: checks and GitHub Pages publishing
 ├── 📁public/
 │   ├── 📁assets/
 │   │   ├── 📁levels/        # level1.json ... level5.json: slimes, timeLimit (Hard Mode) and normalTimeLimit (Normal Mode, optional)
 │   │   ├── 📁sounds/        # bg, kill, win, lose
 │   │   ├── background.jpg
 │   │   ├── style.css        # all UI styles and the color theme (fonts come from Google Fonts, with system fallbacks)
 │   │   └── slimes.png/.json # slime sprite atlas (idle + dead frames in 3 colors)
 │   └── index.html
 ├── 📁assets-src/slimes/     # original sprite sheets (source for the atlas)
 ├── 📁tests/                 # browser tests (run.mjs, harness, mocks, *.test.ts)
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
