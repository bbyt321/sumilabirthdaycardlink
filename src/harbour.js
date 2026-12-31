import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import islandUrl from '../assets/models/hk_island_landmarks.glb?url';
import kowloonUrl from '../assets/models/kowloon_landmarks.glb?url';
import kitUrl from '../assets/models/street_kit.glb?url';
import noiseUrl from '../assets/models/ripples.webp?url';
import layout from '../assets/models/layout.json';
import { atmosphere } from './weather.js';

export {layout};
const inside = (b,x,z,r) => x>b[0]-r && x<b[2]+r && z>b[1]-r && z<b[3]+r;
export function isWater(x,z,margin=0) {
  if (Math.abs(z) >= layout.shore-margin) return false;
  for (const pier of layout.piers) if (inside(pier,x,z,margin)) return false;
  return true;
}

const solids = [...layout.blocks];
for (const [name,w,d,h] of [['Seat',2.55,.62,.89],['Lantern',.26,.26,5.7],['Palm',.4,.4,6]]) {
  for (const [x,z] of layout.props[name]) solids.push([x-w/2,z-d/2,x+w/2,z+d/2,h]);
}
for (const [x,z,x2,z2] of layout.piers) {
  for (let i=0; i<4; i++) {
    const v = Math.sign(z)* (103+7*i);
    for (const u of [x+5,x2-5]) solids.push([u-.2,v-.2,u+.2,v+.2,5.7]);
  }
}
const cells = new Map();
const cellKey = (x,z) => Math.floor(x/24)*100+Math.floor(z/24);
for (const b of solids) {
  for (let x=b[0]-3; x<b[2]+27; x+=24) {
    for (let z=b[1]-3; z<b[3]+27; z+=24) {
      const key = cellKey(x,z);
      if (!cells.has(key)) cells.set(key,[]);
      cells.get(key).push(b);
    }
  }
}

export function passable(x,z,height=0,mode='foot') {
  if (mode==='boat') return isWater(x,z,1.65);
  const driving = mode==='car';
  if (driving && isWater(x,z,-1.25)) return false;
  const row = cells.get(cellKey(x,z));
  if (row) for (const b of row) {
    if (height < b[4] && inside(b,x,z,driving ? 1.22 : .43)) return false;
  }
  return true;
}

export function stopCamera(target,desired) {
  const x=desired.x-target.x, y=desired.y-target.y, z=desired.z-target.z;
  const steps=Math.ceil(Math.hypot(x,y,z)*2.5);
  for (let i=1; i<=steps; i++) {
    const t=i/steps;
    const a=target.x+x*t, b=target.z+z*t, h=target.y+y*t;
    const row=cells.get(cellKey(a,b));
    if (row && row.some(box=>box[4]>h && box[4]>4 && inside(box,a,b,.15))) {
      desired.lerp(target,1-Math.max(.11,(i-1)/steps));
      return true;
    }
  }
  return false;
}

export async function loadHarbour(scene) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [island,kowloon,kit,noise] = await Promise.all([
    loader.loadAsync(islandUrl),loader.loadAsync(kowloonUrl),loader.loadAsync(kitUrl),
    new THREE.TextureLoader().loadAsync(noiseUrl)
  ]);
  const weather = atmosphere(scene, noise, layout.shore);
  const mats = new Map();
  function material(original) {
    const key = original.name.replace('Harbour_', '');
    if (!mats.has(key)) {
      if (original.map) original.map.anisotropy = 4;
      if (key==='glow') {
        original.emissive.set(0xffffff);
        original.onBeforeCompile = s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
        };
      }
      mats.set(key,original);
    }
    return mats.get(key);
  }
  // The islands are batched independently so the shore behind the camera can be culled.
  for (const bank of [island,kowloon]) {
    const batches = new Map();
    bank.scene.updateMatrixWorld();
    bank.scene.traverse(child => {
      if (!child.isMesh) return;
      const m=material(child.material);
      if (!batches.has(m)) batches.set(m,[]);
      batches.get(m).push(child.geometry.applyMatrix4(child.matrixWorld));
    });
    for (const [m,geos] of batches) {
      const mesh = new THREE.Mesh(geos.length>1 ? mergeGeometries(geos) : geos[0],m);
      mesh.castShadow = m.name==='Harbour_paint';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate=false;
      scene.add(mesh);
    }
  }
  const props=[];
  for (const obj of kit.scene.children) {
    const name=obj.name.slice(4);
    const list=layout.props[name];
    const matrix = new THREE.Matrix4();
    const transforms=list.map(([x,z,a,s])=>matrix.makeRotationY(a).scale(new THREE.Vector3(s,s,s)).setPosition(x,0,z).clone());
    obj.traverse(src=>{
      if (!src.isMesh) return;
      const m=material(src.material);
      const mesh = new THREE.InstancedMesh(src.geometry,m,list.length);
      if (name==='Palm') {
        mesh.material=m.clone();
        mesh.material.side=THREE.DoubleSide;
      }
      mesh.castShadow=name!=='Garden';
      mesh.receiveShadow=true;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      props.push({mesh,list,transforms,name});
    });
  }
  let lastX=Infinity,lastZ=Infinity,lastDetail;
  return {
    setTheme(theme,palette) {
      weather.setTheme(theme,palette);
      const night=theme==='night', golden=theme==='sunset';
      mats.get('glass').emissiveIntensity=night ? 3.65 : golden ? .95 : .04;
      mats.get('glow').emissiveIntensity=night ? 2.7 : golden ? 1.3 : .38;
      mats.get('signs').emissiveIntensity=night ? 2.2 : .38;
    },
    update(player,camera,time,high) {
      weather.update(camera,time);
      const {x,z}=player;
      if (Math.abs(x-lastX)+Math.abs(z-lastZ)<5 && high===lastDetail) return;
      lastX=x; lastZ=z; lastDetail=high;
      for (const {mesh,list,transforms,name} of props) {
        const radius=(name==='Palm' ? 195 : name==='Garden' ? 60 : 112)*(high?1.55:1);
        let n=0;
        for (let i=0;i<list.length;i++) {
          if ((list[i][0]-x)**2+(list[i][1]-z)**2 < radius*radius) mesh.setMatrixAt(n++,transforms[i]);
        }
        mesh.count=n;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  };
}
