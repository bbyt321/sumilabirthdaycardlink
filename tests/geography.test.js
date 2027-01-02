import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scaleDistrict} from '../src/map-scale.js';

const map=JSON.parse(readFileSync(new URL('../public/hk-map.json',import.meta.url)));

test('the playable map shortens both horizontal axes while preserving terrain and building elevations',()=>{
  const game=scaleDistrict(structuredClone(map));
  assert.deepEqual(game.bounds,[-6000,-6300,6600,2100]);
  assert.equal(game.terrain.step,60);
  assert.deepEqual(game.terrain.values,map.terrain.values);
  for(const [name,[x,z,height]] of Object.entries(map.landmarks)){
    assert.deepEqual(game.landmarks[name],[x*.75,z*.75,height]);
  }
  for(const key of ['land','routes','parks','roads']){
    assert.deepEqual(game[key][0],map[key][0].map(v=>v*.75));
  }
  for(const key of ['piers','blocks','roofParts']){
    const row=map[key][0];
    assert.deepEqual(game[key][0],[...row.slice(0,-1),row.at(-1).map(v=>v*.75)]);
  }
});

test('harbour grid, ferry lengths and landmark heights remain in metres',()=>{
  assert.equal(map.crs,'EPSG:2326');
  assert.deepEqual(map.bounds,[-8000,-8400,8800,2800]);
  for(const [i,points] of map.routes.entries()){
    let length=0;
    for(let j=2;j<points.length;j+=2)length+=Math.hypot(points[j]-points[j-2],points[j+1]-points[j-1]);
    assert(Math.abs(length-[1012,1414][i])<1);
  }
  for(const [key,height] of [['Two International Finance Centre',415.8],['International Commerce Centre',484],
    ['Central Plaza',374],['Bank of China Tower',367]]){
    const id=Object.keys(map.custom).find(i=>map.custom[i]===key);
    assert.equal(map.landmarks[key][2],height);
    assert.equal(map.blocks[id][0],height);
  }
});

test('additional towers sit on their podiums without replacing building IDs',()=>{
  assert.equal(map.blocks.length,27280);
  assert.equal(map.uses.length,map.blocks.length);
  assert(map.roofParts.length>250);
  assert(map.blocks[22136][0]<30,'Central Plaza podium should stay below its tower');
  assert.equal(map.roofParts.filter(([parent])=>parent===87).length,2,'two Wan Chai towers on one podium');
  for(const [parent,height,poly] of map.roofParts){
    const [deck,base]=map.blocks[parent];
    assert(height>deck && height<484);
    assert(poly.length>=6 && poly.length%2===0 && poly.every(Number.isFinite));
    for(let axis=0;axis<2;axis++){
      const coords=base.filter((_,i)=>i%2===axis);
      const min=Math.min(...coords)-.1,max=Math.max(...coords)+.1;
      for(let i=axis;i<poly.length;i+=2)assert(poly[i]>=min && poly[i]<=max);
    }
  }
});
