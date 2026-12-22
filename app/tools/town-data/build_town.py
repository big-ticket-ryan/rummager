"""Turn a town's sale list and raw map data into the files the app ships with.

    python fetch_overture.py belgium-wi
    python build_town.py belgium-wi

Reads   sources/<town>.json, sources/<list>.csv, .cache/<town>/*.json
Writes  src/data/<town>/{event,map,region,roads,addresses}.json

Every sale is placed from open address data, so nobody's address is sent to a lookup service.
The build stops if an address can't be placed: add an override rather than guessing.
"""
import csv
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

from shapely.geometry import LineString, box, mapping, shape
from shapely import STRtree
from shapely.ops import linemerge, substring, unary_union

HERE = Path(__file__).parent
APP = HERE.parent.parent

SUFFIXES = {
    "STREET": "ST", "DRIVE": "DR", "AVENUE": "AVE", "LANE": "LN", "COURT": "CT", "CIRCLE": "CIR", "ROAD": "RD",
    "NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W", "CO": "COUNTY", "HIGHWAY": "HWY",
}
# Typical driving speeds in mph. Used for rough drive times only.
SPEED = {"primary": 45, "secondary": 45, "tertiary": 35, "unclassified": 30, "residential": 22, "trunk": 50}


def street_key(street: str) -> str:
    words = re.sub(r"[.]", "", street.upper()).replace("-", " ").split()
    key = " ".join(SUFFIXES.get(w, w) for w in words)
    return re.sub(r"\bCOUNTY (RD|HWY)\b", "COUNTY HWY", key)


def street_label(street: str) -> str:
    """Shorten a street name the way people write it: South Royal Avenue is S Royal Ave, East Lane is East Ln."""
    words = street.split()
    for i, word in enumerate(words):
        short = SUFFIXES.get(word.upper())
        if not short or word.upper() == "CO":
            continue
        direction = word.upper() in ("NORTH", "SOUTH", "EAST", "WEST")
        if not direction or (i == 0 and len(words) > 2):
            words[i] = short.capitalize()
    return " ".join(words)


def geohash(lng: float, lat: float, length: int = 9) -> str:
    alphabet = "0123456789bcdefghjkmnpqrstuvwxyz"
    lo, hi = [-180.0, -90.0], [180.0, 90.0]
    out, bits, value, axis = "", 0, 0, 0
    while len(out) < length:
        mid = (lo[axis] + hi[axis]) / 2
        above = (lng, lat)[axis] >= mid
        value = value * 2 + above
        (lo if above else hi)[axis] = mid
        axis, bits = 1 - axis, bits + 1
        if bits == 5:
            out, bits, value = out + alphabet[value], 0, 0
    return out


def split_items(text: str) -> list[str]:
    """Split a flyer description into items, leaving commas inside parentheses alone."""
    text = re.sub(r"\*?\s*Open\b[^,]*(,\s*Sat 8-\?)?.*$", "", text)
    parts, depth, current = [], 0, ""
    for ch in text:
        depth += (ch == "(") - (ch == ")")
        if ch == "," and depth == 0:
            parts.append(current)
            current = ""
        else:
            current += ch
    parts.append(current)
    cleaned = (re.sub(r"\s+", " ", p).strip(" .") for p in parts)
    return [p[0].upper() + p[1:] for p in cleaned if p]


def rounded(geometry, digits=5):
    def walk(c):
        return [walk(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], digits), round(c[1], digits)]
    g = mapping(geometry)
    return {"type": g["type"], "coordinates": walk(g["coordinates"])}


def build_addresses(town, cache):
    """Every address with the town's zip code, so sellers can pick theirs without a lookup service."""
    streets = defaultdict(dict)
    for f in cache("address"):
        p, (lng, lat) = f["properties"], f["geometry"]["coordinates"]
        if not (p["street"] and p["number"] and (p["postcode"] or "").startswith(town["zip"])):
            continue
        name = street_label(p["street"])
        streets[name].setdefault(p["number"], [round(lng, 5), round(lat, 5)])
    return {name: [[n, *at] for n, at in sorted(houses.items())] for name, houses in sorted(streets.items())}


def build_event(town, cache):
    points = defaultdict(list)
    for f in cache("address"):
        p = f["properties"]
        if p["street"] and (p["postcode"] or "").startswith(town["zip"]):
            points[(p["number"], street_key(p["street"]))].append(f["geometry"]["coordinates"])

    def lookup(address):
        number, street = address.split(" ", 1)
        street = town["streetAliases"].get(street, street)
        found = points.get((number, street_key(street)))
        return found[0] if found else None

    event, sales, missing = town["event"], [], []
    with open(HERE / "sources" / event["list"], newline="") as f:
        for row in csv.DictReader(f):
            address = row["address"]
            fix = town["overrides"].get(address, {})
            at = fix.get("lngLat") or lookup(fix.get("lookup", address))
            if not at:
                missing.append(address)
                continue
            lng, lat = round(at[0], 6), round(at[1], 6)
            description = fix.get("description", row["description"])
            sales.append({
                "id": f"{event['id']}-" + re.sub(r"[^a-z0-9]+", "-", address.lower()).strip("-"),
                "eventId": event["id"],
                "townId": town["id"],
                "source": "village-list",
                "kind": fix.get("kind", "sale"),
                "name": fix.get("name"),
                "address": address,
                "area": row["area"],
                "lat": lat,
                "lng": lng,
                "geohash": geohash(lng, lat),
                "pinAccuracy": fix.get("accuracy", "address"),
                "items": split_items(description),
                "days": fix.get("days", []),
            })
    if missing:
        sys.exit(f"Can't place these addresses, add an override: {missing}")
    if len({s["id"] for s in sales}) != len(sales):
        sys.exit("Two sales share an address; give one an override.")
    info = {k: town[k] for k in ("id", "name", "state", "timeZone", "center")}
    return {"town": info, "event": {**{k: v for k, v in event.items() if k != "list"}, "townId": town["id"]}, "sales": sales}


def build_map(town, cache, sales):
    frame = box(*town["fetchBounds"])
    near = unary_union([shape({"type": "Point", "coordinates": [s["lng"], s["lat"]]}).buffer(0.006) for s in sales])
    # Every house in town, so any seller can see theirs when they check their pin.
    houses = STRtree([shape(f["geometry"]) for f in cache("address") if (f["properties"]["postcode"] or "").startswith(town["zip"])])
    out = []

    def add(kind, geometry, tolerance, **props):
        g = geometry.intersection(frame).simplify(tolerance)
        if not g.is_empty:
            out.append({"type": "Feature", "properties": {"kind": kind, **props}, "geometry": rounded(g)})

    for f in cache("water"):
        g, sub = shape(f["geometry"]), f["properties"]["subtype"]
        if g.geom_type.endswith("Polygon"):
            add("water", g, 0.00003)
        elif sub in ("river", "stream"):
            add("stream", g, 0.00003)
    green = {"park", "recreation", "cemetery", "campground", "horticulture"}
    for f in cache("land_use"):
        g, p = shape(f["geometry"]), f["properties"]
        if g.geom_type.endswith("Polygon"):
            if p["subtype"] in green:
                add("park", g, 0.00003)
            elif p["subtype"] == "residential":
                add("town", g, 0.00003)
    for f in cache("land"):
        g, p = shape(f["geometry"]), f["properties"]
        if p["subtype"] == "forest" and g.geom_type.endswith("Polygon"):
            add("wood", g, 0.00005)
    for f in cache("building"):
        g = shape(f["geometry"])
        if g.intersects(near) or len(houses.query(g, predicate="dwithin", distance=0.0007)):
            add("building", g, 0.00001)
    rank = {"motorway": "highway", "primary": "main", "secondary": "main", "tertiary": "main", "trunk": "main"}
    lines = defaultdict(list)
    for f in cache("segment"):
        p = f["properties"]
        if p["subtype"] == "rail":
            add("rail", shape(f["geometry"]), 0.00002)
        elif p["class"] in SPEED or p["class"] == "motorway":
            name = (p["names"] or {}).get("primary") or ""
            lines[(rank.get(p["class"], "street"), name)].append(shape(f["geometry"]))
    for (road, name), parts in lines.items():
        g = linemerge(parts) if len(parts) > 1 else parts[0]
        add("road", g, 0.00001, road=road, name=name)
    return {"type": "FeatureCollection", "features": out}


def build_region(town, cache):
    """Main roads, big water and place names around the town. The town's own map covers the middle, so that is left out."""
    outside = box(*town["regionBounds"]).difference(box(*town["fetchBounds"]))
    out = []

    def add(kind, geometry, tolerance, **props):
        g = geometry.intersection(outside).simplify(tolerance)
        if not g.is_empty:
            out.append({"type": "Feature", "properties": {"kind": kind, **props}, "geometry": rounded(g, 4)})

    for f in cache("region_water"):
        g = shape(f["geometry"])
        if g.geom_type.endswith("Polygon") and g.area > 0.0001:
            add("water", g, 0.0004)
    lines = defaultdict(list)
    for f in cache("region_segment"):
        lines[{"motorway": "highway", "secondary": "minor"}.get(f["properties"]["class"], "main")].append(shape(f["geometry"]))
    for road, parts in lines.items():
        # Ramps and median crossings are too short to see at this scale.
        joined = linemerge(unary_union(parts))
        add("road", unary_union([g for g in getattr(joined, "geoms", [joined]) if g.length > 0.002]), 0.0005, road=road)
    named = set()
    for f in cache("region_division"):
        p = f["properties"]
        name, people = p["names"]["primary"], p["population"] or 0
        if p["class"] in ("city", "town", "village") and people > 1000 and " of " not in name and name not in named:
            named.add(name)
            size = "big" if people > 40_000 else "small"
            add("place", shape(f["geometry"]), 0, name=name, size=size, rank=-people)
    return {"type": "FeatureCollection", "features": out}


def build_roads(town, cache):
    """Drivable road network: nodes are junctions, edges carry their shape so routes can be drawn."""
    frame = box(*town["roadBounds"])
    m_lat = 111_320
    m_lng = m_lat * math.cos(math.radians(town["center"][1]))
    index, nodes, edges = {}, [], []

    def node(cid, at):
        if cid not in index:
            index[cid] = len(nodes)
            nodes.append([round(at[0], 6), round(at[1], 6)])
        return index[cid]

    for f in cache("segment"):
        p = f["properties"]
        if p["subtype"] != "road" or p["class"] not in SPEED:
            continue
        line = shape(f["geometry"])
        if not line.intersects(frame):
            continue
        metric = LineString([(x * m_lng, y * m_lat) for x, y in line.coords])
        stops = sorted(p["connectors"], key=lambda c: c["at"])
        for a, b in zip(stops, stops[1:]):
            piece = substring(metric, a["at"], b["at"], normalized=True)
            if piece.length < 0.5:
                index.setdefault(b["connector_id"], node(a["connector_id"], line.coords[0]))
                continue
            shape_ll = [(x / m_lng, y / m_lat) for x, y in piece.simplify(1).coords]
            i, j = node(a["connector_id"], shape_ll[0]), node(b["connector_id"], shape_ll[-1])
            middle = [round(v, 6) for pt in shape_ll[1:-1] for v in pt]
            edges.append([i, j, round(piece.length, 1), SPEED[p["class"]], middle])

    # Keep only the part of the network everything can reach.
    links = defaultdict(set)
    for i, j, *_ in edges:
        links[i].add(j), links[j].add(i)
    seen, best = set(), set()
    for start in list(links):
        if start in seen:
            continue
        group, todo = {start}, [start]
        while todo:
            for n in links[todo.pop()] - group:
                group.add(n), todo.append(n)
        seen |= group
        best = max(best, group, key=len)
    renumber = {old: new for new, old in enumerate(sorted(best))}
    return {
        "nodes": [nodes[i] for i in sorted(best)],
        "edges": [[renumber[e[0]], renumber[e[1]], *e[2:]] for e in edges if e[0] in best],
    }


def main(town_id):
    town = json.loads((HERE / "sources" / f"{town_id}.json").read_text())

    def cache(layer):
        return json.loads((HERE / ".cache" / town_id / f"{layer}.json").read_text())["features"]

    out = APP / "src" / "data" / town_id
    out.mkdir(parents=True, exist_ok=True)
    event = build_event(town, cache)
    (out / "event.json").write_text(json.dumps(event, indent=1, ensure_ascii=False) + "\n")
    addresses = build_addresses(town, cache)
    (out / "addresses.json").write_text(json.dumps(addresses, separators=(",", ":"), ensure_ascii=False) + "\n")
    for name, data in (("map", build_map(town, cache, event["sales"])), ("region", build_region(town, cache)), ("roads", build_roads(town, cache))):
        path = out / f"{name}.json"
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n")
        print(name, path.stat().st_size // 1024, "KB", len(data.get("features", data.get("edges"))))
    print("sales", len(event["sales"]))


if __name__ == "__main__":
    main(sys.argv[1])
