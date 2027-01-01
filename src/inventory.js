export const capacity = 8;
export const restock = 5 * 60 * 1000;
export const valuables = {
  gold: {name:'Gold bar', value:600},
  watch: {name:'Gold watch', value:350},
  gem: {name:'Ruby', value:450},
  laptop: {name:'Laptop', value:400},
  camera: {name:'Camera', value:300},
  phone: {name:'Phone', value:200},
  vase: {name:'Porcelain vase', value:500},
  jade: {name:'Jade carving', value:380},
  pearl: {name:'Pearl', value:320}
};

export const venues = {
  bank: {name:'Harbour Bank', color:'#ffc64f', stock:['gold','watch','gem']},
  office: {name:'Pier Office', color:'#63c8ff', stock:['laptop','camera','phone']},
  gallery: {name:'Jade Gallery', color:'#ff93ac', stock:['vase','jade','pearl']},
  shop: {name:'Exchange', color:'#60ecc5', stock:[]}
};

export const weapons = [
  {name:'Water blaster',damage:18,range:28,reload:.25,color:0x60dcff},
  {name:'Foam cannon',damage:42,range:18,reload:1.1,color:0xfff5da,splash:4},
  {name:'Stun baton',damage:58,range:4.5,reload:.72,color:0x42e6c9},
  {name:'Pulse blaster',damage:24,range:42,reload:.14,color:0x97ff68,price:600},
  {name:'Bubble mortar',damage:75,range:32,reload:1.25,color:0xff94d1,splash:6,price:1400}
];

export function owns(pack, index) {
  const weapon = weapons[index];
  return Boolean(weapon && (!weapon.price || pack.owned.includes(index)));
}

export function loadPack(saved, now = Date.now()) {
  const pack = {
    cash: Number.isSafeInteger(saved?.cash) && saved.cash > 0 ? saved.cash : 0,
    items: Array.isArray(saved?.items) ? saved.items.filter(k => typeof k === 'string' && Object.hasOwn(valuables,k)).slice(0,capacity) : [],
    owned: weapons.flatMap((w,i) => w.price && Array.isArray(saved?.owned) && saved.owned.includes(i) ? [i] : []),
    equipped: 0,
    taken: {}
  };
  if (Number.isInteger(saved?.equipped) && owns(pack, saved.equipped)) pack.equipped = saved.equipped;
  for (const [key,until] of Object.entries(saved?.taken ?? {})) {
    if (/^\d+-[0-2]$/.test(key) && Number.isFinite(until) && until > now) pack.taken[key] = Math.min(now + restock, until);
  }
  return pack;
}

export function take(pack, door, slot, now = Date.now()) {
  const key = `${door.id}-${slot}`;
  const item = venues[door.type].stock[slot];
  if (!item || pack.items.length >= capacity || pack.taken[key] > now) return false;
  for (const [id,until] of Object.entries(pack.taken)) if (until <= now) delete pack.taken[id];
  pack.taken[key] = now + restock;
  pack.items.push(item);
  return true;
}

export function worth(items) {
  return items.reduce((sum,key) => sum + valuables[key].value, 0);
}

export function sell(pack, index = null) {
  if (index !== null && (!Number.isInteger(index) || index < 0 || index >= pack.items.length)) return 0;
  const amount = worth(index === null ? pack.items.splice(0) : pack.items.splice(index,1));
  pack.cash += amount;
  return amount;
}

export function buy(pack, index) {
  const price = weapons[index]?.price;
  if (!price || owns(pack,index) || pack.cash < price) return false;
  pack.cash -= price;
  pack.owned.push(index);
  return true;
}
