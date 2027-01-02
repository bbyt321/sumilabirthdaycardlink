# Operation 16/1 · Sumila's Victoria Harbour

Version 2.0.1 builds on the Three.js and Capacitor game at `d71aca5`. The signed Android package is `com.birthday.harbourchaos`. The 1.7.0 and 2.0.0 APKs, original Blender scenes and source GLBs remain available. The [build and installation guide](README.md) covers the upgrade and local checks.

## Playing the birthday missions

Open **Fragments** to travel to any unfinished mission or approach its numbered gold beacon. Every completed mission adds one unique piece and saves it immediately. A failed or interrupted attempt can be restarted. An unfinished timer, vehicle position or vault interaction does not persist across a restart.

![Mission and home locations on the harbour grid](planning/operation-16-1/harbour.png)

| Piece | Location | How to finish |
| --- | --- | --- |
| 1 | Harbour Bank, Central | Hold at the vault for 2.4 seconds, take the parcel, exit and deliver it at Central Pier. The parcel has its own slot. |
| 2 | Victoria Harbour | Swim or pilot a boat through three distinct buoys. Collect the floating capsule. |
| 3 | TST waterfront | Drive through six gates in order within 65 seconds. Follow the arrows at the bends. |
| 4 | Two IFC | Take the office lift and hold at the antenna for 2.4 seconds between drone sweeps. |
| 5 | Kowloon streets | Block or bump the cake van. Step out and take the box within 14 seconds. |
| 6 | Star Ferry Pier | Sound the alarm and survive 45 seconds of active pursuit. The stars clear on success. |

The [source anchors](planning/operation-16-1/anchors.json) use metres on the HK80 grid. [Runtime anchors](src/operation/anchors.js) apply the 3:4 horizontal scale. The middle buoy and delivery turns allow room for Cake Island and full-size vehicles. The [map check](planning/operation-16-1/verify-map.mjs) resolves the three entrances and samples collision clearance along the 505.9 m swim, 355.5 m delivery and 280.0 m van routes. It cannot measure how easy the course is to drive on a handset.

## Implementation checklist

- [x] **Saves and language.** [progress.js](src/operation/progress.js) normalizes old inventory and mission state alongside the existing loaders. `vhc-save` contains schema 2 and `vhc-backup` keeps a previous snapshot. [locale.js](src/operation/locale.js) uses the phone language by default. Chinese and Cantonese select Traditional Chinese. Other locales select English. Choose a fixed language or restore automatic selection under **Pause → Harbour → Language**. Title and pause shortcuts change the active language immediately.
- [x] **Time and weather.** [climate.js](src/operation/climate.js) and [environment.js](src/operation/environment.js) blend light by device time. They request weather for Victoria Harbour from Open-Meteo every 25 minutes, with a cached or clear fallback. Android reminders use Hong Kong time and the saved language.
- [x] **Player and traffic.** [companions.js](src/companions.js) animates both forms on the same root. [pursuit.js](src/operation/pursuit.js), [traffic](src/operation/traffic) and [crowd.js](src/crowd.js) handle Kappa patrols, civilian reactions and drivers. The nearest pier restores the player after three seconds. Collected pieces survive capture.
- [x] **Missions and card.** [missions.js](src/operation/missions.js) manages objectives. [birthday.js](src/operation/birthday.js) opens the puzzle, plays the private show and frames the card. The sixth reward and `pending` status save together so the show can resume on relaunch. Closing the card saves `framed` and enables replay. The five original gifts and Cake Island letter remain separate.
- [x] **Home.** [home.js](src/operation/home.js) and [home](src/operation/home) create a separate room with a desk, roommate, mirror, bed, balcony and radio. The window uses a lightweight skyline panorama synchronized with the weather, LEDs and fireworks. Street simulation pauses inside. Rest at the bed to toggle starting here.
- [x] **Map.** [chart.js](src/operation/map/chart.js) draws a 2D radar and chart with a baked overview, cached details, layer controls, compass and waypoint routing. The home radar switches to the floor plan. Only one 3D scene renders at a time.
- [x] **Seasonal events.** [calendar.js](src/calendar.js), [events](src/operation/events), [festivals.js](src/festivals.js) and [illumination.js](src/illumination.js) coordinate both shores and the flat. Tap the pause version five times to preview weather, dates and fireworks. **Return to live** restores the previous progress and preferences.

## Calendar

The [LED artwork](src/screen-art.js) draws vector outlines, icons and fixed-width digits into one shared texture. [The playlist](src/illumination.js) changes every 15 seconds on ordinary days. Events synchronize the two channels. Standard walls, the panorama and portrait towers each have a separate layout. The distant view uses shorter labels. Run `node tests/screens.cjs` to capture both languages, the timer and the change of program on a phone-sized viewport.

Birthday countdown runs January 2–15, with decorations January 16–18 and fireworks on January 16 at night. Christmas runs December 15–26. New Year countdown runs December 27–31. The evening celebration runs from 18:00 on December 31 to 02:00 on January 1. The final ten seconds lead into the midnight show.

The bundled lunar table covers 2026–2037. Lunar New Year runs from lunar December 28 to January 15, with fireworks on nights 1–3. Dragon Boat and Mid-Autumn each run for three days. Easter starts on Good Friday and ends on Easter Monday. Late October uses the ordinary harbour and flat. Annual fixed dates and Gregorian Easter continue independently of the lunar table.

## Editable assets

This checkout uses a JavaScript manifest in place of an editor inspector. [assets.js](src/operation/assets.js) maps the two playable models, bone names, seat positions and accessories. The [Blender notes](assets/models/README.md) explain how to regenerate the Samoyed.

| Slot | Current source |
| --- | --- |
| `player.samoyed` | [Samoyed.blend](blender_scripts/Samoyed.blend) and [samoyed.glb](assets/models/operation/samoyed.glb) |
| `player.shark` | Existing [blahaj.glb](assets/models/blahaj.glb), with new land, water and vehicle poses |
| `police.kappa`, `people.walkers`, `people.drivers`, `rides`, `props` | Procedural meshes. Empty entries reserve names for future imports. New GLBs here require a loader and binding for their specific rigs. |
| `CUSTOM_BIRTHDAY_MESSAGE_EN`, `CUSTOM_BIRTHDAY_MESSAGE_ZH` | The editable text in [birthday.js](src/operation/birthday.js). The card is dated 16/01/2027. |
| `OPTIONAL_PHOTO_SPRITE`, `OPTIONAL_BIRTHDAY_MUSIC_CLIP` | Empty by default. A bundled URL can reference a personal image or supplied recording. Any bundled media is accessible to APK recipients. |

## Android verification

| Quality | Pixel ratio cap | Shadow updates | Precipitation | Pedestrian cap |
| --- | --- | --- | --- | --- |
| Low | 1 | Contact only | 25% | 12 |
| Medium, default | 1.375 | 12 Hz | 60% | 26 |
| High | 1.5 | 30 Hz | 100% | 42 |

- [x] Run `pnpm test` and `node planning/operation-16-1/verify-map.mjs`. Tests cover all 720 fragment orders, saves, calendar, weather, chart, missions, home and patrols.
- [x] Run the touch integration route in `tests/operation.cjs`. It moves between distant checkpoints programmatically, exercises the touch controls and checks recovery, replay, home and chart interactions. `--keyframes` renders screenshots on demand on software GPUs.
- [x] Build the release, verify its version and original signer, and compare the APK and manifests at both local download locations with `node scripts/package-apk.js --verify` and `node tests/download.cjs`.
- [ ] On a physical Galaxy A35, install over 1.7.0 with an existing save, test an offline launch, and check Android WebView, audio, language changes and opt-in notifications.
- [ ] Measure frame times, memory and heat during a ten-minute route on Medium with rain, a chase, chart gestures, the flat and the finale. Repeat on Low and High. Desktop Chromium checks do not establish handset performance.
