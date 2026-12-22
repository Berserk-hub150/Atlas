"""Build the Atlas route index. Never draw straight lines across member gaps."""

import json, sys, math, pathlib, collections, gzip


def encode(points):
    buf = []
    a = b = 0
    for lat, lon in points:
        u, v = round(lat * 1e6), round(lon * 1e6)
        for d in (u - a, v - b):
            n = -d * 2 - 1 if d < 0 else d * 2
            while n >= 32:
                buf.append(chr(95 + (n & 31)))
                n >>= 5
            buf.append(chr(n + 63))
        a, b = u, v
    return "".join(buf)


def distance(points):
    sy = 111195
    sx = sy * math.cos(math.radians(points[0][0]))
    return sum(
        math.hypot((b[0] - a[0]) * sy, (b[1] - a[1]) * sx)
        for a, b in zip(points, points[1:])
    )


def join(parts):
    out = []
    for p in parts:
        if not out:
            out.append(p[:])
            continue
        prev = out[-1]
        if prev[-1] not in (p[0], p[-1]) and prev[0] in (p[0], p[-1]):
            prev.reverse()
        if prev[-1] == p[-1]:
            p = p[::-1]
        if prev[-1] == p[0]:
            prev.extend(p[1:])
        else:
            out.append(p[:])
    return out


def dump(data, dest):
    dest.write_bytes(
        gzip.compress(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(),
            compresslevel=7,
            mtime=0,
        )
    )


def pack(files, root):
    root.mkdir(exist_ok=True, parents=True)
    relations = {}
    ways = {}
    poi = {}
    for file in files:
        r, w, p = json.load(open(file))
        relations.update(r)
        ways.update(w)
        poi.update(p)
    rows = []
    missing = 0
    for id_, (tags, refs, region) in relations.items():
        if any(str(i) not in ways for i, _ in refs):
            missing += 1
            continue
        if tags.get("state") in (
            "proposed",
            "abandoned",
            "disused",
            "planned",
        ) or tags.get("access") in ("private", "no"):
            continue
        ground = collections.Counter()
        sac = set()
        mtb = set()
        blocked = False
        parts = []
        for i, role in refs:
            pts, wt = ways[str(i)]
            parts.append(pts[::-1] if role == "backward" else pts)
            if wt.get("sac_scale"):
                sac.add(wt["sac_scale"])
            if wt.get("mtb:scale"):
                mtb.add(wt["mtb:scale"])
            if wt.get("access") in ("private", "no") or wt.get(
                "foot"
                if tags["route"] in ("foot", "hiking")
                else "bicycle" if tags["route"] in ("bicycle", "mtb") else "access"
            ) in ("private", "no"):
                blocked = True
            ground[wt.get("surface", "?")] += distance(pts)
        segments = join(parts)
        pts = [p for seg in segments for p in seg]
        length = round(sum(ground.values()))
        if length < 50 or len(pts) < 2:
            continue
        lats, lons = zip(*pts)
        if not (min(lats) > -85 and max(lats) < 85):
            continue
        bbox = [min(lats), min(lons), max(lats), max(lons)]
        row = {
            "id": int(id_),
            "z": region,
            "tags": tags,
            "box": bbox,
            "len": length,
            "parts": [encode(s) for s in segments],
            "start": pts[0],
            "end": pts[-1],
            "ground": {k: round(v) for k, v in ground.most_common()},
        }
        if sac:
            row["sac"] = sorted(sac)
        if mtb:
            row["mtb"] = sorted(mtb)
        if blocked:
            row["restricted"] = True
        rows.append(row)
    print("Skipped incomplete member sets", missing)
    print("Routes", len(rows), collections.Counter(r["tags"]["route"] for r in rows))
    print(
        "Continuous",
        sum(len(r["parts"]) == 1 for r in rows),
        "CAI grade",
        sum("cai_scale" in r["tags"] for r in rows),
    )
    print("POI", len(poi), collections.Counter(p[0] for p in poi.values()))
    dump([[id_] + p for id_, p in poi.items()], root / "poi.bin")
    index = []
    for n in range(0, len(rows), 150):
        group = rows[n : n + 150]
        dump(
            {
                r["id"]: {"parts": r.pop("parts"), "ground": r.pop("ground")}
                for r in group
            },
            root / f"paths-{n//150}.bin",
        )
        for r in group:
            r["chunk"] = n // 150
        index.extend(group)
    dump(index, root / "index.bin")


if __name__ == "__main__":
    pack(sys.argv[1:-1], pathlib.Path(sys.argv[-1]))
