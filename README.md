# Victoria Harbour Chaos

An offline Android birthday sandbox set across a compressed Victoria Harbour. The APK includes both Blender shores, the street furniture, baked texture sheets and the Meshopt decoder. The game uses Three.js inside Capacitor and saves progress on the phone.

## Build the APK

Use Node, pnpm, JDK 21 and the Android SDK with platform 35. Set `JAVA_HOME` and `ANDROID_HOME` before building.

```bash
pnpm install
pnpm run android:build
```

The signed debug build is `android/app/build/outputs/apk/debug/app-debug.apk`. The app opens in landscape. Balanced mode uses adaptive resolution, a 1.375 pixel ratio ceiling and shorter prop distances. High Detail raises the ceiling to 1.5 on touchscreens and draws more distant street furniture.

## Controls

`WASD` or arrow keys move. `Shift` sprints or boosts. `Space` jumps or breaches. `B` borks or tail-slaps. `C` switches the Pomeranian and BLÅHAJ. `E` or `F` boards a nearby ride. `G` throws a cucumber distraction. Drag the mouse to orbit the camera.

The HUD provides time-of-day, photo mode, graphics, audio, and unstuck controls. Progress is saved in `localStorage` under `vhc-save`.

## Birthday configuration

Edit [`config.js`](./config.js) to change the recipient name, message, notes, and starting time of day.

## Map sources

Open `blender_scripts/Victoria Harbour.blend` in Blender 4.5 or use the [asset generation notes](assets/models/README.md) to regenerate both shores and the collision layout. The game animates the water and boats at runtime.

## Local gameplay checks

With Playwright and Chromium installed, run these commands from the project root.

```bash
node tests/play.cjs --source
node tests/play.cjs android/app/build/outputs/apk/debug/app-debug.apk --quick
```

The source test simulates phone input and mission transitions. The APK test reads the bundled files from the ZIP archive and renders them in Chromium. It cannot measure Android WebView frame rates. Screenshots go to `blender_renders/`.
