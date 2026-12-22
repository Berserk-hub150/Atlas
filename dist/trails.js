/* Atlas hiking workspace. All personal files and bookmarks stay in IndexedDB. */
const Trek = (() => {
  const T = TrailData,
    group = L.layerGroup(),
    facilities = L.layerGroup(),
    plot = L.layerGroup(),
    hud = $("#trekControls");
  const color = [
    "#04795e",
    "#ce611c",
    "#5a58bf",
    "#1775ba",
    "#b6456d",
    "#856327",
    "#098792",
    "#a34725",
  ];
  const regions = {
    piemonte: "Piemonte",
    veneto: "Veneto",
    lombardia: "Lombardia",
    liguria: "Liguria",
    emilia_romagna: "Emilia-Romagna",
    lazio: "Lazio",
    molise: "Molise",
    campania: "Campania",
    puglia: "Puglia",
    basilicata: "Basilicata",
    calabria: "Calabria",
    sicilia: "Sicilia",
    sardegna: "Sardegna",
    umbria: "Umbria",
    marche: "Marche",
    toscana: "Toscana",
    valle_aosta: "Valle d’Aosta",
    trentino_alto_adige: "Trentino-Alto Adige",
    friuli_venezia_giulia: "Friuli Venezia Giulia",
    abruzzo: "Abruzzo",
  };
  const presets = [
    ["Trevi", 42.882, 12.784],
    ["Sibillini", 42.932, 13.218],
    ["Camerino", 43.135, 13.067],
    ["Foligno", 42.964, 12.749],
    ["Assisi", 43.065, 12.664],
    ["Firenze", 43.818, 11.285],
    ["Dolomiti", 46.54, 11.82],
    ["Gran Sasso", 42.45, 13.55],
    ["Aosta", 45.733, 7.319],
    ["Friuli", 46.435, 13.31],
    ["Etna", 37.74, 15.0],
    ["Cinque Terre", 44.13, 9.7],
    ["Lago di Como", 45.98, 9.26],
  ];
  const types = {
    hiking: "Trekking",
    foot: "Cammino",
    bicycle: "Bici",
    mtb: "MTB",
    horse: "A cavallo",
    running: "Corsa",
    snowshoe: "Ciaspole",
    ski: "Sci",
    file: "Importato",
  };
  const symbols = {
    alpine_hut: ["Rifugio", "house", "#b05c27"],
    wilderness_hut: ["Bivacco", "tent", "#ae582e"],
    water: ["Acqua potabile segnalata", "droplets", "#1477c7"],
    spring: ["Sorgente", "waves", "#2573ae"],
    peak: ["Vetta", "mountain", "#544872"],
    saddle: ["Valico", "mountain-snow", "#88533c"],
    viewpoint: ["Belvedere", "binoculars", "#763db7"],
    guide: ["Segnavia", "signpost", "#217959"],
    camp_site: ["Campeggio", "tent-tree", "#428050"],
    shelter: ["Riparo", "house", "#984d26"],
    rescue: ["Punto di soccorso", "cross", "#b9464d"],
  };
  const filters = [
    [
      "Rifugi",
      "house",
      ["alpine_hut", "wilderness_hut", "shelter", "camp_site"],
    ],
    ["Acqua", "droplets", ["water", "spring"]],
    ["Vette", "mountain", ["peak", "saddle"]],
    ["Panorami", "binoculars", ["viewpoint"]],
    ["Segnavia", "signpost", ["guide", "rescue"]],
  ];
  const api = {
    hiking: "hiking",
    bicycle: "cycling",
    mtb: "mtb",
    horse: "riding",
    ski: "slopes",
  };
  const activity = {
    all: "Tutte le attività",
    hiking: "A piedi",
    mtb: "MTB",
    bicycle: "Bici",
    horse: "Cavallo",
    ski: "Sci",
    running: "Corsa",
  };
  const dbCache = new Map(),
    dataCache = new Map();
  const poiCells = new Map(),
    terms = new WeakMap();
  let examples = [],
    overlay,
    worldQuery = "",
    regionCount = 0,
    zoneFilter = "",
    index,
    pois = [],
    selectedRoute = null,
    tab = "discover",
    anchor = presets[0].slice(1),
    activePreset = 0,
    q = "",
    kind = "all",
    grading = "",
    length = "",
    incline = "",
    sort = "near",
    online = [],
    results = [],
    pageSize = 24,
    mapToken = 0,
    token = 0,
    selectedFilters = new Set([0, 2]),
    sampleData = [],
    showRelief = true,
    loadTask,
    remoteKind = "hiking",
    remoteState = "",
    db;
  const nf = (n) => Math.round(n).toLocaleString("it-IT");
  const lookup = (id) => index.find((r) => r.id === Number(id));
  const label = (r) =>
    r.tags.name ||
    r.tags["description:it"] ||
    [r.tags.from, r.tags.to].filter(Boolean).join(" – ") ||
    [types[r.tags.route] || "Sentiero", r.tags.ref || r.id].join(" ");
  const center = (r) => [(r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2];
  const finiteNum = (n) =>
    n !== "" && n != null && Number.isFinite(Number(n)) && Number(n) >= 0;
  const iconButton = (key, icon, txt, cls = "") =>
    `<button class="${cls}" data-hike="${key}" title="${esc(txt)}" aria-label="${esc(txt)}">${ico(icon)}</button>`;
  const act = (key, html, cls = "") =>
    `<button class="${cls}" data-hike="${key}">${html}</button>`;
  const closing = () => iconButton("close", "x", "Chiudi sentieri", "round");
  const bounds = (r) =>
    L.latLngBounds([r.box[0], r.box[1]], [r.box[2], r.box[3]]);
  const isActive = () => view === "trek";
  const fmtLen = (r) =>
    r.len != null ? lengthText(r.len / 1000) : "Apri traccia";
  async function binary(file) {
    let r = await fetch("trails/" + file + ".bin");
    if (!r.ok) throw Error("Dati locali non disponibili");
    return JSON.parse(
      fflate.strFromU8(
        fflate.gunzipSync(new Uint8Array(await r.arrayBuffer())),
      ),
    );
  }
  function dbQuery(action, row) {
    return new Promise((ok, fail) => {
      const tx = db.transaction(
          "routes",
          action === "getAll" ? "readonly" : "readwrite",
        ),
        os = tx.objectStore("routes");
      const req = action === "getAll" ? os.getAll() : os[action](row);
      tx.oncomplete = () => ok(req.result);
      tx.onabort = tx.onerror = () => fail(tx.error);
    });
  }
  async function load() {
    if (!loadTask)
      loadTask = Promise.all([
        binary("index"),
        binary("poi"),
        binary("world"),
        (async () => {
          try {
            db = await new Promise((ok, no) => {
              const req = indexedDB.open("atlas-outdoor", 1);
              req.onupgradeneeded = () =>
                req.result.createObjectStore("routes", { keyPath: "id" });
              req.onsuccess = () => ok(req.result);
              req.onerror = () => no(req.error);
            });
            for (const r of await dbQuery("getAll")) dbCache.set(r.id, r);
          } catch {
            db = null;
          }
        })(),
      ])
        .then(([idx, p, abroad]) => {
          examples = abroad.sort(
            (a, b) => (b.osmid === 124456) - (a.osmid === 124456),
          );
          index = idx;
          pois = p;
          regionCount = new Set(index.map((r) => r.z)).size;
          for (const poi of pois) {
            let key = Math.floor(poi[2] * 10) * 4000 + Math.floor(poi[3] * 10);
            if (!poiCells.has(key)) poiCells.set(key, []);
            poiCells.get(key).push(poi);
          }
        })
        .catch((e) => {
          loadTask = null;
          throw e;
        });
    return loadTask;
  }
  async function hydrate(r) {
    if (r.host && !r.segs) {
      const loaded = examples.find((v) => v.id === r.id);
      if (loaded) return loaded;
    }
    if (r.segs) return r;
    if (r.chunk != null) {
      let n = r.chunk;
      if (!dataCache.has(n)) {
        if (dataCache.size > 18)
          dataCache.delete(dataCache.keys().next().value);
        dataCache.set(
          n,
          binary("paths-" + n).catch((e) => {
            dataCache.delete(n);
            throw e;
          }),
        );
      }
      const d = (await dataCache.get(n))[r.id];
      return { ...r, segs: d.parts.map(decodePath), ground: d.ground };
    }
    const resp = await fetch(
      `https://${r.host}.waymarkedtrails.org/api/v1/details/${r.wtype}/${r.osmid}`,
      { signal: AbortSignal.timeout(18000) },
    );
    if (!resp.ok) throw Error();
    const details = T.wmt(await resp.json());
    return { ...r, ...details, tags: { ...r.tags, ...details.tags } };
  }
  function url(hash) {
    try {
      history.replaceState(
        null,
        "",
        location.pathname + location.search + hash,
      );
    } catch {}
  }
  const recorder = TrailRecorder.create(async (r, show, quiet = false) => {
    let durable = Boolean(db);
    try {
      await persist(r);
    } catch {
      dbCache.set(r.id, r);
      durable = false;
    }
    if (quiet) return;
    if (show && isActive()) {
      tab = "library";
      reset();
      details(r);
    }
    notify(
      durable
        ? "Traccia GPS salvata nella raccolta"
        : "Traccia solo in memoria. Esporta il GPX prima di chiudere.",
    );
  });
  function showNetwork(on) {
    overlay?.remove();
    overlay = null;
    $("#wayCredit").hidden = !on;
    if (on) {
      const host = api[remoteKind],
        tile = host === "slopes" ? "slopemap" : host;
      overlay = L.tileLayer(
        "https://tile.waymarkedtrails.org/" + tile + "/{z}/{x}/{y}.png",
        {
          opacity: 0.72,
          zIndex: 4,
          minZoom: 6,
          maxNativeZoom: 15,
          updateWhenIdle: true,
          keepBuffer: 0,
        },
      ).addTo(map);
    }
  }
  function remote(id) {
    const parts = String(id).match(
      /^wmt-(hiking|cycling|riding|mtb|slopes)-(relation|way)-(\d{1,15})$/,
    );
    if (!parts) return null;
    const [, host, wtype, n] = parts;
    return (
      examples.find((t) => t.id === id) || {
        host,
        wtype,
        osmid: +n,
        id,
        tags: { route: Object.keys(api).find((k) => api[k] === host) },
      }
    );
  }
  function leave() {
    showNetwork(false);
    recorder.finish(false);
    token++;
    mapToken++;
    hud.hidden = true;
    selectedRoute = null;
    for (let layer of [group, facilities, plot]) layer.clearLayers().remove();
    Terrain.relief.remove();
    document.body.classList.remove("outdoor");
    if (location.hash.startsWith("#sentieri")) url("");
    queueMicrotask(resetTiles);
  }
  async function open(id) {
    const wasHome = view === "home";
    if (isActive()) {
      if (index) listingView();
      return;
    }
    if (!wasHome) {
      let ll = map.getCenter();
      anchor = [ll.lat, ll.lng];
      activePreset = -1;
    } else {
      anchor = presets[0].slice(1);
      activePreset = 0;
    }
    start("trek");
    token++;
    tab = id && /^\d+$/.test(id) ? "discover" : "world";
    selectedRoute = null;
    document.body.classList.add("outdoor");
    panel.className = "surface hiking";
    panel.innerHTML =
      head("Sentieri") + empty("Caricamento dei percorsi…", "mountain");
    icons();
    resetTiles();
    if (showRelief) Terrain.relief.addTo(map);
    for (const g of [group, facilities, plot]) g.addTo(map);
    if (wasHome) {
      if (tab === "world") placeAt([45.9, 6.886], 11);
      else placeAt(anchor, 13);
    }
    try {
      await load();
      if (!isActive()) return;
      reset();
      toolbar();
      if (!online.length) {
        online = examples;
        remoteKind = "hiking";
        remoteState =
          "Selezione mondiale · apri un itinerario o cerca nella zona visibile.";
      }
      if (id && (lookup(id) || remote(id))) details(lookup(id) || remote(id));
      else listingView();
    } catch (e) {
      if (!isActive()) return;
      panel.innerHTML =
        head("Sentieri") +
        empty("Archivio non disponibile. Riprova tra poco.") +
        act("retry", "Riprova", "more");
      icons();
    }
  }
  function toolbar() {
    hud.hidden = false;
    hud.innerHTML =
      filters
        .map(([name, icon], i) =>
          act("poi:" + i, ico(icon) + name, selectedFilters.has(i) ? "on" : ""),
        )
        .join("") +
      act("shade", ico("mountain-snow") + "Rilievo", showRelief ? "on" : "");
    icons();
  }
  function candidates(a, b, c, d) {
    if ((c - a) * (d - b) > 12) return pois;
    let found = [];
    for (let lat = Math.floor(a * 10); lat <= Math.floor(c * 10); lat++) {
      for (let lon = Math.floor(b * 10); lon <= Math.floor(d * 10); lon++) {
        let cell = poiCells.get(lat * 4000 + lon);
        if (cell) found.push(...cell);
      }
    }
    return found;
  }
  function paintFacilities() {
    if (!isActive()) return;
    facilities.clearLayers();
    if (map.getZoom() < 10 || !selectedFilters.size) return;
    const allowed = new Set([...selectedFilters].flatMap((i) => filters[i][2])),
      b = map.getBounds(),
      c = map.getCenter();
    const worldPois = [...rendered.values()]
      .filter((t) => t.z === map.getZoom())
      .flatMap((t) => t.outdoor || []);
    const rows = candidates(
      b.getSouth(),
      b.getWest(),
      b.getNorth(),
      b.getEast(),
    )
      .concat(worldPois)
      .filter(
        (p) =>
          allowed.has(p[1]) &&
          p[2] >= b.getSouth() &&
          p[2] <= b.getNorth() &&
          p[3] >= b.getWest() &&
          p[3] <= b.getEast(),
      )
      .sort(
        (a, b) => map.distance([a[2], a[3]], c) - map.distance([b[2], b[3]], c),
      );
    let taken = [];
    for (let [id, k, y, x, name, h, water] of rows) {
      const xy = map.latLngToContainerPoint([y, x]);
      if (taken.some((p) => p.distanceTo(xy) < 39)) continue;
      if (taken.length >= 80) break;
      taken.push(xy);
      let [type, icon, clr] = symbols[k],
        title = name || type;
      let status =
        k === "spring" || k === "water"
          ? "Disponibilità e potabilità da verificare."
          : k.includes("hut") || k === "shelter"
            ? "Verifica l’apertura prima di partire."
            : "";
      const p = L.marker([y, x], {
        title,
        icon: L.divIcon({
          className: "out-icon",
          html: `<span style="background:${clr}">${ico(icon)}</span>`,
          iconSize: [25, 25],
        }),
      });
      p.bindPopup(
        `<strong>${esc(title)}</strong><br>${esc(name ? type : "")} ${esc(h ? h + " m" : "")}<br>${esc(status)}<div>${y.toFixed(5)}, ${x.toFixed(5)}</div><a target="_blank" rel="noopener" href="https://www.openstreetmap.org/${id === "tile" ? "#map=16/" + y + "/" + x : (id[0] === "n" ? "node/" : "way/") + id.slice(1)}">OpenStreetMap</a>`,
      );
      p.addTo(facilities);
    }
    icons();
  }
  map.on("moveend", paintFacilities);
  let paintDelay;
  grid.on("tileload", () => {
    if (isActive()) {
      clearTimeout(paintDelay);
      paintDelay = setTimeout(paintFacilities, 260);
    }
  });
  function reset() {
    kind = "all";
    q = zoneFilter = grading = length = incline = "";
    pageSize = 24;
    sort = "near";
  }
  function select(id, options, current, title) {
    return `<label>${esc(title)}<select aria-label="${esc(title)}" id="${id}">${Object.entries(
      options,
    )
      .map(
        ([v, n]) =>
          `<option value="${v}" ${current === v ? "selected" : ""}>${esc(n)}</option>`,
      )
      .join("")}</select></label>`;
  }
  function listingView() {
    Journey.stop();
    showNetwork(tab === "world");
    token++;
    selectedRoute = null;
    plot.clearLayers();
    group.clearLayers();
    url("#sentieri");
    panel.className = "surface hiking";
    panel.scrollTop = 0;
    panel.innerHTML = `<div class="trailHero">${closing()}<h2>Sentieri</h2><div> ${tab === "world" ? "Esplora il mondo · Waymarked Trails" : tab === "library" ? "Le tue tracce" : nf(index.length) + " itinerari · " + regionCount + " regioni italiane"}</div></div>
  <div class="trailBody">
   <div class="trailTabs">${[
     ["world", "Mondo"],
     ["discover", "Italia"],
     ["library", "Raccolta"],
   ]
     .map(([k, t]) => act("tab:" + k, t, tab === k ? "isOn" : ""))
     .join("")}</div>
   ${tab === "discover" ? `<div class="zones">${presets.map(([n], i) => act("zone:" + i, n, i === activePreset ? "isOn" : "")).join("")}</div>` : ""}
   ${
     tab === "world"
       ? `<form id="worldForm" class="hikeSearch"><input type="search" aria-label="Ricerca mondiale" placeholder="Sentiero o luogo nel mondo" value="${esc(worldQuery)}" maxlength="160" autocomplete="off"><button type="submit" class="round" aria-label="Cerca nel mondo">${ico("search")}</button></form>
   <div class="zones">${[
     ["Monte Bianco", 45.9, 6.88],
     ["Yosemite", 37.745, -119.596],
     ["Fuji", 35.36, 138.73],
     ["Kilimangiaro", -3.08, 37.35],
     ["Patagonia", -50.94, -73.02],
     ["Islanda", 63.9, -19.2],
     ["Nepal", 28.65, 83.8],
     ["Nuova Zelanda", -45.42, 167.68],
   ]
     .map(([n, y, x]) => act("globe:" + y + "," + x, n))
     .join(
       "",
     )}</div><div class="remote">${select("onlineMode", { hiking: "A piedi", bicycle: "Bici", mtb: "MTB", horse: "Cavallo", ski: "Sci" }, remoteKind, "Attività")}${act("online", ico("search") + "Cerca qui", "solid")}</div><p id="onlineState" role="status">${esc(remoteState)}</p>${online !== examples ? act("featured", "Torna alla selezione mondiale", "import") : ""}`
       : ""
   }
   ${tab === "library" ? `<p>Tracce salvate su questo dispositivo. Trascina qui le esportazioni delle altre app o scegli i file da importare.</p>` : ""}
   <div class="hikeSearch" ${tab === "world" ? "hidden" : ""}>${ico("search")}<input id="findTrail" type="search" autocomplete="off" placeholder="Nome, numero CAI o zona" value="${esc(q)}" aria-label="Cerca sentiero">${tab === "world" ? "" : iconButton("filters", "sliders-horizontal", "Filtri e ordinamento", "round")}</div>
   <div id="trailFilters" hidden>${tab === "discover" ? select("region", { "": "Tutte", ...Object.fromEntries(Object.entries(regions).sort((a, b) => a[1].localeCompare(b[1], "it"))) }, zoneFilter, "Regione") : ""}${select("sport", activity, kind, "Attività")}${select("difficulty", { "": "Tutte", T: "T · Turistico", E: "E · Escursionistico", EE: "EE · Esperti", EEA: "EEA · Attrezzati", AT: "AT", AE: "AE", unknown: "Non indicata" }, grading, "Scala CAI")}${select("limitKm", { "": "Qualsiasi", 5: "Fino a 5 km", 10: "Fino a 10 km", 20: "Fino a 20 km", long: "Oltre 20 km" }, length, "Lunghezza")}${select("ascent", { "": "Qualsiasi", 300: "Fino a 300 m", 700: "Fino a 700 m", 1000: "Fino a 1.000 m" }, incline, "Salita dichiarata")}${select("order", { near: "Vicinanza", short: "Più brevi", long: "Più lunghi" }, sort, "Ordina per")}${act("reset", "Azzera filtri", "subtle")}</div>
   <div class="between">${act("import", ico("upload") + "Importa tracce", "import")}${act("record", ico("circle-dot") + "GPS", "import gpsAction")}${tab === "discover" ? act("near", ico("scan") + "Cerca qui", "import") : ""}</div>
   <div id="trailList"></div></div>`;
    if ($("#worldForm"))
      $("#worldForm").onsubmit = (e) => {
        e.preventDefault();
        worldQuery = e.target.querySelector("input").value.trim();
        world(worldQuery);
      };
    let delayed;
    const focusedZone = $(".zones .isOn");
    if (focusedZone)
      focusedZone.parentElement.scrollLeft = Math.max(
        0,
        focusedZone.offsetLeft - focusedZone.parentElement.offsetLeft - 30,
      );
    $("#findTrail").oninput = (e) => {
      q = e.target.value;
      pageSize = 24;
      clearTimeout(delayed);
      delayed = setTimeout(() => {
        if (e.target.isConnected) {
          list();
          if (q.trim().length >= 3) focusResults();
        }
      }, 120);
    };
    $("#trailFilters").onchange = () => {
      zoneFilter = $("#region")?.value || "";
      kind = $("#sport").value;
      grading = $("#difficulty").value;
      length = $("#limitKm").value;
      incline = $("#ascent").value;
      sort = $("#order").value;
      pageSize = 24;
      list();
      focusResults();
    };
    if ($("#onlineMode"))
      $("#onlineMode").onchange = (e) => {
        remoteKind = e.target.value;
        showNetwork(true);
        online = [];
        remoteState = "";
        $("#onlineState").textContent = "";
        token++;
        list();
      };
    list();
    paintFacilities();
  }
  function focusResults() {
    if (!results.length || tab === "world") return;
    const box = bounds(results[0]);
    for (const r of results.slice(1, 8)) {
      if (T.distance(center(results[0]), center(r)) < 24000)
        box.extend(bounds(r));
    }
    fit({
      box: [box.getSouth(), box.getWest(), box.getNorth(), box.getEast()],
    });
  }
  function list() {
    const target = $("#trailList");
    if (!target) return;
    const needle = norm(q);
    const source =
      tab === "library"
        ? [...dbCache.values()].reverse()
        : tab === "world"
          ? online
          : index;
    results = source.filter((r) => {
      const t = r.tags;
      if (zoneFilter && r.z !== zoneFilter) return false;
      if (
        kind !== "all" &&
        kind !== t.route &&
        !(kind === "hiking" && t.route === "foot")
      )
        return false;
      if (
        length &&
        (length === "long" ? r.len <= 20000 : r.len > +length * 1000)
      )
        return false;
      if (incline && (!finiteNum(t.ascent) || +t.ascent > +incline))
        return false;
      if (
        grading &&
        !(t.cai_scale || "unknown")
          .split(";")
          .some((g) => g.split(":")[0] === grading)
      )
        return false;
      if (needle) {
        if (!terms.has(r))
          terms.set(
            r,
            norm(
              [
                label(r),
                regions[r.z],
                t.ref,
                t["ref:REI"],
                t.operator,
                t.from,
                t.to,
                t.via,
                t["description:it"],
              ].join(" "),
            ),
          );
        if (!terms.get(r).includes(needle)) return false;
      }
      return true;
    });
    if (tab === "discover" || sort !== "near") {
      for (let r of results) r.near = T.distance(anchor, center(r));
      results.sort((a, b) =>
        sort === "short"
          ? a.len - b.len
          : sort === "long"
            ? b.len - a.len
            : a.near - b.near,
      );
    }
    let emptyText =
      tab === "library"
        ? "Nessuna traccia. Importa GPX, KML, KMZ, GeoJSON, TCX, FIT o ZIP."
        : tab === "world"
          ? "Inquadra una zona e premi “Cerca qui”."
          : "Nessun risultato. Prova a cambiare i filtri.";
    let outside =
      tab === "discover" &&
      !needle &&
      !zoneFilter &&
      results[0]?.near > 40000 &&
      sort === "near";
    target.innerHTML =
      (outside
        ? act(
            "tab:world",
            "Lontano dal catalogo locale? Cerca nel mondo",
            "subtle",
          )
        : "") +
      `<div class="between count"><strong>${tab === "discover" && !needle && !zoneFilter && sort === "near" ? "Vicino al punto scelto" : results.length === 1 ? "1 itinerario" : nf(results.length) + " itinerari"}</strong>${zoneFilter || length || incline || grading || kind !== "all" || needle ? act("reset", "Azzera", "import") : ""}</div>` +
      (results.length
        ? results
            .slice(0, pageSize)
            .map((r, i) => {
              let t = r.tags,
                g = t.cai_scale;
              let desc = [
                t.ref ? "N. " + t.ref : "",
                regions[r.z] || r.source || "Waymarked Trails",
                t.route === "file" ? "" : types[t.route],
                g ? "CAI " + g : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return act(
                "route:" + i,
                `<span class="trailKey" style="--c:${color[i % 8]}">${i + 1}</span><div><strong>${esc(label(r))}</strong><small>${esc(desc)}</small><b>${fmtLen(r)}${finiteNum(t.ascent) ? " · +" + nf(t.ascent) + " m" : ""}${tab === "discover" ? " · a " + lengthText(r.near / 1000) : ""}</b></div>${ico("chevron-right")}`,
                "trailRow",
              );
            })
            .join("") +
          (results.length > pageSize
            ? act("more", "Altri itinerari", "subtle full")
            : "")
        : empty(emptyText, "map")) +
      (tab === "discover"
        ? '<p class="note">Distanze in linea d’aria dal centro del tracciato. La mappa mostra fino a otto risultati. La regione indica l’estratto di origine.</p>'
        : "");
    icons();
    drawList();
  }
  async function drawList() {
    const seq = ++mapToken;
    group.clearLayers();
    const a = results.slice(0, 8);
    const paths = await Promise.all(
      a.map((r) =>
        r.chunk != null || r.segs ? hydrate(r).catch(() => null) : null,
      ),
    );
    if (seq !== mapToken || !isActive() || selectedRoute) return;
    paths.forEach((r, i) => {
      if (!r) return;
      const c = color[i];
      L.polyline(r.segs, {
        weight: 6,
        color: "#fff",
        opacity: 0.87,
        interactive: false,
      }).addTo(group);
      L.polyline(r.segs, { weight: 3.6, color: c, bubblingMouseEvents: false })
        .on("click", () => details(r))
        .addTo(group);
      const longest = r.segs.reduce((a, b) => (a.length > b.length ? a : b));
      L.marker(longest[Math.floor(longest.length * 0.5)], {
        title: label(r),
        zIndexOffset: 500,
        icon: L.divIcon({
          className: "trailDot",
          html: `<b style="background:${c}">${i + 1}</b>`,
          iconSize: [29, 29],
        }),
      })
        .on("click", () => details(r))
        .addTo(group);
    });
  }
  async function world(search = "") {
    const b = map.getBounds(),
      sw = L.CRS.EPSG3857.project(b.getSouthWest()),
      ne = L.CRS.EPSG3857.project(b.getNorthEast());
    if (!search && (ne.x - sw.x > 160000 || ne.y - sw.y > 160000)) {
      $("#onlineState").textContent =
        "Ingrandisci la mappa per limitare la ricerca.";
      return;
    }
    if (!search) {
      worldQuery = "";
      $("#worldForm input").value = "";
    }
    let stamp = ++token;
    online = [];
    list();
    $("#onlineState").textContent = "Cerco gli itinerari della zona…";
    const host = api[remoteKind],
      box = [sw.x, sw.y, ne.x, ne.y].map(Math.round).join(",");
    try {
      const response = await fetch(
        `https://${host}.waymarkedtrails.org/api/v1/list/${search ? "search?query=" + encodeURIComponent(search) + "&limit=35" : "by_area?bbox=" + box + "&limit=80"}`,
        { signal: AbortSignal.timeout(15000) },
      );
      if (!response.ok) throw Error();
      let data = await response.json();
      if (!isActive() || stamp !== token) return;
      online = data.results
        .filter(
          (r) =>
            ["relation", "way"].includes(r.type) && Number.isSafeInteger(r.id),
        )
        .map((r) => ({
          id: "wmt-" + host + "-" + r.type + "-" + r.id,
          host,
          wtype: r.type,
          osmid: r.id,
          tags: {
            name:
              r.name ||
              (Array.isArray(r.itinerary)
                ? r.itinerary.join(" – ")
                : r.itinerary),
            ref: r.ref,
            route: remoteKind,
          },
          len: r.official_length || null,
        }));
      if (search && !online.length) {
        const p =
          parseCoordinate(search) ||
          (await onlineSearch(search, AbortSignal.timeout(10000)))[0];
        if (stamp !== token) return;
        if (p) {
          placeAt([p.lat, p.lng], 12);
          return world();
        }
      }
      remoteState = online.length
        ? "Waymarked Trails · seleziona un itinerario per caricare la traccia."
        : "Nessun itinerario restituito per questa zona.";
    } catch {
      if (stamp !== token) return;
      online = remoteKind === "hiking" ? examples : [];
      remoteState =
        "Ricerca online non disponibile. Riprova tra poco." +
        (online.length ? " Mostro la selezione inclusa." : "");
    }
    listingView();
  }

  function fit(r) {
    const h = map.getSize().y;
    map.fitBounds(bounds(r), {
      paddingTopLeft: mobile() ? [24, 125] : [panel.offsetWidth + 58, 108],
      paddingBottomRight: mobile()
        ? [51, Math.min(panel.clientHeight + 30, h * 0.52)]
        : [78, 56],
      maxZoom: 17,
      animate: false,
    });
  }
  const surfaces = {
    gravel: "Ghiaia",
    paved: "Pavimentato",
    unpaved: "Sterrato",
    dirt: "Terra",
    ground: "Fondo naturale",
    asphalt: "Asfalto",
    grass: "Erba",
    fine_gravel: "Ghiaia fine",
    compacted: "Compatto",
    rock: "Roccia",
    stone: "Pietra",
    concrete: "Cemento",
    sand: "Sabbia",
    scree: "Ghiaione",
    "?": "Non rilevato",
  };
  function detailsTop() {
    return `<div class="detailTop">${act("back", ico("chevron-left") + "Sentieri", "import")}${closing()}</div>`;
  }
  const metric = (n, v) =>
    `<div><small>${esc(n)}</small><b>${esc(v)}</b></div>`;
  function nearby(r) {
    const s = T.sample(r.segs, r.len);
    const [a, b, c, d] = r.box;
    let nearest = candidates(a - 0.003, b - 0.005, c + 0.003, d + 0.005).filter(
      (p) =>
        p[1] !== "guide" &&
        p[2] > a - 0.003 &&
        p[2] < c + 0.003 &&
        p[3] > b - 0.005 &&
        p[3] < d + 0.005,
    );
    if (nearest.length > 5000 || s.length > 2000) return [];
    return nearest
      .map((p) => {
        let m = Infinity;
        for (const { p: v } of s) {
          if (Math.abs(v[0] - p[2]) > 0.003 || Math.abs(v[1] - p[3]) > 0.006)
            continue;
          m = Math.min(m, T.distance(v, [p[2], p[3]]));
        }
        return { p, m };
      })
      .filter((a) => a.m < 250)
      .sort((a, b) => a.m - b.m)
      .slice(0, 20);
  }
  let around = [];
  async function details(item) {
    Journey.stop();
    showNetwork(false);
    if (!item || !isActive()) return;
    const serial = ++token;
    mapToken++;
    selectedRoute = item;
    panel.scrollTop = 0;
    panel.innerHTML =
      detailsTop() + empty("Caricamento della traccia…", "mountain");
    icons();
    group.clearLayers();
    plot.clearLayers();
    let r;
    try {
      r = await hydrate(item);
      if (!r.segs?.length) throw Error();
    } catch {
      if (serial !== token) return;
      panel.innerHTML =
        detailsTop() +
        empty(
          "Traccia non disponibile o composta da altre tappe. Seleziona un singolo tratto.",
        ) +
        (item.host
          ? `<a class="source" href="https://${item.host}.waymarkedtrails.org/#route?id=${item.osmid}" target="_blank" rel="noopener">Vedi Waymarked Trails</a>`
          : "");
      icons();
      return;
    }
    if (serial !== token || !isActive()) return;
    selectedRoute = r;
    sampleData = [];
    around = nearby(r);
    url(r.chunk != null || r.host ? "#sentieri/" + r.id : "#sentieri");
    const t = r.tags,
      isFile = t.route === "file";
    const heading = [
      regions[r.z] || r.source || "Waymarked Trails",
      types[t.route] || "Itinerario",
      t.ref && "N. " + t.ref,
    ]
      .filter(Boolean)
      .join(" · ");
    const ground = Object.entries(r.ground || {})
      .filter(([, n]) => n > 1)
      .sort((a, b) => b[1] - a[1]);
    const tags = [
      ["Partenza indicata", t.from],
      ["Arrivo indicato", t.to],
      ["Passaggio", t.via],
      ["Gestore", t.operator],
      [
        "Segnavia",
        t.symbol === "red and white stripes"
          ? "Strisce bianche e rosse"
          : t.symbol,
      ],
      ["Codice REI", t["ref:REI"]],
      ["Durata indicata", t.duration],
      ["Scala SAC", r.sac?.join(", ") || t.sac_scale],
      ["Scala MTB", r.mtb?.join(", ") || t["mtb:scale"]],
    ].filter((a) => a[1]);
    const source = r.host
      ? `https://${r.host}.waymarkedtrails.org/#route?id=${r.osmid}`
      : "https://www.openstreetmap.org/relation/" + r.id;
    panel.innerHTML =
      detailsTop() +
      `<div class="trailBody detail"><div class="kicker">${esc(heading)}</div>
   <h2>${esc(label(r))}</h2><div class="tripStats">${metric("Distanza", fmtLen(r))}${metric("Salita indicata", finiteNum(t.ascent) ? "+" + nf(t.ascent) + " m" : "—")}${metric("Scala CAI", t.cai_scale || "n.d.")}</div>
   <div class="between actionsT">${act("gpx", ico("download") + "GPX", "solid")}${act("save", ico("bookmark") + (dbCache.has(r.id) ? "Salvato" : "Salva"), "subtle")}${iconButton("focus", "scan", "Inquadra percorso", "round")}${r.chunk != null || r.host ? iconButton("link", "link", "Copia link alla traccia", "round") : ""}</div>
   ${r.segs.length > 1 ? `<p class="warning">${r.segs.length} tratti separati. La continuità del percorso non è garantita.</p>` : ""}
   ${r.restricted ? '<p class="warning">La mappa segnala accessi limitati o privati su alcuni tratti.</p>' : ""}
   ${Journey.actions()}<div id="altitude"><p>Calcolo del profilo altimetrico…</p></div>
   ${act("navigate", ico("route") + "Indicazioni per il primo punto", "subtle full")}
   ${act("record", ico("circle-dot") + "Registra con GPS", "subtle full gpsAction")}
   ${act("print", ico("printer") + "Stampa o salva la scheda in PDF", "subtle full")}
   ${tags.length ? "<h3>Itinerario</h3>" + tags.map(([k, v]) => `<div class="pair"><span>${k}</span><b>${esc(v)}</b></div>`).join("") : ""}
   ${
     ground.length
       ? "<h3>Fondo della traccia</h3>" +
         ground
           .slice(0, 8)
           .map(
             ([k, v]) =>
               `<div class="pair"><span>${esc(surfaces[k] || k)}</span><b>${lengthText(v / 1000)}</b></div>`,
           )
           .join("")
       : ""
   }
   ${around.length ? '<h3>Vicino al tracciato</h3><p class="note">Entro 250 m in linea d’aria dai punti campionati. Verifica accessi, apertura e potabilità.</p>' + around.map(({ p, m }, i) => act("spot:" + i, ico(symbols[p[1]][1]) + textPair(p[4] || symbols[p[1]][0], symbols[p[1]][0] + " · circa " + Math.round(m) + " m"), "choice")).join("") : ""}
   <p class="note">${isFile ? "File importato sul dispositivo." : `<a href="${source}" target="_blank" rel="noopener">${r.host ? "Waymarked Trails" : "OpenStreetMap"} · fonte</a>`} Le condizioni e le chiusure non sono aggiornate in tempo reale. Controlla segnaletica, meteo e avvisi locali.</p>
   <div id="manage"></div></div>`;
    icons();
    fit(r);
    L.polyline(r.segs, {
      color: "#fff",
      weight: 9,
      opacity: 0.94,
      interactive: false,
    }).addTo(group);
    L.polyline(r.segs, {
      color: "#04735a",
      weight: 5.5,
      interactive: false,
    }).addTo(group);
    [r.start, r.end].forEach((p, i) =>
      L.marker(p, {
        icon: L.divIcon({
          className: "trailDot",
          html: `<b style="background:${i ? "#d35432" : "#02644b"}">${i ? "B" : "A"}</b>`,
          iconSize: [29, 29],
        }),
        zIndexOffset: 700,
      }).addTo(group),
    );
    profile(r, serial);
  }
  async function profile(r, serial) {
    const samples = T.sample(r.segs, r.len);
    if (samples.length > 8000) {
      $("#altitude").innerHTML = "<p>Troppi segmenti per il grafico.</p>";
      return;
    }
    try {
      const method = await Terrain.elevation(samples);
      if (serial !== token || !isActive()) return;
      let { low, high, up, down } = T.climb(samples);
      const range = Math.max(1, high - low),
        total = samples.at(-1).d,
        coord = (s) =>
          ((s.d / total) * 300).toFixed(2) +
          " " +
          (92 - (84 * (s.h - low)) / range).toFixed(2);
      let line = samples.map((s) => (s.start ? "M" : "L") + coord(s)).join(" ");
      sampleData = samples;
      $("#altitude").innerHTML =
        `<h3>Profilo altimetrico</h3><div class="between profileTxt"><span>${low} – ${high} m</span><strong id="readout">${fmtLen(r)}</strong></div>
   <div class="plot"><svg viewBox="0 0 300 102" preserveAspectRatio="none" aria-label="Altitudine da ${low} a ${high} metri"><defs><linearGradient id="forest" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#28aa83" stop-opacity=".45"/><stop offset="100%" stop-color="#28aa83" stop-opacity=".06"/></linearGradient></defs>
   <path d="M0 22H300M0 52H300M0 82H300" stroke="currentColor" stroke-opacity=".16" stroke-width="1" stroke-dasharray="3 4"/>
   ${r.segs.length === 1 ? `<path d="${line}L300 102H0Z" fill="url(#forest)"/>` : ""}
   <path d="${line}" fill="none" stroke="#15946e" stroke-width="2.2" stroke-linejoin="round"/></svg><input type="range" min="0" max="1000" value="0" id="profileRange" aria-label="Posizione sul percorso"></div>
   <div class="between profileTxt"><b>Salita +${nf(up)} m</b><b>Discesa −${nf(down)} m</b></div><p class="note">${method}. Dislivelli calcolati sul profilo, con soglia di 4 m. Possono differire dai valori dichiarati.</p>`;
      $("#altitude").insertAdjacentHTML("beforeend", Journey.gauge(samples));
      Journey.sampled(samples);
      const rangeInput = $("#profileRange");
      const update = (v) => {
        const s = samples.find((p) => p.d >= v * total) || samples.at(-1);
        $("#inclineNow").textContent = Journey.grade(s.grade);
        Journey.seek(v);
        $("#readout").textContent =
          lengthText(s.d / 1000) + " · " + Math.round(s.h) + " m";
        plot.clearLayers();
        L.circleMarker(s.p, {
          radius: 6,
          color: "white",
          fillColor: "#d34c20",
          weight: 3,
          fillOpacity: 1,
          interactive: false,
        }).addTo(plot);
      };
      rangeInput.oninput = () => update(rangeInput.value / 1000);
      rangeInput.onpointermove = (e) => {
        if (e.pointerType === "mouse") {
          const b = rangeInput.getBoundingClientRect();
          rangeInput.value = (1000 * (e.clientX - b.left)) / b.width;
          update(rangeInput.value / 1000);
        }
      };
    } catch {
      if (serial === token) {
        $("#altitude").innerHTML = act(
          "retryProfile",
          "Quote non disponibili · Riprova",
          "subtle full",
        );
      }
    }
  }
  async function persist(r) {
    if (db) await dbQuery("put", r);
    dbCache.set(r.id, r);
  }
  async function importFiles(files) {
    if (!files.length) return;
    if (!isActive()) await open();
    if (!index || !isActive()) return;
    if (files.length > 60 || files.reduce((n, f) => n + f.size, 0) > 32000000) {
      notify("Importa fino a 60 file e 32 MB per volta.");
      return;
    }
    const stamp = ++token;
    let ok = 0,
      bad = 0,
      first;
    notify("Lettura locale delle tracce…");
    for (const f of files) {
      try {
        let tracks = await T.file(
          f.name,
          new Uint8Array(await f.arrayBuffer()),
        );
        for (let r of tracks) {
          if (!r) {
            bad++;
            continue;
          }
          try {
            await persist(r);
            first ??= r;
            ok++;
          } catch {
            bad++;
          }
        }
      } catch {
        bad++;
      }
    }
    if (stamp !== token || !isActive()) return;
    if (ok) {
      tab = "library";
      reset();
      if (ok === 1) details(first);
      else listingView();
    }
    notify(
      `${ok} tracce importate${bad ? ", " + bad + " file non letti o non validi" : ""}${db ? "" : " · solo per questa sessione"}`,
    );
  }
  function download() {
    const r = selectedRoute;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([T.gpx(label(r), r.segs)], { type: "application/gpx+xml" }),
    );
    a.download =
      label(r)
        .replace(/[^\p{L}\d _-]/gu, "")
        .slice(0, 80) + ".gpx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  function back() {
    if (selectedRoute) listingView();
    else closePanel();
  }
  function myPosition(p) {
    if (!isActive() || !index || selectedRoute || tab !== "discover") return;
    anchor = p;
    activePreset = -1;
    sort = "near";
    q = zoneFilter = "";
    listingView();
  }
  async function handle(action, n) {
    switch (action) {
      case "close":
        closePanel();
        break;
      case "back":
        back();
        break;
      case "retry":
        closePanel();
        open();
        break;
      case "zone":
        activePreset = +n;
        anchor = presets[+n].slice(1);
        reset();
        placeAt(anchor, 13);
        listingView();
        break;
      case "tab":
        if (n === "discover" && activePreset === 0) placeAt(anchor, 13);
        tab = n;
        reset();
        listingView();
        break;
      case "filters":
        $("#trailFilters").hidden = !$("#trailFilters").hidden;
        break;
      case "near": {
        const c = map.getCenter();
        anchor = [c.lat, c.lng];
        activePreset = -1;
        sort = "near";
        q = zoneFilter = "";
        listingView();
        break;
      }
      case "more":
        pageSize += 32;
        list();
        break;
      case "reset":
        reset();
        listingView();
        break;
      case "route":
        details(results[+n]);
        break;
      case "featured":
        online = examples;
        worldQuery = "";
        remoteKind = "hiking";
        remoteState =
          "Selezione mondiale · apri un itinerario o cerca nella zona visibile.";
        listingView();
        break;
      case "globe":
        placeAt(n.split(",").map(Number), 12);
        world();
        break;
      case "online":
        world();
        break;
      case "poi":
        if (selectedFilters.has(+n)) selectedFilters.delete(+n);
        else selectedFilters.add(+n);
        toolbar();
        paintFacilities();
        if (map.getZoom() < 10)
          notify("Avvicina la mappa per mostrare i punti.");
        break;
      case "shade":
        showRelief = !showRelief;
        if (showRelief) Terrain.relief.addTo(map);
        else Terrain.relief.remove();
        toolbar();
        break;
      case "spot": {
        const p = around[+n].p;
        let id = filters.findIndex((t) => t[2].includes(p[1]));
        selectedFilters.add(id);
        toolbar();
        placeAt([p[2], p[3]], 16);
        paintFacilities();
        plot.clearLayers();
        L.marker([p[2], p[3]], {
          icon: L.divIcon({
            className: "trailDot",
            html: '<b style="background:#007c64">●</b>',
            iconSize: [26, 26],
          }),
        })
          .addTo(plot)
          .bindPopup(esc(p[4] || symbols[p[1]][0]))
          .openPopup();
        break;
      }
      case "retryProfile":
        profile(selectedRoute, token);
        break;
      case "focus":
        fit(selectedRoute);
        break;
      case "record":
        recorder.start();
        break;
      case "stopGPS":
        await recorder.finish();
        break;
      case "import":
        $("#trackFiles").click();
        break;
      case "save": {
        const r = selectedRoute;
        if (dbCache.has(r.id)) {
          $("#manage").innerHTML =
            act("remove", "Rimuovi dalla raccolta", "subtle full") +
            act("cancel", "Annulla", "subtle full");
          $("#manage").scrollIntoView({ block: "nearest" });
          return;
        }
        await persist(r);
        if (r !== selectedRoute) return;
        $("[data-hike=save]").innerHTML = ico("bookmark-check") + "Salvato";
        icons();
        notify(db ? "Salvato nella raccolta" : "Salvato per questa sessione");
        break;
      }
      case "cancel":
        $("#manage").innerHTML = "";
        panel.scrollTop = 0;
        break;
      case "remove": {
        const r = selectedRoute;
        if (db) await dbQuery("delete", r.id);
        dbCache.delete(r.id);
        if (isActive() && r === selectedRoute) listingView();
        break;
      }
      case "link":
        copyText(
          location.origin + location.pathname + "#sentieri/" + selectedRoute.id,
        );
        break;
      case "gpx":
        download();
        break;
      case "print":
        TrailSheet.print(
          selectedRoute,
          label(selectedRoute),
          around,
          sampleData,
          symbols,
        );
        break;
      case "navigate": {
        const r = selectedRoute;
        directions(null, {
          name: "Inizio · " + label(r),
          lat: r.start[0],
          lng: r.start[1],
          type: "Primo punto della traccia",
        });
        break;
      }
    }
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hike]");
    if (btn && isActive())
      handle(...btn.dataset.hike.split(":")).catch(() =>
        notify("Operazione non riuscita. Controlla lo spazio disponibile."),
      );
  });
  $("#trackFiles").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    importFiles(files);
  };
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      importFiles(Array.from(e.dataTransfer.files));
    }
  });
  function link() {
    const match = location.hash.match(
      /^#sentieri(?:\/(\d+|wmt-[a-z]+-(?:relation|way)-\d+))?$/,
    );
    if (match) {
      if (isActive() && index && (lookup(match[1]) || remote(match[1])))
        details(lookup(match[1]) || remote(match[1]));
      else open(match[1]);
    }
  }
  window.addEventListener("hashchange", link);
  queueMicrotask(link);
  return {
    open,
    leave,
    back,
    myPosition,
    current: () =>
      selectedRoute?.segs
        ? {
            segs: selectedRoute.segs,
            name: label(selectedRoute),
            samples: sampleData,
          }
        : null,
  };
})();
