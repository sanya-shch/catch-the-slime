# 🎮 Catch the Slime

**"Catch the Slime"** is a fast-paced arcade game: catch all the bouncing slimes before time runs out!
Built with **TypeScript**, **PixiJS**, and **Howler.js**.

## ✨ Features

- 3 levels, time booster (+15 s, once per level) and a 1–3 star rating based on how fast you finish
- **Hard Mode**: only slimes of the highlighted color count, and the color keeps changing; a wrong click costs 5 seconds
- Pause (also happens automatically when the tab is hidden), sound effects and mute
- Responsive layout: the arena scales to any window size, works with touch
- English and Ukrainian interface (picked from the browser language, or force it with `?lang=uk` / `?lang=en`)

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
```

## 📁 File Structure

```bash
 ├── 📁public/
 │   ├── 📁assets/
 │   │   ├── 📁levels/        # level1.json ... level3.json
 │   │   ├── 📁sounds/        # bg, kill, win, lose
 │   │   ├── background.jpg
 │   │   ├── style.css        # all UI styles and the color theme
 │   │   └── *.png / *.json   # slime sprite sheets (Idle / Dead, Red / Blue variants)
 │   └── index.html
 ├── 📁src/
 │   ├── 📁core/              # Game (state machine) and constants
 │   ├── 📁entities/          # Enemy, EnemyAssets, EnemyBehavior
 │   ├── 📁managers/          # AssetManager, LevelManager, SoundManager, UIManager
 │   ├── 📁types/
 │   ├── 📁utils/             # icons, layout (scaling), uiUtils
 │   ├── i18n.ts              # UI strings (en / uk)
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
