import * as THREE from 'three';

// Three firing lanes, at most six overlapping volleys, up to three samples per spark.
const capacity=3*6*128*3;
const goldenAngle=Math.PI*(3-Math.sqrt(5));

export function harbourSparks(scene,shapes){
  const geometry=new THREE.BufferGeometry();
  const positions=new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  const colors=new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',colors);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true,toneMapped:false,
    vertexShader:`varying vec3 tint;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.0);
        tint=color;
        gl_PointSize=clamp(2350.0*projectionMatrix[1][1]/max(-eye.z,1.0),3.0,18.0);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec3 tint;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(tint,exp(-24.0*r)+.18*exp(-10.0*r));
        #include <colorspace_fragment>
      }`
  });
  const points=new THREE.Points(geometry,material);
  points.visible=false;points.frustumCulled=false;
  points.name='Harbour fireworks';scene.add(points);
  const primary=new THREE.Color(),accent=new THREE.Color();
  let count=0;
  function spark(x,y,z,tint,power){
    positions.setXYZ(count,x,y,z);
    colors.setXYZ(count,tint.r*power,tint.g*power,tint.b*power);
    count++;
  }
  function shell(cue,quality){
    const {x,y,z,lift,age,index,pattern,radius}=cue;
    primary.setHex(cue.color);accent.setHex(cue.accent);
    // Evaluate the flight from its age so a newly opened view can join mid-burst.
    const flight=age-lift;
    if(flight<.32){
      const tail=Math.ceil(42*quality);
      for(let j=0;j<tail;j++){
        const u=(age-.32*j/tail)/lift;
        if(u<0||u>1)continue;
        spark(x+Math.sin(u*12)*.55,y*u*(1.55-.55*u),z,accent,2*(1-j/tail));
      }
    }
    if(flight<0)return;
    const dots=shapes[pattern];
    const n=Math.ceil((dots?.length?128:104)*quality);
    const trails=quality>.75?3:quality>.35?2:1;
    const willow=pattern==='willow';
    for(let i=0;i<n;i++){
      const u=(i+.5)/n;
      const life=2.5+.72*Math.sin(i*17.3+index);
      if(flight>=life)continue;
      const a=goldenAngle*i+index;
      const ring=pattern==='ring';
      const vertical=willow?.1+.9*u:2*u-1;
      const reach=Math.sqrt(1-vertical*vertical);
      const dot=dots?.[Math.floor(u*dots.length)];
      let dx=Math.cos(a)*reach,dy=vertical,dz=Math.sin(a)*reach;
      if(dot||ring){
        // An upright plane across the harbour, facing Central.
        const horizontal=dot?dot[0]*1.47:Math.cos(u*Math.PI*2);
        dx=.56*horizontal;dz=.83*horizontal;
        dy=dot?dot[1]*1.6:Math.sin(u*Math.PI*2);
      }
      const tint=i%5?primary:accent;
      const speed=pattern==='peony'&&i%3===0?.48:1;
      const fade=Math.min(1,(life-flight)*1.6)*(.9+.2*Math.sin(17*flight+i));
      for(let j=0;j<trails;j++){
        const t=flight-j*(willow?.095:.045);
        if(t<0)break;
        const r=radius*speed*(1-Math.exp(-1.62*t));
        const fall=(willow?10:5)*t*t;
        spark(x+dx*r+1.6*t,y+dy*r-fall,z+dz*r,tint,fade/(1+2*j));
      }
    }
  }
  function update(cues,quality=1){
    count=0;
    for(const cue of cues)shell(cue,THREE.MathUtils.clamp(quality,0,1));
    points.visible=count>0;
    geometry.setDrawRange(0,count);
    if(!count)return;
    for(const attr of [positions,colors]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*3);attr.needsUpdate=true;
    }
  }
  return {points,update};
}
