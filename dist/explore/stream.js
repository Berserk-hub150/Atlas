import * as T from "../vendor/three.module.js";
import { resources, renderCell, dispose } from "./art.js";
import { mosaic } from "./satellite.js";
const { wrap, N, near, inside, hit } = WorldMath;
const bundled = new Set(["8770-6022", "8770-6023", "8772-6027", "8768-6020"]);
async function url(i, j) {
  const x = Math.floor(i / 4),
    y = Math.floor(j / 4),
    key = x + "-" + y;
  return new URL(
    bundled.has(key)
      ? "explore/tiles/" + key + ".pbf"
      : await tileURL(x, y, 14),
    document.baseURI,
  ).href;
}
// Each z16 cell spans 16 samples of the z12 DEM. The sampling grid
// includes both endpoints so adjacent cells meet at identical heights.
async function relief(i, j, n, span = 1) {
  const grid = new Float32Array((n + 1) ** 2);
  const data = new Map(),
    jobs = [];
  for (let a = Math.floor(i / 16); a <= Math.floor((i + span) / 16); a++)
    for (let b = Math.floor(j / 16); b <= Math.floor((j + span) / 16); b++) {
      if (b < 0 || b >= 4096) continue;
      jobs.push(
        Terrain.tile(12, wrap(a, 4096), b)
          .then((g) => data.set(a + "," + b, g))
          .catch(() => {}),
      );
    }
  await Promise.all(jobs);
  const h = (a, b) => {
    const x = Math.floor(a / 256),
      y = Math.floor(b / 256);
    return data.get(x + "," + y)?.[wrap(a, 256) + 256 * wrap(b, 256)];
  };
  let missing = false;
  for (let b = 0; b <= n; b++)
    for (let a = 0; a <= n; a++) {
      const x = (i + (a * span) / n) * 16,
        z = (j + (b * span) / n) * 16,
        u = Math.floor(x),
        v = Math.floor(z),
        s = x - u,
        t = z - v;
      const y = h(u, v);
      if (y == null) missing = true;
      const alt = y ?? h(u - 1, v) ?? h(u, v - 1) ?? 0;
      grid[b * (n + 1) + a] =
        (1 - t) * (alt * (1 - s) + (h(u + 1, v) ?? alt) * s) +
        t * ((h(u, v + 1) ?? alt) * (1 - s) + (h(u + 1, v + 1) ?? alt) * s);
    }
  return { grid, missing };
}
export class Stream {
  constructor(scene, frame, lite, onChange) {
    this.scene = scene;
    this.frame = frame;
    this.lite = lite;
    this.onChange = onChange;
    this.shared = resources();
    this.keep = new Set(Object.values(this.shared));
    this.cells = new Map();
    this.pending = new Map();
    this.errors = new Map();
    this.worker = new Worker(new URL("./worker.js", import.meta.url));
    this.worker.onmessage = ({ data }) => {
      const job = this.pending.get(data.id);
      if (!job || data.error) {
        data.bitmap?.close();
        if (job) this.fail(job);
        return;
      }
      job.output = data;
      this.finish(job);
    };
    this.worker.onerror = () => {
      this.fatal = true;
      for (const job of this.pending.values()) this.fail(job);
    };
  }
  fail(job) {
    if (this.closed || this.pending.get(job.id) !== job) return;
    job.output?.bitmap?.close();
    this.pending.delete(job.id);
    this.errors.set(job.id, Date.now() + 18000);
    this.onChange();
  }
  finish(job) {
    if (
      !job.output ||
      !job.dem ||
      this.closed ||
      this.pending.get(job.id) !== job
    )
      return;
    if (!this.want.has(job.id)) {
      job.output.bitmap.close();
      this.pending.delete(job.id);
      return;
    }
    const cell = Object.assign(job, job.output, job.dem);
    delete cell.output;
    delete cell.dem;
    try {
      this.scene.add(renderCell(cell, this.shared));
    } catch (error) {
      console.error(error);
      cell.bitmap.close();
      this.fail(job);
      return;
    }
    this.cells.set(cell.id, cell);
    this.pending.delete(cell.id);
    this.errors.delete(cell.id);
    this.onChange();
  }
  async request(job) {
    this.pending.set(job.id, job);
    const { i, j, id, size, n } = job;
    relief(i, j, n)
      .then((d) => {
        job.dem = d;
        this.finish(job);
      })
      .catch(() => this.fail(job));
    try {
      const w = wrap(i, N),
        src = await url(w, j);
      if (!this.closed)
        this.worker.postMessage({
          id,
          url: src,
          i: w,
          j,
          size,
          res: this.lite ? 768 : 1536,
        });
    } catch {
      this.fail(job);
    }
  }
  setSatellite(active) {
    this.aerial = active;
    this.imaging?.abort();
    const mesh = this.far;
    if (!mesh) return;
    if (!active) {
      mesh.material.map?.dispose();
      mesh.material.map = null;
      mesh.material.vertexColors = true;
      mesh.material.needsUpdate = true;
      mesh.position.y = 0;
      return;
    }
    const controller = (this.imaging = new AbortController());
    const deadline = setTimeout(() => controller.abort(), 12500);
    mosaic(mesh.userData.i, mesh.userData.j, controller.signal)
      .then((canvas) => {
        if (
          this.closed ||
          !this.aerial ||
          mesh !== this.far ||
          this.imaging !== controller
        )
          return;
        const tex = new T.CanvasTexture(canvas);
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = 4;
        mesh.material.map?.dispose();
        mesh.material.map = tex;
        mesh.material.vertexColors = false;
        mesh.material.needsUpdate = true;
        mesh.position.y = 9;
        this.onSatellite?.(true);
      })
      .catch(() => {
        if (
          !this.closed &&
          this.aerial &&
          mesh === this.far &&
          this.imaging === controller
        )
          this.onSatellite?.(false);
      })
      .finally(() => clearTimeout(deadline));
  }
  async landscape(i, j) {
    const key = (this.landKey = i + "," + j),
      n = 192,
      span = 24;
    const { grid } = await relief(i - 12, j - 12, n, span);
    if (this.closed || this.landKey !== key) return;
    const { size, x, z } = this.frame;
    const g = new T.PlaneGeometry(size * span, size * span, n, n).rotateX(
      -Math.PI / 2,
    );
    const colors = [],
      color = new T.Color();
    grid.forEach((v, k) => {
      g.attributes.position.setY(k, v - 9);
      color.set(
        v > 3000
          ? "#dde1ea"
          : v > 1900
            ? "#989389"
            : v > 650
              ? "#67825c"
              : "#899968",
      );
      colors.push(color.r, color.g, color.b);
    });
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const mesh = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    mesh.position.set((i - x) * size, 0, (j - z) * size);
    if (this.far) dispose(this.far);
    this.far = mesh;
    Object.assign(mesh.userData, { i, j });
    if (this.aerial) this.setSatellite(true);
    this.scene.add(mesh);
  }
  at(x, z) {
    const f = this.frame;
    return this.cells.get(
      Math.floor(f.x + x / f.size) + "," + Math.floor(f.z + z / f.size),
    );
  }
  height(x, z) {
    const c = this.at(x, z);
    return c?.height(x - c.x, z - c.z);
  }
  tick(p) {
    const f = this.frame,
      { size } = f,
      u = f.x + p.x / size,
      v = f.z + p.z / size;
    const a = Math.floor(u),
      b = Math.floor(v);
    if (
      !this.landKey ||
      Math.abs(a - this.landX) > 3 ||
      Math.abs(b - this.landZ) > 3
    ) {
      this.landX = a;
      this.landZ = b;
      this.landscape(a, b);
    }
    const jobs = [],
      want = (this.want = new Set()),
      r = this.lite ? 1 : 2;
    for (let i = a - r; i <= a + r; i++)
      for (let j = b - r; j <= b + r; j++) {
        if (j < 0 || j >= N) continue;
        const id = i + "," + j;
        want.add(id);
        if (
          !this.cells.has(id) &&
          !this.pending.has(id) &&
          !(this.errors.get(id) > Date.now())
        )
          jobs.push({
            i,
            j,
            id,
            size,
            x: (i - f.x) * size,
            z: (j - f.z) * size,
            n: 32,
            dist: Math.hypot(i + 0.5 - u, j + 0.5 - v),
          });
      }
    for (const [id, c] of this.cells)
      if (!want.has(id)) {
        dispose(c.group, this.keep);
        this.cells.delete(id);
      }
    for (const id of this.errors.keys())
      if (!want.has(id)) this.errors.delete(id);
    jobs.sort((x, y) => x.dist - y.dist);
    while (!this.fatal && this.pending.size < 4 && jobs.length)
      this.request(jobs.shift());
  }
  nearest(p, kind = "roads", limit = 125, drive = false) {
    let best;
    for (const c of this.cells.values()) {
      if (
        p.x < c.x - limit ||
        p.z < c.z - limit ||
        p.x > c.x + c.size + limit ||
        p.z > c.z + c.size + limit
      )
        continue;
      const row = near(
        p.x - c.x,
        p.z - c.z,
        drive ? c[kind].filter((r) => r[4] >= 4 && r[5] !== "path") : c[kind],
        limit,
      );
      if (row) {
        best = { ...row, x: row.x + c.x, z: row.z + c.z };
        limit = row.d;
      }
    }
    return best;
  }
  collision(x, z, r) {
    const c = this.at(x, z);
    if (!c) return "loading";
    const a = x - c.x,
      b = z - c.z;
    if (hit(a, b, r, c.buildings)) return "building";
    if (
      c.waters.some((g) => g.reduce((odd, l) => inside(a, b, l) !== odd, false))
    ) {
      const s = near(a, b, c.roads, 12);
      if (!s || s.d > s.w / 2) return "water";
    }
    if (
      c.trees.some(([i, j]) => (i - a) ** 2 + (j - b) ** 2 < (r + 0.15) ** 2) ||
      c.lamps.some(([i, j]) => (i - a) ** 2 + (j - b) ** 2 < (r + 0.09) ** 2)
    )
      return "tree";
    return "";
  }
  close() {
    this.closed = true;
    this.imaging?.abort();
    this.worker.terminate();
    for (const job of this.pending.values()) job.output?.bitmap?.close();
    for (const c of this.cells.values()) dispose(c.group, this.keep);
    this.cells.clear();
    if (this.far) dispose(this.far);
    for (const o of this.keep) {
      o.map?.dispose();
      o.dispose();
    }
  }
}
