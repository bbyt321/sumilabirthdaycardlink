import * as THREE from 'three';

// One panoramic skyline profile, rebuilt only after moving to a new viewpoint.
// Each texel represents the highest roof intersecting that bearing. This keeps
// water and glass independent of the main framebuffer and its resolution.
export function skyline(blocks){
  const width=1024, pixels=new Uint8Array(width*4);
  const texture=new THREE.DataTexture(pixels,width,1);
  texture.wrapS=THREE.RepeatWrapping;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  const displays=[];
  // The otherwise unused alpha channel records a signed warm/cool intensity.
  // Each exported display contributes one indexed quad, regardless of batching.
  function addDisplays(geometry){
    const {index,attributes:{position,normal,uv}}=geometry;
    const aspect=new THREE.Float32BufferAttribute(new Float32Array(position.count),1);
    const panel=new THREE.Float32BufferAttribute(new Float32Array(position.count*4),4);
    const point=new THREE.Vector3();
    for(let i=0;i<index.count;i+=6){
      const bounds=new THREE.Box3();
      for(let j=0;j<6;j++)bounds.expandByPoint(point.fromBufferAttribute(position,index.getX(i+j)));
      const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(point);
      const first=index.getX(i),tile=Math.floor(uv.getX(first)*2)+2*Math.floor(uv.getY(first)*4);
      const width=Math.hypot(size.x,size.z);
      for(let j=0;j<6;j++){
        const vertex=index.getX(i+j);
        aspect.setX(vertex,width/size.y);
        panel.setXYZW(vertex,center.x,center.y,center.z,size.y);
      }
      displays.push({center,nx:normal.getX(first),nz:normal.getZ(first),width,
        strength:Math.min(1,.36+size.y*.013)*([1,2,4,6].includes(tile)?1:-1)});
    }
    geometry.setAttribute('displayAspect',aspect);
    geometry.setAttribute('displayPanel',panel);
  }
  const roofs=[];
  for(const [height,poly] of blocks){
    if(height<15)continue;
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(let j=0;j<poly.length;j+=2){
      x0=Math.min(x0,poly[j]);x1=Math.max(x1,poly[j]);
      z0=Math.min(z0,poly[j+1]);z1=Math.max(z1,poly[j+1]);
    }
    roofs.push((x0+x1)*.5,(z0+z1)*.5,height,Math.min(85,(x1-x0+z1-z0)*.24));
  }
  const buildings=new Float32Array(roofs);
  let lastX=Infinity,lastZ=Infinity;
  function update({x,z}){
    if((x-lastX)**2+(z-lastZ)**2<32**2)return;
    lastX=x;lastZ=z;
    pixels.fill(0);
    const scale=width/(Math.PI*2);
    for(let i=0;i<buildings.length;i+=4){
      const dx=buildings[i]-x,dz=buildings[i+1]-z,h=buildings[i+2];
      const dd=dx*dx+dz*dz;
      if(dd>3660**2||dd<45**2||dd>h*h*3600)continue;
      const distance=Math.sqrt(dd),mid=Math.atan2(dx,dz)*scale;
      const half=Math.max(.55,scale*buildings[i+3]/distance);
      const roof=Math.min(255,Math.round(h/distance*255));
      for(let j=Math.ceil(mid-half);j<=mid+half;j++){
        const k=(j&(width-1))*4;
        if(roof<=pixels[k])continue;
        pixels[k]=roof;
        pixels[k+1]=(i*37+151)%251;
        pixels[k+2]=Math.round(255/(1+distance*.0007));
      }
    }
    for(let j=3;j<pixels.length;j+=4)pixels[j]=128;
    for(const {center,nx,nz,width:w,strength} of displays){
      const dx=center.x-x,dz=center.z-z,d=Math.hypot(dx,dz);
      if(d<25||d>3000)continue;
      const facing=-(nx*dx+nz*dz)/d;
      if(facing<.1)continue;
      const mid=Math.atan2(dx,dz)*scale,half=1.5+scale*w*facing*.64/d;
      for(let j=Math.ceil(mid-half);j<=mid+half;j++){
        const k=(j&(width-1))*4+3;
        const glow=strength*(1-Math.abs(j-mid)/half)*facing*(1-d/3400);
        if(Math.abs(glow)*127>Math.abs(pixels[k]-128))pixels[k]=128+Math.round(127*glow);
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,update,addDisplays};
}

// All inputs and outputs here are linear. The same horizon is sampled by
// street-level paint, vehicle windows, tower glazing and the sea.
export const reflectionShader=`
  uniform sampler2D roofMap;
  uniform vec3 sky, horizon, water;
  uniform float night;
  vec3 harbourReflection(vec3 ray,float blur,float sparkle){
    float bearing=atan(ray.x,ray.z)*.15915494;
    vec3 roof=texture2D(roofMap,vec2(bearing,.5)).rgb;
    float rise=max(ray.y,0.)/max(length(ray.xz),.15);
    float tower=(1.-smoothstep(roof.r-blur,roof.r+blur,rise))*smoothstep(.0,.035,roof.r);
    vec3 air=mix(horizon,sky,1.-exp(-3.7*rise));
    vec3 wall=mix(horizon*.52,sky*.14+water*.35,roof.b)*(.55+.45*roof.g);
    vec3 glow=mix(vec3(.12,.64,1.),vec3(1.,.44,.135),smoothstep(.26,.71,roof.g));
    wall+=glow*night*roof.b*(.034+sparkle*(.25+.75*roof.g));
    vec3 reflected=mix(air,wall,tower);
    return mix(water*.42,reflected,smoothstep(-.13,.005,ray.y));
  }
`;
