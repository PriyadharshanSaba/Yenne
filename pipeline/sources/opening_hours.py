"""Reads OpenStreetMap opening_hours texts, with the library that OpenStreetMap's own tools use."""
import json, os, subprocess
from pipeline.entities import Basis, OpeningHours


def parse_all(texts):
    """{text: OpeningHours}, without the ones that no plain week can express."""
    texts = sorted({t for t in texts if t})
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "opening_hours.mjs")
    weeks = json.loads(subprocess.run(["node", script, "run"], input=json.dumps(texts), capture_output=True, text=True, check=True, env={**os.environ, "TZ": "UTC"}).stdout)
    return {t: OpeningHours(w, Basis.LISTED) for t, w in zip(texts, weeks) if w}
