import {createElement, DoorOpen, Hand, ArrowRightLeft, LogOut} from 'lucide';
import {Doors} from './doors.js';
import {Interior} from './interior.js';
import {capacity, take, valuables, venues} from './inventory.js';
import {bindBackpack} from './backpack.js';

const exit={x:0,z:5.85};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class Buildings {
  room=null;
  constructor(game){
    this.game=game;
    this.doors=new Doors(game.scene);
    this.prompt=document.querySelector('#interact-button');
    this.prompt.onclick=()=>this.interact();
    const leave=document.querySelector('#leave-button');
    leave.append(createElement(LogOut));
    leave.onclick=()=>this.leave();
    this.openPack=bindBackpack(game,this);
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

  enter(door){
    const g=this.game;
    this.room=new Interior(door);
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
    if(g.paused||g.player.userData.mounted||g.player.userData.vertical>.1||document.body.classList.contains('photo-mode'))return false;
    if(!this.room){
      const door=this.doors.closest(p);
      if(!door)return false;
      this.enter(door);
    }else if(distance(p,exit)<1.75)this.leave();
    else if(this.atCounter())this.openPack();
    else{
      const slot=this.nearest();
      if(!slot||distance(slot,p)>1.95)return false;
      if(pack.items.length>=capacity){g.showToast('Backpack full · Sell at Exchange');return true;}
      const {door,slots}=this.room;
      if(take(pack,door,slots.indexOf(slot))){
        if(!g.festivals.celebrating)g.state.wanted=Math.min(5,g.state.wanted+(door.type==='bank'?2:1));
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
      const slot=this.nearest();
      if(distance(p,exit)<1.75){label='Exit';icon=LogOut;}
      else if(this.atCounter()){label='Trade';icon=ArrowRightLeft;}
      else if(slot&&distance(slot,p)<=1.95){label=`Take ${valuables[slot.item].name}`;icon=Hand;}
    }else{
      this.doors.update(p);
      const d=this.doors.closest(p);
      if(d&&!g.player.userData.mounted&&g.player.userData.vertical<=.1)label=`Enter ${venues[d.type].name}`;
    }
    if(label!==this.lastPrompt){
      this.lastPrompt=label;this.prompt.hidden=!label;
      this.prompt.replaceChildren(createElement(icon),label);
    }
  }

  drawRoom(){
    const g=this.game,room=this.room,shop=room.door.type==='shop';
    const ctx=g.minimapContext,p=g.player.position;
    const goal=shop?{x:0,z:-.8}:this.nearest()??exit;
    document.querySelector('#objective-text').textContent=venues[room.door.type].name;
    document.querySelector('#mission-count').textContent=shop?`HK$${g.state.pack.cash}`:`${room.slots.filter(s=>s.mesh.visible).length} left`;
    document.querySelector('#objective-distance').textContent=goal===exit?'Exit':shop?'Counter':valuables[goal.item].name;
    document.querySelector('#objective-arrow').style.transform=`rotate(${Math.atan2(goal.x-p.x,p.z-goal.z)+g.cameraYaw}rad)`;
    ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#12292d';ctx.fillRect(0,0,220,220);
    ctx.save();ctx.translate(110,110);ctx.scale(11,11);
    ctx.strokeStyle='#96babb';ctx.lineWidth=.27;ctx.strokeRect(-6,-7,12,14);
    ctx.fillStyle='#395559';
    for(const o of room.obstacles)ctx.fillRect(o.x-o.rx,o.z-o.rz,o.rx*2,o.rz*2);
    ctx.fillStyle='#74f5cc';ctx.fillRect(-1.3,6.4,2.6,.94);
    if(shop)ctx.fillRect(-2.5,-2,5,1.2);
    ctx.fillStyle='#ffca51';
    for(const slot of room.slots)if(slot.mesh.visible){ctx.beginPath();ctx.arc(slot.x,slot.z,.65,0,Math.PI*2);ctx.fill();}
    ctx.translate(p.x,p.z);ctx.rotate(-g.cameraYaw);ctx.fillStyle='white';
    ctx.beginPath();ctx.moveTo(0,-1.28);ctx.lineTo(.87,.8);ctx.lineTo(0,.48);ctx.lineTo(-.87,.8);ctx.closePath();ctx.fill();ctx.restore();
  }
}
