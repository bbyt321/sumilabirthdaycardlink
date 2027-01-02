import {createElement, DoorOpen, Hand, ArrowRightLeft, LogOut} from 'lucide';
import {Doors} from './doors.js';
import {Interior} from './interior.js';
import {capacity, take, valuables, venues} from './inventory.js';
import {bindBackpack} from './backpack.js';
import {HomeFlat} from './operation/home.js';
import anchors from '../planning/operation-16-1/anchors.json' with { type: 'json' };
import * as THREE from 'three';
import {canvasMap} from './festival-art.js';

const exit={x:0,z:5.85};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class Buildings {
  room=null;
  constructor(game){
    this.game=game;
    this.doors=new Doors(game.scene);
    this.prompt=document.querySelector('#interact-button');
    this.prompt.onpointerdown=e=>{
      this.holdPress=!!game.quests?.prompt()?.hold;
      this.prompt.setPointerCapture(e.pointerId);game.holdInteraction=true;
    };
    for(const ev of ['pointercancel','pointerup','lostpointercapture']){
      this.prompt.addEventListener(ev,()=>{game.holdInteraction=false;});
    }
    this.prompt.onclick=e=>{
      // The label may already point to the next action when a long press ends.
      if(e.detail===0||!this.holdPress)this.interact();
      this.holdPress=false;
    };
    const leave=document.querySelector('#leave-button');
    leave.append(createElement(LogOut));
    leave.onclick=()=>this.leave();
    this.openPack=bindBackpack(game,this);
    this.homeDoor=this.doors.get(anchors.home.tower);
    const d=this.homeDoor;
    const texture=canvasMap(160,160,c=>{
      c.fillStyle='#124250';c.beginPath();c.arc(80,80,73,0,Math.PI*2);c.fill();
      c.lineWidth=7;c.strokeStyle='#80ffdc';c.stroke();c.strokeStyle='#fffbea';c.lineCap='round';c.lineJoin='round';
      c.beginPath();c.moveTo(35,76);c.lineTo(80,35);c.lineTo(125,76);c.moveTo(45,70);c.lineTo(45,118);c.lineTo(70,118);
      c.lineTo(70,89);c.lineTo(90,89);c.lineTo(90,118);c.lineTo(115,118);c.lineTo(115,70);c.stroke();
    });
    this.homeMarker=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,toneMapped:false,depthWrite:false}));
    this.homeMarker.position.set(d.x+d.nx,d.y+4,d.z+d.nz);game.scene.add(this.homeMarker);
    this.doors.localize(game.t);
    this.doors.update(game.player.position);
  }

  travel(d){
    const g=this.game, wanted=g.state.wanted;
    g.resetPlayerAtPier([venues[d.type].name,d.x+2.25*d.nx,d.z+2.25*d.nz,d.yaw]);
    g.state.wanted=wanted;
    g.cameraPitch=-.085;
    g.updateCamera(1);
    this.update();
    g.toggleModal('travel-menu',false);
    g.saveState();
  }

  enterHome(){
    const g=this.game;
    if(this.room?.isHome)return;
    this.leave();
    g.quests?.cancel();g.pursuit.clear();
    if(g.player.userData.mounted)g.tryRide();
    this.enter(this.homeDoor,true);
    g.canvas.animate([{opacity:0},{opacity:1}],{duration:440,easing:'ease-out'});
    g.saveState();
  }

  enter(door,home=false){
    const g=this.game;
    this.room=home?new HomeFlat(g,door):new Interior(door,g.t);
    for(const model of g.combat.models)model.visible=false;
    this.room.scene.add(g.player,g.contact);
    document.body.classList.add('indoors');
    this.place(0,.003,3.8,0);
    g.toastElement.classList.remove('show');
  }

  leave(){
    if(!this.room)return;
    const g=this.game,d=this.room.door;
    g.scene.add(g.player,g.contact);
    this.room.dispose();this.room=null;
    document.body.classList.remove('indoors');
    this.place(d.x+1.55*d.nx,d.y+.003,d.z+1.55*d.nz,d.yaw+Math.PI);
    g.lastObjective=null;
    g.updateSun();
  }

  place(x,y,z,yaw){
    const g=this.game;
    g.player.position.set(x,y,z);g.contact.position.set(x,y+.006,z);
    g.player.rotation.y=yaw+Math.PI;
    g.cameraYaw=yaw;g.cameraPitch=.12;
    g.input.reset();g.velocity.setScalar(0);
    g.player.userData.vertical=g.player.userData.verticalVelocity=g.player.userData.jumpCount=0;
    g.updateCamera(1);g.hudTime=0;g.renderer.shadowMap.needsUpdate=true;
    this.update();
  }

  atCounter(){
    const p=this.game.player.position;
    return this.room?.door.type==='shop' && Math.abs(p.x)<2.75 && p.z>-.8 && p.z<1.3;
  }

  nearest(){
    const p=this.game.player.position;
    let best=null;
    for(const slot of this.room.slots){
      if(slot.mesh.visible && (!best || distance(p,slot)<distance(p,best)))best=slot;
    }
    return best;
  }

  interact(){
    const g=this.game,p=g.player.position,pack=g.state.pack;
    if(g.paused||g.bustedUntil||document.body.classList.contains('photo-mode'))return false;
    if(g.quests?.interact())return true;
    if(g.player.userData.mounted||g.player.userData.vertical>.1)return false;
    if(!this.room){
      const door=this.doors.closest(p);
      if(!door)return false;
      if(door===this.homeDoor)this.enterHome();else this.enter(door);
    }else if(distance(p,exit)<1.75)this.leave();
    else if(this.room.isHome)return this.room.interact();
    else if(this.atCounter())this.openPack();
    else{
      const slot=this.nearest();
      if(!slot||distance(slot,p)>1.95)return false;
      if(pack.items.length>=capacity){g.showToast('Backpack full · Sell at Exchange');return true;}
      const {door,slots}=this.room;
      if(take(pack,door,slots.indexOf(slot))){
        if(!g.festivals.celebrating)g.raiseWanted(door.type==='bank'?2:1);
        g.saveState();g.audio.chirp();
        g.showToast(`${valuables[slot.item].name} · ${pack.items.length} / ${capacity}`);
        this.update();g.hudTime=0;
      }
    }
    return true;
  }

  update(){
    const g=this.game,p=g.player.position;
    let label='',icon=DoorOpen;
    if(this.room){
      this.room.update(g.state.pack,g.time);
      const slot=this.room.isHome?null:this.nearest();
      if(distance(p,exit)<1.75){label='Exit';icon=LogOut;}
      else if(this.room.isHome){label=this.room.prompt();icon=Hand;}
      else if(this.atCounter()){label='Trade';icon=ArrowRightLeft;}
      else if(slot&&distance(slot,p)<=1.95){label=`Take ${valuables[slot.item].name}`;icon=Hand;}
    }else{
      this.doors.update(p);
      const d=this.doors.closest(p);
      if(d&&!g.player.userData.mounted&&g.player.userData.vertical<=.1)label=d===this.homeDoor?'Enter Home':`Enter ${venues[d.type].name}`;
      const meters=distance(p,this.homeDoor);
      this.homeMarker.visible=meters<220;
      this.homeMarker.scale.setScalar(Math.max(1.25,meters*.075));
    }
    const quest=g.quests?.prompt();
    if(quest?.label){label=quest.label;icon=Hand;}
    const progress=Math.round(100*(quest?.progress||0));
    if(progress!==this.progress){this.progress=progress;this.prompt.style.setProperty('--progress',progress+'%');}
    if(label!==this.lastPrompt){
      this.lastPrompt=label;this.prompt.hidden=!label;
      this.prompt.replaceChildren(createElement(icon),label);
    }
  }

  drawRoom(){
    const g=this.game,room=this.room,shop=room.door.type==='shop';
    if(room.isHome)return room.drawRoom();
    const ctx=g.minimapContext,p=g.player.position;
    const quest=g.quests.objective();
    const goal=quest?.target??(shop?{x:0,z:-.8}:this.nearest()??exit);
    document.querySelector('#objective-text').textContent=quest?.label??venues[room.door.type].name;
    document.querySelector('#mission-count').textContent=quest?quest.progress||'':shop?`HK$${g.state.pack.cash}`:`${room.slots.filter(s=>s.mesh.visible).length} left`;
    document.querySelector('#objective-distance').textContent=quest?`${distance(p,goal).toFixed(1)} m`:goal===exit?'Exit':shop?'Counter':valuables[goal.item].name;
    document.querySelector('#objective-arrow').style.transform=`rotate(${Math.atan2(goal.x-p.x,p.z-goal.z)+g.cameraYaw}rad)`;
    ctx.save();ctx.setTransform(ctx.canvas.width/220,0,0,ctx.canvas.height/220,0,0);ctx.fillStyle='#12292d';ctx.fillRect(0,0,220,220);
    ctx.translate(110,110);ctx.scale(11,11);
    ctx.strokeStyle='#96babb';ctx.lineWidth=.27;ctx.strokeRect(-6,-7,12,14);
    ctx.fillStyle='#395559';
    for(const o of room.obstacles)ctx.fillRect(o.x-o.rx,o.z-o.rz,o.rx*2,o.rz*2);
    ctx.fillStyle='#74f5cc';ctx.fillRect(-1.3,6.4,2.6,.94);
    if(shop)ctx.fillRect(-2.5,-2,5,1.2);
    ctx.fillStyle='#ffca51';
    for(const slot of room.slots)if(slot.mesh.visible){ctx.beginPath();ctx.arc(slot.x,slot.z,.65,0,Math.PI*2);ctx.fill();}
    if(quest){ctx.lineWidth=.26;ctx.strokeStyle='#ffda72';ctx.beginPath();ctx.arc(goal.x,goal.z,1,0,Math.PI*2);ctx.stroke();}
    ctx.translate(p.x,p.z);ctx.rotate(-g.cameraYaw);ctx.fillStyle='white';
    ctx.beginPath();ctx.moveTo(0,-1.28);ctx.lineTo(.87,.8);ctx.lineTo(0,.48);ctx.lineTo(-.87,.8);ctx.closePath();ctx.fill();ctx.restore();
  }
}
