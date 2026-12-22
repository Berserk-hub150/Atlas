/* Coordinates in Atlas are [lat, lon, optional elevation in metres]. */
const TrailData = (() => {
  const valid = (p) =>
    Array.isArray(p) &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    Math.abs(p[0]) <= 85.05 &&
    Math.abs(p[1]) <= 180;
  function distance(a, b) {
    const k = Math.PI / 180;
    const p =
      Math.sin(((a[0] - b[0]) * k) / 2) ** 2 +
      Math.cos(a[0] * k) *
        Math.cos(b[0] * k) *
        Math.sin(((a[1] - b[1]) * k) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(Math.min(1, p)));
  }
  function stats(segments) {
    const box = [90, 180, -90, -180];
    let len = 0,
      total = 0;
    for (const s of segments) {
      if (s.length < 2) throw Error("Tratto privo di coordinate");
      s.forEach((p, i) => {
        if (!valid(p) || ++total > 200000)
          throw Error("Coordinate non valide o traccia troppo grande");
        if (i) len += distance(s[i - 1], p);
        box[0] = Math.min(box[0], p[0]);
        box[1] = Math.min(box[1], p[1]);
        box[2] = Math.max(box[2], p[0]);
        box[3] = Math.max(box[3], p[1]);
      });
    }
    if (!len) throw Error("Nessuna traccia trovata");
    return {
      start: segments[0][0],
      end: segments.at(-1).at(-1),
      box,
      len: Math.round(len),
    };
  }
  function sample(segs, len) {
    const spacing = Math.max(26, len / 550);
    let d = 0,
      out = [];
    for (let s of segs) {
      let since = 0;
      out.push({ p: s[0], d, start: true });
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1],
          b = s[i],
          m = distance(a, b);
        for (let sub = spacing - since; sub < m; sub += spacing) {
          const f = sub / m;
          const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
          if (Number.isFinite(a[2]) && Number.isFinite(b[2]))
            p.push(a[2] + (b[2] - a[2]) * f);
          out.push({ p, d: d + sub });
        }
        d += m;
        since = (since + m) % spacing;
      }
      out.push({ p: s.at(-1), d });
    }
    return out;
  }
  function climb(samples) {
    let up = 0,
      down = 0,
      low = Infinity,
      high = -Infinity,
      prev;
    for (const s of samples) {
      const h = s.h;
      if (!Number.isFinite(h)) throw Error("Dati altimetrici incompleti");
      low = Math.min(low, h);
      high = Math.max(high, h);
      if (s.start || prev === undefined) prev = h;
      if (Math.abs(h - prev) >= 4) {
        up += Math.max(0, h - prev);
        down += Math.max(0, prev - h);
        prev = h;
      }
    }
    return {
      up: Math.round(up),
      down: Math.round(down),
      low: Math.round(low),
      high: Math.round(high),
    };
  }
  function point(y, x, h) {
    if (
      y == null ||
      x == null ||
      String(y).trim() === "" ||
      String(x).trim() === ""
    )
      throw Error("Punto incompleto");
    return [
      +y,
      +x,
      h != null && String(h).trim() !== "" && Number.isFinite(+h) ? +h : null,
    ];
  }
  function fromGeo(obj) {
    if (!obj || typeof obj !== "object") throw Error("GeoJSON non valido");
    if (obj.type === "FeatureCollection") return obj.features.flatMap(fromGeo);
    if (obj.type === "Feature")
      return obj.geometry ? fromGeo(obj.geometry) : [];
    if (obj.type === "GeometryCollection")
      return obj.geometries.flatMap(fromGeo);
    const lines =
      obj.type === "LineString"
        ? [obj.coordinates]
        : obj.type === "MultiLineString"
          ? obj.coordinates
          : [];
    return lines.map((l) => l.map(([x, y, h]) => point(y, x, h)));
  }
  function xml(text) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
      throw Error("Dichiarazioni XML non supportate");
    const dom = new DOMParser().parseFromString(text, "application/xml");
    const nodes = (n, k) => Array.from(n.getElementsByTagNameNS("*", k)),
      value = (n, k) => nodes(n, k)[0]?.textContent?.trim();
    if (nodes(dom, "parsererror").length) throw Error("File XML non valido");
    const g = (p) =>
      point(p.getAttribute("lat"), p.getAttribute("lon"), value(p, "ele"));
    let segs = nodes(dom, "trkseg").map((s) => nodes(s, "trkpt").map(g));
    if (!segs.length)
      segs = nodes(dom, "rte").map((s) => nodes(s, "rtept").map(g));
    if (!segs.length)
      segs = nodes(dom, "LineString").map((l) =>
        (value(l, "coordinates") || "")
          .trim()
          .split(/\s+/)
          .map((v) => {
            const [x, y, h] = v.split(",");
            return point(y, x, h);
          }),
      );
    if (!segs.length)
      segs = nodes(dom, "Track").map((s) => {
        let coords = nodes(s, "coord");
        if (coords.length)
          return coords.map((c) => {
            const [x, y, h] = c.textContent.trim().split(/\s+/);
            return point(y, x, h);
          });
        return nodes(s, "Trackpoint")
          .filter((p) => nodes(p, "Position").length)
          .map((p) =>
            point(
              value(p, "LatitudeDegrees"),
              value(p, "LongitudeDegrees"),
              value(p, "AltitudeMeters"),
            ),
          );
      });
    return { name: value(dom, "name") || value(dom, "Name"), segs };
  }
  async function file(name, bytes, archive = true) {
    if (bytes.length > 16000000) throw Error("Limite di 16 MB per file");
    const ext = name.split(".").at(-1).toLowerCase();
    if (archive && ["kmz", "zip"].includes(ext)) {
      let limit = 0,
        n = 0;
      const entries = fflate.unzipSync(bytes, {
        filter: (e) => {
          if (
            !/\.(gpx|fit|kml|geojson|tcx|json)$/i.test(e.name) ||
            e.name.startsWith("__MACOSX")
          )
            return false;
          limit += e.originalSize;
          if (limit > 24000000 || ++n > 60)
            throw Error("Archivio troppo grande");
          return true;
        },
      });
      let result = [];
      for (let [k, data] of Object.entries(entries)) {
        try {
          result.push(...(await file(k.split("/").at(-1), data, false)));
        } catch {
          result.push(null);
        }
      }
      if (!result.length) throw Error("Nessuna traccia compatibile");
      return result;
    }
    let title, segs;
    if (ext === "fit") {
      if (!window.AtlasFIT)
        await new Promise((ok, no) => {
          const s = document.createElement("script");
          s.src = "vendor/fit.js";
          s.onload = ok;
          s.onerror = no;
          document.head.appendChild(s);
        });
      segs = [await AtlasFIT.read(bytes)];
    } else {
      let text = new TextDecoder().decode(bytes);
      if (["json", "geojson"].includes(ext)) {
        const obj = JSON.parse(text);
        title = obj.properties?.name;
        segs = fromGeo(obj);
      } else if (["gpx", "tcx", "kml"].includes(ext)) {
        let obj = xml(text);
        title = obj.name;
        segs = obj.segs;
      } else throw Error("Formato non supportato");
    }
    segs = segs.filter((s) => s.length > 1);
    return [
      {
        id: "file-" + crypto.randomUUID(),
        tags: {
          name: String(title || name.replace(/\.[^.]+$/, "")).slice(0, 140),
          route: "file",
        },
        ...stats(segs),
        segs,
        source: ext.toUpperCase(),
      },
    ];
  }
  function join(lines) {
    const segs = [];
    for (let line of lines) {
      if (line.length < 2) continue;
      const last = segs.at(-1);
      if (!last) {
        segs.push(line.slice());
        continue;
      }
      if (distance(last.at(-1), line.at(-1)) < 0.5)
        line = line.slice().reverse();
      if (distance(last.at(-1), line[0]) < 0.5) {
        for (let i = 1; i < line.length; i++) last.push(line[i]);
      } else segs.push(line.slice());
    }
    return segs;
  }
  function wmt(r) {
    const lines = [],
      ground = {},
      sac = new Set();
    let restricted = false;
    function walk(o) {
      if (!o) return;
      if (Array.isArray(o)) {
        o.forEach(walk);
        return;
      }
      if (o.geometry?.type === "LineString") {
        let line = o.geometry.coordinates.map(([x, y]) => [
          (180 / Math.PI) * Math.atan(Math.sinh(y / 6378137)),
          ((x / 6378137) * 180) / Math.PI,
        ]);
        lines.push(line);
        let k = o.tags?.surface || "?";
        ground[k] = (Number(ground[k]) || 0) + (o.length || 0);
        if (o.tags?.sac_scale) sac.add(o.tags.sac_scale);
        if (["private", "no"].includes(o.tags?.access)) restricted = true;
      } else walk(o.main || o.ways || o.segments);
    }
    walk(r.route);
    const segs = join(lines);
    return {
      ...stats(segs),
      segs,
      ground,
      restricted,
      sac: [...sac],
      tags: { ...r.tags, name: r.name || r.tags?.name },
    };
  }
  function gpx(s, segs) {
    const escape = (v) =>
      String(v)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    return (
      '<?xml version="1.0" encoding="UTF-8"?><gpx creator="Atlas" version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' +
      escape(s) +
      "</name>" +
      segs
        .map(
          (l) =>
            "<trkseg>" +
            l
              .map(
                ([a, b, h]) =>
                  '<trkpt lat="' +
                  a.toFixed(7) +
                  '" lon="' +
                  b.toFixed(7) +
                  '">' +
                  (Number.isFinite(h) ? "<ele>" + h + "</ele>" : "") +
                  "</trkpt>",
              )
              .join("") +
            "</trkseg>",
        )
        .join("") +
      "</trk></gpx>"
    );
  }
  return {
    valid,
    distance,
    stats,
    sample,
    climb,
    fromGeo,
    xml,
    file,
    join,
    wmt,
    gpx,
  };
})();
if (typeof module !== "undefined") module.exports = TrailData;
