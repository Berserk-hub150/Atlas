"""Recreate the Atlas trail archive from downloaded Italian OSM France extracts.

Run in a fresh directory that contains e.g. umbria-latest.osm.pbf.
Each source is read locally. Results are saved in packed/.
"""

from pathlib import Path
import subprocess
import sys
import os

regions = """abruzzo basilicata calabria campania emilia_romagna
friuli_venezia_giulia lazio liguria lombardia marche molise piemonte
puglia sardegna sicilia toscana trentino_alto_adige umbria valle_aosta veneto""".split()
here = Path(__file__).resolve().parent
cache = Path("osm-work")
out = Path("packed")
sources = {r: Path(f"{r}-latest.osm.pbf").resolve() for r in regions}
missing = [src.name for src in sources.values() if not src.is_file()]
if missing:
    sys.exit(
        "Missing local extracts from https://download.openstreetmap.fr/extracts/europe/italy/\n"
        + "\n".join(missing)
    )
if out.exists():
    sys.exit("Use a new output directory. packed already exists.")
files = []
groups = [["umbria", "marche"]] + [
    [r] for r in regions if r not in {"umbria", "marche"}
]
for group in groups:
    directory = cache / group[0]
    directory.mkdir(parents=True, exist_ok=True)
    names = []
    for r in group:
        name = f"{r}.osm.pbf"
        dest = directory / name
        if not dest.exists():
            os.link(sources[r], dest)
        elif not dest.samefile(sources[r]):
            sys.exit(f"Unexpected input at {dest}")
        names.append(name)
    subprocess.run(
        [sys.executable, here / "extract.py", *names], cwd=directory, check=True
    )
    files.append(directory / "raw.json")
subprocess.run([sys.executable, here / "pack.py", *files, out], check=True)
