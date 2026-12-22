const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { decodePath, lengthText, duration, parseCoordinate } = require('../dist/geo.js');
const root = path.join(__dirname, '../dist');
test('valid and out-of-bounds coordinates', () => {
  const p = parseCoordinate('43.77, -11.2');
  assert.equal(p.lat,43.77);
  assert.equal(p.lng,-11.2);
  assert.equal(parseCoordinate('91,45'),null);
  assert.equal(parseCoordinate('23;185'),null);
  assert.equal(parseCoordinate('Via Roma'),null);
});
test('distances, times and malformed shapes',()=>{
  assert.equal(lengthText(.695),'695 m');
  assert.equal(lengthText(1.25),'1,3 km');
  assert.equal(duration(3605).trim(),'1 h');
  assert.equal(duration(3690),'1 h 2 min');
  assert.throws(()=>decodePath('~'));
});
for(const mode of ['pedestrian','auto','bicycle']){
  test('route coordinates and maneuvers for '+mode,()=>{
    const {trip}=require('../dist/'+mode+'.json');
    const leg=trip.legs[0], points=decodePath(leg.shape);
    assert.ok(points.length>10);
    assert.ok(leg.summary.length>0 && leg.summary.time>0);
    for(const [lat,lon] of points){
      assert.ok(lat>=leg.summary.min_lat-.00001 && lat<=leg.summary.max_lat+.00001);
      assert.ok(lon>=leg.summary.min_lon-.00001 && lon<=leg.summary.max_lon+.00001);
    }
    for(const turn of leg.maneuvers)assert.ok(points[turn.begin_shape_index] && turn.instruction);
  });
}
test('all bundled tiles decode to map features',()=>{
  const files=fs.readdirSync(path.join(root,'tiles'));
  assert.equal(files.length,86);
  const ctx=vm.createContext({ TextDecoder, TextEncoder, Uint8Array, ArrayBuffer });
  vm.runInContext(fs.readFileSync(path.join(root,'vendor/decoder.js'),'utf8'),ctx);
  for(const name of files){
    const layers=ctx.tiles.decode(fs.readFileSync(path.join(root,'tiles',name)));
    assert.ok(layers.transportation.length>0);
    assert.ok(layers.transportation.feature(0).loadGeometry().length);
  }
});
test('local entry point has all scripts and styles',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  for(const [,file] of html.matchAll(/(?:src|href)="([^":]+)"/g))assert.ok(fs.existsSync(path.join(root,file)),file);
  assert.ok(html.indexOf('geo.js')<html.indexOf('atlas.js'));
});
