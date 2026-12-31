import * as THREE from 'three';

const common = `
  uniform sampler2D noiseMap;
  uniform vec3 sky, horizon, sun, water, lightDir;
  uniform float time, night, shore;
  varying vec3 world;
`;
const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function atmosphere(scene,noise,shore) {
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  const uniforms={ noiseMap:{value:noise}, time:{value:0}, shore:{value:shore}, night:{value:0},
    sky:{value:new THREE.Color()}, horizon:{value:new THREE.Color()}, water:{value:new THREE.Color()},
    sun:{value:new THREE.Color()}, lightDir:{value:new THREE.Vector3()} };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1150,32,18),new THREE.ShaderMaterial({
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
      color+=sun*(pow(align,7.)*.63+pow(align,120.)*.85+smoothstep(.99961,.99975,align)*5.);
      gl_FragColor=vec4(color,1.);
    `+finish
  }));
  sky.renderOrder=10;
  const geo=new THREE.PlaneGeometry(2300,shore*2+1,180,62);
  geo.rotateX(-Math.PI/2);
  const sea=new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms,
    vertexShader:common+`
    void main(){
      world=position;
      world.y=-.36+sin(world.x*.15+world.z*.21+time*1.2)*.066+sin(world.z*.43-time)*.045;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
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
      float u=floor((p.x+r.x*(220.-sign(r.z)*p.y)/max(.2,abs(r.z)))/8.);
      float h=fract(sin(mod(u,60.)*12.62)*726.1);
      float tower=1.-smoothstep(.02,.18,abs(r.y)-h*.14);
      reflected=mix(reflected,water*.65+sky*.17,tower*.68);
      float shimmer=smoothstep(.59,.92,h+abs(ripple.x))*clamp(.2+2.3*ripple.y,.05,1.);
      reflected+=mix(vec3(.05,.52,.82),vec3(1.,.54,.22),step(.8,h))*night*tower*shimmer*.69;
      vec3 color=mix(water,reflected,.26+.65*f);
      color+=sun*(pow(spec,19.)*.30+pow(spec,350.)*2.7);
      float foam=smoothstep(shore-1.5,shore,abs(p.y)+ripple.x*1.4);
      color+=vec3(.35,.52,.48)*foam*(.42+ripple.y);
      color=mix(color,horizon,smoothstep(320.,1000.,length(cameraPosition-world)));
      gl_FragColor=vec4(color,1.);
    `+finish
  }));
  scene.add(sky,sea);
  return {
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
    }
  };
}
