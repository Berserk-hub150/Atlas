const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm"),
  path = require("node:path");
const W = require("../dist/explore/math.js");
const read = (file) => fs.readFileSync(path.join(__dirname, "../dist/", file));
test("World round trips latitudes, longitudes and the antimeridian", () => {
  for (const a of [
    [42.95932, 12.710795],
    [-33.83, 151.2],
    [0, -179.9999],
    [78, 18],
  ]) {
    const f = W.frame(a);
    const u = f.geo(0, 0);
    assert.ok(a.every((v, i) => Math.abs(v - u[i]) < 1e-8));
    const offset = f.local(f.geo(-217, 89));
    assert.ok(
      Math.abs(offset[0] + 217) < 1e-5 && Math.abs(offset[1] - 89) < 1e-5,
    );
  }
  assert.ok(
    Math.abs(W.frame([0, 179.9999]).local([0, -179.9999])[0] - 22.264) < 0.01,
  );
});
test("World aligns with a bounded segment in the local north-up coordinate system", () => {
  const road = [[0, 0, 0, -12, 6, "north"]];
  assert.equal(W.near(2, -5, road).yaw, 0);
  assert.equal(W.near(2, -5, road).d, 2);
  assert.equal(W.near(3, -16, road).d, 5);
  assert.equal(W.near(3, -16, road, 4), undefined);
});
test("Building collision respects an inner courtyard, clearance and radius", () => {
  const box = (a, b) => [
    [a, a],
    [b, a],
    [b, b],
    [a, b],
    [a, a],
  ];
  const b = { bounds: [0, 0, 10, 10], rings: [box(0, 10), box(3, 7)], min: 0 };
  assert.equal(W.hit(1, 2, 0.25, [b]), true);
  assert.equal(W.hit(5, 5, 0.25, [b]), false);
  assert.equal(W.hit(3.1, 4, 0.25, [b]), true);
  assert.equal(W.hit(-0.1, 1, 0.25, [b]), true);
  assert.equal(W.hit(1, 2, 0.25, [{ ...b, min: 4 }]), false);
});
test("Driving accelerates, steers, brakes and reverses", () => {
  const p = { x: 0, z: 0, yaw: 0, v: 0 };
  const tick = (throttle, steer = 0, brake = false) =>
    W.step(p, "drive", throttle, steer, 0, brake, 0.05, () => false);
  for (let i = 0; i < 60; i++) tick(1);
  assert.ok(p.z < -20 && p.v > 0);
  for (let i = 0; i < 10; i++) tick(1, 1);
  assert.ok(p.x > 0 && p.yaw > 0);
  for (let i = 0; i < 40; i++) tick(0, 0, true);
  assert.equal(p.v, 0);
  tick(-1);
  assert.ok(p.v < 0);
});
test("A fast vehicle cannot skip through a thin wall", () => {
  const p = { x: 0, z: 0, yaw: 0, v: 42 };
  assert.equal(
    W.step(p, "drive", 1, 0, 0, false, 0.1, (x, z) => z <= -1 && z >= -1.42),
    false,
  );
  assert.ok(p.z > -1 && p.z < 0);
  assert.equal(p.v, 0);
});
test("The World presets use real bundled map and elevation data", () => {
  const ctx = vm.createContext({
    TextDecoder,
    TextEncoder,
    Uint8Array,
    ArrayBuffer,
  });
  vm.runInContext(read("vendor/decoder.js").toString(), ctx);
  for (const ll of [
    [42.95932, 12.710795],
    [42.8776, 12.7473],
    [42.991, 12.671],
    [43.76965, 11.2555],
  ]) {
    const [x, y] = W.project(ll).map((v) => Math.floor(v / 4));
    const local = x === 8704 ? "tiles" : "explore/tiles";
    const data = ctx.tiles.decode(read(local + "/" + x + "-" + y + ".pbf"));
    assert.ok(data.building.length && data.transportation.length);
    assert.equal(
      read(
        "dem/" + Math.floor(x / 4) + "-" + Math.floor(y / 4) + ".png",
      ).toString("ascii", 1, 4),
      "PNG",
    );
    if (x === 8770) {
      const l = data.transportation_name;
      assert.ok(
        Array.from(
          { length: l.length },
          (_, i) => l.feature(i).properties.name,
        ).includes("Viale Ancona"),
      );
    }
  }
});
