import {GAME_CONFIG} from '../config.js';

export const names={dog:'小波（白松鼠狗）',shark:'Ikea shark'};
export const wardrobe={winterScarf:'Cozy Winter Knit Scarf',birthdayCrown:'Birthday Crown',
  heartSunglasses:'Heart Sunglasses',miniCape:'Mini Cape',partyHat:'Party Hat',
  goldenRibbon:'Golden Ribbon',bunnyEars:'Bunny Ears',santaHat:'Santa Hat'};

export function collection(saved={}) {
  const gifts=GAME_CONFIG.gifts;
  // Versions through 1.3 saved a prefix count, not individual identities.
  const collected=gifts.filter(({id},index)=>Array.isArray(saved.giftIds) ?
    saved.giftIds.includes(id) : saved.missions?.[3] || index<Number(saved.giftProgress));
  const unlocked=Object.keys(wardrobe).filter(key=>key==='winterScarf'||
    collected.some(g=>g.unlock===key)||saved.unlocked?.includes?.(key));
  const equipped={};
  for(const who of Object.keys(names)) {
    const item=saved.equipped?.[who];
    equipped[who]=item===''||unlocked.includes(item)?item:'auto';
  }
  return {giftIds:collected.map(g=>g.id),giftProgress:collected.length,unlocked,equipped,
    eggYear:saved.eggYear,eggMask:(saved.eggMask||0)&255,treats:Number(saved.treats)||0};
}
