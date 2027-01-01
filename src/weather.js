import * as THREE from 'three';

const common = `
  uniform sampler2D noiseMap;
  uniform vec3 sky, horizon, sun, water, lightDir;
  uniform float time, night, harvest, twilight;
  varying vec3 world;
`;
const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function atmosphere(scene,noise) {
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  const uniforms={ noiseMap:{value:noise}, time:{value:0}, night:{value:0},harvest:{value:0},twilight:{value:0},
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
      float mist=texture2D(noiseMap,uv).b*.82+texture2D(noiseMap,uv*3.3).b*.18;
      float clouds=smoothstep(.42,.68,mist)*smoothstep(.03,.23,y);
      color=mix(color,mix(horizon,vec3(1.4,1.26,1.18),.28*(1.-night)),clouds*.66);
      color+=(1.-harvest)*sun*(pow(align,7.)*.63+pow(align,120.)*.85+smoothstep(.99961,.99975,align)*5.);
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
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:common+`
    void main(){
      vec3 view=normalize(cameraPosition-world);
      vec2 p=world.xz;
      vec2 ripple=texture2D(noiseMap,p*vec2(.026,.055)+time*vec2(.01,.007)).rg-.5;
      ripple+=texture2D(noiseMap,p.yx*vec2(.10,.045)-time*vec2(.02,.01)).gr*.58-.29;
      vec3 n=normalize(vec3(ripple.x*.35,1.,ripple.y*.51));
      vec3 r=reflect(-view,n);
      float f=pow(1.-clamp(dot(n,view),0.,1.),3.);
      float spec=clamp(dot(r,lightDir),0.,1.);
      vec3 reflected=mix(horizon,sky,clamp(r.y*2.,0.,1.));
      float u=floor((p.x+r.x*650./max(.2,abs(r.z))+ripple.y*166.+ripple.x*72.)/18.);
      float h=fract(sin(mod(u,60.)*12.62)*726.1);
      float tower=1.-smoothstep(.02,.18,abs(r.y)-h*.14);
      reflected=mix(reflected,water*.65+sky*.17,tower*.68);
      float shimmer=smoothstep(.59,.92,h+abs(ripple.x))*clamp(.2+2.3*ripple.y,.05,1.);
      reflected+=mix(vec3(.05,.52,.82),vec3(1.,.54,.22),step(.8,h))*night*tower*shimmer*.42;
      vec3 color=mix(water,reflected,.26+.65*f);
      color+=sun*(pow(spec,19.)*.30+pow(spec,350.)*2.7);
      color=mix(color,horizon,smoothstep(950.,3900.,length(cameraPosition-world)));
      color=mix(color,vec3(.014,.01,.054)+color*.3,twilight);
      color+=harvest*vec3(.86,.41,.069)*(.044+shimmer*.5*pow(max(dot(r,normalize(vec3(.31,.275,-1.))),0.),16.));
      gl_FragColor=vec4(color,1.);
    `+finish
  }));
  scene.add(sky,sea);
  return {
    festival(key){uniforms.harvest.value=key==='midAutumn'?1:0;},
    twilight(value){uniforms.twilight.value=value;},
    setTheme(theme,palette) {
      const night=theme==='night';
      uniforms.night.value=night?1:0;
      uniforms.water.value.setHex(palette.water);
      uniforms.sky.value.setHex(palette.sky);
      uniforms.horizon.value.setHex(palette.fog);
      uniforms.sun.value.setHex(palette.sun).multiplyScalar(night ? .38 : 1.5);
      uniforms.lightDir.value.set(.48,theme==='day' ? .76 : .245,-.86).normalize();
    },
    update(camera,time) {
      uniforms.time.value=time;
      sky.position.copy(camera.position);
      sea.position.set(camera.position.x,-.36,camera.position.z);
    }
  };
}
