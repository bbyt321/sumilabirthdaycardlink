import source from '../assets/models/layout.json' with {type:'json'};
import {MAP_SCALE, mapPoint, mapStop} from './map-scale.js';

const {points} = source;
export const layout = {
  blocks:source.blocks.map(([x,z,u,v,h])=>[x*MAP_SCALE,z*MAP_SCALE,u*MAP_SCALE,v*MAP_SCALE,h]),
  props:Object.fromEntries(Object.entries(source.props).map(([name,rows])=>[name,rows.map(mapPoint)])),
  points:{
    spawn:mapPoint(points.spawn), ferry:mapPoint(points.ferry), cake:mapPoint(points.cake),
    rally:points.rally.map(mapPoint), gifts:points.gifts.map(mapPoint),
    rides:points.rides.map(mapStop), patrols:points.patrols.map(mapStop), travel:points.travel.map(mapStop)
  }
};
