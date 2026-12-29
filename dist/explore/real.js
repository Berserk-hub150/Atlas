const q = (s) => document.querySelector(s);
const [lat, lon, height] = location.hash.slice(1).split(",").map(Number);
q("#location").textContent = [lat, lon].map((v) => v.toFixed(5)).join(" · ");
const original = q("#help").innerHTML;
function inputs() {
  const own = q("#type").value === "custom";
  const ems = q("#type").value === "ems";
  q("#location").textContent = ems
    ? "Strasburgo, Francia · 2022"
    : [lat, lon].map((v) => v.toFixed(5)).join(" · ");
  q("#key").hidden = own || ems;
  q("#src").hidden = !own;
  q("#url").required = own;
  q("#token").required = !own && !ems;
  q("#url").disabled = !own;
  q("#token").disabled = own || ems;
  q("#help").innerHTML = ems
    ? "Rilievo aereo pubblico di Strasburgo. Apre il centro storico in Francia, indipendentemente dal punto di partenza. Trascina per spostarti, usa la rotella per avvicinarti e Ctrl + trascinamento per inclinare."
    : own
      ? "Usa un tileset georeferenziato autorizzato, con HTTPS e CORS oppure sullo stesso sito. Il visore centrerà il rilievo."
      : original;
}
inputs();
q("#type").onchange = inputs;
async function library() {
  if (window.Cesium) return window.Cesium;
  window.CESIUM_BASE_URL =
    "https://cdn.jsdelivr.net/npm/cesium@1.129.0/Build/Cesium/";
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = window.CESIUM_BASE_URL + "Widgets/widgets.css";
  document.head.append(css);
  await new Promise((ok, no) => {
    const js = document.createElement("script");
    js.src = window.CESIUM_BASE_URL + "Cesium.js";
    js.integrity =
      "sha384-ysCEIb2C6BTIX7ThHLWFE5kT88AFB6va1YqJZYhn/isnyR/i7N9AGOmc5gYdbd7W";
    js.crossOrigin = "anonymous";
    js.onload = ok;
    js.onerror = no;
    document.head.append(js);
  });
  return window.Cesium;
}
q("form").onsubmit = async (e) => {
  e.preventDefault();
  const type = q("#type").value,
    custom = type === "custom",
    ems = type === "ems",
    sat = type === "sat",
    url = q("#url").value;
  const message = q("[role=alert]"),
    b = q("button");
  if (
    custom &&
    !(url.startsWith("https://") || new URL(url).origin === location.origin)
  ) {
    message.textContent = "Indirizzo non valido. Usa HTTPS o lo stesso sito.";
    return;
  }
  b.disabled = true;
  message.textContent = "Carico il visore…";
  let viewer, mesh;
  try {
    const C = await library();
    if (!custom && !ems) C.Ion.defaultAccessToken = q("#token").value.trim();
    q("#viewer").hidden = false;
    viewer = new C.Viewer("viewer", {
      baseLayer: false,
      globe: sat,
      baseLayerPicker: false,
      geocoder: false,
      sceneModePicker: false,
      animation: false,
      timeline: false,
      homeButton: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      requestRenderMode: true,
    });
    const opts = {
      showCreditsOnScreen: true,
      cacheBytes: 160 * 1024 * 1024,
      maximumCacheOverflowBytes: 64 * 1024 * 1024,
    };
    if (sat) {
      const [provider, terrain] = await Promise.all([
        C.IonImageryProvider.fromAssetId(3954),
        C.createWorldTerrainAsync(),
      ]);
      viewer.imageryLayers.addImageryProvider(provider);
      viewer.terrainProvider = terrain;
    } else {
      const data = ems
        ? await C.Cesium3DTileset.fromUrl(
            "https://s3.eu-west-2.wasabisys.com/ems-sgct-photomaillage/ODACIT/EMS_PM2022/tileset.json",
            {
              ...opts,
              maximumScreenSpaceError: 8,
              skipLevelOfDetail: true,
              preferLeaves: true,
            },
          )
        : custom
          ? await C.Cesium3DTileset.fromUrl(url, opts)
          : await C.createGooglePhotorealistic3DTileset(
              { onlyUsingWithGoogleGeocoder: true },
              opts,
            );
      mesh = viewer.scene.primitives.add(data);
      data.tileFailed.addEventListener(() => {
        q("#message").textContent =
          "Alcune porzioni del rilievo non sono disponibili.";
      });
      if (custom) await viewer.zoomTo(data);
    }
    if (ems) {
      q("#strasbourg").hidden = false;
      q("#message").textContent = "Carico il rilievo di Strasburgo…";
      const removeListener = mesh.tileVisible.addEventListener((tile) => {
        if (!tile.content || !tile.content.trianglesLength) return;
        if (q("#message").textContent.startsWith("Carico"))
          q("#message").textContent = "";
        removeListener();
      });
      const reset = q("#reset");
      reset.hidden = false;
      reset.onclick = () =>
        viewer.camera.setView({
          destination: C.Cartesian3.fromDegrees(7.7486, 48.57895, 475),
          orientation: {
            heading: C.Math.toRadians(29),
            pitch: C.Math.toRadians(-41),
            roll: 0,
          },
        });
      reset.onclick();
    } else if (!custom)
      viewer.camera.setView({
        destination: C.Cartesian3.fromDegrees(
          lon,
          lat - (sat ? 0 : 0.003),
          (height || 0) + (sat ? 2400 : 460),
        ),
        orientation: {
          heading: 0,
          pitch: C.Math.toRadians(sat ? -90 : -54),
          roll: 0,
        },
      });
    q("main").hidden = true;
  } catch {
    q("#strasbourg").hidden = true;
    q("#reset").hidden = true;
    q("#message").textContent = "";
    viewer?.destroy();
    q("#viewer").hidden = true;
    message.textContent =
      "Caricamento non riuscito. Controlla rete, WebGL, indirizzo e autorizzazioni della sorgente.";
  } finally {
    b.disabled = false;
  }
};
