import * as T from "../vendor/three.module.js";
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
  const colors = ["#456a30", "#617e33", "#304f29", "#7a913d", "#53773b"];
  instances(trees, shared.pole, shared.leaf, ([, , h]) => [
    0.033 * h,
    h * 0.64,
    0.033 * h,
    h * 0.3,
    "#654633",
  ]);
  instances(trees, shared.crown, shared.leaf, ([, , h, t]) => [
    h * (t < 0.22 ? 0.095 : 0.33),
    h * 0.37,
    h * (t < 0.22 ? 0.095 : 0.31),
    h * 0.72,
    colors[Math.floor(t * 5)],
  ]);
  instances(trees, shared.crown, shared.leaf, ([, , h, t]) => [
    h * (t < 0.22 ? 0.075 : 0.21),
    h * 0.27,
    h * (t < 0.22 ? 0.075 : 0.21),
    h * 0.55,
    colors[Math.floor(t * 5)],
    h * 0.09,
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
  return {
    urban: mat(texture(256, 256, (c) => facade(c, true))),
    wall: mat(texture(256, 256, facade)),
    roof: mat(texture(128, 128, roof)),
    plain: mat(null),
    leaf: new T.MeshLambertMaterial({ flatShading: true }),
    light: new T.MeshBasicMaterial(),
    crown: new T.IcosahedronGeometry(1, 1),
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
  const material = new T.MeshLambertMaterial({ map: tex });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
 vec2 grain=floor(vMapUv*8192.);
 diffuseColor.rgb*=0.92+0.16*fract(52.982*fract(dot(grain,vec2(.06711,.005837))));
 `,
    );
  };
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
export function vehicle(paint = "#c82c24", simple = false) {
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
    if (color === "#193147")
      surface.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float sky=smoothstep(.0,.32,reflected.y);
 outgoingLight+=mix(vec3(.025,.034,.036),vec3(.18,.28,.39),sky)*.59;
 #include <opaque_fragment>`,
        );
      };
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
      [2.12, 0.24, 0.89, 0.73, 0.81],
    ],
    paint,
    0.31,
  );
  shell(
    [
      [-1.12, 0.87, 0.82, 0.05, 0.79],
      [-0.42, 0.88, 0.82, 0.51, 0.68],
      [0.77, 0.89, 0.83, 0.5, 0.68],
      [1.64, 0.92, 0.8, 0.06, 0.75],
    ],
    "#193147",
    0.24,
  );
  box(0, 1.39, 0.18, 1.38, 0.058, 1.22, paint);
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
    const stop = box(s * 0.6, 0.8, 2.15, 0.47, 0.12, 0.045, "#ff3030");
    stop.material.emissive.setHex(0xec1808);
    stop.userData.stop = true;
    box(s * 0.58, 0.64, -2.16, 0.41, 0.13, 0.04, "#e5ffff");
    if (!simple) {
      box(s * 0.93, 0.99, -0.67, 0.24, 0.12, 0.18, paint);
      box(s * 0.813, 1.09, 0.22, 0.046, 0.42, 0.09, "#263039");
      box(s * 0.63, 0.26, 2.17, 0.23, 0.09, 0.07, "#bbbbbe");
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
        top: { value: new T.Color() },
        horizon: { value: new T.Color() },
        sun: { value: new T.Vector3() },
        light: { value: new T.Color() },
      },
      vertexShader:
        "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 dir;uniform vec3 sun;uniform vec3 top,horizon,light;
 float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 float noise(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);return mix(mix(rnd(p),rnd(p+vec2(1,0)),f.x),mix(rnd(p+vec2(0,1)),rnd(p+vec2(1,1)),f.x),f.y);}
 void main(){vec3 v=normalize(dir);float y=max(v.y,0.);
 vec3 col=mix(horizon,top,pow(y,.48));vec2 p=v.xz*3./max(.07,y);
 float n=noise(p)*.54+noise(p*2.)*.26+noise(p*4.)*.14+noise(p*8.)*.06;
 col=mix(col,horizon*1.14,smoothstep(.48,.75,n)*smoothstep(.01,.3,y)*.75);
 float s=max(0.,dot(v,sun));col+=light*(.32*pow(s,14.)+.8*pow(s,380.)+smoothstep(.99965,.99987,s));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -2;
  return sky;
}
