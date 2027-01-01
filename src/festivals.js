import {calendar,previewTime,FESTIVALS} from './calendar.js';
import {dress,costume,pastels} from './festival-art.js';
import {scenery,cakeHeight,island,tree,arch} from './scenery.js';
import {EggHunt,DragonRace,raceStart} from './activities.js';
import {GAME_CONFIG} from '../config.js';

const landmarks={birthday:island,lny:arch,dragonBoat:raceStart,christmas:tree,
  nye:{x:-1117.81,z:-1199.44},midAutumn:{x:-840,z:215},show:{x:-872,z:389}};
const views={
  birthday:[-452,3,0],lny:[-865,390,Math.PI],easter:[-869,395,-1.7],
  dragonBoat:[-782,110,-Math.PI/2],christmas:[-1189,-1106,0],
  midAutumn:[-847,231,-.31],nye:[-1115,-997,0],show:[-452,46,2.72]
};
const fireworks={lny:[0xff1d12,0xffb020],midAutumn:[0xffbf35,0xfff2a3],christmas:[0xff3232,0x29ff75,0xffcc45]};

export class Festivals {
  constructor(game){
    this.game=game;
    this.override=null;this.preview='auto';this.twilight=0;
    this.manualEnd=0;this.replayEnd=0;this.nextBurst=0;this.burstIndex=0;this.nextConfetti=0;
    this.chimeAt=0;this.lastBeat=-1;this.nextClock=0;this.finaleAt=null;
    this.refresh();
  }
  now(){return Date.now()+(this.override??0);}
  setClock(instant=null,preview='auto') {
    this.override=instant===null?null:instant-Date.now();
    this.preview=preview;this.manualEnd=0;this.replayEnd=0;this.pin=null;
    this.refresh();
  }
  previewFestival(name) {
    this.setClock(name==='auto'?null:previewTime(name),name);
  }
  get celebrating(){return this.active==='birthday'||this.finaleAt!==null;}
  get showing(){return this.clock.symphony||this.game.time<this.manualEnd;}
  get label(){return FESTIVALS[this.pin||this.active]||'A Symphony of Lights';}
  get cakeAvailable(){return this.active==='birthday'||this.game.state.giftIds.length===GAME_CONFIG.gifts.length||this.finaleAt!==null;}
  floor(x,z){return this.cakeAvailable?cakeHeight(x,z):null;}
  get target(){
    if(this.hunt?.nearest)return this.hunt.nearest;
    if(this.race)return this.race.gates[this.race.gate];
    if(this.pin)return landmarks[this.pin];
    return landmarks[this.active];
  }
  notify(name,title){
    this.setClock();this.pin=name;
    this.game.showToast(title);
  }
  refresh(){
    const g=this.game,prev=this.clock;
    this.clock=calendar(this.now());
    const {festival,month,reminder,midnight,year}=this.clock;
    if(!prev || festival!==this.active || month!==prev.month || year!==prev.year){
      this.scene?.dispose();this.hunt?.dispose();this.race?.dispose();
      this.active=festival;this.pin=null;
      this.scene=scenery(g,festival);
      g.effects.clearSeason();g.effects.snow.visible=festival==='christmas';
      if(festival==='easter' && g.state.eggYear!==year){g.state.eggMask=0;g.state.eggYear=year;}
      this.hunt=festival==='easter'?new EggHunt(g):null;
      this.race=festival==='dragonBoat'?new DragonRace(g):null;
      this.hunt?.update(g.time,g.player.position);
      this.defaultItem=festival==='easter'?'bunnyEars':festival==='christmas'?'santaHat':month===1?'winterScarf':'';
      if(this.defaultItem && !g.state.unlocked.includes(this.defaultItem))g.state.unlocked.push(this.defaultItem);
      // A seasonal outfit is temporary. Manual wardrobe choices remain saved underneath.
      this.outfitOverride=festival==='easter'||festival==='christmas'?{dog:true,shark:true}:{};
      for(const who of ['dog','shark'])this.equip(who);
      this.police();this.chimeAt=0;
      if(festival)g.showToast(FESTIVALS[festival]);
      g.saveState();
    }
    g.cake.visible=this.cakeAvailable;
    g.world.festival(this.clock,g.time);
    if(reminder&&!prev?.reminder)g.showToast('幻彩詠香江即將於維港上演');
    if(midnight!==null && midnight<=0 && (prev?.midnight>0||(!prev&&midnight>=-2))){
      g.audio.ferryHorns();g.showToast('HAPPY NEW YEAR!');this.burstIndex=0;this.nextBurst=g.time;
    }
    this.nextClock=Math.floor(this.now()/1000)*1000+1000;
    this.lighting();
  }
  equip(who,item){
    const g=this.game;
    if(item!==undefined){
      if(item && item!=='auto'&&!g.state.unlocked.includes(item))return;
      g.state.equipped[who]=item;this.outfitOverride[who]=false;g.saveState();
    }
    const chosen=g.state.equipped[who];
    dress(g[who],who==='dog',this.outfitOverride[who]||chosen==='auto'?this.defaultItem:chosen);
  }
  police(){
    const g=this.game;
    if(this.celebrating)g.state.wanted=0;
    for(const k of g.kappas){
      costume(k,this.celebrating?'birthday':this.active);
      const data=k.userData;
      data.arms.visible=this.celebrating;data.rest.visible=!this.celebrating;
      if(this.celebrating){data.dizzy=data.distracted=0;data.dishWater.visible=true;k.rotation.z=0;}
    }
  }
  lighting(){
    const g=this.game;
    const night=this.showing||this.celebrating||this.active==='nye'||this.active==='midAutumn'||this.active==='christmas'||g.time<this.replayEnd;
    if(night!==this.night){
      this.night=night;
      if(night){this.beforeNight=g.theme;g.applyTheme('night');}
      else if(this.beforeNight){const theme=this.beforeNight;this.beforeNight=null;g.applyTheme(theme);}
    }
  }
  visit(name=this.active){
    const g=this.game, view=views[name]||views.show;
    if(name==='dragonBoat'&&g.state.character!=='shark'){
      g.state.character='shark';g.dog.visible=false;g.shark.visible=true;
    }
    g.resetPlayerAtPier([name,...view]);
    g.cameraPitch=-.035;g.updateCamera(1);g.saveState();
    this.pin=name;
    g.showToast(FESTIVALS[name]||'A Symphony of Lights');
  }
  startShow(){this.manualEnd=this.game.time+600;this.lastBeat=-1;this.lighting();}
  launch(){this.replayEnd=this.game.time+8;this.nextBurst=this.game.time;this.burstIndex=0;this.lighting();}
  startFinale(){
    const g=this.game;
    this.finaleAt=g.time;this.police();this.launch();
    g.audio.birthday();g.showToast('Happy Birthday, Sumila! 🎂✨');
    g.cameraPitch=-.035;
  }
  dismissLetter(){
    const g=this.game;
    this.finaleAt=null;g.state.finale=true;g.cake.visible=this.cakeAvailable;
    this.police();this.lighting();g.showToast('Sandbox Mode · Victoria Harbour');g.saveState();
  }
  update(dt){
    const g=this.game,t=g.time,p=g.player.position,now=this.now();
    if(now>=this.nextClock||now<this.nextClock-1000)this.refresh();
    this.scene.update(t,p);this.hunt?.update(t,p);this.race?.update(t,p);
    if(g.cake.visible)g.cake.userData.animate(t);
    const standing=this.floor(p.x,p.z)!==null&&!g.player.userData.mounted&&g.player.userData.vertical<.06;
    if(standing&&!this.onCake&&this.finaleAt===null&&!document.body.classList.contains('photo-mode'))this.startFinale();
    this.onCake=standing;
    if(this.finaleAt!==null&&t-this.finaleAt>=7)g.openLetter();
    if(this.active==='birthday'&&t>=this.chimeAt&&Math.hypot(p.x+47.61,p.z+397.82)<95){g.audio.birthday(true);this.chimeAt=t+38;}
    const ears=g[g.state.character].userData.accessory;
    if(ears?.name==='bunnyEars')ears.rotation.z=.18*Math.sin(t*6.4);
    const beat=this.showing?(t<this.manualEnd?t+600-this.manualEnd:(now-this.clock.date)/1000-72000)*2:-1;
    if(beat>=0&&Math.floor(beat)!==this.lastBeat){this.lastBeat=Math.floor(beat);g.audio.showBeat(this.lastBeat);}
    this.twilight+=((this.finaleAt!==null?1:0)-this.twilight)*(1-Math.exp(-1.35*dt));
    g.world.show(t,beat,this.twilight);
    const midnight=this.active==='nye'&&this.clock.midnight<=0;
    if(midnight&&t>=this.nextConfetti){g.effects.confetti(g.camera.position,10,true);this.nextConfetti=t+.12;}
    if((midnight||t<this.replayEnd||this.showing&&this.clock.special)&&t>=this.nextBurst){
      const shapes=this.celebrating||g.state.finale&&t<this.replayEnd;
      const index=this.burstIndex++;
      g.effects.firework(g.camera,g.cameraYaw,fireworks[this.active]||pastels,shapes?index%4:-1,(index%3-1)*(shapes?9:14));
      g.audio.firework();this.nextBurst=t+(midnight?.43:shapes?1.45:1.12);
    }
  }
}
