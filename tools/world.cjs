// Download each route from https://hiking.waymarkedtrails.org/api/v1/details/relation/ID
// into the specified directory as routeID before running this script.
const fs = require("node:fs"),
  z = require("node:zlib"),
  T = require("../dist/trail-data.js");
const path = require("node:path");
if (!process.argv[2])
  throw Error("Usage: node tools/world.cjs INPUT_DIR [OUTPUT_FILE]");
let out = [];
for (let id of [
  1187310, 1225037, 124456, 1385141, 14418361, 16287, 1673569, 17130940,
  2163569, 3313887, 4270209, 4830232,
]) {
  const r = JSON.parse(
    fs.readFileSync(path.join(process.argv[2], "route" + id)),
  );
  if (Number(r.id) !== id) throw Error("Unexpected relation " + r.id);
  const data = T.wmt(r);
  data.segs = data.segs.map((l) =>
    l.map(([y, x]) => [+y.toFixed(6), +x.toFixed(6)]),
  );
  out.push({
    ...data,
    id: "wmt-hiking-relation-" + r.id,
    host: "hiking",
    wtype: "relation",
    osmid: r.id,
  });
}
fs.writeFileSync(
  process.argv[3] || path.join(__dirname, "../dist/trails/world.bin"),
  z.gzipSync(JSON.stringify(out)),
);
