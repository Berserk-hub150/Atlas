// Unmodified Panoramax SD frames by Robot8A, CC BY-SA 4.0.
const frames = [
  {
    image: "foligno-0.jpg",
    point: [42.954157064, 12.710177801],
    heading: 246,
    source:
      "https://panoramax.openstreetmap.fr/derivates/a4/5f/8f/76/5414-4125-ad42-cba7c14ec58b/sd.jpg",
  },
  {
    image: "foligno-1.jpg",
    point: [42.954118755, 12.710152856],
    heading: 250,
    source:
      "https://panoramax.openstreetmap.fr/derivates/b4/7b/e9/51/74b8-46bb-abfa-ebbad7341cd1/sd.jpg",
  },
  {
    image: "foligno-2.jpg",
    point: [42.954099424, 12.710117718],
    heading: 249,
    source:
      "https://panoramax.openstreetmap.fr/derivates/a4/04/89/78/8503-4796-b443-6f1b26f64b66/sd.jpg",
  },
  {
    image: "foligno-3.jpg",
    point: [42.954105828, 12.710076246],
    heading: 250,
    source:
      "https://panoramax.openstreetmap.fr/derivates/57/f6/43/01/cba6-475b-9240-b983dc3d97f6/sd.jpg",
  },
  {
    image: "foligno-4.jpg",
    point: [42.954097854, 12.710014965],
    heading: 248,
    source:
      "https://panoramax.openstreetmap.fr/derivates/75/b9/be/e8/a759-4985-878b-d0747acb0b47/sd.jpg",
  },
  {
    image: "foligno-5.jpg",
    point: [42.954091829, 12.70997479],
    heading: 244,
    source:
      "https://panoramax.openstreetmap.fr/derivates/78/48/ee/29/5c64-43ff-a6df-2cf593903704/sd.jpg",
  },
  {
    image: "foligno-6.jpg",
    point: [42.95408116, 12.709932797],
    heading: 244,
    source:
      "https://panoramax.openstreetmap.fr/derivates/22/df/56/fc/a0ae-4c20-a891-1d7999d3dbc4/sd.jpg",
  },
];
export function gallery(container, location, visit, button) {
  let index = 0;
  container.insertAdjacentHTML(
    "beforeend",
    `
   <div class="aw-photos">
    <img alt="Foligno, fotografia stradale">
    <footer class="aw-glass">
     <div><strong></strong><span></span></div>
     <nav>${button("older", "chevron-left", "Foto precedente")}${button("visit", "footprints", "Esplora qui", true)}${button("newer", "chevron-right", "Foto successiva")}</nav>
     <small><a class="source" target="_blank" rel="noopener">Robot8A · Panoramax</a> · 08/10/2023 · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></small>
    </footer>
   </div>`,
  );
  icons();
  const view = container.querySelector(".aw-photos");
  const control = (id) => view.querySelector('[data-world="' + id + '"]');
  function show(n) {
    index = Math.min(frames.length - 1, Math.max(0, n));
    const { point, image, source } = frames[index];
    const distance = L.latLng(location).distanceTo(point);
    view.querySelector("img").src = new URL(
      "./media/" + image,
      import.meta.url,
    );
    view.querySelector(".source").href = source;
    view.querySelector("strong").textContent =
      "Foligno · " + (index + 1) + " / " + frames.length;
    view.querySelector("div span").textContent =
      point.map((x) => x.toFixed(5)).join(" · ") +
      "   /   " +
      (distance < 1000
        ? Math.round(distance) + " m"
        : (distance / 1000).toFixed(1) + " km") +
      " da te";
    control("older").disabled = index === 0;
    control("newer").disabled = index === frames.length - 1;
  }
  control("older").onclick = () => show(index - 1);
  control("newer").onclick = () => show(index + 1);
  control("visit").onclick = () => visit(frames[index]);
  container.onkeydown = (e) => {
    if (!container.contains(view)) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      show(index + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  show(0);
  control("newer").focus();
}
