import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPack,take,sell,worth,buy,owns,capacity,restock} from '../src/inventory.js';

test('old saves get the starter arsenal, no free purchases or invalid slots',()=>{
  const bag=loadPack();
  assert.deepEqual([0,1,2,3,4].map(i=>owns(bag,i)),[true,true,true,false,false]);
  assert.equal(buy(bag,3),false);
  assert.deepEqual(loadPack({items:['unknown'],equipped:3,owned:[8],cash:-5}),bag);
});

test('loot stays depleted across reloads until its own building restocks',()=>{
  const bank={type:'bank',id:11},pack=loadPack();
  assert(take(pack,bank,0,10));
  const saved=loadPack(JSON.parse(JSON.stringify(pack)),30);
  assert(!take(saved,bank,0,31));
  assert(take(saved,{...bank,id:12},0,31));
  assert(take(saved,bank,0,restock+10));
  assert.equal(worth(saved.items),1800);
  for(let i=0;i<capacity;i++)take(saved,{type:'office',id:i},0);
  assert.equal(saved.items.length,capacity);
  assert(!take(saved,{type:'gallery',id:455},0));
  assert.equal(saved.taken['455-0'],undefined);
});

test('sell one, sell all and buy permanent weapons exactly once',()=>{
  const pack=loadPack({items:['gold','gem','vase','watch','phone']});
  assert.equal(sell(pack,-1),0);
  assert.equal(sell(pack,0),600);assert(buy(pack,3));assert.equal(pack.cash,0);
  assert.equal(sell(pack),1500);assert.equal(sell(pack),0);
  assert(!buy(pack,3));assert(buy(pack,4));assert.equal(pack.cash,100);
  pack.equipped=4;
  assert.deepEqual(loadPack(JSON.parse(JSON.stringify(pack))),pack);
});
