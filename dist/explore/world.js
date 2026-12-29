import * as T from "../vendor/three.module.js";
import { vehicle, sky, dispose } from "./art.js";
import { Stream } from "./stream.js";
const { clamp, frame, step, speed } = WorldMath;
const choices = ["walk", "drive", "bike", "hike", "fly"];
const hours = [
  ["Giorno", "#3c88cd", "#d8e6e9", "#ffefd9", 2.24, 1.66, 1.48],
  ["Tramonto", "#526298", "#ffd6ab", "#ffae69", 2.05, 1.22, 0.42],
  ["Notte", "#08102b", "#415272", "#bfdeff", 0.61, 0.64, 1],
];
function lighting(scene) {
  const dome = sky(),
    sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight("#e7f2ff", "#ceb29a");
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -48,
    right: 48,
    bottom: -48,
    top: 48,
    near: 1,
    far: 300,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.09;
  sun.shadow.bias = -0.00032;
  scene.add(dome, sun, sun.target, ambient);
  let angle;
  function set(hour) {
    const [name, top, horizon, color, power, skyLight, h] = hours[hour];
    angle = new T.Vector3(1, h, -0.62).normalize();
    const u = dome.material.uniforms;
    u.exposure.value = [1.05, 0.46, 0.01][hour];
    u.top.value.set(top);
    u.horizon.value.set(horizon);
    u.light.value.set(color);
    u.sun.value.copy(angle);
    scene.fog = new T.FogExp2(horizon, hour === 2 ? 0.0028 : 0.0004);
    sun.color.set(color);
    sun.intensity = power;
    ambient.intensity = skyLight;
    return name;
  }
  set(0);
  return {
    set,
    environment: dome.material.uniforms,
    move(camera, p, y) {
      dome.position.copy(camera.position);
      sun.target.position.set(Math.floor(p.x), y, Math.floor(p.z));
      sun.position.copy(sun.target.position).addScaledVector(angle, 120);
    },
    close() {
      dome.material.uniforms.photograph.value.dispose();
      sun.shadow.dispose();
    },
  };
}
function pointCar(car, p, stream, y) {
  const dx = Math.sin(p.yaw),
    dz = -Math.cos(p.yaw);
  const h = (a, b) =>
    stream.height(p.x + a * dx - b * dz, p.z + a * dz + b * dx) ?? y;
  car.position.set(p.x, y + 0.035, p.z);
  car.rotation.set(
    Math.atan2(h(1.34, 0) - h(-1.34, 0), 2.68),
    -p.yaw,
    Math.atan2(h(0, 0.84) - h(0, -0.84), 1.68),
    "YXZ",
  );
}
function traffic(scene) {
  const fleet = ["#c8d2d7", "#3a5870", "#e8be62", "#f5ede1", "#304139"].map(
    (color) => {
      const car = vehicle(color, true);
      car.visible = false;
      scene.add(car);
      const headlights = new T.SpotLight(0xffedcd, 0, 54, 0.55, 0.64, 1.65);
      scene.add(headlights, headlights.target);
      return car;
    },
  );
  return (stream, p, dt, enabled) => {
    fleet.forEach((car, i) => {
      const state = car.userData;
      state.delay ??= 0;
      if (!enabled) {
        car.visible = false;
        state.path = null;
        return;
      }
      if (
        !state.path ||
        stream.cells.get(state.cell) !== state.path.c ||
        Math.hypot(car.position.x - p.x, car.position.z - p.z) > 330
      ) {
        car.visible = false;
        state.path = null;
        if ((state.delay -= dt) > 0) return;
        state.delay = 1;
        const list = [];
        for (const c of stream.cells.values())
          for (const [x, z, u, v, w] of c.roads) {
            if (w < 5 || Math.hypot(u - x, v - z) < 35) continue;
            const dist = Math.hypot(x + c.x - p.x, z + c.z - p.z);
            if (
              dist > 23 &&
              dist < 245 &&
              x >= 0 &&
              x < c.size &&
              z >= 0 &&
              z < c.size
            )
              list.push({ c, x, z, u, v, w });
          }
        if (!list.length) return;
        list.sort((l, r) => score(l) - score(r));
        function score(o) {
          const a = o.x + o.c.x - p.x,
            b = o.z + o.c.z - p.z,
            forward = a * Math.sin(p.yaw) - b * Math.cos(p.yaw);
          return Math.hypot(a, b) - 0.85 * forward;
        }
        const l = list[i % list.length];
        if (
          fleet.some(
            (o) => o.userData.path?.x === l.x && o.userData.path?.z === l.z,
          )
        )
          return;
        state.path = l;
        state.cell = l.c.id;
        state.t = 0;
      }
      const { x, z, u, v, w, c } = state.path,
        len = Math.hypot(u - x, v - z),
        yaw = Math.atan2(u - x, z - v);
      const loc = {
        x: c.x + x + (u - x) * state.t + Math.cos(yaw) * w * 0.19,
        z: c.z + z + (v - z) * state.t + Math.sin(yaw) * w * 0.19,
        yaw,
      };
      const h = stream.height(loc.x, loc.z);
      if (state.t >= 1) {
        // Follow the least abrupt available continuation, including tile crossings.
        let next,
          best = -0.4;
        for (const tile of stream.cells.values())
          for (const [a, b, d, e, width] of tile.roads) {
            if (
              width < 4 ||
              Math.hypot(tile.x + a - c.x - u, tile.z + b - c.z - v) > 1.2
            )
              continue;
            const dot =
              ((d - a) * (u - x) + (e - b) * (v - z)) /
              (len * Math.hypot(d - a, e - b));
            if (dot > best) {
              best = dot;
              next = { c: tile, x: a, z: b, u: d, v: e, w: width };
            }
          }
        if (next) {
          state.path = next;
          state.cell = next.c.id;
          state.t = 0;
          return;
        }
      }
      if (
        h === undefined ||
        state.t >= 1 ||
        stream.collision(loc.x, loc.z, 0.68)
      ) {
        state.path = null;
        car.visible = false;
        return;
      }
      if (Math.hypot(loc.x - p.x, loc.z - p.z) > 5)
        state.t += (dt * (6 + i * 0.7)) / len;
      car.visible = true;
      pointCar(car, loc, stream, h);
    });
  };
}
function drawMap(c, stream, p, trail) {
  c.fillStyle = "#192e37";
  c.fillRect(0, 0, 360, 360);
  c.save();
  c.translate(180, 180);
  c.scale(1.18, 1.18);
  for (const cell of stream.cells.values()) {
    const x = cell.x - p.x,
      z = cell.z - p.z;
    if (x > 160 || z > 160 || x + cell.size < -160 || z + cell.size < -160)
      continue;
    c.save();
    c.translate(x, z);
    c.beginPath();
    c.rect(0, 0, cell.size, cell.size);
    c.clip();
    c.fillStyle = "#294451";
    c.fillRect(0, 0, cell.size, cell.size);
    c.fillStyle = "#3b5360";
    for (const { rings } of cell.buildings) {
      c.beginPath();
      for (const ring of rings) {
        c.moveTo(...ring[0]);
        for (const pt of ring) c.lineTo(...pt);
      }
      c.fill("evenodd");
    }
    c.lineCap = "round";
    for (const [a, b, u, v, w] of cell.roads) {
      c.strokeStyle = w >= 7 ? "#f0d7a4" : "#99b6be";
      c.lineWidth = w * 0.78;
      c.beginPath();
      c.moveTo(a, b);
      c.lineTo(u, v);
      c.stroke();
    }
    c.restore();
  }
  if (trail) {
    c.strokeStyle = "#55ecd4";
    c.lineWidth = 4;
    c.beginPath();
    for (const line of trail) {
      for (let i = 0; i < line.length; i++) {
        const [x, z] = line[i];
        if (i) c.lineTo(x - p.x, z - p.z);
        else c.moveTo(x - p.x, z - p.z);
      }
    }
    c.stroke();
  }
  c.rotate(p.yaw);
  c.fillStyle = "#1787ff";
  c.strokeStyle = "#ffffff";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(0, -21);
  c.lineTo(15, 15);
  c.lineTo(0, 9);
  c.lineTo(-15, 15);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}
export function run(root, signal, { start, name, route, presets, preset }) {
  const el = (s) => root.querySelector(s),
    btn = (k) => el('[data-world="' + k + '"]'),
    canvas = el(".aw-view");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(67, 1, 0.08, 7800);
  const light = lighting(scene),
    car = vehicle(undefined, false, light.environment),
    bots = traffic(scene),
    radar = el(".aw-radar canvas").getContext("2d");
  scene.add(car);
  const headlights = new T.SpotLight(0xffedcd, 0, 54, 0.55, 0.64, 1.65);
  scene.add(headlights, headlights.target);
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const keys = new Set(),
    on = (a, t, f, opts = {}) => a.addEventListener(t, f, { ...opts, signal });
  let mode = route ? "hike" : preset ? "drive" : "walk",
    hour = 0,
    satellite = false,
    stream,
    local,
    ready = false,
    paused = false,
    dead = false,
    first = mode !== "drive",
    lift = 75,
    look = 0,
    pitch = -0.07,
    raf,
    prev = 0,
    updated = 0,
    lastStream = 0,
    noticeUntil = 0,
    auto = false,
    dist = 0,
    trail,
    lastY = 0;
  let keepHeading = false,
    home = start,
    title = name,
    nearestName = "",
    lite = mobile(),
    offroad = false;
  const path = route && Journey.index(route.segs, TrailData);
  const p = { x: 0, z: 0, v: 0, yaw: 0 };
  const geo = () => local.geo(p.x, p.z);
  el("#aw-quality").value = lite ? "lite" : "high";
  el("#aw-preset").value = preset ? String(presets.indexOf(preset)) : "";
  function resize() {
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.55),
    );
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.shadowMap.enabled = !lite;
  }
  on(window, "resize", resize);
  resize();
  function tell(msg, ms = 2300) {
    const box = el(".aw-notice");
    box.hidden = !msg;
    box.textContent = msg;
    noticeUntil = performance.now() + ms;
  }
  function snap(alignOnly = false) {
    const road = stream.nearest(
      p,
      "roads",
      245,
      mode === "drive" || mode === "bike",
    );
    if (!road || !stream.at(road.x, road.z)) {
      tell("Nessuna strada vicina. Prova a spostarti in volo.");
      return false;
    }
    // Prefer the clearer heading when opening a narrow street.
    let yaw = road.yaw;
    const clearance = (angle) => {
      for (let i = 1; i <= 26; i += 2)
        if (
          stream.collision(
            road.x + Math.sin(angle) * i,
            road.z - Math.cos(angle) * i,
            0.26,
          )
        )
          return i;
      return 27;
    };
    if (clearance(yaw) < clearance(yaw + Math.PI)) yaw += Math.PI;
    if (alignOnly) {
      if (road.d < 22) p.yaw = yaw;
      return true;
    }
    const offset = mode === "drive" && road.w >= 6 ? road.w * 0.19 : 0;
    const x = road.x + Math.cos(yaw) * offset,
      z = road.z + Math.sin(yaw) * offset;
    Object.assign(p, { x: road.x, z: road.z, v: 0, yaw });
    if (offset && !stream.collision(x, z, 0.94)) {
      p.x = x;
      p.z = z;
    }
    look = 0;
    pitch = -0.07;
    return true;
  }
  function changed() {
    if (dead) return;
    const c = stream.at(p.x, p.z);
    if (stream.fatal) {
      tell(
        "Impossibile avviare il generatore 3D. Riapri World in un browser aggiornato.",
        60000,
      );
      return;
    }
    if (!ready && c) {
      ready = true;
      if (
        !auto &&
        !keepHeading &&
        mode !== "fly" &&
        (!route || home !== start)
      ) {
        const onRoad =
          mode === "drive" ||
          mode === "bike" ||
          stream.collision(p.x, p.z, 0.32);
        if (onRoad) snap();
        else {
          const nearby = stream.nearest(p, "roads", 12);
          if (nearby) snap(nearby.d > 7);
        }
      }
      lastY = stream.height(p.x, p.z) ?? 0;
      tell(
        c.missing
          ? "Quote mancanti · superficie approssimata"
          : auto
            ? "Percorso automatico · muoviti per interrompere"
            : "",
        2200,
      );
    }
    if (
      !c &&
      stream.errors.has(
        Math.floor(local.x + p.x / local.size) +
          "," +
          Math.floor(local.z + p.z / local.size),
      )
    )
      tell(
        "Zona non disponibile. Riprovo tra poco. Apri le opzioni per cambiare luogo.",
        18000,
      );
  }
  function imagery(active) {
    satellite = active;
    btn("satellite").setAttribute("aria-pressed", String(active));
    el("#aw-imagery").hidden = !active;
    el("#aw-source").hidden = active;
    light.set(hour);
    if (active) {
      pitch = -1.24;
      lift = 2020;
      scene.fog.density = 0.000105;
      tell("Carico Sentinel-2 · 2016…", 15000);
    } else {
      lift = 75;
      pitch = -0.48;
    }
    stream?.setSatellite(active);
  }
  function reset(ll, keep = false) {
    stream?.close();
    local = frame(ll);
    keepHeading = keep;
    ready = false;
    lastStream = 0;
    nearestName = "";
    keys.clear();
    Object.assign(p, { x: 0, z: 0, v: keep ? p.v : 0, yaw: keep ? p.yaw : 0 });
    if (!keep) {
      look = 0;
      pitch = mode === "fly" ? -0.48 : -0.07;
      lift = 75;
    }
    trail = route?.segs.map((g) => g.map((pt) => local.local(pt)));
    stream = new Stream(scene, local, lite, changed);
    stream.onSatellite = (ok) => {
      if (!ok) {
        imagery(false);
        tell("Satellite non disponibile · vista simulata", 4500);
      } else tell("", 1);
    };
    if (satellite) imagery(true);
    stream.tick(p);
    tell("Carico la zona…", 20000);
  }
  function stopAuto() {
    auto = false;
    if (route)
      btn("auto").querySelector("span").textContent = "Segui itinerario";
  }
  function setMode(k) {
    stopAuto();
    if (satellite) {
      imagery(false);
      tell("", 0);
    }
    mode = k;
    p.v = 0;
    first = mode !== "drive";
    look = 0;
    pitch = k === "fly" ? -0.48 : -0.07;
    for (const m of choices)
      btn(m).setAttribute("aria-pressed", String(m === k));
    el(".aw-fly").hidden = k !== "fly";
    if (
      ready &&
      k !== "fly" &&
      (k === "drive" || k === "bike" || stream.collision(p.x, p.z, 0.33))
    )
      snap();
  }
  function action(k) {
    if (k === "satellite") {
      const next = !satellite;
      setMode("fly");
      if (next) {
        hour = 0;
        imagery(true);
      }
      return;
    }
    if (satellite && ["camera", "snap", "auto"].includes(k)) setMode("fly");
    if (choices.includes(k)) return setMode(k);
    if (k === "camera") {
      first = !first;
      look = 0;
      pitch = -0.1;
      tell(first ? "Prima persona" : "Vista esterna");
    }
    if (k === "sun") {
      hour = (hour + 1) % 3;
      tell(light.set(hour));
      if (satellite) scene.fog.density = 0.000105;
    }
    if (k === "snap") {
      stopAuto();
      if (snap()) tell("Posizione sulla strada");
    }
    if (k === "reset") {
      stopAuto();
      reset(home);
    }
    if (k === "auto" && path?.length) {
      if (auto) {
        stopAuto();
        p.v = 0;
        tell("Percorso interrotto");
        return;
      }
      auto = true;
      dist = 0;
      btn("auto").querySelector("span").textContent = "Ferma itinerario";
      reset(path.position(0));
    }
  }
  setMode(mode);
  reset(home);
  on(el("#aw-preset"), "change", (e) => {
    const item = presets[e.target.value];
    title = item?.[0] || name;
    home = item?.slice(1) || start;
    el(".aw-options").hidden = true;
    stopAuto();
    reset(home);
  });
  on(el("#aw-quality"), "change", (e) => {
    lite = e.target.value === "lite";
    resize();
    reset(geo(), true);
  });
  const control = [
    "KeyW",
    "KeyS",
    "KeyA",
    "KeyD",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyQ",
    "KeyE",
    "Space",
  ];
  on(
    window,
    "keydown",
    (e) => {
      if (
        paused ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target.matches("select,input") && !el(".aw-options").hidden)
      )
        return;
      if (e.code === "KeyC" || e.code === "KeyR") {
        if (!e.repeat) action(e.code === "KeyC" ? "camera" : "snap");
        return;
      }
      if (control.includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
        stopAuto();
      }
    },
    { capture: true },
  );
  on(window, "keyup", (e) => keys.delete(e.code));
  on(window, "blur", () => keys.clear());
  on(document, "visibilitychange", () => {
    keys.clear();
    prev = 0;
  });
  for (const [id, key] of Object.entries({
    left: "KeyA",
    right: "KeyD",
    back: "KeyS",
    forward: "KeyW",
    rise: "KeyE",
    drop: "KeyQ",
  })) {
    const b = btn(id);
    on(b, "pointerdown", (e) => {
      b.setPointerCapture(e.pointerId);
      keys.add(key);
      stopAuto();
    });
    on(b, "lostpointercapture", () => keys.delete(key));
  }
  let drag = null;
  on(canvas, "pointerdown", (e) => {
    el(".aw-options").hidden = true;
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY];
  });
  on(canvas, "pointermove", (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    const delta = (e.clientX - drag[0]) * 0.005;
    if (auto || mode === "drive" || mode === "bike") look -= delta;
    else p.yaw -= delta;
    pitch = clamp(pitch + (e.clientY - drag[1]) * 0.005, -1.46, 1.23);
    drag = [e.clientX, e.clientY];
  });
  on(canvas, "lostpointercapture", () => (drag = null));
  on(canvas, "wheel", (e) => {
    if (mode === "fly")
      lift = satellite
        ? clamp(lift + e.deltaY * 1.35, 380, 2900)
        : clamp(lift + e.deltaY * 0.23, 2, 900);
  });
  const is = (...kk) => +kk.some((k) => keys.has(k));
  function travel(dt) {
    if (auto) {
      const v =
        mode === "drive" ? 14 : mode === "fly" ? 28 : mode === "bike" ? 6 : 2.5;
      const next = Math.min(path.length, dist + v * dt),
        pt = path.position(next / path.length);
      const [x, z] = local.local(pt);
      if (Math.hypot(x - p.x, z - p.z) > 50) {
        dist = next;
        reset(pt, true);
        return;
      }
      if (!stream.at(x, z)) {
        p.v = 0;
        if (performance.now() > noticeUntil)
          tell("Attendo la prossima zona…", 950);
        return;
      }
      const [a, b] = local.local(
        path.position(Math.min(1, (next + 6) / path.length)),
      );
      if (Math.hypot(a - x, b - z) > 0.01) p.yaw = Math.atan2(a - x, z - b);
      Object.assign(p, { x, z, v });
      dist = next;
      if (dist >= path.length) {
        stopAuto();
        p.v = 0;
        tell("Arrivo raggiunto");
      }
      return;
    }
    const throttle = is("KeyW", "ArrowUp") - is("KeyS", "ArrowDown"),
      steer = is("KeyD", "ArrowRight") - is("KeyA", "ArrowLeft"),
      rise = is("KeyE") - is("KeyQ");
    const fly = mode === "fly",
      driving = mode === "drive";
    if (fly)
      lift = satellite
        ? clamp(lift + rise * dt * 240, 380, 2900)
        : clamp(lift + rise * dt * 38, 2, 900);
    const blocked = (x, z) => {
      if (!stream.at(x, z)) {
        if (performance.now() > noticeUntil)
          tell("Attendo la prossima zona…", 950);
        return true;
      }
      if (fly) return false;
      if (!driving)
        return !!stream.collision(x, z, mode === "bike" ? 0.43 : 0.28);
      for (const a of [-1.22, 0, 1.22])
        if (
          stream.collision(
            x + a * Math.sin(p.yaw),
            z - a * Math.cos(p.yaw),
            0.88,
          )
        )
          return true;
      return false;
    };
    const old = p.yaw;
    const ok = step(
      p,
      mode,
      throttle,
      steer,
      fly || driving || mode === "bike" ? 0 : rise,
      !!is("Space"),
      dt,
      blocked,
    );
    if (!ok && performance.now() > noticeUntil)
      tell("Ostacolo · R per tornare sulla strada", 1100);
    if (offroad && driving) p.v = clamp(p.v, -5, 9);
    if (driving && Math.abs(p.v) > 1 && !drag) look *= Math.exp(-dt * 3);
    if (!ok) p.yaw = old;
  }
  function hud(now, y) {
    if (now - updated < 125) return;
    updated = now;
    nearestName = stream.nearest(p, "names", 32)?.name || title;
    const ll = geo(),
      c = stream.at(p.x, p.z),
      s = stream.nearest(p, "roads", 16);
    offroad = !s || s.d > s.w / 2 + 0.6;
    el("#aw-name").textContent = satellite ? "Satellite · 2016" : nearestName;
    el("#aw-coords").textContent = ll.map((v) => v.toFixed(5)).join("  ·  ");
    el(".aw-meter strong").textContent = Math.round(Math.abs(p.v) * 3.6);
    el(".aw-track i").style.width =
      Math.min(100, (Math.abs(p.v) / speed[mode]) * 100) + "%";
    el("#aw-alt").textContent =
      (auto
        ? Math.round((dist / path.length) * 100) + "% · "
        : p.v < 0
          ? "R · "
          : "") +
      (c?.missing
        ? "Quota n.d."
        : Math.round(y + (mode === "fly" ? lift : 0)) + " m") +
      (mode === "drive" && offroad ? " · Sterrato" : "");
    drawMap(radar, stream, p, trail);
    if (now > noticeUntil) el(".aw-notice").hidden = true;
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0;
    prev = now;
    if (paused || document.hidden || dead) return;
    if (now - lastStream > 150) {
      stream.tick(p);
      lastStream = now;
    }
    if (!ready) return;
    for (const material of [stream.shared.wall, stream.shared.urban])
      material.userData.illumination.value = [0, 0.18, 1][hour];
    const showing = satellite && !!stream.far?.material.map;
    // The shadow camera only covers the neighbourhood around the player.
    for (const c of stream.cells.values()) {
      c.group.visible = !showing;
      if (showing) continue;
      const far =
        Math.hypot(c.x + c.size / 2 - p.x, c.z + c.size / 2 - p.z) >
        c.size * 1.65;
      c.group.children.forEach((o) => {
        if (o.isInstancedMesh || o.geometry.attributes.color)
          o.castShadow = !far;
        if (o.isInstancedMesh) o.visible = !far || mode === "fly";
      });
    }
    travel(dt);
    if (!ready) return;
    if (Math.hypot(p.x, p.z) > 5000) {
      reset(geo(), true);
      return;
    }
    const y = stream.height(p.x, p.z) ?? lastY;
    lastY = y;
    car.visible = mode === "drive" && !first;
    if (car.visible) {
      pointCar(car, p, stream, y);
      for (const wheel of car.userData.wheels)
        wheel.rotation.x -= (p.v * dt) / 0.346;
      car.children.forEach((o) => {
        if (o.userData.stop)
          o.material.emissiveIntensity = is("Space", "KeyS", "ArrowDown")
            ? 2
            : 0.38;
      });
    }
    bots(stream, p, dt, !showing && el("#aw-traffic").checked);
    const yaw = p.yaw + look,
      sx = Math.sin(yaw),
      sz = -Math.cos(yaw),
      drive = mode === "drive";
    headlights.intensity = drive && hour > 0 ? (hour === 2 ? 465 : 82) : 0;
    const dx = Math.sin(p.yaw),
      dz = -Math.cos(p.yaw);
    headlights.position.set(p.x + dx * 2.19, y + 0.73, p.z + dz * 2.19);
    headlights.target.position.set(
      p.x + dx * 14,
      stream.height(p.x + dx * 14, p.z + dz * 14) ?? y,
      p.z + dz * 14,
    );
    const ahead = stream.height(p.x + sx * 7, p.z + sz * 7) ?? y;
    const slope = mode === "fly" ? 0 : Math.atan2(ahead - y, 7);
    const back = first ? 0 : drive ? 7.2 : 5.5;
    const cx = p.x - sx * back,
      cz = p.z - sz * back;
    const base = mode === "fly" ? lift : drive ? 1.32 : 1.72;
    const bob =
      !auto && first && (mode === "walk" || mode === "hike")
        ? 0.034 * Math.sin(now * 0.011) * Math.min(1, Math.abs(p.v))
        : 0;
    const eye = Math.max(
      (stream.height(cx, cz) ?? y) + 1.2,
      y + base + bob + (first ? 0 : 2.05 - Math.sin(slope) * back),
    );
    camera.position.set(cx, eye, cz);
    camera.rotation.set(
      clamp(pitch + slope - (first ? 0 : 0.18), -1.54, 1.54),
      -yaw,
      0,
      "YXZ",
    );
    light.move(camera, p, y);
    hud(now, y);
    renderer.render(scene, camera);
  }
  on(canvas, "webglcontextlost", (e) => {
    e.preventDefault();
    paused = true;
    tell("Grafica interrotta. Chiudi e riapri World.", 60000);
  });
  raf = requestAnimationFrame(loop);
  return {
    action,
    geo,
    visit({ point, heading }) {
      setMode("walk");
      title = "Foligno";
      home = point;
      start = point;
      el("#aw-preset").value = "";
      el("#aw-preset").options[0].textContent = "Foligno · punto della foto";
      reset(point);
      p.yaw = (heading * Math.PI) / 180;
      keepHeading = true;
    },
    height: () => lastY,
    pause(v) {
      paused = v;
      keys.clear();
      p.v = 0;
    },
    close() {
      dead = true;
      cancelAnimationFrame(raf);
      stream.close();
      light.close();
      dispose(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
