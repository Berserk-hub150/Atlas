/* Distance-indexed interpolation. Disconnected segments have zero connecting length. */
const Journey = (() => {
  function index(segs, T) {
    const points = [];
    let d = 0;
    for (const seg of segs)
      seg.forEach((p, i) => {
        if (i) d += T.distance(seg[i - 1], p);
        points.push({ p, d, start: !i });
      });
    function position(v) {
      let target = Math.max(0, Math.min(d, d * v)),
        l = 0,
        h = points.length - 1;
      while (l < h) {
        let m = (l + h) >> 1;
        if (points[m].d < target) l = m + 1;
        else h = m;
      }
      const b = points[l],
        a = points[Math.max(0, l - 1)];
      if (b.start || a.d === b.d) return b.p;
      const f = (target - a.d) / (b.d - a.d);
      return [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f];
    }
    return { position, length: d };
  }
  function grades(samples) {
    let a = 0;
    while (a < samples.length) {
      let b = a + 1;
      while (b < samples.length && !samples[b].start) b++;
      for (let i = a; i < b; i++) {
        let l = i,
          r = i;
        while (l > a && samples[i].d - samples[l].d < 45) l--;
        while (r + 1 < b && samples[r].d - samples[i].d < 45) r++;
        const run = samples[r].d - samples[l].d;
        samples[i].grade =
          run >= 15 ? ((samples[r].h - samples[l].h) / run) * 100 : null;
      }
      a = b;
    }
    const valid = samples.map((s) => s.grade).filter(Number.isFinite);
    return valid.length
      ? [Math.min(...valid), Math.max(...valid)]
      : [null, null];
  }
  const grade = (n) =>
    Number.isFinite(n)
      ? (n > 0 ? "+" : "") +
        n.toLocaleString("it-IT", { maximumFractionDigits: 1 }) +
        "%"
      : "n.d.";
  const tint = (n) =>
    n === null
      ? "#728396"
      : n >= 15
        ? "#b82e42"
        : n >= 8
          ? "#d86816"
          : n >= 3
            ? "#ae8206"
            : n <= -8
              ? "#394ec5"
              : n <= -3
                ? "#198db3"
                : "#008165";
  function gauge(samples) {
    let [lo, hi] = grades(samples);
    const total = samples.at(-1).d;
    return (
      '<div class="grades"><div><b>Pendenza</b><strong id="inclineNow">' +
      grade(samples[0].grade) +
      '</strong></div><div class="gradeStrip">' +
      samples
        .map((p, i) =>
          p.start
            ? ""
            : '<i style="width:' +
              ((p.d - samples[i - 1].d) * 100) / total +
              "%;background:" +
              tint(p.grade) +
              '"></i>',
        )
        .join("") +
      "</div><div><span>Min " +
      grade(lo) +
      "</span><span>Max " +
      grade(hi) +
      "</span></div><small>Stima locale su campioni vicini. Blu in discesa, verde in piano, giallo, arancio e rosso in salita.</small></div>"
    );
  }
  const person =
    '<svg viewBox="0 0 32 46" width="31" height="43" aria-hidden="true"><g fill="#ffc334" stroke="#573811" stroke-linejoin="round" stroke-width="1.7"><path d="M12 16Q16 14 20 16L28 25Q30 29 26 30L21 25L22 40Q22 45 17 42L16 32L13 42Q8 45 8 40L11 25L6 30Q1 30 4 25Z"/><circle cx="16" cy="8" r="6.8"/></g><path d="M12 18H20L19 26H13Z" fill="#fff3ac"/></svg>';
  let state, frame, mark, watch, accuracy, previousGPS;
  function point(p, pan = false) {
    if (!mark)
      mark = L.marker(p, {
        interactive: false,
        zIndexOffset: 1300,
        icon: L.divIcon({
          className: "walker",
          html: person,
          iconSize: [32, 44],
          iconAnchor: [16, 43],
        }),
      }).addTo(map);
    mark.setLatLng(p);
    if (pan && $("#three").hidden)
      placeAt(p, Math.max(15, map.getZoom()), !panel.hidden);
    if (!$("#three").hidden) Vista.update(p);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    if ($("#walkPlay")) $("#walkPlay").textContent = "Riprendi";
  }
  function stop() {
    pause();
    if (watch != null) navigator.geolocation.clearWatch(watch);
    watch = null;
    previousGPS = null;
    mark?.remove();
    mark = null;
    accuracy?.remove();
    accuracy = null;
    state = null;
    const el = $("#travel");
    el.hidden = true;
    el.innerHTML = "";
    if (!$("#three").hidden) Vista.update(null);
  }
  function seek(f) {
    if (!state?.path) return;
    state.f = Math.min(1, Math.max(0, f));
    const { path, samples } = state,
      p = path.position(state.f),
      d = state.f * path.length;
    const s = samples?.find((a) => a.d >= d) || samples?.at(-1);
    point(p);
    $("#timeline").value = state.f * 10000;
    $("#walkRead").textContent =
      lengthText(d / 1000) +
      " / " +
      lengthText(path.length / 1000) +
      (s ? " · " + Math.round(s.h) + " m · " + grade(s.grade) : "");
    if ($("#inclineNow") && s) $("#inclineNow").textContent = grade(s.grade);
    if ($("#profileRange")) $("#profileRange").value = state.f * 1000;
  }
  function play() {
    if (frame) {
      pause();
      return;
    }
    if (state.f >= 1) state.f = 0;
    $("#walkPlay").textContent = "Pausa";
    let prev = performance.now();
    const tick = (now) => {
      if (!state?.path) return;
      if (now - prev >= 40) {
        seek(
          state.f +
            (Math.min(250, now - prev) / 60000) * Number($("#walkRate").value),
        );
        prev = now;
      }
      if (state.f >= 1) {
        pause();
        $("#walkPlay").textContent = "Riparti";
      } else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function tour() {
    const src = source();
    if (!src) return notify("Apri prima un percorso o un sentiero.");
    stop();
    state = { path: index(src.segs, TrailData), samples: src.samples, f: 0 };
    const el = $("#travel");
    el.hidden = false;
    el.innerHTML =
      '<div><b>Simulazione</b><span id="walkRead"></span><button aria-label="Termina simulazione" data-trip="stop">' +
      ico("x") +
      '</button></div><div><button id="walkPlay" data-trip="toggle">Pausa</button><input id="timeline" type="range" min="0" max="10000" value="0" aria-label="Avanzamento"><select aria-label="Velocità simulazione" id="walkRate"><option>1</option><option value="2">2×</option><option value="5">5×</option><option value="10">10×</option></select></div>';
    icons();
    $("#timeline").oninput = (e) => seek(+e.target.value / 10000);
    seek(0);
    play();
  }
  function source() {
    if (view === "trek") return Trek.current();
    if (routing && routePath.length > 1)
      return {
        segs: [routePath],
        samples: roadSamples,
        name: stops.map((p) => p.name).join(" → "),
      };
  }
  let roadSamples = [];
  function actions() {
    return (
      '<div class="tripActions"><button data-trip="tour">' +
      ico("play") +
      'Simula</button><button data-trip="3d">' +
      ico("mountain") +
      'Terreno 3D</button><button data-trip="follow">' +
      ico("locate-fixed") +
      'Segui GPS</button><button data-explore>' + ico("globe-2") + "World</button></div>"
    );
  }
  function sampled(a) {
    if (state?.path) state.samples = a;
  }
  async function road() {
    roadSamples = [];
    const path = routePath,
      el = $("#roadGrades");
    try {
      const samples = TrailData.sample([path], TrailData.stats([path]).len);
      await Terrain.elevation(samples);
      if (!el.isConnected || routePath !== path) return;
      roadSamples = samples;
      el.innerHTML =
        gauge(samples) +
        '<input type="range" class="roadSlider" min="0" max="' +
        (samples.length - 1) +
        '" value="0" aria-label="Pendenza sul percorso">';
      sampled(samples);
      $(".roadSlider").oninput = (e) => {
        if (state?.gps) return;
        const s = samples[+e.target.value];
        $("#inclineNow").textContent =
          grade(s.grade) + " · " + Math.round(s.h) + " m";
        if (state?.path) seek(s.d / samples.at(-1).d);
        else point(s.p);
      };
    } catch {
      if (el?.isConnected) el.textContent = "Pendenze non disponibili.";
    }
  }
  function follow() {
    if (!navigator.geolocation || !window.isSecureContext)
      return notify("Posizione non disponibile. Serve HTTPS o localhost.");
    stop();
    state = { gps: true };
    const el = $("#travel");
    el.hidden = false;
    el.innerHTML =
      '<div><b>GPS</b><span id="walkRead">Ricerca posizione…</span><button data-trip="stop">Ferma</button></div>';
    const token = state;
    watch = navigator.geolocation.watchPosition(
      (pos) => {
        if (token !== state) return;
        const c = pos.coords,
          p = [c.latitude, c.longitude];
        if (!TrailData.valid(p)) return;
        const info = ["±" + Math.round(c.accuracy) + " m"];
        if (Number.isFinite(c.altitude))
          info.push(Math.round(c.altitude) + " m");
        if (Number.isFinite(c.speed))
          info.push(Math.round(c.speed * 3.6) + " km/h");
        if (
          previousGPS &&
          Number.isFinite(previousGPS.h) &&
          Number.isFinite(c.altitude)
        ) {
          const d = TrailData.distance(previousGPS.p, p);
          if (
            d >= 80 &&
            pos.timestamp - previousGPS.t < 180000 &&
            c.altitudeAccuracy != null &&
            c.altitudeAccuracy <= 15 &&
            c.accuracy < 25
          ) {
            info.push("≈ " + grade(((c.altitude - previousGPS.h) * 100) / d));
          }
          if (d >= 80 || pos.timestamp - previousGPS.t > 180000)
            previousGPS = null;
        }
        if (
          !previousGPS &&
          Number.isFinite(c.altitude) &&
          c.altitudeAccuracy != null &&
          c.altitudeAccuracy <= 15 &&
          c.accuracy < 25
        )
          previousGPS = { p, h: c.altitude, t: pos.timestamp };
        point(p, true);
        accuracy?.remove();
        accuracy = L.circle(p, {
          radius: c.accuracy,
          color: "#1673e7",
          weight: 1,
          interactive: false,
          fillOpacity: 0.08,
        }).addTo(map);
        $("#walkRead").textContent = info.join(" · ");
      },
      (e) => {
        if (token !== state) return;
        if (e.code === 1) {
          stop();
          notify("Posizione non autorizzata.");
        } else $("#walkRead").textContent = "Segnale GPS assente";
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
  }
  if (typeof document !== "undefined") {
    document.addEventListener("click", (e) => {
      let k = e.target.closest("[data-trip]")?.dataset.trip;
      if (k === "stop") stop();
      if (k === "toggle") play();
      if (k === "tour") tour();
      if (k === "follow") follow();
      if (k === "3d") start3d();
    });
    window.addEventListener("pagehide", stop);
  }
  return {
    follow,
    index,
    grades,
    grade,
    gauge,
    source,
    person,
    point,
    actions,
    road,
    stop,
    sampled,
    seek,
    current: () => mark?.getLatLng(),
    running: () => !!state,
  };
})();
if (typeof module !== "undefined") module.exports = Journey;
