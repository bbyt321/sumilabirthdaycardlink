import test from 'node:test';
import assert from 'node:assert/strict';
import {calendar,hkt,peaks,wallTime,DAY,easterSunday,previewTime,FESTIVALS} from '../src/calendar.js';
import {scheduleFor,syncReminders,alerts} from '../src/reminders.js';
import {collection} from '../src/collection.js';

const dates=['0217 0619 0925','0206 0609 0915','0126 0528 1003','0213 0616 0922','0203 0605 0912',
  '0123 0624 1001','0211 0612 0919','0131 0601 0908','0219 0620 0927','0208 0610 0916',
  '0128 0530 1004','0215 0618 0924'];

test('HKT windows include the correct regular lunar month, even in leap years',()=>{
  for(let year=2026;year<=2037;year++){
    const table=peaks(year);
    assert.equal([table.lny,table.dragonBoat,table.midAutumn].map(d=>wallTime(d).slice(5,10).replace('-','')).join(' '),dates[year-2026]);
    const lead=[2,2,2,2,3,2,2,3,3,3,3,3][year-2026];
    for(const [key,a,b] of [['birthday',0,2],['lny',-lead,14],['dragonBoat',-1,1],['midAutumn',-1,1],['easter',-2,1],['christmas',-9,2]]){
      const begin=table[key]+DAY*a,end=table[key]+DAY*(b+1);
      assert.equal(calendar(begin).festival,key);assert.equal(calendar(end-1).festival,key);
      assert.notEqual(calendar(begin-1).festival,key);assert.notEqual(calendar(end).festival,key);
    }
    assert.equal(calendar(table.lny+15*DAY).festival,null);
    assert.equal(calendar(hkt(year,10,31)).festival,null);
    for(const key of Object.keys(FESTIVALS))assert.equal(calendar(previewTime(key,table.birthday)).festival,key);
  }
  assert.equal(calendar(hkt(2028,6,27)).festival,null);
  assert.equal(easterSunday(2026),hkt(2026,4,5));assert.equal(easterSunday(2100),hkt(2100,3,28));
});

test('countdown, special show and midnight transitions use HKT',()=>{
  assert.equal(calendar(hkt(2027,1,15)).countdown,1);
  assert.equal(calendar(hkt(2027,1,16)).countdown,0);
  const end=hkt(2028,1,1);
  assert.equal(calendar(end-21600001).festival,null);
  assert.equal(calendar(end-21600000).festival,'nye');
  assert.equal(calendar(end-10000).midnight,10);
  assert.equal(calendar(end+7199999).festival,'nye');
  assert.equal(calendar(end+7200000).festival,null);
  assert.equal(calendar(end+7200000).countdown,0);
  assert.equal(calendar(end+DAY).countdown,14);
  const show=hkt(2027,1,16,20);
  assert(calendar(show-1).reminder);assert(calendar(show).symphony);assert(calendar(show).special);
  assert(!calendar(show+600000).symphony);assert(!calendar(show+DAY).special);
});

test('reminders have stable identities, respect opt-out and remove only stale alarms',async()=>{
  const now=hkt(2027,1,1), planned=scheduleFor(now);
  assert.equal(planned.length,10);assert.deepEqual(planned.map(n=>n.extra.key),alerts.slice(0,10).map(r=>r[0]));
  assert.equal(+planned[0].schedule.at,hkt(2027,1,15,21));
  const all=scheduleFor(now,{daily:true});assert.equal(all.length,375);
  assert.equal(new Set(all.map(n=>n.id)).size,all.length);
  assert(all.every(n=>n.channelId==='harbour_festivals'&&+n.schedule.at>now&&+n.schedule.at<=hkt(2028,1,1)));
  const pending=new Map([...all,{id:1}].map(n=>[n.id,n]));
  const plugin={getPending:async()=>({notifications:[...pending.values()]}),createChannel:async()=>{},
    schedule:async({notifications})=>notifications.forEach(n=>pending.set(n.id,n)),
    cancel:async({notifications})=>notifications.forEach(n=>pending.delete(n.id))};
  await syncReminders(plugin,now,{});assert.equal(pending.size,11);
  await syncReminders(plugin,now,{language:'en'});
  assert.equal(pending.size,11);
  for(const n of planned){
    const translated=pending.get(n.id);
    assert.equal(+translated.schedule.at,+n.schedule.at);
    assert.doesNotMatch(translated.body,/[\u3400-\u9fff]/);
  }
  await syncReminders(plugin,now,{language:'zh-Hant'});
  assert.match(pending.get(planned[0].id).body,/薩摩耶/);
  await syncReminders(plugin,now,{festivals:false});assert.deepEqual([...pending.keys()],[1]);
  await syncReminders(plugin,now,{festivals:false,daily:true});assert.equal(pending.size,366);
});

test('legacy and unordered gift saves unlock the right accessories once',()=>{
  assert.deepEqual(collection({giftProgress:2}).giftIds,['gift_central','gift_pier']);
  const items=collection({giftIds:['gift_tst','gift_tst','gift_westk'],unlocked:['bunnyEars'],equipped:{shark:'partyHat',dog:'birthdayCrown'}});
  assert.deepEqual(items.unlocked,['winterScarf','partyHat','goldenRibbon','bunnyEars']);
  assert.deepEqual(items.equipped,{shark:'partyHat',dog:'auto'});
});
