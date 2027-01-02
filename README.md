# Victoria Harbour Chaos

[Download Victoria Harbour Chaos for Android](https://bbyt321.github.io/sumilabirthdaycardlink/)

An Android birthday sandbox around Victoria Harbour. The APK includes both Blender shores, characters, 28 waterfront display surfaces, building textures, map data and the Meshopt decoder. The game uses Three.js inside Capacitor and saves progress on the phone. Gameplay works offline.

## Operation 16/1

Version 2.0.1 opens in the phone language. Chinese and Cantonese locales use Traditional Chinese. Other locales use English. Choose **Pause → Harbour → Language** to set **English**, **繁體中文** or **Phone language**. The title and pause shortcuts change language immediately. The phone remembers your choice.

On ordinary days the harbour screens change every 15 seconds by the game clock. They cycle through a red-sailed junk, the local time, a Star Ferry and a day or night scene. During January 2–15, the cake, candles, present and confetti frame a live countdown to Sumila’s birthday. Zoom in for the full timer. Distant screens show the largest remaining unit so it stays legible. The balcony follows the same schedule.

Tap **Fragments** to choose any uncompleted mission. Walk to the gold beacon or travel there from the list. The vault in Harbour Bank and the roof lift at Two IFC are behind the display cases. Hold the action button at the vault or antenna until it fills. In the harbour, visit all three buoys and collect the waterproof capsule. On the TST waterfront, drive through the gates, block the cake van to collect its box, or sound the alarm at the pier and evade patrols for 45 seconds. Finish all six in any order. The game saves each reward immediately. Unfinished attempts can be retried.

After the fireworks, close the card to frame it at home and unlock **Replay celebration**. Use **Pause → Harbour → Harbourview Home** to visit the flat. Rest at the bed to restore health and toggle the home starting point. Open the wardrobe by the mirror, greet the other companion at the lounge, switch on the radio or look through the balcony scope. Tap the scene to leave the scope.

Edit the bilingual message and optional image and audio slots in [`birthday.js`](src/operation/birthday.js) before rebuilding. Use local bundled files for private media. The default card uses the harbour artwork. [`assets.js`](src/operation/assets.js) records the two character rigs, sockets, ride seats and reserved slots for future model integrations. Police, pedestrians, rides and decor currently use procedural geometry. The new Samoyed source is [`Samoyed.blend`](blender_scripts/Samoyed.blend).

## Build the APK

Use Node, pnpm, JDK 21 and the Android SDK with platform 35. Set `JAVA_HOME` and `ANDROID_HOME` before building.

```bash
pnpm install
pnpm run android:build
```

The signed debug build is `android/app/build/outputs/apk/debug/app-debug.apk`. The app opens in landscape. Medium uses adaptive resolution up to a pixel ratio of 1.375. Low caps the ratio at 1 and leaves contact shadows enabled. High raises it to 1.5 and draws more distant street furniture.

## Publish an update

1. Use the original signing machine and keep a secure backup of its Android signing key outside the repository. Existing sideloaded copies use that machine's debug certificate. The release variant disables debugging and retains the same certificate to support upgrades. A fresh debug key cannot update those copies.
2. Set a higher `major.minor.patch` version in `package.json`. The Android build derives the version code as `major * 1000000 + minor * 1000 + patch`.
3. Run `pnpm run android:release` with Android build tools 35.0.0 installed. It verifies the signing certificate, application ID, version and release configuration. The script generates the root homepage from `docs/index.html` and places the signed APK and `update.json` alongside both pages. Edit `src/index.html` for the game itself.
4. Verify with `node scripts/package-apk.js --verify` and `pnpm test`. Push the updated project including the generated files to `main`. GitHub Pages uses **Deploy from a branch**, `main`, `/(root)`. Both the project URL and the existing `/docs/` link serve the download.
5. The separate Android workflow checks the source build, uploads the locally signed APK and creates a release named `v<version>`. It refuses to replace a published version with a different file. Keep the APK and manifest publicly readable for unauthenticated Android clients. No signing key is needed in CI.

Open the new APK on the phone and choose **Update** to keep saves. On launch and resume, Android checks the latest stable GitHub release and the Pages manifest, at most once every six hours after a successful check. An unsuccessful check can retry after ten minutes. The pause menu's **App update** action checks immediately. Only an available newer APK opens the notice. Choose **Later** to keep playing or **Download APK** to open the browser, then use Android's **Update** option. Check `docs/releases.js` when moving the repository or changing its Pages address.

## Controls

The default **Wide** camera sits above the right shoulder. Drag the right side of the screen to look around. Change **Pause → Harbour → Camera view** to **Extra wide** or **Classic** for a centered view. The game remembers your choice.

For a closer view of the opposite shore, travel to Tsim Sha Tsui or Wan Chai and tap the camera icon. Drag to aim, then spread two fingers to zoom up to 8×. A mouse wheel also works. Tap once or press Escape to restore the gameplay camera.

On a phone, tap the portrait beside the minimap to switch companions. The red bar is health and the mint bar is stamina or boost. **Ride** appears within seven metres of a vehicle and becomes **Exit** while riding. The wanted stars appear during a pursuit.

`WASD` or arrow keys move. `Shift` sprints or boosts. `Space` jumps or breaches. `V` dives. `B` barks or tail-slaps. `C` switches between Samoyed and shark, including while swimming or driving. `E` or `F` interacts or boards a nearby ride. `G` throws a cucumber distraction. Drag the mouse to orbit the camera.

Use the weapon icon or `Q` to cycle owned weapons. You start with the water blaster, foam cannon and stun baton. Face a nearby target with the camera and hold the red crosshair or `R` to attack. The red bar shows health. Kappa patrols respond to attacks and return you to the pier at zero health. Health recovers after ten seconds without damage. Birthday celebrations suspend combat.

Tap the top-left radar to open the chart. Pinch to zoom, drag to pan and tap to mark a waypoint. Choose a layer to filter icons. The compass below the radar toggles north lock. Choose Central, Tsim Sha Tsui, Wan Chai, West Kowloon, North Point or Kai Tak to fast travel. Mission progress is saved in `localStorage` under `vhc-save` with a previous snapshot at `vhc-backup`.

## Buildings and trading

Tap the minimap and choose **Buildings** to travel to a marked door. More entrances appear as colored squares on the minimap as you explore. Walk up to a signed entrance on foot and tap **Enter** or press `E`. Buildings use four fictional room layouts. Footprints without a suitable entrance remain scenery.

In Harbour Bank, Pier Office and Jade Gallery, approach a gold marker and tap **Take** or press `E`. Each theft raises your wanted level outside birthday celebrations. Each display restocks after five minutes. Use the exit icon or return to the door to leave.

Both companions share an eight-slot backpack. Use its icon or `I` to check the contents. At the **Exchange** counter, tap **Trade** to sell one item or **Sell all**. In **Weapons**, purchase the Pulse blaster for HK$600 or the Bubble mortar for HK$1,400. Purchases equip immediately and stay unlocked in your save.

## Festivals and gifts

The device clock drives the harbour lighting and festival dates. Weather uses Open-Meteo at Victoria Harbour every 25 minutes with a cached or clear offline fallback. Change **Pause → Harbour → Environment** for manual conditions. Tap the version number in Pause five times to preview a specific date, holiday, weather or fireworks. **Return to live** ends the preview. The five original gift locations, unlocks and letter remain in [`config.js`](./config.js). Reach Cake Island during Birthday Mode or after collecting all five gifts to open the original letter. Two optional memory photos are stored locally on this device.

The lunar calendar uses [Hong Kong Observatory conversion tables](https://www.hko.gov.hk/en/gts/time/conversion.htm) for 2026 through 2037. The 20:00 show uses an original Web Audio score. The music-box chime uses Mildred J. Hill's 1893 melody from *Good-Morning to All*, published in *Song Stories for the Kindergarten*.

The Android opt-in schedules the next twelve months of festival reminders on the device. The separate daily 19:55 alert starts off. Android may delay delivery while idle. Previews never change scheduled reminders. No exact alarm permission or cloud messaging service is used.

## Map sources

The 16.8 by 11.2 km source map uses the Hong Kong 1980 Grid, with its local origin at 114.17 E, 22.29 N. Version 2.0.1 scales outdoor distances to 75% on both horizontal axes, giving a 12.6 by 8.4 km playable map. Heights, characters, vehicles and rooms retain their original dimensions. The chart measures distances in game metres. Saved waypoints from 2.0.0 move to the matching location on the smaller map when loaded.

The map covers the main harbour and surrounding districts. It has simplified shorelines, selected street and building outlines, estimated heights where data is missing, and a smoothed elevation grid. Street widths, roof shapes, interiors, multi-level junctions and decorative objects are artistic approximations. The game renders roads, grass, water, boat movements and companion poses at runtime.

Building heights are derived in part from [Building, Lands Department, HKSAR Government](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637211194312_35158). The 1.7.0 map matches 18,098 footprints to base and top elevations and adds 285 upper sections over podiums. The artwork and placement of the light shows are original interpretations.

Map data © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). The derived map database is included as `public/hk-map.json` and in the APK as `assets/public/hk-map.json`. Terrain from Mapzen, SRTM and GMTED2010 courtesy of the US Geological Survey. See the [asset generation notes](assets/models/README.md) for sources and Blender instructions.

## Local gameplay checks

With Playwright and Chromium installed, run these commands from the project root.

```bash
pnpm test
node tests/operation.cjs
node tests/festivals.cjs
node tests/play.cjs --source
node tests/play.cjs --source --buildings
node tests/skyline.cjs
node tests/screens.cjs
node tests/harbour-views.cjs
node tests/detail.cjs
node tests/play.cjs docs/Victoria-Harbour-Chaos-2.0.1.apk --quick
node tests/play.cjs docs/Victoria-Harbour-Chaos-2.0.1.apk --language
node tests/play.cjs docs/Victoria-Harbour-Chaos-2.0.1.apk --buildings
node tests/play.cjs docs/Victoria-Harbour-Chaos-2.0.1.apk --updates
node tests/download.cjs
```

The source test simulates phone input and mission transitions. The skyline test checks the displays from eight angles. The harbour views test measures contrast from three travel stops at the normal 66° field of view during day, sunset and night, then exercises pinch zoom from both shores. The APK tests render the bundled files in Chromium, optionally simulating the Android bridge and update endpoints. They cannot measure Android WebView frame rates. The download test checks screen layouts and compares the downloaded APK against its manifest. Screenshots go to `blender_renders/`.
