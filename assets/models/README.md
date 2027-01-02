# Victoria Harbour assets

`hk_island_landmarks.glb` and `kowloon_landmarks.glb` contain both shores with lower buildings in 800 m squares and taller buildings in 1,600 m squares. `street_kit.glb` supplies repeated meshes. `layout.json` stores local placements, mission locations and extra collision boxes. `ripples.webp` stores two wave channels and one cloud channel. `operation/samoyed.glb` and `blahaj.glb` include the skeletons driven in `src/companions.js`. The original `pomeranian.glb` is retained with the 1.7.0 source assets.

To regenerate the Samoyed alone, run `~/.local/share/vhc-blender/runtime/bin/python blender_scripts/samoyed.py` from the project root. This replaces `blender_scripts/Samoyed.blend` and `assets/models/operation/samoyed.glb`. The script accepts `--render blender_renders/samoyed.png` for a studio preview. Update the mappings in `src/operation/assets.js` if bone names or accessory sockets change.

The editable sources are `blender_scripts/Victoria Harbour.blend` and `blender_scripts/Companions.blend`. Materials are packed into each scene. Keep a separate copy of manual changes before regenerating because the generators replace the scenes and exports.

`blender_scripts/facades.py` creates four strips of glazing, apartment tiles, precast concrete and commercial frontage, with matching night lights and original bilingual display artwork. The `uses` field in the map stores a building type per footprint. Unclassified buildings use a height-based fallback. Install STHeiti and Arial Bold on macOS or Noto Sans CJK and DejaVu Sans Bold on Linux to render the lettering. `MEDIA` in `harbour.py` selects waterfront edges by coordinate. Recheck the coordinates if updating the source map. M+ and ICC use custom meshes. Display locations, artwork and finishes are artistic interpretations of the harbour.

The generation environment used Python 3.11 with `bpy==4.5.3`, `numpy==1.26.4` and `Pillow==11.3.0`. The compression step uses `@gltf-transform/core`, `@gltf-transform/extensions` and `@gltf-transform/functions` at 4.2.1 plus `meshoptimizer` at 0.23.0. These authoring dependencies are separate from the Android build.

`blender_scripts/detail_maps.py` bakes the three seamless 512-pixel lossless WebP textures directly into this directory. Run it independently with NumPy and Pillow when changing the surface detail. `granite` and `asphalt` store the two slopes, brightness and roughness in RGBA order. `wear` stores scratches, paint chips, stains and timber grain. The renderer reads these as linear data, with no sRGB conversion. `src/reflections.js` builds a 1024-sample skyline profile from the offline building footprints. This approximates the large reflected shapes without rendering a second camera view.

Map processing also uses `osmium==4.2.0`, `pyproj==3.7.2`, `shapely==2.1.2` and `mapbox-earcut==1.0.3`. The APK build uses the prepared data and does not need those packages. The game works entirely offline.

## Geographic sources

The roof import uses [Building, Lands Department, HKSAR Government](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637211194312_35158) from the Common Spatial Data Infrastructure portal. The data is processed locally and the Government does not endorse this game. `roof_levels.py` caches the selected records under `blender_renders/`. The importer preserves explicit OSM heights and custom landmarks. For estimates, it requires an intersection over union above 60% and subtracts the base elevation from the roof elevation. It checks for supporting podiums and records smaller tower footprints separately in `roofParts` as `[parent index, height above street, outline]`. These share the original block's entrance. Unmatched footprints still use floor counts or estimates. The service changes over time, so compare the map and screen anchors when refreshing the data.

The December 31, 2026 Hong Kong extract from Geofabrik is © OpenStreetMap contributors. The map database `public/hk-map.json` is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [OpenStreetMap copyright](https://www.openstreetmap.org/copyright). Elevation comes from Mapzen terrain tiles, with global GMTED2010 and SRTM data courtesy of USGS. Roads and building footprints use selected OSM ways. Simplification, inferred heights, manually detailed landmarks and an 80 m relief grid keep the scene suitable for a mobile renderer. Coordinates in the JSON use local east and south in metres relative to `origin` in EPSG:2326. Z increases toward the south in Three.js. Blender uses north-positive Y and up-positive Z.

Only run this first block to recreate the geographic database. The source downloads are build inputs and are excluded from the game. If the dated extract has expired, a newer Hong Kong extract may change the layout and needs fresh gameplay checks.

```sh
mkdir -p blender_renders
curl -fL https://download.geofabrik.de/asia/china/hong-kong/hong-kong-261231.osm.pbf -o blender_renders/hong-kong.osm.pbf
curl -fL https://s3.amazonaws.com/elevation-tiles-prod/skadi/N22/N22E114.hgt.gz -o blender_renders/N22E114.hgt.gz
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/extract_hk.py
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/roof_levels.py
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/geography.py
```

To generate the editable scenes and models from the included database, run from the project root.

```sh
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/harbour.py --preview
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/companions.py
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/detail_maps.py
NODE_PATH="$HOME/.local/share/vhc-blender/node_modules" node blender_scripts/pack.cjs
```

The Blender scripts generate scenes, the layout, uncompressed models and two 1280 by 720 Cycles previews. The packer compresses the geometry into this directory and reads it back to validate decoding. Rebuild the APK after changes.
