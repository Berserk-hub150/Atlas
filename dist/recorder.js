/* A GPS session is started by a user gesture and ends when leaving Sentieri. */
const TrailRecorder = (() => {
  function track(T, id, name) {
    let segments = [],
      last = 0,
      distance = 0,
      points = 0;
    function push({ coords: c, timestamp: now }) {
      const p = [
        c.latitude,
        c.longitude,
        Number.isFinite(c.altitude) ? c.altitude : null,
      ];
      if (
        !T.valid(p) ||
        !Number.isFinite(c.accuracy) ||
        c.accuracy > 45 ||
        now <= last ||
        points >= 180000
      )
        return false;
      let seg = segments.at(-1),
        d = seg ? T.distance(seg.at(-1), p) : 0;
      if (
        !seg ||
        now - last > 90000 ||
        d > Math.max(100, (30 * (now - last)) / 1000)
      ) {
        seg = [];
        segments.push(seg);
      } else {
        if (d < Math.max(5, c.accuracy * 0.55)) return false;
        distance += d;
      }
      seg.push(p);
      last = now;
      points++;
      return { p, segments, distance, points };
    }
    function snapshot() {
      const segs = segments.filter((s) => s.length >= 2).map((s) => s.slice());
      if (!segs.length) return null;
      return {
        id,
        tags: { name, route: "file" },
        ...T.stats(segs),
        segs,
        source: "GPS",
      };
    }
    return { push, snapshot };
  }
  function create(save) {
    const bar = $("#recorder"),
      layer = L.layerGroup();
    let session = null;
    function status(msg) {
      $("#gpsState").textContent = msg;
    }
    async function finish(show = true) {
      if (!session) return;
      const { data, watch } = session;
      session = null;
      navigator.geolocation.clearWatch(watch);
      layer.clearLayers().remove();
      bar.hidden = true;
      document.body.classList.remove("tracking");
      const r = data.snapshot();
      if (r) await save(r, show);
      else if (show)
        notify(
          "Servono almeno due posizioni distinte con segnale sufficiente.",
        );
    }
    function start() {
      if (session) {
        bar.hidden = false;
        return;
      }
      if (!navigator.geolocation || !window.isSecureContext) {
        notify("Il GPS richiede HTTPS o localhost e un browser compatibile.");
        return;
      }
      if (
        !window.confirm(
          "Registra la tua posizione mentre Sentieri è aperto? Tieni la pagina in primo piano e lo schermo acceso. La traccia resta nel browser. La mappa richiede ai fornitori i riquadri dell’area visualizzata. Premi Fine o esci da Sentieri per terminare.",
        )
      )
        return;
      bar.hidden = false;
      document.body.classList.add("tracking");
      bar.innerHTML =
        '<span id="gpsState" role="status">Attendo il GPS…</span><button data-hike="stopGPS">Fine</button>';
      layer.addTo(map);
      const data = track(
        TrailData,
        "gps-" + crypto.randomUUID(),
        "Uscita · " +
          new Date().toLocaleString("it-IT", {
            dateStyle: "medium",
            timeStyle: "short",
          }),
      );
      const line = L.polyline([], {
        color: "#1461da",
        weight: 5,
        interactive: false,
      }).addTo(layer);
      let dot,
        checkpoint = 0;
      const watch = navigator.geolocation.watchPosition(
        (pos) => {
          if (session?.data !== data) return;
          const result = data.push(pos);
          if (!result) {
            if (pos.coords.accuracy > 45) status("Segnale debole");
            return;
          }
          const { p, segments, distance, points } = result;
          if (!dot) {
            placeAt(p, 15);
            dot = L.circleMarker(p, {
              color: "white",
              fillColor: "#1461da",
              fillOpacity: 1,
              weight: 3,
              radius: 8,
              interactive: false,
            }).addTo(layer);
          } else dot.setLatLng(p);
          line.setLatLngs(segments);
          status(
            "GPS · " +
              lengthText(distance / 1000) +
              " · ±" +
              Math.round(pos.coords.accuracy) +
              " m",
          );
          if (points === 2 || pos.timestamp - checkpoint > 30000) {
            let r = data.snapshot();
            if (r) {
              checkpoint = pos.timestamp;
              save(r, false, true);
            }
          }
        },
        (err) => {
          if (session?.data !== data) return;
          if (err.code === 1) {
            finish(false);
            notify("Posizione non autorizzata.");
          } else status("Attendo il GPS…");
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      );
      session = { data, watch };
    }
    window.addEventListener("pagehide", () => finish(false));
    return { start, finish };
  }
  return { track, create };
})();
if (typeof module !== "undefined") module.exports = TrailRecorder;
