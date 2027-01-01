const {NodeIO} = require('@gltf-transform/core');
const {ALL_EXTENSIONS, EXTMeshoptCompression} = require('@gltf-transform/extensions');
const {weld, reorder, dedup, quantize} = require('@gltf-transform/functions');
const {MeshoptEncoder, MeshoptDecoder} = require('meshoptimizer');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

async function pack() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder
  });
  const targets=process.argv.slice(2);
  for (const file of targets.length ? targets : ['hk_island_landmarks.glb','kowloon_landmarks.glb','street_kit.glb','pomeranian.glb','blahaj.glb']) {
    const doc = await io.read(path.join(root, 'blender_renders', file));
    // Keep metre-space positions exact. Parallel road decals are only 1 cm apart.
    await doc.transform(dedup(), weld(), reorder({encoder: MeshoptEncoder, target: 'size'}),
      quantize({pattern: /^(NORMAL|COLOR)/, quantizeNormal: 8, quantizeColor: 8}));
    doc.createExtension(EXTMeshoptCompression).setRequired(true);
    const target = path.join(root, 'assets/models', file);
    await io.write(target, doc);
    const result = (await io.read(target)).getRoot();
    const faces = result.listMeshes().flatMap(m => m.listPrimitives()).reduce((n,p) => n+p.getIndices().getCount()/3,0);
    const limit = {'pomeranian.glb':8000,'blahaj.glb':5000}[file];
    if (limit && faces>limit) throw Error(`${file} uses ${faces} triangles, budget ${limit}`);
    console.log(file, result.listTextures().length, 'textures', faces, 'triangles');
  }
}
pack().catch(e => { console.error(e); process.exitCode=1; });
