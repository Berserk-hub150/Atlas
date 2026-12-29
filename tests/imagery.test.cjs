const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");
const W = require("../dist/explore/math.js");
const file = (name) => path.join(__dirname, "../dist/explore", name);
const source = (name) => fs.readFileSync(file(name), "utf8");
function load(name, expr, extra = {}) {
  return vm.runInNewContext(
    source(name)
      .replaceAll("export function", "function")
      .replaceAll("export async function", "async function")
      .replaceAll(
        "import.meta.url",
        JSON.stringify(pathToFileURL(file(name)).href),
      ) +
      "\n" +
      expr,
    { WorldMath: W, URL, ...extra },
  );
}
function jpg(url) {
  const image = fs.readFileSync(url);
  assert.equal(image.readUInt16BE(0), 0xffd8);
  assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
}
const presets = [
  [42.95932, 12.710795],
  [42.8776, 12.7473],
  [42.991, 12.671],
];
test("Satellite mosaics for all Umbrian presets use local files and include fine coverage at the center", async () => {
  const draws = [];
  const mosaic = load("satellite.js", "mosaic", {
    document: {
      createElement: () => ({
        getContext: () => ({ drawImage: (img, ...rect) => draws.push(rect) }),
      }),
    },
    fetch: async (u) => {
      jpg(new URL(u));
      return { ok: true, blob: () => u };
    },
    createImageBitmap: async () => ({ close() {} }),
  });
  for (const preset of presets) {
    draws.length = 0;
    const [i, j] = W.project(preset).map(Math.floor);
    const map = await mosaic(i, j);
    assert.equal(map.width, 1536);
    assert.ok(
      draws.some(
        ([x, y, w]) =>
          w == null && x <= 768 && x + 256 > 768 && y <= 768 && y + 256 > 768,
      ),
    );
    for (let x = 0; x < 1536; x += 64)
      for (let y = 0; y < 1536; y += 64)
        assert.ok(
          draws.some(
            ([u, v, w]) =>
              w === 1024 && x >= u && x < u + w && y >= v && y < v + w,
          ),
        );
  }
});
test("Satellite URLs wrap at the antimeridian and preserve unwrapped image placement", () => {
  const tiles = load("satellite.js", "tilesFor")(65536, 32768);
  assert.equal(tiles.length, 4);
  for (const { src, dx } of tiles) {
    assert.match(src, /^https:\/\/tiles\.maps\.eox\.at\//);
    assert.ok(src.endsWith(dx < 0 ? "/4095.jpg" : "/0.jpg"));
  }
});
test("Failed satellite tiles reject the mosaic so World can fall back to the simulation", async () => {
  const mosaic = load("satellite.js", "mosaic", {
    document: { createElement: () => ({ getContext: () => ({}) }) },
    fetch: async () => ({ ok: false }),
  });
  await assert.rejects(mosaic(400, 200), /imagery/);
});
test("The Foligno sequence has seven original photos, credit links, headings and local vector data", () => {
  const frames = load("foligno.js", "frames");
  assert.equal(frames.length, 7);
  for (const { point, image, source, heading } of frames) {
    const [i, j] = W.project(point).map((n) => Math.floor(n / 4));
    assert.ok(fs.statSync(file("tiles/" + i + "-" + j + ".pbf")).size > 1000);
    assert.match(source, /^https:\/\/panoramax\.openstreetmap\.fr\//);
    assert.ok(heading >= 0 && heading < 360);
    jpg(file("media/" + image));
  }
});
test("Strasbourg and personal datasets need no token, ion modes require one", () => {
  const fields = {};
  const get = (k) => (fields[k] ??= { value: "ems", innerHTML: "" });
  const inputs = load("real.js", "inputs", {
    location: { hash: "#42.95,12.71,242" },
    document: { querySelector: get },
  });
  for (const choice of ["ems", "photo", "sat", "custom", "ems"]) {
    get("#type").value = choice;
    inputs();
    const ion = ["sat", "photo"].includes(choice);
    assert.equal(get("#token").required, ion);
    assert.equal(get("#token").disabled, !ion);
    assert.equal(get("#url").required, choice === "custom");
    assert.equal(
      get("#location").textContent.includes("Strasburgo"),
      choice === "ems",
    );
  }
});
