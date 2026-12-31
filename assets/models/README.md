# Victoria Harbour assets

`hk_island_landmarks.glb` and `kowloon_landmarks.glb` contain the two waterfronts. `street_kit.glb` supplies the repeated meshes. `layout.json` stores their positions as well as pier bounds, roads and collision boxes. `ripples.webp` stores two wave channels and one cloud channel.

The editable source is `blender_scripts/Victoria Harbour.blend`. Its materials are packed into the scene. Keep a separate copy of manual scene changes before regenerating because the generator replaces the scene and its exports.

The generation environment used Python 3.11 with `bpy==4.5.3`, `numpy==1.26.4` and `Pillow==11.3.0`. The compression step uses `@gltf-transform/core`, `@gltf-transform/extensions` and `@gltf-transform/functions` at 4.2.1 plus `meshoptimizer` at 0.23.0. These authoring dependencies are separate from the Android build.

On the original development machine, run from the project root.

```sh
~/.local/share/vhc-blender/runtime/bin/python blender_scripts/harbour.py --preview
NODE_PATH="$HOME/.local/share/vhc-blender/node_modules" node blender_scripts/pack.cjs
```

The first step generates the scene, the layout, uncompressed models and a 1280 by 720 Cycles preview. The second step compresses the geometry into this directory and reads it back to validate decoding. Rebuild the APK after changes.
