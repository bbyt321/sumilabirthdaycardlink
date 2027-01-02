import * as THREE from 'three';
import {Ornament, TAU, canvasMap, disposeTree} from '../../festival-art.js';

const gold=0xf2b84b, red=0xc42f32, jade=0x278464, pink=0xff89a9, cream=0xfff2d1;

function fairyLights(p,glow) {
  for(let i=0;i<39;i++){
    const x=-5.32+i*.28, y=3.86-.27*Math.abs(Math.sin(i*Math.PI/19));
    p.box(0x805333,x,y,-3.67,.286,.012,.01,-.12*Math.sin(i*TAU/19));
    glow.ball(i%3?0xffcd6c:cream,x,y-.052,-3.67,.038,.06,.038);
  }
}

function birthday(p,glow) {
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=side*(5.37-.28*i), y=2.54+.36*(i%2)-.11*i, z=-2.78-.2*i;
    p.drum(gold,x,y/2+.33,z,.006,.006,y-.9,5);
    p.ball([pink,gold,0xffc4cd][i],x,y,z,.205,.265,.21);
    p.ball(cream,x-.066,y+.119,z+.165,.032,.061,.024,-.35);
  }
  p.drum(cream,0,.912,0,.27,.27,.025,22);
  p.drum(pink,0,1.023,0,.205,.205,.214,20);
  p.drum(cream,0,1.117,0,.214,.214,.06,20);
  for(let i=0;i<8;i++)p.ball(red,.153*Math.cos(i*TAU/8),1.163,.153*Math.sin(i*TAU/8),.032,.04,.032);
  for(const x of [-.055,.055]){
    p.drum(gold,x,1.219,0,.014,.014,.16,8);
    glow.ball(0xffbe3c,x,1.35,0,.026,.06,.026);
    glow.ball(cream,x,1.332,.015,.017,.034,.015);
  }
}

function springCouplets(parent) {
  for(const side of [-1,1]){
    const map=canvasMap(96,512,(ctx,w,h)=>{
      ctx.fillStyle='#b12326';ctx.fillRect(0,0,w,h);ctx.fillStyle=ctx.strokeStyle='#ffdc77';
      ctx.strokeRect(5,5,w-10,h-10);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 78px serif';
      [...(side<0?'恭喜發財':'新年快樂')].forEach((ch,i)=>ctx.fillText(ch,48,76+120*i));
    });
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(.31,1.65),new THREE.MeshBasicMaterial({map,toneMapped:false}));
    panel.position.set(side*1.44,1.951,-3.84);parent.add(panel);
  }
}

function candyTray(p) {
  p.drum(red,0,.954,0,.259,.235,.089,8);
  p.ring(gold,0,.996,0,.238,.012);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    p.box(gold,.116*Math.sin(a),1,.116*Math.cos(a),.006,.028,.229,0,0,a);
    p.ball([gold,cream,jade,pink][i%4],.16*Math.sin(a+.39),1.014,.16*Math.cos(a+.39),.047);
  }
}

function easter(p) {
  p.ball(cream,0,1.03,0,.124,.157,.112);
  p.ball(cream,0,1.198,0,.128,.114,.106);
  for(const s of [-1,1]){
    p.ball(cream,s*.057,1.35,0,.036,.127,.032,-s*.15);
    p.ball(pink,s*.057,1.35,.023,.018,.091,.014,-s*.15);
    p.ball(0x3f2936,s*.051,1.21,.098,.012);
    p.ball(s===1?0x77d9bb:pink,s*.194,.999,.1,.073,.1,.072);
    p.ring(cream,s*.194,1.01,.1,.071,.008);
  }
  p.ball(pink,0,1.173,.108,.016);
}

function dragonBoat(p) {
  p.ball(jade,0,.971,0,.304,.061,.084);
  p.box(red,0,1.019,0,.556,.025,.157);
  p.ball(gold,.273,1.073,0,.079,.11,.05,-.36);
  p.ball(red,.333,1.117,.002,.069,.031,.036);
  p.ball(0x272738,.281,1.134,.047,.011);
  for(let i=-2;i<=2;i++)p.box(gold,i*.081,.994,.073,.021,.174,.015,-.68,-.38);
  for(const x of [-.12,.12]){
    p.drum(0x679741,x,.974,.188,0,.09,.142,4);
    p.box(cream,x,.972,.188,.012,.124,.117);
  }
}

function midAutumn(p,glow) {
  for(const x of [-1.69,1.69,-4.31,4.31]){
    const y=Math.abs(x)<2?3.08:2.66;
    p.drum(gold,x,(4.2+y)/2,-3.59,.009,.009,4.2-y);
    glow.ball(0xffa943,x,y,-3.59,.205,.252,.205);
    for(const off of [-.22,0,.22])p.ring(red,x,y+off,-3.59,off?.113:.208,.013);
    p.drum(red,x,y-.334,-3.59,.019,.046,.21);
  }
  p.box(red,0,.953,0,.429,.09,.351);
  p.box(gold,0,1.003,0,.436,.019,.36);
  for(const x of [-.098,.098])for(const z of [-.08,.08]){
    p.drum(0xcc7942,x,1.048,z,.073,.073,.073,12);
    p.ring(0xf8bc60,x,1.085,z,.051,.005);
  }
}

function christmas(p,glow) {
  p.drum(gold,0,1.019,0,.149,.114,.231);
  for(let i=0;i<3;i++){
    const y=1.135+i*.204,r=.333-i*.069;
    p.drum(i%2?jade:0x13624c,0,y+.164,0,.014,r,.42,14);
    for(let j=0;j<8;j++){
      const a=j*TAU/8+i*.34;
      glow.ball(j%2?0xff6254:0xffd966,r*.85*Math.cos(a),y+.022,r*.85*Math.sin(a),.029);
    }
  }
  glow.star(0xffdb72,0,1.945,0,.11);
}

const decor={birthday,nye:fairyLights,lny:candyTray,easter,dragonBoat,midAutumn,christmas};

export class Decorations {
  root=new THREE.Group();

  constructor(parent) {
    parent.add(this.root);
  }

  set(active) {
    if(this.active===active)return;
    this.active=active;
    for(const child of [...this.root.children])disposeTree(child);
    if(!Object.hasOwn(decor,active))return;
    if(active==='lny')springCouplets(this.root);
    const p=new Ornament(),glow=new Ornament();
    decor[active](p,glow);
    // Tabletop ornaments are authored about the centre of the card desk.
    // Hanging decorations are already in room coordinates.
    const offset=new THREE.Vector3(-3.87,0,-2.492);
    for(const batch of [p,glow]){
      for(const part of batch.parts){
        part.computeBoundingBox();
        if(part.boundingBox.min.z>-.5)part.translate(offset.x,0,offset.z);
      }
      if(batch.parts.length)batch.mesh(this.root,0,0,0,batch===glow);
    }
  }
}
