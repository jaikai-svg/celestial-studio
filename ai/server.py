"""Optional local editor server. Fixed loopback origin; no external requests during alignment."""
import atexit
import base64
import binascii
import io
import json
import math
import sys
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, quote

import align
import master

ROOT = Path(__file__).resolve().parent.parent
HOST, PORT = "127.0.0.1", 8765
EDITOR_VERSION = "1.6.0"
MAX_BODY = 90 * 1024 * 1024
LOCK = threading.Lock()
JOB = {"stage": "idle", "progress": 0}
CANCEL = threading.Event()
MASTER_LOCK = threading.Lock()
MASTER = None

def clear_master():
    global MASTER
    if MASTER is not None:
        MASTER.close()
        MASTER = None

atexit.register(clear_master)

def master_reaper(stop):
    while not stop.wait(60):
        with MASTER_LOCK:
            if MASTER and time.monotonic()-MASTER.last>(1800 if MASTER.complete else 180):
                clear_master()

def engine_check():
    """Check the installed model and actual dependency imports before opening a browser."""
    if not align.model_ready():
        return "AI model is missing or incomplete. Run local AI setup."
    try:
        import numpy
        from faster_whisper import WhisperModel
        from faster_whisper.audio import decode_audio
        from opencc import OpenCC
        OpenCC("t2s")
        from phonetic import readings
        readings()
    except Exception as e:
        return f"AI dependency check failed ({type(e).__name__}). Run local AI setup."
    return None

def update(**kwargs):
    with LOCK:
        JOB.update(kwargs)

def worker(payload, cancel):
    try:
        import numpy as np
        from faster_whisper.audio import decode_audio
        raw = base64.b64decode(payload["audio"], validate=True)
        pcm = decode_audio(io.BytesIO(raw), sampling_rate=16000)
        offset = round(payload["offset"]*16000)
        end = min(len(pcm), offset+round(payload["length"]*16000))
        if offset >= end:
            raise ValueError("Audio clip is empty.")
        pcm = np.ascontiguousarray(pcm[offset:end])
        if cancel.is_set():
            raise InterruptedError()
        result = align.analyze_pcm(pcm, len(pcm)/16000, payload["lines"],
                                   lambda stage, percent: update(stage=stage, progress=percent),
                                   cancel)
        if cancel.is_set():
            raise InterruptedError()
        update(stage="done", progress=100, results=result)
    except InterruptedError:
        update(stage="cancelled", progress=0)
    except (ValueError, binascii.Error) as e:
        update(stage="error", error="Invalid audio or lyrics: "+str(e)[:180])
    except Exception as e:
        # No payload, file contents, or recognized text in console logs.
        update(stage="error", error="AI could not complete ("+type(e).__name__+"). Check model installation or audio format.")

def validate_payload(p):
    if not isinstance(p, dict):
        raise ValueError("Expected object.")
    lines = p.get("lines")
    raw = p.get("audio")
    offset, length = p.get("offset"), p.get("length")
    if (not isinstance(lines, list) or not 1 <= len(lines) <= 300 or
        not all(isinstance(line, str) and 0 < len(line) <= 500 for line in lines) or
        sum(map(len, lines)) > align.MAX_LYRICS):
        raise ValueError("Lyrics exceed 300 lines / 2500 characters.")
    if not isinstance(raw, str) or not raw or len(raw) > MAX_BODY:
        raise ValueError("Audio exceeds the size limit.")
    if not all(type(v) in (int,float) and math.isfinite(v) for v in (offset,length)):
        raise ValueError("Invalid clip bounds.")
    if offset < 0 or not .2 <= length <= align.MAX_SECONDS or offset+length > 3600:
        raise ValueError("Clip must be 0.2–600 seconds.")

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass
    def local(self):
        return self.headers.get("Host") == f"{HOST}:{PORT}"
    def trusted_api(self, post=False):
        return (self.local() and self.headers.get("X-Celestial") == "1"
                and (not post or self.headers.get("Origin") == f"http://{HOST}:{PORT}"))
    def send_bytes(self, code, content, mime):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(content)
    def reply(self, code, data):
        self.send_bytes(code, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")
    def do_GET(self):
        path = urlsplit(self.path).path
        if not self.local():
            return self.reply(403, {"error":"Local only."})
        if path in ("/", "/Celestial_Studio.html"):
            return self.send_bytes(200, (ROOT/"Celestial_Studio.html").read_bytes(), "text/html; charset=utf-8")
        if path == "/bridge":
            return self.send_bytes(200, (ROOT/"ai"/"bridge.html").read_bytes(), "text/html; charset=utf-8")
        # Explicit public static font-pack assets only. No arbitrary filesystem paths.
        if path in {"/fonts/"+name+".js" for name in ("ink","hand","serif","sans","brush-en","future","poster","pop","cinzel","hand-en")}:
            font = ROOT / path.lstrip("/")
            if not font.is_file():
                return self.reply(404, {"error":"Local font pack missing."})
            return self.send_bytes(200, font.read_bytes(), "text/javascript; charset=utf-8")
        if path == "/api/master/file":
            return self.master_file()
        if not self.trusted_api():
            return self.reply(403, {"error":"Local editor only."})
        if path == "/api/status":
            return self.reply(200, {"ready":align.model_ready(), "engine":"whisper-small", "version":1, "alignmentRevision":4, "editorVersion":EDITOR_VERSION, "masterReady":master.available(), "masterFreeBytes":master.temp_free()})
        if path == "/api/job":
            requested = parse_qs(urlsplit(self.path).query).get("id", [""])[0]
            with LOCK:
                snapshot = dict(JOB)
            if not requested or requested != snapshot.get("id"):
                return self.reply(404, {"error":"AI job expired. Run alignment again."})
            return self.reply(200, snapshot)
        return self.reply(404, {"error":"Route not found."})
    def do_POST(self):
        global CANCEL
        if not self.trusted_api(post=True):
            return self.reply(403, {"error":"Local editor only."})
        path = urlsplit(self.path).path
        if path.startswith("/api/master/"):
            return self.master_post(path)
        if path == "/api/cancel":
            requested = parse_qs(urlsplit(self.path).query).get("id", [""])[0]
            with LOCK:
                if not requested or requested != JOB.get("id"):
                    return self.reply(404, {"error":"Job is no longer active."})
                CANCEL.set()
            return self.reply(200, {"ok":True})
        if path != "/api/align":
            return self.reply(404, {"error":"Route not found."})
        if not align.model_ready():
            return self.reply(503, {"error":"Model missing. Run Setup_Celestial_AI.bat."})
        try:
            length = int(self.headers.get("Content-Length","0"))
            if not 0 < length <= MAX_BODY or self.headers.get("Content-Type") != "application/json":
                raise ValueError("Invalid request body.")
            payload = json.loads(self.rfile.read(length))
            validate_payload(payload)
        except (ValueError, TypeError) as e:
            return self.reply(400, {"error":str(e)[:180]})
        with LOCK:
            if JOB["stage"] in ("loading","recognizing","matching","queued"):
                return self.reply(409, {"error":"Another alignment is running."})
            CANCEL = threading.Event()
            JOB.clear()
            job_id = uuid.uuid4().hex
            JOB.update(stage="queued", progress=0, id=job_id)
            threading.Thread(target=worker,args=(payload,CANCEL),daemon=True).start()
        return self.reply(202, {"id":job_id})

    def master_post(self,path):
        global MASTER
        args=parse_qs(urlsplit(self.path).query)
        requested=args.get("id",[""])[0]
        if path not in ("/api/master/start","/api/master/audio","/api/master/frame","/api/master/finish","/api/master/cancel"):
            return self.reply(404,{"error":"Unknown master action."})
        with MASTER_LOCK:
            try:
                if path=="/api/master/start":
                    if MASTER and (MASTER.complete or time.monotonic()-MASTER.last>180):
                        clear_master()
                    if MASTER:
                        return self.reply(409,{"error":"已有無損輸出工作，請先完成或取消。"})
                    length=int(self.headers.get("Content-Length","0"))
                    if not 0<length<=MAX_BODY or self.headers.get("Content-Type")!="application/json":
                        raise ValueError("Invalid master metadata.")
                    p=json.loads(self.rfile.read(length))
                    if not isinstance(p,dict) or not master.available():raise ValueError("Local lossless encoder unavailable.")
                    MASTER=master.Master(p)
                    return self.reply(201,MASTER.info())
                if not MASTER or requested!=MASTER.id:
                    return self.reply(404,{"error":"無損輸出工作已結束。"})
                if path=="/api/master/cancel":
                    clear_master()
                    return self.reply(200,{"ok":True})
                if path=="/api/master/finish":
                    return self.reply(200,MASTER.finish())
                n=int(self.headers.get("Content-Length","0"))
                cap=MASTER.w*MASTER.h*4 if path.endswith("/frame") else 1024*1024
                if not 0<n<=cap or self.headers.get("Content-Type")!="application/octet-stream":
                    raise ValueError("Invalid master chunk.")
                raw=self.rfile.read(n)
                index=int(args.get("index",["-1"])[0])
                stats={}
                if path.endswith("/frame"):
                    raw=master.decode_frame(raw,self.headers.get("Content-Encoding"),MASTER.w*MASTER.h*4)
                    stats=MASTER.push_frame(index,raw)
                else:
                    if self.headers.get("Content-Encoding"):raise ValueError("Unexpected audio compression.")
                    MASTER.push_audio(index,raw)
                return self.reply(200,{"ok":True,**stats})
            except (ValueError,TypeError,KeyError,IndexError,OSError) as e:
                if MASTER and (requested==MASTER.id or path=="/api/master/start"):
                    clear_master()
                return self.reply(400,{"error":"無損輸出失敗："+str(e)[:150]})
            except Exception as e:
                if MASTER and (requested==MASTER.id or path=="/api/master/start"):
                    clear_master()
                return self.reply(500,{"error":"無損編碼失敗 ("+type(e).__name__+")"})

    def master_file(self):
        # A native browser download may not carry the custom API header. A job's
        # random identifier is its one-use download capability; only localhost
        # same-origin navigation is accepted, never arbitrary filesystem paths.
        if not self.trusted_api() and not (self.headers.get("Sec-Fetch-Site")=="same-origin" and self.headers.get("Sec-Fetch-Mode")=="navigate"):
            return self.reply(403,{"error":"Local download only."})
        requested=parse_qs(urlsplit(self.path).query).get("id",[""])[0]
        with MASTER_LOCK:
            if not MASTER or requested!=MASTER.id or not MASTER.complete:
                return self.reply(404,{"error":"Master output unavailable."})
            self.send_response(200)
            self.send_header("Content-Type","video/x-matroska")
            self.send_header("Content-Disposition","attachment; filename=Celestial_Master.mkv; filename*=UTF-8''"+quote(MASTER.name,safe=""))
            self.send_header("Content-Length",str(MASTER.path.stat().st_size))
            self.send_header("Cache-Control","no-store")
            self.send_header("Cross-Origin-Resource-Policy","same-origin")
            self.send_header("X-Content-Type-Options","nosniff")
            self.end_headers()
            try:
                with MASTER.path.open("rb") as f:
                    while True:
                        data=f.read(1024*1024)
                        if not data:break
                        self.wfile.write(data)
                self.wfile.flush()
            except (OSError,ConnectionError):
                # Keep a completed file for retry if the consumer disconnected.
                MASTER.last=time.monotonic()
                return
            MASTER.last=time.monotonic()

def main():
    url = f"http://{HOST}:{PORT}/"
    try:
        server = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError:
        # Reopen an already-running compatible local editor; never assume another local
        # process on this port is safe or close it on the user's behalf.
        import http.client
        conn = http.client.HTTPConnection(HOST, PORT, timeout=3)
        try:
            conn.request("GET", "/api/status", headers={"X-Celestial":"1"})
            response=conn.getresponse()
            data=json.loads(response.read(16384))
            if response.status==200 and data.get("engine")=="whisper-small" and data.get("alignmentRevision")==4 and data.get("editorVersion")==EDITOR_VERSION and data.get("ready") is True:
                webbrowser.open(url)
                return
        except Exception:
            pass
        finally:
            conn.close()
        print("Port in use: close the previous Celestial Studio AI window, then restart.")
        raise SystemExit(1)
    master.cleanup_stale()
    print("Celestial Studio AI (local only):", url, flush=True)
    print("Close this window to stop the engine.", flush=True)
    webbrowser.open(url)
    stop=threading.Event()
    threading.Thread(target=master_reaper,args=(stop,),daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        server.server_close()

if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        problem = engine_check()
        print(problem or "AI environment and model detected.", flush=True)
        raise SystemExit(2 if problem else 0)
    problem = engine_check()
    if problem:
        print(problem, flush=True)
        raise SystemExit(2)
    main()
