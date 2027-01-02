import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {calendar,hkt,peaks,localInstant,DAY,previewTime,FESTIVALS} from '../src/calendar.js';
import {displayMessage,facadeShow,screenProgram} from '../src/illumination.js';
import {scheduledShow,fireworkCues,showFrame,harbourFireworks} from '../src/operation/events/schedule.js';
import {harbourSparks} from '../src/operation/events/fireworks.js';

// Supply the offline data and asset imports normally handled by the browser.
const hooks=registerHooks({
  load(url,context,next){
    if(url.endsWith('?url'))return {format:'module',shortCircuit:true,source:`export default ${JSON.stringify(url)}`};
    if(url.endsWith('layout.json'))return {format:'module',shortCircuit:true,source:`export default ${readFileSync(new URL(url))}`};
    return next(url,context);
  }
});
const {Festivals}=await import('../src/festivals.js');
const {indexMap,isWater}=await import('../src/districts.js');
const {island}=await import('../src/scenery.js');
hooks.deregister();
const ctx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},strokeRect(){},clearRect(){},fillText(){},
  save(){},restore(){},beginPath(){},closePath(){},ellipse(){},arc(){},stroke(){},fill(){},translate(){},
  scale(){},rotate(){},lineTo(){},moveTo(){},bezierCurveTo(){},quadraticCurveTo(){}};
globalThis.Path2D=class {constructor(data){assert.match(data,/^M/);}};
globalThis.document={createElement:()=>({getContext:()=>ctx}),body:{classList:{contains:()=>false}}};
globalThis.Image=class {async decode(){}};
const fetchMap=globalThis.fetch;
globalThis.fetch=async()=>new Response(readFileSync(new URL('../public/hk-map.json',import.meta.url)));
await indexMap();
globalThis.fetch=fetchMap;

function fixture(t){
  let now=+new Date(2027,9,31,12);
  t.mock.method(Date,'now',()=>now);
  const messages=[],events=[];
  const rig=()=>{
    const model=new THREE.Group();
    model.userData.bones={Root:model,Head:model};
    return model;
  };
  const kappa=new THREE.Group();
  kappa.userData={arms:{},rest:{},dishWater:{}};
  const g={time:0,scene:new THREE.Scene(),player:rig(),dog:rig(),shark:rig(),boats:[rig(),rig()],kappas:[kappa],
    camera:rig(),cake:rig(),buildings:{room:null},quality:{particles:.6},weather:'clear',
    state:{operation:{language:'en',snow:true,card:'collecting'},wanted:2,character:'dog',giftIds:[],unlocked:[],equipped:{dog:'auto',shark:'auto'}},
    audio:{birthday(){},showBeat(){},drum(){},ferryHorns(){events.push('horns');},firework(){events.push('burst');}},
    world:{festival(state){messages.push(state);},show(){}},
    effects:{clearSeason(){},snow:{},emit(){},confetti(){},showFireworks(cues){g.sparks=cues;}},
    enterPreview(){events.push('enter');},leavePreview(){events.push('leave');},
    openCard(){events.push('card');},openLetter(){events.push('letter');},
    radarPing(type,position){assert.equal(type,'firework');assert(isWater(position.x,position.z));events.push('ping');},
    showToast(){},saveState(){}};
  g.player.position.set(-872,0,389);g.player.userData.vertical=0;g.cake.userData.animate=()=>{};
  const f=g.festivals=new Festivals(g);
  function advance(seconds){now+=Math.round(seconds*1000);g.time+=seconds;f.update(seconds);}
  return {f,g,messages,events,advance};
}

test('neighbouring screens rotate on the clock and cache the artwork between changes',()=>{
  const lights=facadeShow(new THREE.Scene(),{});
  const ordinary=(second,hour=11,language='en')=>({...calendar(hkt(2027,6,22,hour,32,second)),language});
  for(const language of ['en','zh-Hant'])for(const hour of [11,21]){
    const order=['junk','clock','ferry',hour===11?'sea':'lights'];
    for(const [index,theme] of order.entries()){
      const now=ordinary(index*15,hour,language);
      const {primary,secondary,zh,event}=screenProgram(now);
      assert.equal(displayMessage(now),null);assert(!event);
      assert.equal(zh,language==='zh-Hant');assert.equal(primary.theme,theme);
      assert.equal(secondary.theme,order[(index+1)%4]);
      if(theme==='clock')assert.equal(primary.title,`${hour}:32`);
      const version=lights.texture.version;
      lights.message(now);lights.message(ordinary(index*15+14,hour,language));
      assert.equal(lights.texture.version,version+1);
    }
  }
  assert.equal(screenProgram(ordinary(15,3)).primary.title,'03:32');
  assert.equal(screenProgram(ordinary(15,11,'zh-Hant')).primary.detail,'維多利亞港');
});

test('countdowns, the rooftop signal and the finale take over both channels in both languages',()=>{
  const lights=facadeShow(new THREE.Scene(),{});
  for(const language of ['en','zh-Hant']){
    const birthday={...calendar(hkt(2027,1,12,10,42,26)),language};
    const yearEnd={...calendar(hkt(2027,12,31,23,59,50)),language};
    for(const [state,title] of [[birthday,'03:13:17:34'],[yearEnd,'10'],[{...yearEnd,signal:true},'SUMILA'],
      [{...yearEnd,signal:true,finale:true},language==='en'?'HAPPY BIRTHDAY SUMILA':'Sumila 生日快樂']]){
      const {primary,secondary,event}=screenProgram(state);
      assert.equal(primary.title,title);assert(event);assert.deepEqual(primary,secondary);
      lights.message(state);
    }
    lights.message({...calendar(hkt(2028,1,1)),language});
  }
});

test('preview switches use normalized local time, bracket state once and clear the display on return',t=>{
  const {f,g,events,messages,advance}=fixture(t);
  assert.equal(f.now(),localInstant(Date.now()));
  f.setClock(hkt(2027,1,15,23,59,59));
  assert.equal(displayMessage(messages.at(-1)).title,'00:00:00:01');
  advance(1);
  assert.equal(f.active,'birthday');assert.equal(f.celebrating,false);assert.equal(g.state.wanted,2);
  f.setClock(hkt(2027,12,27));
  assert.equal(displayMessage(messages.at(-1)).title,'05:00:00:00');
  f.setClock();
  assert.deepEqual(events,['enter','leave']);assert.equal(f.override,null);
  assert.equal(displayMessage(messages.at(-1)),null);assert.equal(f.target,undefined);
});

test('10 to 1 rolls directly into one synchronized New Year show indoors',t=>{
  const {f,g,messages,events,advance}=fixture(t);
  g.buildings.room={};
  f.setClock(hkt(2027,12,31,23,59,49));
  assert.equal(displayMessage(messages.at(-1)).title,'00:00:00:11');
  for(let i=10;i>0;i--){advance(1);assert.equal(displayMessage(messages.at(-1)).title,String(i));}
  advance(1);f.refresh();
  assert.equal(f.fireworks.kind,'newYear');assert.equal(g.sparks[0].x,harbourFireworks.x);
  assert.equal(displayMessage(messages.at(-1)).title,'HAPPY NEW YEAR!');
  advance(.85);f.refresh();
  assert.deepEqual(events,['enter','horns','burst','ping']);
  advance(38);assert.equal(f.fireworks,null);assert.deepEqual(g.sparks,[]);
  advance(7200);assert.equal(f.active,null);assert.equal(f.night,false);
});

test('Cake Island opens the old letter. The private celebration opens one card per run and restores current LEDs',t=>{
  const {f,g,messages,events,advance}=fixture(t);
  f.setClock(hkt(2027,1,16,13));g.player.position.set(island.x,0,island.z);
  g.buildings.room={};advance(1);assert(!events.includes('letter'));
  g.buildings.room=null;advance(1);advance(1);
  assert.deepEqual(events,['enter','letter']);assert.equal(g.state.operation.card,'collecting');
  f.startFinale();assert.equal(f.celebrating,false);
  f.setClock(hkt(2027,12,30,12));f.flashSignal();
  assert.equal(displayMessage(messages.at(-1)).title,'SUMILA');advance(6);
  assert.equal(displayMessage(messages.at(-1)).title,'01:11:59:54');
  for(const card of ['pending','framed']){
    g.state.operation.card=card;f.startFinale();f.startFinale();
    assert(f.celebrating&&f.night&&g.kappas[0].userData.arms.visible);
    const {title,detail}=displayMessage(messages.at(-1));
    assert.equal(f.fireworks.kind,'private');assert.equal(`${title} ${detail}`,'HAPPY BIRTHDAY SUMILA — 16/1!');
    advance(6);const before=events.length;advance(1);advance(.1);
    assert.deepEqual(events.slice(before),['card']);
    f.dismissLetter();assert(!f.celebrating&&!f.night);assert.equal(f.fireworks,null);
    assert.equal(displayMessage(messages.at(-1)).theme,'nye');
  }
});

test('all seasons create disposable scenery, reuse one texture and respect language and weather changes',t=>{
  const {g,f,messages,advance}=fixture(t);
  const lights=facadeShow(new THREE.Scene(),{});
  assert.equal(lights.texture,lights.uniforms.festivalMap.value);
  const props={birthday:'Birthday arches',easter:'Pastel buoys',dragonBoat:'Kappa paddlers',midAutumn:'Floating lanterns',
    lny:'Gold ingots',christmas:'Waterfront Christmas trees'};
  for(const name of Object.keys(FESTIVALS)){
    f.setClock(previewTime(name,hkt(2027,1,1)),name);advance(.1);
    assert.equal(f.active,name);
    if(props[name])assert(g.scene.getObjectByName(props[name]),name);
    if(name==='nye')assert(g.boats.every(b=>b.children.length===1));
    const en=displayMessage(messages.at(-1));
    lights.message(messages.at(-1));
    g.state.operation.language='zh-Hant';advance(.1);
    const zh=displayMessage(messages.at(-1));
    if(en.timer){assert.equal(zh.title,en.title);assert.notEqual(zh.detail,en.detail);}
    else assert.notEqual(zh.title,en.title);
    lights.message(messages.at(-1),g.time);assert.equal(lights.uniforms.festivalMode.value,4);
    const version=lights.texture.version;lights.message(messages.at(-1),g.time);
    assert.equal(lights.texture.version,version);
    g.state.operation.language='en';
    if(name==='christmas'){
      assert(g.effects.snow.visible);g.weather='storm';advance(.01);assert(!g.effects.snow.visible);
      g.weather='clear';g.state.operation.snow=false;advance(.01);assert(!g.effects.snow.visible);
    }
    f.setClock(hkt(2027,10,31,12));lights.message(messages.at(-1),g.time);
    assert.equal(lights.uniforms.festivalMode.value,0);assert.equal(lights.uniforms.festivalWarm.value,0);
    assert(g.boats.every(b=>!b.children.length));assert.equal(g.scene.children.length,1);
    assert(!f.active&&!f.hunt&&!f.race&&!f.fireworks&&!g.effects.snow.visible);
  }
});

test('birthday and lunar shows run on peak nights, NYE cycles from 20:00 and midnight is bounded',()=>{
  const show=now=>scheduledShow(calendar(now),now)?.kind;
  const {birthday,lny,nye}=peaks(2027),night=19*3600000;
  assert.equal(show(birthday+night-1),undefined);assert.equal(show(birthday+night),'birthday');
  assert.equal(show(birthday+night+DAY),undefined);
  for(let i=0;i<3;i++)assert.equal(show(lny+i*DAY+night),'lny');
  assert.equal(show(lny+3*DAY+night),undefined);
  const begin=nye+20*3600000;
  assert.equal(show(begin-1),undefined);assert.equal(show(begin),'newYearReplay');
  assert.equal(show(begin+35000),undefined);assert.equal(show(begin+600000),'newYearReplay');
  assert.equal(show(nye+DAY-1),undefined);assert.equal(show(nye+DAY),'newYear');
  assert.equal(show(nye+DAY+38000),undefined);
});

test('flat displays follow the festival indoors without accumulating props or triggering the race',t=>{
  const {g,f,advance}=fixture(t);
  const interior=new THREE.Group();new THREE.Scene().add(interior);
  g.buildings.room={isHome:true,interior};
  g.player.position.set(-765,0,110);g.state.character='shark';
  for(const name of Object.keys(FESTIVALS)){
    f.previewFestival(name);advance(.2);
    assert.equal(interior.children.length,1);assert.equal(interior.children[0].name,`Flat ${name}`);
    assert(interior.children[0].children.length>0);
    if(f.race)assert.equal(f.race.gate,0);
  }
  f.setClock();assert.equal(interior.children.length,0);
});

test('fireworks stay on the same water pads at every quality and fit the fixed draw buffer',()=>{
  const sparks=harbourSparks(new THREE.Scene(),{});
  const geo=sparks.points.geometry;
  const cues=fireworkCues(showFrame('newYear',0,5.1));
  assert(cues.every(c=>isWater(c.x,c.z)&&c.y>100));
  sparks.update(cues,1);
  const count=geo.drawRange.count;
  const first=geo.attributes.position.array.slice(0,count*3);
  assert(first.every(Number.isFinite));assert(count>0&&count<=geo.attributes.position.count);
  sparks.update(cues,.25);assert(geo.drawRange.count<count);
  sparks.update(cues,1);assert.deepEqual(geo.attributes.position.array.slice(0,count*3),first);
  sparks.update([]);assert(!sparks.points.visible);
});
