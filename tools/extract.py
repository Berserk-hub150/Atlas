"""Extract OSM hiking, cycling and trail facilities from one or more .osm.pbf regions."""

import osmium as osm, json, sys, collections, math, pathlib


def read(files):
    routes = {}
    need = set()
    ways = {}
    poi = {}

    def kind(t):
        amen = t.get("amenity")
        if amen == "drinking_water" or t.get("drinking_water") == "yes":
            return "water"
        if t.get("natural") in ("peak", "spring", "saddle"):
            return t.get("natural")
        if amen == "shelter":
            return "shelter"
        if t.get("information") == "guidepost":
            return "guide"
        if t.get("tourism") in (
            "alpine_hut",
            "wilderness_hut",
            "viewpoint",
            "camp_site",
        ):
            return t.get("tourism")
        if t.get("emergency") == "access_point":
            return "rescue"

    for file in files:
        for r in osm.FileProcessor(file, osm.osm.RELATION):
            if r.tags.get("type") != "route" or r.tags.get("route") not in (
                "hiking",
                "foot",
                "mtb",
                "bicycle",
                "running",
                "horse",
                "ski",
                "snowshoe",
            ):
                continue
            members = [
                (m.ref, m.role)
                for m in r.members
                if m.type == "w"
                and m.role
                not in (
                    "alternative",
                    "excursion",
                    "approach",
                    "link",
                    "connection",
                    "shortcut",
                )
            ]
            if not members:
                continue
            ts = {
                k: v
                for k, v in r.tags
                if k
                in [
                    "name",
                    "ref",
                    "description:it",
                    "from",
                    "to",
                    "network",
                    "ascent",
                    "descent",
                    "duration",
                    "distance",
                    "cai_scale",
                    "sac_scale",
                    "mtb:scale",
                    "operator",
                    "route",
                    "symbol",
                    "osmc:symbol",
                    "ref:REI",
                    "roundtrip",
                    "website",
                    "via",
                    "access",
                    "state",
                ]
            }
            routes[r.id] = [ts, members, pathlib.Path(file).name.split(".")[0]]
            need.update(wid for wid, role in members)
        print(file, len(routes), len(need), flush=True)
    for file in files:
        fp = (
            osm.FileProcessor(file, osm.osm.NODE | osm.osm.WAY)
            .with_locations()
            .with_filter(
                osm.filter.KeyFilter(
                    "amenity",
                    "tourism",
                    "natural",
                    "information",
                    "emergency",
                    "drinking_water",
                    "highway",
                    "route",
                    "railway",
                    "waterway",
                    "man_made",
                    "piste:type",
                )
            )
        )
        for o in fp:
            needway = o.is_way() and o.id in need
            k = kind(o.tags)
            if not (needway or k):
                continue
            if o.is_way():
                coords = [
                    [round(n.lat, 6), round(n.lon, 6)]
                    for n in o.nodes
                    if n.location.valid()
                ]
                if not coords:
                    continue
                if needway and len(coords) >= 2:
                    ways[o.id] = [
                        coords,
                        {
                            k: v
                            for k, v in o.tags
                            if k
                            in [
                                "surface",
                                "highway",
                                "sac_scale",
                                "trail_visibility",
                                "access",
                                "foot",
                                "mtb:scale",
                                "bicycle",
                                "smoothness",
                            ]
                        },
                    ]
                pt = coords[len(coords) // 2]
            else:
                pt = [round(o.location.lat, 6), round(o.location.lon, 6)]
            if k and o.tags.get("access") not in ("private", "no"):
                poi[o.type_str() + str(o.id)] = [
                    k,
                    *pt,
                    o.tags.get("name") or o.tags.get("ref") or "",
                    o.tags.get("ele") or "",
                    o.tags.get("drinking_water") or "",
                ]
        print(file, len(ways), len(poi), flush=True)
    with open("raw.json", "w") as f:
        json.dump([routes, ways, poi], f, ensure_ascii=False, separators=(",", ":"))
    print(
        collections.Counter(v[0]["route"] for v in routes.values()),
        collections.Counter(p[0] for p in poi.values()),
    )


if __name__ == "__main__":
    read(sys.argv[1:])
