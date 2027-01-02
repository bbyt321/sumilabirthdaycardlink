import source from '../../planning/operation-16-1/anchors.json' with { type: 'json' };
import { mapPoint } from '../map-scale.js';

export default {
  ...source,
  heist: { ...source.heist, drop: mapPoint(source.heist.drop) },
  swim: { ...source.swim, buoys: source.swim.buoys.map(mapPoint), capsule: mapPoint(source.swim.capsule) },
  drive: { ...source.drive, path: source.drive.path.map(mapPoint) },
  van: { ...source.van, loop: source.van.loop.map(mapPoint) },
  escape: { ...source.escape, alarm: mapPoint(source.escape.alarm) },
  home: { ...source.home, lookAt: mapPoint(source.home.lookAt) },
  finale: { ...source.finale, launch: mapPoint(source.finale.launch) }
};
