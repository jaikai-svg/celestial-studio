"""Build runtime tone-free single-Han-character readings from pypinyin 0.55.0 (MIT)."""
import gzip
import importlib.metadata
import json
from pathlib import Path
from pypinyin.pinyin_dict import pinyin_dict
from pypinyin.contrib.tone_convert import to_normal

distribution = importlib.metadata.distribution("pypinyin")
assert distribution.version == "0.55.0"
root = Path(__file__).resolve().parents[1] / "ai"
readings = {chr(code): sorted(set(to_normal(item) for item in value.split(",")))
            for code,value in pinyin_dict.items()}
raw = json.dumps(readings, ensure_ascii=False, separators=(",",":"), sort_keys=True).encode()
(root / "pinyin_readings.json.gz").write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
license_path = next(p for p in distribution.files if str(p).endswith("licenses/LICENSE.txt"))
(root / "pinyin_LICENSE.txt").write_bytes(distribution.locate_file(license_path).read_bytes())
print(len(readings), (root / "pinyin_readings.json.gz").stat().st_size)
