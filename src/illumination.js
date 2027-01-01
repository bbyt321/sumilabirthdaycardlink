import * as THREE from 'three';
import {GAME_CONFIG} from '../config.js';
import {canvasMap} from './festival-art.js';

export function facadeShow(scene,landmarks) {
  const map=canvasMap(1024,256), ctx=map.image.getContext('2d');
  const mode={value:0},pulse={value:0},warm={value:0},scroll={value:0};
  const roofs=['Two International Finance Centre','Bank of China Tower','The Center','New Wing',
    'International Commerce Centre','M+','Hong Kong Cultural Centre'].map(key=>landmarks[key]);
  const geometry=new THREE.CylinderGeometry(24,.8,1120,7,1,true).translate(0,560,0);
  const beams=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
    blending:THREE.AdditiveBlending,transparent:true,opacity:.36,side:THREE.DoubleSide,depthWrite:false,
    fog:false,toneMapped:false,forceSinglePass:true
  }),roofs.length);
  beams.visible=false;beams.frustumCulled=false;scene.add(beams);
  const colors=[0x3dffae,0xfd4293,0xffd466,0x40dfff,0x6d7dff,0x45ffa5,0xf755a0].map(v=>new THREE.Color(v));
  const matrix=new THREE.Matrix4(),euler=new THREE.Euler();
  let previous='',start=0;
  return {
    uniforms:{festivalMap:{value:map},festivalMode:mode,festivalPulse:pulse,festivalWarm:warm,festivalScroll:scroll},
    message(state,time){
      const {festival,midnight,countdown}=state;
      let text='',marquee=false;
      warm.value=festival==='lny'?1:0;
      if(festival==='nye'){
        text=midnight<=0?'HAPPY NEW YEAR!':midnight<=10?`${midnight}${midnight===1?'!':'...'}`:
          `${String(Math.floor(midnight/60)).padStart(2,'0')}:${String(midnight%60).padStart(2,'0')}`;
      }else if(festival==='christmas')text='🎅  ❄  🦌  ❄  🎅';
      else if(festival==='birthday'||countdown){
        const lines=festival==='birthday'?[...GAME_CONFIG.marquee]:[];
        if(countdown)lines.unshift(`SUMILA BIRTHDAY IN ${countdown} DAYS!`);
        text=lines[Math.floor(time/9)%lines.length];marquee=true;
      }
      if(previous===text)return;
      previous=text;start=time;scroll.value=0;
      mode.value=!text?0:festival==='christmas'?3:marquee?1:2;
      if(!text)return;
      const bg=ctx.createLinearGradient(0,0,1024,256);
      bg.addColorStop(0,mode.value===3?'#941328':'#201457');bg.addColorStop(1,mode.value===3?'#005943':'#b41160');
      ctx.fillStyle=bg;ctx.fillRect(0,0,1024,256);ctx.fillStyle='#ffd46a';
      for(let i=0;i<64;i++){ctx.fillRect(i*16,12,7,7);ctx.fillRect(i*16,237,7,7);}
      ctx.font=`900 ${marquee?86:162}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#fff6cd';ctx.shadowColor='#ff9860';ctx.shadowBlur=9;
      ctx.fillText(text,512,133,946);ctx.shadowBlur=0;
      map.needsUpdate=true;
    },
    update(time,beat){
      if(mode.value===1)scroll.value=((time-start)/9)%1;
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
      beams.instanceMatrix.needsUpdate=beams.instanceColor.needsUpdate=true;
    }
  };
}
