// One decoded vector tile feeds up to sixteen smaller render cells.
importScripts("../vendor/decoder.js", "math.js");
const { inside, near } = WorldMath,
  cache = new Map();
async function load(url) {
  if (!cache.has(url)) {
    const task = fetch(url, { signal: AbortSignal.timeout(15500) })
      .then(async (r) => {
        if (!r.ok) throw Error("map");
        return r.status === 204 ? {} : tiles.decode(await r.arrayBuffer());
      })
      .catch((e) => {
        cache.delete(url);
        throw e;
      });
    cache.set(url, task);
    if (cache.size > 12) cache.delete(cache.keys().next().value);
  }
  return cache.get(url);
}
const widths = {
  motorway: 12,
  trunk: 10,
  primary: 9,
  secondary: 8,
  tertiary: 7,
  minor: 5.8,
  service: 4,
  track: 3,
  path: 1.7,
  rail: 2,
  transit: 2,
  busway: 5,
};
function cell(layers, { i, j, size, res }) {
  const canvas = new OffscreenCanvas(res, res),
    c = canvas.getContext("2d", { alpha: false });
  c.scale(res / size, res / size);
  c.fillStyle = "#a5af77";
  c.fillRect(0, 0, size, size);
  c.lineJoin = c.lineCap = "round";
  let seed = (i * 100003 + j * 397) >>> 0;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const buildings = [],
    roads = [],
    names = [],
    trees = [],
    lamps = [],
    paint = [],
    greens = [],
    waters = [],
    yards = [];
  function each(layer, fn) {
    const l = layers[layer];
    for (let n = 0; n < l?.length; n++) {
      const f = l.feature(n),
        scale = (size * 4) / f.extent,
        ox = (i % 4) * size,
        oz = (j % 4) * size;
      const [a, b, d, e] = f.bbox();
      if (
        d * scale < ox - 45 ||
        a * scale > ox + size + 45 ||
        e * scale < oz - 45 ||
        b * scale > oz + size + 45
      )
        continue;
      const lines = f
        .loadGeometry()
        .map((r) => r.map((p) => [p.x * scale - ox, p.y * scale - oz]));
      fn(lines, f.properties, f.type);
    }
  }
  function path(lines) {
    const path = new Path2D();
    for (const line of lines) {
      path.moveTo(...line[0]);
      for (let n = 1; n < line.length; n++) path.lineTo(...line[n]);
    }
    return path;
  }
  function bounds(r) {
    let a = Infinity,
      b = Infinity,
      d = -Infinity,
      e = -Infinity;
    for (const [x, z] of r) {
      a = Math.min(a, x);
      b = Math.min(b, z);
      d = Math.max(d, x);
      e = Math.max(e, z);
    }
    return [a, b, d, e];
  }
  function fill(lines, color) {
    c.fillStyle = color;
    c.fill(path(lines), "evenodd");
  }
  const scheme = {
    residential: "#a4ac7f",
    commercial: "#b6b0a7",
    industrial: "#b3afa7",
    hospital: "#cebcae",
    school: "#c4b7a4",
    wood: "#638446",
    forest: "#698445",
    grass: "#93ae61",
    park: "#87a65b",
    cemetery: "#a3b37d",
    pitch: "#7eac67",
    sand: "#e3cda2",
    farmland: "#c0b875",
    orchard: "#93a855",
    rock: "#b8b2a1",
    glacier: "#dfe7ed",
    scrub: "#8a9957",
    meadow: "#94a555",
  };
  for (const key of ["landuse", "park", "landcover", "water"])
    each(key, (lines, p, type) => {
      if (type !== 3) return;
      const k = key === "park" ? "park" : p.class;
      if (k === "residential") yards.push(lines);
      if (key === "water") {
        fill(lines, "#488c9c");
        waters.push(lines);
      } else if (scheme[k]) {
        fill(lines, scheme[k]);
        if (["wood", "forest", "park", "orchard", "scrub", "grass"].includes(k))
          greens.push([lines, k]);
      }
    });
  function stroke(path, w, color, dash = []) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.setLineDash(dash);
    c.stroke(path);
  }
  each("waterway", (g, p) =>
    stroke(path(g), p.class === "river" ? 9 : 2, "#488c9c"),
  );
  function segments(to, lines, w, name) {
    for (const line of lines)
      for (let n = 1; n < line.length; n++) {
        const row = [...line[n - 1], ...line[n], w, name];
        if (
          Math.min(row[0], row[2]) > size + 20 ||
          Math.min(row[1], row[3]) > size + 20 ||
          Math.max(row[0], row[2]) < -20 ||
          Math.max(row[1], row[3]) < -20
        )
          continue;
        if (Math.hypot(row[0] - row[2], row[1] - row[3]) > 0.03) to.push(row);
      }
  }
  each("transportation_name", (g, p, t) => {
    if (t === 2 && p.name) segments(names, g, 0, p.name);
  });
  each("transportation", (g, p, t) => {
    const k = p.class;
    if (p.brunnel === "tunnel" || !Object.hasOwn(widths, k)) return;
    if (t === 3) return fill(g, "#b5afa4");
    if (t !== 2) return;
    const w = p.subclass === "pedestrian" ? 4 : widths[k];
    paint.push({ path: path(g), k, w });
    if (!["rail", "transit"].includes(k)) segments(roads, g, w, k);
  });
  paint.sort((a, b) => a.w - b.w);
  for (const { path, w } of paint)
    if (w >= 4) stroke(path, w + 3.45, "#d4cbbd");
  for (const { path, w } of paint)
    if (w >= 4) stroke(path, w + 0.74, "#b3aca2");
  for (const { path: p, w, k } of paint) {
    if (k === "rail" || k === "transit") {
      stroke(p, w, "#6e655b");
      stroke(p, 0.95, "#b5aba1", [0.4, 0.8]);
      continue;
    }
    stroke(
      p,
      w,
      k === "path" ? "#c9b9a2" : k === "track" ? "#b8a37e" : "#57595c",
    );
  }

  each("building", (lines, p, type) => {
    if (type !== 3 || p.hide_3d) return;
    let block;
    for (const ring of lines) {
      if (ring.length < 4) continue;
      let area = 0;
      for (let n = 1; n < ring.length; n++)
        area += ring[n - 1][0] * ring[n][1] - ring[n][0] * ring[n - 1][1];
      if (area < 0) {
        if (block) block.rings.push(ring);
        continue;
      }
      block = null;
      const box = bounds(ring),
        [x, z, r, b] = box;
      if (x > size + 5 || z > size + 5 || r < -5 || b < -5 || area < 2)
        continue;
      const min = Math.max(0, +p.render_min_height || 0);
      block = {
        rings: [ring],
        bounds: box,
        min,
        h: Math.max(min + 0.8, Math.min(1000, +p.render_height || 6)),
        color: /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : null,
        owner:
          (x + r) / 2 >= 0 &&
          (x + r) / 2 < size &&
          (z + b) / 2 >= 0 &&
          (z + b) / 2 < size,
      };
      buildings.push(block);
    }
  });
  const within = (x, z, groups) =>
    groups.some((g) => g.reduce((odd, r) => inside(x, z, r) !== odd, false));
  function clear(x, z) {
    return (
      !buildings.some(
        ({ bounds: [a, b, d, e] }) =>
          x > a - 1 && x < d + 1 && z > b - 1 && z < e + 1,
      ) && !within(x, z, waters)
    );
  }
  // Random garden planting uses a fixed seed and leaves driveways clear.
  for (let i = 0; i < Math.min(450, (size * size) / 640) && yards.length; i++) {
    const x = rand() * size,
      z = rand() * size;
    if (clear(x, z) && within(x, z, yards) && !near(x, z, roads, 6.8))
      trees.push([x, z, 3 + rand() * 5.5, rand()]);
  }
  for (const [lines, k] of greens) {
    const [l, t, r, b] = bounds(lines.flat()),
      area =
        Math.max(0, Math.min(r, size) - Math.max(l, 0)) *
        Math.max(0, Math.min(b, size) - Math.max(t, 0));
    const count = Math.min(
      1450,
      area / (k === "grass" ? 1400 : k === "park" ? 260 : 88),
    );
    for (let a = 0; a < count && trees.length < 1250; a++) {
      const x = Math.max(0, l) + rand() * (Math.min(size, r) - Math.max(0, l)),
        z = Math.max(0, t) + rand() * (Math.min(size, b) - Math.max(0, t));
      if (!within(x, z, [lines]) || !clear(x, z) || near(x, z, roads, 7))
        continue;
      trees.push([x, z, 4 + rand() * 8, rand()]);
    }
  }
  for (const [x, z, u, v, w] of roads) {
    if (w < 5 || w > 10) continue;
    const len = Math.hypot(u - x, v - z);
    for (const side of [-1, 1])
      for (let d = 3.5; d < len; d += 12.5) {
        // A bike path or a parallel carriageway may occupy the
        // verge. Test each road at its own width before placing a trunk.
        for (const gap of [1.95, 3.8, 5.45]) {
          const off = side * (w * 0.5 + gap),
            a = x + ((u - x) * d + (v - z) * off) / len,
            b = z + ((v - z) * d - (u - x) * off) / len;
          if (
            a < 0 ||
            b < 0 ||
            a >= size ||
            b >= size ||
            WorldMath.hit(a, b, 1.08, buildings) ||
            within(a, b, waters)
          )
            continue;
          if (
            roads.some((r) => {
              const [x, z, u, v, width] = r,
                m = width / 2 + 0.38;
              if (
                a < Math.min(x, u) - m ||
                a > Math.max(x, u) + m ||
                b < Math.min(z, v) - m ||
                b > Math.max(z, v) + m
              )
                return false;
              return !!near(a, b, [r], m);
            })
          )
            continue;
          if (
            trees.some(([x, z]) => (x - a) ** 2 + (z - b) ** 2 < 18) ||
            lamps.some(([x, z]) => (x - a) ** 2 + (z - b) ** 2 < 16)
          )
            break;
          if (rand() < 0.74) trees.push([a, b, 5.7 + rand() * 3.4, rand()]);
          else lamps.push([a, b]);
          break;
        }
      }
  }
  for (const b of buildings) {
    const g = path(b.rings);
    stroke(g, 2.1, "#b9b1a0");
  }
  c.save();
  c.fillStyle = "rgba(29,31,37,.22)";
  for (const b of buildings) {
    c.save();
    c.translate(-b.h * 0.48, b.h * 0.27);
    c.fill(path(b.rings), "evenodd");
    c.restore();
  }
  for (const [x, z, h] of trees) {
    c.beginPath();
    c.ellipse(
      x - h * 0.29,
      z + h * 0.22,
      h * 0.3,
      h * 0.22,
      -0.5,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  c.restore();
  return {
    buildings,
    trees,
    roads,
    names,
    lamps,
    waters,
    bitmap: canvas.transferToImageBitmap(),
  };
}
self.onmessage = async ({ data }) => {
  const { id, url } = data;
  try {
    const result = cell(await load(url), data);
    postMessage({ id, ...result }, [result.bitmap]);
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
