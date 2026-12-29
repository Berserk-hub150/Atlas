/* Panoramax federated catalog. Photo coordinates use [lon,lat]. */
const Street = (() => {
  const btn = $("#walker"),
    el = $("#street");
  btn.innerHTML = Journey.person;
  let armed = false,
    serial = 0,
    person,
    drag,
    start,
    suppress = false;
  function close() {
    serial++;
    armed = false;
    btn.classList.remove("armed");
    document.body.classList.remove("pickingPhoto");
    el.hidden = true;
    el.innerHTML = "";
    person?.remove();
    person = null;
  }
  function move(p) {
    if (person) person.setLatLng(p);
    else {
      person = L.marker(p, {
        draggable: true,
        zIndexOffset: 1600,
        icon: L.divIcon({
          className: "walker",
          html: Journey.person,
          iconSize: [32, 44],
          iconAnchor: [16, 43],
        }),
      }).addTo(map);
      person.on("dragend", () => search(person.getLatLng()));
    }
  }
  const safe = (u) =>
    typeof u === "string" && /^https:\/\//.test(u) ? esc(u) : "";
  function card(title) {
    el.hidden = false;
    el.innerHTML =
      "<header><b>" +
      esc(title) +
      '</b><button data-photo="close" aria-label="Chiudi immagini">' +
      ico("x") +
      '</button></header><div class="streetBody"></div>';
    icons();
    return $(".streetBody");
  }
  function noPhoto() {
    const body = card("Immagini stradali");
    body.innerHTML =
      '<p>Nessuna foto disponibile qui. Trascina l’omino in un altro punto o prova una zona coperta.</p><button class="roadAction" data-photo="paris">Prova a Parigi</button>';
  }
  async function load(url, point) {
    const key = ++serial;
    card("Panoramax").textContent = "Cerco immagini stradali…";
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(14000) });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (key !== serial) return;
      const coord = (f) => [
        f.geometry.coordinates[1],
        f.geometry.coordinates[0],
      ];
      const f = point
        ? data.features
            .filter(
              (f) => f.geometry?.type === "Point" && TrailData.valid(coord(f)),
            )
            .sort(
              (a, b) =>
                map.distance(point, coord(a)) - map.distance(point, coord(b)),
            )[0]
        : data;
      if (!f) return noPhoto();
      const p = coord(f);
      move(p);
      if (!map.getBounds().pad(-0.15).contains(p)) map.panTo(p);
      const src =
        f.assets?.sd?.href || f.assets?.thumb?.href || f.assets?.hd?.href;
      const prop = f.properties || {},
        who =
          prop.exif?.["Exif.Image.Artist"] ||
          prop["geovisio:producer"] ||
          "Panoramax";
      const link = (k) => f.links?.find((l) => l.rel === k)?.href;
      const body = card("Panoramax · " + (prop.datetime || "").slice(0, 10));
      if (!safe(src)) return noPhoto();
      body.innerHTML =
        '<div class="photoView"><img alt="Fotografia stradale Panoramax" referrerpolicy="no-referrer" src="' +
        safe(src) +
        '"></div><div class="between"><button id="prevStreet" aria-label="Foto precedente">' +
        ico("arrow-left") +
        '</button><a rel="noopener noreferrer" target="_blank" href="' +
        safe(f.assets.hd?.href || src) +
        '">Apri foto</a><button id="nextStreet" aria-label="Foto successiva">' +
        ico("arrow-right") +
        "</button></div><small>" +
        esc(who) +
        ' · <a target="_blank" rel="noopener noreferrer" href="' +
        (safe(link("license")) || "https://panoramax.fr/") +
        '">' +
        esc(prop.license || "Fonte") +
        "</a></small>";
      icons();
      const img = body.querySelector("img");
      img.onerror = () => {
        img.alt = "Foto non caricata. Prova la successiva.";
      };
      img.onload = () => {
        if (img.naturalWidth / img.naturalHeight > 1.92) {
          img.classList.add("wide");
          img.parentNode.scrollLeft =
            (img.width - img.parentNode.clientWidth) / 2;
        }
      };
      for (const k of ["prev", "next"]) {
        const b = $("#" + k + "Street"),
          u = link(k);
        b.disabled = !u?.startsWith(
          "https://api.panoramax.xyz/api/collections/",
        );
        if (!b.disabled) b.onclick = () => load(u);
      }
    } catch {
      if (key === serial)
        card("Immagini stradali").textContent =
          "Panoramax non raggiungibile. Trascina l’omino per riprovare.";
    }
  }
  function search(ll) {
    close();
    Roads.close();
    const p = L.latLng(ll).wrap();
    move(p);
    const bounds = p.toBounds(300);
    load(
      "https://api.panoramax.xyz/api/search?bbox=" +
        bounds.toBBoxString() +
        "&limit=30",
      p,
    );
  }
  function pick(p) {
    if (!armed) return false;
    search(p);
    return true;
  }
  btn.onclick = () => {
    if (suppress) {
      suppress = false;
      return;
    }
    if (armed || !el.hidden) return close();
    Roads.close();
    armed = true;
    btn.classList.add("armed");
    document.body.classList.add("pickingPhoto");
    notify("Tocca la mappa o trascina l’omino per vedere le foto.");
  };
  btn.onpointerdown = (e) => {
    suppress = false;
    btn.setPointerCapture(e.pointerId);
    start = [e.clientX, e.clientY];
  };
  btn.onpointermove = (e) => {
    if (
      !start ||
      (Math.hypot(start[0] - e.clientX, start[1] - e.clientY) < 5 && !drag)
    )
      return;
    if (!drag) {
      drag = document.createElement("div");
      drag.className = "dragWalker";
      drag.innerHTML = Journey.person;
      document.body.appendChild(drag);
    }
    drag.style.left = e.clientX + "px";
    drag.style.top = e.clientY + "px";
  };
  btn.onpointerup = (e) => {
    start = null;
    if (!drag) return;
    drag.remove();
    drag = null;
    suppress = true;
    const p = map.mouseEventToLatLng(e);
    if (map.getBounds().contains(p)) search(p);
  };
  btn.onpointercancel = () => {
    drag?.remove();
    drag = start = null;
  };
  el.onclick = (e) => {
    const k = e.target.closest("[data-photo]")?.dataset.photo;
    if (k === "close") close();
    if (k === "paris") {
      placeAt([48.85497, 2.29498], 17, !panel.hidden);
      search([48.85497, 2.29498]);
    }
  };
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && (armed || !el.hidden)) {
        close();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  return { close, pick, search };
})();
