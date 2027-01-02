import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {assets} from './operation/assets.js';
import {names} from './collection.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Ornament} from './festival-art.js';

function backpack(root,dog,socket) {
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
  const mesh=pack.mesh(root,...socket.position);
  mesh.scale.setScalar(socket.scale);
  mesh.name='Backpack';mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// The procedural cars and boats have no wheel. Keep it with the removable gear
// so the bind-pose copy used in the flat only contains the animal.
function steeringWheel(pack) {
  const wheel=new Ornament();
  wheel.ring(0x213340,0,0,0,.142,.014,true);
  wheel.box(0x647680,0,0,0,.278,.023,.016);
  wheel.box(0x647680,0,-.073,0,.022,.13,.016);
  wheel.ball(0x243647,0,0,0,.044,.044,.023);
  const mesh=wheel.mesh(pack);
  mesh.name='SteeringWheel';
  mesh.position.set(0,.052,.260).sub(pack.position).divide(pack.scale);
  mesh.scale.setScalar(1/pack.scale.x);
  mesh.rotation.x=.74;
  mesh.visible=false;
  return mesh;
}

// Shade fine fibres at grazing angles. The lighting follows the animated normals
// and the current sky instead of leaving the white coat self-lit at night.
function cloth(m){
  const fleece=m.name==='Fleece';
  m.emissive.set(0);
  if(fleece)m.normalScale.multiplyScalar(1.65);
  m.roughness=fleece?.66:.86;
  if(m.map)m.map.anisotropy=2;
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
      #ifdef USE_MAP
        float nap=clamp((sampledDiffuseColor.g-.893)*2.,-.23,.18);
        outgoingLight*=1.+nap*.43;
      #endif
      outgoingLight+=edge*edge*(.24*reflectedLight.indirectDiffuse+.052*diffuseColor.rgb);
      #include <opaque_fragment>
    `);
  };
}

function prepare({scene}, name, binding) {
  const rigBones = {}, bones = {};
  const model=new THREE.Group();
  model.name=name;
  model.add(scene);
  scene.scale.setScalar(binding.scale);
  scene.rotation.y=binding.yaw;
  scene.traverse(obj=>{
    if (obj.isBone) {
      obj.userData.bind=obj.quaternion.clone();
      rigBones[obj.name]=obj;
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
  for(const [role,joint] of Object.entries(binding.bones)){
    if(!rigBones[joint])throw new Error(`${name} rig is missing ${joint} (${role})`);
    bones[role]=rigBones[joint];
  }
  const dog=binding===assets.player.samoyed;
  const pack=backpack(bones.Root,dog,binding.backpack);
  model.userData.phase=0;
  // Keep live Object3D references out of Three's JSON copy of userData.
  Object.defineProperties(model.userData,{
    bones:{value:bones},
    wheel:{value:dog ? steeringWheel(pack) : null},
    accessory:{value:null,writable:true},
  });
  return model;
}

export async function loadCompanions(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {samoyed,shark}=assets.player;
  const [dogModel,sharkModel]=await Promise.all([loader.loadAsync(samoyed.url),loader.loadAsync(shark.url)]);
  return [prepare(dogModel,names.dog,samoyed),prepare(sharkModel,names.shark,shark)];
}

const euler=new THREE.Euler();
const delta=new THREE.Quaternion();
function pose(bone,x=0,y=0,z=0){
  delta.setFromEuler(euler.set(x,y,z));
  bone.quaternion.copy(bone.userData.bind).multiply(delta);
}

const sides=['L','R'];

function dogLegs(bones,t,move,sea,airborne,ride){
  for(const side of sides){
    const front='Front'+side, rear='Rear'+side;
    const sign=side==='L' ? -1 : 1;
    const step=sign*Math.sin(t), lift=sign*Math.cos(t);
    if(ride){
      const scooter=ride===assets.rides.scooter;
      pose(bones[front],scooter ? .08 : -.18,0,sign*.075);
      pose(bones[front+'Elbow'],scooter ? -.64 : -.60);
      pose(bones[front+'Paw'],.98);
      pose(bones[rear],-1.04,0,sign*.19);
      pose(bones[rear+'Hock'],1.25);
      pose(bones[rear+'Paw'],.54);
    }else if(airborne){
      pose(bones[front],-.85+.09*step);
      pose(bones[front+'Elbow'],.52);
      pose(bones[front+'Paw'],.69);
      pose(bones[rear],.77-.12*step);
      pose(bones[rear+'Hock'],-.39);
      pose(bones[rear+'Paw'],.14);
    }else if(sea){
      const reach=.49+.37*move;
      pose(bones[front],-.52+step*reach,0,sign*.18);
      pose(bones[front+'Elbow'],.22+.86*Math.max(0,lift));
      pose(bones[front+'Paw'],.42*lift-.14);
      pose(bones[rear],.73-step*reach*.57);
      pose(bones[rear+'Hock'],-.48+.36*lift);
      pose(bones[rear+'Paw'],.34-.3*lift);
    }else{
      const swing=.57*move*step;
      const foreLift=Math.max(0,-lift)*move, hindLift=Math.max(0,lift)*move;
      pose(bones[front],swing-.23*foreLift);
      pose(bones[front+'Elbow'],.52*foreLift);
      pose(bones[front+'Paw'],-swing+.36*foreLift);
      pose(bones[rear],-swing+.22*hindLift);
      pose(bones[rear+'Hock'],-.69*hindLift);
      pose(bones[rear+'Paw'],swing+.33*hindLift);
    }
  }
}

function animateDog(model,sea,move,time,airborne,action,ride){
  const {bones,phase:t,accessory,wheel}=model.userData;
  const bark=ride ? 0 : Math.max(0,action-.61);
  const wag=time*(ride ? 4 : 7);
  dogLegs(bones,t,move,sea,airborne,ride);
  wheel.visible=!!ride && ride!==assets.rides.scooter;
  if(accessory){
    const sockets=assets.player.samoyed.accessories;
    const socket=sockets[accessory.name] ?? sockets.hat;
    accessory.position.fromArray(socket.position);
    accessory.scale.setScalar(socket.scale);
  }
  let neck=.035*Math.sin(t*.5)-bark*.72;
  let look=.13*Math.sin(time*1.84)*(1-move);
  if(ride){
    // Rotate around the haunches, keeping the muzzle level and front paws up.
    model.rotation.x=-.99;
    model.position.y+=.107*ride.scale;
    model.position.z+=.453*ride.scale;
    neck+=.94;
    if(ride===assets.rides.taxi)look-=.48;
  }else if(sea){
    // The player origin is .213 m below the harbour surface. Sink the chest.
    model.position.y=-.187+.012*Math.sin(2*t);
    model.rotation.x=-.105;
    model.rotation.z=.059*Math.cos(t);
  }else{
    model.position.y=.003+.016*move*Math.cos(t)**2;
    model.rotation.x=airborne ? -.12 : 0;
    model.rotation.z=.023*move*Math.cos(t);
  }
  pose(bones.Head,neck,look,.044*Math.cos(time*1.7));
  pose(bones.Jaw,.034+.027*Math.sin(time*6)+bark*.90);
  pose(bones.Tail,ride ? .97 : .058*Math.sin(t),.28*Math.sin(wag),.08*Math.cos(wag));
  pose(bones.TailTip,.055*Math.sin(wag-.75),.24*Math.sin(wag-.93));
}

function animateShark(model,sea,move,airborne,action,ride){
  const {bones,phase:t}=model.userData;
  const wave=Math.sin(t), beat=Math.cos(t);
  const slap=Math.max(0,action-.7);
  if(ride){
    // Rest the belly on the seat and curl the fluke up around the seat back.
    model.position.y+=.102*ride.scale;
    model.position.z+=.034*ride.scale;
    model.rotation.set(-.31+.025*wave,ride===assets.rides.taxi ? -.34 : 0,.095*beat);
    pose(bones.Spine,.47,.12*wave);
    pose(bones.Tail,.69,.77+.18*beat);
    pose(bones.Fluke,.57,.32*Math.sin(t-.9));
    pose(bones.FinL,.32,0,.26);
    pose(bones.FinR,.32,0,-.26);
  }else if(sea){
    const stroke=.16+.24*move;
    model.position.y=.009*Math.sin(t*.5);
    model.rotation.set(airborne ? -.26 : .031*Math.sin(t*.57),0,.046*Math.sin(t*.5));
    pose(bones.Spine,0,stroke*.52*wave);
    pose(bones.Tail,0,stroke*Math.sin(t-.84)+slap*1.15);
    pose(bones.Fluke,0,stroke*1.28*Math.sin(t-1.73));
    pose(bones.FinL,.08*beat,0,-.145*Math.sin(t*.57));
    pose(bones.FinR,.08*beat,0,.145*Math.sin(t*.57));
  }else{
    // Both unequal fluke tips touch down at this pitch. Flex through the spine
    // for the push-off, leaving the outer scale entirely to the swap effect.
    const hop=airborne ? 0 : move*Math.max(0,wave);
    const lean=airborne ? .24 : .085*move*beat;
    model.position.set(0,.459+.134*hop,.18);
    model.rotation.set(-1.367+lean,0,.046*Math.sin(t*.5));
    pose(bones.Spine,-lean,.075*wave);
    pose(bones.Tail,0,.11*Math.sin(t-.84)+slap*1.18);
    pose(bones.Fluke,0,.13*Math.sin(t-1.73)-slap*.52);
    const flap=.22+.26*hop+.05*beat;
    pose(bones.FinL,.22*beat,flap,.16);
    pose(bones.FinR,-.22*beat,-flap,-.16);
  }
}

export function animateCompanion(model,dog,sea,move,dt,time,airborne,action=0,mounted=null){
  const {rides}=assets;
  const vehicle=mounted?.userData;
  const ride=vehicle ? (vehicle.isBoat ? rides.boat : rides[vehicle.type]) ?? rides.car : null;
  const data=model.userData;
  data.phase+=dt*(dog ? 5+move*12 : 3.2+move*6.5);
  model.rotation.set(0,0,0);
  model.position.set(0,0,0);
  if(ride)model.position.fromArray(ride.seat);
  // Keep the fitted size out of the local transforms copied by Home.
  const scene=model.children[0];
  scene.matrixAutoUpdate=!ride;
  scene.updateMatrix();
  if(ride)scene.matrix.scale(deltaScale.setScalar(ride.scale));
  if(dog)animateDog(model,sea,move,time,airborne,action,ride);
  else animateShark(model,sea,move,airborne,action,ride);
}

const deltaScale=new THREE.Vector3();
