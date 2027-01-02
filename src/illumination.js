import * as THREE from 'three';
import {countdownText} from './calendar.js';
import {canvasMap} from './festival-art.js';
import {paintScreens,screenSize} from './screen-art.js';

export function displayMessage(state) {
  const zh=state.language==='zh-Hant';
  const festival=state.active===undefined?state.festival:state.active;
  if(state.finale)return {theme:'birthday',title:zh?'Sumila 生日快樂':'HAPPY BIRTHDAY SUMILA',detail:'— 16/1!'};
  if(state.signal)return {theme:'birthday',title:'SUMILA',detail:zh?'生日快樂！':'HAPPY BIRTHDAY!'};
  if(festival==='birthday')return {theme:'birthday',title:zh?'Sumila 生日快樂！':'HAPPY BIRTHDAY SUMILA!'};
  if(festival==='nye') {
    if(state.midnight<=0)return {theme:'nye',title:zh?'新年快樂！':'HAPPY NEW YEAR!',detail:String(state.year)};
    return {theme:'nye',title:state.midnight<=10?String(state.midnight):state.countdownText??countdownText(state.midnight),
      detail:zh?'跨年倒數':'NEW YEAR COUNTDOWN',timer:true};
  }
  if(festival==='lny')return {theme:festival,title:zh?'恭喜發財':'KUNG HEI FAT CHOI',detail:zh?'新年快樂':'HAPPY LUNAR NEW YEAR'};
  if(festival==='easter')return {theme:festival,title:zh?'復活節快樂！':'HAPPY EASTER!'};
  if(festival==='dragonBoat')return {theme:festival,title:zh?'端午節':'DRAGON BOAT FESTIVAL',animated:true};
  if(festival==='midAutumn')return {theme:festival,title:zh?'中秋節快樂！':'HAPPY MID-AUTUMN!',animated:true};
  if(festival==='christmas')return {theme:festival,title:zh?'聖誕快樂！':'MERRY CHRISTMAS!',animated:true};
  const remaining=state.remaining??state.countdown*86400;
  if(remaining>0) {
    const birthday=state.month===1||state.countdown>0;
    const detail=birthday?(zh?'Sumila 生日倒數':'SUMILA’S BIRTHDAY COUNTDOWN'):(zh?'跨年倒數':'NEW YEAR COUNTDOWN');
    return {theme:birthday?'birthday':'nye',title:state.countdownText??countdownText(remaining),detail,timer:true};
  }
  return null;
}

// The same local wall seconds drive radar, date previews and the entire playlist.
// Offset neighbouring banks by one slot on ordinary days. Events take both slots.
export function screenProgram(state) {
  const event=displayMessage(state);
  const zh=state.language==='zh-Hant';
  if(event)return {primary:event,secondary:event,zh,event:true};
  const seconds=state.seconds??0;
  const night=seconds<6*3600||seconds>=19*3600;
  const two=n=>String(Math.floor(n)).padStart(2,'0');
  const shows=[
    {theme:'junk',title:zh?'香港':'HONG KONG'},
    {theme:'clock',title:`${two(seconds/3600)}:${two(seconds/60%60)}`,detail:zh?'維多利亞港':'VICTORIA HARBOUR'},
    {theme:'ferry',title:zh?'天星小輪':'STAR FERRY'},
    night?{theme:'lights',title:zh?'幻彩維港':'CITY LIGHTS'}:{theme:'sea',title:zh?'維港海風':'SEA BREEZE'}
  ];
  const slot=Math.floor(seconds/15)%shows.length;
  return {primary:shows[slot],secondary:shows[(slot+1)%shows.length],zh,event:false};
}

export function facadeShow(scene,landmarks) {
  const map=canvasMap(...screenSize), ctx=map.image.getContext('2d');
  map.anisotropy=4;
  const mode={value:0},pulse={value:0},warm={value:0};
  const roofs=['Two International Finance Centre','Bank of China Tower','The Center','New Wing',
    'International Commerce Centre','M+','Hong Kong Cultural Centre'].map(key=>landmarks[key]).filter(Boolean);
  const geometry=new THREE.CylinderGeometry(24,.8,1120,7,1,true).translate(0,560,0);
  const beams=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
    blending:THREE.AdditiveBlending,transparent:true,opacity:.36,side:THREE.DoubleSide,depthWrite:false,
    fog:false,toneMapped:false,forceSinglePass:true
  }),roofs.length);
  beams.visible=false;beams.frustumCulled=false;scene.add(beams);
  const colors=[0x3dffae,0xfd4293,0xffd466,0x40dfff,0x6d7dff,0x45ffa5,0xf755a0].map(v=>new THREE.Color(v));
  const matrix=new THREE.Matrix4(),euler=new THREE.Euler();
  let previous='';

  return {
    texture:map,
    uniforms:{festivalMap:{value:map},festivalMode:mode,festivalPulse:pulse,festivalWarm:warm},
    message(state){
      const program=screenProgram(state);
      const festival=state.active===undefined?state.festival:state.active;
      warm.value=festival==='lny'?1:festival==='nye'?.62:0;
      const key=JSON.stringify(program);
      if(previous===key)return;
      mode.value=program.event?4:0;
      paintScreens(ctx,program);
      previous=key;
      map.needsUpdate=true;
    },
    update(time,beat){
      beams.visible=beat>=0;
      pulse.value=beams.visible?.4+.6*Math.pow(1-beat%1,2):0;
      if(!beams.visible)return;
      beams.material.opacity=.19+pulse.value*.31;
      for(let i=0;i<roofs.length;i++){
        const [x,z,y]=roofs[i];
        const tilt=z<0?1:-1;
        matrix.makeRotationFromEuler(euler.set(tilt*(.92+.32*Math.sin(.39*beat+i)),0,Math.cos(beat*.51+i*1.31)*.94));
        beams.setMatrixAt(i,matrix.setPosition(x,y,z));
        beams.setColorAt(i,colors[(i+Math.floor(beat/4))%colors.length]);
      }
      beams.instanceMatrix.needsUpdate=true;
      if(beams.instanceColor)beams.instanceColor.needsUpdate=true;
    }
  };
}
