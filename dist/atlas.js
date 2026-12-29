"use strict";
const panel = $("#panel"),
  query = $("#query"),
  suggest = $("#suggest"),
  layerBox = $("#layers");
const markerGroup = L.layerGroup().addTo(map),
  routeGroup = L.layerGroup().addTo(map);
let view = "home",
  last = "home",
  category = -1,
  all = false,
  choices = [],
  listing = [],
  searchSerial = 0,
  searchTimer,
  noticeTimer,
  routeSerial = 0,
  keyboard = -1,
  searchField = null,
  geoMarker;
const loadLocal = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem("atlas-" + k)) ?? fallback;
  } catch {
    return fallback;
  }
};
function saveLocal(k, value) {
  try {
    localStorage.setItem("atlas-" + k, JSON.stringify(value));
  } catch {
    notify(
      "Archiviazione locale non disponibile. Salvataggio solo in questa sessione.",
    );
  }
}
let saved = loadLocal("saved", []),
  recent = loadLocal("recent", []);
function notify(msg) {
  clearTimeout(noticeTimer);
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  noticeTimer = setTimeout(() => ($("#toast").hidden = true), 3800);
}
const key = (p) => p.lat.toFixed(5) + "," + p.lng.toFixed(5);
const marked = (p) => saved.some((q) => key(q) === key(p));
const button = (act, icon, label, cls = "round") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  act +
  '" title="' +
  esc(label) +
  '" aria-label="' +
  esc(label) +
  '">' +
  ico(icon) +
  "</button>";
const closeBtn = button("close", "x", "Chiudi"),
  back = button("back", "chevron-left", "Indietro", "round back");
function head(s) {
  return '<div class="head"><h2>' + esc(s) + "</h2>" + closeBtn + "</div>";
}
function empty(text, icon = "map-pin") {
  return '<div class="empty">' + ico(icon) + "<p>" + esc(text) + "</p></div>";
}
const markIcon = (p, i) =>
  button(
    "mark:" + i,
    "bookmark",
    marked(p) ? "Rimuovi dai salvati" : "Salva " + p.name,
    "round mark" + (marked(p) ? " marked" : ""),
  );
function textPair(a, b) {
  return (
    '<div class="txt"><strong>' +
    esc(a) +
    "</strong><small>" +
    esc(b) +
    "</small></div>"
  );
}
function rows(arr) {
  listing = arr;
  return (
    '<div class="list">' +
    arr
      .map(
        (p, i) =>
          '<div class="row"><button class="item" data-do="item:' +
          i +
          '">' +
          (p.pic != null
            ? '<img alt="" src="img/p' + p.pic + '.jpg">'
            : '<div class="thumb">' + ico(cats[p.cat ?? 10][1]) + "</div>") +
          textPair(p.name, p.type) +
          "</button>" +
          markIcon(p, i) +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
function clearSearch() {
  searchSerial++;
  clearTimeout(searchTimer);
  suggest.hidden = true;
  keyboard = -1;
  choices = [];
  searchField = null;
  if ($("#options")) $("#options").innerHTML = "";
}
function searchValue(s) {
  query.value = s;
  $("#search [data-do=clear]").hidden = !s;
}
function start(v) {
  if (typeof Journey !== "undefined") Journey.stop();
  if (typeof Vista !== "undefined" && !$("#three").hidden) Vista.close();
  if (typeof Street !== "undefined") Street.close();
  if (typeof Roads !== "undefined") Roads.close();
  if (view === "trek" && v !== "trek") Trek.leave();
  clearSearch();
  layerBox.hidden = true;
  if (view !== v) panel.scrollTop = 0;
  view = v;
  routing = v === "directions";
  routeSerial++;
  category = -1;
  highlight = [];
  selected = null;
  markerGroup.clearLayers();
  routeGroup.clearLayers();
  panel.hidden = v === "closed";
  panel.className = "surface";
  searchValue("");
  document
    .querySelectorAll("#rail button")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        !b.classList.contains("brand") &&
          b.dataset.do === (v === "place" || v === "category" ? "home" : v),
      ),
    );
  document
    .querySelectorAll("#cats button")
    .forEach((b) => b.classList.remove("active"));
  redrawSoon();
}
function placeAt(ll, zoom, offset = true) {
  const shift = offset
    ? mobile()
      ? [
          0,
          view === "home"
            ? Math.min(66, map.getSize().y * 0.085)
            : Math.min(134, panel.clientHeight * 0.35),
        ]
      : [-(panel.offsetWidth + 20) / 2, 0]
    : [0, 0];
  const point = map.project(ll, zoom).add(shift);
  map.setView(map.unproject(point, zoom), zoom, { animate: false });
}
function home(move = true) {
  start("home");
  panel.className = "surface home" + (all ? " open" : "");
  panel.innerHTML =
    '<div class="hero" data-do="expand"><img src="img/hero.jpg" alt="Veduta del Duomo di Firenze">' +
    closeBtn +
    "<h1>Firenze</h1><small>" +
    ico("map-pin") +
    "Toscana, Italia</small></div><h3>Da non perdere</h3>" +
    rows(places.slice(0, all ? 11 : 4)) +
    '<button class="more" data-do="all">' +
    (all ? "Mostra meno" : "Mostra tutti i luoghi") +
    ico(all ? "chevron-up" : "chevron-down") +
    "</button>";
  icons();
  if (move) placeAt(origin, mobile() ? 15 : 16);
}
function collection(v) {
  start(v);
  const a = v === "saved" ? saved : recent;
  panel.innerHTML =
    head(v === "saved" ? "Luoghi salvati" : "Recenti") +
    (a.length
      ? rows(a) +
        '<div class="pad">' +
        (v === "recent"
          ? '<button class="secondary" data-do="forget">Cancella cronologia</button>'
          : "") +
        "</div>"
      : empty(
          v === "saved"
            ? "Tocca il segnalibro di un luogo per ritrovarlo qui."
            : "Qui troverai gli ultimi luoghi che hai aperto.",
          v === "saved" ? "bookmark" : "history",
        ));
  highlight = a;
  icons();
}
function closePanel() {
  start("closed");
  panel.innerHTML = "";
  query.blur();
  if (location.hash)
    history.replaceState(null, "", location.pathname + location.search);
}
function goBack() {
  if (last === "saved" || last === "recent") collection(last);
  else if (typeof last === "number") showCategory(last);
  else if (last === "home") home();
  else closePanel();
}
function choose(p) {
  if (routing && view === "directions" && query !== searchField) {
    setStop(p);
    return;
  }
  last = view === "category" ? category : view === "place" ? last : view;
  start("place");
  selected = p;
  searchValue(p.name);
  query.blur();
  recent = [p, ...recent.filter((q) => key(p) !== key(q))].slice(0, 30);
  saveLocal("recent", recent);
  const pic =
    p.pic != null
      ? '<div class="hero"><img src="img/p' +
        p.pic +
        '.jpg" alt="' +
        esc(p.name) +
        '">' +
        back +
        closeBtn +
        "</div>"
      : '<div class="head">' + back + "<h2>Luogo</h2>" + closeBtn + "</div>";
  panel.innerHTML =
    pic +
    '<div class="pad details"><h2>' +
    esc(p.name) +
    "</h2><p>" +
    esc(p.type) +
    '</p><div class="actions"><button class="primary" data-do="to">' +
    ico("route") +
    "Indicazioni</button>" +
    markIcon(p, "detail") +
    button("share", "share-2", "Condividi luogo") +
    "</div>" +
    (p.address
      ? "<p>" + esc(p.address) + (p.id != null ? ", Firenze" : "") + "</p>"
      : "") +
    '<button class="coords" data-do="copy">' +
    ico("copy") +
    key(p).replace(",", ", ") +
    '</button><button class="more" style="margin:18px 0 0;width:100%" data-do="from">Parti da qui</button><button class="more" style="margin-top:8px;width:100%" data-explore>Esplora in Atlas World</button></div>';
  L.marker(coords(p), {
    icon: L.divIcon({
      className: "",
      html: '<div class="selectedPin"></div>',
      iconSize: [36, 36],
      iconAnchor: [18, 42],
    }),
    title: p.name,
    interactive: false,
  }).addTo(markerGroup);
  icons();
  placeAt(coords(p), p.z ?? Math.min(19, Math.max(16, map.getZoom())));
}
function toggleMark(p) {
  if (!p) return;
  let was = marked(p);
  saved = was ? saved.filter((q) => key(q) !== key(p)) : [p, ...saved];
  saveLocal("saved", saved);
  if (view === "saved") collection("saved");
  else
    document.querySelectorAll(".mark").forEach((b) => {
      let i = b.dataset.do.split(":")[1];
      if (i === "detail" || (listing[i] && key(listing[i]) === key(p)))
        b.outerHTML = markIcon(p, i);
    });
  icons();
  notify(was ? "Luogo rimosso" : "Aggiunto ai salvati");
}
function showCategory(i) {
  start("category");
  category = i;
  const center = map.getCenter(),
    a = [
      ...places
        .slice(0, 16)
        .filter((p) => p.cat === i && map.getBounds().contains(coords(p))),
      ...visible(i, 1500),
    ];
  const filtered = a
    .filter(
      (p, j) => a.findIndex((q) => q.name === p.name && dist(p, q) < 80) === j,
    )
    .sort((a, b) => dist(center, a) - dist(center, b))
    .slice(0, 32);
  highlight = filtered;
  panel.innerHTML =
    head(cats[i][0]) +
    '<button class="more" data-do="refresh">' +
    ico("refresh-cw") +
    "Cerca in questa zona</button>" +
    (filtered.length
      ? rows(filtered) + '<div class="pad"></div>'
      : empty(
          map.getZoom() < 15
            ? "Avvicina la mappa e ripeti la ricerca per vedere più luoghi."
            : "Nessun risultato tra i dati caricati. Sposta la mappa o riprova.",
        ));
  $("#cats").children[i].classList.add("active");
  icons();
  redrawSoon();
}
const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
function localSearch(s) {
  const point = parseCoordinate(s);
  if (point) return [point];
  const q = norm(s);
  return unique(
    [...places, ...saved, ...recent, ...visible(null, 3000)]
      .filter((p) => norm(p.name + " " + (p.alias || "")).includes(q))
      .sort((a, b) => Number(norm(b.name) === q) - Number(norm(a.name) === q)),
  ).slice(0, 6);
}
function unique(a) {
  const out = [];
  for (let p of a) {
    if (
      !out.some(
        (b) =>
          key(b) === key(p) ||
          (norm(b.name) === norm(p.name) &&
            (dist(b, p) < 200 || (b.type === p.type && p.z && p.z <= 15))),
      )
    )
      out.push(p);
    if (out.length >= 12) break;
  }
  return out;
}
async function onlineSearch(s, signal) {
  const c = map.getCenter(),
    params = new URLSearchParams({
      q: s,
      limit: "7",
      lat: c.lat.toFixed(3),
      lon: c.lng.toFixed(3),
    });
  const r = await fetch("https://photon.komoot.io/api/?" + params, { signal });
  if (!r.ok) throw Error("Ricerca");
  return (await r.json()).features
    .map((f) => {
      const [lng, lat] = f.geometry.coordinates,
        p = f.properties;
      const name =
        p.name || [p.street, p.housenumber].filter(Boolean).join(" ");
      const type =
        [
          ...new Set(
            [
              p.city,
              p.state,
              p.country === "Italy" ? "Italia" : p.country,
            ].filter((s) => s && s !== name),
          ),
        ].join(", ") || "OpenStreetMap";
      return {
        name,
        type,
        lat,
        lng,
        address: p.name
          ? [p.street, p.housenumber].filter(Boolean).join(" ")
          : "",
        cat: 10,
        z:
          { city: 14, town: 15, country: 6, state: 9, village: 15 }[p.type] ??
          17,
      };
    })
    .filter((p) => p.name && Number.isFinite(p.lng) && Math.abs(p.lat) < 85.06);
}
function present(field, arr, msg = "") {
  let el = field === query ? suggest : $("#options");
  if (!el) return;
  choices = arr;
  keyboard = -1;
  el.hidden = false;
  el.innerHTML =
    (field !== query
      ? '<button class="choice" data-do="gps">' +
        ico("locate-fixed") +
        "La mia posizione</button>"
      : "") +
    arr
      .map(
        (p, i) =>
          '<button class="choice" data-do="pick:' +
          i +
          '">' +
          ico("map-pin") +
          textPair(p.name, p.type) +
          "</button>",
      )
      .join("") +
    (msg ? '<p style="padding:0 12px">' + esc(msg) + "</p>" : "");
  icons();
}
let pending;
function search(field, submit = false) {
  clearSearch();
  searchField = field;
  let serial = searchSerial,
    s = field.value.trim();
  pending?.abort();
  if (field === query) searchValue(field.value);
  if (!s) {
    present(
      field,
      unique([...recent, ...saved, ...places.slice(0, 4)]).slice(0, 5),
    );
    return;
  }
  let local = localSearch(s);
  if (submit && local.length) {
    accept(local[0]);
    return;
  }
  present(
    field,
    local,
    s.length < 2 ? "Inserisci almeno due caratteri." : "Ricerca in corso…",
  );
  if (s.length < 2) return;
  searchTimer = setTimeout(
    async () => {
      pending = new AbortController();
      try {
        let remote = await onlineSearch(
          s,
          AbortSignal.any([pending.signal, AbortSignal.timeout(8500)]),
        );
        if (serial !== searchSerial || keyboard >= 0) return;
        const arr = unique([...local, ...remote]).slice(0, 8);
        if (submit && arr.length) accept(arr[0]);
        else present(field, arr, arr.length ? "" : "Nessun luogo trovato.");
      } catch {
        if (serial === searchSerial)
          present(
            field,
            local,
            local.length
              ? "Solo risultati locali."
              : "Ricerca online non disponibile. Riprova.",
          );
      }
    },
    submit ? 0 : 470,
  );
}
function accept(p) {
  if (!p) return;
  if (searchField === query) {
    if (routing) closePanel();
    choose(p);
  } else setStop(p);
}
function keypress(e) {
  if (!searchField) return;
  if (e.key === "Enter") {
    e.preventDefault();
    if (keyboard >= 0) accept(choices[keyboard]);
    else search(searchField, true);
  }
  if (choices.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    keyboard =
      (keyboard + (e.key === "ArrowDown" ? 1 : -1) + choices.length) %
      choices.length;
    document.querySelectorAll('[data-do^="pick:"]').forEach((el, i) => {
      el.classList.toggle("picked", i === keyboard);
      if (i === keyboard) el.scrollIntoView({ block: "nearest" });
    });
  }
}
query.onfocus = () => search(query);
query.oninput = () => search(query);
query.onkeydown = keypress;
$("#search").onsubmit = (e) => {
  e.preventDefault();
  search(query, true);
};
const modes = [
  ["auto", "car-front", "Auto"],
  ["pedestrian", "footprints", "A piedi"],
  ["bicycle", "bike", "Bici"],
];
let stops = [null, null],
  idx = 0,
  mode = "pedestrian",
  routePath = [],
  steps = [];
function directions(a = null, b = null) {
  start("directions");
  panel.className = "surface routing";
  stops = [a, b];
  idx = a ? 1 : 0;
  panel.innerHTML =
    head("Indicazioni") +
    '<div class="pad"><div class="modes">' +
    modes
      .map(
        ([k, icon, name]) =>
          '<button class="mode ' +
          (k === mode ? "active" : "") +
          '" data-do="mode:' +
          k +
          '">' +
          ico(icon) +
          name +
          "</button>",
      )
      .join("") +
    '</div><div class="fields">' +
    ["Partenza", "Destinazione"]
      .map(
        (ph, i) =>
          "<label>" +
          ico(i ? "map-pin" : "circle-dot") +
          '<input autocomplete="off" maxlength="160" id="stop' +
          i +
          '" aria-label="' +
          ph +
          '" placeholder="' +
          ph +
          '" value="' +
          esc(stops[i]?.name || "") +
          '"></label>',
      )
      .join("") +
    button("swap", "arrow-up-down", "Inverti percorso") +
    '</div><div id="options"></div><button class="primary go" data-do="route">Calcola percorso</button><div id="results" aria-live="polite"></div></div>';
  for (let i = 0; i < 2; i++) {
    const field = $("#stop" + i);
    field.onfocus = () => {
      idx = i;
      field.select();
      search(field);
    };
    field.oninput = () => {
      idx = i;
      stops[i] = null;
      routeSerial++;
      drawStops();
      $("#results").innerHTML = "";
      search(field);
    };
    field.onkeydown = keypress;
  }
  drawStops();
  icons();
  if (a && b) calculate();
  else
    $("#results").innerHTML =
      '<p>Seleziona due luoghi sulla mappa o cerca gli indirizzi.</p><button class="choice" data-do="example">' +
      ico("route") +
      "Dal Duomo a Ponte Vecchio</button>";
  icons();
}
function drawStops() {
  Journey.stop();
  routeGroup.clearLayers();
  routePath = [];
  steps = [];
  stops.forEach((p, i) => {
    if (p)
      L.marker(coords(p), {
        icon: L.divIcon({
          className: "",
          html:
            '<div class="end ' +
            (i ? "b" : "") +
            '">' +
            (i ? "B" : "A") +
            "</div>",
          iconSize: [28, 28],
        }),
        interactive: false,
      }).addTo(routeGroup);
  });
}
function setStop(p) {
  clearSearch();
  $("#stop" + idx).value = p.name;
  $("#stop" + idx).blur();
  stops[idx] = p;
  idx = 1 - idx;
  drawStops();
  if (stops.every(Boolean)) calculate();
  else {
    placeAt(coords(p), p.z || 16);
    $("#results").innerHTML =
      "<p>Ora scegli " + (idx ? "la destinazione" : "la partenza") + ".</p>";
  }
}
async function calculate() {
  clearSearch();
  let serial = ++routeSerial;
  const el = $("#results");
  drawStops();
  el.innerHTML = "<p>Calcolo del percorso…</p>";
  try {
    for (let i = 0; i < 2; i++)
      if (!stops[i]) {
        let val = $("#stop" + i).value.trim();
        if (!val) {
          el.innerHTML = "<p>Inserisci partenza e destinazione.</p>";
          return;
        }
        let p =
          localSearch(val)[0] ||
          (await onlineSearch(val, AbortSignal.timeout(8000)))[0];
        if (serial !== routeSerial) return;
        if (!p) {
          el.innerHTML =
            "<p>Luogo non trovato. Prova con un indirizzo più preciso.</p>";
          return;
        }
        stops[i] = p;
        $("#stop" + i).value = p.name;
      }
    if (dist(...stops) < 5) {
      el.innerHTML = "<p>Scegli due punti diversi.</p>";
      return;
    }
    drawStops();
    const payload = {
      locations: stops.map(({ lat, lng }) => ({ lat, lon: lng })),
      costing: mode,
      directions_options: { language: "it-IT", units: "kilometers" },
    };
    const example = stops[0].id === 0 && stops[1].id === 1;
    let res = await fetch(
      example
        ? mode + ".json"
        : "https://valhalla1.openstreetmap.de/route?json=" +
            encodeURIComponent(JSON.stringify(payload)),
      { signal: AbortSignal.timeout(15000) },
    );
    if (!res.ok) throw Error("Percorso");
    let { trip } = await res.json();
    if (serial !== routeSerial) return;
    const leg = trip.legs[0];
    routePath = decodePath(leg.shape);
    steps = leg.maneuvers;
    if (routePath.length < 2) throw Error("Traccia vuota");
    let gap = false;
    for (let i = 0; i < 2; i++) {
      const snap = routePath[i === 0 ? 0 : routePath.length - 1];
      if (map.distance(coords(stops[i]), snap) > 30) gap = true;
      if (map.distance(coords(stops[i]), snap) > 8)
        L.polyline([coords(stops[i]), snap], {
          color: "#255ccb",
          weight: 3,
          dashArray: "2 6",
          interactive: false,
        }).addTo(routeGroup);
    }
    L.polyline(routePath, {
      color: "white",
      weight: 10,
      interactive: false,
    }).addTo(routeGroup);
    const line = L.polyline(routePath, {
      color: "#245fed",
      weight: 6,
      interactive: false,
    }).addTo(routeGroup);
    el.innerHTML =
      '<div class="summary"><strong>' +
      duration(trip.summary.time) +
      "</strong>" +
      lengthText(trip.summary.length) +
      "</div><p>Stima senza traffico in tempo reale." +
      (example ? " Percorso di esempio salvato." : "") +
      (gap
        ? " Il tratteggio indica la distanza dal punto raggiungibile. Verifica gli accessi."
        : "") +
      '</p><button class="secondary" data-do="gpx">' +
      ico("download") +
      "Scarica GPX</button>" +
      Journey.actions() +
      '<div id="roadGrades">Calcolo delle pendenze…</div>' +
      steps
        .map(
          (s, i) =>
            '<button class="step" data-do="step:' +
            i +
            '">' +
            ico(i === steps.length - 1 ? "flag" : "navigation") +
            esc(s.instruction.replace("Take the stairs.", "Prendi le scale.")) +
            "<small>" +
            lengthText(s.length) +
            "</small></button>",
        )
        .join("");
    icons();
    Journey.road();
    panel.scrollTop = 0;
    const h = map.getSize().y;
    map.fitBounds(
      line.getBounds().extend(coords(stops[0])).extend(coords(stops[1])),
      {
        paddingTopLeft: mobile() ? [34, 118] : [panel.offsetWidth + 65, 110],
        paddingBottomRight: mobile()
          ? [54, Math.min(panel.clientHeight + 30, h * 0.56)]
          : [88, 65],
        maxZoom: 18,
        animate: false,
      },
    );
  } catch {
    if (serial === routeSerial)
      el.innerHTML =
        "<p>Non è stato possibile calcolare il percorso. Verifica gli indirizzi e la connessione oppure cambia mezzo.</p>";
  }
}
function exportGPX() {
  const str =
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Atlas" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Atlas</name><trkseg>' +
    routePath
      .map(([lat, lon]) => '<trkpt lat="' + lat + '" lon="' + lon + '"/>')
      .join("") +
    "</trkseg></trk></gpx>";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([str], { type: "application/gpx+xml" }),
  );
  a.download = "Atlas.gpx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

function locate(asStop = false) {
  if (!navigator.geolocation) {
    notify("Posizione non disponibile in questo browser.");
    return;
  }
  notify("Rilevamento della posizione…");
  const serial = routeSerial;
  navigator.geolocation.getCurrentPosition(
    ({ coords: c }) => {
      const p = {
        name: "La mia posizione",
        lat: c.latitude,
        lng: c.longitude,
        cat: 10,
        type: "GPS",
      };
      geoMarker?.remove();
      geoMarker = L.circleMarker(coords(p), {
        radius: 9,
        color: "white",
        fillColor: "#1664ef",
        fillOpacity: 1,
        weight: 3,
      }).addTo(map);
      if (asStop && routing && serial === routeSerial) setStop(p);
      else placeAt(coords(p), 16, !panel.hidden);
      if (view === "trek") Trek.myPosition(coords(p));
      notify("Posizione aggiornata");
    },
    (e) =>
      notify(
        e.code === 1
          ? "Posizione non autorizzata. Puoi scegliere un punto sulla mappa."
          : "Posizione non disponibile. Riprova.",
      ),
    { timeout: 10000, maximumAge: 20000 },
  );
}
function theme(v) {
  isDark = v;
  document.body.classList.toggle("dark", v);
  saveLocal("dark", v);
  let button = $("#rail [data-do=theme]");
  button.innerHTML = ico(v ? "sun" : "moon");
  button.ariaLabel = button.title = v ? "Tema chiaro" : "Tema scuro";
  icons();
  resetTiles();
}
function layers() {
  layerBox.innerHTML = [
    ["theme", isDark ? "sun" : "moon", isDark ? "Tema chiaro" : "Tema scuro"],
    ["pins", "map-pin", "Luoghi", pins],
    ["labels", "type", "Nomi sulla mappa", labels],
    ["3d", "box", "Vista 3D"],
    ["follow", "navigation", "Segui GPS"],
    ["reload", "refresh-cw", "Ricarica mappa"],
  ]
    .map(
      ([act, icon, text, on]) =>
        '<button data-do="' +
        act +
        '" class="' +
        (on ? "active" : "") +
        '">' +
        ico(icon) +
        text +
        (on ? ico("check") : "") +
        "</button>",
    )
    .join("");
  layerBox.hidden = false;
  icons();
}
function start3d() {
  Vista.open();
}
function exit3d() {
  Vista.close();
}
async function copyText(s) {
  try {
    await navigator.clipboard.writeText(s);
    notify("Copiato negli appunti");
  } catch {
    window.prompt("Copia il testo", s);
  }
}
function info() {
  start("info");
  panel.innerHTML =
    head("Atlas") +
    '<div class="pad"><p>Esplora la mappa, cerca un indirizzo o seleziona un punto. Per pianificare un percorso, scegli due luoghi e il mezzo.</p><p>Le categorie mostrano i luoghi presenti nelle porzioni di mappa caricate. Ingrandisci la zona per ottenere più risultati.</p><h3 style="padding-left:0">Dati e privacy</h3><p>Preferiti, cronologia e tema restano in questo browser. La posizione viene richiesta solo al tocco. Le ricerche inviano testo e centro approssimativo a Photon. Valhalla riceve le coordinate dei percorsi e OpenFreeMap le aree visualizzate.</p><p>Le segnalazioni sono personali. I dati sulle postazioni fisse sono una fotografia del 21/09/2026. Verifica le regole locali di utilizzo. Immagini stradali invia la zona richiesta a Panoramax. Segui GPS aggiorna la posizione finché lo lasci attivo. La modalità Sentieri carica le aree di rilievo da AWS e, su richiesta, le rotte da Waymarked Trails. Il contenuto dei file che importi resta nel browser. La zona visualizzata determina quali porzioni di mappa vengono richieste.</p><p>Il link di un luogo funziona per chi ha accesso a questa installazione. I dati possono essere incompleti. Verifica le condizioni stradali e la segnaletica.</p><p><a href="credits.html" target="_blank" rel="noopener">Foto, dati cartografici e licenze</a></p></div>';
  icons();
}
document.addEventListener("click", (e) => {
  let button = e.target.closest("[data-do]");
  if (!e.target.closest("#layers,[data-do=layers]")) layerBox.hidden = true;
  if (!e.target.closest("#search,#suggest,#options,.fields,.go")) clearSearch();
  if (!button) return;
  const [action, n] = button.dataset.do.split(":");
  switch (action) {
    case "trek":
      Trek.open();
      break;
    case "home":
      all = false;
      home();
      break;
    case "expand":
      if (mobile()) panel.classList.toggle("open");
      break;
    case "all":
      all = !all;
      home(false);
      if (!all) panel.scrollTop = 0;
      break;
    case "close":
    case "clear":
      closePanel();
      break;
    case "back":
      goBack();
      break;
    case "saved":
    case "recent":
      collection(action);
      break;
    case "forget":
      recent = [];
      saveLocal("recent", []);
      collection("recent");
      break;
    case "item":
      choose(listing[+n]);
      break;
    case "mark":
      toggleMark(n === "detail" ? selected : listing[+n]);
      break;
    case "cat":
      if (category === +n) closePanel();
      else showCategory(+n);
      break;
    case "refresh":
      showCategory(category);
      break;
    case "pick":
      accept(choices[+n]);
      break;
    case "directions":
    case "to":
      directions(null, selected);
      break;
    case "from":
      directions(selected);
      break;
    case "example":
      directions(places[0], places[1]);
      break;
    case "swap": {
      let fields = [$("#stop1").value, $("#stop0").value];
      directions(stops[1], stops[0]);
      fields.forEach((v, i) => ($("#stop" + i).value = v));
      break;
    }
    case "route":
      calculate();
      break;
    case "mode":
      mode = n;
      document
        .querySelectorAll(".mode")
        .forEach((b) => b.classList.toggle("active", b === button));
      if (stops.every(Boolean)) calculate();
      break;
    case "step":
      placeAt(routePath[steps[+n].begin_shape_index], 18);
      break;
    case "gpx":
      exportGPX();
      break;
    case "gps":
      locate(true);
      break;
    case "in":
      map.zoomIn();
      break;
    case "out":
      map.zoomOut();
      break;
    case "locate":
      locate();
      break;
    case "layers":
      if (layerBox.hidden) layers();
      else layerBox.hidden = true;
      break;
    case "theme":
      theme(!isDark);
      layerBox.hidden = true;
      break;
    case "pins":
      pins = !pins;
      layers();
      redrawSoon();
      break;
    case "labels":
      labels = !labels;
      layers();
      redrawSoon();
      break;
    case "reload":
      tileCache.clear();
      planet = null;
      resetTiles();
      layerBox.hidden = true;
      break;
    case "follow":
      Journey.follow();
      break;
    case "3d":
      layerBox.hidden = true;
      start3d();
      break;
    case "exit3d":
      exit3d();
      break;
    case "copy":
      copyText(key(selected));
      break;
    case "share":
      copyText(location.origin + location.pathname + "#" + key(selected));
      break;
    case "info":
      info();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!$("#three").hidden) exit3d();
    else if (!suggest.hidden || searchField) clearSearch();
    else if (!layerBox.hidden) layerBox.hidden = true;
    else if (view === "trek") Trek.back();
    else closePanel();
  }
});
let pointTimer;
map.on("click", (e) => {
  if (Roads.put(e.latlng) || Street.pick(e.latlng)) return;
  if (!suggest.hidden || !layerBox.hidden) {
    clearSearch();
    layerBox.hidden = true;
    return;
  }
  if (view === "trek") return;
  clearTimeout(pointTimer);
  pointTimer = setTimeout(() => {
    if (
      view === "home" ||
      view === "category" ||
      view === "place" ||
      view === "info" ||
      view === "recent" ||
      view === "saved"
    )
      closePanel();
    else choose(pointAt(e.latlng.lat, e.latlng.wrap().lng));
  }, 245);
});
map.on("dblclick dragstart", () => {
  clearTimeout(pointTimer);
  clearSearch();
  layerBox.hidden = true;
});
map.on("contextmenu", (e) =>
  choose(pointAt(e.latlng.lat, e.latlng.wrap().lng)),
);
map.on("moveend", () => {
  if (view === "home" && map.distance(origin, map.getCenter()) > 8000)
    closePanel();
});
function hashPoint() {
  const p = location.hash.slice(1);
  if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(p)) return false;
  let [a, b] = p.split(",").map(Number);
  if (Math.abs(a) > 85.05 || Math.abs(b) > 180) return false;
  let pt = pointAt(a, b);
  choose(places.find((q) => dist(q, pt) < 4) || pt);
  return true;
}
window.addEventListener("hashchange", hashPoint);
$("#cats").addEventListener(
  "wheel",
  (e) => {
    if (e.deltaY && $("#cats").scrollWidth > $("#cats").clientWidth) {
      e.preventDefault();
      $("#cats").scrollLeft += e.deltaY;
    }
  },
  { passive: false },
);
$("#cats").innerHTML = cats
  .slice(0, 7)
  .map(
    ([name, icon, color], i) =>
      '<button data-do="cat:' +
      i +
      '" style="--tint:' +
      color +
      '">' +
      ico(icon) +
      name +
      "</button>",
  )
  .join("");
map.setView(origin, 16);
grid.addTo(map);
if (loadLocal("dark", false)) theme(true);
if (!hashPoint()) home();
icons();
document.fonts.ready.then(redrawSoon);
