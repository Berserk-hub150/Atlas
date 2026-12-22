const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gunzipSync } = require("node:zlib");
const { decodePath } = require("../dist/geo.js");
const T = require("../dist/trail-data.js");
const read = (name) =>
  JSON.parse(
    gunzipSync(fs.readFileSync(__dirname + "/../dist/trails/" + name + ".bin")),
  );
const index = read("index");
test("All catalog relations have unique IDs and valid geometry with matching endpoints", () => {
  let ids = new Set(),
    last,
    chunk;
  for (const r of index) {
    assert.ok(!ids.has(r.id));
    ids.add(r.id);
    if (last !== r.chunk) {
      last = r.chunk;
      chunk = read("paths-" + last);
    }
    const data = chunk[r.id],
      lines = data.parts.map(decodePath);
    const metrics = T.stats(lines);
    assert.deepEqual(metrics.start, r.start);
    assert.deepEqual(metrics.end, r.end);
    assert.deepEqual(metrics.box, r.box);
    assert.ok(
      Math.abs(metrics.len - r.len) < Math.max(3, r.len * 0.01),
      String(r.id),
    );
  }
  assert.ok(ids.has(7545357));
  assert.ok(ids.size > 15000);
});
test("All trail features are georeferenced and keyed by OSM object type and ID", () => {
  const rows = read("poi");
  assert.ok(rows.length > 85000);
  const seen = new Set();
  for (const [id, k, y, x] of rows) {
    assert.match(id, /^[wn]\d+$/);
    assert.ok(k && T.valid([y, x]) && !seen.has(id));
    seen.add(id);
  }
});
test("GeoJSON conversion and GPX export preserve separate segments and escape text", () => {
  const s = T.fromGeo({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [12, 43, 200],
              [12, 43.001, 201],
            ],
            [
              [13, 42],
              [13, 42.001],
            ],
          ],
        },
      },
    ],
  });
  assert.deepEqual(s[0][0], [43, 12, 200]);
  assert.equal(T.stats(s).len, 222);
  let xml = T.gpx("A & B <test>", s);
  assert.match(xml, /A &amp; B &lt;test&gt;/);
  assert.equal(xml.match(/<trkseg>/g).length, 2);
  assert.equal(xml.match(/<ele>/g).length, 2);
});
test("Sampling and accumulated ascent exclude empty space between trail sections", () => {
  const s = [
    [
      [42, 12, 300],
      [42.001, 12, 380],
    ],
    [
      [45, 11, 2200],
      [45.001, 11, 2100],
    ],
  ];
  const samples = T.sample(s, T.stats(s).len);
  assert.equal(samples.filter((a) => a.start).length, 2);
  assert.equal(Math.round(samples.at(-1).d), 222);
  assert.deepEqual(T.climb(samples.map((a) => ({ ...a, h: a.p[2] }))), {
    up: 80,
    down: 100,
    low: 300,
    high: 2200,
  });
});
test("Invalid geometry or elevation values are rejected", () => {
  for (let arr of [
    [],
    [[[50, 1]]],
    [
      [
        [44, 1],
        [43, 203],
      ],
    ],
    [
      [
        [42, 12],
        [NaN, 0],
      ],
    ],
  ])
    assert.throws(() => T.stats(arr));
  assert.throws(() => T.climb([{ h: null }]));
  assert.throws(() => T.xml("<!DOCTYPE file>"));
});
test("Waymarked Trails Web Mercator and reversed consecutive ways", () => {
  const way = (x, y) => ({
    geometry: {
      type: "LineString",
      coordinates: [
        [x, 0],
        [y, 0],
      ],
    },
    tags: { surface: "gravel" },
    length: 100,
  });
  const r = T.wmt({
    name: "Test",
    route: { main: [{ ways: [way(0, 100), way(200, 100), way(500, 600)] }] },
  });
  assert.equal(r.segs.length, 2);
  assert.equal(r.segs[0].length, 3);
  assert.equal(r.ground.gravel, 300);
  assert.equal(r.len, 300);
});
test("The printable sheet escapes titles, preserves paths and marks their endpoints", () => {
  global.esc = (s) => String(s).replace(/</g, "&lt;");
  global.lengthText = require("../dist/geo.js").lengthText;
  global.TrailData = T;
  const sheet = require("../dist/sheet.js");
  const segs = [
    [
      [42, 12],
      [42.01, 12],
    ],
    [
      [42.02, 12],
      [42.03, 12],
    ],
  ];
  const text = sheet.render(
    { ...T.stats(segs), tags: {}, id: 22, segs },
    "<script>",
    [],
    [],
    {},
  );
  assert.doesNotMatch(text, /<script>/);
  assert.match(text, /2 tratti separati/);
  assert.match(text, /42.03000/);
  assert.match(text, /d="M[\d. ]+L[\d. ]+M[\d. ]+L/);
});
test("GPS ignores low precision and duplicates, splits on time gaps and keeps snapshots independent", () => {
  const t = require("../dist/recorder.js").track(T, "sample", "Test");
  const add = (latitude, timestamp, accuracy = 6) =>
    t.push({ coords: { latitude, longitude: 12, accuracy }, timestamp });
  assert.equal(add(42, 500, 130), false);
  assert.ok(add(42, 1000));
  assert.equal(t.snapshot(), null);
  assert.equal(add(42.000001, 2000), false);
  assert.ok(add(42.0001, 8000));
  const first = t.snapshot();
  add(42.0002, 16000);
  add(43, 200000);
  add(43.0001, 210000);
  assert.equal(first.segs[0].length, 2);
  assert.equal(t.snapshot().segs.length, 2);
  assert.equal(t.snapshot().len, 33);
});
test("All twenty regional extracts contribute records", () => {
  assert.equal(new Set(index.map((r) => r.z)).size, 20);
  const route = index.find((r) => r.id === 7545357);
  assert.equal(route.tags.ref, "375");
  assert.equal(route.tags.cai_scale, "E");
});
