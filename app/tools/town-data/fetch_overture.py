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


def main(town: str) -> None:
    west, south, east, north = json.loads((HERE / "sources" / f"{town}.json").read_text())["fetchBounds"]
    options = {"anonymous": True, "region": "us-west-2"}
    if os.environ.get("HTTPS_PROXY"):
        options["proxy_options"] = os.environ["HTTPS_PROXY"]
    if os.environ.get("SSL_CERT_FILE"):
        options["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    s3 = fs.S3FileSystem(**options)
    in_town = (
        (pc.field("bbox", "xmin") < east) & (pc.field("bbox", "xmax") > west)
        & (pc.field("bbox", "ymin") < north) & (pc.field("bbox", "ymax") > south)
    )
    out = HERE / ".cache" / town
    out.mkdir(parents=True, exist_ok=True)
    for layer, (theme, columns) in LAYERS.items():
        path = f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={layer}"
        rows = ds.dataset(path, filesystem=s3).to_table(columns=[*columns, "geometry"], filter=in_town).to_pylist()
        features = [
            {"type": "Feature", "geometry": mapping(wkb.loads(r.pop("geometry"))), "properties": r} for r in rows
        ]
        (out / f"{layer}.json").write_text(json.dumps({"type": "FeatureCollection", "features": features}, default=str))
        print(f"{layer}: {len(features)}")


if __name__ == "__main__":
    main(sys.argv[1])
