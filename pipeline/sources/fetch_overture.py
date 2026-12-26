"""Download every Overture Maps place and boundary in and around one country to local parquet files (up to 1 GB).

usage: fetch_overture.py in|de|nz OUT_DIR [RELEASE]
"""
import functools, operator, os, sys, time
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

BOXES = {                                # west, south, east, north
    "in": [(68.0, 6.4, 97.6, 37.3)],
    "de": [(5.8, 47.2, 15.1, 55.1)],
    "nz": [(166.0, -47.6, 179.0, -34.0), (-177.2, -44.7, -175.8, -43.4)],      # the second is the Chatham Islands
}
country, out = sys.argv[1:3]
release = sys.argv[3] if len(sys.argv) > 3 else "2026-12-16.0"
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2",
                     proxy_options=os.environ.get("HTTPS_PROXY"),
                     tls_ca_file_path=os.environ.get("SSL_CERT_FILE")) if os.environ.get("HTTPS_PROXY") else fs.S3FileSystem(anonymous=True, region="us-west-2")
def fetch(theme, typ, path, columns=None):
    d = ds.dataset(f"overturemaps-us-west-2/release/{release}/theme={theme}/type={typ}/", filesystem=s3, format="parquet")
    f = ds.field
    flt = functools.reduce(operator.or_, [(f("bbox","xmin") < x1) & (f("bbox","xmax") > x0) & (f("bbox","ymin") < y1) & (f("bbox","ymax") > y0) for x0, y0, x1, y1 in BOXES[country]])
    t, n, w = time.time(), 0, None
    for b in d.scanner(filter=flt, columns=columns, batch_size=65536).to_batches():      # streamed, so memory stays small
        w = w or pq.ParquetWriter(path, b.schema)
        if b.num_rows: w.write_batch(b); n += b.num_rows
    w.close(); print(typ, n, round(time.time()-t), "s")
os.makedirs(out, exist_ok=True)
fetch("places", "place", f"{out}/places.parquet",
      ["id", "names", "bbox", "taxonomy", "confidence", "operating_status", "phones", "addresses", "websites"])
fetch("divisions", "division_area", f"{out}/areas.parquet")
fetch("divisions", "division", f"{out}/divisions.parquet")
