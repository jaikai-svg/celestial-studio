"""Rebuild offline source font assets from original upstream font binaries.

Verified original upstream bytes; large font assets use WOFF2 container compression.
No subsetting or outline/metadata changes. Long Cang drops the obsolete DSIG table.
Builder dependencies: fonttools==4.61.1, brotli==1.2.1.
Only run this once when building from source. Release ZIP includes the assets.
"""
import base64
import concurrent.futures
import hashlib
import json
import io
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parent

def verified_download(url, expected):
    request = urllib.request.Request(url, headers={"User-Agent": "Celestial Studio font build"})
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read(40 * 1024 * 1024 + 1)
    if len(data) > 40 * 1024 * 1024:
        raise ValueError("Font exceeds build limit")
    digest = hashlib.sha1(f"blob {len(data)}\0".encode()+data).hexdigest()
    if digest != expected:
        raise ValueError(f"Upstream bytes changed: {url}")
    return data

def build(entry):
    data = verified_download(entry["source"], entry["git_blob_sha"])
    license_data = verified_download(entry["license"], entry["license_git_blob_sha"])
    if b"SIL OPEN FONT LICENSE" not in license_data.upper():
        raise ValueError("Expected OFL text")
    ident = entry["id"]
    if entry.get("delivery_format") == "woff2":
        from fontTools.ttLib import TTFont
        font = TTFont(io.BytesIO(data), recalcTimestamp=False)
        font.flavor = "woff2"
        out = io.BytesIO()
        font.save(out)
        data = out.getvalue()
    if entry.get("delivery_sha256") and hashlib.sha256(data).hexdigest() != entry["delivery_sha256"]:
        raise ValueError(f"Delivery bytes differ: {ident}; use pinned fontTools/Brotli versions")
    payload = "window.registerCelestialFont("+json.dumps(ident)+", "+json.dumps(base64.b64encode(data).decode())+");\n"
    (ROOT/(ident+".js")).write_text(payload,encoding="utf-8")
    (ROOT/(ident+".OFL.txt")).write_bytes(license_data)
    return ident

if __name__ == "__main__":
    manifest = json.loads((ROOT/"manifest.json").read_text(encoding="utf-8"))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for name in pool.map(build, manifest):
            print("Verified", name)
