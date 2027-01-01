import * as THREE from 'three';

// One panoramic skyline profile, rebuilt only after moving to a new viewpoint.
// Each texel represents the highest roof intersecting that bearing. This keeps
// water and glass independent of the main framebuffer and its resolution.
export function skyline(blocks){
  const width=1024, pixels=new Uint8Array(width*4);
  const texture=new THREE.DataTexture(pixels,width,1);
  texture.wrapS=THREE.RepeatWrapping;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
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
      if(dd>3400**2||dd<45**2||dd>h*h*3600)continue;
      const distance=Math.sqrt(dd),mid=Math.atan2(dx,dz)*scale;
      const half=Math.max(.55,scale*buildings[i+3]/distance);
      const roof=Math.min(255,Math.round(h/distance*255));
      for(let j=Math.ceil(mid-half);j<=mid+half;j++){
        const k=(j&(width-1))*4;
        if(roof<=pixels[k])continue;
        pixels[k]=roof;
        pixels[k+1]=(i*37+151)%251;
        pixels[k+2]=Math.round(255/(1+distance*.0007));
        pixels[k+3]=255;
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,update};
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
