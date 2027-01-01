import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import dogUrl from '../assets/models/pomeranian.glb?url';
import sharkUrl from '../assets/models/blahaj.glb?url';
import {names} from './collection.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Ornament} from './festival-art.js';

function backpack(root,dog) {
  const pack=new Ornament();
  const navy=0x153844,canvas=0x168d8b,leather=0xcf6532,brass=0xffcb62;
  const pouch=(color,x,y,z,w,h,d,r)=>pack.part(new RoundedBoxGeometry(w,h,d,2,r),color,x,y,z);
  // Two saddlebags leave space for the curled tail and dorsal fin.
  for(const side of [-1,1]){
    const x=side*.122;
    pouch(navy,x,0,0,.093,.134,.15,.025);
    pouch(canvas,x,.019,.003,.096,.106,.154,.022);
    pouch(leather,x,.052,0,.101,.047,.157,.016);
    pouch(navy,x,-.003,-.074,.064,.069,.025,.009);
    pack.box(brass,x,.012,-.089,.044,.019,.007);
    pack.box(leather,x+side*.05,.01,0,.01,.088,.028);
    pack.box(brass,x+side*.056,-.013,0,.008,.023,.036);
    pack.box(navy,side*.084,.062,0,.028,.104,.126,side*.47);
  }
  if(dog){
    pouch(canvas,0,.116,0,.18,.056,.13,.02);
    for(const x of [-.056,.056]) pack.box(leather,x,.145,0,.021,.012,.13);
  }
  const mesh=pack.mesh(root,0,dog?.239:.203,dog?-.069:.096);
  mesh.name='Backpack';mesh.castShadow=mesh.receiveShadow=true;
}

// Shade fine fibres at grazing angles. The lighting follows the animated normals
// and the current sky instead of leaving the white coat self-lit at night.
function cloth(m){
  const fleece=m.name==='Fleece';
  m.emissive.set(0);
  if(fleece)m.normalScale.multiplyScalar(1.65);
  m.roughness=fleece?.66:.86;
  m.map.anisotropy=2;
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
      float nap=clamp((sampledDiffuseColor.g-.893)*2.,-.23,.18);
      outgoingLight*=1.+nap*.43;
      outgoingLight+=edge*edge*(.24*reflectedLight.indirectDiffuse+.052*diffuseColor.rgb);
      #include <opaque_fragment>
    `);
  };
}

function prepare({scene}, name) {
  const bones = {};
  scene.name=name;
  scene.traverse(obj=>{
    if (obj.isBone) {
      obj.userData.bind=obj.quaternion.clone();
      bones[obj.name]=obj;
    }
    if (!obj.isMesh) return;
    obj.castShadow=true;
    obj.receiveShadow=true;
    const m=obj.material;
    if(m.name==='Plume'){
      m.side=THREE.DoubleSide;
      m.transparent=false;
      m.depthWrite=true;
      m.alphaTest=.41;
      obj.castShadow=false;
    }
    if(['Coat','Plume','Fleece'].includes(m.name))cloth(m);
    if(m.name.startsWith('Gloss')){
      m.roughness=.12;
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          outgoingLight+=vec3(.046,.077,.105)*smoothstep(.08,.55,ray.y);
          #include <opaque_fragment>
        `);
      };
    }
    if(m.name.startsWith('Detail'))m.side=THREE.DoubleSide;
  });
  scene.userData.bones=bones;
  backpack(bones.Root,name===names.dog);
  scene.userData.phase=0;
  return scene;
}

export async function loadCompanions(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [dog,shark]=await Promise.all([loader.loadAsync(dogUrl),loader.loadAsync(sharkUrl)]);
  return [prepare(dog,names.dog),prepare(shark,names.shark)];
}

const euler=new THREE.Euler();
const delta=new THREE.Quaternion();
function pose(bone,x=0,y=0,z=0){
  delta.setFromEuler(euler.set(x,y,z));
  bone.quaternion.copy(bone.userData.bind).multiply(delta);
}

const limbs=['FrontL','RearR','RearL','FrontR'];
export function animateCompanion(model,dog,sea,move,dt,time,airborne,action){
  const data=model.userData, bones=data.bones;
  data.phase+=dt*(dog?5+move*12:3.2+move*6.5);
  const t=data.phase;
  const kick=Math.max(0,action-(dog?.61:.7));
  if(dog){
    const stride=airborne?.08:sea?.77:move*.66;
    for(let i=0;i<4;i++){
      const step=Math.sin(t+(i<2?0:Math.PI));
      pose(bones[limbs[i]],step*stride+(airborne?(i===0||i===3?-.65:.63):0));
      pose(bones[limbs[i]+'Paw'],Math.max(0,Math.cos(t)*(i<2?1:-1))*stride*.76);
    }
    pose(bones.Head,.035*Math.sin(t*.5)-kick*.65,.13*Math.sin(time*1.84)*(1-move),Math.cos(time*1.7)*.052);
    pose(bones.Jaw,.05+.04*Math.sin(time*6)+kick*.88);
    pose(bones.Tail,.05*Math.sin(t),.31*Math.sin(time*7),.12*Math.cos(time*7));
    model.position.y=.004+.014*move*Math.abs(Math.cos(t))+.002*Math.sin(time*3.5);
    model.rotation.x=sea?-.11:0;
    model.rotation.z=.026*move*Math.cos(t);
  }else{
    const stroke=(sea?.17:.065)+.19*move;
    pose(bones.Spine,0,stroke*.52*Math.sin(t));
    pose(bones.Tail,0,stroke*Math.sin(t-.84)+kick*.87);
    pose(bones.Fluke,0,stroke*1.28*Math.sin(t-1.73));
    pose(bones.FinL,.08*Math.cos(t),0,-.145*Math.sin(t*.57));
    pose(bones.FinR,.08*Math.cos(t),0,.145*Math.sin(t*.57));
    model.position.y=sea?.009*Math.sin(t*.5):-.008+Math.abs(Math.sin(t))*.13*move;
    model.rotation.z=.048*Math.sin(t*.5);
    model.rotation.x=airborne?-.26:sea?.032*Math.sin(t*.57):-.08*move*Math.sin(t);
  }
}
