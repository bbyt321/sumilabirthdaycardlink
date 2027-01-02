import * as THREE from 'three';
import {district} from '../../districts.js';
import {canvasMap} from '../../festival-art.js';
import {seasonalSnow} from '../events/schedule.js';
import {daylight} from '../climate.js';
import {skyline, viewpoint} from './skyline.js';
import {windowZ} from './layout.js';

// An angular panorama covers the window and both ends of the balcony. Its
// reflection uses the same pixels, distorted along the wave crests.
const skyFragment=`
  varying vec3 direction;
  uniform sampler2D coast, led, noiseMap;
  uniform vec3 sky, horizon;
  uniform float time, night, overcast, mist, flash, harvest, show;
  vec3 billboard(vec2 p) {
    vec4 message=texture2D(led,p);
    float shimmer=.5+.5*sin(8.*p.x-3.*p.y-time*1.7);
    vec3 ribbon=mix(vec3(.015,.66,.66),vec3(.93,.085,.32),shimmer);
    return mix(ribbon*(.3+.7*smoothstep(.31,.5,abs(p.y-.5*shimmer))),message.rgb,message.a);
  }
  void main(){
    vec3 d=normalize(direction);
    float azimuth=atan(d.x,-d.z);
    float elevation=d.y/max(.001,length(d.xz));
    float height=elevation+.078;
    vec2 ripple=vec2(0.);
    float glow=0.;
    if(height<0.){
      vec2 p=vec2(azimuth*1.56,log(-elevation)*3.7);
      ripple=texture2D(noiseMap,p+time*vec2(.022,.047)).rg-.5;
      ripple+=.5*(texture2D(noiseMap,p*2.6-vec2(.025,.044)*time).gr-.5);
      ripple*=.54+overcast*.61;
      glow=smoothstep(.22,.5,ripple.y+.35*ripple.x);
    }
    float bearing=azimuth+ripple.x*.047;
    float above=abs(height)*(.83+.17*step(0.,height))+ripple.y*.036;
    float y=max(0.,elevation);
    vec3 color=mix(horizon,sky,1.-exp(-4.*y));
    vec2 clouds=d.xz/(y+.09)*.061+vec2(time*.003,0.);
    float haze=texture2D(noiseMap,clouds).b*.76+texture2D(noiseMap,clouds*3.1).b*.24;
    color=mix(color,horizon*(.75+.38*haze),smoothstep(.43-overcast*.21,.69,haze)*.79);
    float md=distance(d,normalize(vec3(.31,.275,-1.)));
    float r=mix(.029,.109,harvest);
    vec3 moon=mix(vec3(.72,.85,1.),vec3(1.,.56,.14),harvest);
    color+=moon*night*(1.-overcast*.73)*(1.5*(1.-smoothstep(r-.002,r,md))+.43*exp(-11.*md));
    if(above<.45 && abs(bearing)<1.8){
      vec2 uv=vec2(.5+bearing/3.6,above/.45);
      vec4 coastPixel=texture2D(coast,uv);
      vec3 city=coastPixel.rgb;
      float lit=smoothstep(.43,.85,max(city.r,max(city.g,city.b)));
      city=mix(city*.88+horizon*.09,city*(.16+lit*1.82),night);
      city+=show*.09*vec3(.25,.89,1.)*(1.+sin(time*5.+bearing*73.));
      city=mix(city,horizon,mist);
      vec2 signUV=vec2((bearing+.157)/.222+.5,(above-.012)/.0555);
      if(bearing>0.)signUV=vec2((bearing-.196)/.184+.5,(above-.008)/.046);
      if(all(greaterThan(signUV,vec2(0.))) && all(lessThan(signUV,vec2(1.))))city=billboard(signUV);
      color=mix(color,city,coastPixel.a);
    }
    if(height<0.){
      vec3 sea=mix(vec3(.025,.215,.26)+sky*.16,vec3(.004,.023,.059),night);
      float reflectivity=exp(2.65*height)*clamp(.42+ripple.x+.38*glow,0.,1.);
      color=mix(sea*(1.+ripple.y*.71),color,reflectivity)+glow*vec3(.11,.15,.19)*(1.-night*.82);
    }
    gl_FragColor=vec4(color+flash*.31,1.);
    #include <colorspace_fragment>
  }`;

function weatherNoise() {
  return canvasMap(256,256,(c,w,h)=>{
    const image=c.createImageData(w,h);
    for(let i=0;i<w*h*4;i+=4){
      image.data[i]=Math.random()*255;
      image.data[i+1]=Math.random()*255;
      image.data[i+2]=Math.random()*255;
      image.data[i+3]=255;
    }
    c.putImageData(image,0,0);
  });
}

function glass(parent) {
  const rain=canvasMap(256,256,(c,w,h)=>{
    for(let i=0;i<195;i++){
      const x=Math.random()*w,y=Math.random()*h,r=.6+Math.random()*1.9;
      c.fillStyle='#c8e8f635';c.fillRect(x-.48,y,.96,Math.random()*38);
      c.fillStyle='#183e5477';c.beginPath();c.ellipse(x,y,r,r*1.36,0,0,Math.PI*2);c.fill();
      c.fillStyle='#e1faffd0';c.fillRect(x-r*.52,y+r*.33,r,.9);
    }
  });
  rain.wrapS=rain.wrapT=THREE.RepeatWrapping;
  rain.repeat.set(2,1.64);
  const pane=new THREE.Mesh(new THREE.PlaneGeometry(4.93,3.97),new THREE.MeshBasicMaterial({
    map:rain,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  }));
  const other=new THREE.Mesh(pane.geometry,pane.material);
  pane.position.set(-3.91,2.045,windowZ);
  other.position.set(3.91,2.045,windowZ);
  const panes=new THREE.Group();panes.add(pane,other);parent.add(panes);
  const rail=new THREE.Mesh(new THREE.PlaneGeometry(12.7,.97),new THREE.MeshBasicMaterial({
    color:0x8de0ea,transparent:true,opacity:.095,depthWrite:false
  }));
  rail.position.set(0,.54,-6.26);parent.add(rail);
  return {rain,panes};
}

function precipitation(parent) {
  const points=new Float32Array(480*3);
  for(let i=0;i<points.length;i+=3){
    points[i]=Math.random()*24-12;
    points[i+1]=Math.random()*16;
    points[i+2]=-4.5-Math.random()*15;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
  const material=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},snow:{value:0},speed:{value:1}},transparent:true,depthWrite:false,
    vertexShader:`uniform float time,snow,speed;
    void main(){
      vec3 p=position;
      p.y=mod(p.y-time*speed,16.)-6.;
      p.x+=mix(-.13*p.y,.32*sin(time+position.y),snow);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(mix(158.,47.,snow)/max(1.,-eye.z),2.,22.);
    }`,
    fragmentShader:`uniform float snow;
    void main(){
      vec2 p=gl_PointCoord-.5;
      p.x=(p.x-p.y*.13)*mix(10.,1.,snow);
      gl_FragColor=vec4(.84,.94,1.,(.52+snow*.33)*(1.-smoothstep(.05,.48,length(p))));
    }`
  });
  const drops=new THREE.Points(geometry,material);
  drops.frustumCulled=false;parent.add(drops);
  return drops;
}

export class Vista {
  constructor(parent,game,door) {
    const view=viewpoint(door);
    this.coast=skyline(district.blocks ?? [],view);
    this.noise=weatherNoise();
    this.noise.colorSpace=THREE.NoColorSpace;
    this.noise.wrapS=this.noise.wrapT=THREE.RepeatWrapping;
    this.uniforms={
      coast:{value:this.coast},led:{value:game.world.displayTexture},noiseMap:{value:this.noise},
      sky:{value:new THREE.Color()},horizon:{value:new THREE.Color()},time:{value:0},night:{value:0},
      overcast:{value:0},mist:{value:0},harvest:{value:0},show:{value:0},flash:{value:0}
    };
    const dome=new THREE.Mesh(new THREE.SphereGeometry(4100,32,16),new THREE.ShaderMaterial({
      side:THREE.BackSide,depthWrite:false,uniforms:this.uniforms,
      vertexShader:`varying vec3 direction;
        void main(){
          direction=position-cameraPosition;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,fragmentShader:skyFragment
    }));
    dome.renderOrder=10;parent.add(dome);
    this.glass=glass(parent);
    this.drops=precipitation(parent);
    // The effects system fills the buffer once per frame, even when indoors.
    // This second view of the same buffer lives outside the room's disposal tree.
    const source=game.effects?.fireworks?.points;
    if(source){
      this.source=source;
      this.sparks=new THREE.Points(source.geometry,source.material);
      this.sparks.rotation.y=-view.yaw;
      this.sparks.position.set(-view.x,-91,-view.z).applyAxisAngle(new THREE.Vector3(0,1,0),-view.yaw);
      this.sparks.frustumCulled=false;
      parent.parent.add(this.sparks);
    }
  }

  update(game,time,lights) {
    const {weather,festivals:f,scene,state:{operation:op}}=game;
    const {clock,active}=f;
    const storm=weather==='storm',wet=storm||weather==='rain',fog=weather==='fog';
    const snow=seasonalSnow(clock,op.snow,weather);
    const u=this.uniforms;
    u.sky.value.copy(scene.background);
    u.horizon.value.copy(scene.fog?.color ?? scene.background);
    u.led.value=game.world.displayTexture;
    u.time.value=time;
    u.show.value=Number(f.showing);
    u.harvest.value=Number(active==='midAutumn');
    u.overcast.value=storm?1:wet?.73:weather==='cloud'?.55:0;
    u.mist.value=fog?.69:storm?.34:wet?.23:.055;
    u.flash.value=Number(storm && game.environment?.flash===true);
    const choice=game.previewWeather||op.environment;
    if(this.seconds!==clock.seconds || this.choice!==choice){
      this.seconds=clock.seconds;this.choice=choice;
      const [from,to,weight]=daylight(this.seconds);
      this.baseNight=['night','sunset','day'].includes(choice) ? Number(choice==='night') :
        THREE.MathUtils.lerp(Number(from==='night'),Number(to==='night'),weight);
    }
    u.night.value=THREE.MathUtils.lerp(this.baseNight,1,game.environment?.mix ?? Number(f.night===true));
    lights.daylight.intensity=(2.16-1.37*u.night.value)*(1-.41*u.overcast.value)+2*u.flash.value;
    lights.fill.intensity=1.94-.48*u.night.value;
    this.glass.panes.visible=wet;
    this.glass.rain.offset.y=time*.089%1;
    this.drops.visible=wet||snow;
    if(this.drops.visible){
      const flurry=snow&&!wet;
      const particles=game.quality?.particles??.6;
      const uniforms=this.drops.material.uniforms;
      uniforms.snow.value=Number(flurry);
      uniforms.time.value=time;
      uniforms.speed.value=flurry?1.32:storm?17:11;
      this.drops.geometry.setDrawRange(0,Math.floor((storm?480:flurry?205:336)*particles));
    }
    if(this.sparks)this.sparks.visible=this.source.visible;
  }

  dispose() {
    this.sparks?.removeFromParent();
    this.noise.dispose();this.coast.dispose();
  }
}
