import * as THREE from 'three';
import {Ornament, canvasMap, sign, disposeTree, gold, cream, mint, TAU} from './festival-art.js';
import {venues} from './inventory.js';
import {weaponModel} from './crowd.js';

const dark=0x172d36, brass=0xc29a55, wood=0x9e6445, steel=0x88969d;
const wall={bank:0x204943,office:0x2d5069,gallery:0x632f38,shop:0x224449};
const displays=[[0,1.1],[-3,-2.1],[3,-2.1]];

function tileFloor(scene,type){
  const map=canvasMap(512,512,(c,w,h)=>{
    const parquet=type==='gallery'||type==='office';
    c.fillStyle=parquet?'#483327':'#736d5f';c.fillRect(0,0,w,h);
    const palette=parquet?['#b58360','#c39370','#b98763']:['#d8d4c9','#ccc9bb','#e4ddcd'];
    const size=parquet?64:256;
    for(let y=0;y<h;y+=size)for(let x=-128*(y/size%2);x<w;x+=256){
      c.fillStyle=palette[Math.floor((x+256)/256+y/size)%3];c.fillRect(x+1,y+1,254,size-2);
      for(let i=0;i<60;i++){
        c.fillStyle=i%2?'#fff1':'#2a180a0b';
        c.fillRect(x+Math.random()*175,y+Math.random()*size,parquet?74:8,1);
      }
    }
  });
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(6,7);map.anisotropy=4;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(12.1,14.1),new THREE.MeshStandardMaterial({map,roughness:.56}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
}

function valuable(key){
  const p=new Ornament();
  if(key==='gold'){
    for(const s of [-1,1])p.box(gold,0,.06,.093*s,.43,.12,.173);
    p.box(0xffdc58,0,.18,0,.41,.12,.17);p.box(brass,0,.243,0,.11,.008,.064);
  }else if(key==='watch'){
    p.ring(brass,0,.12,0,.12,.041,true);p.drum(gold,0,.21,.059,.115,.115,.055,16,0,Math.PI/2);
    p.drum(dark,0,.21,.091,.09,.09,.02,16,0,Math.PI/2);
    p.box(cream,0,.24,.105,.01,.068,.01);p.box(cream,.022,.21,.105,.048,.01,.01);
  }else if(key==='laptop'){
    p.box(steel,0,.02,0,.49,.035,.34);p.box(dark,0,.041,0,.42,.009,.18);
    p.box(dark,0,.191,-.139,.49,.32,.024,0,-.13);p.box(0x4db8eb,0,.19,-.123,.46,.29,.015,0,-.13);
  }else if(key==='phone'){
    p.box(dark,0,.165,0,.16,.33,.038);p.box(0x6cd6c9,0,.165,.02,.139,.295,.009);
  }else if(key==='camera'){
    p.box(dark,0,.12,0,.38,.22,.13);p.box(steel,0,.237,0,.36,.04,.14);
    p.drum(steel,0,.13,.113,.095,.095,.117,16,0,Math.PI/2);
    p.ball(0x225596,0,.13,.168,.078,.078,.02);
  }else if(key==='vase'){
    p.ball(cream,0,.19,0,.16,.21,.16);p.drum(cream,0,.37,0,.082,.065,.16);
    for(const y of [.15,.205,.26])p.ring(0x195194,0,y,0,.154,.014);
    p.ring(brass,0,.45,0,.084,.018);
  }else if(key==='jade'){
    p.ring(0x39ca99,0,.2,0,.15,.058,true);p.ring(gold,0,.2,0,.093,.014,true);
  }else if(key==='pearl')p.ball(cream,0,.16,0,.16);
  else p.part(new THREE.OctahedronGeometry(.21),0xf23664,0,.22,0);
  return p;
}

function bank(p,glow){
  p.box(steel,0,1.65,-6.84,3.5,3.3,.28);
  for(const [r,c,z] of [[1.54,dark,-6.65],[1.39,steel,-6.54],[1.12,0x52656b,-6.47],[.98,0x91a8af,-6.4]]){
    p.drum(c,0,1.65,z,r,r,.14,32,0,Math.PI/2);
  }
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    p.drum(brass,Math.sin(a)*1.25,1.65+Math.cos(a)*1.25,-6.43,.066,.066,.12,6,0,Math.PI/2);
    if(i%2===0)p.box(dark,0,1.65,-6.28,.07,1.82,.064,a);
  }
  p.ring(brass,0,1.65,-6.2,.62,.067,true);
  p.drum(brass,0,1.65,-6.22,.24,.24,.19,16,0,Math.PI/2);
  for(const s of [-1,1])for(let i=0;i<5;i++)for(let j=0;j<6;j++){
    const x=s*(2.2+.71*i),y=.49+j*.46;
    p.box(0x4b6668,x,y,-6.87,.68,.43,.23);p.box(brass,x,y,-6.74,.24,.082,.04);
    glow.box(cream,x-.24*s,y,-6.73,.042,.042,.02);
  }
}

function workstations(p,glow){
  for(const s of [-1,1])for(const z of [-5.3,-.4,3.2]){
    const x=4.83*s;
    p.box(wood,x,.81,z,1.87,.1,1.2);p.box(0x3a464f,x,.4,z,1.6,.78,.97);
    p.box(dark,x,1,z-.17,.095,.38,.11);p.box(dark,x,1.34,z-.17,1.08,.65,.055);
    glow.box(0x4e95c9,x,1.34,z-.13,1,.578,.01);p.box(dark,x,.89,z+.28,.66,.045,.19);
    for(let i=0;i<5;i++)glow.box(mint,x-.22+i*.12,1.19,z-.107,.075,.06+i*.057,.01);
    p.box(0x30475c,x,.54,z+.82,.57,.15,.54);p.box(0x30475c,x,.92,z+1.09,.57,.74,.12);
    p.drum(steel,x,.24,z+.82,.057,.057,.48);
  }
  for(let i=-2;i<=2;i++){
    p.box(steel,i*1.5,1.72,-6.87,1.48,2.85,.11);
    glow.box(0x78b8d4,i*1.5,1.74,-6.8,1.37,2.66,.02);
    for(let j=0;j<5;j++){
      const h=1+Math.sin(i+j*13)*.5;
      p.box(0x536987,i*1.5+(j-2)*.27,.41+h/2,-6.75,.25,h,.08);
    }
  }
}

function gallery(p,glow){
  for(let i=-1;i<=1;i++){
    const x=i*3.36;
    p.box(brass,x,1.95,-6.88,2.65,2.83,.15);
    p.box(cream,x,1.95,-6.77,2.5,2.7,.1);
    p.box(0x183b43,x,1.95,-6.71,2.27,2.44,.05);
    glow.drum(0xff9462,x+.42,2.32,-6.65,.46,.46,.04,28,0,Math.PI/2);
    for(let k=-2;k<=2;k++){
      const h=.55+.36*Math.sin(i+k*7);
      p.box(k%2?0x468e89:0x337170,x+k*.455,.74+h/2,-6.58,.454,h,.045);
    }
  }
}

function counter(scene,p,glow){
  p.box(wood,0,.5,-1.4,5,1,1.06);p.box(dark,0,1.04,-1.4,5.15,.12,1.16);
  for(let i=-11;i<=11;i++)p.box(0x6b402e,i*.21,.5,-.85,.052,.95,.042);
  glow.box(mint,0,.89,-.81,5,.032,.024);
  p.box(dark,1.65,1.32,-1.48,.66,.45,.1);glow.box(mint,1.65,1.32,-1.42,.56,.35,.02);
  p.box(dark,0,1.9,-6.87,9.4,3.32,.16);
  for(let i=0;i<5;i++){
    const x=(i-2)*1.75;
    glow.box(mint,x,.9,-6.74,1.55,.052,.06);
    const model=weaponModel(i,scene);model.visible=true;
    model.position.set(x,1.69,-6.4);model.rotation.set(0,Math.PI/2,.23);model.scale.setScalar(2.8);
  }
  sign(scene,'SELL LOOT   /   BUY GEAR',3.35,.51,0,.55,-.78,0,'#143336','#93ffd7');
}

export class Interior {
  scene=new THREE.Scene();
  obstacles=[];
  slots=[];
  constructor(door,t=s=>s){
    this.door=door;
    const {type}=door,venue=venues[type],scene=this.scene,paint=wall[type];
    scene.background=new THREE.Color(paint);
    const lamp=new THREE.DirectionalLight(0xffedcf,2.15);
    lamp.position.set(4,9,4);lamp.castShadow=true;
    Object.assign(lamp.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.2,far:32});
    lamp.shadow.camera.updateProjectionMatrix();lamp.shadow.normalBias=.013;
    scene.add(lamp,new THREE.HemisphereLight(0xf5faff,0xffcfaa,1.54));
    this.lamp=lamp;
    const p=new Ornament(),glow=new Ornament();
    tileFloor(scene,type);
    p.box(paint,0,2.25,-7.06,12.2,4.5,.12);p.box(paint,0,2.25,7.06,12.2,4.5,.12);
    p.box(0xd6cdbb,0,4.55,0,12,.1,14);
    for(const s of [-1,1]){
      p.box(paint,s*6.06,2.25,0,.12,4.5,14);
      p.box(wood,s*5.94,.59,0,.11,1.18,14);p.box(brass,s*5.86,1.18,0,.12,.08,14);
      p.box(wood,0,.115,s*6.91,12,.23,.2);
      p.box(dark,s*.57,1.29,6.89,1.11,2.58,.19);
      p.box(0x67868a,s*.56,1.43,6.77,.95,1.95,.03);p.box(brass,s*.21,1.28,6.72,.07,.58,.07);
      for(let z=-6;z<=6;z+=3){
        p.box(wood,s*5.84,2.15,z,.24,4.3,.24);
        glow.box(0xffe2a4,s*5.7,2.61,z,.08,1.33,.085);
      }
      for(const z of [-5.25,5.25]){
        const x=s*(type==='office'?3.08:4.92);
        p.drum(cream,x,.36,z,.42,.27,.72);p.ring(brass,x,.66,z,.4,.033);
        for(let i=-3;i<=3;i++)p.ball(i%2?0x347858:0x429566,x+i*.1,1.24,z+Math.sin(i)*.19,.14,.68,.095,-i*.24);
        this.solid(x,z,.96,.96,1.9);
      }
      glow.box(0xffefd0,s*2.95,4.46,0,.24,.05,12.4);
      const light=new THREE.PointLight(type==='shop'?0x83ffdf:0xffdfa1,13,7);
      light.position.set(s*3,3.45,-3);scene.add(light);
    }
    sign(scene,t('Exit').toUpperCase(),1.9,.47,0,2.94,6.94,Math.PI,'#046453','#ffffff');
    sign(scene,t(venue.name).toUpperCase(),5.2,.77,0,3.93,-6.87,0,'#0d2529',venue.color);
    if(type==='bank')bank(p,glow);
    if(type==='office'){
      workstations(p,glow);
      for(const s of [-1,1])for(const z of [-5.3,-.4,3.2])this.solid(4.83*s,z+.28,1.9,1.87,1.68);
    }
    if(type==='gallery')gallery(p,glow);
    if(type==='shop'){
      counter(scene,p,glow);this.solid(0,-1.4,5.18,1.2,1.1);
    }
    const stands=new Ornament();
    for(const [i,item] of venue.stock.entries()){
      const [x,z]=displays[i];
      stands.box(paint,x,.32,z,.97,.64,.83);stands.box(brass,x,.62,z,1.03,.073,.89);
      stands.box(brass,x,.062,z,1,.042,.86);
      for(const s of [-1,1])stands.box(brass,x+s*.45,.33,z+.412,.018,.51,.019);
      stands.box(cream,x,.68,z,1.09,.075,.94);this.solid(x,z,1.1,.97,.75);
      const mesh=valuable(item).mesh(scene,x,.74,z);
      mesh.castShadow=true;
      const halo=new Ornament();halo.ring(gold,0,.73,0,.39,.014);
      for(const s of [-1,1])halo.box(gold,s*.084,1.42,0,.225,.05,.042,s*.57);
      this.slots.push({x,z,mesh,item,marker:halo.mesh(scene,x,0,z,true)});
    }
    if(stands.parts.length){
      const display=stands.mesh(scene);display.castShadow=display.receiveShadow=true;
    }
    const props=p.mesh(scene);props.receiveShadow=true;glow.mesh(scene,0,0,0,true);
  }
  solid(x,z,w,d,h){ this.obstacles.push({x,z,rx:w/2,rz:d/2,h}); }
  clear(x,z,r=.25,y=0){
    if(Math.abs(x)>5.68-r || Math.abs(z)>6.13-r || y>4.28)return false;
    for(const obj of this.obstacles){
      if(y<obj.h+.08 && Math.abs(x-obj.x)<obj.rx+r && Math.abs(z-obj.z)<obj.rz+r)return false;
    }
    return true;
  }
  stopCamera=(target,eye)=>{
    const steps=Math.ceil(eye.distanceTo(target)*8);
    for(let i=1;i<=steps;i++){
      const t=i/steps;
      if(!this.clear(target.x+t*(eye.x-target.x),target.z+t*(eye.z-target.z),.1,target.y+t*(eye.y-target.y))){
        eye.lerp(target,1-Math.max(.01,(i-1)/steps));return true;
      }
    }
    return false;
  };
  update(pack,time){
    const now=Date.now();
    this.slots.forEach(({mesh,marker},i)=>{
      marker.visible=mesh.visible=!(pack.taken[`${this.door.id}-${i}`]>now);
      mesh.rotation.y=.72*time+i;
      mesh.position.y=.784+.032*Math.sin(time*2.8+i);
    });
  }
  dispose(){
    this.lamp.shadow.dispose();
    disposeTree(this.scene);
  }
}
