"""Download the open map data for one town from Overture Maps (free, no key).

    python fetch_overture.py belgium-wi

Writes raw GeoJSON to .cache/<town>/ (not committed). build_town.py turns that into the
small files the app ships with. Behind a proxy, HTTPS_PROXY and SSL_CERT_FILE are used if set.
"""
import json
import os
import sys
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
from shapely import wkb
from shapely.geometry import mapping

HERE = Path(__file__).parent
RELEASE = "2026-12-16.0"  # Overture keeps about two releases online; bump this if it 404s.
LAYERS = {
    "address": ("addresses", ["street", "number", "postcode", "postal_city"]),
    "segment": ("transportation", ["subtype", "class", "names", "routes", "connectors"]),
    "water": ("base", ["subtype", "class", "names"]),
    "land_use": ("base", ["subtype", "class", "names"]),
    "land": ("base", ["subtype", "class"]),
    "building": ("buildings", []),
}

# Main roads, big water and place names for the area around the town, for shoppers who aren't there yet.
REGION = {
    "segment": ("transportation", ["class"], ("class", ["motorway", "trunk", "primary", "secondary"])),
    "water": ("base", ["subtype"], ("subtype", ["lake", "ocean"])),
    "division": ("divisions", ["names", "class", "population"], ("subtype", ["locality"])),
}


def main(town: str) -> None:
    source = json.loads((HERE / "sources" / f"{town}.json").read_text())
    options = {"anonymous": True, "region": "us-west-2"}
    if os.environ.get("HTTPS_PROXY"):
        options["proxy_options"] = os.environ["HTTPS_PROXY"]
    if os.environ.get("SSL_CERT_FILE"):
        options["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    s3 = fs.S3FileSystem(**options)
    out = HERE / ".cache" / town
    out.mkdir(parents=True, exist_ok=True)
    jobs = [(layer, layer, source["fetchBounds"], theme, columns, None) for layer, (theme, columns) in LAYERS.items()]
    jobs += [(f"region_{layer}", layer, source["regionBounds"], *REGION[layer]) for layer in REGION]
    for name, layer, (west, south, east, north), theme, columns, only in jobs:
        wanted = (
            (pc.field("bbox", "xmin") < east) & (pc.field("bbox", "xmax") > west)
            & (pc.field("bbox", "ymin") < north) & (pc.field("bbox", "ymax") > south)
        )
        if only:
            wanted &= pc.field(only[0]).isin(only[1])
        path = f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={layer}"
        rows = ds.dataset(path, filesystem=s3).to_table(columns=[*columns, "geometry"], filter=wanted).to_pylist()
        features = [
            {"type": "Feature", "geometry": mapping(wkb.loads(r.pop("geometry"))), "properties": r} for r in rows
        ]
        (out / f"{name}.json").write_text(json.dumps({"type": "FeatureCollection", "features": features}, default=str))
        print(f"{name}: {len(features)}")


if __name__ == "__main__":
    main(sys.argv[1])
