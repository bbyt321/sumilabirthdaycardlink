import * as THREE from 'three';
import {Ornament,balloon,rabbit,zongzi,sign,cream,red,rose,gold,mint,pastels,TAU} from '../../festival-art.js';

// The front edge of the card desk leaves the frame, books and lamp clear.
export function flatDecor(interior,festival){
  const root=new THREE.Group();
  root.name=`Flat ${festival}`;
  interior.add(root);
  const model=new Ornament(),lights=new Ornament();
  if(festival==='birthday'){
    model.drum(rose,0,.074,0,.181,.181,.148,24);
    model.drum(cream,0,.153,0,.189,.189,.038,24);
    for(let i=-1;i<=1;i++){
      model.drum(mint,i*.087,.22,0,.013,.013,.12);
      lights.ball(gold,i*.087,.302,0,.018,.041,.018);
    }
    const balloons=new Ornament();
    for(let i=-1;i<=1;i++)balloon(balloons,i*1.05,5-Math.abs(i)*.82,0,i?rose:gold);
    balloons.mesh(root,-2.06,.72,-3.56).scale.setScalar(.42);
  }else if(festival==='nye'){
    for(let i=-25;i<=25;i++)lights.ball(i%3?gold:cream,i*.2,3.72-.25*Math.abs(Math.cos(i*.3)),-3.72,.043);
  }else if(festival==='lny'){
    sign(root,'恭喜發財',1.48,.36,-3.87,2.68,-2.91);
    model.drum(red,0,.04,0,.225,.195,.08,8);
    model.ring(gold,0,.082,0,.219,.009);
    for(let i=0;i<8;i++)model.ball(pastels[i%5],Math.sin(i*TAU/8)*.137,.085,Math.cos(i*TAU/8)*.137,.047,.035,.047);
    model.ball(gold,0,.09,0,.062,.044,.062);
  }else if(festival==='easter'){
    const bunny=new Ornament();rabbit(bunny);bunny.mesh(root,-3.96,.912,-2.49).scale.setScalar(.115);
    for(let i=0;i<3;i++)model.ball(pastels[i],.093+i*.098,.069,.012,.05,.071,.05);
  }else if(festival==='dragonBoat'){
    model.box(red,-.087,.045,0,.45,.078,.12);
    model.box(gold,-.087,.085,0,.46,.015,.13);
    model.ball(mint,.134,.12,0,.061,.072,.053);model.ball(gold,.18,.115,0,.04,.024,.05);
    for(let i=0;i<5;i++)model.box(gold,-.26+i*.072,.061,.07,.015,.109,.014,.52);
    const dumpling=new Ornament();zongzi(dumpling,0,0,0);
    dumpling.mesh(root,-3.56,.912,-2.49).scale.setScalar(.27);
  }else if(festival==='midAutumn'){
    model.box(red,0,.034,0,.436,.068,.226);
    for(const s of [-1,1]){
      model.drum(0xd58339,s*.105,.081,0,.09,.09,.068);
      model.ring(gold,s*.105,.117,0,.064,.005);
      lights.drum(gold,s*1.51,3.56,-3.69,.012,.012,.81);
      lights.ball(0xff7829,s*1.51,3.06,-3.69,.227,.303,.227);
      lights.drum(gold,s*1.51,2.69,-3.69,.022,.049,.21);
    }
  }else if(festival==='christmas'){
    model.drum(0x86411f,0,.065,0,.073,.062,.13);
    for(let i=0;i<3;i++){
      const r=.217-i*.045,h=.126+i*.15;
      model.drum(0x146e4c,0,h+.14,0,0,r,.28);
      for(let j=0;j<8;j++)lights.ball(j%2?gold:rose,r*.92*Math.sin(j*TAU/8),h+.027,r*.92*Math.cos(j*TAU/8),.018);
    }
    lights.star(gold,0,.736,0,.083);
  }
  if(model.parts.length)model.mesh(root,-3.87,.912,-2.49);
  if(lights.parts.length){
    const onDesk=festival==='christmas'||festival==='birthday';
    const mesh=lights.mesh(root,0,0,0,true);
    if(onDesk)mesh.position.set(-3.87,.912,-2.49);
  }
  return root;
}
