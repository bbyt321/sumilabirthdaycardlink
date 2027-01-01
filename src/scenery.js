import * as THREE from 'three';
import {layout,groundAt} from './harbour.js';
import {Ornament,place,presents,sign,gold,cream,mint,rose,red,TAU,pastels,disposeTree} from './festival-art.js';

export const island={x:-452,z:-30};
export const tree={x:-1189,z:-1162};
export const arch={x:-865,z:410};
const tiers=[[22,.55,0xffaad1],[15,1.78,0xffdf92],[8,3,0xff849d]];

export function cakeHeight(x,z) {
  const d=Math.hypot(x-island.x,z-island.z);
  // The concentric icing steps are also the collision surface.
  for(let i=tiers.length-1;i>=0;i--){
    const [r,h]=tiers[i];
    if(d<=r)return h;
    if(d<r+2)return h-Math.ceil((d-r)*2)*.245;
  }
  return null;
}

export function cakeIsland(scene) {
  const cake=new THREE.Group();scene.add(cake);cake.position.set(island.x,0,island.z);
  const p=new Ornament(), trim=new Ornament(), balloon=new Ornament();
  for(const [r,h,c] of tiers){
    for(let i=4;i>=0;i--){
      const y=h-i*.245, radius=r+i*.5;
      p.drum(i%2?cream:c,0,y-.17,0,radius,radius,.34,80);
    }
    trim.ring(cream,0,h-.05,0,r,.087);
  }
  for(let i=0;i<16;i++) {
    const a=TAU*i/16,x=6.7*Math.cos(a),z=6.7*Math.sin(a);
    p.drum(pastels[i%5],x,4.36,z,.22,.22,2.72);
    for(let j=0;j<5;j++)p.drum(cream,x,3.25+j*.51,z,.23,.23,.15,10,.18);
    trim.ball(0xff9e24,x,6.16,z,.25,.6,.25);trim.ball(0xfffdb6,x,6.1,z,.26,.36,.26);
    if(i%2===0)p.ball(red,x*2,1.99,z*2,.4,.49,.4);
  }
  p.mesh(cake);trim.mesh(cake,0,0,0,true);
  balloon.ball(0xffffff,0,5.5,0,.97,1.24,.97);balloon.drum(0xffffff,0,4.2,0,.03,.15,.19);
  balloon.drum(cream,0,2.15,0,.018,.018,4.1,5);
  const balloons=balloon.instances(cake,24);
  const tint=new THREE.Color();
  for(let i=0;i<24;i++)balloons.setColorAt(i,tint.setHex(pastels[i%5]));
  const bounce=new THREE.PointLight(0xffad66,0,38,1.4);
  bounce.position.set(0,8,0);cake.add(bounce);
  cake.userData.animate=t=>{
    bounce.intensity=94+Math.sin(t*5)*6;
    for(let i=0;i<24;i++) {
      const a=TAU*i/24+.02*Math.sin(t+i);
      place(balloons,i,20*Math.cos(a),.55+.2*Math.sin(t+i),20*Math.sin(a),1+.23*(i%3));
    }
    balloons.instanceMatrix.needsUpdate=true;
  };
  cake.visible=false;
  return cake;
}

function birthday(root,boats) {
  const rings=new Ornament();
  for(const depth of [-2.35,2.35])for(const radius of [25,27.8])rings.part(new THREE.TorusGeometry(radius,.31,6,72),0xffffff,0,0,depth);
  const wheel=rings.mesh(root,-850.65,31.29,520,true);wheel.rotation.y=-.39;
  wheel.material=wheel.material.clone();
  const colors=[0xff438c,gold,0x39afff].map(c=>new THREE.Color(c));
  const boxes=presents().instances(root,8);
  for(let i=0;i<8;i++)place(boxes,i,-850+(i<4?-1:1)*(7+(i%4)*4),0,506+(i%3)*1.5,1.9+i%3,i);
  const hangings=[];
  for(const ferry of boats.slice(0,2)) {
    const rig=new THREE.Group();ferry.add(rig);hangings.push(rig);
    const bulbs=new Ornament();
    for(const s of [-1,1]) {
      sign(rig,'SUMILA SPECIAL / 壽星專船',12,1.38,0,2.73,2.54*s,s===1?0:Math.PI,'#a62556');
      for(let i=-32;i<=32;i++)bulbs.ball(i%3?0xffdf88:0xff93be,i*.28,4.55-.43*Math.abs(Math.cos(i*.21)),2.52*s,.091);
    }
    bulbs.mesh(rig,0,0,0,true);
  }
  return {update(t){const n=Math.floor(t*.75);wheel.material.color.copy(colors[n%3]).lerp(colors[(n+1)%3],t*.75-n);},
    dispose(){hangings.forEach(disposeTree);}};
}

function faiChun(root) {
  const p=new Ornament();
  for(const s of [-1,1]) {
    p.drum(red,6*s,4.6,0,.63,.7,9.2);p.drum(gold,6*s,.61,0,.84,.97,1.22);
    for(const y of [1.5,7,8.8])p.ring(gold,6*s,y,0,.69,.1);
    p.box(red,7.5*s,11,0,4,.53,3.3,s*.38);
    p.ball(gold,9.45*s,11.8,0,.47);
    for(const side of [-1,1])sign(root,'恭喜發財',10,2.05,arch.x,8.44,arch.z+side*1.06,side<0?Math.PI:0);
  }
  p.box(red,0,8.46,0,16,2.4,2);p.box(gold,0,9.74,0,17,.33,3);p.box(red,0,10.27,0,14,1,3.4);
  p.mesh(root,arch.x,0,arch.z);
}

function christmas(root) {
  const p=new Ornament(), lights=new Ornament();
  p.drum(0x60372e,0,3,0,1.5,2,6);
  for(let i=0;i<7;i++){
    const r=12-i*1.35,y=4+i*5;
    p.drum(i%2?0x075e47:0x167451,0,y+5.5,0,.24,r,11,24);
    for(let j=0;j<36;j++) {
      const a=TAU*j/36, h=1+Math.cos(a*6)*.86;
      lights.ball(j%4?gold:rose,Math.sin(a)*r*(1.03-h/11),y+h,Math.cos(a)*r*(1.03-h/11),j%4?.23:.49);
    }
  }
  lights.star(0xffe585,0,45,0,3.5);
  p.mesh(root,tree.x,0,tree.z);lights.mesh(root,tree.x,0,tree.z,true);
  const presentsMesh=presents().instances(root,24);
  for(let i=0;i<24;i++)place(presentsMesh,i,tree.x+11*Math.cos(i*TAU/24),i%2?2:0,tree.z+11*Math.sin(i*TAU/24),i%2?1.7:2.6,i);
}

function promenade(root,type) {
  const p=new Ornament();
  if(type==='lny') {
    for(const s of [-1,1]){
      p.ball(0xe61c33,s*.92,4.18,0,.62,.74,.62);
      for(const y of [3.47,4.9])p.drum(gold,s*.92,y,0,.29,.29,.16,8);
      p.drum(gold,s*.92,3.1,0,.056,.095,.7,6);
    }
    p.box(gold,0,5,0,2.52,.1,.1);
  } else if(type==='blossom') {
    p.drum(0x754135,0,1.6,0,.096,.21,3.2,7);
    for(let i=0;i<7;i++){
      const a=i*2.4;
      p.drum(0x754135,.65*Math.sin(a),2.5,.65*Math.cos(a),.06,.12,2,6,-.78,0,Math.PI/2-a);
      p.ball(i%2?0xffb7cc:0xed638b,1.27*Math.sin(a),3.29+.31*(i%3),1.27*Math.cos(a),.94,.83,.86);
    }
  } else if(type==='easter') {
    p.box(0x795344,0,.18,.65,3.3,.36,.72);
    for(let i=0;i<7;i++){
      const x=(i-3)*.43,y=.89+.19*(i%2);
      p.drum(0x268250,x,.58,.65,.043,.042,.76,5);
      p.ball(pastels[i%5],x,y,.65,.182,.255,.182);p.ball(0x55b95b,x-.11,.61,.65,.071,.24,.081,.5);
    }
  } else if(type==='dragonBoat') {
    p.box(cream,0,4.39,0,14,.05,.05);
    for(let i=0;i<10;i++)p.drum(pastels[i%5],i*1.4-6.3,3.81,0,.66,0,1.17,3);
  } else if(type==='midAutumn') {
    p.box(gold,0,5,0,3,.09,.12);
    for(const s of [-1,1])p.drum(gold,s*1.06,4.46,0,.028,.028,1.1,5);
    p.star(0xffcc41,-1.06,3.98,0,.81);p.ball(0xff9b20,-1.06,3.98,0,.36,.41,.39);
    p.ball(0xff692b,1.06,3.98,0,.62,.47,.42);p.drum(gold,1.68,3.98,0,.42,0,.53,5,-Math.PI/2);
    for(const s of [-1,1])p.ball(0x39161c,.77,4.08,s*.34,.082);
  }
  const lights=layout.props.Lantern.filter(([x,z],i)=>x>-1650 && x<1040 && z<1000 && z>-1600 && (type!=='blossom'||i%3===0));
  const mesh=p.instances(root,lights.length,!['blossom','easter'].includes(type));
  let lastX=Infinity,lastZ=Infinity;
  return ({x,z})=>{
    if(Math.abs(x-lastX)+Math.abs(z-lastZ)<8)return;
    lastX=x;lastZ=z;
    let n=0;
    for(const [u,v,a] of lights){
      if((x-u)**2+(z-v)**2>190**2)continue;
      const offset=type==='blossom'?4:0;
      place(mesh,n++,u+offset*Math.sin(a),groundAt(u,v),v+offset*Math.cos(a),1,a);
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.visible=!!n;
  };
}

function rabbits(root,dog) {
  const p=new Ornament();
  p.drum(gold,0,.19,0,1.23,.93,.4);p.ball(0x95ffde,0,1,0,.65,.84,.65);
  p.ball(cream,0,1.86,0,.69);
  for(const s of [-1,1]){
    p.ball(0xa7ffe5,s*.34,2.62,0,.23,.74,.23,-s*.24);
    p.ball(red,s*.25,1.94,.6,.071);
  }
  const mesh=p.instances(root,42,true);
  const glow=new THREE.PointLight(0xffc76d,.22,.86,1.5);dog.add(glow);glow.position.set(-.21,.27,.24);
  const lantern=new Ornament();lantern.ball(0xffc349,0,0,0,.056,.074,.056);
  lantern.ring(gold,0,.075,0,.038,.006,true);
  const lamp=lantern.mesh(dog,-.17,.2,.21,true);
  return {update(t){
    for(let i=0;i<42;i++) {
      const [x,z]=layout.props.Buoy[i%9];
      place(mesh,i,x+Math.sin(t*.16+i)*8+Math.floor(i/9)*6,-.28+.11*Math.sin(i+t*1.7),z+9*Math.cos(t*.18+i),.85+(i%2)*.64,i+t*.13);
    }
    mesh.instanceMatrix.needsUpdate=true;
  },dispose(){glow.removeFromParent();disposeTree(lamp);}};
}

export function scenery(game,festival) {
  const root=new THREE.Group(),views=[];
  game.scene.add(root);
  let event;
  if(festival==='birthday')event=birthday(root,game.boats);
  if(festival==='christmas')christmas(root);
  if(festival==='midAutumn')event=rabbits(root,game.dog);
  if(festival==='lny'){faiChun(root);views.push(promenade(root,'blossom'));}
  if(['lny','midAutumn','dragonBoat','easter'].includes(festival))views.push(promenade(root,festival));
  return {update(t,player){for(const refresh of views)refresh(player);event?.update(t);},
    dispose(){event?.dispose();disposeTree(root);}};
}
