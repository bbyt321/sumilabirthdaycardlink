import * as THREE from 'three';
import {napSpot} from './layout.js';

// Copy only the node hierarchy and bind pose. The live rig stores references
// to its own bones and wearable meshes in userData, which cannot be serialized.
function restingRig(model) {
  const nodes = new Map(), bones = {}, skins = new Map();
  function copy(source) {
    let node;
    if (source.isBone) {
      node = new THREE.Bone();
      bones[source.name] = node;
    } else if (source.isSkinnedMesh) node = new THREE.SkinnedMesh(source.geometry,source.material);
    else if (source.isMesh) node = new THREE.Mesh(source.geometry,source.material);
    else node = new THREE.Group();
    nodes.set(source,node);
    node.name = source.name;
    if (source!==model) {
      node.position.copy(source.position);
      node.quaternion.copy(source.userData.bind ?? source.quaternion);
      node.scale.copy(source.scale);
    }
    if (source.isBone) node.userData.bind = node.quaternion.clone();
    for (const child of source.children) {
      if (child.name!=='Backpack' && child!==model.userData.accessory) node.add(copy(child));
    }
    return node;
  }
  const root = copy(model);
  for (const [source,node] of nodes) {
    if (!node.isSkinnedMesh) continue;
    const skin = source.skeleton;
    if (!skins.has(skin)) skins.set(skin,new THREE.Skeleton(skin.bones.map(b=>nodes.get(b)),skin.boneInverses));
    node.bind(skins.get(skin),source.bindMatrix);
    node.frustumCulled = false;
  }
  return {root,bones,skins};
}

const angles = new THREE.Euler(), turn = new THREE.Quaternion();
function pose(bone, x, y=0, z=0) {
  if (bone) bone.quaternion.copy(bone.userData.bind).multiply(turn.setFromEuler(angles.set(x,y,z)));
}

export class Roommate {
  greetedAt = -Infinity;

  constructor(scene,game) {
    this.scene = scene;
    this.game = game;
  }

  refresh() {
    const dog = this.game.state.character==='shark';
    if (dog===this.dog) return;
    this.dispose();
    this.dog = dog;
    this.greetedAt = -Infinity;
    this.rig = restingRig(dog ? this.game.dog : this.game.shark);
    const {root,bones} = this.rig;
    this.scene.add(root);
    if (dog) {
      root.position.set(napSpot.x,.055,napSpot.z);
      root.rotation.y = -.55;
      for (const side of ['L','R']) {
        pose(bones['Front'+side],-1.05);
        pose(bones['Rear'+side],.96);
        pose(bones['Rear'+side+'Paw'],-1.65);
      }
    } else {
      root.position.set(4.1,.51,-1.91);
      root.rotation.set(-.05,-1.08,-.21,'YXZ');
      root.scale.setScalar(1.54);
      pose(bones.Spine,0,.32);
    }
    this.update(this.game.time);
  }

  update(time) {
    const {root,bones} = this.rig;
    const elapsed = time-this.greetedAt;
    const greeting = Math.sin(Math.min(1,elapsed/1.8)*Math.PI);
    const breath = Math.sin(time*2.23);
    if (this.dog) {
      root.scale.y = .81+.015*breath+.15*greeting;
      pose(bones.Head,.62-.75*greeting,-.36+.12*greeting,-.22+.04*breath);
      pose(bones.Tail,0,.33+Math.sin(time*14)*(.02+.65*greeting));
    } else {
      root.scale.y = 1.54+.024*breath;
      pose(bones.Tail,0,.19+.09*Math.sin(time*1.5)+greeting*.53);
      pose(bones.FinR,-.11,0,-.25-greeting*(.85+.5*Math.sin(time*12)));
    }
  }

  dispose() {
    if (!this.rig) return;
    this.rig.root.removeFromParent();
    for (const skin of this.rig.skins.values()) skin.dispose();
    this.rig = null;
  }
}
