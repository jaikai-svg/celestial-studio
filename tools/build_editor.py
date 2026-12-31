"""Generate the offline classic-script HTML from ordered first-party source modules.
No CDN, bundler runtime, or project format changes. Use --check in CI.
"""
import argparse
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/"src"
MODULES=("00-render-audio.js","10-project-io.js","20-output.js","30-timeline-history.js",
         "40-visualizers.js","50-workspace-drafts.js","60-lyric-review.js","70-ai-alignment.js",
         "80-song-workflow.js","90-bootstrap.js")

def build():
    editor="".join((SRC/"editor"/name).read_text(encoding="utf-8") for name in MODULES)
    text=(SRC/"shell.html").read_text(encoding="utf-8")
    replacements={"@@EDITOR_SCRIPT@@":editor,
                  "@@mp4MuxerSource@@":(SRC/"vendor"/"mp4-muxer.js").read_text(encoding="utf-8"),
                  "@@webmMuxerSource@@":(SRC/"vendor"/"webm-muxer.js").read_text(encoding="utf-8")}
    for token,value in replacements.items():
        if text.count(token)!=1:raise ValueError("Invalid template marker: "+token)
        text=text.replace(token,value)
    return text.encode("utf-8")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--check",action="store_true");args=p.parse_args()
    dest=ROOT/"Celestial_Studio.html";data=build()
    if args.check:
        if dest.read_bytes()!=data:raise SystemExit("Generated HTML differs. Run python tools/build_editor.py")
        print("Offline editor bundle is reproducible.")
    else:dest.write_bytes(data)
