import {Ornament,place,pastels,gold,cream,mint,red,rose,TAU,disposeTree} from './festival-art.js';
import {groundAt} from './districts.js';
import {MAP_SCALE,mapPosition} from './map-scale.js';
import * as THREE from 'three';

export const eggs=[[-853,397],[412,626],[-850,478],[-56,-359.1],[403,-370],[-1027,-1203],[-665,41],[-255,-209]]
  .map(([x,z],index)=>({...mapPosition(x,z),index}));
export const raceStart=mapPosition(-765,110);
const gateSpacing=100*MAP_SCALE, laneOffset=11*MAP_SCALE;
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class EggHunt {
  constructor(game) {
    this.game=game;
    const p=new Ornament();
    p.ball(0xffffff,0,1.52,0,1.11,1.56,1.11);
    for(let i=0;i<3;i++)p.ring(i===1?0xffdb86:0xfffbea,0,1.18+i*.32,0,1.1,.074);
    for(let i=0;i<12;i++)p.ball(cream,.905*Math.sin(TAU*i/12),2.29,.905*Math.cos(TAU*i/12),.129);
    this.mesh=p.instances(game.scene,eggs.length,true);
    this.colors=pastels.map(c=>new THREE.Color(c));
  }
  update(t,player) {
    let n=0, distance=Infinity;
    this.nearest=null;
    for(const egg of eggs) {
      const {x,z,index}=egg;
      if(this.game.state.eggMask & (1<<index))continue;
      const d=near(egg,player);
      if(d<distance){distance=d;this.nearest=egg;}
      const wet=index>=6;
      place(this.mesh,n,x,wet?-.47+.25*Math.sin(t*1.8+index):groundAt(x,z)+.09,z,wet?2.25:1,t*.28);
      this.mesh.setColorAt(n++,this.colors[index%5]);
    }
    this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;
    if(n)this.mesh.instanceColor.needsUpdate=true;
  }
  crack(radius) {
    const g=this.game, p=g.player.position;
    this.update(g.time,p);
    if(!this.nearest || near(p,this.nearest)>radius)return false;
    const egg=this.nearest;
    g.state.eggMask|=1<<egg.index;
    g.state.treats+=3;
    g.state.resource=100;
    g.effects.emit(egg,gold,12,3,'treat');
    g.effects.confetti(egg,32);
    for(const direction of g.effects.throws)g.effects.emit(egg,0x71d858,1,1,'cucumber',direction);
    g.audio.chirp();g.saveState();
    this.update(g.time,p);
    g.showToast(`Easter eggs ${8-this.mesh.count} / 8 · +3 golden treats`);
    return true;
  }
  dispose(){disposeTree(this.mesh);}
}

function team(parent,c,z) {
  const p=new Ornament();
  p.box(c,0,.06,0,16,.71,1.8);p.box(gold,0,.43,0,16.1,.14,1.92);
  for(const s of [-1,1])p.box(c,8.64*s,.54,0,2.7,.75,1.43,s*.42);
  p.ball(c,9.6,1.43,0,1.21,.85,.8);p.ball(gold,10.71,1.22,0,.95,.42,.66);
  p.box(red,10.6,.91,0,1.62,.28,1.1);
  for(const s of [-1,1]){
    p.ball(cream,10,1.69,.68*s,.29);p.ball(0x141937,10.13,1.72,.854*s,.15);
    p.drum(gold,9.13,2.42,.49*s,.04,.18,1.1,7,.44);
    for(let i=0;i<8;i++){
      const x=-6.3+i*1.76;
      p.ball(cream,x,.94,.52*s,.31,.51,.29);p.ball(0xb8744b,x+.06,1.52,.52*s,.27);
      p.drum(c,x+.06,1.76,.52*s,.16,.38,.22,9);
      p.ball(gold,x,.08,.92*s,.34,.22,.07);
    }
  }
  const hull=p.mesh(parent,raceStart.x,0,z);
  const paddle=new Ornament();
  paddle.drum(0x743d20,0,-.88,0,.064,.076,2.5,6);
  paddle.box(0xffc35c,0,-2.07,0,.41,.93,.136);
  const oars=paddle.instances(hull,16);
  return {hull,oars};
}

export class DragonRace {
  constructor(game) {
    this.game=game;
    this.root=new THREE.Group();game.scene.add(this.root);
    this.teams=[team(this.root,red,raceStart.z-laneOffset),team(this.root,0x00947e,raceStart.z+laneOffset)];
    this.gates=Array.from({length:9},(_,i)=>({x:raceStart.x+i*gateSpacing,z:raceStart.z}));
    const p=new Ornament();
    for(const side of [-1,1]){
      p.drum(rose,0,.34,side*4,.52,.73,1.22);p.ring(cream,0,.54,side*4,.62,.091);
    }
    p.part(new THREE.TorusGeometry(4,.136,6,32),mint,0,.45,0,0,0,TAU/4);
    this.buoys=p.instances(this.root,this.gates.length,true);
    this.gates.forEach(({x,z},i)=>place(this.buoys,i,x,0,z));
    this.matrix=new THREE.Matrix4();this.wake=new THREE.Vector3();
    this.nextWake=0;this.lastBeat=-1;this.gate=0;this.boostUntil=0;
  }
  update(t,player) {
    const g=this.game;
    const lastGate=this.gates.length-1, finish=this.gates[lastGate].x;
    const swimming=g.state.character==='shark'&&!g.player.userData.mounted;
    if(!this.gate && swimming && near(player,raceStart)<6){
      this.start=t;this.gate=1;this.boostUntil=t+2;g.showToast('Dragon boat race · Swim east');
    }
    if(this.gate && (!swimming || Math.abs(player.z-raceStart.z)>65*MAP_SCALE || t-this.start>65)){
      this.gate=0;this.boostUntil=0;g.showToast('Race ended · Return to the first gate');
    }
    const elapsed=this.gate?t-this.start:t%32;
    let closest=Infinity;
    for(let j=0;j<2;j++){
      const {hull,oars}=this.teams[j];
      const phase=elapsed*TAU*1.5+j*.72;
      hull.position.x=raceStart.x+elapsed*(25+j*.85)*MAP_SCALE;
      hull.position.y=.061*Math.sin(phase);
      const distance=near(hull.position,player);closest=Math.min(closest,distance);
      for(let i=0;i<16;i++){
        const side=i%2?1:-1, stroke=Math.sin(phase);
        this.matrix.makeRotationFromEuler(oars.rotation.set(-side*(.58+.14*Math.cos(phase)),0,stroke*.66));
        this.matrix.setPosition(-6.3+Math.floor(i/2)*1.76,1.21,.84*side);
        oars.setMatrixAt(i,this.matrix);
      }
      oars.rotation.set(0,0,0);oars.instanceMatrix.needsUpdate=true;
      if(distance<115 && t>=this.nextWake)g.effects.emit(this.wake.set(hull.position.x-8,0,hull.position.z),0xf4ffff,7,3,'wake');
    }
    if(t>=this.nextWake)this.nextWake=t+.074;
    if(closest<130 && this.lastBeat!==Math.floor(elapsed*3)){
      this.lastBeat=Math.floor(elapsed*3);g.audio.drum(this.lastBeat%2===0);
    }
    if(this.gate && this.gate<lastGate && near(player,this.gates[this.gate])<6) {
      this.gate++;this.boostUntil=t+2.5;g.audio.chirp();g.showToast('Buoy boost');
    }
    if(this.gate && player.x>=finish){
      const place=1+this.teams.filter(({hull})=>hull.position.x>=finish).length;
      g.showToast(`Finish · ${place} / 3 · ${elapsed.toFixed(1)} s`);
      g.effects.confetti(player,24);this.gate=0;this.boostUntil=0;
    }
    if(this.gate)while(this.gate<lastGate && player.x>this.gates[this.gate].x+6)this.gate++;
  }
  dispose(){disposeTree(this.root);}
}
