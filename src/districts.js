import * as THREE from 'three';
import {layout} from './layout.js';
import {MAP_SCALE,scaleDistrict} from './map-scale.js';

const buildings=new Map(), coast=new Map(), markings=new Map();
const cell=(x,z)=>Math.floor(x/40)*1024+Math.floor(z/40);
export const district={};
const keyFor=(x,z)=>Math.floor(x/160)*1024+Math.floor(z/160);

function insert(table,key,value){
  let elements=table.get(key);
  if(!elements)table.set(key,elements=[]);
  elements.push(value);
}

function indexRow(table,points,from,step,margin,value){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let i=from;i<points.length;i+=2){
    left=Math.min(left,points[i]);right=Math.max(right,points[i]);
    top=Math.min(top,points[i+1]);bottom=Math.max(bottom,points[i+1]);
  }
  for(let i=Math.floor((left-margin)/step);i<=Math.floor((right+margin)/step);i++){
    for(let j=Math.floor((top-margin)/step);j<=Math.floor((bottom+margin)/step);j++)insert(table,i*1024+j,value);
  }
}

export function groundAt(x,z){
  const {step,columns,values}=district.terrain;
  const u=(x-district.bounds[0])/step,v=(z-district.bounds[1])/step;
  const i=Math.min(columns-2,Math.max(0,Math.floor(u))),j=Math.min(values.length/columns-2,Math.max(0,Math.floor(v)));
  const a=u-i,b=v-j,k=i+j*columns;
  return a+b<=1 ? values[k]*(1-a-b)+values[k+1]*a+values[k+columns]*b :
    values[k+columns+1]*(a+b-1)+values[k+1]*(1-b)+values[k+columns]*(1-a);
}

function nearEdge(x,z,a,b,c,d,r){
  if(x<Math.min(a,c)-r||x>Math.max(a,c)+r||z<Math.min(b,d)-r||z>Math.max(b,d)+r)return false;
  const u=c-a,v=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
  return (a+t*u-x)**2+(b+t*v-z)**2<r*r;
}

function overlaps(poly,x,z,r){
  let hit=false;
  for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
    const a=poly[j],b=poly[j+1],c=poly[i],d=poly[i+1];
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))hit=!hit;
    if(nearEdge(x,z,a,b,c,d,r))return true;
  }
  return hit;
}

export function isWater(x,z,margin=0){
  let wet=true;
  const edges=coast.get(Math.floor(z/40));
  if(edges)for(const edge of edges){
    const a=edge[0],b=edge[1],c=edge[2],d=edge[3];
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))wet=!wet;
    if(margin&&nearEdge(x,z,a,b,c,d,Math.abs(margin)))return margin<0;
  }
  return wet;
}

function blocked(x,z,height,r,camera=false){
  const row=buildings.get(cell(x,z));
  if(row)for(const obj of row){
    if(obj[0]>height&&(!camera||obj[0]>.7)&&overlaps(obj[1],x,z,r))return true;
  }
  return false;
}

export function passable(x,z,height=0,mode='foot'){
  if(mode==='boat')return isWater(x,z,1.68);
  const driving=mode==='car';
  if(driving&&isWater(x,z,-1.22))return false;
  return !blocked(x,z,height,driving?1.22:.18);
}

export function nearbyBuildingIds(x,z,radius){
  const ids=new Set();
  for(let i=Math.floor((x-radius)/40);i<=Math.floor((x+radius)/40);i++){
    for(let j=Math.floor((z-radius)/40);j<=Math.floor((z+radius)/40);j++){
      const row=buildings.get(i*1024+j);
      if(row)for(const [,,id] of row)if(id!==undefined)ids.add(id);
    }
  }
  return ids;
}

export function stopCamera(target,desired){
  const x=desired.x-target.x,y=desired.y-target.y,z=desired.z-target.z;
  const steps=Math.ceil(Math.hypot(x,y,z)*4);
  for(let i=1;i<=steps;i++){
    const t=i/steps,a=target.x+x*t,b=target.z+z*t,h=target.y+y*t-groundAt(a,b);
    const belowSurface=h<.065 && (!isWater(a,b) || h<-.29);
    if(belowSurface||blocked(a,b,h,.08,true)){
      desired.lerp(target,1-Math.max(.09,(i-1)/steps));
      return true;
    }
  }
  return false;
}

export async function indexMap(){
  const res=await fetch('/hk-map.json');
  if(!res.ok)throw Error('Missing offline map');
  Object.assign(district,scaleDistrict(await res.json()));
  buildings.clear();coast.clear();markings.clear();
  for(const poly of district.land){
    for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
      const edge=[poly[j],poly[j+1],poly[i],poly[i+1]];
      for(let k=Math.floor((Math.min(edge[1],edge[3])-3)/40);k<=Math.floor((Math.max(edge[1],edge[3])+3)/40);k++)insert(coast,k,edge);
    }
  }
  district.blocks.forEach(([h,poly],id)=>indexRow(buildings,poly,0,40,2,[h,poly,id]));
  for(const [,h,poly] of district.roofParts)indexRow(buildings,poly,0,40,2,[h,poly]);
  for(const [a,b,c,d,h] of layout.blocks){
    const shape=[a,b,c,b,c,d,a,d];
    indexRow(buildings,shape,0,40,2,[h,shape]);
  }
  for(const [name,w,d,h] of [['Seat',2.55,.62,.92],['Lantern',.26,.26,5.7],['Palm',.4,.4,6],['Garden',6,1.72,.74],['Mooring',.4,.4,.55],['Lifesaver',.18,.16,1.55]]){
    for(const [x,z,a,s] of layout.props[name]||[]){
      const shape=[];
      for(const [u,v] of [[-w,-d],[w,-d],[w,d],[-w,d]]){
        shape.push(x+(u*Math.cos(a)+v*Math.sin(a))*s*MAP_SCALE/2,z+(-u*Math.sin(a)+v*Math.cos(a))*s*MAP_SCALE/2);
      }
      indexRow(buildings,shape,0,40,2,[h*s,shape]);
    }
  }
  for(const p of district.parks)indexRow(markings,p,0,160,0,{width:0,p});
  for(const p of district.roads)indexRow(markings,p,1,160,14,{width:p[0],p});
  district.chart=new Image();district.chart.src='/harbour-chart.webp';
  await district.chart.decode();
}

// Cache static contact shadows and lamp footprints in two channels of a 64 m patch.
function streetLighting(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),map=new THREE.CanvasTexture(canvas);
  const center=new THREE.Vector2(Infinity,Infinity);
  const sizes={Seat:[2,.89],Garden:[4.3,1.66],Lantern:[.72,.72],Mooring:[.55,.55],
    Palm:[1.28,1.28],Lifesaver:[.42,.42],Rail:[3.85,.35]};
  function paint(x,z,angle,w,h,light=false){
    ctx.save();ctx.translate(x,z);ctx.rotate(-angle);ctx.scale(w,h);
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,light?'#00ff00':'#e00000');
    gradient.addColorStop(.47,light?'#006300':'#810000');
    gradient.addColorStop(1,'#000');ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function update(x,z){
    if(Math.max(Math.abs(center.x-x),Math.abs(center.y-z))<10)return;
    center.set(Math.round(x/8)*8,Math.round(z/8)*8);
    ctx.setTransform(4,0,0,4,128-center.x*4,128-center.y*4);
    ctx.globalCompositeOperation='copy';ctx.fillStyle='#000';ctx.fillRect(center.x-32,center.y-32,64,64);
    ctx.globalCompositeOperation='lighter';
    for(const [name,[w,h]] of Object.entries(sizes))for(const [a,b,angle] of layout.props[name]){
      if(Math.abs(a-center.x)>40||Math.abs(b-center.y)>40)continue;
      paint(a,b,angle,w*MAP_SCALE,h*MAP_SCALE);
      if(name==='Lantern')paint(a+1.2*Math.sin(angle),b+1.2*Math.cos(angle),angle,5.4,5.4,true);
    }
    map.needsUpdate=true;
  }
  return {map,center,update};
}

// Streets and parks use the ground mesh's actual elevation. Mask channels encode
// asphalt, grass and painted lines, independently of the close-up surface detail.
export function streetSurface(material,{granite,asphalt,wear},lampPower,wet){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  const lighting=streetLighting();
  material.map=null;
  material.metalness=0;
  const anchor=new THREE.Vector2(Infinity,Infinity);
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{districtMask:{value:map},maskOrigin:{value:anchor},
      pavement:{value:granite},tarmac:{value:asphalt},stains:{value:wear},lampPower,wet,
      lightMask:{value:lighting.map},lightOrigin:{value:lighting.center}});
    shader.vertexShader='varying vec3 groundPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n groundPos=position;');
    shader.fragmentShader=`varying vec3 groundPos;
      uniform sampler2D districtMask, pavement, tarmac, stains, lightMask;
      uniform vec2 maskOrigin, lightOrigin;
      uniform float lampPower,wet;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 rel=(groundPos.xz-maskOrigin)/512.;
      vec4 pattern=texture2D(districtMask,vec2(.5+rel.x,.5-rel.y));
      float weight=pattern.a*(1.-smoothstep(.36,.49,max(abs(rel.x),abs(rel.y))));
      vec2 uv=groundPos.xz*.25;
      vec4 stone=texture2D(pavement,uv);
      vec4 grit=texture2D(tarmac,uv*1.29);
      float stain=texture2D(stains,groundPos.xz*.058).b;
      float lawn=max(weight*pattern.g,smoothstep(23.,45.,groundPos.y));
      float road=weight*pattern.r;
      vec4 surface=mix(stone,grit,max(lawn,road));
      vec3 graniteColor=mix(vec3(.27,.275,.28),vec3(.39,.345,.28),stain);
      vec3 turf=mix(vec3(.035,.098,.029),vec3(.21,.28,.068),stain);
      vec3 rock=mix(graniteColor,turf,lawn);
      rock=mix(rock,vec3(.058,.064,.073),road);
      rock=mix(rock,vec3(.78,.735,.56),pattern.b*weight*(.72+.28*stain));
      diffuseColor.rgb=rock*pow(max(.07,surface.b)*mix(1.76,2.16,max(lawn,road)),1.62)*(.77+.45*stain);
      vec2 local=(groundPos.xz-lightOrigin)/64.;
      vec2 shade=texture2D(lightMask,vec2(.5+local.x,.5-local.y)).rg*
        (1.-smoothstep(.3,.49,max(abs(local.x),abs(local.y))));
      diffuseColor.rgb*=1.-.61*shade.r;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.55,.23)*lampPower*shade.g;
    `).replace('#include <roughnessmap_fragment>',`
      float dampness=wet*(1.-lawn)*smoothstep(.05,.68,stain);
      float roughnessFactor=mix(clamp(surface.a+.18*(stain-.5)+.23*lawn,.32,1.),.09,dampness);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.57+vec3(.025,.04,.061),dampness);
    `).replace('#include <normal_fragment_maps>',`
      vec2 slope=(surface.rg*2.-1.)*(1.-smoothstep(12.,48.,length(vViewPosition)));
      normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
    `);
  };
  return (x,z)=>{
    lighting.update(x,z);
    if(Math.max(Math.abs(anchor.x-x),Math.abs(anchor.y-z))<112)return;
    anchor.set(Math.round(x/80)*80,Math.round(z/80)*80);
    const ox=anchor.x-256,oz=anchor.y-256,rows=new Set();
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
      const cellRows=markings.get(keyFor(ox+i*160,oz+j*160));
      if(cellRows)for(const row of cellRows)rows.add(row);
    }
    ctx.setTransform(2,0,0,2,-ox*2,-oz*2);
    ctx.clearRect(ox,oz,512,512);
    ctx.lineJoin='round';ctx.lineCap='round';
    const areas=new Path2D(), lanes=new Path2D(),roads=new Map();
    for(const {width,p} of rows){
      const start=width?1:0;
      if(width&&!roads.has(width))roads.set(width,new Path2D());
      const path=width?roads.get(width):areas;
      path.moveTo(p[start],p[start+1]);
      if(width>=6*MAP_SCALE)lanes.moveTo(p[1],p[2]);
      for(let i=start+2;i<p.length;i+=2){
        path.lineTo(p[i],p[i+1]);
        if(width>=6*MAP_SCALE)lanes.lineTo(p[i],p[i+1]);
      }
      if(!width)path.closePath();
    }
    ctx.fillStyle='#00ff00';ctx.fill(areas);
    ctx.setLineDash([]);
    for(const [w,path] of roads){
      ctx.strokeStyle='#000';ctx.lineWidth=Math.abs(w)+.85;ctx.stroke(path);
    }
    for(const [w,path] of roads)if(w>0){ctx.strokeStyle='#ff0000';ctx.lineWidth=w;ctx.stroke(path);}
    ctx.lineCap='butt';ctx.strokeStyle='#ff00ff';ctx.lineWidth=.28;ctx.setLineDash([3.6,5.4]);ctx.stroke(lanes);
    map.needsUpdate=true;
  };
}
