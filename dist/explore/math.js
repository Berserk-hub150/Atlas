// North is negative Z. Coordinates stay unwrapped in a local session.
const WorldMath = (() => {
  const N = 65536,
    rad = Math.PI / 180,
    clamp = (n, a, b) => Math.max(a, Math.min(n, b)),
    wrap = (x, n) => ((x % n) + n) % n;
  function project([lat, lon]) {
    return [
      ((lon + 180) / 360) * N,
      ((1 -
        Math.asinh(Math.tan(clamp(lat, -85.05112877, 85.05112877) * rad)) /
          Math.PI) /
        2) *
        N,
    ];
  }
  function invert(x, z) {
    return [
      Math.atan(Math.sinh(Math.PI * (1 - (2 * z) / N))) / rad,
      wrap((x / N) * 360, 360) - 180,
    ];
  }
  function frame(ll) {
    const [x, z] = project(ll),
      size =
        (40075016.686 / N) *
        Math.cos(clamp(ll[0], -85.05112877, 85.05112877) * rad);
    return {
      x,
      z,
      size,
      local(p) {
        const [u, v] = project(p);
        return [(wrap(u - x + N / 2, N) - N / 2) * size, (v - z) * size];
      },
      geo(a, b) {
        return invert(x + a / size, z + b / size);
      },
    };
  }
  function near(x, z, rows, limit = Infinity) {
    let best;
    for (const [a, b, c, d, w, name] of rows) {
      const dx = c - a,
        dz = d - b,
        f = clamp(
          ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1),
          0,
          1,
        );
      const u = a + dx * f,
        v = b + dz * f,
        dist = Math.hypot(x - u, z - v);
      if (dist < limit) {
        limit = dist;
        best = { x: u, z: v, d: dist, yaw: Math.atan2(dx, -dz), w, name };
      }
    }
    return best;
  }
  function inside(x, z, ring) {
    let yes = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = ring[i],
        [c, d] = ring[j];
      if (b > z != d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes;
    }
    return yes;
  }
  function hit(x, z, r, buildings) {
    return buildings.some(({ bounds: [l, t, h, b], rings, min }) => {
      if (min > 2.3 || x < l - r || x > h + r || z < t - r || z > b + r)
        return false;
      if (
        inside(x, z, rings[0]) &&
        !rings.slice(1).some((g) => inside(x, z, g))
      )
        return true;
      for (const ring of rings)
        for (let i = 1; i < ring.length; i++) {
          const [a, b] = ring[i - 1],
            [c, d] = ring[i],
            dx = c - a,
            dz = d - b,
            f = clamp(
              ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1),
              0,
              1,
            );
          if ((x - a - dx * f) ** 2 + (z - b - dz * f) ** 2 < r * r)
            return true;
        }
      return false;
    });
  }
  const speed = { walk: 2.1, hike: 1.55, bike: 10, drive: 43, fly: 65 };
  function step(p, mode, throttle, turn, side, brake, dt, blocked) {
    const car = mode === "drive",
      vehicle = car || mode === "bike",
      max = speed[mode],
      acc = car ? 6 : vehicle ? 4 : max * 5;
    const target = brake
      ? 0
      : throttle * max * (throttle < 0 && vehicle ? 0.22 : 1);
    const delta =
      dt *
      (brake
        ? 22
        : !throttle && vehicle
          ? 2.8
          : target * p.v < 0
            ? acc * 2
            : acc);
    p.v += clamp(target - p.v, -delta, delta);
    p.yaw +=
      turn *
      dt *
      (vehicle
        ? (clamp(p.v / (car ? 5 : 3), -1, 1) * 1.45) /
          (1 + Math.abs(p.v) * 0.045)
        : 1.88);
    const dx = (Math.sin(p.yaw) * p.v + Math.cos(p.yaw) * side * max) * dt,
      dz = (-Math.cos(p.yaw) * p.v + Math.sin(p.yaw) * side * max) * dt;
    const count = Math.ceil(Math.hypot(dx, dz) / 0.38);
    for (let i = 0; i < count; i++) {
      const x = p.x + dx / count,
        z = p.z + dz / count;
      if (blocked(x, z)) {
        p.v = 0;
        return false;
      }
      p.x = x;
      p.z = z;
    }
    return true;
  }
  return {
    N,
    clamp,
    wrap,
    project,
    invert,
    frame,
    near,
    inside,
    hit,
    step,
    speed,
  };
})();
if (typeof module !== "undefined") module.exports = WorldMath;
