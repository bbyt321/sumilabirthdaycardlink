// Source coordinates are metres from the HK80 origin. Only outdoor X/Z
// distances change. Heights, character rigs and indoor rooms use game metres.
export const MAP_SCALE = .75;
export const mapPoint = ([x,z,...rest]) => [x*MAP_SCALE,z*MAP_SCALE,...rest];
export const mapPosition = (x,z) => ({x:x*MAP_SCALE,z:z*MAP_SCALE});
export const mapStop = ([name,...point]) => [name,...mapPoint(point)];

// Transform the freshly decoded geography once, before indexing it. Keep the
// source origin, building IDs, elevations and terrain sample counts intact.
export function scaleDistrict(data) {
  function scale(values) {
    for(let i=0;i<values.length;i++)values[i]*=MAP_SCALE;
  }
  scale(data.bounds);
  data.terrain.step*=MAP_SCALE;
  for(const rows of [data.land,data.routes,data.parks,data.roads])rows.forEach(scale);
  for(const [,poly] of data.piers)scale(poly);
  for(const [,poly] of data.blocks)scale(poly);
  for(const [,,poly] of data.roofParts)scale(poly);
  for(const point of Object.values(data.landmarks)){
    point[0]*=MAP_SCALE;
    point[1]*=MAP_SCALE;
  }
  return data;
}
