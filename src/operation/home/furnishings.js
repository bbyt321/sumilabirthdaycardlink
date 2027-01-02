import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Ornament, canvasMap, TAU} from '../../festival-art.js';
import {furniture, napSpot, windowZ} from './layout.js';

const walnut=0x734535, honey=0xbc8055, oak=0xe0ad77, brass=0xeabb70, dark=0x273d43;
const ivory=0xffefd5, spruce=0x28605d, lagoon=0x418b89, rose=0xd96258, saffron=0xf7b64b;
const halfPi=Math.PI/2;

function cushion(p,color,x,y,z,w,h,d,r,...angles) {
  p.part(new RoundedBoxGeometry(w,h,d,2,r),color,x,y,z,...angles);
}

// Bake the grain, the woven rug and furniture contact shadows into one floor draw.
function flooring(parent) {
  const map=canvasMap(1024,1024,(c,w,h)=>{
    c.fillStyle='#714e37';c.fillRect(0,0,w,h);
    const tones=['#c69163','#cd9566','#d6a072','#c08a60','#d5a67c'];
    for(let row=0;row<52;row++) {
      for(let x=-(row*79%198);x<w;x+=198){
        const y=row*20;
        c.fillStyle=y<192?'#97664c':tones[Math.floor(Math.random()*tones.length)];
        c.fillRect(x,y,197,19.4);
        for(let i=0;i<22;i++){
          c.fillStyle=i%2?'#fff4ce19':'#65341d14';
          c.fillRect(x+Math.random()*108,y+Math.random()*18,12+Math.random()*75,.9);
        }
      }
    }
    c.save();c.translate(545,541);
    c.beginPath();c.roundRect(-244,-177,488,354,44);c.fillStyle='#f1dabc';c.fill();c.clip();
    for(const [x,y,r,tint] of [[-95,103,167,'#579892'],[116,-107,148,'#e29b64'],[234,122,163,'#bd6051']]){
      c.fillStyle=tint;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
    }
    c.strokeStyle='#fff6d9a8';c.lineWidth=2;
    for(let i=0;i<12;i++){
      c.beginPath();c.moveTo(-267,-130+i*13);c.bezierCurveTo(-28,-184+i*13,21,185+i*8,270,18+i*13);c.stroke();
    }
    c.strokeStyle='#f6ecd2';c.lineWidth=4;c.beginPath();c.roundRect(-234,-167,468,334,36);c.stroke();
    c.fillStyle='#622f1b13';for(let i=-178;i<180;i+=3)c.fillRect(-244,i,488,1);
    c.restore();
    c.save();c.scale(w/12.8,h/12.66);c.translate(6.4,6.33);
    for(const o of furniture){
      c.save();c.translate(o.x,o.z);c.scale(o.w*.8+.17,o.d*.8+.17);
      const shade=c.createRadialGradient(0,0,.14,0,0,1);
      shade.addColorStop(0,'#311d22ba');shade.addColorStop(.65,'#391c2250');shade.addColorStop(1,'#391c2200');
      c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    }
    c.restore();
  });
  map.anisotropy=4;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(12.8,12.66),new THREE.MeshStandardMaterial({map,roughness:.67}));
  floor.rotation.x=-halfPi;
  parent.add(floor);
}

function plant(p,x,y,z,size) {
  p.drum(ivory,x,y+.235*size,z,.32*size,.24*size,.47*size,16);
  p.drum(walnut,x,y+.476*size,z,.285*size,.29*size,.017*size);
  p.ring(brass,x,y+.39*size,z,.31*size,.018*size);
  for(let i=0;i<10;i++){
    const a=i*2.4, length=(.32+.053*(i%5))*size;
    p.ball([0x256f58,0x51946b,0x82ac6c][i%3],x+Math.cos(a)*.21*size,y+.48*size+length*.74,
      z-Math.sin(a)*.21*size,.11*size,length,.05*size,-.62+.09*(i%5),0,a);
  }
}

function shell(p,lit) {
  p.box(walnut,0,-.12,0,12.88,.23,12.69);
  p.box(0xf7ead4,0,4.28,1.2,12.8,.16,10.35);
  p.box(0x48736f,0,2.1,6.4,12.8,4.2,.14);
  p.box(walnut,0,1.43,6.275,2.18,2.86,.12);
  p.box(0x2d5155,0,1.39,6.20,1.97,2.77,.054);
  p.box(brass,0,1.47,6.14,1.71,2.33,.033);
  p.box(0x335c60,0,1.47,6.11,1.66,2.28,.036);
  p.box(brass,-.72,1.21,6.03,.045,.43,.13);
  p.box(honey,2.4,.38,5.83,1.3,.76,.68);
  p.box(oak,2.4,.77,5.83,1.34,.05,.73);
  plant(p,2.44,.8,5.82,.57);
  for(const s of [-1,1]) {
    p.box(s===1?0xe6ccb0:0x8aa49c,s*6.47,2.1,1.2,.14,4.2,10.35);
    p.box(walnut,s*6.36,.095,1.2,.08,.19,10.35);
    p.box(walnut,s*3.75,.095,6.27,5.3,.19,.12);
    p.box(honey,s*6.14,4.02,1.2,.52,.36,10.35);
    lit.box(0xffdb93,s*5.85,4.06,1.2,.05,.06,10.23);
    for(let i=0;i<14;i++)p.box(i%3?walnut:honey,s*6.34,2.16,-3.8+i*.121,.106,4.08,.086);
    for(const x of [1.44,3.93,6.36]) p.box(dark,s*x,2.05,windowZ,.068,4.1,.126);
    p.box(dark,s*3.9,.065,windowZ,4.98,.13,.135);
    p.box(brass,s*1.52,1.1,windowZ+.1,.04,.52,.06);
    for(let i=0;i<9;i++){
      const x=s*(5.26+i*.123);
      p.drum(i%2?0xd5ac88:0xf9d7aa,x,2.07,windowZ+.21+.045*Math.cos(i*3),.098,.123,4,8);
    }
    p.box(dark,s*6.36,.52,-5.09,.048,1.04,.048);
    p.box(brass,s*6.36,1.04,-5.09,.053,.046,2.36);
    p.box(walnut,s*3.45,.29,-5.73,1.75,.58,.64);
    for(let i=0;i<8;i++){
      const x=s*3.45-.74+.21*i;
      p.ball(i%2?0x55876a:0x449073,x,.6,-5.73,.21,.22,.22);
      p.ball(i%3?0xf1ab78:0xffddab,x,.79,-5.71,.076,.058,.074);
    }
    for(const z of [-1.2,2.2,5]){
      p.drum(brass,3*s,4.16,z,.19,.19,.09,16);
      lit.drum(ivory,3*s,4.1,z,.15,.15,.025,16);
    }
  }
  p.box(dark,0,4.08,windowZ,12.82,.24,.18);
  p.box(brass,0,.01,windowZ,12.7,.02,.12);
  p.box(dark,0,.075,-6.27,12.8,.15,.093);
  p.box(brass,0,1.04,-6.27,12.8,.04,.044);
  for(const x of [-6.35,-4.6,-2.3,2.3,4.6,6.35])p.box(dark,x,.53,-6.27,.045,1.04,.045);
  plant(p,-5.83,0,-3.05,1.06);
}

function lounge(p,lit) {
  const x=4.18,z=-2.03;
  for(const side of [-1,1]){
    for(const end of [-1,1])p.drum(walnut,x+side*1.4,.12,z+end*.4,.06,.044,.24);
    cushion(p,spruce,x+side*1.48,.47,z,.31,.65,1.17,.13);
    cushion(p,lagoon,x+side*.655,.735,z-.41,1.30,.72,.32,.13,0,-.14);
    cushion(p,0x57a298,x+side*.655,.425,z+.088,1.304,.22,.928,.097);
    cushion(p,side===1?rose:saffron,x+side*1.056,.78,z+.03,.48,.49,.213,.085,side*.18,-.22);
  }
  cushion(p,spruce,x,.257,z,3.2,.232,1.16,.09);
  p.box(brass,x,.176,z+.573,3.03,.026,.016);
  p.ball(0xe29262,napSpot.x,.11,napSpot.z,.524,.114,.536);
  p.ring(0xfbd691,napSpot.x,.17,napSpot.z,.427,.046);
  p.drum(dark,5.83,.046,-.71,.24,.28,.092);
  p.drum(brass,5.83,1.03,-.71,.024,.024,1.94);
  lit.drum(0xffd7a0,5.83,2.04,-.71,.235,.365,.44,24);
  for(const y of [1.82,2.26])p.ring(brass,5.83,y,-.71,y<2?.365:.235,.014);
}

function bedroom(p,lit) {
  const x=-4.93;
  p.box(walnut,x,.206,3.9,2.64,.375,3.32);
  cushion(p,0x44665c,x,1.0,5.47,2.72,.862,.212,.106);
  for(let i=-4;i<=4;i++)cushion(p,spruce,x+i*.289,.994,5.35,.267,.814,.102,.05);
  cushion(p,ivory,x,.492,3.9,2.61,.32,3.24,.144);
  cushion(p,0xf0a37e,x,.646,3.49,2.71,.30,2.56,.12);
  for(let i=-5;i<=5;i++)cushion(p,0xe79070,x+.239*i,.739,3.49,.235,.139,2.48,.068);
  cushion(p,0xffdbb5,x,.774,4.54,2.73,.19,.39,.082);
  for(const side of [-1,1])cushion(p,ivory,x+.592*side,.857,5,1.104,.347,.593,.147,0,.29);
  cushion(p,spruce,x,.786,2.8,2.74,.112,.73,.052);
  for(const z of [2.56,2.61,3,3.05])p.box(brass,x,.847,z,2.67,.012,.026);
  p.box(walnut,5.89,1.544,3.80,.83,3.088,3.1);
  for(const side of [-1,1]){
    const z=3.80+side*1.074;
    for(let i=-4;i<=4;i++)p.box(i%2?honey:oak,5.448,1.571,z+.105*i,.068,2.94,.094);
    p.box(brass,5.39,1.381,z-side*.326,.087,.63,.033);
    lit.box(0xffdfac,5.391,1.56,3.8+side*.587,.035,2.78,.027);
  }
  p.box(brass,5.43,1.56,3.8,.093,2.81,1.13);
  p.box(0x95bcc0,5.374,1.56,3.8,.022,2.72,1.04);
  for(const [y,h] of [[1.78,.17],[2.05,.043],[.951,.064]])p.box(0xcce1de,5.357,y,3.8,.01,h,1.077,0,-.31);
  for(const z of [2.51,4.99]){
    p.box(walnut,-6.247,2.28,z,.285,.083,.96);
    plant(p,-6.13,2.32,z,.47);
  }
}

function deskAndRadio(p,lit) {
  p.box(honey,-3.87,.825,-2.68,2.42,.135,.93);
  p.box(oak,-3.87,.882,-2.68,2.46,.056,.96);
  for(const side of [-1,1]){
    const x=-3.87+side*.965;
    p.box(walnut,x,.42,-2.68,.327,.791,.751);
    for(let i=0;i<3;i++){
      p.box(honey,x,.204+i*.23,-2.291,.323,.216,.04);
      p.ball(brass,x,.21+i*.23,-2.246,.034);
    }
    p.box(brass,-3.87+side*.74,1.27,-2.997,.038,.74,.086);
  }
  p.box(walnut,-3.87,1.647,-2.954,2.032,1.342,.126);
  p.box(brass,-3.87,1.647,-2.882,1.976,1.282,.052);
  p.box(ivory,-3.87,1.647,-2.843,1.918,1.232,.04);
  for(let i=0;i<3;i++)p.box([lagoon,ivory,rose][i],-3.085,.94+i*.063,-2.52,.38,.06,.331,0,0,i*.16);
  p.drum(brass,-4.83,.947,-2.46,.153,.164,.06);
  p.drum(brass,-4.83,1.144,-2.46,.017,.017,.43);
  lit.ball(0xffde9e,-4.83,1.397,-2.46,.159);
  p.box(walnut,-5.9,.35,1,.86,.7,1.41);
  p.box(oak,-5.9,.704,1,.895,.07,1.44);
  cushion(p,honey,-5.84,.96,1,.49,.45,1.04,.068);
  cushion(p,dark,-5.578,.955,1,.061,.388,.974,.025);
  for(const side of [-1,1]){
    const z=1+side*.315;
    for(const [radius,color,offset] of [[.159,brass,0],[.141,0x342f34,.012],[.094,0x595759,.021],[.047,dark,.033]]){
      p.drum(color,-5.532+offset,.953,z,radius,radius,.031,18,0,0,halfPi);
    }
    p.drum(brass,-5.75,1.21,1+.089*side,.045,.045,.052);
  }
  for(let i=-3;i<=3;i++)lit.box(0xffda9f,-5.537,.96,1+.028*i,.024,.041+.061*Math.abs(Math.cos(i*2)),.012);
}

function telescope(parent) {
  const p=new Ornament();
  for(let i=0;i<3;i++){
    const a=i*TAU/3;
    p.drum(dark,.142*Math.cos(a),.503,-.142*Math.sin(a),.027,.039,1.04,8,.28,0,a);
  }
  p.drum(brass,0,1.05,0,.062,.062,.354);
  for(const [z,r,l,c] of [[.28,.065,.17,dark],[.061,.102,.407,brass],[-.165,.117,.17,dark],[-.282,.139,.12,brass],[-.35,.113,.02,0x458997]]){
    p.drum(c,0,1.276-z*.2,z,r,r,l,18,0,halfPi+.197);
  }
  return p.mesh(parent,.85,0,-5.76);
}

export function furnish(parent) {
  const p=new Ornament(), lit=new Ornament();
  flooring(parent);
  shell(p,lit);
  lounge(p,lit);
  bedroom(p,lit);
  deskAndRadio(p,lit);
  p.mesh(parent);
  lit.mesh(parent,0,0,0,true);
  const scope=telescope(parent);
  const radio=new Ornament();
  radio.ball(0x88ffc9,0,0,0,.029);
  const led=radio.mesh(parent,-5.522,1.092,1,true);
  const fill=new THREE.HemisphereLight(0xfff6ee,0xffc7a0,1.74);
  const daylight=new THREE.DirectionalLight(0xffedd4,2.16);
  daylight.position.set(2,5,-4);
  parent.add(fill,daylight);
  for(const [x,y,z] of [[-4.82,1.58,-2.21],[5.38,1.92,-.71],[-3.4,2.68,4.64]]){
    const lamp=new THREE.PointLight(0xffc176,6,5.2,2);
    lamp.position.set(x,y,z);parent.add(lamp);
  }
  return {led,scope,daylight,fill};
}
