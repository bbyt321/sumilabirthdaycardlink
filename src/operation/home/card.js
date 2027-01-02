import * as THREE from 'three';
import {canvasMap} from '../../festival-art.js';
import {ids} from '../progress.js';
import {words} from './layout.js';

export class CardFrame {
  map = canvasMap(768,480);
  picture = new Image();

  constructor(parent) {
    const art=new THREE.Mesh(new THREE.PlaneGeometry(1.824,1.14),new THREE.MeshBasicMaterial({map:this.map,toneMapped:false}));
    art.position.set(-3.87,1.647,-2.813);
    parent.add(art);
    this.picture.onload=()=>this.paint();
    this.picture.src=new URL('../../../docs/art/skyline.webp',import.meta.url).href;
  }

  refresh(op) {
    this.op=op;
    const key=`${op.language}|${op.card}|${op.fragments.join(',')}`;
    if(this.key===key)return;
    this.key=key;
    this.paint();
  }

  paint() {
    const {language,fragments,card}=this.op;
    const text=words[language];
    const c=this.map.image.getContext('2d');
    const framed=card==='framed';
    c.fillStyle='#122d3a';c.fillRect(0,0,768,480);
    const x=framed?0:21,y=framed?0:78,w=768-2*x,h=framed?480:336;
    if(this.picture.naturalWidth)c.drawImage(this.picture,x,y,w,h);
    c.textAlign='center';c.textBaseline='middle';
    if(framed){
      const shade=c.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'#0d2033dc');shade.addColorStop(.54,'#10173634');shade.addColorStop(1,'#231531ed');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.strokeStyle='#ffda9c';c.lineWidth=3;c.strokeRect(15,15,w-30,h-30);
      c.fillStyle='#ffe5b0';c.font='bold 52px serif';c.fillText(text.cardTitle,384,78);
      c.fillStyle='#fffcda';c.font='italic bold 88px serif';c.fillText('Sumila',384,158);
      c.font='bold 31px sans-serif';c.fillText(text.cardSub,384,370,685);
      c.fillStyle='#ffda9c';c.font='bold 38px serif';c.fillText('16/01/2027',384,425);
    }else{
      c.fillStyle='#ffe4b1';c.font='800 41px Barlow,sans-serif';c.fillText(text.keepsake,315,40,560);
      c.font='800 49px Barlow,sans-serif';c.fillText(`${fragments.length}/6`,667,40);
      for(const [i,id] of ids.entries()){
        const px=x+(i%3)*w/3,py=y+Math.floor(i/3)*h/2;
        const done=fragments.includes(id);
        if(!done){
          c.fillStyle='#193746e8';c.fillRect(px,py,w/3,h/2);
          c.fillStyle='#84a3ac';c.font='bold 52px Barlow,sans-serif';c.fillText(i+1,px+w/6,py+h/4);
        }
        c.strokeStyle=done?'#ffce73':'#466577';c.lineWidth=4;c.strokeRect(px+3,py+3,w/3-6,h/2-6);
      }
      c.fillStyle='#f7dab1';c.font='bold 27px sans-serif';c.fillText(card==='pending'?text.pending:text.collect,384,448,718);
    }
    this.map.needsUpdate=true;
  }

  dispose() {
    this.picture.onload=null;
  }
}
