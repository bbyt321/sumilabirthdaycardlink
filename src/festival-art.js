import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU=Math.PI*2, gold=0xffbf37, rose=0xff476f, mint=0x42e6c9, cream=0xfff5da, red=0xcd1734;
export const pastels=[0xff8bbb,0x8cebd2,0xffdb78,0xb899ff,0x8fcfff];
const lit=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,side:THREE.DoubleSide});
const glow=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
const matrix=new THREE.Matrix4(), color=new THREE.Color();

// Bake a multi-colour prototype once. Each repeated prototype is one instanced draw.
export class Ornament {
  parts=[];
  part(geo,c,x,y,z,roll=0,pitch=0,yaw=0) {
    geo=geo.index?geo.toNonIndexed():geo;
    geo.deleteAttribute('uv');
    geo.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x,y,z);
    const attr=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    color.setHex(c);
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,color.r,color.g,color.b);
    geo.setAttribute('color',attr);
    this.parts.push(geo);
  }
  box(c,x,y,z,w,h,d,...rot) { this.part(new THREE.BoxGeometry(w,h,d),c,x,y,z,...rot); }
  ball(c,x,y,z,w,h=w,d=w,...rot) {this.part(new THREE.SphereGeometry(1,10,6).scale(w,h,d),c,x,y,z,...rot);}
  drum(c,x,y,z,top,base,height,segments=12,...rot) {this.part(new THREE.CylinderGeometry(top,base,height,segments),c,x,y,z,...rot);}
  ring(c,x,y,z,r,t,vertical=false) {this.part(new THREE.TorusGeometry(r,t,5,24),c,x,y,z,0,vertical?0:Math.PI/2);}
  star(c,x,y,z,r) {
    const shape=new THREE.Shape();
    for(let i=0;i<10;i++){
      const a=i*TAU/10, s=i%2?r*.47:r;
      shape[i?'lineTo':'moveTo'](Math.sin(a)*s,Math.cos(a)*s);
    }
    this.part(new THREE.ExtrudeGeometry(shape,{depth:r*.15,bevelEnabled:false}),c,x,y,z);
  }
  geometry(){return mergeGeometries(this.parts);}
  mesh(parent,x=0,y=0,z=0,bright=false) {
    const mesh=new THREE.Mesh(this.geometry(),bright?glow:lit);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  instances(parent,count,bright=false) {
    const mesh=new THREE.InstancedMesh(this.geometry(),bright?glow:lit,count);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    return mesh;
  }
}

export function place(mesh,index,x,y,z,scale=1,yaw=0) {
  matrix.makeRotationY(yaw);
  const a=matrix.elements;
  a[0]*=scale;a[2]*=scale;a[5]*=scale;a[8]*=scale;a[10]*=scale;
  mesh.setMatrixAt(index,matrix.setPosition(x,y,z));
}

export function disposeTree(root) {
  if(!root)return;
  root.removeFromParent();
  root.traverse(obj=>{
    if(obj.isInstancedMesh)obj.dispose();
    if(!obj.isSprite)obj.geometry?.dispose();
    if(obj.material && obj.material!==glow && obj.material!==lit){
      obj.material.map?.dispose();obj.material.dispose();
    }
  });
}

export function canvasMap(w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint?.(canvas.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

export function sign(parent,text,w,h,x,y,z,yaw=0,bg='#b42440',ink='#ffe6a1') {
  const map=canvasMap(768,128,(ctx,W,H)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.strokeRect(7,7,W-14,H-14);
    ctx.font='bold 76px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;
    ctx.fillText(text,W/2,H/2,W-50);
  });
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  mesh.position.set(x,y,z);mesh.rotation.y=yaw;parent.add(mesh);
}

export function presents() {
  const p=new Ornament();
  p.box(rose,0,.48,0,1,.96,1);p.box(red,0,.9,0,1.08,.21,1.08);
  p.box(gold,0,.52,0,.19,1.04,1.1);p.box(gold,0,.52,0,1.1,1.04,.19);
  for(const s of [-1,1])p.ball(gold,.16*s,1.12,0,.19,.095,.07,s*.4);
  p.ball(cream,0,1.1,0,.09);
  return p;
}

export function rabbit(p,x=0,y=0,z=0){
  p.ball(cream,x,y+.82,z,.69,.86,.65);
  p.ball(cream,x,y+1.75,z,.77,.72,.71);
  for(const s of [-1,1]){
    p.ball(cream,x+s*.32,y+2.65,z,.255,.8,.22,-s*.19);
    p.ball(0xffa2b7,x+s*.32,y+2.65,z+.114,.137,.64,.125,-s*.19);
    p.ball(0x462442,x+s*.29,y+1.83,z+.641,.074);
    p.ball(rose,x+s*.4,y+1.62,z+.594,.12,.06,.038);
    p.ball(cream,x+s*.4,y+.18,z+.32,.29,.18,.41);
  }
  p.ball(rose,x,y+1.64,z+.709,.084,.05,.051);
  p.ball(cream,x,y+.57,z-.68,.25);
}

export function zongzi(p,x,y,z){
  p.drum(0x286245,x,y+.22,z,.015,.37,.48,3,0,0,.4);
  p.drum(0x589451,x,y+.21,z,.015,.35,.48,3,0,0,.16);
  p.drum(0xffda8f,x,y+.19,z,.235,.28,.052,3,0,0,.4);
  p.box(cream,x,y+.22,z,.026,.492,.035,.55);
}

export function balloon(p,x,y,z,tint){
  p.ball(tint,x,y,z,.58,.73,.58);
  p.ball(cream,x-.24,y+.29,z+.42,.09,.15,.042,-.4);
  p.drum(tint,x,y-.76,z,.03,.113,.13,6);
  p.drum(cream,x,y-1.6,z,.013,.013,1.63,5);
}

function ears(p) {
  p.ring(cream,0,0,0,.88,.1);
  for(const s of [-1,1]) {
    p.ball(cream,s*.63,1,0,.37,1.24,.23,-s*.21);
    for(const side of [-1,1])p.ball(0xff82aa,s*.63,1.07,side*.121,.23,.96,.13,-s*.21);
  }
}

function coneHat(p,c,trim=cream) {
  p.drum(c,0,.73,0,.07,.96,1.62);p.ring(trim,0,0,0,.9,.15);p.ball(trim,0,1.6,0,.24);
  for(let i=0;i<7;i++)p.ball(trim,.61*Math.cos(TAU*i/7),.54,.61*Math.sin(TAU*i/7),.094);
}

export function dress(model,dog,item) {
  const data=model.userData;
  disposeTree(data.accessory);
  data.accessory=null;
  if(!item)return;
  const p=new Ornament();
  let parent=dog?data.bones.Head:data.bones.Root;
  let y=dog?.151:.282,z=dog?.025:.228,scale=dog?.081:.1;
  if(item==='bunnyEars') ears(p);
  if(item==='partyHat') coneHat(p,0x3ea3e4,gold);
  if(item==='santaHat') {
    p.drum(red,0,.49,0,.49,.96,1.14,14,-.19);
    p.ball(red,-.48,.93,0,.64,.35,.45,.32);p.ball(cream,-1.01,.62,0,.29);
    for(let i=0;i<16;i++)p.ball(cream,.92*Math.sin(TAU*i/16),0,.92*Math.cos(TAU*i/16),.245);
  }
  if(item==='birthdayCrown') {
    p.drum(gold,0,.18,0,1,.92,.48,24);p.ring(0xffe185,0,0,0,.95,.08);
    for(let i=0;i<8;i++) {
      const a=TAU*i/8,x=Math.cos(a),z=Math.sin(a);
      p.drum(gold,x,.64,z,.035,.37,.72,5);p.ball(i%2?mint:rose,x,1.02,z,.13);
    }
  }
  if(item==='goldenRibbon') {
    for(const s of [-1,1]){
      p.ball(gold,s*.65,.22,0,.72,.51,.27,s*.18);
      p.box(0xff9c24,s*.48,-.43,-.3,.4,1,.095,s*.63);
    }
    p.ball(0xffe791,0,.18,.05,.36);
  }
  if(item==='heartSunglasses') {
    y=dog?.074:.181;z=dog?.145:.385;
    p.box(rose,0,0,0,1.2,.12,.13);
    const heart=new THREE.Shape();heart.moveTo(0,-.55);
    heart.bezierCurveTo(-1,.24,-.38,.75,0,.32);heart.bezierCurveTo(.38,.75,1,.24,0,-.55);
    for(const s of [-1,1]) {
      const yaw=dog?s*.16:s*1.09, x=dog?s*.71:s*1.23;
      for(const b of [1.12,.89])p.part(new THREE.ExtrudeGeometry(heart,{depth:b>1?.1:.13,bevelEnabled:false}).scale(b,b,1),b>1?rose:0x522446,x,0,0,0,0,yaw);
      p.box(rose,s*1.3,0,-.89,.09,.1,1.6);
    }
  }
  if(item==='miniCape'||item==='winterScarf') {
    parent=data.bones.Root;y=dog?.253:.153;z=dog?.067:.144;scale=dog?.135:.15;
    if(item==='winterScarf') {
      for(let i=0;i<5;i++){
        const t=(i-2)*.105;
        p.part(new THREE.TorusGeometry(1.033,.125,7,26),i===1?cream:red,0,dog?t:0,dog?0:t,0,dog?TAU/4:0);
      }
      for(let i=0;i<7;i++)p.box(i%3?red:cream,.94,.04-i*.114,.2-i*.065,.24,.13,.32,.14);
    } else {
      p.box(red,0,.89,-.9,2.14,.11,2.28,-.035,-.14);
      p.box(gold,0,.74,-2.02,2.18,.13,.1);p.ball(gold,0,1.04,0,.21);
      p.part(new THREE.ConeGeometry(.37,.06,5),gold,0,1.01,-.81);
    }
  }
  const mesh=p.mesh(parent,0,y,z);
  mesh.scale.setScalar(scale);mesh.name=item;data.accessory=mesh;
}

export function costume(kappa,festival) {
  const data=kappa.userData;
  disposeTree(data.costume);data.costume=null;
  const p=new Ornament();
  if(festival==='birthday') {
    coneHat(p,rose,gold);
    for(const geo of p.parts)geo.scale(.49,.49,.49).translate(-1.08,.05,0);
    p.drum(cream,0,.27,0,.73,.73,.53,16);p.ring(rose,0,.36,0,.71,.09);
    p.drum(mint,0,.78,0,.07,.07,.54);p.ball(gold,0,1.15,0,.09,.18,.09);
  } else if(festival==='lny') {
    p.ball(red,0,.38,0,1.25,.86,1);p.ring(gold,0,.17,0,1.13,.17);
    p.ball(gold,0,1.29,0,.33);
    for(const s of [-1,1]){
      p.box(0x392031,1.59*s,.55,0,1.21,.16,.36,s*.3);p.ball(gold,2.22*s,.74,0,.22);
    }
  } else if(festival==='easter') {
    ears(p);for(const geo of p.parts)geo.scale(1.48,.93,1);
    p.ring(mint,-2.15,-3.3,-1.65,.88,.085,true);
    for(let i=-2;i<=2;i++){
      p.box(cream,-2.15+i*.26,-3.3,-1.65,.024,1.35,.03);
      p.box(cream,-2.15,-3.3+i*.26,-1.65,1.35,.024,.03);
    }
    p.box(gold,-2.15,-4.9,-1.65,.12,1.6,.12);
  } else if(festival==='midAutumn') {
    p.drum(0xc57125,0,.24,0,.75,.76,.46,16);
    for(let i=0;i<12;i++)p.drum(0xe69739,Math.sin(i*TAU/12)*.74,.24,Math.cos(i*TAU/12)*.74,.17,.17,.47,7);
    p.ring(gold,0,.48,0,.48,.06);p.star(gold,0,.5,0,.35);
  } else if(festival==='christmas') coneHat(p,0x079863,red);
  else return;
  data.costume=p.mesh(kappa,0,3.15,0);data.costume.scale.setScalar(.37);
}
