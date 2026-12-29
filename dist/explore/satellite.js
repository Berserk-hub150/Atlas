// Terrarium and EOX both use Web Mercator. A z16 cell spans 16 pixels
// of the z12 source. Keep unwrapped coordinates until constructing the URL.
export function tilesFor(i, j) {
  const result = [];
  for (let a = Math.floor((i - 12) / 16); a <= Math.floor((i + 11) / 16); a++) {
    for (
      let y = Math.floor((j - 12) / 16);
      y <= Math.floor((j + 11) / 16);
      y++
    ) {
      if (y < 0 || y >= 4096) continue;
      const x = WorldMath.wrap(a, 4096);
      const local =
        x >= 2191 &&
        x <= 2193 &&
        y >= 1504 &&
        (y <= 1506 || (x >= 2192 && y === 1507));
      const src = local
        ? new URL("./media/s2-" + x + "-" + y + ".jpg", import.meta.url).href
        : "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/12/" +
          y +
          "/" +
          x +
          ".jpg";
      result.push({
        src,
        dx: (a * 16 - i + 12) * 16,
        dy: (y * 16 - j + 12) * 16,
      });
    }
  }
  return result;
}
export async function mosaic(i, j, signal) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 1536;
  const c = surface.getContext("2d");
  const jobs = tilesFor(i, j).map(async ({ src, dx, dy }) => {
    const response = await fetch(src, { signal });
    if (!response.ok) throw Error("imagery");
    const img = await createImageBitmap(await response.blob());
    try {
      c.drawImage(img, dx * 4, dy * 4, 1024, 1024);
    } finally {
      img.close();
    }
  });
  const results = await Promise.allSettled(jobs);
  // Avoid rendering an incomplete mosaic as black or invented landscape.
  if (!jobs.length || results.some((r) => r.status === "rejected"))
    throw Error("imagery");
  // Within the Italian sample areas overlay the higher resolution
  // local WMTS tiles. Missing detail retains the complete z12 mosaic.
  const patches = [];
  for (let a = Math.floor((i - 12) / 4); a <= Math.floor((i + 11) / 4); a++)
    for (let y = Math.floor((j - 12) / 4); y <= Math.floor((j + 11) / 4); y++) {
      const x = WorldMath.wrap(a, 16384);
      if (
        ![
          [8770, 6022],
          [8768, 6020],
          [8772, 6027],
        ].some(([u, v]) => Math.abs(x - u) <= 1 && Math.abs(y - v) <= 1)
      )
        continue;
      patches.push(
        (async () => {
          const src = new URL(
            "./media/s2-" + x + "-" + y + ".jpg",
            import.meta.url,
          );
          const response = await fetch(src, { signal });
          if (!response.ok) return;
          const img = await createImageBitmap(await response.blob());
          try {
            c.drawImage(img, (a * 4 - i + 12) * 64, (y * 4 - j + 12) * 64);
          } finally {
            img.close();
          }
        })(),
      );
    }
  await Promise.allSettled(patches);
  return surface;
}
