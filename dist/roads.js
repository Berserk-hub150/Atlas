/* ODbL catalog and personal, device-local reports. */
const Roads = (() => {
  const layer = L.layerGroup().addTo(map),
    own = L.layerGroup().addTo(map);
  const types = {
    work: ["Cantiere", "construction"],
    cam: ["Autovelox mobile", "camera"],
    fixed: ["Autovelox fisso", "camera"],
    closure: ["Strada chiusa", "ban"],
    traffic: ["Coda", "car"],
    hazard: ["Ostacolo", "triangle-alert"],
    crash: ["Incidente", "car-front"],
  };
  const fixedLabels = [
    "Autovelox fisso",
    "Controllo semaforico",
    "Velocità media",
  ];
  let rows = [],
    reports = [],
    loading = true,
    failed = false,
    active = "",
    draft;
  const valid = (r) =>
    r &&
    Object.hasOwn(types, r.t) &&
    TrailData.valid(r.p) &&
    typeof r.id === "string" &&
    /^[\w-]+$/.test(r.id) &&
    Number.isFinite(r.ts) &&
    Number.isFinite(r.until);
  function read() {
    const a = loadLocal("signals", []);
    reports = (Array.isArray(a) ? a : [])
      .filter(valid)
      .filter((r) => !r.until || r.until > Date.now());
  }
  function write() {
    saveLocal("signals", reports);
    paintOwn();
    if (window.dispatchEvent) window.dispatchEvent(new Event("atlasroads"));
  }
  function paintOwn() {
    own.clearLayers();
    for (let r of reports) {
      const [title, icon] = types[r.t];
      const m = L.marker(r.p, {
        zIndexOffset: 840,
        title,
        icon: L.divIcon({
          className: "signalPin",
          html: ico(icon),
          iconSize: [32, 32],
        }),
      }).addTo(own);
      m.on("click", () => show(r));
    }
    icons();
  }
  function query(b) {
    const a = b.getSouth(),
      c = b.getNorth(),
      west = b.getWest(),
      east = b.getEast();
    let l = 0,
      h = rows.length;
    while (l < h) {
      const mid = (l + h) >> 1;
      if (rows[mid][0] < a) l = mid + 1;
      else h = mid;
    }
    let found = [];
    for (let i = l; i < rows.length && rows[i][0] <= c; i++) {
      let x = rows[i][1];
      if (x < west) x += 360;
      else if (x > east) x -= 360;
      if (x >= west && x <= east) found.push(rows[i]);
    }
    return found;
  }
  function clusters(b, project, size) {
    const grid = new Map();
    for (let r of query(b)) {
      let [x, y] = project(r),
        k = Math.floor(x / size) + ":" + Math.floor(y / size),
        g = grid.get(k);
      if (!g) {
        g = { p: r.slice(0, 2), n: 0, first: r, fixed: 0 };
        grid.set(k, g);
      }
      g.n++;
      if (r[2] === 0) g.fixed++;
    }
    return [...grid.values()];
  }
  function limit(r) {
    return r[4]
      ? r[4] + (r[5] === "mph" ? " mph" : " km/h")
      : "Limite non indicato";
  }
  function render() {
    layer.clearLayers();
    let z = map.getZoom();
    const bounds = map.getBounds();
    const groups = clusters(
      bounds,
      (r) => {
        let pt = map.latLngToContainerPoint(r.slice(0, 2));
        return [pt.x, pt.y];
      },
      z < 9 ? 88 : z < 14 ? 49 : z < 17 ? 31 : 1,
    );
    for (let g of groups) {
      const r = g.first,
        c = g.n > 1,
        title = c
          ? g.n + " postazioni · " + g.fixed + " fisse"
          : fixedLabels[r[2]] + " · " + limit(r);
      let marker = L.marker(g.p, {
        zIndexOffset: 425,
        title,
        icon: L.divIcon({
          className: "speedPin" + (c ? " countPin" : ""),
          html: c ? String(g.n) : ico(r[2] === 1 ? "traffic-cone" : "camera"),
          iconSize: c ? [34, 30] : [26, 26],
        }),
      }).addTo(layer);
      if (c && z < map.getMaxZoom())
        marker.on("click", () =>
          placeAt(g.p, Math.min(z + 3, 20), !panel.hidden),
        );
      else
        marker.bindPopup(
          "<strong>" +
            esc(title) +
            "</strong><br>" +
            esc(g.p.map((v) => v.toFixed(5)).join(", ")) +
            '<br>Archivio del 21/09/2026<br><a href="https://speedcams.world/" target="_blank" rel="noopener">SpeedCams.world · OSM</a>',
        );
    }
    icons();
  }
  function close() {
    $("#roadBox").hidden = true;
    document.body.classList.remove("placing");
    active = "";
    draft?.remove();
    draft = null;
  }
  function show(r) {
    close();
    let el = $("#roadBox");
    el.hidden = false;
    el.innerHTML =
      "<header><b>" +
      (r ? types[r.t][0] : "Segnalazioni") +
      '</b><button aria-label="Chiudi segnalazioni" data-road="close">' +
      ico("x") +
      "</button></header>" +
      (r
        ? "<p>" +
          esc(r.p.map((v) => v.toFixed(5)).join(", ")) +
          "<br>" +
          new Date(r.ts).toLocaleString("it-IT") +
          "<br>" +
          (r.until
            ? "Scade il " + new Date(r.until).toLocaleString("it-IT")
            : "Resta finché la rimuovi") +
          '</p><button class="roadAction" data-road="del:' +
          r.id +
          '">Rimuovi segnalazione</button>'
        : '<p>Scegli il tipo, poi tocca il punto sulla mappa. Le segnalazioni restano su questo dispositivo.</p><div class="roadGrid">' +
          Object.entries(types)
            .map(
              ([k, [name, i]]) =>
                '<button data-road="pick:' +
                k +
                '">' +
                ico(i) +
                name +
                "</button>",
            )
            .join("") +
          "</div><p>" +
          (loading
            ? "Caricamento autovelox…"
            : failed
              ? "Archivio non disponibile. Ricarica Atlas."
              : rows.filter((r) => !r[2]).length.toLocaleString("it-IT") +
                " postazioni fisse · 21/09/2026. Visibili anche senza segnalazioni personali. Copertura parziale.") +
          "</p>" +
          (reports.length
            ? "<h4>Le mie segnalazioni</h4>" +
              [...reports]
                .reverse()
                .map(
                  (v) =>
                    '<button class="mySignal" data-road="own:' +
                    v.id +
                    '">' +
                    ico(types[v.t][1]) +
                    types[v.t][0] +
                    " · " +
                    esc(v.p.map((n) => n.toFixed(3)).join(", ")) +
                    "</button>",
                )
                .join("")
            : ""));
    icons();
  }
  function put(p) {
    if (!active) return false;
    let t = active;
    active = "";
    document.body.classList.remove("placing");
    draft = L.marker(p, {
      draggable: true,
      icon: L.divIcon({
        className: "signalPin",
        html: ico(types[t][1]),
        iconSize: [32, 32],
      }),
    }).addTo(map);
    const el = $("#roadBox");
    el.hidden = false;
    el.innerHTML =
      "<header><b>" +
      types[t][0] +
      '</b><button data-road="close" aria-label="Annulla">' +
      ico("x") +
      '</button></header><p>Trascina il simbolo per correggere la posizione.</p><label>Durata <select id="expiration">' +
      [
        [1, "1 ora"],
        [6, "6 ore"],
        [24, "1 giorno"],
        [168, "7 giorni"],
        [0, "Finché la rimuovo"],
      ]
        .map(
          ([n, label]) =>
            '<option value="' +
            n +
            '" ' +
            (n === (t === "fixed" ? 0 : t === "work" ? 168 : 1)
              ? "selected"
              : "") +
            ">" +
            label +
            "</option>",
        )
        .join("") +
      '</select></label><button data-road="confirm:' +
      t +
      '" class="roadAction">Salva qui</button>';
    icons();
    return true;
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-road]");
    if (!btn) return;
    const [action, k] = btn.dataset.road.split(":");
    if (action === "show") {
      Street.close();
      if ($("#roadBox").hidden) show();
      else close();
    }
    if (action === "close") close();
    if (action === "pick") {
      close();
      active = k;
      document.body.classList.add("placing");
      notify("Tocca la mappa per posizionare la segnalazione.");
    }
    if (action === "confirm" && draft) {
      let pt = draft.getLatLng().wrap(),
        ts = Date.now(),
        h = +$("#expiration").value;
      reports.push({
        id: crypto.randomUUID(),
        t: k,
        p: [pt.lat, pt.lng],
        ts,
        until: h ? ts + 3600000 * h : 0,
      });
      close();
      write();
      notify("Segnalazione salvata sul dispositivo.");
    }
    if (action === "del") {
      reports = reports.filter((t) => t.id !== k);
      close();
      write();
      notify("Segnalazione rimossa.");
    }
    if (action === "own") {
      let r = reports.find((t) => t.id === k);
      if (r) {
        placeAt(r.p, 16, !panel.hidden);
        show(r);
      }
    }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "atlas-signals") {
      read();
      paintOwn();
      window.dispatchEvent(new Event("atlasroads"));
    }
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && (active || !$("#roadBox").hidden)) {
        e.stopImmediatePropagation();
        close();
      }
    },
    true,
  );
  setInterval(() => {
    let n = reports.length;
    reports = reports.filter((t) => !t.until || t.until > Date.now());
    if (reports.length < n) {
      write();
      close();
    }
  }, 30000);
  read();
  paintOwn();
  map.on("moveend", render);
  fetch("cameras.bin")
    .then(async (res) => {
      if (!res.ok) throw Error();
      rows = JSON.parse(
        fflate.strFromU8(
          fflate.gunzipSync(new Uint8Array(await res.arrayBuffer())),
        ),
      );
      render();
      window.dispatchEvent(new Event("atlasroads"));
    })
    .catch(() => {
      failed = true;
      notify("Autovelox non caricati. Riprova aggiornando la pagina.");
    })
    .finally(() => (loading = false));
  return { put, close, clusters, query, types, signals: () => reports };
})();
