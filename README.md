# Victoria Harbour Chaos

An offline Three.js birthday sandbox set across a compressed Victoria Harbour. The browser build uses procedural PBR-style meshes, local Web Audio effects, a persistent save file, desktop controls, and a pointer-event virtual Joy-Con for touch devices.

## Run locally

```bash
pnpm install
pnpm dev
```

Open the printed local URL. There are no runtime CDN requests.

## Controls

`WASD` or arrow keys move. `Shift` sprints or boosts. `Space` jumps or breaches. `B` borks or tail-slaps. `C` switches the Pomeranian and BLÅHAJ. `E` or `F` boards a nearby ride. `G` throws a cucumber distraction. Drag the mouse to orbit the camera.

The HUD provides time-of-day, photo mode, graphics, audio, and unstuck controls. Progress is saved in `localStorage` under `vhc-save`.

## Birthday configuration

Edit [`config.js`](./config.js) to change the recipient name, message, notes, and starting time of day.

## Android

The Capacitor configuration and GitHub Actions workflow are included. With the Android SDK available, run:

```bash
npx cap sync android
cd android
./gradlew assembleDebug
```

When the local SDK is unavailable, the web build remains fully playable through Vite or a static `dist/` host.
