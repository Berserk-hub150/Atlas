/* Two clients of the same Terrarium DEM. WebGL map and portable canvas model. */
const Vista = (() => {
  const box = $("#three"),
    gl = $("#gl"),
    bar = $("#vistaTools"),
    stamp = $("#vistaStatus");
  let scene,
    seq = 0,
    frame,
    guide,
    walker,
    source,
    center,
    render,
    available = false,
    auto = false;
  let heading = -24,
    tilt = 54,
    factor = 1,
    zoom = 1;
  const status = (s) => (stamp.textContent = s);
  const btn = (k, label) =>
    '<button data-vista="' + k + '">' + label + "</button>";
  function close() {
    seq++;
    cancelAnimationFrame(frame);
    clearTimeout(guide);
    scene?.remove();
    scene = null;
    auto = false;
    render = null;
    walker = null;
    box.hidden = true;
    gl.replaceChildren();
    bar.replaceChildren();
    document.body.classList.remove("in3d");
  }
  function update(p) {
    if (box.hidden) return;
    if (scene) {
      if (!p) {
        walker?.remove();
        walker = null;
        return;
      }
      if (!walker) {
        let el = document.createElement("div");
        el.className = "walker";
        el.innerHTML = Journey.person;
        walker = new maplibregl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([p[1], p[0]])
          .addTo(scene);
      }
      walker.setLngLat([p[1], p[0]]);
      if (!scene.getBounds().contains([p[1], p[0]]))
        scene.jumpTo({ center: [p[1], p[0]] });
    } else if (render) render(p);
  }
  function tools(model) {
    bar.innerHTML =
      "<header><b>" +
      esc(source?.name || "Terreno 3D") +
      "</b>" +
      (available ? btn("swap", model ? "Mappa 3D" : "Modello 3D") : "") +
      '</header><div class="vrow"><label>Rilievo <select id="exag">' +
      [1, 1.5, 2, 3]
        .map(
          (n) =>
            '<option value="' +
            n +
            '" ' +
            (n === factor ? "selected" : "") +
            ">" +
            n +
            "×</option>",
        )
        .join("") +
      '</select></label><label>Inclinazione <input type="range" aria-label="Inclinazione" min="5" max="77" value="' +
      tilt +
      '" id="pitch"></label></div><div class="vrow">' +
      btn("left", "↶ 30°") +
      btn("right", "↷ 30°") +
      btn("spin", "Ruota") +
      (source ? '<button data-trip="tour">Simula</button>' : "") +
      (model ? btn("out", "−") + btn("in", "+") : "") +
      "</div>";
    $("#exag").onchange = (e) => {
      factor = +e.target.value;
      if (scene?.getSource("atlas-dem"))
        scene.setTerrain({ source: "atlas-dem", exaggeration: factor });
      else render?.();
    };
    $("#pitch").oninput = (e) => {
      tilt = +e.target.value;
      if (scene) scene.setPitch(tilt);
      else render?.();
    };
    bar.onclick = (e) => {
      let k = e.target.closest("[data-vista]")?.dataset.vista;
      if (!k) return;
      if (k === "swap") {
        open(!model);
        return;
      }
      if (k === "spin") {
        auto = !auto;
        e.target.textContent = auto ? "Ferma" : "Ruota";
        cancelAnimationFrame(frame);
        let last = performance.now();
        const run = (now) => {
          if (!auto) return;
          if (now - last >= 50) {
            rotate((now - last) * 0.008);
            last = now;
          }
          frame = requestAnimationFrame(run);
        };
        if (auto) frame = requestAnimationFrame(run);
      } else if (k === "left" || k === "right") rotate(k === "left" ? -30 : 30);
      else {
        zoom = Math.min(5, Math.max(0.5, zoom * (k === "in" ? 1.25 : 0.8)));
        render?.();
      }
    };
  }
  function rotate(a) {
    heading = (scene ? scene.getBearing() : heading) + a;
    if (scene) scene.setBearing(heading);
    else render?.();
  }
  function features(points) {
    return {
      type: "FeatureCollection",
      features: points.map(({ p, id, label }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p[1], p[0]] },
        properties: { id, label },
      })),
    };
  }
  function signals() {
    if (!scene?.getSource("atlas-cams")) return;
    let b = scene.getBounds();
    const gs = Roads.clusters(
      b,
      (r) => {
        let p = scene.project([r[1], r[0]]);
        return [p.x, p.y];
      },
      scene.getZoom() < 9 ? 85 : scene.getZoom() < 15 ? 45 : 20,
    );
    scene
      .getSource("atlas-cams")
      .setData(
        features(
          gs
            .map((g) => ({ p: g.p, id: 0, label: g.n > 1 ? String(g.n) : "A" }))
            .concat(
              Roads.signals().map((r) => ({ p: r.p, id: 1, label: "!" })),
            ),
        ),
      );
  }
  window.addEventListener("atlasroads", () => {
    signals();
    render?.();
  });
  async function open(forceModel = false) {
    close();
    const n = ++seq;
    source = Journey.source();
    const bounds = source && L.latLngBounds(source.segs.flat());
    center = bounds
      ? bounds.getCenter()
      : selected
        ? L.latLng(selected.lat, selected.lng)
        : map.getCenter().wrap();
    if (!source && !selected && !panel.hidden)
      center = map
        .containerPointToLatLng(
          mobile()
            ? [
                map.getSize().x / 2,
                (map.getSize().y - panel.offsetHeight) / 2 + 50,
              ]
            : [
                (map.getSize().x + panel.offsetWidth + 20) / 2,
                map.getSize().y / 2,
              ],
        )
        .wrap();
    box.hidden = false;
    document.body.classList.add("in3d");
    status("Carico il modello di elevazione…");
    let supported = false;
    try {
      supported = !!document.createElement("canvas").getContext("webgl2");
    } catch {}
    available = supported;
    if (forceModel || !supported) return model(n, bounds);
    tools(false);
    try {
      if (!window.maplibregl)
        await new Promise((ok, no) => {
          const s = document.createElement("script");
          s.src = "vendor/maplibre.js";
          s.onload = ok;
          s.onerror = no;
          document.head.appendChild(s);
        });
      if (n !== seq) return;
      const style = await fetch(
        "https://tiles.openfreemap.org/styles/liberty",
        { signal: AbortSignal.timeout(8500) },
      ).then((r) => r.json());
      if (n !== seq) return;
      const dem = {
        type: "raster-dem",
        encoding: "terrarium",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        tileSize: 256,
        maxzoom: 13,
        attribution: "Mapzen · EU-DEM",
      };
      style.sources["atlas-dem"] = dem;
      style.sources["atlas-shade"] = { ...dem, maxzoom: 12 };
      style.terrain = { source: "atlas-dem", exaggeration: factor };
      style.sky = {
        "sky-color": "#75b6e4",
        "horizon-color": "#eef7fa",
        "fog-color": "#d7e9ef",
        "sky-horizon-blend": 0.55,
        "horizon-fog-blend": 0.55,
        "fog-ground-blend": 0.65,
      };
      const ix = style.layers.findIndex(
        (l) => l.type === "symbol" || l.type === "line",
      );
      style.layers.splice(Math.max(1, ix), 0, {
        id: "atlas-shade",
        type: "hillshade",
        source: "atlas-shade",
        paint: { "hillshade-exaggeration": 0.42 },
      });
      const s = (scene = new maplibregl.Map({
        container: gl,
        style,
        center: [center.lng, center.lat],
        zoom: Math.max(7, map.getZoom() - 1),
        bearing: heading,
        pitch: tilt,
        maxPitch: 78,
        attributionControl: true,
      }));
      if (bounds)
        s.fitBounds(
          [
            [bounds.getWest(), bounds.getSouth()],
            [bounds.getEast(), bounds.getNorth()],
          ],
          {
            padding: mobile() ? 62 : 108,
            duration: 0,
            bearing: heading,
            pitch: tilt,
            maxZoom: 17,
          },
        );
      s.addControl(new maplibregl.NavigationControl());
      guide = setTimeout(() => {
        if (n === seq && !s.isStyleLoaded()) open(true);
      }, 17000);
      s.on("load", () => {
        if (n !== seq) return;
        clearTimeout(guide);
        if (source) {
          s.addSource("trail", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: {
                type: "MultiLineString",
                coordinates: source.segs.map((seg) =>
                  seg.map((p) => [p[1], p[0]]),
                ),
              },
            },
          });
          for (const [id, width, color] of [
            ["edge", 8, "white"],
            ["line", 5, "#1064e9"],
          ])
            s.addLayer({
              id: "atlas-" + id,
              source: "trail",
              type: "line",
              paint: { "line-color": color, "line-width": width },
              layout: { "line-cap": "round", "line-join": "round" },
            });
        }
        s.addSource("atlas-cams", { type: "geojson", data: features([]) });
        s.addLayer({
          id: "atlas-cam-circle",
          type: "circle",
          source: "atlas-cams",
          paint: {
            "circle-radius": 13,
            "circle-color": [
              "case",
              ["==", ["get", "id"], 0],
              "#853f95",
              "#b3461a",
            ],
            "circle-stroke-width": 2,
            "circle-stroke-color": "white",
          },
        });
        const font = style.layers.find((l) => l.layout?.["text-font"])?.layout[
          "text-font"
        ];
        s.addLayer({
          id: "atlas-cam-text",
          type: "symbol",
          source: "atlas-cams",
          layout: {
            "text-field": ["get", "label"],
            "text-size": 11,
            "text-allow-overlap": true,
            ...(font ? { "text-font": font } : {}),
          },
          paint: { "text-color": "white" },
        });
        signals();
        s.on("moveend", signals);
        if (selected)
          new maplibregl.Marker()
            .setLngLat([selected.lng, selected.lat])
            .addTo(s);
        const ll = Journey.current();
        if (ll) update([ll.lat, ll.lng]);
        status("Trascina per esplorare · A autovelox · ! segnalazione");
        s.on("mousemove", (e) => {
          let h = s.queryTerrainElevation(e.lngLat);
          if (Number.isFinite(h))
            status(
              "Quota indicativa " +
                Math.round(h / factor) +
                " m · A autovelox · ! segnalazione",
            );
        });
        s.on("pitchend", () => {
          if (n === seq) $("#pitch").value = tilt = Math.round(s.getPitch());
        });
      });
      s.on("error", (e) => {
        if (n === seq && e.sourceId === "atlas-dem")
          status("Quota non disponibile per alcune aree.");
      });
    } catch {
      if (n === seq) open(true);
    }
  }
  async function model(n, bounds) {
    tools(true);
    zoom = 1;
    const c = document.createElement("canvas");
    c.className = "landscape";
    gl.appendChild(c);
    let radius = Math.max(
      0.002,
      Math.min(3, (360 / 2 ** map.getZoom()) * 1.25),
    );
    if (bounds)
      radius = Math.max(
        0.0015,
        Math.max(
          bounds.getEast() - bounds.getWest(),
          (bounds.getNorth() - bounds.getSouth()) /
            Math.cos((center.lat * Math.PI) / 180),
        ) * 0.73,
      );
    let z = Math.max(2, Math.min(12, Math.floor(Math.log2(360 / radius)))),
      o = map.project(center, z);
    const R = (radius / 360) * 256 * 2 ** z,
      meters =
        (40075017 * Math.cos((center.lat * Math.PI) / 180)) / (256 * 2 ** z);
    const tiles = new Map(),
      jobs = [];
    for (
      let x = Math.floor((o.x - R) / 256);
      x <= Math.floor((o.x + R) / 256);
      x++
    )
      for (
        let y = Math.floor((o.y - R) / 256);
        y <= Math.floor((o.y + R) / 256);
        y++
      ) {
        const request = Terrain.tile(z, (x + 2 ** z) % 2 ** z, y).then((h) =>
          tiles.set(x + "/" + y, h),
        );
        jobs.push(request);
      }
    await Promise.allSettled(jobs);
    if (seq !== n) return;
    if (!tiles.size) {
      status("Rilievo non disponibile. Riprova con una connessione attiva.");
      return;
    }
    const size = 152,
      side = size + 1,
      values = new Float32Array(side * side);
    let min = Infinity,
      max = -Infinity;
    function height(x, y) {
      const u = o.x + x * R,
        v = o.y + y * R,
        t = tiles.get(Math.floor(u / 256) + "/" + Math.floor(v / 256));
      if (!t) return NaN;
      let a = Math.floor(u) & 255,
        b = Math.floor(v) & 255,
        i = 256 * b + a,
        j = a === 255 ? i : i + 1,
        k = b === 255 ? 0 : 256;
      const f = u - Math.floor(u),
        g = v - Math.floor(v);
      return (
        (1 - g) * (t[i] * (1 - f) + t[j] * f) +
        g * (t[i + k] * (1 - f) + t[j + k] * f)
      );
    }
    for (let j = 0; j <= size; j++)
      for (let i = 0; i <= size; i++) {
        let h = height((i * 2) / size - 1, (j * 2) / size - 1);
        if (Number.isFinite(h)) {
          min = Math.min(min, h);
          max = Math.max(max, h);
        }
        values[j * side + i] = h;
      }
    const ctx = c.getContext("2d"),
      world = L.latLngBounds(
        map.unproject(o.subtract([R, R]), z),
        map.unproject(o.add([R, R]), z),
      );
    const local = (p) => {
      const q = map.project(p, z).subtract(o).divideBy(R);
      return [q.x, q.y];
    };
    const lines =
      source?.segs.map((l) =>
        l
          .filter(
            (_, i) =>
              i === l.length - 1 ||
              i % Math.max(1, Math.floor(l.length / 1400)) === 0,
          )
          .map(local),
      ) || [];
    let project,
      fig = document.createElement("div");
    fig.className = "walker projected";
    fig.innerHTML = Journey.person;
    gl.appendChild(fig);
    function screen(p) {
      const [a, b] = local(p),
        h = height(a, b);
      return Math.max(Math.abs(a), Math.abs(b)) > 1 || !Number.isFinite(h)
        ? null
        : project(a, b, h);
    }
    function redraw(p) {
      if (n !== seq) return;
      if (p === undefined) {
        const W = (c.width = gl.clientWidth),
          H = (c.height = gl.clientHeight),
          d = Math.min(W * 0.39, H * 0.47) * zoom;
        const rad = Math.PI / 180,
          s = Math.sin(heading * rad),
          cs = Math.cos(heading * rad),
          v = Math.sin(tilt * rad),
          cv = Math.cos(tilt * rad);
        project = (x, y, h) => {
          const u = x * cs + y * s,
            w = y * cs - x * s,
            k = ((h - (min + max) / 2) / (R * meters)) * factor;
          const scale = d / Math.max(0.5, 1 - (w * v + k * cv) * 0.18);
          return [W / 2 + u * scale, H * 0.49 + (w * cv - k * v) * scale];
        };
        const grid = Array.from(values, (h, i) =>
          project(
            ((i % side) * 2) / size - 1,
            (Math.floor(i / side) * 2) / size - 1,
            h,
          ),
        );
        const order = Array.from(
          { length: size * size },
          (_, i) => i + Math.floor(i / size),
        );
        order.sort(
          (a, b) =>
            (Math.floor(a / side) - Math.floor(b / side)) * cs -
            ((a % side) - (b % side)) * s,
        );
        for (const i of order) {
          const h = values[i],
            u = values[i + 1],
            w = values[i + side];
          if (!Number.isFinite(h + u + w + values[i + side + 1])) continue;
          const f = (h - min) / Math.max(1, max - min),
            light = Math.atan(((u + w - 2 * h) * size) / (3 * R * meters)) * 19;
          const color =
            h <= 0
              ? "#64b2ca"
              : h > 2900
                ? "hsl(205 18% " + (87 + light * 0.45) + "%)"
                : "hsl(" +
                  (155 - 110 * f) +
                  " " +
                  (33 - f * 12) +
                  "% " +
                  (32 + f * 41 + light) +
                  "%)";
          ctx.fillStyle = ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(...grid[i]);
          ctx.lineTo(...grid[i + 1]);
          ctx.lineTo(...grid[i + side + 1]);
          ctx.lineTo(...grid[i + side]);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        for (const line of lines) {
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.beginPath();
          let drawing = false;
          for (const [x, y] of line) {
            const h = height(x, y);
            if (!Number.isFinite(h)) {
              drawing = false;
              continue;
            }
            const xy = project(x, y, h);
            if (drawing) ctx.lineTo(...xy);
            else ctx.moveTo(...xy);
            drawing = true;
          }
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.strokeStyle = "#0757d9";
          ctx.lineWidth = 3.5;
          ctx.stroke();
        }
        const cams = Roads.clusters(
          world,
          (r) => screen(r.slice(0, 2)) || [0, 0],
          40,
        );
        for (const item of cams.concat(
          Roads.signals().map((r) => ({ p: r.p, n: 0 })),
        )) {
          const pt = screen(item.p);
          if (!pt) continue;
          ctx.fillStyle = item.n ? "#76388c" : "#b64419";
          ctx.lineWidth = 2;
          ctx.strokeStyle = "white";
          ctx.beginPath();
          ctx.arc(...pt, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "white";
          ctx.textAlign = "center";
          ctx.font = "bold 11px sans-serif";
          ctx.fillText(
            item.n > 1 ? item.n : item.n ? "A" : "!",
            pt[0],
            pt[1] + 4,
          );
        }
        let ll = Journey.current();
        p = ll ? [ll.lat, ll.lng] : null;
        status(
          (tiles.size < jobs.length ? "Dati parziali · " : "") +
            Math.round(min) +
            "–" +
            Math.round(max) +
            " m · Mapzen / EU-DEM · A autovelox · ! segnalazione",
        );
      }
      const xy = p && screen(p);
      fig.hidden = !xy;
      if (xy) {
        fig.style.left = xy[0] + "px";
        fig.style.top = xy[1] + "px";
      }
    }
    let start;
    c.onpointerdown = (e) => {
      start = e.clientX;
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (start != null) {
        rotate((e.clientX - start) * 0.42);
        start = e.clientX;
      }
    };
    c.onpointercancel = c.onpointerup = () => (start = null);
    c.onwheel = (e) => {
      e.preventDefault();
      zoom = Math.max(0.5, Math.min(5, zoom * Math.exp(-e.deltaY * 0.001)));
      redraw();
    };
    render = redraw;
    redraw();
  }
  window.addEventListener("resize", () => render?.());
  return { open, close, update };
})();
