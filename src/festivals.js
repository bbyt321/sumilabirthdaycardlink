import {calendar,previewTime,FESTIVALS,localInstant,countdownText} from './calendar.js';
import {dress,costume,disposeTree} from './festival-art.js';
import {flatDecor} from './operation/events/flat.js';
import {scheduledShow,showFrame,fireworkCues,harbourFireworks,seasonalSnow,nightInHarbour} from './operation/events/schedule.js';
import {scenery,cakeHeight,island,tree,arch} from './scenery.js';
import {EggHunt,DragonRace,raceStart} from './activities.js';
import {district} from './districts.js';
import {layout} from './layout.js';
import {mapPoint} from './map-scale.js';
import {translate} from './operation/locale.js';
import {GAME_CONFIG} from '../config.js';

const [,centralX,centralZ]=layout.points.travel[0];
const [[moonX,moonZ]]=layout.props.Buoy;
const landmarks={birthday:island,lny:arch,dragonBoat:raceStart,christmas:tree,
  get nye(){const [x,z]=district.landmarks['M+'];return {x,z};},
  midAutumn:{x:moonX,z:moonZ},show:{x:centralX,z:centralZ}};
const views={
  birthday:[island.x,island.z+33],lny:mapPoint([-866,388]),easter:mapPoint([-869,395,-1.7]),
  dragonBoat:mapPoint([-782,110]),christmas:mapPoint([-1189,-1106]),
  midAutumn:mapPoint([-847,231]),nye:mapPoint([-1115,-997]),show:mapPoint([-452,46,2.72])
};
export class Festivals {
  constructor(game){
    this.game=game;
    this.override=null;this.preview='auto';this.twilight=0;
    this.manualEnd=0;this.replayEnd=0;this.signalEnd=0;this.nextConfetti=0;
    this.fireworks=null;this.cues=[];
    this.chimeAt=0;this.lastBeat=-1;this.nextClock=0;this.finaleAt=null;
    this.refresh();
  }
  now(){return localInstant(Date.now())+(this.override??0);}
  setClock(instant=null,preview='auto') {
    if(instant!==null&&!Number.isFinite(instant))return;
    const g=this.game,wasPreview=this.override!==null;
    if(!wasPreview&&instant!==null)g.enterPreview?.();
    if(wasPreview&&instant===null)g.leavePreview?.();
    this.override=instant===null?null:instant-localInstant(Date.now());
    this.preview=preview;this.manualEnd=0;this.replayEnd=0;this.pin=null;
    this.lastBeat=-1;this.signalEnd=0;this.nextConfetti=0;this.onCake=false;
    this.midnightDate=null;
    this.refresh(this.now(),true);
  }
  previewFestival(name) {
    this.setClock(name==='auto'?null:previewTime(name,localInstant(Date.now())),name);
  }
  get celebrating(){return this.finaleAt!==null;}
  get showing(){return this.clock.symphony||this.game.time<this.manualEnd;}
  get zh(){return this.game.state.operation?.language==='zh-Hant';}
  get label(){return translate(FESTIVALS[this.pin||this.active]||'A Symphony of Lights',this.game.state.operation?.language);}
  get cakeAvailable(){return this.active==='birthday'||this.game.state.giftIds.length===GAME_CONFIG.gifts.length;}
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
  refresh(now=this.now(),reset=false){
    const g=this.game,prev=this.clock;
    this.clock=calendar(now);
    const {festival,month,reminder,midnight,year}=this.clock;
    if(reset || !prev || festival!==this.active || month!==prev.month || year!==prev.year){
      this.scene?.dispose();this.hunt?.dispose();this.race?.dispose();
      this.active=festival;this.pin=null;
      g.effects.clearSeason();
      if(festival==='easter' && g.state.eggYear!==year){g.state.eggMask=0;g.state.eggYear=year;}
      this.hunt=festival==='easter'?new EggHunt(g):null;
      this.race=festival==='dragonBoat'?new DragonRace(g):null;
      this.scene=scenery(g,festival,this.race);
      if(!g.buildings?.room)this.hunt?.update(g.time,g.player.position);
      this.defaultItem=festival==='easter'?'bunnyEars':festival==='christmas'?'santaHat':month===1?'winterScarf':'';
      if(this.defaultItem && !g.state.unlocked.includes(this.defaultItem))g.state.unlocked.push(this.defaultItem);
      // A seasonal outfit is temporary. Manual wardrobe choices remain saved underneath.
      this.outfitOverride=festival==='easter'||festival==='christmas'?{dog:true,shark:true}:{};
      for(const who of ['dog','shark'])this.equip(who);
      this.police();this.chimeAt=0;
      if(festival&&festival!==prev?.festival)g.showToast(this.label);
      g.saveState();
    }
    g.cake.visible=this.cakeAvailable;
    this.syncRoom();
    this.syncShow(now);
    this.display();
    if(reminder&&!prev?.reminder)g.showToast(this.zh?'幻彩詠香江即將於維港上演':'A Symphony of Lights starts in one minute');
    if(midnight!==null&&midnight<=0&&midnight>=-2&&this.midnightDate!==this.clock.date){
      this.midnightDate=this.clock.date;
      g.audio.ferryHorns();g.showToast(this.zh?'新年快樂！':'HAPPY NEW YEAR!');
    }
    this.nextClock=Math.floor(now/1000)*1000+1000;
  }
  syncRoom(){
    const room=this.game.buildings?.room;
    const interior=room?.isHome?room.interior:null;
    if(this.interior===interior&&this.flatFestival===this.active)return;
    if(this.interior?.parent)disposeTree(this.flatProps);
    this.interior=interior;this.flatFestival=this.active;
    this.flatProps=interior&&this.active?flatDecor(interior,this.active):null;
  }
  display(){
    const g=this.game;
    this.language=g.state.operation?.language??'en';
    this.signal=g.time<this.signalEnd;
    const moon=this.active==='midAutumn'&&(nightInHarbour(this.clock)||this.night||g.theme==='night');
    g.world.festival({...this.clock,active:this.active,language:this.language,
      festival:this.active==='midAutumn'&&!moon?null:this.active,
      countdownText:countdownText(this.clock.remaining),finale:this.celebrating,signal:this.signal},g.time);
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
    this.night=this.showing||this.celebrating||this.active==='nye'||!!this.fireworks;
    const g=this.game;
    g.effects.snow.visible=seasonalSnow(this.clock,g.state.operation?.snow,g.weather);
  }
  visit(name=this.active){
    const g=this.game, [x,z,yaw]=views[name]||views.show;
    const target=landmarks[name];
    if(name==='dragonBoat'&&g.state.character!=='shark'){
      g.state.character='shark';g.dog.visible=false;g.shark.visible=true;
    }
    g.resetPlayerAtPier([name,x,z,yaw??Math.atan2(x-target.x,z-target.z)]);
    g.cameraPitch=-.035;g.updateCamera(1);g.saveState();
    this.pin=name;
    g.showToast(this.label);
  }
  startShow(){this.manualEnd=this.game.time+600;this.lastBeat=-1;this.lighting();}
  launch(){
    this.replayEnd=this.game.time+12;
    this.syncShow(this.now());
    this.faceHarbour();
  }
  flashSignal(){this.signalEnd=this.game.time+6;this.display();}
  faceHarbour(){
    const g=this.game;
    if(g.buildings?.room)return;
    const p=g.player.position,dx=p.x-harbourFireworks.x,dz=p.z-harbourFireworks.z;
    g.cameraYaw=Math.atan2(dx,dz);
    g.cameraPitch=Math.max(-.26,-Math.atan2(125-p.y,Math.hypot(dx,dz)));
  }
  startFinale(){
    const g=this.game;
    if(this.celebrating||g.state.operation?.card==='collecting')return;
    this.finaleAt=g.time;this.cardOpened=false;this.signalEnd=0;this.replayEnd=0;
    this.police();this.syncShow(this.now());this.display();
    g.audio.birthday();g.showToast(this.zh?'Sumila，生日快樂！':'Happy Birthday, Sumila!');
  }
  dismissLetter(){
    if(!this.celebrating)return;
    this.finaleAt=null;this.cardOpened=false;
    this.police();this.refresh();
  }
  syncShow(now){
    const g=this.game,t=g.time;
    const scheduled=scheduledShow(this.clock,now);
    let show=scheduled;
    if(this.celebrating)show=showFrame('private',this.finaleAt,t-this.finaleAt);
    else if(t<this.replayEnd&&scheduled?.kind!=='newYear')show=showFrame('preview',this.replayEnd-12,t+12-this.replayEnd);
    const previous=this.fireworks;
    this.fireworks=show;
    this.lighting();
    if(!show&&!previous)return;
    this.cues=fireworkCues(show);
    g.effects.showFireworks?.(this.cues,g.quality?.particles??1);
    if(!show)return;
    const same=previous?.kind===show.kind&&previous.start===show.start;
    for(const cue of this.cues){
      const age=cue.age-cue.lift;
      if(age<0||age>.25||same&&age>=show.elapsed-previous.elapsed)continue;
      g.audio.firework();g.radarPing?.('firework',{x:cue.x,z:cue.z});
    }
    if(show.kind==='newYear'&&!g.buildings?.room&&t>=this.nextConfetti){
      g.effects.confetti(g.camera.position,Math.ceil(10*(g.quality?.particles??1)),true);
      this.nextConfetti=t+.15;
    }
  }
  update(dt){
    const g=this.game,t=g.time,p=g.player.position,now=this.now();
    if(now>=this.nextClock||now<this.nextClock-1000)this.refresh(now);
    else this.syncShow(now);
    if(this.language!==(g.state.operation?.language??'en')||this.signal!==(t<this.signalEnd))this.display();
    this.syncRoom();
    const beat=this.showing?(t<this.manualEnd?t+600-this.manualEnd:(now-this.clock.date)/1000-72000)*2:-1;
    if(beat>=0&&Math.floor(beat)!==this.lastBeat)g.audio.showBeat(Math.floor(beat));
    this.lastBeat=Math.floor(beat);
    this.twilight+=(Number(this.celebrating)-this.twilight)*(1-Math.exp(-1.35*dt));
    g.world.show(t,beat,this.twilight);
    if(this.celebrating&&!this.cardOpened&&t-this.finaleAt>=7){
      this.cardOpened=true;g.openCard();
    }
    if(g.buildings?.room)return;
    this.scene.update(t,p);this.hunt?.update(t,p);this.race?.update(t,p);
    if(g.cake.visible)g.cake.userData.animate(t);
    const standing=this.floor(p.x,p.z)!==null&&!g.player.userData.mounted&&g.player.userData.vertical<.06;
    if(standing&&!this.onCake&&!this.celebrating&&!document.body.classList.contains('photo-mode'))g.openLetter();
    this.onCake=standing;
    if(!this.celebrating&&this.active==='birthday'&&t>=this.chimeAt){
      const [x,z]=district.landmarks['Tsim Sha Tsui Clock Tower'];
      if(Math.hypot(p.x-x,p.z-z)<95){g.audio.birthday(true);this.chimeAt=t+38;}
    }
    const ears=g[g.state.character].userData.accessory;
    if(ears?.name==='bunnyEars')ears.rotation.z=.18*Math.sin(t*6.4);
  }
}
