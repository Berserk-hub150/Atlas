(() => {
  const modes = [
    ["walk", "footprints", "A piedi"],
    ["drive", "car", "Auto"],
    ["bike", "bike", "Bici"],
    ["hike", "mountain", "Trekking"],
    ["fly", "plane", "Volo"],
  ];
  const presets = [
    ["Viale Ancona · Foligno", 42.95932, 12.710795],
    ["Trevi", 42.8776, 12.7473],
    ["Spello", 42.991, 12.671],
    ["Firenze", 43.76965, 11.2555],
  ];
  let active = false;
  function button(id, icon, label, show = false) {
    return (
      '<button type="button" data-world="' +
      id +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      '">' +
      ico(icon) +
      (show ? "<span>" + label + "</span>" : "") +
      "</button>"
    );
  }
  function locationAtMap() {
    if (selected) return [selected.lat, selected.lng];
    const { x, y } = map.getSize();
    const c = panel.hidden
      ? map.getCenter()
      : map.containerPointToLatLng(
          mobile()
            ? [x / 2, (y - panel.offsetHeight) / 2 + 50]
            : [(x + panel.offsetWidth + 20) / 2, y / 2],
        );
    return [c.lat, c.wrap().lng];
  }
  async function open(preset) {
    if (active) return;
    active = true;
    const route = preset ? null : Journey.source(),
      start =
        preset?.slice(1) ||
        route?.segs?.find((s) => s.length)?.[0] ||
        locationAtMap();
    const name = preset?.[0] || route?.name || selected?.name || "Atlas World";
    Journey.stop();
    Street.close();
    Roads.close();
    Vista.close();
    const modal = document.createElement("dialog");
    modal.id = "aw";
    modal.setAttribute("aria-label", "Atlas World");
    modal.innerHTML = `
 <canvas class="aw-view" aria-label="Mondo 3D simulato"></canvas>
 <div class="aw-header">
 <div class="aw-place aw-glass"><div class="aw-emblem">${ico("globe-2")}</div><div><strong id="aw-name"></strong><small id="aw-coords"></small></div></div>
 <div class="aw-glass aw-modes">${modes.map(([id, ic, title]) => button(id, ic, title, true)).join("")}</div>
 <div class="aw-glass aw-tools">${button("sun", "sun", "Cambia luce") + button("camera", "video", "Cambia visuale") + button("menu", "sliders-horizontal", "Luoghi e opzioni") + button("close", "x", "Torna alla mappa")}</div>
 </div>
 <aside class="aw-glass aw-options" hidden>
 <header><b>Atlas World</b>${button("menu", "x", "Chiudi opzioni")}</header>
 <label>Vai a<select id="aw-preset"><option value="">Luogo di partenza</option>${presets.map(([n], i) => '<option value="' + i + '">' + n + "</option>").join("")}</select></label>
 ${button("reset", "locate-fixed", "Torna alla partenza", true) + button("snap", "route", "Vai alla strada più vicina", true)}
 ${route ? button("auto", "play", "Segui itinerario", true) : ""}
 <label>Dettaglio<select id="aw-quality"><option value="high">Alto</option><option value="lite">Leggero</option></select></label>
 <label>Traffico simulato<input id="aw-traffic" type="checkbox" checked></label>
 <hr><b>Immagini reali</b>
 ${button("satellite", "globe", "Satellite 3D · senza token", true) + button("gallery", "images", "Foligno · 7 foto reali", true) + button("street", "camera", "Foto stradali Panoramax", true) + button("real", "scan", "Rilievi 3D e altri dati", true)}
 <hr><b>Come muoversi</b>
 <p>WASD o frecce per muoverti. Trascina la scena per guardarti intorno. Spazio frena, C cambia visuale, R torna sulla strada. In volo usa E per salire e Q per scendere. Esc chiude.</p>
 <p>La scena è una simulazione. Altezze, edifici e vegetazione sono indicativi. Strade, ponti e gallerie possono essere incompleti.</p>
 </aside>
 <div class="aw-glass aw-notice" role="status">Carico la zona…</div>
 <div class="aw-radar"><canvas width="360" height="360" aria-label="Mappa locale"></canvas><i>N</i></div>
 <div class="aw-hints aw-glass"><span>W A S D</span> Muoviti <span>C</span> Visuale <span>R</span> Strada</div>
 <div class="aw-glass aw-meter"><div><strong>0</strong><small>km/h</small></div><div class="aw-track"><i></i></div><div id="aw-alt"></div></div>
 <div class="aw-touch"><div>${button("left", "chevron-left", "Sinistra") + button("right", "chevron-right", "Destra")}</div><div class="aw-fly" hidden>${button("rise", "chevrons-up", "Sali") + button("drop", "chevrons-down", "Scendi")}</div><div>${button("back", "arrow-down", "Indietro") + button("forward", "arrow-up", "Avanti")}</div></div>
 <div class="aw-credit"><span id="aw-source">Scena simulata</span><span id="aw-imagery" hidden><a href="https://cloudless.eox.at/" target="_blank" rel="noopener">EOxCloudless</a> by <a href="https://eox.at/" target="_blank" rel="noopener">EOX IT Services GmbH</a> · Contains modified Copernicus Sentinel data 2016 · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br></span> · <a target="_blank" rel="noopener" href="credits.html">© OpenStreetMap · OpenFreeMap · © OpenMapTiles · Mapzen</a></div>
 <section class="aw-real" hidden></section>
 `;
    document.body.append(modal);
    modal.querySelector("#aw-name").textContent = name;
    modal.showModal();
    modal.tabIndex = -1;
    modal.focus();
    icons();
    const ctrl = new AbortController();
    let engine,
      closed = false;
    const opts = modal.querySelector(".aw-options"),
      real = modal.querySelector(".aw-real");
    function leaveReal() {
      real.hidden = true;
      real.onkeydown = null;
      real.replaceChildren();
      engine?.pause(false);
    }
    function close() {
      if (closed) return;
      closed = true;
      ctrl.abort();
      engine?.close();
      modal.close();
      modal.remove();
      active = false;
    }
    // Escape closes the active dialog without dismissing the underlying route.
    modal.addEventListener("keydown", (e) => {
      if (e.key === "Escape") e.stopPropagation();
    });
    modal.oncancel = (e) => {
      e.preventDefault();
      if (!real.hidden) leaveReal();
      else if (!opts.hidden) opts.hidden = true;
      else close();
    };
    modal.addEventListener("click", (e) => {
      const k = e.target.closest("[data-world]")?.dataset.world;
      if (!k) return;
      if (k === "close") return close();
      if (k === "menu") {
        opts.hidden = !opts.hidden;
        return;
      }
      if (k === "return") return leaveReal();
      if (!engine) return;
      if (e.target.closest(".aw-options")) opts.hidden = true;
      if (k === "street") {
        const ll = engine.geo();
        close();
        placeAt(ll, 17, false);
        Street.search(ll);
        return;
      }
      if (k === "gallery") {
        engine.pause(true);
        real.hidden = false;
        real.innerHTML = button("return", "arrow-left", "World", true);
        import("./foligno.js")
          .then(({ gallery }) => {
            if (closed || real.hidden || real.querySelector("iframe")) return;
            gallery(
              real,
              engine.geo(),
              (frame) => {
                leaveReal();
                engine.visit(frame);
              },
              button,
            );
          })
          .catch(() => {
            leaveReal();
            opts.hidden = false;
          });
        return;
      }
      if (k === "real") {
        engine.pause(true);
        real.hidden = false;
        real.innerHTML = button("return", "arrow-left", "World", true);
        icons();
        const frame = document.createElement("iframe");
        frame.title = "Immagini reali";
        frame.src =
          "explore/real.html#" + [...engine.geo(), engine.height()].join(",");
        real.append(frame);
        return;
      }
      engine.action(k);
    });
    try {
      const { run } = await import("./world.js");
      if (!closed)
        engine = run(modal, ctrl.signal, {
          start,
          name,
          route,
          presets,
          preset,
        });
    } catch (e) {
      console.error(e);
      modal.querySelector(".aw-notice").textContent =
        "World richiede WebGL 2 e un browser aggiornato. Torna alla mappa con ×.";
    }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-explore]")) open();
  });
  if (location.hash === "#world") open(presets[0]);
  window.addEventListener("hashchange", () => {
    if (location.hash === "#world") open(presets[0]);
  });
})();
