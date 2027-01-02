import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import * as THREE from 'three';
import {FollowCamera,views} from '../src/camera.js';
import {operationSave,ids} from '../src/operation/progress.js';
import {layout} from '../src/layout.js';
import {mapPosition,scaleDistrict} from '../src/map-scale.js';
import {stations,exit,windowZ,words} from '../src/operation/home/layout.js';
import {viewpoint} from '../src/operation/home/skyline.js';
import {harbourSparks} from '../src/operation/events/fireworks.js';
import {fireworkCues,showFrame} from '../src/operation/events/schedule.js';
import {calendar,hkt,FESTIVALS} from '../src/calendar.js';

const hooks=registerHooks({load(url,context,next){
  if(url.endsWith('/package.json'))return {shortCircuit:true,format:'module',source:'export const version="test";'};
  if(url.endsWith('/layout.json'))return {shortCircuit:true,format:'module',source:`export default ${readFileSync(new URL(url))}`};
  return next(url,context);
}});
const {HomeFlat}=await import('../src/operation/home.js');
const {photoMode}=await import('../src/panel.js');
const {district}=await import('../src/districts.js');
hooks.deregister();
Object.assign(district,scaleDistrict(JSON.parse(readFileSync(new URL('../public/hk-map.json',import.meta.url)))));

const gradient=()=>({addColorStop(){}});
const ctx={canvas:{width:220,height:220},createLinearGradient:gradient,createRadialGradient:gradient,
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},setTransform(){},
  save(){},restore(){},translate(){},rotate(){},scale(){},fillRect(){},strokeRect(){},roundRect(){},
  arc(){},ellipse(){},clip(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},bezierCurveTo(){},
  fill(){},stroke(){},fillText(){},drawImage(){}};
const element=()=>({style:{},getContext:()=>ctx,setAttribute(){},appendChild(){},replaceChildren(){},
  addEventListener(){},removeEventListener(){},prepend(){},remove(){},click(){this.clicked=true;}});

function model(){
  const root=new THREE.Group(),bone=new THREE.Bone();
  bone.name='Root';bone.userData.bind=bone.quaternion.clone();
  const mesh=new THREE.SkinnedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  mesh.bind(new THREE.Skeleton([bone]));
  root.add(mesh,bone);
  root.userData.bones={Root:bone};
  root.userData.self=root;
  return root;
}

function fixture(t){
  const controls=new Map(),classes=new Set();
  const get=id=>{
    if(!controls.has(id))controls.set(id,element());
    return controls.get(id);
  };
  globalThis.Image=class {};
  globalThis.Path2D=class {};
  globalThis.document={createElement:element,createElementNS:element,querySelector:get,getElementById:get,
    body:{classList:{contains:k=>classes.has(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)}},
    addEventListener(){},removeEventListener(){}};
  const op=operationSave({}),history=[];
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x347ac4);
  const g={time:0,scene,player:new THREE.Group(),dog:model(),shark:model(),combat:{health:18},
    minimapContext:ctx,state:{operation:op,character:'dog',wanted:3,resource:42},weather:'clear',
    world:{displayTexture:new THREE.Texture()},effects:{fireworks:harbourSparks(scene,{})},
    festivals:{clock:calendar(hkt(2027,10,31,11)),active:null,showing:false,finaleAt:null},
    audio:{birthday:short=>history.push(short?'bells':'full')},cameraYaw:.38,cameraPitch:.12,
    markers:[],input:{reset(){}},updateCamera(){},saveState(){history.push('save');},showToast(){},
    openFragments(){history.push('fragments');},openCard(){history.push('card');},
    toggleModal(id,open){this.paused=open;},switchCharacter(){this.state.character='shark';}};
  g.player.add(g.dog,g.shark);g.player.position.set(0,.003,3.8);
  const room=new HomeFlat(g,{id:12150,...mapPosition(567,-549)});
  g.buildings={room};room.scene.add(g.player);room.update({},0);
  t.after(()=>{
    if(room.interior.parent)room.dispose();
    delete globalThis.Image;delete globalThis.document;delete globalThis.Path2D;
  });
  function approach(id){
    const station=stations.find(s=>s.id===id);
    g.player.position.set(station.x,.003,station.z);
    assert.equal(room.station()?.id,id);
    room.drawRoom();
  }
  return {g,room,op,history,get,approach};
}

test('spawn, exit, all six stations and the balcony share a walkable route',t=>{
  const {room,g,approach}=fixture(t);
  assert.equal(g.state.wanted,0);
  assert.equal(room.prompt(),'');assert.equal(room.interact(),false);
  assert(room.clear(0,3.8));assert(room.clear(exit.x,exit.z));
  assert(!room.clear(3,windowZ));assert(!room.clear(0,-6.4));
  const eye=new THREE.Vector3(0,1.5,8);
  assert(room.stopCamera(g.player.position,eye));assert(eye.z<6.33);
  const reachable=new Set(['0,19']),queue=[[0,19]];
  for(const [x,z] of queue){
    for(const [a,b] of [[x+1,z],[x-1,z],[x,z-1],[x,z+1]]){
      const key=`${a},${b}`;
      if(reachable.has(key)||!room.clear(a/5,b/5))continue;
      reachable.add(key);queue.push([a,b]);
    }
  }
  for(const {id,x,z} of [...stations,exit]){
    assert(reachable.has(`${Math.round(x*5)},${Math.round(z*5)}`),id);
    assert(room.clear(x,z),id);
    if(id==='exit')continue;
    approach(id);
    const english=room.prompt();assert(english);
    g.state.operation.language='zh-Hant';room.refresh();
    assert.match(room.prompt(),/[\u3400-\u9fff]/);assert.notEqual(room.prompt(),english);
    g.state.operation.language='en';room.refresh();
  }
});

test('the entrance stays behind the camera after swapping at spawn in every view',t=>{
  const {room,g}=fixture(t);
  g.cameraYaw=0;
  g.camera=new THREE.PerspectiveCamera(66,860/395,.055,5600);
  for(const [name,view] of Object.entries(views)){
    g.state.cameraView=name;
    g.cameraDistance=view.distance;
    const follow=new FollowCamera();
    for(const character of ['dog','shark','dog']){
      g.dog.visible=character==='dog';g.shark.visible=!g.dog.visible;
      g.state.character=character;room.refresh();
      follow.update(g,1,room.stopCamera);
      assert(g.camera.position.z < 6.09,`${name} / ${character} clips the door`);
      assert(g.camera.position.distanceTo(g.player.position)>1.5);
    }
  }
});

test('the balcony faces the scaled Central stop from the outdoor door',()=>{
  const door=mapPosition(567,-549);
  const view=viewpoint(door);
  assert.deepEqual({x:view.x,z:view.z},door);
  assert.deepEqual(viewpoint({}),view);
  const [,x,z]=layout.points.travel[0];
  const central=new THREE.Vector3(x-view.x,0,z-view.z).normalize();
  const forward=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),view.yaw);
  assert(forward.distanceTo(central)<1e-9);
});

test('stations update the HUD, save flags, audio, scope and roommate without consuming fragments',t=>{
  const {g,room,op,history,approach,get}=fixture(t);
  approach('desk');assert(room.interact());assert.equal(history.at(-1),'fragments');
  approach('speaker');room.interact();assert(op.speaker);assert(!history.includes('bells'));
  op.fragments=[...ids];op.card='pending';room.refresh();assert(!history.includes('bells'));
  op.card='framed';room.refresh();assert.equal(history.at(-1),'bells');
  room.interact();assert(!op.speaker);g.audio.muted=true;room.interact();
  assert.equal(history.filter(k=>k==='bells').length,1);
  approach('desk');assert.equal(room.prompt(),words.en.readCard);room.interact();assert.equal(history.at(-1),'card');
  approach('bed');room.interact();assert(op.home);assert.equal(g.combat.health,100);assert.equal(g.state.resource,100);
  room.interact();assert(!op.home);assert.equal(history.at(-1),'save');
  approach('scope');room.interact();assert(g.photoZoom>1);assert.equal(g.cameraYaw,0);
  photoMode(g,false);room.update({},1);assert.equal(g.cameraYaw,.38);assert.equal(g.cameraPitch,.12);
  approach('lounge');assert(room.interact());assert.equal(room.roommate.dog,false);
  approach('mirror');room.interact();assert(g.paused);assert(get('[data-panel=wardrobe]').clicked);
  room.swap.onclick();assert(!g.paused);assert.equal(room.roommate.dog,true);
  assert.equal(g.dog.parent,g.player);assert.equal(g.shark.parent,g.player);
  assert.deepEqual(op.fragments,ids);
});

test('season changes, midnight fireworks, weather and repeated visits preserve shared resources',t=>{
  const {g,room,op}=fixture(t);
  const shared=[g.world.displayTexture,g.effects.fireworks.points.geometry,g.effects.fireworks.points.material];
  for(const model of [g.shark,g.dog]){
    const mesh=model.children[0];shared.push(mesh.material,mesh.geometry,mesh.skeleton);
  }
  for(const asset of shared)t.mock.method(asset,'dispose',()=>assert.fail('disposed a borrowed resource'));
  for(const active of Object.keys(FESTIVALS)){
    g.festivals.active=active;g.festivals.clock.festival=active;room.update({},2);
    assert(room.decorations.root.children.length>0,active);
  }
  g.festivals.active='christmas';g.festivals.clock.festival='christmas';room.update({},3);
  assert.equal(room.vista.drops.material.uniforms.snow.value,1);
  g.weather='storm';g.environment={flash:true};room.update({},4);
  assert(room.vista.glass.panes.visible);assert.equal(room.vista.drops.material.uniforms.snow.value,0);
  assert.equal(room.vista.uniforms.flash.value,1);
  g.festivals.clock=calendar(hkt(2028,1,1,0,0,2));g.festivals.active='nye';
  g.effects.fireworks.update(fireworkCues(showFrame('newYear',0,2)));room.update({},5);
  assert(room.vista.sparks.visible);assert.equal(room.vista.sparks.geometry,g.effects.fireworks.points.geometry);
  assert.equal(room.vista.uniforms.led.value,g.world.displayTexture);
  g.weather='fog';g.festivals.clock=calendar(hkt(2028,10,31));g.festivals.active=null;room.update({},6);
  assert(!room.vista.drops.visible);assert.equal(room.decorations.root.children.length,0);
  const rig=room.roommate.rig;
  assert.notEqual(rig.bones.Root,g.shark.userData.bones.Root);
  assert.equal(rig.root.children[0].skeleton.bones[0],rig.bones.Root);
  assert.equal(rig.root.children[0].geometry,g.shark.children[0].geometry);
  g.state.character='shark';room.refresh();op.language='zh-Hant';room.refresh();room.dispose();
  assert.equal(g.effects.fireworks.points.parent,g.scene);
  const next=new HomeFlat(g,room.door);next.update({},7);next.dispose();
});
