"""Download every Overture Maps place in and around India to local parquet files (about 6 million, 600 MB).

usage: fetch_overture.py OUT_DIR [RELEASE] [xmin,ymin,xmax,ymax]
"""
import os, sys, time
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

out = sys.argv[1]
release = sys.argv[2] if len(sys.argv) > 2 else "2026-12-16.0"
x0, y0, x1, y1 = map(float, (sys.argv[3] if len(sys.argv) > 3 else "68.0,6.4,97.6,37.3").split(","))
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2",
                     proxy_options=os.environ.get("HTTPS_PROXY"),
                     tls_ca_file_path=os.environ.get("SSL_CERT_FILE")) if os.environ.get("HTTPS_PROXY") else fs.S3FileSystem(anonymous=True, region="us-west-2")
def fetch(theme, typ, path, columns=None):
    d = ds.dataset(f"overturemaps-us-west-2/release/{release}/theme={theme}/type={typ}/", filesystem=s3, format="parquet")
    f = ds.field
    flt = (f("bbox","xmin") < x1) & (f("bbox","xmax") > x0) & (f("bbox","ymin") < y1) & (f("bbox","ymax") > y0)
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
