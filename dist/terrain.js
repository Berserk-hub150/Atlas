/* Terrarium height encoding. Source and credits in credits.html. */
const Terrain = (() => {
  const cache = new Map();
  function tile(z, x, y) {
    let key = z + "/" + x + "/" + y;
    if (cache.has(key)) return cache.get(key);
    const task = fetch(
      z === 12 && ((x >= 2191 && x <= 2195 && y >= 1505 && y <= 1508) || (x >= 2175 && x <= 2176 && y >= 1492 && y <= 1493))
        ? "dem/" + x + "-" + y + ".png"
        : "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" +
            key +
            ".png",
      { signal: AbortSignal.timeout(13000) },
    )
      .then(async (r) => {
        if (!r.ok) throw Error("Rilievo non disponibile");
        let img = await createImageBitmap(await r.blob()),
          c = document.createElement("canvas");
        c.width = c.height = 256;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        img.close();
        const p = ctx.getImageData(0, 0, 256, 256).data,
          heights = new Float32Array(65536);
        for (let i = 0; i < heights.length; i++)
          heights[i] =
            p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768;
        return heights;
      })
      .catch((e) => {
        cache.delete(key);
        throw e;
      });
    cache.set(key, task);
    if (cache.size > 72) cache.delete(cache.keys().next().value);
    return task;
  }
  // Interpolate contour crossings in each grid cell. Do not join separate
  // contours in saddle cells without a reliable direction.
  function contours(ctx, h, step) {
    ctx.save();
    ctx.translate(1, 1);
    ctx.scale(2, 2);
    ctx.strokeStyle = "rgba(91,74,41,.37)";
    ctx.lineWidth = 0.48;
    ctx.beginPath();
    for (let i = 0; i < 65280; i++) {
      const x = i % 256;
      if (x === 255) continue;
      const a = h[i],
        b = h[i + 1],
        c = h[i + 257],
        d = h[i + 256];
      const minimum = Math.min(a, b, c, d),
        high = Math.max(a, b, c, d);
      if (high - minimum > 1000) continue;
      for (
        let v = (Math.floor(minimum / step) + 1) * step;
        v <= high;
        v += step
      ) {
        const y = i >> 8;
        let pts = [];
        if (a < v !== b < v) pts.push(x + (v - a) / (b - a), y);
        if (b < v !== c < v) pts.push(x + 1, y + (v - b) / (c - b));
        if (c < v !== d < v) pts.push(x + (v - d) / (c - d), y + 1);
        if (d < v !== a < v) pts.push(x, y + (v - a) / (d - a));
        if (pts.length === 4) {
          ctx.moveTo(pts[0], pts[1]);
          ctx.lineTo(pts[2], pts[3]);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  const relief = new (L.GridLayer.extend({
    createTile({ x, y, z }, done) {
      const el = document.createElement("canvas");
      el.width = el.height = 512;
      tile(z - 1, x, y)
        .then((h) => {
          const ctx = el.getContext("2d"),
            img = ctx.createImageData(256, 256),
            data = img.data;
          const meters =
            40075017 /
            2 ** (z + 7) /
            Math.cosh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** (z - 1)));
          const interval = z >= 13 ? 50 : z >= 11 ? 100 : 500;
          for (let i = 0; i < 65536; i++) {
            const dx =
              (h[i % 256 === 255 ? i : i + 1] - h[i % 256 === 0 ? i : i - 1]) /
              (meters * 2);
            const dy =
              (h[i >= 65280 ? i : i + 256] - h[i < 256 ? i : i - 256]) /
              (meters * 2);
            const shade = ((dx + dy) * 0.85) / Math.sqrt(1 + dx * dx + dy * dy);
            const dark = shade < 0;
            data[i * 4] = dark ? 47 : 255;
            data[i * 4 + 1] = dark ? 67 : 251;
            data[i * 4 + 2] = dark ? 58 : 215;
            data[i * 4 + 3] = Math.min(139, Math.abs(shade) * 165);
          }
          const base = document.createElement("canvas");
          base.width = base.height = 256;
          base.getContext("2d").putImageData(img, 0, 0);
          ctx.drawImage(base, 0, 0, 512, 512);
          if (z >= 11) contours(ctx, h, interval);
          done(null, el);
        })
        .catch(() => done(null, el));
      return el;
    },
  }))({
    tileSize: 512,
    opacity: 0.84,
    minZoom: 6,
    maxNativeZoom: 13,
    keepBuffer: 0,
    updateWhenIdle: true,
    zIndex: 3,
  });
  async function elevation(samples) {
    if (samples.every((s) => Number.isFinite(s.p[2]))) {
      for (let s of samples) s.h = s.p[2];
      return "Quote del file";
    }
    let z = 12,
      groups;
    do {
      groups = new Map();
      for (let s of samples) {
        const p = map.project(s.p, z),
          x = Math.floor(p.x / 256),
          y = Math.floor(p.y / 256),
          k = x + "-" + y;
        if (!groups.has(k)) groups.set(k, { x, y, items: [] });
        groups.get(k).items.push([s, p.x - x * 256, p.y - y * 256]);
      }
      if (groups.size <= 14) break;
      z--;
    } while (z >= 6);
    if (groups.size > 14) throw Error("Traccia troppo estesa");
    const entries = [...groups.values()];
    async function run() {
      while (entries.length) {
        const { x, y, items } = entries.pop(),
          h = await tile(z, x, y);
        for (let [s, u, v] of items) {
          let a = Math.floor(u),
            b = Math.floor(v),
            i = b * 256 + a,
            j = a === 255 ? i : i + 1,
            k = b === 255 ? 0 : 256;
          u -= a;
          v -= b;
          s.h =
            (1 - v) * (h[i] * (1 - u) + h[j] * u) +
            v * (h[i + k] * (1 - u) + h[j + k] * u);
        }
      }
    }
    await Promise.all([run(), run(), run()]);
    return "Quote stimate · modello del terreno";
  }
  return { relief, elevation, tile };
})();
