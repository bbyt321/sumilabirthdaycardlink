import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Actors keep their animated joints. Pack their rigid pieces into one vertex-coloured draw.
const actorPaint = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76,side:THREE.DoubleSide});
export function batchActor(root, moving=[]) {
  const parts=[];
  for (const mesh of [...root.children]) {
    if (!mesh.isMesh || moving.includes(mesh)) continue;
    mesh.updateMatrix();
    const geo=mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrix);
    geo.deleteAttribute('uv');
    const color=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    const {r,g,b}=mesh.material.color;
    for(let i=0;i<color.count;i++) color.setXYZ(i,r,g,b);
    geo.setAttribute('color',color);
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
  gradient.addColorStop(0,'rgba(28,14,26,.65)');
  gradient.addColorStop(1,'rgba(28,14,26,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.3,2.8),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false
  }));
  mesh.rotation.x=-Math.PI/2;
  scene.add(mesh);
  return mesh;
}

export class Effects {
  constructor(scene) {
    this.pool=Array.from({length:256},()=>({position:new THREE.Vector3(),velocity:new THREE.Vector3(),color:new THREE.Color(),life:0}));
    this.next=0;
    this.matrix=new THREE.Matrix4();
    this.mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial(),this.pool.length);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled=false;
    this.mesh.count=0;
    this.wave=new THREE.Mesh(new THREE.TorusGeometry(1,.023,5,48), new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));
    this.wave.rotation.x=-Math.PI/2;
    this.wave.visible=false;
    scene.add(this.mesh,this.wave);
  }

  shock(p,color,radius) {
    this.wave.visible=true;
    this.wave.position.set(p.x,.13,p.z);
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
      if(type==='firework') {
        item.velocity.set(Math.cos(a)*speed,Math.sin(a)*speed,(Math.random()-.5)*radius);
        item.gravity=4.2;
        item.size=.45;
        item.life=2.6;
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
      item.velocity.y-=item.gravity*dt;
      p.addScaledVector(item.velocity,dt);
      const cuke=item.type==='cucumber';
      if(cuke && !item.hit) {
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
      this.matrix.makeScale(cuke?2*s:s,s,s).setPosition(p);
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
