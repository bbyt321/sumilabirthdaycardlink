import {createElement, Puzzle, X, Check, Navigation, LockKeyhole, Footprints, Waves, Home, Sparkles} from 'lucide';
import {ids} from './progress.js';
import {passable,isWater} from '../districts.js';
import anchors from '../../planning/operation-16-1/anchors.json' with { type: 'json' };

// Optional media accepts bundled asset URLs. Leave either slot blank to omit it.
export const birthday={
  CUSTOM_BIRTHDAY_MESSAGE_ZH:'Sumila，生日快樂！\n\n由中環碼頭到尖沙咀，每一塊碎片都係一個祝福。希望你新一歲有勇氣去想去嘅地方，亦有個可以隨時返去、望住維港慢慢休息嘅家。\n\n今晚，兩岸嘅燈都為你亮起。',
  CUSTOM_BIRTHDAY_MESSAGE_EN:'Happy birthday, Sumila!\n\nEach piece you found between Central and Tsim Sha Tsui carries a wish. May this year take you somewhere you’ve always wanted to go, and may you always have a home to come back to, with a quiet seat by the harbour.\n\nTonight, both shores light up for you.',
  OPTIONAL_PHOTO_SPRITE:'',OPTIONAL_BIRTHDAY_MUSIC_CLIP:''
};

const get=id=>document.getElementById(id);
const icon=(parent,shape)=>{const el=createElement(shape);el.setAttribute('aria-hidden','true');parent.prepend(el);};

function landing(g,id,pin){
  if(id==='bank'||id==='signal'){
    const door=g.buildings.doors.get(id==='bank'?anchors.heist.bank:anchors.signal.tower);
    return [door.x+door.nx*2.2,door.z+door.nz*2.2,door.yaw];
  }
  if(id==='swim')return [pin.x+5,pin.z,Math.PI/2];
  if(id==='escape')return [pin.x,pin.z,2.49];
  const [x,z]=id==='van'?anchors.van.loop[0]:anchors.drive.path[0];
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8,u=x+Math.sin(angle)*3,v=z+Math.cos(angle)*3;
    if(passable(u,v)&&!isWater(u,v))return [u,v,angle];
  }
  return [x,z,0];
}

export function bindBirthday(g){
  const op=g.state.operation,fragments=get('fragment-modal'),replay=get('replay-birthday');
  const isZh=()=>op.language==='zh-Hant';
  const cardImage=get('birthday-photo');
  if(birthday.OPTIONAL_PHOTO_SPRITE){
    cardImage.onload=()=>{cardImage.hidden=false;};cardImage.src=birthday.OPTIONAL_PHOTO_SPRITE;
  }
  const track=birthday.OPTIONAL_BIRTHDAY_MUSIC_CLIP?new Audio(birthday.OPTIONAL_BIRTHDAY_MUSIC_CLIP):null;
  icon(get('fragments-button'),Puzzle);icon(get('show-fragments'),Puzzle);icon(get('go-home'),Home);
  icon(replay,Sparkles);icon(fragments.querySelector('[data-close]'),X);
  icon(document.querySelector('[data-control=sprint]'),Footprints);icon(document.querySelector('[data-control=dive]'),Waves);
  let previous='';
  g.refreshFragments=()=>{
    const key=op.fragments.length+op.language+op.card;
    if(key===previous)return;
    previous=key;
    const count=`${op.fragments.length} / 6`;
    get('fragment-count').textContent=g.t('Fragments')+' '+count;
    get('fragment-heading').textContent=g.t('Birthday fragments')+'  ·  '+count;
    replay.hidden=get('inspect-card').hidden=op.card!=='framed';
  };
  g.openFragments=()=>{
    if(g.bustedUntil||g.festivals.finaleAt!=null)return;
    g.refreshFragments();
    const pieces=get('pieces'),list=get('quest-list');pieces.replaceChildren();list.replaceChildren();
    for(const pin of g.quests.pins()){
      const index=ids.indexOf(pin.id),done=op.fragments.includes(pin.id);
      if(index<0)continue;
      const piece=document.createElement('div');
      piece.className=done?'found':'locked';
      piece.style.backgroundPosition=`${index%3*50}% ${Math.floor(index/3)*100}%`;
      if(!done)icon(piece,LockKeyhole);
      pieces.append(piece);
      const row=document.createElement('button'),number=document.createElement('b'),name=document.createElement('span');
      number.textContent=index+1;name.textContent=pin.label;
      row.dataset.mission=pin.id;row.append(number,name,createElement(done?Check:Navigation));
      row.disabled=done;row.title=g.t(done?'Collected':'Travel');
      row.onclick=()=>{
        g.toggleModal('fragment-modal',false);
        if(g.state.wanted){g.showToast('Complete your escape before travelling');return;}
        if(g.festivals.override!=null){g.showToast('Resume live time to earn fragments');return;}
        g.resetPlayerAtPier([pin.id,...landing(g,pin.id,pin)]);
        g.quests.focus(pin.id);g.buildings.update();g.hudTime=0;
        g.saveState();
      };
      list.append(row);
    }
    g.toggleModal('fragment-modal',true);
  };
  g.startBirthday=()=>{
    if(op.card==='collecting'||g.festivals.finaleAt!=null)return;
    if(g.buildings.room&&!g.buildings.room.isHome)g.buildings.leave();
    g.input.reset();g.velocity.setScalar(0);
    g.hud.classList.add('private-show');
    g.pursuit.clear();
    g.festivals.startFinale();
  };
  g.openCard=()=>{
    if(op.card==='collecting'||!get('birthday-modal').classList.contains('hidden'))return;
    get('birthday-heading').textContent=isZh()?'致 Sumila':'For Sumila';
    get('birthday-message').textContent=isZh()?birthday.CUSTOM_BIRTHDAY_MESSAGE_ZH:birthday.CUSTOM_BIRTHDAY_MESSAGE_EN;
    g.toggleModal('birthday-modal',true);
    if(track&&g.audioEnabled){track.currentTime=0;track.play().catch(()=>{});}
  };
  g.closeCard=()=>{
    track?.pause();
    if(op.card==='pending')op.card='framed';
    if(g.festivals.finaleAt!=null){
      g.festivals.dismissLetter();g.hud.classList.remove('private-show');
      g.updateCamera(1);g.hudTime=0;
    }
    g.saveState();g.refreshFragments();g.buildings.room?.refresh?.();
  };
  get('go-home').onclick=()=>{g.toggleModal('pause-menu',false);g.buildings.enterHome();};
  get('fragments-button').onclick=g.openFragments;
  get('show-fragments').onclick=()=>{g.toggleModal('pause-menu',false);g.openFragments();};
  get('inspect-card').onclick=()=>{g.toggleModal('fragment-modal',false);g.openCard();};
  replay.onclick=()=>{g.toggleModal('pause-menu',false);g.startBirthday();};
  g.refreshFragments();
}
