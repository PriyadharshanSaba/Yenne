"""Collects everything again, for every country, and updates the project if the result looks right.

usage: python3 -m pipeline.refresh [--no-download] [--accept-losses]

--no-download     build from what raw/ and osm/ already hold
--accept-losses   go ahead although a region lost many stores. Only after reading the report

It works in a temporary copy, so a failed run leaves the project as it was. It never commits or pushes.
Every change is listed in reports/<date>.csv. Exit code: 0 updated, 1 stopped.
"""
import argparse, collections, datetime, os, pathlib, re, shutil, subprocess, sys, tempfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pipeline.changes import compare, suspicious_losses, write_csv
from pipeline.database import Database
from pipeline.sources import official_lists

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OSM, REPORTS = ROOT / "raw", ROOT / "osm", ROOT / "reports"
OFFICIAL = RAW / "official"
GEOFABRIK = {"in": "https://download.geofabrik.de/asia/india-latest.osm.pbf",
             "de": "https://download.geofabrik.de/europe/germany-latest.osm.pbf",
             "nz": "https://download.geofabrik.de/australia-oceania/new-zealand-latest.osm.pbf"}
OVERTURE = "https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/"
GENERATED = ("data/yenne.sqlite", "data/official-shops.json", "data/nearby-india.json", "docs/data")
SOURCES = "DATA-SOURCES.md"


class Stopped(Exception): pass


def say(text): print(f"{datetime.datetime.now():%H:%M} {text}", flush=True)

def run(*command, cwd=ROOT):
    if subprocess.run([str(c) for c in command], cwd=cwd).returncode: raise Stopped(f"failed: {' '.join(map(str, command))}")

def check_tools():
    missing = [t for t in ("osmium", "node", "npm", "curl") if not shutil.which(t)]
    if missing: raise Stopped(f"not installed: {', '.join(missing)}. See Data in README.md")
    if not (ROOT / "node_modules/opening_hours").exists(): raise Stopped("run npm install first")


# ---- collecting ------------------------------------------------------------
def latest_overture_release():
    with urllib.request.urlopen(OVERTURE, timeout=60) as answer: releases = re.findall(r"<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>", answer.read().decode())
    if not releases: raise Stopped("Overture lists no releases")
    return max(releases, key=lambda r: [int(n) for n in re.split(r"[-.]", r)])

def download_overture(country, release):
    folder, fresh = RAW / country, RAW / f"{country}.new"
    if overture_release(country) == release: say(f"{country}: already have Overture {release}"); return
    say(f"{country}: Overture {release}")
    shutil.rmtree(fresh, ignore_errors=True)
    run(sys.executable, "pipeline/sources/fetch_overture.py", country, fresh, release)
    (fresh / "release.txt").write_text(release)
    shutil.rmtree(folder, ignore_errors=True)
    fresh.rename(folder)

def overture_release(country):
    marker = RAW / country / "release.txt"
    return marker.read_text().strip() if marker.exists() else "unknown"

def download_osm(country):
    """The extract keeps the date of the file it came from, so the next run can ask only for a newer one."""
    extract, download, fresh = OSM / f"{country}.geojsonseq", OSM / f"{country}-download.osm.pbf", OSM / f"{country}.new.geojsonseq"
    OSM.mkdir(exist_ok=True); download.unlink(missing_ok=True)
    say(f"{country}: OpenStreetMap")
    newer_only = ("-z", extract) if extract.exists() else ()
    run("curl", "-fL", "--retry", "5", "--retry-delay", "30", "-sS", "-R", *newer_only, "-o", download, GEOFABRIK[country])
    if not download.exists() or not download.stat().st_size: say(f"{country}: nothing newer"); download.unlink(missing_ok=True); return
    run("sh", "pipeline/sources/extract_osm.sh", download, country, fresh)
    date = download.stat().st_mtime
    os.utime(fresh, (date, date))
    fresh.replace(extract); download.unlink()

def download_official():
    """These sites fail more often than the rest, and last time's lists are still good. So a failure here is told, not fatal."""
    fresh = RAW / "official.new"
    shutil.rmtree(fresh, ignore_errors=True)
    try: official_lists.fetch(fresh)
    except (OSError, ValueError, KeyError) as error: say(f"Government lists kept as they were: {error}"); return
    shutil.rmtree(OFFICIAL, ignore_errors=True)
    fresh.rename(OFFICIAL)

def download_all():
    release = latest_overture_release()
    for country in GEOFABRIK: download_overture(country, release); download_osm(country)
    download_official()


# ---- building and checking ---------------------------------------------------
def copy_project(staging):
    for name in ("data", "docs", "pipeline", "scripts", "test"): shutil.copytree(ROOT / name, staging / name, ignore=shutil.ignore_patterns("__pycache__"))
    for file in ROOT.glob("*.*"):
        if file.is_file(): shutil.copy2(file, staging)
    (staging / "node_modules").symlink_to(ROOT / "node_modules")

def build(staging):
    if OFFICIAL.exists(): run(sys.executable, "-m", "pipeline.india.build_official", RAW / "in", *(OFFICIAL / name for name in official_lists.FILES), cwd=staging)
    run(sys.executable, "-m", "pipeline.india.mine_nearby", RAW / "in", "data/nearby-india.json", cwd=staging)
    run(sys.executable, "-m", "pipeline.build", RAW, OSM, cwd=staging)

def test(staging):
    say("Testing")
    suites = [subprocess.Popen(command, cwd=staging, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
              for command in (["npm", "test", "--silent"], [sys.executable, "-m", "unittest", "discover", "test"])]
    with ThreadPoolExecutor() as pool: outputs = list(pool.map(lambda suite: suite.communicate()[0], suites))
    failures = [output for suite, output in zip(suites, outputs) if suite.returncode]
    if failures: raise Stopped("tests failed, so nothing was changed\n" + "\n".join(failures))

def stores_in(root): return [s for country in Database(str(root / "data/yenne.sqlite")).load() for s in country.stores]

def report(old, new):
    changes = compare(old, new)
    REPORTS.mkdir(exist_ok=True)
    path = REPORTS / f"{datetime.date.today()}.csv"
    write_csv(changes, path)
    counts = collections.Counter((c.store.country, c.kind) for c in changes)
    for country in GEOFABRIK:
        stores = sum(s.country == country for s in new)
        say(f"{country}: {stores} stores, " + ", ".join(f"{counts[country, kind]} {kind}" for kind in ("opened", "closed", "moved", "renamed", "hours")))
    say(f"Every change: {path}")

def check_losses(old, new, accepted):
    losses = suspicious_losses(old, new)
    for (region, before, after) in losses: say(f"{region} went from {before} stores to {after}")
    if losses and not accepted: raise Stopped("A source looks broken, so nothing was changed. If the report is right, run again with --no-download --accept-losses")


# ---- taking it over ------------------------------------------------------------
def file_date(path): return datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.timezone.utc).date()

def collected_line():
    osm = ", ".join(f"{country} {file_date(OSM / f'{country}.geojsonseq')}" for country in GEOFABRIK)
    overture = ", ".join(sorted({overture_release(country) for country in GEOFABRIK}))
    lists = f"of {file_date(OFFICIAL / official_lists.FILES[0])}" if OFFICIAL.exists() else "as they were before"
    return f"Last collected on **{datetime.date.today()}**: OpenStreetMap files of {osm}; Overture release {overture}; government lists {lists}."

def with_collected_line(text, line):
    text, replaced = re.subn(r"^Last collected on .*$", lambda _: line, text, flags=re.M)
    if replaced != 1: raise Stopped(f"{SOURCES} needs exactly one line that starts with 'Last collected on'")
    return text

def take_over(staging, sources):
    for name in GENERATED:
        source, target = staging / name, ROOT / name
        if source.is_dir(): shutil.rmtree(target); shutil.copytree(source, target)
        else: shutil.copy2(source, target)
    (ROOT / SOURCES).write_text(sources)


def refresh(download=True, accept_losses=False):
    check_tools()
    if download: download_all()
    sources = with_collected_line((ROOT / SOURCES).read_text(), collected_line())
    with tempfile.TemporaryDirectory(prefix="yenne-") as folder:
        staging = pathlib.Path(folder)
        copy_project(staging)
        build(staging)
        old, new = stores_in(ROOT), stores_in(staging)
        report(old, new)
        check_losses(old, new, accept_losses)
        test(staging)
        take_over(staging, sources)
    say("Updated. Look at the report, then commit and push to go live.")


if __name__ == "__main__":
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("--no-download", action="store_true"); options.add_argument("--accept-losses", action="store_true")
    chosen = options.parse_args()
    try: refresh(not chosen.no_download, chosen.accept_losses)
    except (Stopped, OSError) as error: say(f"STOPPED: {error}"); sys.exit(1)
