"""Deterministically package only Windows runtime and licensed offline fonts."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import zipfile
from build_editor import build, ROOT

FILES=["Celestial_Studio.html","Start_Celestial.bat","Setup_Celestial_AI.bat","使用說明.txt",
       "ai/align.py","ai/server.py","ai/requirements.txt","ai/bridge.html","ai/phonetic.py",
       "ai/pinyin_readings.json.gz","ai/pinyin_LICENSE.txt","ai/master.py","fonts/manifest.json"]
def package(dest):
    version=json.loads((ROOT/"package.json").read_text())["version"]
    actual=(ROOT/"Celestial_Studio.html").read_bytes()
    if actual!=build():raise ValueError("Editor bundle differs from source")
    if version not in actual.decode("utf-8") or f'EDITOR_VERSION = "{version}"' not in (ROOT/"ai/server.py").read_text():
        raise ValueError("Version mismatch")
    manifest=json.loads((ROOT/"fonts/manifest.json").read_text())
    files=list(FILES)
    if len(manifest)!=10:raise ValueError("Missing font family")
    for x in manifest:
        name=x["id"]
        if not re.fullmatch(r"[a-z-]+",name):raise ValueError("Invalid font id")
        js=f"fonts/{name}.js";license=f"fonts/{name}.OFL.txt"
        content=(ROOT/js).read_text()
        match=re.fullmatch(r'window\.registerCelestialFont\(("[a-z-]+"),\s*("([A-Za-z0-9+/=]+)")\);\s*',content)
        if not match or json.loads(match[1])!=name:raise ValueError("Invalid font wrapper "+name)
        raw=base64.b64decode(match[3],validate=True)
        if x.get("delivery_sha256") and hashlib.sha256(raw).hexdigest()!=x["delivery_sha256"]:raise ValueError("Bad font hash "+name)
        if not x.get("delivery_sha256") and hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()!=x["git_blob_sha"]:raise ValueError("Bad original font "+name)
        if b"SIL OPEN FONT LICENSE" not in (ROOT/license).read_bytes().upper():raise ValueError("Missing font license "+name)
        files += [js,license]
    dest=Path(dest)
    with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for path in files:
            data=(ROOT/path).read_bytes()
            info=zipfile.ZipInfo("Celestial_Studio/"+path,date_time=(2020,1,1,0,0,0))
            info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16
            z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(dest) as z:
        if z.testzip() or len(z.namelist())!=len(files):raise ValueError("Archive CRC or manifest mismatch")
        for path in files:
            if z.read("Celestial_Studio/"+path)!=(ROOT/path).read_bytes():raise ValueError("Archive contents differ")
    if dest.stat().st_size>20*1024*1024:raise ValueError("Release exceeds single 20 MiB delivery target")
    print(f"{dest.name}: {len(files)} files, {dest.stat().st_size} bytes, SHA256 {hashlib.sha256(dest.read_bytes()).hexdigest()}")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--output",required=True);args=p.parse_args();package(args.output)
