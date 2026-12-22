/* Atlas vector map. Coordinates in UI are always [latitude, longitude]. */
const map = L.map("map", {
  attributionControl: false,
  zoomControl: false,
  minZoom: 2,
  maxZoom: 20,
  zoomAnimation: false,
  worldCopyJump: true,
  preferCanvas: true,
  zoomSnap: 1,
});
const $ = (s) => document.querySelector(s),
  mobile = () => matchMedia("(max-width:760px)").matches;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const ico = (name) => '<i data-lucide="' + name + '"></i>',
  icons = () => lucide.createIcons();
const origin = [43.76965, 11.2555];
const cats = [
  [
    "Ristoranti",
    "utensils",
    "#dc671a",
    ["restaurant", "fast_food", "food_court"],
  ],
  ["Caffè", "coffee", "#9c5935", ["cafe", "coffee_shop", "bakery"]],
  [
    "Hotel",
    "bed-double",
    "#b43c82",
    ["lodging", "hotel", "hostel", "guest_house"],
  ],
  [
    "Attrazioni",
    "landmark",
    "#8451d8",
    [
      "attraction",
      "museum",
      "art_gallery",
      "gallery",
      "castle",
      "viewpoint",
      "monument",
    ],
  ],
  [
    "Parcheggi",
    "square-parking",
    "#2067d6",
    ["parking", "parking_entrance", "parking_space"],
  ],
  ["Parchi", "trees", "#198456", ["park", "garden", "nature_reserve"]],
  ["Farmacie", "cross", "#008978", ["pharmacy"]],
  [
    "Trasporti",
    "train-front",
    "#266ecc",
    ["railway", "station", "bus_station", "airport", "tram_stop"],
  ],
  ["Bar", "wine", "#b44765", ["bar", "beer", "pub", "nightclub"]],
  [
    "Negozi",
    "shopping-bag",
    "#5068b7",
    ["shop", "grocery", "clothing_store", "supermarket", "mall"],
  ],
  ["Luoghi", "map-pin", "#59748e", []],
];
const places = [
  [
    "Duomo di Firenze",
    "Cattedrale",
    43.7732,
    11.2559,
    1,
    3,
    "Piazza del Duomo",
    "Cattedrale di Santa Maria del Fiore",
  ],
  ["Ponte Vecchio", "Ponte storico", 43.768, 11.2531, 2, 3, "Ponte Vecchio"],
  [
    "Galleria degli Uffizi",
    "Museo d’arte",
    43.76781,
    11.25535,
    3,
    3,
    "Piazzale degli Uffizi, 6",
  ],
  [
    "Piazza della Signoria",
    "Piazza storica",
    43.76961,
    11.2558,
    10,
    3,
    "Piazza della Signoria",
  ],
  [
    "Piazzale Michelangelo",
    "Punto panoramico",
    43.7629,
    11.26505,
    5,
    3,
    "Piazzale Michelangelo",
  ],
  [
    "Palazzo Pitti",
    "Palazzo e musei",
    43.7651,
    11.25,
    6,
    3,
    "Piazza de’ Pitti, 1",
  ],
  [
    "Basilica di Santa Croce",
    "Basilica",
    43.7685,
    11.2625,
    7,
    3,
    "Piazza di Santa Croce, 16",
  ],
  [
    "Santa Maria Novella",
    "Basilica",
    43.7746,
    11.24938,
    8,
    3,
    "Piazza di Santa Maria Novella",
  ],
  [
    "Giardino di Boboli",
    "Giardino storico",
    43.7626,
    11.2491,
    9,
    5,
    "Piazza de’ Pitti",
  ],
  [
    "Galleria dell’Accademia",
    "Museo d’arte",
    43.7769,
    11.2587,
    11,
    3,
    "Via Ricasoli, 58",
  ],
  [
    "Palazzo Vecchio",
    "Museo civico",
    43.7693,
    11.2563,
    4,
    3,
    "Piazza della Signoria",
  ],
  [
    "Firenze S. M. Novella",
    "Stazione ferroviaria",
    43.7769,
    11.2475,
    null,
    7,
    "Piazza della Stazione",
  ],
  [
    "Mercato Centrale",
    "Mercato",
    43.7765,
    11.25306,
    null,
    9,
    "Piazza del Mercato Centrale",
  ],
  [
    "Giardino delle Rose",
    "Giardino",
    43.7626,
    11.263,
    null,
    5,
    "Viale Giuseppe Poggi, 2",
  ],
  [
    "Piazza Santo Spirito",
    "Piazza",
    43.7669,
    11.2477,
    null,
    3,
    "Piazza Santo Spirito",
  ],
  [
    "Piazza della Repubblica",
    "Piazza",
    43.77145,
    11.254,
    null,
    3,
    "Piazza della Repubblica",
  ],
  ["Firenze", "Toscana, Italia", 43.7698, 11.25564, 0, 10, "", "Florence", 14],
  ["Camerino", "Marche, Italia", 43.135, 13.067, null, 10, "", "", 15],
  ["Foligno", "Umbria, Italia", 42.956, 12.703, null, 10, "", "", 15],
  ["Trevi", "Umbria, Italia", 42.877, 12.747, null, 10, "", "", 15],
  ["Perugia", "Umbria, Italia", 43.112, 12.389, null, 10, "", "", 14],
  ["Roma", "Lazio, Italia", 41.893, 12.483, null, 10, "", "Rome", 14],
  ["Milano", "Lombardia, Italia", 45.464, 9.19, null, 10, "", "Milan", 14],
  ["Venezia", "Veneto, Italia", 45.434, 12.338, null, 10, "", "Venice", 14],
].map(([name, type, lat, lng, pic, cat, address, alias, z], id) => ({
  name,
  type,
  lat,
  lng,
  pic,
  cat,
  address,
  alias,
  z,
  id,
}));
const coords = (p) => [p.lat, p.lng],
  dist = (a, b) => map.distance(coords(a), coords(b));
const tileCache = new Map(),
  rendered = new Map();
let planet,
  labels = true,
  pins = true,
  selected = null,
  highlight = [],
  routing = false,
  isDark = false,
  redrawTimer;
const baseURL = "https://tiles.openfreemap.org/planet";
function tileURL(x, y, z) {
  if (
    (z === 9 && x >= 263 && x <= 267 && y >= 181 && y <= 183) ||
    (z === 10 && x >= 529 && x <= 533 && y >= 363 && y <= 365) ||
    (z === 12 && x >= 2191 && x <= 2195 && y >= 1505 && y <= 1508) ||
    (z === 13 && x >= 4385 && x <= 4388 && y >= 3012 && y <= 3015)
  )
    return "tiles/" + z + "-" + x + "-" + y + ".pbf";
  if (z === 14 && x >= 8702 && x <= 8706 && y >= 5971 && y <= 5974)
    return "tiles/" + x + "-" + y + ".pbf";
  if (!planet)
    planet = fetch(baseURL, { signal: AbortSignal.timeout(13000) })
      .then((r) => r.json())
      .then((j) => j.tiles[0])
      .catch((e) => {
        planet = null;
        throw e;
      });
  return planet.then((t) => L.Util.template(t, { x, y, z }));
}
function getTile(x, y, z) {
  const key = [x, y, z].join("/");
  if (!tileCache.has(key)) {
    const request = Promise.resolve(tileURL(x, y, z))
      .then((u) => fetch(u, { signal: AbortSignal.timeout(23000) }))
      .then(async (r) => {
        if (r.status === 204) return {};
        if (!r.ok) throw Error("Tile " + r.status);
        return tiles.decode(await r.arrayBuffer());
      })
      .catch((e) => {
        tileCache.delete(key);
        throw e;
      });
    tileCache.set(key, request);
    if (tileCache.size > 80) tileCache.delete(tileCache.keys().next().value);
  }
  return tileCache.get(key);
}
const darkOr = (day, night) => (isDark ? night : day);
function paint(c, layers, sz, x, y, z) {
  const ctx = c.getContext("2d"),
    dpr = c.width / 512,
    unit = sz / 4096,
    offsetX = (x * 512) % sz,
    offsetY = (y * 512) % sz;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = darkOr("#f1f0eb", "#252f3d");
  ctx.fillRect(0, 0, 512, 512);
  ctx.translate(-offsetX, -offsetY);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const data = { points: [], roads: [], towns: [], outdoor: [], x, y, z };
  function each(name, draw) {
    let l = layers[name];
    if (!l) return;
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i),
        p = f.properties;
      if (name === "poi" && !p.name && p.class !== "parking") continue;
      const bbox = f.bbox();
      if (
        bbox[0] * unit > offsetX + 516 ||
        bbox[1] * unit > offsetY + 516 ||
        bbox[2] * unit < offsetX - 4 ||
        bbox[3] * unit < offsetY - 4
      )
        continue;
      draw(f.loadGeometry(), p, f.type);
    }
  }
  function path(g) {
    ctx.beginPath();
    for (let line of g) {
      for (let i = 0; i < line.length; i++) {
        let p = line[i];
        if (i === 0) ctx.moveTo(p.x * unit, p.y * unit);
        else ctx.lineTo(p.x * unit, p.y * unit);
      }
    }
  }
  function fill(g, color) {
    path(g);
    ctx.fillStyle = color;
    ctx.fill("evenodd");
  }
  const green = darkOr("#bce4ba", "#21483c"),
    water = darkOr("#91cdf8", "#173f62");
  for (let n of ["park", "landuse", "landcover"])
    each(n, (g, p, t) => {
      if (t !== 3) return;
      const k = p.class;
      let color = {
        residential: darkOr("#eeede9", "#252f3d"),
        commercial: darkOr("#f6ede2", "#333545"),
        industrial: darkOr("#e8e8ec", "#30364a"),
        hospital: darkOr("#fae0dc", "#4c333c"),
        school: darkOr("#f0e9dd", "#353745"),
        university: darkOr("#f0e9dd", "#353745"),
        wood: darkOr("#a3d8ac", "#193e30"),
        grass: green,
        park: green,
        cemetery: green,
        pitch: darkOr("#a2dab8", "#29604c"),
        sand: darkOr("#f9efce", "#4b4534"),
        farmland: darkOr("#e3efcf", "#253e35"),
      }[k];
      if (color || n === "park") fill(g, color || green);
    });
  each("water", (g, p, t) => {
    if (t === 3) fill(g, water);
  });
  each("waterway", (g, p) => {
    if (z > 11) {
      path(g);
      ctx.strokeStyle = water;
      ctx.lineWidth = p.class === "river" ? 3 : 1.4;
      ctx.stroke();
    }
  });
  if (z <= 13)
    each("boundary", (g, p, t) => {
      if (t === 2 && Number(p.admin_level) <= (z < 7 ? 2 : 4) && !p.maritime) {
        path(g);
        ctx.strokeStyle = darkOr("#9c90b3", "#9d8da9");
        ctx.lineWidth = 1.1;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  if (z >= 15)
    each("building", (g, p, t) => {
      if (t === 3 && !p.hide_3d) {
        fill(g, darkOr("#e1e0dd", "#303b4e"));
        if (z > 16) {
          ctx.lineWidth = 0.6;
          ctx.strokeStyle = darkOr("#d3d2d0", "#485364");
          ctx.stroke();
        }
      }
    });
  const roads = [];
  const hiking = view === "trek";
  each("transportation", (g, p, t) => {
    const k = p.class;
    if (t === 2 && String(k).includes("construction")) {
      path(g);
      ctx.save();
      ctx.strokeStyle = "#d96111";
      ctx.lineWidth = 3.5;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (k === "ferry" || p.brunnel === "tunnel") return;
    if (t === 3) {
      if (k === "path" || k === "pedestrian" || k === "bridge")
        fill(g, darkOr("#fcfbf7", "#424e62"));
      return;
    }
    const grade = [
      "motorway",
      "trunk",
      "primary",
      "secondary",
      "tertiary",
      "minor",
      "service",
      "path",
      "rail",
      "transit",
    ].indexOf(k);
    if (
      grade < 0 ||
      (grade === 7 && z < (hiking ? 12 : 15)) ||
      (grade === 6 && z < 14) ||
      (grade === 5 && z < 12)
    )
      return;
    let w =
      [16, 15, 13, 12, 10, 7, 4.5, p.subclass === "pedestrian" ? 6.5 : 2, 2, 2][
        grade
      ] * Math.pow(1.48, z - 16);
    w = Math.max(w, grade < 3 ? 1.7 : 0.8);
    const color =
      grade >= 8
        ? darkOr("#bdc1ca", "#677186")
        : grade < 2
          ? darkOr("#ffd580", "#927450")
          : grade === 2
            ? darkOr("#ffedbf", "#897958")
            : darkOr("#fff", "#4f5c70");
    roads.push({ g, w, color, grade, b: p.brunnel === "bridge" });
  });
  roads.sort((a, b) => b.grade - a.grade);
  for (let bridge of [false, true])
    for (let casing of [true, false])
      for (let r of roads) {
        if (r.b !== bridge || (casing && r.grade >= 7)) continue;
        path(r.g);
        if (hiking && (r.grade === 7 || r.grade === 6) && !casing) {
          ctx.save();
          ctx.strokeStyle = darkOr("#996247", "#dba77d");
          ctx.lineWidth = Math.min(3, Math.max(1.25, r.w * 0.65));
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.restore();
          continue;
        }
        ctx.strokeStyle = casing ? darkOr("#d4d5d4", "#1d2634") : r.color;
        ctx.lineWidth = r.w + (casing ? 1.6 : 0);
        ctx.stroke();
      }
  function pos(p) {
    return [p.x * unit - offsetX + x * 512, p.y * unit - offsetY + y * 512];
  }
  function point(g, p, isTown) {
    let [u, v] = pos(g[0][0]);
    if (Math.floor(u / 512) !== x || Math.floor(v / 512) !== y) return;
    const ll = map.unproject([u, v], z),
      name = p["name:it"] || p.name;
    if (isTown) {
      if (name) data.towns.push({ u, v, name, k: p.class, rank: p.rank || 50 });
      return;
    }
    let cat = cats.findIndex(
      (t) => t[3].includes(p.class) || t[3].includes(p.subclass),
    );
    if (cat < 0) return;
    data.points.push({
      name: name || "Parcheggio",
      type:
        [
          "Ristorante",
          "Caffè",
          "Struttura ricettiva",
          "Attrazione",
          "Parcheggio",
          "Area verde",
          "Farmacia",
          "Trasporti",
          "Bar",
          "Negozio",
        ][cat] || "Luogo",
      cat,
      lat: ll.lat,
      lng: ll.lng,
      rank: p.rank || 100,
    });
  }
  if (hiking) {
    const outdoor = (g, p) => {
      const [u, v] = pos(g[0][0]),
        ll = map.unproject([u, v], z);
      const kinds = {
        peak: "peak",
        volcano: "peak",
        saddle: "saddle",
        viewpoint: "viewpoint",
        alpine_hut: "alpine_hut",
        wilderness_hut: "wilderness_hut",
        shelter: "shelter",
        camp_site: "camp_site",
        drinking_water: "water",
        spring: "spring",
        guidepost: "guide",
      };
      const kind = kinds[p.subclass] || kinds[p.class];
      if (typeof kind === "string")
        data.outdoor.push([
          "tile",
          kind,
          ll.lat,
          ll.lng,
          p["name:it"] || p.name || "",
          p.ele || "",
        ]);
    };
    each("mountain_peak", outdoor);
    each("poi", outdoor);
  }
  each("place", (g, p) => point(g, p, true));
  if (z >= 13) each("poi", (g, p) => point(g, p, false));
  for (let layer of ["transportation_name", "waterway"])
    each(layer, (g, p) => {
      if (!p.name || z < 12 || (layer === "waterway" && p.class !== "river"))
        return;
      for (let line of g) {
        if (line.length < 2) continue;
        const pts = line.map(pos),
          a = pts[0],
          b = pts.at(-1),
          length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 40) continue;
        data.roads.push({
          pts,
          length,
          name: p.name,
          main: ["primary", "secondary", "tertiary"].includes(p.class),
          water: layer === "waterway",
        });
      }
    });
  return data;
}
const redrawSoon = () => {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(renderLabels, 40);
};
const AtlasTiles = L.GridLayer.extend({
  createTile(o, done) {
    const c = document.createElement("canvas"),
      { x, y, z } = o;
    c.width = c.height = 512 * Math.min(devicePixelRatio || 1, 2);
    const d = Math.min(z - 1, 14),
      f = 2 ** (z - d - 1);
    getTile(Math.floor(x / f), Math.floor(y / f), d)
      .then((l) => {
        const data = paint(c, l, 512 * f, x, y, z);
        if (c.isConnected) rendered.set(c, data);
        done(null, c);
        redrawSoon();
      })
      .catch(() => {
        done(Error("Cartografia non disponibile"), c);
        if (c.isConnected)
          notify("Mappa parziale. Controlla la rete e riprova dai livelli.");
      });
    return c;
  },
});
const grid = new AtlasTiles({
  tileSize: 512,
  keepBuffer: 1,
  updateWhenIdle: true,
});
grid.on("tileunload", (e) => {
  rendered.delete(e.tile);
  redrawSoon();
});
const labelPane = map.createPane("atlasLabels");
labelPane.style.cssText = "pointer-events:none;z-index:360";
const mapLabels = L.DomUtil.create("canvas", "", labelPane),
  mapPins = L.DomUtil.create("div", "", labelPane);
function visible(cat = null, limit = 60) {
  const seen = new Set(),
    a = [];
  for (const t of rendered.values())
    if (t.z === map.getZoom())
      for (const p of t.points) {
        if (
          (cat == null || p.cat === cat) &&
          map.getBounds().contains(coords(p))
        ) {
          const key = p.name + ":" + p.lat.toFixed(4);
          if (!seen.has(key)) {
            seen.add(key);
            a.push(p);
          }
        }
      }
  return a.sort((a, b) => a.rank - b.rank).slice(0, limit);
}
function renderLabels() {
  if (!map.getPane("atlasLabels") || !map.getCenter()) return;
  let size = map.getSize(),
    dpr = Math.min(devicePixelRatio || 1, 2),
    z = map.getZoom(),
    o = map.getPixelBounds().min;
  let offset = map.containerPointToLayerPoint([0, 0]);
  L.DomUtil.setPosition(mapLabels, offset);
  L.DomUtil.setPosition(mapPins, offset);
  mapLabels.width = size.x * dpr;
  mapLabels.height = size.y * dpr;
  mapLabels.style.width = size.x + "px";
  mapLabels.style.height = size.y + "px";
  const ctx = mapLabels.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  mapPins.replaceChildren();
  const used = [],
    hit = (x, y, w, h, pad = 3) =>
      used.some(
        (b) =>
          x < b[2] + pad &&
          x + w > b[0] - pad &&
          y < b[3] + pad &&
          y + h > b[1] - pad,
      ),
    reserve = (x, y, w, h) => used.push([x, y, x + w, y + h]);
  function drawText(s, x, y, angle, font, clr, halo = 3) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = font;
    ctx.lineWidth = halo;
    ctx.strokeStyle = darkOr("#ffffffed", "#212d3e");
    ctx.strokeText(s, 0, 0);
    ctx.fillStyle = clr;
    ctx.fillText(s, 0, 0);
    ctx.restore();
  }
  const focus = highlight.length > 0,
    shown = [];
  function addPin(p, small = false, force = false) {
    const { x, y } = map.latLngToContainerPoint(coords(p));
    if (
      x < 12 ||
      y < (mobile() ? 116 : 86) ||
      x > size.x - 12 ||
      y > size.y - 12 ||
      (selected && dist(p, selected) < 25)
    )
      return;
    const [title, icon, color] = cats[p.cat ?? 10],
      r = small ? 11.5 : 14;
    if (
      hit(x - r, y - r, 2 * r, 2 * r, small ? 29 : 6) ||
      shown.some((q) => q.name === p.name && dist(p, q) < 250)
    )
      return;
    const name = p.name.length > 32 ? p.name.slice(0, 30) + "…" : p.name;
    let lines = [name];
    if (name.length > 15 && name.includes(" ")) {
      let words = name.split(" "),
        i = Math.ceil(words.length / 2);
      lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    }
    ctx.font = (small ? "580 12" : "650 13") + "px Inter";
    const w =
        Math.ceil(Math.max(...lines.map((a) => ctx.measureText(a).width))) + 6,
      h = lines.length * (small ? 14 : 15);
    const fits = (k) => k > 0 && k + w < size.x && !hit(k, y - h / 2, w, h, 7);
    const right = fits(x + r + 4),
      left = !right && fits(x - r - 4 - w),
      named =
        labels &&
        (right || left) &&
        (!small || force || z >= 17 || p.cat === 5 || p.cat === 7);
    const b = document.createElement("button");
    b.className = "pin" + (small ? " tiny" : "");
    b.title = p.name;
    b.ariaLabel = p.name;
    b.style.cssText =
      "--pin:" +
      color +
      ";top:" +
      (y - r) +
      "px;left:" +
      (x - r) +
      "px;height:" +
      2 * r +
      "px";
    if (named && left) {
      b.style.flexDirection = "row-reverse";
      b.style.transform = "translateX(calc(-100% + " + 2 * r + "px))";
      b.style.textAlign = "right";
    }
    b.innerHTML =
      "<span>" +
      ico(p.id === 1 ? "camera" : p.id === 0 ? "church" : icon) +
      "</span>" +
      (named ? "<div>" + lines.map(esc).join("<br>") + "</div>" : "");
    mapPins.append(b);
    L.DomEvent.disableClickPropagation(b);
    b.onclick = () => choose(p);
    reserve(x - r, y - r, 2 * r, 2 * r);
    if (named) reserve(right ? x + r + 4 : x - r - 4 - w, y - h / 2, w, h);
    shown.push(p);
  }
  if (selected) {
    let p = map.latLngToContainerPoint(coords(selected));
    reserve(p.x - 21, p.y - 45, 42, 50);
  }
  if (focus) highlight.forEach((p) => addPin(p));
  else if (pins && !routing && view !== "trek" && z >= 14) {
    for (const p of places.slice(0, 16)) addPin(p);
    let count = 0;
    for (const p of visible(null, 2400)) {
      if (count > (size.x * size.y) / 25500) break;
      if (
        (p.cat === 9 && z < 17) ||
        (p.cat === 4 && z < 17) ||
        (p.cat === 3 && z < 17) ||
        (p.cat === 2 && z < 16)
      )
        continue;
      const ll = map.latLngToContainerPoint(coords(p));
      if (
        used.some(
          (b) =>
            ll.x > b[0] - 76 &&
            ll.x < b[2] + 76 &&
            ll.y > b[1] - 68 &&
            ll.y < b[3] + 68,
        )
      )
        continue;
      let before = shown.length;
      addPin(p, true);
      count += shown.length - before;
    }
  }
  lucide.createIcons({ root: mapPins });
  let data = [...rendered.values()].filter((t) => t.z === z),
    towns = data.flatMap((t) => t.towns),
    roads = data.flatMap((t) => t.roads);
  if (labels) {
    for (let t of towns.sort((a, b) => a.rank - b.rank)) {
      if (
        (z < 5 && !["country", "continent"].includes(t.k)) ||
        (z < 8 &&
          ["neighbourhood", "suburb", "quarter", "village"].includes(t.k))
      )
        continue;
      if (
        (z >= 15 &&
          (!["neighbourhood", "suburb", "quarter"].includes(t.k) || z >= 17)) ||
        (z < 12 && t.k === "neighbourhood")
      )
        continue;
      let x = t.u - o.x,
        y = t.v - o.y;
      const city = ["city", "town", "country", "state"].includes(t.k);
      if (x < 0 || x > size.x || y < 0 || y > size.y) continue;
      const font = city ? "700 17px Inter" : "600 12px Inter",
        s = city ? t.name : t.name.toUpperCase().split("").join(" ");
      ctx.font = font;
      let w = ctx.measureText(s).width;
      if (hit(x - w / 2, y - 9, w, 18, city ? 10 : 48)) continue;
      reserve(x - w / 2, y - 9, w, 18);
      drawText(
        s,
        x,
        y,
        0,
        font,
        city ? darkOr("#30394d", "#eee") : darkOr("#747a86", "#c1ccdd"),
        3,
      );
    }
    let names = new Set();
    for (let t of roads.sort(
      (a, b) =>
        Number(b.water) - Number(a.water) ||
        Number(b.main) - Number(a.main) ||
        b.length - a.length,
    )) {
      if (names.has(t.name)) continue;
      let font = t.water
        ? "italic 600 14px Inter"
        : t.main
          ? "520 12px Inter"
          : "470 11px Inter";
      ctx.font = font;
      let w = ctx.measureText(t.name).width;
      if (w > t.length * 1.14) continue;
      const pts = t.pts;
      let sum = 0,
        steps = pts.slice(1).map(([x, y], i) => {
          let l = Math.hypot(x - pts[i][0], y - pts[i][1]);
          sum += l;
          return l;
        });
      if (sum > t.length * 1.45 && !t.water) continue;
      let rem = sum / 2,
        i = 0;
      while (i < steps.length - 1 && rem > steps[i]) rem -= steps[i++];
      let a = pts[i],
        b = pts[i + 1],
        f = rem / (steps[i] || 1),
        x = a[0] + (b[0] - a[0]) * f - o.x,
        y = a[1] + (b[1] - a[1]) * f - o.y;
      if (x < 0 || y < 0 || x > size.x || y > size.y) continue;
      const angle = Math.atan((b[1] - a[1]) / (b[0] - a[0] || 0.01)),
        dx = Math.abs(Math.cos(angle)) * w + 10,
        dy = Math.abs(Math.sin(angle)) * w + 12;
      if (hit(x - dx / 2, y - dy / 2, dx, dy, 5)) continue;
      reserve(x - dx / 2, y - dy / 2, dx, dy);
      names.add(t.name);
      drawText(
        t.name,
        x,
        y,
        angle,
        font,
        t.water ? "#287ab3" : darkOr("#717782", "#c0c9d6"),
        t.water ? 1 : 2.5,
      );
    }
  }
  const meters = map.distance(
      map.containerPointToLatLng([0, size.y / 2]),
      map.containerPointToLatLng([100, size.y / 2]),
    ),
    base = 10 ** Math.floor(Math.log10(meters)),
    scale = [5, 2, 1].find((a) => a * base <= meters) * base;
  $("#scale").style.width = (100 * scale) / meters + "px";
  $("#scale").textContent = scale >= 1000 ? scale / 1000 + " km" : scale + " m";
}
map.on("moveend resize", redrawSoon);
function resetTiles() {
  rendered.clear();
  grid.redraw();
  redrawSoon();
}
