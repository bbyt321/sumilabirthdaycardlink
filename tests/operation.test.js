import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ids,operationSave,award,readSave,writeSave} from '../src/operation/progress.js';
import {daylight,Climate,weatherCode} from '../src/operation/climate.js';
import {localInstant,calendar,countdownText,hkt} from '../src/calendar.js';
import {MAP_SCALE} from '../src/map-scale.js';

test('Phone language follows a locale change until an explicit override',()=>{
  const first=operationSave({},'zh-HK');
  assert.equal(first.language,'zh-Hant');assert.equal(first.languageMode,'phone');
  assert.equal(operationSave(first,'en-US').language,'en');
  assert.equal(operationSave(first,'yue-Hant-HK').language,'zh-Hant');
  assert.equal(operationSave({...first,languageMode:'en'},'zh-TW').language,'en');
  assert.equal(operationSave({...first,languageMode:'zh-Hant'},'en-US').language,'zh-Hant');
});

test('Every order of the six fragments persists exactly one finale',()=>{
  let paths=0;
  function walk(remaining,state){
    if(!remaining.length){paths++;assert.equal(state.card,'pending');return;}
    assert.equal(state.card,'collecting');
    for(const id of remaining){
      const copy=operationSave(state);
      assert(award(copy,id));assert(!award(copy,id));
      walk(remaining.filter(key=>key!==id),operationSave(JSON.parse(JSON.stringify(copy))));
    }
  }
  walk(ids,operationSave());assert.equal(paths,720);
  assert.equal(operationSave({card:'framed',fragments:ids}).card,'framed');
  assert.equal(operationSave({card:'framed',fragments:['bank','bank','other']}).card,'collecting');
});

test('Old saves retain their inventory and a corrupt snapshot recovers from backup',()=>{
  const old={giftProgress:5,finale:true,pack:{cash:2500},missions:[true,true,true,true]};
  const data=new Map([['vhc-save',JSON.stringify(old)]]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const op=operationSave(readSave(storage).operation,'zh-HK');
  assert.equal(op.language,'zh-Hant');assert.deepEqual(op.fragments,[]);
  assert(writeSave(storage,{...old,operation:op}));
  assert.equal(readSave(storage).pack.cash,2500);
  data.set('vhc-save','{');assert.deepEqual(readSave(storage),old);
});

test('2.0.0 waypoints migrate once through current and backup saves',()=>{
  const old={schema:2,pack:{cash:2500},operation:{waypoint:[8800,-8400],fragments:['swim'],north:true}};
  const data=new Map([['vhc-save',JSON.stringify(old)]]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const op=operationSave(readSave(storage).operation);
  assert.deepEqual(op.waypoint,[6600,-6300]);
  assert.equal(op.waypointScale,MAP_SCALE);
  assert.deepEqual(op.fragments,['swim']);
  assert.equal(op.north,true);
  assert(writeSave(storage,{...old,operation:op}));
  assert.deepEqual(operationSave(readSave(storage).operation),op);
  data.set('vhc-save','{');
  assert.deepEqual(operationSave(readSave(storage).operation),op);

  for(const waypoint of [[6600.1,0],[0,-6300.1],[0,2100.1],[-6000.1,0],[0,NaN],Array(2),[0,0,0]]){
    assert.equal(operationSave({waypoint,waypointScale:MAP_SCALE}).waypoint,null);
  }
  assert.equal(operationSave({waypoint:[8800.1,0]}).waypoint,null);
});

test('Countdown uses device calendar fields at local midnight',()=>{
  const now=new Date(2027,0,15,23,59,59);
  assert.equal(localInstant(+now),hkt(2027,1,15,23,59,59));
  assert.equal(countdownText(calendar(localInstant(+now)).remaining),'00:00:00:01');
  assert.equal(countdownText(calendar(hkt(2027,12,27)).remaining),'05:00:00:00');
  assert.equal(calendar(hkt(2027,12,26,23,59,59)).remaining,0);
  for(let day=20;day<=31;day++)assert.equal(calendar(hkt(2027,10,day)).festival,null);
  for(let h=0;h<86400;h+=60)assert(daylight(h)[2]>=0&&daylight(h)[2]<=1);
});

test('Weather is cached, validates observations and waits 25 minutes between requests',async()=>{
  assert.deepEqual([0,3,48,61,82,95,null].map(weatherCode),['clear','cloud','fog','rain','rain','storm',null]);
  let cache,calls=0;
  const storage={getItem:()=>cache,setItem:(_,v)=>cache=v};
  const w=new Climate(storage);
  const ok=async()=>{calls++;return {ok:true,json:async()=>({current:{weather_code:95}})};};
  await w.refresh(0,ok);await w.refresh(1499999,ok);assert.equal(calls,1);
  await w.refresh(1500000,ok);assert.equal(calls,2);
  const offline=new Climate(storage);
  await offline.refresh(0,async()=>{throw Error('offline');});assert.equal(offline.live,'storm');
});
