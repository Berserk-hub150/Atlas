const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  z = require("node:zlib");
const T = require("../dist/trail-data.js"),
  J = require("../dist/journey.js");
const read = (f) =>
  JSON.parse(
    z.gunzipSync(fs.readFileSync(__dirname + "/../dist/" + f + ".bin")),
  );
test("SpeedCams snapshot has unique records sorted by latitude, coordinates and types", () => {
  const rows = read("cameras");
  assert.equal(rows.length, 76647);
  assert.equal(new Set(rows.map((r) => r[3])).size, rows.length);
  const fixed = rows.filter((r) => r[2] === 0);
  assert.equal(fixed.length, 76037);
  assert.equal(new Set(fixed.map((r) => r[6])).size, 124);
  assert.ok(
    rows.every(
      (r, i) =>
        T.valid(r) &&
        [0, 1, 2].includes(r[2]) &&
        (!i || r[0] >= rows[i - 1][0]),
    ),
  );
});
test("Worldwide examples keep coordinates and length across both hemispheres", () => {
  const rows = read("trails/world");
  assert.equal(rows.length, 12);
  assert.ok(
    rows.some((r) => r.start[0] < 0) && rows.some((r) => r.start[1] < 0),
  );
  for (let r of rows) {
    const metrics = T.stats(r.segs);
    assert.ok(Math.abs(metrics.len - r.len) < 10, r.tags.name);
    assert.equal("wmt-hiking-relation-" + r.osmid, r.id);
  }
});
test("The simulated marker travels in proportion to distance with no segment bridge", () => {
  const path = J.index(
    [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0, 100],
        [0, 103],
      ],
    ],
    T,
  );
  assert.deepEqual(path.position(0), [0, 0]);
  assert.ok(Math.abs(path.position(0.5)[1] - 101) < 0.00001);
  assert.deepEqual(path.position(1), [0, 103]);
  assert.ok(path.length > 444700 && path.length < 444900);
});
test("Percent grade distinguishes positive, negative, level and insufficient baseline", () => {
  const points = [
    { start: true, d: 0, h: 120 },
    { d: 100, h: 135 },
    { start: true, d: 100, h: 800 },
    { d: 200, h: 780 },
    { start: true, d: 200, h: 0 },
    { d: 201, h: 50 },
    { start: true, d: 201, h: 4 },
    { d: 301, h: 4 },
  ];
  assert.deepEqual(J.grades(points), [-20, 15]);
  assert.deepEqual(
    points.map((p) => p.grade),
    [15, 15, -20, -20, null, null, 0, 0],
  );
  assert.equal(J.grade(null), "n.d.");
});
test("2D, model and route playback scripts load in dependency order", () => {
  const src = fs.readFileSync(__dirname + "/../dist/index.html", "utf8");
  const order = [
    "trail-data.js",
    "terrain.js",
    "journey.js",
    "roads.js",
    "street.js",
    "vista.js",
    "trails.js",
  ];
  order.forEach((f, i) =>
    assert.ok(
      src.indexOf(f) > 0 && (!i || src.indexOf(f) > src.indexOf(order[i - 1])),
    ),
  );
});
