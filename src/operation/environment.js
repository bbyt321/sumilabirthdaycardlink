import * as THREE from 'three';
import {Climate,daylight} from './climate.js';

export class Environment {
  climate=new Climate(localStorage);
  nextFlash=0;
  nextLight=0;
  mix=0;
  constructor(g,palettes){
    this.g=g;
    this.palettes=palettes;
    const geometry=new THREE.BufferGeometry();
    const points=new THREE.BufferAttribute(new Float32Array(720*6),3);
    for(let i=0;i<points.count;i+=2){
      const x=Math.random()*24-12,z=Math.random()*24-12,y=Math.random()*15-4;
      points.setXYZ(i,x,y,z);points.setXYZ(i+1,x+.07,y-.45,z);
    }
    geometry.setAttribute('position',points);
    this.rain=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xceeaff,transparent:true,opacity:.43,depthWrite:false}));
    this.rain.visible=false;this.rain.frustumCulled=false;
    g.scene.add(this.rain);
    this.climate.refresh();
  }
  update(dt,force=false){
    const g=this.g,t=g.time,f=g.festivals,op=g.state.operation;
    const choice=g.previewWeather||op.environment;
    if(!g.previewWeather&&t>=(this.checkAt??0)){
      this.checkAt=t+15;this.climate.refresh();
    }
    const type=['fog','rain','storm','clear','cloud'].includes(choice)?choice:this.climate.live;
    g.weather=type;
    const storm=type==='storm',wet=storm||type==='rain';
    this.rain.visible=wet&&!g.buildings?.room;
    if(this.rain.visible){
      const geo=this.rain.geometry,pos=geo.attributes.position;
      const count=Math.floor((storm?720:440)*g.quality.particles)*2;
      geo.setDrawRange(0,count);
      this.rain.position.copy(g.camera.position);
      for(let i=0;i<count;i+=2){
        let y=pos.getY(i)-dt*(storm?21:14);
        if(y< -4)y+=15;
        pos.setY(i,y);pos.setY(i+1,y-.45);
      }
      pos.needsUpdate=true;
    }
    if(storm&&t>=this.nextFlash){
      this.nextFlash=t+7+Math.random()*11;
      this.flashUntil=t+.18;
      g.audio.tone(56,1.5,'triangle',.65,.35);
      g.audio.tone(41,2.3,'sine',.45,.52);
    }
    const flash=storm&&t<this.flashUntil;
    const night=f.night||f.finaleAt!=null;
    this.mix=THREE.MathUtils.damp(this.mix,Number(night),1.15,dt);
    if(!force&&t<this.nextLight&&this.flash===flash)return;
    this.flash=flash;
    this.nextLight=t+(Math.abs(this.mix-Number(night))>.001?.045:.5);
    const [from,to,alpha]=['sunset','day','night'].includes(choice)?[choice,choice,0]:daylight(f.clock.seconds);
    const a=this.palettes[from],b=this.palettes[to],d=this.palettes.night;
    const p={},squall=storm?1:wet?.66:type==='cloud'?.4:0;
    const tone=new THREE.Color(),other=new THREE.Color();
    for(const key of ['sky','fog','sun','water','hemi','bounce']){
      tone.setHex(a[key]).lerp(other.setHex(b[key]),alpha).lerp(other.setHex(d[key]),this.mix);
      if(type==='fog')tone.lerp(other.setHex(0xa7bfce),.58);
      if(squall)tone.lerp(other.setHex(storm?0x394e66:0x97abb9),squall*.74);
      if(flash)tone.lerp(other.setHex(0xeaf3ff),.68);
      p[key]=tone.getHex();
    }
    const mix=(x,y,z)=>THREE.MathUtils.lerp(THREE.MathUtils.lerp(x,y,alpha),z,this.mix);
    const weight=k=>mix(Number(from===k),Number(to===k),Number(k==='night'));
    p.night=weight('night');p.golden=weight('sunset');
    p.direction=a.direction.map((v,i)=>mix(v,b.direction[i],d.direction[i]));
    p.intensity=mix(a.intensity,b.intensity,d.intensity)*(1-squall*.68);
    p.fill=mix(a.fill,b.fill,d.fill)+(flash?2:0);
    p.density=type==='fog'?.00124:.00032+squall*.00014;
    g.world.precipitation(squall,wet?g.quality.wet:0);
    g.applyTheme(p.night>.5?'night':p.golden>.5?'sunset':'day',p);
  }
}
