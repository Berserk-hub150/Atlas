# Atlas

[Open Atlas](https://berserk-hub150.github.io/Atlas/) · [Drive in Foligno](https://berserk-hub150.github.io/Atlas/#world)

Atlas is a browser-based map and route planner with an Italian interface. It starts in Florence. Search for another town, an address or a latitude/longitude pair to move elsewhere.

## Run locally

On Windows with Python 3 installed, double-click **Avvia-Atlas.cmd**. On Linux and macOS, run `python3 start.py`. The launcher serves only the dist folder on the loopback interface and opens a browser. Stop the server with Ctrl+C.

For Docker, run `docker build -t atlas .` and then `docker run --rm -p 127.0.0.1:8080:80 atlas`. Open http://localhost:8080. You can also deploy the contents of dist to a static HTTPS host. Opening index.html directly via a file URL prevents browsers from loading the local map tiles.

## Atlas World

![Driving on Viale Ancona in Foligno, rendered locally by Atlas World](docs/world-foligno.png)

Double-click **Avvia-World.cmd** on Windows with Python 3, or run `python3 start.py --world`. The shortcut opens `/#world` in driving mode on Viale Ancona in Foligno. From the regular app, choose **World** on the navigation rail, in a place card or on an itinerary. Use a recent browser with WebGL 2, workers and OffscreenCanvas. The regular map and the existing terrain viewer are independent of World.

| Control | Action |
| --- | --- |
| WASD or arrow keys | Walk, drive, cycle, hike or fly. Hold forward while steering a vehicle. |
| Drag the scene | Turn on foot or look around the vehicle |
| Space | Brake |
| C | Switch camera position |
| R | Reposition on a nearby mapped road |
| E / Q | Climb or descend in flight, step sideways on foot |
| Sun icon | Day, sunset or night |
| Sliders | Choose Foligno, Trevi, Spello or Florence, adjust detail, toggle simulated traffic, or open imagery |
| Esc | Close options or return to Atlas |

On touchscreens use the directional buttons and drag to look around. For automatic playback, open a route or trail, choose **World**, then **Luoghi e opzioni → Segui itinerario**. Moving manually interrupts playback. The route appears on the minimap. Playback follows the recorded line, including jumps between disconnected segments, and ignores obstacle collisions.

### World data and limits

Three.js r169 loads on demand. A dedicated worker decodes z14 vector tiles and draws land, water and roads. The renderer projects these onto a height grid from Terrarium, builds facades and roofs from mapped polygons, and places trees and lamps using a repeatable seed. The moving window holds up to 25 detailed cells or nine in light mode. More distant terrain uses coarser geometry. The projection is local to the player and recenters after 5 km. The map uses Web Mercator with a latitude limit near 85 degrees.

The included z14 map samples cover the four starting areas. Exploring beyond the samples requires access to OpenFreeMap and the AWS elevation tiles. When a cell is missing, movement waits at its edge and Atlas retries. Missing elevation can produce flat terrain. Try **Leggero** on devices with limited graphics memory.

The streets and footprints reflect the available map data. Road widths, lane markings, vegetation, building finishes, traffic and much of the skyline are illustrative. Bridges, tunnels, intersections and boundaries between tiles can contain gaps or overlaps. Manual movement checks buildings, trees, lamps and mapped water. Traffic is decorative and does not participate in collision detection. This is a visual exploration mode with simplified motion, unsuitable for navigation or road safety decisions.

### Real imagery

Open **Luoghi e opzioni → Immagini reali**. The first three examples below work without an account or API token.

| View | What you can explore |
| --- | --- |
| **Satellite 3D** | Fly over the 2016 Sentinel-2 mosaic draped over terrain. Zoom with the wheel or Q/E. Select Auto or A piedi to leave the satellite view. |
| **Foligno · 7 foto reali** | Step through seven geotagged street photographs with the arrows. **Esplora qui** opens the simulated world at the selected coordinates and recorded heading. The first photo is about 575 m from the driving start. |
| **Rilievi 3D e altri dati → Strasburgo 3D** | Choose **Apri visore** to stream a 2022 aerial survey of Strasbourg, France. Drag to move, scroll to zoom, Ctrl-drag to tilt. **Ritorna al centro** restores the cathedral view. **World** returns to the simulation. |
| **Foto stradali Panoramax** | Return to the map and request street photographs close to your current position where available. |

![Strasbourg aerial mesh streamed in the Atlas viewer](docs/world-strasbourg.jpg)

Ville et Eurométropole de Strasbourg - Données produites avec le soutien du FEDER et de DataGrandEst · [2022 survey](https://data.strasbourg.eu/explore/dataset/pm3d_2022/information/). This survey covers Strasbourg. It cannot supply the actual buildings or textures of Viale Ancona. The survey viewer has a free camera. Driving uses the simulated streets.

[Satellite view over Foligno](docs/world-satellite.jpg) · [Street photo viewer](docs/world-street.jpg) · [Night walk in the simulation](docs/world-night.jpg)

The underlying EOX tiles and the seven photographs are included for the Umbrian samples. Satellite mode requests missing imagery from tiles.maps.eox.at outside this area. Satellite pixels describe the landscape at a regional scale. The surface may flatten where elevation data are missing. Materials use local asphalt, grass, plaster and sky textures, with an original vehicle model, sky reflections, headlights, lit windows, awnings and instanced trees.

Other viewer options accept a georeferenced 3D Tiles dataset you are authorized to display (HTTPS with CORS or same origin), or a restricted read-only Cesium ion browser token for Google Photorealistic 3D Tiles or Sentinel-2 and Cesium World Terrain. These providers require access to the relevant assets, may charge for use and have their own coverage limits. Review [provider terms](https://cesium.com/learn/ion/content-usage-and-attribution-guide/) before use. No token ships with Atlas.

Loading a 3D survey fetches CesiumJS from jsDelivr and contacts the selected service for the viewed area. The viewer keeps any token in memory for the current session. Closing the viewer removes the frame.

- [EOxCloudless](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/) (Contains modified Copernicus Sentinel data 2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The viewer composites tiles on the elevation grid.
- [Robot8A on Panoramax](https://api.panoramax.xyz/api/collections/d96041ef-cf34-4579-9698-30472fbeaa72), 8 October 2023, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Unmodified SD photographs with original links in the gallery. The street photo screenshot is also distributed under CC BY-SA 4.0.
- [Poly Haven](https://polyhaven.com/license) materials, CC0. Individual source links and survey credits appear in [credits.html](dist/credits.html).

## Try it

- Use the city guide, select a pin or right-click a point. On a touch screen, dismiss the panel before tapping a coordinate.
- Choose **Percorsi**. Enter two addresses, tap the map twice, or select **Dal Duomo a Ponte Vecchio**. Switch between walking, cycling and driving. Click a maneuver to see it on the map or export a GPX track.
- Use category filters at street zoom. Pan and press **Cerca in questa zona** to refresh the list. The filters use loaded map features, so coverage varies by zoom and location.
- Use **Livelli** to toggle labels, places or the dark theme. Open **Terreno 3D** from an itinerary. Atlas can also draw a terrain model on Canvas when WebGL 2 is unavailable. Most areas require internet access.
- A shared URL contains coordinates, not personal lists. Recipients need access to the same deployment. Location and clipboard support depend on the browser and secure context.

## Architecture and data

The readable JavaScript, CSS and HTML in dist are the application source. The basic map and simulated world require no package installation, API key or compilation. Leaflet 1.9.4 manages the 2D viewport. The custom canvas layer in cartography.js renders OpenMapTiles vector features, avoids label collisions and indexes nearby places. The decoder bundle combines @mapbox/vector-tile 2 and pbf 4. MapLibre GL JS 5.15.0 handles 3D. Interface icons are Lucide 0.468.0 and text is Inter.

The project includes 20 z14 OpenFreeMap tiles around Florence, 30 z9–10 OpenFreeMap tiles around Mont Blanc, 36 z12–13 tiles and 20 z12 Terrarium elevation tiles around Trevi, and three example Valhalla responses. They are snapshots, and the rest of the world needs a connection. Map data © OpenStreetMap contributors under ODbL 1.0, via OpenFreeMap and © OpenMapTiles. See https://www.openstreetmap.org/copyright and dist/credits.html for provenance, photo licenses and third-party notices. The map and photo assets retain their own licenses. The MIT license covers original application code only.

Search text and approximate map center go to photon.komoot.io. Coordinates for live directions go to valhalla1.openstreetmap.de. Map tiles and 3D styles come from tiles.openfreemap.org. Bookmarks, the last 30 viewed locations and the theme use browser storage. No Atlas account or analytics service is required. For large public deployments, review service policies and replace demo services with appropriate hosted or self-managed endpoints. The server provided here serves static files only.

Route times do not include live traffic. Routing can snap to a nearby accessible road. Check local restrictions, trail conditions and signs. This version does not provide in-motion guidance, live traffic or community reviews.

## Development checks

Run `node --test tests/*.test.cjs` with Node.js 20 or newer. The tests decode bundled tiles and the three polyline6 examples, and check parsing and formatting. No network is needed for the tests.

REA 7.2.0 was used for a static inspection of the local Leaflet distribution. To reproduce it with the REA CLI, copy dist/vendor/leaflet.js to an empty folder and run `rea-agents analyze-javascript-application /absolute/path/to/folder --json`. Its static analysis has bounded alias resolution and does not establish runtime correctness. No Google Maps source, private interfaces or Google map data are included.

## Sentieri

Start at `/#sentieri` or choose **Sentieri**. **Mondo** opens near Mont Blanc from the home guide. Choose a preset, enter a route name or explore around a place on the main map. Try the [Tour du Mont Blanc](./#sentieri/wmt-hiking-relation-124456) or [Annapurna](./#sentieri/wmt-hiking-relation-1187310).

Choose **Italia** for the regional database. Use the region, sport, distance, declared ascent and CAI grade filters, or search for a trail number, a location in the route metadata or an operator. **Cerca qui** ranks routes relative to the center of the map using their bounding-box centers. The eight first matching traces are drawn where available. Select a row or a numbered marker to load a full route. Try [Trevi – Casetta Ciccaia](./#sentieri/7545357).

- **Mondo** queries Waymarked Trails by name, visible area and activity on demand. Searches send text to Waymarked Trails and can fall back to Photon for a place. Zoom in and choose **Cerca qui**. This returns up to 80 OSM relations or ways. Data coverage varies. Routes assembled from other stages may need to be opened stage by stage in the source.
- **Raccolta** stores saved trails and imports in IndexedDB for the current browser and origin. Multiple compatible files may be selected or dragged in. GPX tracks and routes, KML lines, KMZ, TCX, FIT GPS records, GeoJSON lines and ZIP collections are supported. Each file becomes a single track, with separate segments when supported. Maximum 60 files and 32 MB per batch, 16 MB and 200,000 points per file, 24 MB expanded per archive. GPX export preserves segment breaks and available point elevations. Atlas does not import photos, reviews, times, sensors or account information. Use files you may export from your services. Proprietary trail catalogs are not mirrored.
- **GPS** asks for confirmation before watching your location. Keep the screen on and the page in the foreground. Low-accuracy fixes are ignored. Time gaps above 90 seconds start a new segment. Press **Fine** to stop. Leaving Sentieri stops the watch. Atlas periodically saves a local draft when two valid points have been recorded. Device restrictions, closing the page or clearing site data can cause loss. Export a GPX backup.
- **Stampa o salva la scheda in PDF** opens the browser print dialog. The schematic includes endpoints, an approximate scale and a selection of nearby features. Wait for the altitude profile before printing to include it.
- Heights come from the file when all samples have elevation. Otherwise Atlas requests Mapzen Terrarium tiles from AWS, including for hillshade and contours. The service receives tile coordinates. External base maps can reveal the area viewed. Waymarked Trails receives the search bounds and requested route IDs. Imported files and recorded points are processed on the device. Choosing directions to a trailhead sends coordinates to the routing service.
- The profile uses approximately 26 m spacing or a coarser interval on long tracks. Vertical changes smaller than 4 m are accumulated before counting. Estimates vary by terrain resolution, sampling, route direction and device accuracy. Gaps are excluded. Markers A and B refer to geometry order. A tagged ascent can differ from an estimate. Nearby features are sampled within 250 m straight-line distance, with at most 20 shown. A map feature can have more than one OSM object. Verify local access, weather, water safety, signs and closures. Atlas does not provide live trail status or emergency assistance. Downloading this project gives access to the included data locally. Full base mapping and terrain still require connectivity.

## Explore a route or a street

- **Terreno 3D** uses a height model and renders it interactively. Set **Rilievo** to 1× for the nominal height scale or 1.5×, 2× or 3× to exaggerate the relief. The Canvas option uses illustrative colors. It cannot show current snow, weather or trail conditions.
- **Simula** moves an avatar at a simulated pace, with pause, speed and position controls. Grade is the signed elevation change divided by horizontal distance, expressed as a percentage over nearby samples in the same segment. It is an estimate. Very short baselines and missing elevations can leave it unavailable.
- **Segui GPS** follows device fixes while the page is active and permission is granted. Live grade depends on accurate altitude readings and distance traveled. Use **Registra con GPS** to record a track. The viewer is for planning and does not provide turn-by-turn voice guidance or live traffic.
- Drag the yellow person onto a road or select it and then tap the map. Panoramax receives the area and requests for photos. Browse neighboring photos where available. Dates, credits and licensing depend on each photo. This is separate from simulated travel.
- **Segnalazioni** lets you place, reposition before saving, expire and remove your own reports in this browser. The fixed camera layer stays on, grouped at low zoom. Orange dashes identify mapped construction roads. The catalog can omit sites and include inactive ones. Use posted speed limits. Reports are local and do not reach other users.

## Worldwide data

The application bundles 12 example routes and a road camera database. These adapted databases are © OpenStreetMap contributors under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The live trail overlay is by Sarah Hoffmann via [Waymarked Trails](https://waymarkedtrails.org/), CC BY-SA 3.0. Photos are requested from [Panoramax](https://panoramax.fr/) on demand.

- Download each hiking relation listed in tools/world.cjs from the Waymarked Trails details endpoint documented in that script. Save each as routeID in a directory and run `node tools/world.cjs DIRECTORY`. The output is a gzipped JSON array with segmented coordinates.
- For cameras, download [world-all.csv](https://speedcams.world/downloads/world/world-all.csv) from [SpeedCams.world](https://speedcams.world/download). Run `python tools/cameras.py world-all.csv dist/cameras.bin`. The 2026-09-21 snapshot contains 76,037 fixed records across 124 country codes, 483 red-light and 127 average-speed records. The packed rows contain latitude, longitude, type index, ID, indicated limit, unit and country code. Update the date in dist/roads.js, counts in the tests and notices when refreshing.

## Italian data provenance and regeneration

The snapshot contains 38,077 routes and 242,255 point features from all 20 Italian regions.

| Source extract | Route records |
|---|---:|
| Abruzzo | 957 |
| Basilicata | 154 |
| Calabria | 481 |
| Campania | 701 |
| Emilia Romagna | 2,108 |
| Friuli Venezia Giulia | 1,214 |
| Lazio | 1,603 |
| Liguria | 1,773 |
| Lombardia | 5,040 |
| Marche | 982 |
| Molise | 166 |
| Piemonte | 6,441 |
| Puglia | 339 |
| Sardegna | 646 |
| Sicilia | 988 |
| Toscana | 4,336 |
| Trentino Alto Adige | 5,812 |
| Umbria | 461 |
| Valle Aosta | 1,348 |
| Veneto | 2,527 |

Italian routes and outdoor features in dist/trails are an adapted database © OpenStreetMap contributors, shared under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [regional extracts](https://download.openstreetmap.fr/extracts/europe/italy/) were retrieved on 21 December 2026. A region identifies a source extract. Routes can cross borders. IDs deduplicate records between extracts. The data cover selected activity relations and point categories. Only direct way members are processed, excluding alternatives, access links and some side trips. The builder omits routes with unavailable required ways, certain closed states, explicit route-level access restrictions and lengths below 50 m. Disconnected parts can still be present. Grades and access flags are community metadata.

The .bin files contain gzipped UTF-8 JSON. index.bin contains relation IDs, metadata, bounds and chunk numbers. paths-N.bin maps IDs to surface lengths and polyline6 segments, decoded by geo.js. poi.bin contains OSM ID with type prefix, category, latitude, longitude, name or reference, elevation label and drinking water tag.

For a new snapshot, install Python 3 and osmium 4.4.0. Download each of the 20 regional files named REGION-latest.osm.pbf into a fresh directory on one filesystem. Run `python /path/to/atlas/tools/rebuild.py` from that directory. This uses hard links for staging, several GB of RAM and local work space. Copy the packed files into dist/trails, preserving world.bin, update the date in the credits and documentation, then run tests. New snapshots can have different IDs and counts.

To exercise file formats, install local development dependencies with `npm install --no-save --no-package-lock @xmldom/xmldom fit-file-parser@7.1.0 esbuild@0.25` and run `node --test tests/formats.cjs`. Rebuild the FIT reader with `npx esbuild tools/fit-entry.js --bundle --minify --format=iife --global-name=AtlasFIT --outfile=dist/vendor/fit.js`. ZIP and gzip decoding use fflate 0.8.4. License notices for dependencies, photographs and terrain are in dist/credits.html.
