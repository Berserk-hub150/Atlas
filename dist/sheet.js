/* Print a network-independent route sketch. Preserve gaps, projection and north. */
const TrailSheet = (() => {
  function render(r, name, around, samples, symbols) {
    const t = r.tags,
      [a, b, c, d] = r.box,
      lat = (a + c) / 2,
      lng = (b + d) / 2;
    const fx = Math.cos((lat * Math.PI) / 180) * 111195,
      fy = 111195;
    const scale = Math.min(
      554 / Math.max(1, (d - b) * fx),
      234 / Math.max(1, (c - a) * fy),
    );
    const xy = ([y, x]) => [
      (320 + (x - lng) * scale * fx).toFixed(2),
      (148 - (y - lat) * scale * fy).toFixed(2),
    ];
    const coords = ([y, x]) => y.toFixed(5) + ", " + x.toFixed(5);
    const path = r.segs
      .map((s) => "M" + s.map((p) => xy(p).join(" ")).join("L"))
      .join(" ");
    const dot = (p, letter, color) => {
      let [x, y] = xy(p);
      return `<g transform="translate(${x} ${y})"><circle r="10" fill="${color}" stroke="white"/><text y="4" text-anchor="middle" fill="white" font-size="12">${letter}</text></g>`;
    };
    const marks = [];
    for (const { p, m } of around) {
      let pt = [p[2], p[3]],
        [x, y] = xy(pt);
      if (
        x < 12 ||
        x > 628 ||
        y < 16 ||
        y > 270 ||
        marks.some((v) => Math.hypot(v.x - x, v.y - y) < 23) ||
        [r.start, r.end].some((v) => TrailData.distance(v, pt) * scale < 25)
      )
        continue;
      marks.push({
        pt,
        x,
        y,
        title: (p[4] || symbols[p[1]][0]).slice(0, 55),
        m: Math.round(m),
      });
      if (marks.length >= 5) break;
    }
    const meters = 10 ** Math.floor(Math.log10(95 / scale)),
      unit = meters * scale;
    const same = TrailData.distance(r.start, r.end) * scale < 22;
    let profile = "";
    if (samples.length) {
      const { up, down, low, high } = TrailData.climb(samples);
      const line = samples
        .map(
          (s) =>
            (s.start ? "M" : "L") +
            ((s.d / samples.at(-1).d) * 634 + 3).toFixed(2) +
            " " +
            (85 - (79 * (s.h - low)) / Math.max(1, high - low)).toFixed(2),
        )
        .join("");
      profile = `<h3>Profilo · ${low}–${high} m &nbsp; ↑ ${up} m &nbsp; ↓ ${down} m</h3><svg viewBox="0 0 640 90"><path d="${line}" stroke="#08654e" stroke-width="2" fill="none"/></svg><small>Dislivelli stimati sul profilo campionato. Possono differire da quelli indicati.</small>`;
    }
    return `<header>ATLAS &nbsp; / &nbsp; SENTIERI &nbsp; · &nbsp; ${new Date().toLocaleDateString("it-IT")}</header>
   <h1>${esc(name)}</h1>
   <p>${esc([t.ref ? "N. " + t.ref : "", lengthText(r.len / 1000), t.cai_scale ? "CAI " + t.cai_scale : "", t.operator].filter(Boolean).join(" · "))}</p>
   ${r.segs.length > 1 ? "<b>Attenzione · " + r.segs.length + " tratti separati, continuità da verificare.</b>" : ""}
   ${r.restricted ? "<b>La fonte segnala accessi limitati o privati.</b>" : ""}
   <svg viewBox="0 0 640 302" aria-label="Schema del percorso">
     <path stroke="#28644f" fill="none" stroke-width="2.7" d="${path}"/>
     <text x="605" y="24">N ↑</text>
     <path stroke="black" fill="none" d="M22 272v7h${unit}v-7"/><text x="22" y="296" font-size="13">${lengthText(meters / 1000)} circa</text>
     ${marks.map((v, i) => dot(v.pt, i + 1, "#674886")).join("")}
     ${dot(r.start, same ? "A/B" : "A", "#006752")}${same ? "" : dot(r.end, "B", "#af4117")}
   </svg>
   <p><b>A</b> &nbsp;${coords(r.start)} &nbsp;&nbsp; <b>B</b> &nbsp;${coords(r.end)} &nbsp; · &nbsp; WGS84</p>
   ${profile}
   ${marks.length ? "<h3>Punti vicini · distanza in linea d’aria dal tracciato</h3>" + marks.map((p, i) => "<div><b>" + (i + 1) + "</b> · " + esc(p.title) + " · " + p.m + " m <span>" + coords(p.pt) + "</span></div>").join("") : ""}
   <footer>Schema indicativo. Verifica condizioni, segnaletica, apertura, disponibilità e potabilità dell’acqua prima di partire. Porta una carta dettagliata.<br>
   ${r.source ? esc("Traccia " + r.source) : esc((r.host ? "Waymarked Trails" : "OpenStreetMap") + " · " + (r.osmid || r.id))} · Dati © OpenStreetMap contributors, ODbL 1.0 · Rilievo Mapzen Terrain Tiles, EU-DEM. Fonti e licenze in credits.html.</footer>`;
  }
  function print(...args) {
    const doc = document.createElement("article");
    doc.id = "trailSheet";
    doc.innerHTML = render(...args);
    document.body.appendChild(doc);
    try {
      window.print();
    } finally {
      doc.remove();
    }
  }
  return { render, print };
})();
if (typeof module !== "undefined") module.exports = TrailSheet;
