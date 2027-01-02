import * as THREE from 'three';
import {skyline,reflectionShader} from './reflections.js';

const common = `
  uniform sampler2D noiseMap;
  uniform vec3 sun, lightDir;
  uniform float time, harvest, twilight, squall;
  varying vec3 world;
`+reflectionShader;
const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function atmosphere(scene,noise,blocks) {
  const coast=skyline(blocks);
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  const uniforms={ noiseMap:{value:noise},roofMap:{value:coast.texture}, time:{value:0}, night:{value:0},harvest:{value:0},twilight:{value:0},
    wake:{value:new THREE.Vector4()},squall:{value:0},
    sky:{value:new THREE.Color()}, horizon:{value:new THREE.Color()}, water:{value:new THREE.Color()},
    sun:{value:new THREE.Color()}, lightDir:{value:new THREE.Vector3()} };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5400,32,18),new THREE.ShaderMaterial({
    uniforms, side:THREE.BackSide, depthWrite:false,
    vertexShader:`varying vec3 world;
    void main(){ world=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: common+`
    void main(){
      vec3 d=normalize(world);
      float y=max(0.,d.y);
      float align=max(0.,dot(d,lightDir));
      vec3 color=mix(horizon,sky,1.-exp(-3.7*y));
      vec2 uv=d.xz/(y+.08)*vec2(.075,.113)+vec2(time*.0007,0.);
      float mist=texture2D(noiseMap,uv).b*.72+texture2D(noiseMap,uv*3.3).b*.19+texture2D(noiseMap,uv*8.1).b*.09;
      float clouds=smoothstep(.43,.72,mist+.33*squall)*smoothstep(.026,.22,y);
      vec3 cloud=mix(horizon,vec3(1.4,1.26,1.18),.3*(1.-night));
      color=mix(color,cloud*(.61+smoothstep(.44,.71,mist)*.55),clouds*.84);
      color+=(1.-harvest)*sun*(pow(align,8.)*.38+pow(align,150.)*.83+smoothstep(.99971,.99984,align)*5.)*(1.-clouds*.56);
      color=mix(color,mix(vec3(.072,.017,.098),vec3(.001,.003,.022),smoothstep(0.,.5,y)),twilight);
      if(harvest>.5){
        float md=distance(d,normalize(vec3(.31,.275,-1.)));
        float maria=texture2D(noiseMap,d.xy*3.).b;
        color+=vec3(1.,.48,.085)*(.37*exp(-10.*md)+(1.55+.85*maria)*(1.-smoothstep(.109,.111,md)));
      }
      gl_FragColor=vec4(color,1.);
    `+finish
  }));
  sky.renderOrder=10;
  // Concentrate water vertices near the camera to preserve depth at paw and fin height.
  const geo=new THREE.PlaneGeometry(2,2,92,92);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  const expand=t=>t*(5+5600*t**4);
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,expand(pos.getX(i)),0,expand(pos.getZ(i)));
  geo.computeBoundingSphere();
  const sea=new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms,
    vertexShader:common+`
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      vec3 displaced=position;
      float swell=.025*sin(dot(world.xz,vec2(.53,.77))+time*1.42)+.017*sin(dot(world.xz,vec2(1.13,-.34))-time*1.8);
      displaced.y+=swell*(1.+2.8*squall)*(1.-smoothstep(8.,68.,length(position.xz)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(displaced,1.);
    }`,
    fragmentShader:common+`
    uniform vec4 wake;
    void main(){
      vec3 view=normalize(cameraPosition-world);
      vec2 p=world.xz;
      vec2 wind=mat2(.86,.51,-.51,.86)*p;
      vec3 swell=texture2D(noiseMap,wind*vec2(.014,.033)+time*vec2(.005,.012)).rgb;
      vec2 wave=texture2D(noiseMap,p*vec2(.048,.093)-time*vec2(.012,.03)).rg-.5;
      vec2 riffle=texture2D(noiseMap,wind.yx*vec2(.31,.165)+time*vec2(.06,-.045)).gr-.5;
      vec2 ripple=(swell.rg-.5)+wave*(.65+.45*squall)+riffle*(.32+.62*squall);
      float foam=0.;
      if(wake.z>0.){
        vec2 offset=(p-wake.xy)/wake.z;
        float radius=length(offset+wave*.26+riffle*.18);
        float band=1.-smoothstep(.48,1.73,radius);
        float crest=sin(radius*15.-time*5.8+riffle.x*3.4);
        ripple+=offset*crest*band*.12;
        foam=band*smoothstep(.79,1.3,crest+riffle.y*1.7)*wake.w*.75;
      }
      vec3 n=normalize(vec3(ripple.x*.34,1.,ripple.y*.42));
      vec3 r=reflect(-view,n);
      float f=pow(1.-clamp(dot(n,view),0.,1.),3.);
      float spec=clamp(dot(r,lightDir),0.,1.);
      float shimmer=smoothstep(.045,.24,ripple.y+.32*ripple.x)*(.26+.74*swell.b);
      vec3 reflected=harbourReflection(r,.018,shimmer);
      float bearing=atan(r.x,r.z)*.15915494;
      float led=texture2D(roofMap,vec2(bearing,.5)).a*2.-256./255.;
      reflected+=mix(vec3(.018,.47,1.),vec3(1.,.105,.086),step(0.,led))*abs(led)*
        (.17+.95*night)*shimmer*(1.-smoothstep(.04,.25,abs(r.y)));
      vec3 color=mix(water*(.63+.64*swell.b),reflected,.12+.79*f);
      color+=sun*(pow(spec,39.)*.19+pow(spec,510.)*(1.65+shimmer*3.));
      color=mix(color,horizon,foam);
      color=mix(color,horizon,smoothstep(950.,3900.,length(cameraPosition-world)));
      color=mix(color,vec3(.014,.01,.054)+color*.3,twilight);
      color+=harvest*vec3(.86,.41,.069)*(.044+shimmer*.5*pow(max(dot(r,normalize(vec3(.31,.275,-1.))),0.),16.));
      gl_FragColor=vec4(color,1.);
    `+finish
  }));
  scene.add(sky,sea);
  return {
    uniforms,
    addDisplays:coast.addDisplays,
    wake(p,radius,strength){uniforms.wake.value.set(p.x,p.z,radius,strength);},
    festival(key){uniforms.harvest.value=key==='midAutumn'?1:0;},
    twilight(value){uniforms.twilight.value=value;},
    setTheme(theme,palette) {
      const night=theme==='night';
      uniforms.night.value=palette.night??Number(night);
      uniforms.water.value.setHex(palette.water);
      uniforms.sky.value.setHex(palette.sky);
      uniforms.horizon.value.setHex(palette.fog);
      uniforms.sun.value.setHex(palette.sun).multiplyScalar(1.5-1.12*uniforms.night.value);
      uniforms.lightDir.value.fromArray(palette.direction).normalize();
    },
    update(camera,time) {
      coast.update(camera.position);
      uniforms.time.value=time;
      sky.position.copy(camera.position);
      sea.position.set(camera.position.x,-.36,camera.position.z);
    }
  };
}
