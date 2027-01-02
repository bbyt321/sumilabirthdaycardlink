import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {pastels,TAU} from './festival-art.js';
import {actorPaint} from './finishes.js';
import {harbourSparks} from './operation/events/fireworks.js';
import {harbourFireworks} from './operation/events/schedule.js';

function outline(text) {
  const canvas=document.createElement('canvas');canvas.width=180;canvas.height=84;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 75px sans-serif';
  ctx.fillText(text,90,46,166);
  const pixels=ctx.getImageData(0,0,180,84).data, dots=[];
  for(let y=1;y<83;y+=2)for(let x=1;x<179;x+=2){
    const i=(y*180+x)*4+3;
    if(pixels[i]>100 && (pixels[i-4]<100||pixels[i+4]<100||pixels[i-720]<100||pixels[i+720]<100))dots.push([(x-90)/72,(42-y)/72]);
  }
  return dots;
}

// Actors keep their animated joints. Pack their rigid pieces into one vertex-coloured draw.
export function batchActor(root, moving=[]) {
  const parts=[];
  for (const mesh of [...root.children]) {
    if (!mesh.isMesh || moving.includes(mesh)) continue;
    mesh.updateMatrix();
    const geo=mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrix);
    geo.deleteAttribute('uv');
    const color=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    const finish=new THREE.Uint8BufferAttribute(new Uint8Array(color.count*3),3,true);
    const {color:{r,g,b},roughness=.58,metalness=0,isMeshBasicMaterial}=mesh.material;
    for(let i=0;i<color.count;i++) {
      color.setXYZ(i,r,g,b);
      finish.setXYZ(i,roughness,metalness,isMeshBasicMaterial?1:0);
    }
    geo.setAttribute('color',color);
    geo.setAttribute('finish',finish);
    parts.push(geo);
    root.remove(mesh);
    mesh.geometry.dispose();
  }
  if (parts.length) root.add(new THREE.Mesh(mergeGeometries(parts),actorPaint));
  root.traverse(child=>{if(child.isMesh){child.castShadow=true;child.receiveShadow=true;}});
  return root;
}

export function contact(scene) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(5,9,19,.67)');
  gradient.addColorStop(.43,'rgba(5,9,19,.39)');
  gradient.addColorStop(1,'rgba(5,9,19,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.3,2.8),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false
  }));
  mesh.rotation.x=-Math.PI/2;
  // Shared soft footprints keep parked vehicles and pedestrians grounded beyond
  // the small sun-shadow frustum. The player's jump fade remains independent.
  const geometry=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const nearby=new THREE.InstancedMesh(geometry,mesh.material.clone(),80);
  nearby.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nearby.frustumCulled=false;
  nearby.count=0;
  const pose=new THREE.Object3D();
  function place(position,yaw,width,length){
    if(nearby.count>=nearby.instanceMatrix.count)return;
    pose.position.copy(position);pose.position.y+=.012;
    pose.rotation.y=yaw;pose.scale.set(width,1,length);pose.updateMatrix();
    nearby.setMatrixAt(nearby.count++,pose.matrix);
  }
  mesh.updateNearby=({player,crowd,kappas,vehicles})=>{
    const p=player.position;
    nearby.count=0;
    for(const person of crowd.visible)if(person.position.distanceToSquared(p)<30**2){
      place(person.position,person.angle,.9*person.scale,.72*person.scale);
    }
    for(const k of kappas)if(k.visible&&k.userData.role==='land'&&k.position.distanceToSquared(p)<35**2){
      place(k.position,k.rotation.y,1.44,1.17);
    }
    for(const car of vehicles)if(!car.userData.isBoat&&car.position.distanceToSquared(p)<45**2){
      const small=car.userData.type==='scooter';
      place(car.position,car.rotation.y,small?2.65:5.85,small?1.15:3.07);
    }
    nearby.visible=nearby.count>0;
    if(nearby.visible){
      nearby.instanceMatrix.clearUpdateRanges();
      nearby.instanceMatrix.addUpdateRange(0,nearby.count*16);
      nearby.instanceMatrix.needsUpdate=true;
    }
  };
  scene.add(mesh,nearby);
  return mesh;
}

export class Effects {
  constructor(scene) {
    this.pool=Array.from({length:768},()=>({position:new THREE.Vector3(),velocity:new THREE.Vector3(),color:new THREE.Color(),life:0}));
    this.throws=Array.from({length:6},(_,i)=>new THREE.Vector3(.35*Math.sin(i*TAU/6),0,.35*Math.cos(i*TAU/6)));
    this.shapes=['S','♥','16/1','★'].map(outline);
    const [letter,heart,date,star]=this.shapes;
    this.fireworks=harbourSparks(scene,{letter,heart,date,star});
    this.origin=new THREE.Vector3();
    this.next=0;
    this.matrix=new THREE.Matrix4();
    this.mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial(),this.pool.length);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled=false;
    this.mesh.count=0;
    this.wave=new THREE.Mesh(new THREE.TorusGeometry(1,.023,5,48), new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));
    this.wave.rotation.x=-Math.PI/2;
    this.wave.visible=false;
    const flakes=new Float32Array(320*3);
    for(let i=0;i<flakes.length;i++)flakes[i]=(Math.random()-.5)*28;
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(flakes,3));
    this.snow=new THREE.Points(geo,new THREE.PointsMaterial({color:0xfffaff,size:.084,transparent:true,opacity:.83,depthWrite:false}));
    this.snow.visible=false;this.snow.frustumCulled=false;
    scene.add(this.mesh,this.wave,this.snow);
  }

  confetti(p,n,rain=false) {
    for(let i=0;i<n;i++)this.emit(p,pastels[i%5],1,2.2,rain?'rain':'confetti');
  }

  showFireworks(cues,quality){this.fireworks.update(cues,quality);}

  firework(camera,yaw,colors,shape=-1,side=0) {
    const s=-.83,c=.56;
    const o=this.origin.set(harbourFireworks.x+side*6,150,harbourFireworks.z);
    const dots=this.shapes[shape];
    const n=dots?Math.min(145,dots.length):76;
    for(let i=0;i<n;i++){
      const item=this.pool[this.next++%this.pool.length];
      const a=TAU*i/n, r=Math.random()*7+4;
      const dot=dots?.[Math.floor(i*dots.length/n)];
      const x=dot?dot[0]*15:r*Math.sin(a), y=dot?dot[1]*15:r*Math.cos(a);
      const depth=(Math.random()-.5)*(dot?.85:12);
      item.position.copy(o);item.velocity.set(x*c+s*depth,y+2,depth*c-x*s).multiplyScalar(6);
      item.color.setHex(colors[i%colors.length]);item.type='firework';
      item.size=dot?1.8:1.4+Math.random();item.life=2.4;item.gravity=11;
    }
  }

  clearSeason(){
    for(const p of this.pool)if(p.type==='rain'||p.type==='confetti'||p.type==='firework')p.life=0;
    this.snow.visible=false;
    this.showFireworks([]);
  }

  trail(p,x,z,color,foam) {
    const count=foam?22:13;
    for(let i=0;i<count;i++){
      const t=(i+1)/count;
      const item=this.pool[this.next++%this.pool.length];
      item.position.set(p.x+x*t,p.y+.29+t*.92,p.z+z*t);
      item.velocity.set(x*.19,foam?1.3:0,z*.19);
      item.gravity=4;item.type='spray';item.color.setHex(color);
      item.size=foam?.16+.32*t:.095;item.life=foam?.42:.24;
    }
  }

  shock(p,color,radius) {
    this.wave.visible=true;
    this.wave.position.set(p.x,Math.max(.13,p.y+.13),p.z);
    this.wave.material.color.setHex(color);
    this.radius=radius;
    this.life=.46;
  }

  emit(p,color,amount,radius,type='burst',direction=null) {
    for(let i=0;i<amount;i++) {
      const a=i/amount*Math.PI*2;
      const item=this.pool[this.next++%this.pool.length];
      const speed=(.3+.7*Math.random())*radius;
      item.position.set(p.x,p.y??.1,p.z);
      item.color.setHex(color);
      item.type=type;
      item.hit=false;
      item.life=.62+Math.random()*.44;
      item.size=.055+Math.random()*.075;
      item.gravity=12;
      item.velocity.set(Math.cos(a)*speed,Math.random()*4+1.3,Math.sin(a)*speed);
      if(type==='rain'||type==='confetti') {
        const rain=type==='rain';
        item.position.y+=rain?5:1.84;
        if(rain){item.position.x+=Math.random()*20-10;item.position.z+=Math.random()*20-10;}
        item.velocity.set(Math.random()*4-2,rain?-1:Math.random()*3,Math.random()*4-2);
        item.gravity=rain?.49:3.3;item.life=rain?3.8:2;item.size=.064;
      } else if(type==='cucumber') {
        item.position.y+=1.2;
        item.velocity.copy(direction).multiplyScalar(14).y=4.5;
        item.size=.18;
        item.life=1.5;
      } else if(type==='wake') {
        item.life=.45;
        item.gravity=9;
        item.velocity.y=.65;
        item.position.y=-.25;
        item.size=.16;
      }
    }
  }

  update(dt,game) {
    if(this.snow.visible){
      this.snow.position.copy(game.camera.position);
      const pos=this.snow.geometry.attributes.position;
      const count=Math.floor(pos.count*(game.quality?.particles??1));
      this.snow.geometry.setDrawRange(0,count);
      for(let i=0;i<count;i++){
        const y=pos.getY(i)-dt*(1.45+i%7*.14);
        pos.setY(i,y<-14?14:y);
        pos.setX(i,pos.getX(i)+dt*.31*Math.sin(i+game.time));
      }
      pos.needsUpdate=true;
    }
    if(this.wave.visible) {
      this.life-=dt;
      this.wave.visible=this.life>0;
      this.wave.scale.setScalar(.55+(1-this.life/.46)*this.radius);
      this.wave.material.opacity=Math.max(0,this.life*1.5);
    }
    let count=0;
    for(const item of this.pool) {
      if(item.life<=0) continue;
      item.life-=dt;
      const p=item.position;
      if(item.type==='firework')item.velocity.multiplyScalar(Math.exp(-.82*dt));
      item.velocity.y-=item.gravity*dt;
      p.addScaledVector(item.velocity,dt);
      const cuke=item.type==='cucumber';
      if(cuke && !item.hit && !game.festivals.celebrating) {
        if(p.y<.16) {p.y=.16;item.velocity.multiplyScalar(.7);item.velocity.y*=-.3;}
        for(const {position:q,userData:data} of game.kappas) {
          if((p.x-q.x)**2+(p.z-q.z)**2>=100) continue;
          data.distracted=4.5;
          data.distractTarget={x:p.x,z:p.z};
          item.hit=true;
          item.life=.15;
          this.emit(p,0x8bd67c,8,1.6);
          game.showToast('Kappa diverted by cucumber');
          break;
        }
      }
      const s=item.size*THREE.MathUtils.clamp(item.life*3,0,1);
      const flat=item.type==='rain'||item.type==='confetti';
      this.matrix.makeScale(cuke||flat?2*s:s,flat?s*.23:s,s).setPosition(p);
      this.mesh.setMatrixAt(count,this.matrix);
      this.mesh.setColorAt(count++,item.color);
    }
    this.mesh.count=count;
    if (count) {
      this.mesh.instanceMatrix.needsUpdate=true;
      this.mesh.instanceColor.needsUpdate=true;
    }
  }
}
