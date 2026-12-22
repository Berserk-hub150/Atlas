/* Extended suite requires @xmldom/xmldom and fit-file-parser installed for development. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const T = require("../dist/trail-data.js");
global.DOMParser = require("@xmldom/xmldom").DOMParser;
global.fflate = require("../dist/vendor/fflate.js");
global.window = global;
global.AtlasFIT = require("node:vm").runInThisContext(
  fs.readFileSync(__dirname + "/../dist/vendor/fit.js", "utf8") + ";AtlasFIT;",
);
const { FitEncoder, FitBaseType } = require("fit-file-parser");
const coords = [
  [42, 12, 100],
  [43, 13, 300],
];
const bytes = (s) => new TextEncoder().encode(s);
const gpx = bytes(T.gpx("A & B", [coords, coords]));
const kml = bytes(
  '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><LineString><coordinates>12,42,100 13,43,300</coordinates></LineString></Placemark></kml>',
);
const tcx = bytes(
  "<TrainingCenterDatabase><Track>" +
    coords
      .map(
        ([y, x, h]) =>
          "<Trackpoint><Position><LatitudeDegrees>" +
          y +
          "</LatitudeDegrees><LongitudeDegrees>" +
          x +
          "</LongitudeDegrees></Position><AltitudeMeters>" +
          h +
          "</AltitudeMeters></Trackpoint>",
      )
      .join("") +
    "</Track></TrainingCenterDatabase>",
);
const geojson = bytes(
  '{"type":"LineString","coordinates":[[12,42,100],[13,43,300]]}',
);
const kmz = fflate.zipSync({ "doc.kml": kml });
for (const [ext, data] of Object.entries({
  kml,
  kmz,
  gpx,
  tcx,
  geojson,
  json: geojson,
})) {
  test(ext + " import", async () => {
    const [r] = await T.file("sample." + ext, data);
    assert.deepEqual(r.segs[0], coords);
    if (ext === "gpx") {
      assert.equal(r.tags.name, "A & B");
      assert.equal(r.segs.length, 2);
    }
  });
}
test("ZIP with both valid and invalid files", async () => {
  const rows = await T.file(
    "walks.zip",
    fflate.zipSync({
      "trek.gpx": gpx,
      "sub/trek.kml": kml,
      "bad.json": bytes("{}"),
    }),
  );
  assert.equal(rows.filter(Boolean).length, 2);
  assert.equal(rows.filter((a) => a === null).length, 1);
});
test("FIT binary track import through production browser decoder", async () => {
  const enc = new FitEncoder();
  for (const point of coords)
    enc.writeMessage(
      20,
      [0, 1].map((n) => ({
        number: n,
        size: 4,
        baseType: FitBaseType.Sint32,
        value: Math.round((point[n] * 2 ** 31) / 180),
      })),
    );
  const [r] = await T.file("track.fit", enc.close());
  assert.equal(r.segs[0].length, 2);
  assert.ok(T.distance(r.start, coords[0]) < 0.05);
  assert.ok(T.distance(r.end, coords[1]) < 0.05);
});
