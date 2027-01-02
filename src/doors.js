import * as THREE from 'three';
import {district, groundAt, isWater, nearbyBuildingIds, passable} from './districts.js';
import {Ornament, place, canvasMap} from './festival-art.js';
import {venues} from './inventory.js';

// Pins use stable indices in the bundled harbour footprint data. Other doors
// are resolved only when a player approaches that part of the map.
const pins = new Map([[2546,'bank'],[16671,'office'],[18772,'gallery'],[11760,'shop']]);
const types = ['office','bank','office','gallery','shop'];
const limit = 48;

function entrance(id) {
  const [height,poly] = district.blocks[id];
  if (height < 2.6) return null;
  const edges = [];
  for (let i=0,j=poly.length-2;i<poly.length;j=i,i+=2) {
    const dx=poly[i]-poly[j], dz=poly[i+1]-poly[j+1], size=Math.hypot(dx,dz);
    if (size>=2.65) edges.push({x:poly[j],z:poly[j+1],dx,dz,size});
  }
  edges.sort((a,b)=>b.size-a.size);
  for (const {x,z,dx,dz,size} of edges) {
    for (const t of size>10 ? [.5,.24,.76] : [.5]) {
      const a=x+dx*t,b=z+dz*t;
      for (const side of [-1,1]) {
        const nx=side*dz/size,nz=-side*dx/size;
        const clear=d=>passable(a+d*nx,b+d*nz)&&!isWater(a+d*nx,b+d*nz);
        if (!clear(.35)||!clear(1.55)||!clear(2.65)||!clear(3.9)) continue;
        const y=groundAt(a,b);
        if(Math.abs(groundAt(a+nx*3,b+nz*3)-y)>.38)continue;
        return {id,type:pins.get(id)??types[id%types.length],x:a,z:b,y,nx,nz,yaw:Math.atan2(nx,nz)};
      }
    }
  }
  return null;
}

function doorKit(scene) {
  const frame=new Ornament();
  frame.box(0x102433,0,1.24,.09,2.48,2.48,.16);
  frame.box(0x283b43,0,2.45,.4,2.59,.14,.85);
  frame.box(0xadb5ac,0,.04,.26,2.54,.08,.55);
  for(const s of [-1,1]){
    frame.box(0x315364,.55*s,1.1,.19,1.03,2,.06);
    frame.box(0x557688,.55*s,1.54,.225,.97,.94,.015);
    frame.box(0xdfbc77,.15*s,1.04,.28,.045,.61,.06);
    frame.box(0xc1b9a4,1.15*s,1.13,.21,.08,2.2,.12);
  }
  const mesh=frame.instances(scene,limit);
  const labels={};
  const plane=new THREE.PlaneGeometry(2.52,.48).translate(0,2.29,.84);
  for(const [key,venue] of Object.entries(venues)){
    const map=canvasMap(512,96,(c,w,h)=>{
      c.fillStyle='#0a1c24';c.fillRect(0,0,w,h);
      c.fillStyle=venue.color;c.fillRect(0,h-7,w,7);
      c.font='800 56px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText(venue.name.toUpperCase(),w/2,h*.49,w-22);
    });
    const label=new THREE.InstancedMesh(plane,new THREE.MeshBasicMaterial({map,toneMapped:false}),limit);
    label.frustumCulled=false;scene.add(label);labels[key]=label;
  }
  return {mesh,labels};
}

export class Doors {
  cache=new Map();
  nearby=[];
  lastX=Infinity;
  lastZ=Infinity;
  constructor(scene){
    this.kit=doorKit(scene);
    this.destinations=[...pins.keys()].map(id=>this.get(id)).filter(Boolean);
  }
  get(id){
    if(!this.cache.has(id))this.cache.set(id,entrance(id));
    return this.cache.get(id);
  }
  localize(t){
    for(const [key,label] of Object.entries(this.kit.labels)){
      const venue=venues[key],map=label.material.map,c=map.image.getContext('2d');
      c.fillStyle='#0a1c24';c.fillRect(0,0,512,96);c.fillStyle=venue.color;c.fillRect(0,89,512,7);
      c.font='800 56px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText(t(venue.name).toUpperCase(),256,47,490);map.needsUpdate=true;
    }
  }
  update({x,z}){
    if(Math.abs(x-this.lastX)+Math.abs(z-this.lastZ)<12)return;
    this.lastX=x;this.lastZ=z;
    const nearby=[];
    for(const id of nearbyBuildingIds(x,z,110)){
      const door=this.get(id);
      if(!door)continue;
      door.distance=(door.x-x)**2+(door.z-z)**2;
      if(door.distance<110**2)nearby.push(door);
    }
    this.nearby=nearby.sort((a,b)=>a.distance-b.distance).slice(0,limit);
    const {mesh,labels}=this.kit;
    const meshes=[mesh,...Object.values(labels)];
    for(const m of meshes)m.count=0;
    for(const d of this.nearby){
      for(const m of [mesh,labels[d.type]])place(m,m.count++,d.x,d.y,d.z,1,d.yaw);
    }
    for(const m of meshes){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;}
  }
  closest({x,z}){
    let best=null,distance=2.55;
    for(const d of this.nearby){
      const dx=x-d.x,dz=z-d.z,range=Math.hypot(dx,dz);
      if(range<distance && dx*d.nx+dz*d.nz>0){best=d;distance=range;}
    }
    return best;
  }
}
