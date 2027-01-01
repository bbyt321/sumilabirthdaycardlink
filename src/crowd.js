import * as THREE from 'three';
import {groundAt,passable,isWater,layout} from './harbour.js';
import {Ornament,place,cream,gold,red,mint} from './festival-art.js';
import {weapons,owns} from './inventory.js';

const styles=[
  [0xf3bd90,0x261e2a,0xf3ebe3,0x244268], [0xb97552,0x281c20,0xe36f4a,0x1e3143],
  [0xffcaad,0x4b2722,0x48bfad,0xc5a581], [0xd99969,0x24202d,0x4077ac,0x3c2c3e]
];
const maxVisible=42;
const walkable=(x,z)=>!isWater(x,z,-.5)&&passable(x,z,0,'car');
const pose=new THREE.Object3D();

function walker(style,scene) {
  const [skin,hair,shirt,trousers]=styles[style];
  const body=new Ornament(),arm=new Ornament(),leg=new Ornament();
  body.drum(shirt,0,1.17,0,.215,.168,.535,10);
  body.ball(shirt,0,1.401,0,.222,.086,.166);
  body.drum(skin,0,1.5,0,.073,.082,.17);
  body.ball(skin,0,1.67,.015,.123,.164,.133);
  body.ball(hair,0,1.755,-.018,.139,.108,.152);
  body.ball(hair,0,1.684,-.068,.128,.144,.089);
  body.ball(skin,0,1.655,.14,.021,.025,.022);
  body.box(0x913f37,0,1.603,.139,.052,.009,.009);
  for(const s of [-1,1]){
    body.ball(skin,.121*s,1.66,0,.023,.042,.019);
    body.ball(hair,.05*s,1.684,.137,.012,.014,.009);
    body.box(hair,.05*s,1.711,.134,.039,.006,.009,.08*s);
  }
  if(style===0){
    body.box(0x993654,0,1.26,.205,.047,.391,.034);
    body.box(0x61422e,-.245,1.185,-.046,.087,.39,.3);
    body.box(0x61422e,0,1.21,.198,.039,.68,.028,-.63);
  } else if(style===1){
    body.ball(hair,0,1.87,-.07,.086,.088,.081);
    body.ball(0x373d59,0,1.23,-.197,.19,.258,.098);
    for(const s of [-1,1])body.box(0x373d59,s*.144,1.28,.139,.034,.39,.046);
  } else if(style===2){
    body.ball(hair,0,1.54,-.106,.146,.247,.092);body.drum(trousers,0,.85,0,.164,.262,.339);
    body.ball(gold,0,1.385,.204,.029);
  } else {
    body.ball(cream,0,1.79,0,.145,.092,.157);body.ball(cream,0,1.755,.152,.119,.013,.105);
    body.box(cream,0,1.225,.2,.209,.045,.025);
  }
  arm.drum(shirt,0,-.126,0,.076,.065,.265);arm.ball(shirt,0,0,0,.078);
  arm.drum(skin,0,-.401,.026,.056,.043,.31,8,0,-.17);
  arm.ball(skin,0,-.578,.054,.049,.081,.055);
  leg.drum(trousers,0,-.164,0,.094,.082,.451);
  leg.drum(trousers,0,-.598,0,.08,.058,.458,9,0,.046);
  leg.ball(style%2?cream:0x272437,0,-.827,.038,.081,.061,.153);
  const pieces=[body.instances(scene,maxVisible),arm.instances(scene,maxVisible*2),leg.instances(scene,maxVisible*2)];
  for(const mesh of pieces){mesh.castShadow=true;mesh.receiveShadow=true;}
  return pieces;
}

export class Crowd {
  constructor(scene) {
    this.people=[];this.models=styles.map((_,i)=>walker(i,scene));
    this.counts=new Uint8Array(styles.length);
    const positions=[[-869,384],[-865,385],[-878,388],[-882,392],[-857,392],[-878,381],[-867,399]];
    for(const [,x,z] of layout.points.travel)for(let i=0;i<20;i++){
      const a=i*2.4;positions.push([x+Math.cos(a)*(4+i*2),z+Math.sin(a)*(4+i*2)]);
    }
    for(const [x,z,angle] of layout.props.Lantern) {
      if(Math.abs(x)>2100||Math.abs(z)>1800)continue;
      for(const side of [1,-1]){
        const u=x+side*3.2*Math.sin(angle),v=z+side*3.2*Math.cos(angle);
        if(walkable(u,v)){positions.push([u,v]);break;}
      }
    }
    for(const [x,z] of positions){
      if(!walkable(x,z))continue;
      const i=this.people.length;
      this.people.push({x,z,position:new THREE.Vector3(x,groundAt(x,z),z),style:i%4,scale:.89+.03*(i%6),
        angle:2.39*i,phase:i,next:0,hp:100,panic:0,returnAt:0,civilian:true});
    }
    this.visible=[];
  }
  update(dt,t,p) {
    const visible=this.visible;visible.length=0;this.counts.fill(0);
    for(const person of this.people){
      const {position:q,style,scale}=person;
      if(Math.abs(q.x-p.x)>72||Math.abs(q.z-p.z)>72||visible.length>=maxVisible)continue;
      if(person.returnAt>t)continue;
      if(!person.hp){person.hp=100;q.set(person.x,groundAt(person.x,person.z),person.z);}
      visible.push(person);
      const panic=person.panic>t;
      if(t>person.next){
        person.next=t+2.5+style*.45;
        person.angle=Math.hypot(q.x-person.x,q.z-person.z)>9?Math.atan2(person.x-q.x,person.z-q.z):person.angle+.69;
      }
      if(panic||Math.hypot(q.x-p.x,q.z-p.z)<1.4)person.angle=Math.atan2(q.x-p.x,q.z-p.z);
      const speed=panic?3.9:.82+style*.12, a=person.angle;
      const x=q.x+Math.sin(a)*speed*dt,z=q.z+Math.cos(a)*speed*dt;
      if(walkable(x,z))q.set(x,groundAt(x,z),z);else person.angle+=2.16;
      person.phase+=dt*(panic?10:5+style*.36);
      const [body,arms,legs]=this.models[style],i=this.counts[style]++;
      const y=q.y+.032*Math.abs(Math.cos(person.phase));
      place(body,i,q.x,y,q.z,scale,a);
      const stride=Math.sin(person.phase)*(panic?.71:.38);
      pose.scale.setScalar(scale);
      for(let j=0;j<2;j++){
        const side=j*2-1,dx=side*Math.cos(a)*scale,dz=-side*Math.sin(a)*scale;
        pose.position.set(q.x+.226*dx,y+1.38*scale,q.z+.226*dz);
        pose.rotation.set(stride*side,a,.062*side,'YXZ');pose.updateMatrix();arms.setMatrixAt(i*2+j,pose.matrix);
        pose.position.set(q.x+.092*dx,y+.892*scale,q.z+.092*dz);
        pose.rotation.set(-stride*side,a,0,'YXZ');pose.updateMatrix();legs.setMatrixAt(i*2+j,pose.matrix);
      }
    }
    for(let i=0;i<this.models.length;i++)for(const [part,mesh] of this.models[i].entries()){
      mesh.count=this.counts[i]*(part?2:1);mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=mesh.visible;
    }
  }
}

export function weaponModel(index,parent){
  const p=new Ornament();
  p.drum(0x202e41,0,0,0,.031,.028,.135,8,.1);
  if(index===2){
    p.drum(mint,0,.159,0,.036,.036,.232);p.drum(0x25354a,0,.077,0,.061,.061,.043);
    p.ball(gold,0,.282,0,.038);
  }else if(index>=3){
    const color=weapons[index].color, radius=index===3?.047:.098;
    p.box(0x293448,0,.086,0,.11,.12,.28);
    p.drum(0x384e60,0,.09,.20,radius,radius,.30,12,0,Math.PI/2);
    for(const z of [.11,.21,.33])p.drum(color,0,.09,z,radius+.01,radius+.01,.032,12,0,Math.PI/2);
    if(index===3)p.box(color,0,.16,.04,.042,.042,.20);
    else p.ball(color,0,.18,-.014,.11);
  }else{
    p.box(index?red:0x229ccd,0,.092,.052,.1,.09,.248);
    p.drum(gold,0,.092,.2,index?.077:.042,.049,.125,10,0,Math.PI/2);
    p.ball(index?cream:mint,0,.154,.015,.055,.059,.117);
  }
  const mesh=p.mesh(parent,.2,.152,.038);mesh.scale.setScalar(.62);mesh.visible=false;return mesh;
}

export class Combat {
  constructor(game) {
    this.g=game;this.health=100;this.index=0;this.ready=0;this.hitAt=-10;this.lastShot=-10;
    this.models=weapons.map((_,i)=>weaponModel(i,game.player));
    this.bar=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({toneMapped:false}),128);
    this.bar.frustumCulled=false;this.bar.count=0;game.scene.add(this.bar);
    this.background=new THREE.Color(0x311e2b);this.fill=new THREE.Color(0xf23e55);
    this.playerBar=document.querySelector('#health-bar');this.label=document.querySelector('#weapon-name');
    this.healthText=document.querySelector('#health-value');
    this.select(game.state.pack.equipped);
  }
  select(i){
    if(!owns(this.g.state.pack,i))return;
    this.g.state.pack.equipped=i;
    this.index=i;this.label.textContent=weapons[i].name;
    this.g.controls.weapon(i,weapons[i].name);
  }
  cycle(){
    let i=this.index;
    do {i=(i+1)%weapons.length;} while(!owns(this.g.state.pack,i));
    this.select(i);this.g.saveState();
  }
  hurt(amount){
    const g=this.g;
    if(g.festivals.celebrating||g.time-this.hitAt<1.1)return;
    this.hitAt=g.time;this.health=Math.max(0,this.health-amount);
    g.effects.emit(g.player.position,0xfe6975,9,2);g.audio.flop();
    if(!this.health){g.catchPlayer();this.health=100;}
  }
  hit(target,damage){
    const g=this.g, info=target.userData||target;
    if(!info.hp||g.festivals.celebrating)return;
    info.hp=Math.max(0,info.hp-damage);
    if(info.civilian){info.panic=g.time+4;info.next=info.panic;}
    else {info.dizzy=this.index===2?2.1:.35;info.distracted=0;}
    if(!info.hp){
      info.returnAt=g.time+13;g.effects.confetti(target.position,14);
      if(!info.civilian)target.visible=false;
    }
  }
  fire(){
    const g=this.g,p=g.player.position,w=weapons[this.index];
    if(g.time<this.ready||g.player.userData.mounted||g.buildings?.room)return;
    this.ready=g.time+w.reload;this.lastShot=g.time;
    const peace=g.festivals.celebrating;
    let best=null,score=Infinity;
    const dx=-Math.sin(g.cameraYaw),dz=-Math.cos(g.cameraYaw);
    if(!peace)for(const list of [g.kappas,g.crowd.visible])for(const target of list){
      const info=target.userData||target,q=target.position,x=q.x-p.x,z=q.z-p.z;
      const d=Math.hypot(x,z),dot=(dx*x+dz*z)/(d||1);
      if(!info.hp||d>w.range||d>3&&dot<.64)continue;
      const rank=d*(1.45-dot)+(info.civilian?9:0);
      if(rank>=score)continue;
      let free=true;
      for(let j=1;j<d;j++)if(!passable(p.x+x*j/d,p.z+z*j/d,1)){free=false;break;}
      if(free){score=rank;best=target;}
    }
    const end=best?.position;
    const x=end?end.x-p.x:dx*w.range,z=end?end.z-p.z:dz*w.range;
    g.player.rotation.y=Math.atan2(x,z);
    if(this.index===2)g.effects.shock(p,mint,4.5);
    else g.effects.trail(p,x,z,w.color,!!w.splash);
    g.audio.tone([470,115,780,620,90][this.index],.16,'triangle',.23);
    if(!best)return;
    this.hit(best,w.damage);
    if(w.splash)for(const target of g.kappas)if(target!==best&&target.position.distanceTo(end)<w.splash)this.hit(target,Math.round(w.damage*.6));
    g.state.wanted=Math.min(5,g.state.wanted+(best.civilian?2:1));
    g.effects.emit(end,w.color,13,2.4);g.saveState();
  }
  update(){
    const g=this.g,t=g.time,p=g.player.position;
    if(t-this.hitAt>10)this.health=Math.min(100,this.health+g.delta*4);
    const hp=Math.ceil(this.health);
    if(hp!==this.lastHP){
      this.lastHP=hp;this.playerBar.style.transform=`scaleX(${hp/100})`;
      this.healthText.textContent=hp;
      this.playerBar.parentElement.setAttribute('aria-valuenow',hp);
    }
    for(let i=0;i<this.models.length;i++){
      const model=this.models[i];model.visible=this.index===i && t-this.lastShot<2;
      if(!model.visible)continue;
      model.position.x=g.shark.visible?.235:.172;
      model.rotation.x=i===2?1.8*Math.max(0,1-(t-this.lastShot)*3):0;
    }
    const bar=this.bar;
    bar.visible=!document.body.classList.contains('photo-mode')&&!g.festivals.celebrating;
    if(!bar.visible)return;
    let count=0;
    for(const list of [g.kappas,g.crowd.visible])for(const actor of list){
      const q=actor.position,info=actor.userData||actor;
      if(!info.hp||info.civilian&&info.hp===100||q.distanceToSquared(p)>32**2)continue;
      const size=Math.max(.8,q.distanceTo(g.camera.position)*.078),ratio=info.hp/100;
      pose.position.set(q.x,q.y+(info.civilian?2.04:2.95),q.z);
      pose.quaternion.copy(g.camera.quaternion);pose.scale.set(size,.112*size,1);pose.updateMatrix();
      bar.setColorAt(count,this.background);bar.setMatrixAt(count++,pose.matrix);
      pose.translateX(-.47*size*(1-ratio));pose.translateZ(.013);
      pose.scale.set(.94*size*ratio,.073*size,1);pose.updateMatrix();
      bar.setColorAt(count,this.fill);bar.setMatrixAt(count++,pose.matrix);
    }
    bar.count=count;if(count)bar.instanceMatrix.needsUpdate=bar.instanceColor.needsUpdate=true;
  }
}
