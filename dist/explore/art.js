import * as T from "../vendor/three.module.js";
import { surface, streetMaterial, masonry, foliage } from "./materials.js";
function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  draw(c);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
function facade(c, urban = false) {
  function rect(col, x, y, w, h) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  rect("#fffaf3", 0, 0, 256, 256);
  rect("#c2b9ae", 0, 0, 256, 5);
  rect("#fcf5e8", 0, 5, 256, 5);
  rect("#c5b7a4", 68, 52, 134, 170);
  rect("#f9efdc", 63, 46, 130, 165);
  rect("#52514a", 73, 54, 110, 148);
  const g = c.createLinearGradient(0, 50, 0, 200);
  g.addColorStop(0, "#1c344b");
  g.addColorStop(0.52, "#7292ac");
  g.addColorStop(0.54, "#425667");
  g.addColorStop(1, "#243342");
  rect(g, 79, 61, 98, 136);
  rect("#dfdfd3", 126, 61, 4, 136);
  rect("#dfdfd3", 79, 105, 98, 4);
  for (const x of [25, 191]) {
    rect("#35504b", x, 53, 40, 151);
    for (let y = 61; y < 201; y += 7) rect("#192f30", x + 4, y, 32, 3);
  }
  rect("#9f9385", 60, 211, 136, 9);
  rect("#fdf4e6", 56, 202, 144, 10);
  if (urban) {
    rect("#e2daca", 0, 0, 256, 256);
    rect("#485b6c", 22, 28, 212, 182);
    rect(g, 27, 34, 201, 170);
    rect("#fcf6ec", 123, 29, 9, 180);
    rect("#c2b9ae", 0, 230, 256, 26);
    rect("#fcf6ec", 0, 215, 256, 15);
    for (let i = 0; i < 256; i += 21) rect("#33363c", i, 143, 4, 74);
    rect("#3f4446", 0, 139, 256, 7);
  }
}
function roof(c) {
  c.fillStyle = "#be6445";
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 16) {
    c.fillStyle = "#914938";
    c.fillRect(i, 0, 4, 128);
    c.fillStyle = "#de8863";
    c.fillRect(i + 5, 0, 5, 128);
  }
  for (let y = 0; y < 128; y += 32) {
    c.fillStyle = "#692f25";
    c.fillRect(0, y, 128, 2);
  }
}
function batch() {
  const vertices = [],
    colors = [],
    uv = [];
  const color = new T.Color();
  return {
    vertex(x, y, z, u, v, tint) {
      vertices.push(x, y, z);
      uv.push(u, v);
      color.set(tint);
      colors.push(color.r, color.g, color.b);
    },
    mesh(group, material) {
      if (!vertices.length) return;
      const g = new T.BufferGeometry();
      for (const [key, data, n] of [
        ["position", vertices, 3],
        ["uv", uv, 2],
        ["color", colors, 3],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(data, n));
      g.computeVertexNormals();
      const m = new T.Mesh(g, material);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    },
  };
}
const palette = [
  "#e3b486",
  "#e7caaa",
  "#fcdfac",
  "#eadccc",
  "#eef1e8",
  "#dd9975",
  "#f6d79e",
  "#e7c4a4",
];
function buildings(cell, shared, height) {
  const walls = batch(),
    urban = batch(),
    tops = batch(),
    flat = batch();
  for (const {
    rings,
    bounds: [a, b, d, e],
    h,
    min,
    color,
    owner,
  } of cell.buildings) {
    if (!owner) continue;
    const samples = rings[0].map(([x, z]) => height(x, z));
    const floor = Math.min(...samples),
      top = Math.max(...samples) + h;
    const seed = Math.floor((d - a) * 17 + (e - b) * 29);
    const tint = color || palette[seed % palette.length];
    const tiled = h < 20 && d - a < 70 && e - b < 70;
    const bottom = min ? floor + min : floor - 0.65;
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [x, z] = ring[i - 1],
          [u, v] = ring[i],
          len = Math.hypot(u - x, v - z);
        const w = Math.max(1, Math.round(len / 3.3)),
          n = Math.max(1, Math.round((top - bottom) / 3.2));
        for (const [px, pz, s, t] of [
          [x, z, 0, 0],
          [u, v, w, 0],
          [u, v, w, n],
          [x, z, 0, 0],
          [u, v, w, n],
          [x, z, 0, n],
        ]) {
          const y = t ? top : bottom;
          (seed % 3 === 0 ? urban : walls).vertex(px, y, pz, s, t, tint);
        }
        // Recessed shopfronts and sun shades follow the local wall normal.
        // Keep decorative geometry bounded on complex city blocks.
        if (
          len > 9 &&
          len < 85 &&
          n >= 2 &&
          !min &&
          ring === rings[0] &&
          seed % 4 !== 1
        ) {
          const X = (u - x) / len,
            Z = (v - z) / len;
          const row = (top - bottom) / n;
          const quad = (s, t, y0, y1, d0, d1, col) => {
            for (const [along, y, out] of [
              [s, y0, d0],
              [t, y0, d0],
              [t, y1, d1],
              [s, y0, d0],
              [t, y1, d1],
              [s, y1, d1],
            ])
              flat.vertex(
                x + X * along + Z * out,
                y,
                z + Z * along - X * out,
                0,
                0,
                col,
              );
          };
          const awning = ["#3b6457", "#ae573f", "#b88b4b", "#575e69"][seed % 4];
          // On sloped streets the lowest footprint corner can sit well
          // below the sidewalk. Keep all projections above head height.
          const clearance = Math.max(...samples) + 2.65;
          const s = 0.45,
            t = len - 0.45,
            y = Math.max(clearance, bottom + row * 0.91);
          quad(s, t, y, y + 0.16, 0.93, 0.01, awning);
          quad(s, t, y - 0.21, y, 0.93, 0.93, awning);
          quad(s, t, y - 0.24, y - 0.19, 0.94, 0.94, "#fff4d8");
          const mid = len / 2;
          quad(mid - 0.94, mid + 0.94, bottom, y - 0.27, 0.17, 0.17, "#ebe1ce");
          for (const d of [-0.84, 0.045])
            quad(
              mid + d,
              mid + d + 0.8,
              bottom + 0.2,
              y - 0.37,
              0.19,
              0.19,
              "#2e464d",
            );
          if (n >= 3 && seed % 2 === 0) {
            for (let f = 1; f < Math.min(n, 6); f++) {
              const ly = bottom + f * row + 0.11;
              if (ly < clearance + 0.2) continue;
              quad(s, t, ly, ly, 0.05, 0.89, "#ead4bd");
              quad(s, t, ly - 0.15, ly, 0.89, 0.89, "#bca28f");
              quad(s, t, ly, ly + 0.78, 0.87, 0.87, "#dfcdb1");
              quad(s, t, ly + 0.76, ly + 0.82, 0.89, 0.89, "#413e39");
            }
          }
        }
        // Stone skirting and projecting cornice
        const dx = ((v - z) / (len || 1)) * 0.12,
          dz = ((x - u) / (len || 1)) * 0.12;
        for (const [y0, y1, col] of [
          [top - 0.28, top + 0.08, "#a56e53"],
          [bottom, bottom + 1.05, "#b3a08d"],
        ]) {
          for (const [px, pz, y] of [
            [x, z, y0],
            [u, v, y0],
            [u, v, y1],
            [x, z, y0],
            [u, v, y1],
            [x, z, y1],
          ])
            flat.vertex(px + dx, y, pz + dz, 0, 0, col);
        }
      }
    // A hipped roof on compact, four-sided footprints.
    if (
      tiled &&
      rings.length === 1 &&
      rings[0].length === 5 &&
      seed % 6 !== 0
    ) {
      const r = rings[0].slice(0, 4);
      const len = (i, j) => Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]);
      if (len(0, 1) < len(1, 2)) r.push(r.shift());
      const mid = (i, j) => [(r[i][0] + r[j][0]) / 2, (r[i][1] + r[j][1]) / 2];
      const left = mid(0, 3),
        right = mid(1, 2),
        rise = Math.min(2.4, len(0, 3) * 0.2);
      const peak = (t) => [
        left[0] * (1 - t) + right[0] * t,
        left[1] * (1 - t) + right[1] * t,
        rise,
      ];
      const m = peak(0.29),
        n = peak(0.71);
      for (const [x, z, f = 0] of [
        r[0],
        r[1],
        n,
        r[0],
        n,
        m,
        r[1],
        r[2],
        n,
        r[2],
        r[3],
        m,
        r[2],
        m,
        n,
        r[3],
        r[0],
        m,
      ]) {
        tops.vertex(
          x,
          top + 0.11 + f,
          z,
          x * 0.66,
          z * 0.66,
          seed % 2 ? "#ffede3" : "#ecd6c4",
        );
      }
      continue;
    }
    const poly = rings.map((r) =>
      r.slice(0, -1).map(([x, z]) => new T.Vector2(x, z)),
    );
    const faces = T.ShapeUtils.triangulateShape(poly[0], poly.slice(1)),
      all = poly.flat();
    for (const face of faces)
      for (const k of face) {
        const { x, y: z } = all[k];
        (tiled ? tops : flat).vertex(
          x,
          top + 0.06,
          z,
          x * 0.66,
          z * 0.66,
          tiled ? "#ffffff" : "#c6bdb0",
        );
      }
  }
  walls.mesh(cell.group, shared.wall);
  urban.mesh(cell.group, shared.urban);
  tops.mesh(cell.group, shared.roof);
  flat.mesh(cell.group, shared.plain);
}
function plants(cell, shared, height) {
  const mat = new T.Matrix4(),
    color = new T.Color();
  function instances(items, geo, style, transform) {
    if (!items.length) return;
    const m = new T.InstancedMesh(geo, style, items.length);
    items.forEach((item, i) => {
      const [x, z] = item,
        [w, h, depth, y, col, offset = 0] = transform(item);
      mat.makeScale(w, h, depth).setPosition(x + offset, height(x, z) + y, z);
      m.setMatrixAt(i, mat);
      m.setColorAt(i, color.set(col));
    });
    m.castShadow = m.receiveShadow = true;
    cell.group.add(m);
  }
  const { trees, lamps } = cell;
  const colors = ["#5d883e", "#779444", "#477037", "#95a448", "#70984a"];
  instances(trees, shared.branches, shared.canopy, ([, , h, t]) => [
    h * (t < 0.22 ? 0.185 : 0.45),
    h * 0.55,
    h * (t < 0.22 ? 0.185 : 0.45),
    h * 0.63,
    colors[Math.floor(t * 5)],
  ]);
  instances(trees, shared.pole, shared.leaf, ([, , h]) => [
    0.033 * h,
    h * 0.64,
    0.033 * h,
    h * 0.3,
    "#654633",
  ]);
  // Offset a smaller second cluster to cover the trunk base of the
  // canopy without a solid, faceted core showing through the leaves.
  instances(trees, shared.branches, shared.canopy, ([, , h, t]) => [
    h * (t < 0.22 ? 0.14 : 0.32),
    h * 0.39,
    h * (t < 0.22 ? 0.14 : 0.32),
    h * 0.49,
    colors[Math.floor(t * 5)],
    h * (t - 0.5) * 0.24,
  ]);
  instances(lamps, shared.pole, shared.leaf, () => [
    0.14,
    5.9,
    0.14,
    2.95,
    "#495657",
  ]);
  instances(lamps, shared.bulb, shared.light, () => [
    0.62,
    0.21,
    0.38,
    5.92,
    "#fffae1",
  ]);
}
export function dispose(group, keep = new Set()) {
  group.removeFromParent();
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
    if (o.material && !keep.has(o.material)) {
      const t = o.material.map;
      if (t) {
        t.image?.close?.();
        t.dispose();
      }
      o.material.dispose();
    }
  });
}
export function resources() {
  const mat = (map) =>
    new T.MeshLambertMaterial({ map, side: T.DoubleSide, vertexColors: true });
  const stone = surface("grey_plaster_02.webp");
  return {
    ...foliage(texture),
    stone,
    asphalt: surface("asphalt_02.webp"),
    grass: surface("grass_ground.webp"),
    urban: masonry(
      texture(256, 256, (c) => facade(c, true)),
      stone,
    ),
    wall: masonry(texture(256, 256, facade), stone),
    roof: mat(texture(128, 128, roof)),
    plain: mat(null),
    leaf: new T.MeshLambertMaterial({ flatShading: true }),
    light: new T.MeshBasicMaterial(),

    pole: new T.CylinderGeometry(0.4, 0.6, 1, 6),
    bulb: new T.BoxGeometry(),
  };
}
// Sample the same diagonal used by PlaneGeometry so tyres stay on hills.
export function gridHeight(grid, n, u, v) {
  const a = Math.max(0, Math.min(n - 1, Math.floor(u))),
    b = Math.max(0, Math.min(n - 1, Math.floor(v))),
    k = b * (n + 1) + a;
  const x = Math.min(1, Math.max(0, u - a)),
    z = Math.min(1, Math.max(0, v - b));
  return x + z < 1
    ? grid[k] * (1 - x - z) + grid[k + 1] * x + grid[k + n + 1] * z
    : grid[k + n + 2] * (x + z - 1) +
        grid[k + 1] * (1 - z) +
        grid[k + n + 1] * (1 - x);
}
export function renderCell(cell, shared) {
  const { size, grid, n, bitmap } = cell;
  const group = (cell.group = new T.Group());
  group.position.set(cell.x, 0, cell.z);
  const height = (cell.height = (x, z) =>
    gridHeight(grid, n, (x / size) * n, (z / size) * n));
  const geo = new T.PlaneGeometry(size, size, n, n)
    .rotateX(-Math.PI / 2)
    .translate(size / 2, 0, size / 2);
  grid.forEach((h, k) => geo.attributes.position.setY(k, h));
  geo.computeVertexNormals();
  const tex = new T.Texture(bitmap);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.anisotropy = 8;
  // ImageBitmap ignores UNPACK_FLIP_Y_WEBGL.
  tex.repeat.y = -1;
  tex.offset.y = 1;
  const material = streetMaterial(tex, shared, cell);
  const land = new T.Mesh(geo, material);
  land.receiveShadow = true;
  group.add(land);
  // Geometric lane dashes retain their width even on steeply tilted surfaces.
  const markings = batch();
  for (const [x, z, u, v, w] of cell.roads) {
    if (w < 7) continue;
    const length = Math.hypot(u - x, v - z),
      dx = (u - x) / length,
      dz = (v - z) / length;
    // A zebra crossing on long urban approaches. Sample each stripe
    // against the same surface used by the tyres and driving camera.
    if (w <= 9 && length > 52 && cell.buildings.length) {
      for (let t = -w / 2 + 0.77; t < w / 2 - 0.6; t += 0.95) {
        const d = length * (dx > 0 ? 0.63 : 0.32),
          a = x + d * dx - t * dz,
          b = z + d * dz + t * dx;
        if (a < 0 || b < 0 || a >= size || b >= size) continue;
        for (const [s, k] of [
          [0, -0.235],
          [0, 0.235],
          [3, 0.235],
          [0, -0.235],
          [3, 0.235],
          [3, -0.235],
        ]) {
          const i = a + dx * s - dz * k,
            j = b + dz * s + dx * k;
          markings.vertex(i, height(i, j) + 0.052, j, 0, 0, "#e1ddcc");
        }
      }
    }
    for (let d = 1; d + 2.5 < length; d += 7.5) {
      const a = x + d * dx,
        b = z + d * dz;
      if (a < 0 || b < 0 || a >= size || b >= size) continue;
      for (const [s, t] of [
        [0, -0.08],
        [0, 0.08],
        [2.5, -0.08],
        [2.5, -0.08],
        [0, 0.08],
        [2.5, 0.08],
      ]) {
        const i = a + dx * s - dz * t,
          j = b + dz * s + dx * t;
        markings.vertex(i, height(i, j) + 0.045, j, 0, 0, "#f9f6e5");
      }
    }
  }
  markings.mesh(group, shared.plain);
  buildings(cell, shared, height);
  plants(cell, shared, height);
  return group;
}
export function vehicle(paint = "#b71d16", simple = false, environment) {
  const car = new T.Group(),
    wheels = [];
  function box(x, y, z, w, h, d, c, metal = 0.12) {
    const obj = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({
        color: c,
        metalness: metal,
        roughness: 0.36,
      }),
    );
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    car.add(obj);
    return obj;
  }
  // Bevelled bodywork. Front points toward local -Z.
  function shell(rows, color, metal) {
    const v = [],
      idx = [];
    rows.forEach(([z, y, w, h, top], i) => {
      v.push(
        -w,
        y,
        z,
        w,
        y,
        z,
        w,
        y + h * 0.68,
        z,
        top,
        y + h,
        z,
        -top,
        y + h,
        z,
        -w,
        y + h * 0.68,
        z,
      );
      const k = 6 * i;
      if (i)
        for (let j = 0; j < 6; j++) {
          const a = k + j,
            b = k + ((j + 1) % 6);
          idx.push(a, b, a - 6, a - 6, b, b - 6);
        }
      if (!i || i === rows.length - 1)
        for (let j = 1; j < 5; j++) idx.push(k, k + j, k + j + 1);
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const surface = new T.MeshStandardMaterial({
      color,
      side: T.DoubleSide,
      metalness: metal,
      roughness: 0.32,
      flatShading: true,
    });
    if (environment) {
      surface.roughness = 0.21;
      surface.onBeforeCompile = (shader) => {
        shader.uniforms.panorama = environment.photograph;
        shader.uniforms.skyPower = environment.exposure;
        shader.uniforms.coat = { value: color === "#193147" ? 0.52 : 0.16 };
        shader.fragmentShader =
          "uniform sampler2D panorama; uniform float skyPower,coat;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          vec2 uv=vec2(atan(ray.z,ray.x)/6.2831853+.665,asin(clamp(ray.y,-1.,1.))/3.14159265+.54);
          vec3 refl=texture2D(panorama,uv).rgb;
          float fresnel=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);
          outgoingLight += (coat+.4*fresnel)*skyPower*mix(vec3(.033,.039,.049),refl,smoothstep(.03,.38,ray.y));
          #include <opaque_fragment>`,
          );
      };
    }
    const m = new T.Mesh(g, surface);
    m.castShadow = true;
    car.add(m);
  }
  shell(
    [
      [-2.15, 0.22, 0.79, 0.54, 0.73],
      [-1.85, 0.18, 0.94, 0.68, 0.85],
      [-0.85, 0.18, 0.94, 0.76, 0.85],
      [1.3, 0.19, 0.96, 0.8, 0.86],
      [1.87, 0.17, 0.97, 0.85, 0.86],
      [2.05, 0.2, 0.947, 0.795, 0.83],
      [2.13, 0.24, 0.87, 0.71, 0.75],
    ],
    paint,
    0.31,
  );
  shell(
    [
      [-1.12, 0.87, 0.82, 0.05, 0.79],
      [-0.49, 0.88, 0.82, 0.46, 0.66],
      [-0.26, 0.88, 0.82, 0.51, 0.68],
      [0.62, 0.89, 0.83, 0.5, 0.675],
      [0.81, 0.9, 0.823, 0.45, 0.655],
      [1.32, 0.91, 0.816, 0.26, 0.702],
      [1.64, 0.92, 0.8, 0.06, 0.75],
    ],
    "#193147",
    0.24,
  );
  shell(
    [
      [-0.48, 1.323, 0.664, 0.033, 0.625],
      [-0.27, 1.35, 0.692, 0.062, 0.64],
      [0.58, 1.354, 0.69, 0.059, 0.645],
      [0.82, 1.321, 0.66, 0.032, 0.615],
    ],
    paint,
    0.29,
  );
  if (!simple) {
    box(0, 0.993, 2.035, 1.82, 0.038, 0.17, "#14171e");
    box(0, 0.78, 2.134, 1.69, 0.16, 0.037, "#260e12");
    box(0, 0.39, 2.139, 1.69, 0.033, 0.045, "#13171a");
    box(0, 0.805, 2.16, 1.56, 0.022, 0.03, "#ff4a38").material.emissive.setHex(
      0xa30903,
    );
    for (let i = -3; i <= 3; i++)
      box(i * 0.13, 0.245, 2.15, 0.027, 0.145, 0.105, "#0f1012");
    for (let i = 0; i < 6; i++)
      box(0, 1.19 + i * 0.026, 1.28 - i * 0.069, 1.31, 0.006, 0.02, "#29333a");
  }
  box(0, 0.975, 2.035, 1.71, 0.045, 0.18, paint);
  box(0, 0.29, 2.12, 1.71, 0.19, 0.07, "#20272d");
  const plate = box(0, 0.61, 2.135, 0.54, 0.15, 0.035, "#ffffff");
  plate.material.map = texture(256, 72, (c) => {
    c.fillStyle = "#fffcf0";
    c.fillRect(0, 0, 256, 72);
    c.fillStyle = "#1351c8";
    c.fillRect(0, 0, 20, 72);
    c.fillRect(236, 0, 20, 72);
    c.fillStyle = "#192135";
    c.font = "bold 47px sans-serif";
    c.textAlign = "center";
    c.fillText("ATLAS", 128, 54);
  });
  box(0, 0.804, 2.13, 1.6, 0.074, 0.04, "#441215");
  for (const s of [-1, 1]) {
    const stop = box(s * 0.608, 0.826, 2.17, 0.42, 0.052, 0.04, "#ff3030");
    stop.material.emissive.setHex(0xec1808);
    stop.userData.stop = true;
    box(s * 0.58, 0.64, -2.16, 0.41, 0.13, 0.04, "#e5ffff");
    if (!simple) {
      box(s * 0.93, 0.99, -0.67, 0.24, 0.12, 0.18, paint);
      box(s * 0.813, 1.09, 0.22, 0.046, 0.42, 0.09, "#263039");
      box(
        s * 0.735,
        0.765,
        2.176,
        0.168,
        0.026,
        0.034,
        "#ff3043",
      ).material.emissive.setHex(0xb40000);
      box(s * 0.707, 0.433, 2.15, 0.188, 0.032, 0.024, "#aa1911");
      const pillar = box(s * 0.717, 1.17, 1.242, 0.077, 0.055, 0.972, paint);
      pillar.rotation.x = 0.417;
      pillar.rotation.y = s * 0.093;
      for (const [r, d, col] of [
        [0.084, 0.13, "#bfc2c6"],
        [0.064, 0.14, "#121518"],
      ]) {
        const pipe = new T.Mesh(
          new T.CylinderGeometry(r, r, d, 24),
          new T.MeshStandardMaterial({ color: col }),
        );
        pipe.position.set(s * 0.63, 0.27, 2.148);
        pipe.rotation.x = Math.PI / 2;
        car.add(pipe);
      }
    }
    for (const z of [-1.34, 1.34]) {
      const wheel = new T.Group();
      wheel.position.set(0.9 * s, 0.346, z);
      car.add(wheel);
      wheels.push(wheel);
      for (const [r, w, col] of [
        [0.346, 0.22, "#171b21"],
        [0.222, 0.235, "#9aa3ae"],
        [0.135, 0.245, "#353b40"],
      ]) {
        const m = new T.Mesh(
          new T.CylinderGeometry(r, r, w, 20),
          new T.MeshStandardMaterial({ color: col }),
        );
        m.rotation.z = Math.PI / 2;
        wheel.add(m);
      }
      if (!simple)
        for (let j = 0; j < 3; j++) {
          const spoke = new T.Mesh(
            new T.BoxGeometry(0.257, 0.035, 0.43),
            new T.MeshStandardMaterial({ color: 0xc2c5c6 }),
          );
          spoke.rotation.x = (j * Math.PI) / 3;
          wheel.add(spoke);
        }
    }
  }
  const shadow = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 14, 64, 64, 64);
    g.addColorStop(0, "#000b");
    g.addColorStop(1, "#0000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const contact = new T.Mesh(
    new T.PlaneGeometry(3.2, 6),
    new T.MeshBasicMaterial({
      map: shadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.045;
  car.add(contact);
  car.userData.wheels = wheels;
  return car;
}
export function sky() {
  const sky = new T.Mesh(
    new T.SphereGeometry(6400, 36, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        photograph: { value: surface("sky.webp", true) },
        exposure: { value: 1 },
        top: { value: new T.Color() },
        horizon: { value: new T.Color() },
        sun: { value: new T.Vector3() },
        light: { value: new T.Color() },
      },
      vertexShader:
        "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform sampler2D photograph;uniform float exposure;varying vec3 dir;uniform vec3 sun;uniform vec3 top,horizon,light;
 float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 float noise(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);return mix(mix(rnd(p),rnd(p+vec2(1,0)),f.x),mix(rnd(p+vec2(0,1)),rnd(p+vec2(1,1)),f.x),f.y);}
 void main(){vec3 v=normalize(dir);float y=max(v.y,0.);
 vec3 col=mix(horizon,top,pow(y,.48));vec2 p=v.xz*3./max(.07,y);
 float n=noise(p)*.54+noise(p*2.)*.26+noise(p*4.)*.14+noise(p*8.)*.06;
 col=mix(col,horizon*1.14,smoothstep(.48,.75,n)*smoothstep(.01,.3,y)*.75);
 float s=max(0.,dot(v,sun));col+=light*(.32*pow(s,14.)+.8*pow(s,380.)+smoothstep(.99965,.99987,s));
 vec2 photoUV=vec2(atan(v.z,v.x)/6.2831853+.665,asin(clamp(v.y,-1.,1.))/3.14159265+.54);
 vec3 photo=texture2D(photograph,photoUV).rgb;
 col=mix(col,photo*vec3(.99,1.,1.03)*exposure,.91*smoothstep(-.04,.1,v.y)*min(1.,exposure*2.));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -2;
  return sky;
}
