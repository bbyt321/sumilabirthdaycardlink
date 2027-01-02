import * as THREE from 'three';
import {groundAt,isWater} from './districts.js';
import {layout} from './layout.js';
import {MAP_SCALE,mapPoint,mapPosition} from './map-scale.js';
import {Ornament,place,presents,sign,gold,cream,mint,rose,red,TAU,pastels,disposeTree,balloon,rabbit,zongzi} from './festival-art.js';

export const island=mapPosition(-452,-30);
export const tree=mapPosition(-1189,-1162);
export const arch=mapPosition(-858,410);
const tiers=[[22,.55,0xffaad1],[15,1.78,0xffdf92],[8,3,0xff849d]];
const piers=[[-866,395,-.41],[-46,-350,1.84]].map(mapPoint);
const [promenadeWest,promenadeNorth]=mapPoint([-1650,-1600]);
const [promenadeEast,promenadeSouth]=mapPoint([1040,1000]);

function pierDisplays(root,p,bright=false){
  const mesh=p.instances(root,piers.length,bright);
  piers.forEach(([x,z,a],i)=>place(mesh,i,x,groundAt(x,z),z,1,a));
  return mesh;
}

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
  const gateway=new Ornament();
  gateway.part(new THREE.TorusGeometry(5,.27,6,32,Math.PI),gold,0,4,0);
  for(const side of [-1,1]){
    gateway.drum(rose,side*5,2,0,.3,.45,4);
    gateway.drum(gold,side*5,.35,0,.65,.85,.7);
    for(let i=0;i<3;i++)balloon(gateway,side*(5.8+i*.54),3.5+i*.57,Math.sin(i),i===1?gold:0xff89bb);
  }
  for(let i=0;i<=16;i++){
    const a=Math.PI*i/16;
    gateway.ball(i%3?0xff80ae:gold,5*Math.cos(a),4+5*Math.sin(a),0,.54,.61,.54);
  }
  gateway.star(cream,0,9.65,0,.97);
  pierDisplays(root,gateway,true).name='Birthday arches';
  const boat=new Ornament();
  boat.drum(0x9d2756,0,.46,0,10,8,2.1,36);
  for(let i=0;i<3;i++){
    const r=9-i*2.35,y=2.8+i*2.48;
    boat.drum(i===1?cream:0xff8fb5,0,y,0,r,r,2.48,36);
    boat.ring(gold,0,y-1,0,r,.17);
    for(let j=0;j<24;j++)boat.ball(cream,r*Math.sin(j*TAU/24),y+1, r*Math.cos(j*TAU/24),.51,.55,.51);
  }
  for(let i=-2;i<=2;i++){
    boat.drum(i%2?mint:gold,i*1.36,10.2,0,.24,.24,2.47);
    boat.ball(0xffcc31,i*1.36,11.85,0,.32,.62,.32);
  }
  // Leave room for the full-size boat between Cake Island and the ferry lanes.
  const cakeBoatZ=island.z-6;
  const cakeBoat=boat.mesh(root,island.x-38,0,cakeBoatZ,true);cakeBoat.name='Birthday cake boat';
  const rings=new Ornament();
  for(const depth of [-2.35,2.35])for(const radius of [25,27.8])rings.part(new THREE.TorusGeometry(radius,.31,6,72),0xffffff,0,0,depth);
  const [wheelX,wheelZ]=mapPoint([-850.65,520]);
  const wheel=rings.mesh(root,wheelX,31.29,wheelZ,true);wheel.rotation.y=-.39;
  wheel.scale.set(MAP_SCALE,1,MAP_SCALE);
  wheel.material=wheel.material.clone();
  const colors=[0xff438c,gold,0x39afff].map(c=>new THREE.Color(c));
  const boxes=presents().instances(root,8);
  for(let i=0;i<8;i++){
    const [x,z]=mapPoint([-850+(i<4?-1:1)*(7+(i%4)*4),506+(i%3)*1.5]);
    place(boxes,i,x,0,z,1.9+i%3,i);
  }
  const hangings=decorateFerries(boats,true);
  return {update(t){
    const n=Math.floor(t*.75);
    wheel.material.color.copy(colors[n%3]).lerp(colors[(n+1)%3],t*.75-n);
    cakeBoat.position.y=.22*Math.sin(t*1.34);cakeBoat.rotation.z=.022*Math.sin(t*.97);
    cakeBoat.position.z=cakeBoatZ+4*Math.sin(t*.15);
  },dispose:hangings.dispose};
}

function decorateFerries(boats,isBirthday=false){
  const hangings=[];
  for(const ferry of boats.slice(0,2)) {
    const rig=new THREE.Group();ferry.add(rig);hangings.push(rig);
    const bulbs=new Ornament();
    for(const s of [-1,1]) {
      if(isBirthday)sign(rig,'SUMILA SPECIAL / 壽星專船',12,1.38,0,2.73,2.54*s,s===1?0:Math.PI,'#a62556');
      else bulbs.star(gold,0,5.6,s*2.5,1.16);
      for(let i=-24;i<=24;i++)bulbs.ball(i%3?0xffdf88:isBirthday?0xff93be:gold,i*.37,4.55-.43*Math.abs(Math.cos(i*.28)),2.52*s,.12);
    }
    bulbs.mesh(rig,0,0,0,true);
  }
  return {dispose(){hangings.forEach(disposeTree);}};
}

function faiChun(root) {
  const ingots=new Ornament();
  for(const s of [-1,1]){
    const x=s*5;
    ingots.drum(red,x,.57,0,1.6,1.35,1.14);
    ingots.ball(gold,x,1.51,0,1.74,.58,.94);
    ingots.ball(0xffdf80,x,1.99,0,.84,.72,.78);
    for(const side of [-1,1])ingots.ball(gold,x+1.36*side,1.97,0,.84,.36,.69,side*.68);
  }
  pierDisplays(root,ingots,true).name='Gold ingots';
  const p=new Ornament();
  for(const s of [-1,1]) {
    p.drum(red,6*s,4.6,0,.63,.7,9.2);p.drum(gold,6*s,.61,0,.84,.97,1.22);
    for(const y of [1.5,7,8.8])p.ring(gold,6*s,y,0,.69,.1);
    p.box(red,7.5*s,11,0,4,.53,3.3,s*.38);
    p.ball(gold,9.45*s,11.8,0,.47);
    sign(root,'恭喜發財',10,2.05,arch.x,8.44,arch.z+s*1.06,s<0?Math.PI:0);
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
  const trees=p.instances(root,2),garlands=lights.instances(root,2,true);
  trees.name='Waterfront Christmas trees';
  const gifts=presents().instances(root,48);
  const giftRadius=11*MAP_SCALE;
  for(const [index,{x,z}] of [tree,mapPosition(-850,478)].entries()){
    place(trees,index,x,0,z);place(garlands,index,x,0,z);
    for(let i=0;i<24;i++)place(gifts,index*24+i,x+giftRadius*Math.cos(i*TAU/24),i%2?2:0,z+giftRadius*Math.sin(i*TAU/24),i%2?1.7:2.6,i);
  }
  // Trace the waterfront edges of the Cultural Centre and K11 MUSEA.
  const lightsOnWalls=new Ornament();
  for(const [start,end,height] of [[[46.4,-354.5],[88.1,-358.2],22],[[445.1,-427],[521.1,-430.9],26]]){
    const [x,z]=mapPoint(start), [endX,endZ]=mapPoint(end);
    const yaw=Math.atan2(z-endZ,endX-x);
    for(let i=0;i<=32;i++){
      const u=i/32,px=x+(endX-x)*u,pz=z+(endZ-z)*u+1;
      const drop=2.8+2.6*Math.sin(u*4*Math.PI)**2;
      lightsOnWalls.box(i%2?red:mint,px,height-drop/2,pz,.21,drop,.21);
      if(i%4===0)lightsOnWalls.star(gold,px,height-drop-1.23,pz,1.23);
    }
    lightsOnWalls.box(cream,(x+endX)/2,height,(z+endZ)/2+1,Math.hypot(endX-x,endZ-z),.24,.24,0,0,yaw);
  }
  lightsOnWalls.mesh(root,0,0,0,true).name='Tsim Sha Tsui holiday lights';
}

function promenade(root,type) {
  const p=new Ornament();
  if(type==='nye'||type==='christmas'){
    const festive=type==='christmas';
    p.star(festive?cream:gold,0,5.74,0,.73);
    p.drum(gold,0,3.47,0,.076,.076,3.4,6);
    for(let i=-5;i<=5;i++){
      p.ball(festive&&i%2?red:0xffdd77,i*.49,4.2+.04*i*i,0,.146);
    }
  }else if(type==='lny') {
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
  const lights=layout.props.Lantern.filter(([x,z],i)=>x>promenadeWest && x<promenadeEast && z<promenadeSouth && z>promenadeNorth && (type!=='blossom'||i%3===0));
  const mesh=p.instances(root,lights.length,!['blossom','easter'].includes(type));
  let lastX=Infinity,lastZ=Infinity;
  return ({x,z})=>{
    if(Math.abs(x-lastX)+Math.abs(z-lastZ)<8)return;
    lastX=x;lastZ=z;
    let n=0;
    for(const [u,v,a] of lights){
      if((x-u)**2+(z-v)**2>190**2)continue;
      let offset=type==='blossom'?4:0;
      if(offset&&isWater(u+offset*Math.sin(a),v+offset*Math.cos(a)))offset=-offset;
      place(mesh,n++,u+offset*Math.sin(a),groundAt(u,v),v+offset*Math.cos(a),1,a);
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.visible=!!n;
  };
}

function rabbits(root,dog) {
  const shore=new Ornament();
  for(const s of [-1,1]){
    rabbit(shore,s*4.8,.35,0);
    shore.drum(gold,s*4.8,.17,0,1.18,1.38,.35);
  }
  pierDisplays(root,shore,true).name='Moon rabbits';
  const p=new Ornament();
  p.drum(gold,0,.19,0,1.23,.93,.4);p.ball(0x95ffde,0,1,0,.65,.84,.65);
  p.ball(cream,0,1.86,0,.69);
  for(const s of [-1,1]){
    p.ball(0xa7ffe5,s*.34,2.62,0,.23,.74,.23,-s*.24);
    p.ball(red,s*.25,1.94,.6,.071);
  }
  const mesh=p.instances(root,9,true);
  const floating=new Ornament();
  floating.drum(0xad392b,0,.15,0,.81,.64,.3,8);
  floating.drum(0xffb842,0,.87,0,.52,.58,1.19,8);
  floating.drum(cream,0,1.43,0,.54,.54,.11,8);
  const lanterns=floating.instances(root,36,true);lanterns.name='Floating lanterns';
  const glow=new THREE.PointLight(0xffc76d,.22,.86,1.5);dog.add(glow);glow.position.set(-.21,.27,.24);
  const lantern=new Ornament();lantern.ball(0xffc349,0,0,0,.056,.074,.056);
  lantern.ring(gold,0,.075,0,.038,.006,true);
  const lamp=lantern.mesh(dog,-.17,.2,.21,true);
  return {update(t){
    for(let i=0;i<45;i++) {
      const [x,z]=layout.props.Buoy[i%9];
      place(i<9?mesh:lanterns,i<9?i:i-9,x+Math.sin(t*.16+i)*8+Math.floor(i/9)*6,-.28+.11*Math.sin(i+t*1.7),z+9*Math.cos(t*.18+i),.85+(i%2)*.64,i+t*.13);
    }
    mesh.instanceMatrix.needsUpdate=lanterns.instanceMatrix.needsUpdate=true;
  },dispose(){glow.removeFromParent();disposeTree(lamp);}};
}

function easter(root){
  const display=new Ornament();
  rabbit(display,-4.5,0,0);
  for(let i=0;i<3;i++){
    const x=3+i*1.65;
    display.ball(pastels[i],x,1.28,0,.88,1.32,.88);
    display.ring(cream,x,1.28,0,.88,.081);
    display.ring(pastels[i+2],x,1.64,0,.85,.069);
  }
  pierDisplays(root,display).name='Easter bunnies and eggs';
  const float=new Ornament();
  float.drum(0xffffff,0,.56,0,.55,1.04,1.3);
  float.ring(0xffffff,0,.2,0,1.07,.19);float.ball(0xffffff,0,1.62,0,.58,.82,.58);
  const buoys=float.instances(root,layout.props.Buoy.length,true);
  buoys.name='Pastel buoys';
  const color=new THREE.Color();
  layout.props.Buoy.forEach((_,i)=>buoys.setColorAt(i,color.setHex(pastels[i%pastels.length])));
  return {update(t){
    layout.props.Buoy.forEach(([x,z],i)=>place(buoys,i,x+5,-.27+.1*Math.sin(t*1.6+i),z));
    buoys.instanceMatrix.needsUpdate=true;
  }};
}

function dragonFestival(root,race){
  const stall=new Ornament();
  stall.box(0x794330,-4.7,.58,0,3.8,1.16,1.48);
  for(const s of [-1,1]){
    stall.box(0x643e28,-4.7+s*1.79,1.65,0,.14,3.3,.14);
    stall.box(0x178b74,-4.7,3.34,.6*s,4.5,.16,1.5,0,s*.33);
  }
  for(let i=0;i<5;i++)zongzi(stall,-6.1+i*.69,1.2,0);
  pierDisplays(root,stall).name='Zongzi stalls';
  const kappa=new Ornament();
  kappa.ball(0x6dab53,0,0,0,.346,.305,.333);
  kappa.drum(mint,0,.29,0,.29,.32,.084);
  kappa.ring(cream,0,.35,0,.262,.041);
  kappa.ball(gold,.3,-.068,0,.197,.076,.182);
  for(const s of [-1,1])kappa.ball(0x1f2424,.23,.04,s*.205,.048);
  const fans=new Ornament();
  fans.ball(0x447055,0,.82,0,.34,.47,.34);
  for(const s of [-1,1]){
    fans.ball(0x6dab53,0,1.13,.42*s,.1,.38,.11,0,s*.6);
    fans.ball(0x6dab53,0,.26,.17*s,.12,.29,.13);
  }
  for(const geo of kappa.parts)fans.parts.push(geo.clone().translate(0,1.48,0));
  const spectators=fans.instances(root,8);
  piers.forEach(([x,z,a],i)=>{
    for(let j=0;j<4;j++)place(spectators,i*4+j,x+(j+2)*Math.cos(a),0,z-(j+2)*Math.sin(a),1,a+Math.PI/2);
  });
  for(const {hull} of race?.teams??[]){
    const crew=kappa.instances(hull,16);crew.name='Kappa paddlers';
    for(let i=0;i<16;i++)place(crew,i,-6.24+Math.floor(i/2)*1.76,1.56,i%2?.52:-.52);
  }
}

export function scenery(game,festival,race) {
  const root=new THREE.Group(),views=[];
  root.name=festival??'';
  game.scene.add(root);
  let event;
  if(festival==='birthday')event=birthday(root,game.boats);
  if(festival==='nye')event=decorateFerries(game.boats);
  if(festival==='easter')event=easter(root);
  if(festival==='dragonBoat')dragonFestival(root,race);
  if(festival==='christmas')christmas(root);
  if(festival==='midAutumn')event=rabbits(root,game.dog);
  if(festival==='lny'){faiChun(root);views.push(promenade(root,'blossom'));}
  if(['lny','midAutumn','dragonBoat','easter','nye','christmas'].includes(festival))views.push(promenade(root,festival));
  return {update(t,player){for(const refresh of views)refresh(player);event?.update?.(t);},
    dispose(){event?.dispose?.();disposeTree(root);}};
}
