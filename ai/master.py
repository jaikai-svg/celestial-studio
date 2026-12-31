"""Local, streaming archival export. No network, arbitrary paths, or lossy codecs."""
import base64
import io
import math
import re
import tempfile
import time
import shutil
import json
from fractions import Fraction
from pathlib import Path

MAX_SECONDS = 900
MARKER = "celestial-master-v1"
MIN_FREE = 128 * 1024 * 1024
SIZES = {(1280,720),(720,1280),(720,720),(1920,1080),(1080,1920),(1080,1080)}

def temp_free():
    return shutil.disk_usage(tempfile.gettempdir()).free

def cleanup_stale():
    # Only the app's own marked directories, after the unique loopback listener binds.
    for path in Path(tempfile.gettempdir()).glob("celestial-master-*"):
        try:
            if path.is_symlink() or not path.is_dir(): continue
            marker=path/"job.json"
            if marker.is_symlink() or not marker.is_file(): continue
            data=json.loads(marker.read_text(encoding="utf-8"))
            if data.get("kind")!=MARKER or not re.fullmatch(r"[a-f0-9]{32}",str(data.get("id",""))): continue
            allowed={"job.json","master.mkv","audio.raw"}
            if any(x.name not in allowed or x.is_symlink() or not x.is_file() for x in path.iterdir()): continue
            shutil.rmtree(path)
        except (OSError,ValueError,TypeError): pass

def decode_frame(raw, encoding, expected):
    if not encoding: return raw
    if encoding!="deflate": raise ValueError("Invalid master compression.")
    import zlib
    d=zlib.decompressobj()
    try: out=d.decompress(raw,expected+1)
    except zlib.error as e: raise ValueError("Invalid compressed frame.") from e
    if len(out)!=expected or not d.eof or d.unused_data or d.unconsumed_tail:
        raise ValueError("Invalid compressed frame length.")
    return out

def available():
    try:
        import av
        av.Codec("ffv1","w")
        av.Codec("pcm_f32le","w")
        return True
    except Exception:
        return False

class Master:
    def __init__(self, p):
        import av
        import numpy as np
        self.av,self.np=av,np
        self.id=p["id"]
        if not isinstance(self.id,str) or not re.fullmatch(r"[a-f0-9]{32}",self.id):
            raise ValueError("Invalid master job.")
        self.w,self.h,self.fps=p["width"],p["height"],p["fps"]
        self.length,self.count=p["length"],p["frames"]
        if (self.w,self.h) not in SIZES or self.fps not in (24,30) or not isinstance(self.length,(int,float)) or not math.isfinite(self.length) or not .2<=self.length<=MAX_SECONDS or self.count!=max(1,math.ceil(self.length*self.fps-1e-6)):
            raise ValueError("Invalid master dimensions or duration.")
        self.tmp=tempfile.TemporaryDirectory(prefix="celestial-master-")
        self.path=Path(self.tmp.name)/"master.mkv"
        (self.path.parent/"job.json").write_text(json.dumps({"kind":MARKER,"id":self.id}),encoding="utf-8")
        self.audio=None;self.pcm=None;self.container=None;self.complete=False
        self.next_frame=0;self.next_audio=0;self.audio_written=0;self.last=time.monotonic()
        self.rate=0;self.channels=0;self.total=0
        self.name=str(p.get("name","Celestial_Master.mkv"))[:180]
        try:
            if temp_free()<MIN_FREE: raise ValueError("暫存磁碟空間不足，請先釋放磁碟空間。")
            mode=p.get("audioMode","none")
            if mode=="original":
                self._decode_original(p)
                self.next_audio=self.total
            elif mode=="pcm":
                self._prepare_pcm(p["sampleRate"],p["channels"])
            elif mode!="none":
                raise ValueError("Invalid audio mode.")
            self.container=av.open(str(self.path),"w",format="matroska")
            self.video=self.container.add_stream("ffv1",rate=self.fps)
            self.video.width,self.video.height=self.w,self.h
            self.video.pix_fmt="bgr0"
            self.video.codec_context.thread_count=4
            if self.channels:
                self.audio=self.container.add_stream("pcm_f32le",rate=self.rate)
                self.audio.layout="mono" if self.channels==1 else "stereo"
                self.audio.codec_context.format="flt"
        except BaseException:
            self.close()
            raise

    def _prepare_pcm(self, rate, channels):
        if type(rate) is not int or not 8000<=rate<=192000 or channels not in (1,2):
            raise ValueError("Master audio must be mono/stereo, 8–192 kHz.")
        self.rate,self.channels=rate,channels
        self.total=round(self.length*rate)
        if temp_free()<MIN_FREE+self.total*channels*4: raise ValueError("暫存磁碟不足以準備原音 PCM。")
        self.pcm=self.np.memmap(str(Path(self.tmp.name)/"audio.raw"),dtype="<f4",mode="w+",shape=(self.total,channels))
        self.pcm[:]=0

    def _decode_original(self,p):
        import binascii
        raw=p.get("source")
        if not isinstance(raw,str) or len(raw)>85*1024*1024:
            raise ValueError("Original audio is missing or too large.")
        start,offset,clip,export_start=map(p.get,("audioStart","audioOffset","audioLength","exportStart"))
        if not all(type(x) in (int,float) and math.isfinite(x) and 0<=x<=3600 for x in (start,offset,clip,export_start)):
            raise ValueError("Invalid source timing.")
        with self.av.open(io.BytesIO(base64.b64decode(raw,validate=True)),options={"protocol_whitelist":"pipe"}) as reader:
            stream=reader.streams.audio[0]
            rate=int(stream.codec_context.sample_rate)
            channels=int(stream.codec_context.channels)
            self._prepare_pcm(rate,channels)
            layout="mono" if channels==1 else "stereo"
            resampler=self.av.AudioResampler(format="fltp",layout=layout,rate=rate)
            # Sample-index intersection of the original clip and this export.
            first=max(start,export_start);last=min(start+clip,export_start+self.length)
            src0=round((offset+max(0,first-start))*rate)
            dst0=round(max(0,first-export_start)*rate)
            length=max(0,min(self.total-dst0,max(0,round((last-first)*rate))))
            position=0
            def copy(frames):
                nonlocal position
                for frame in frames:
                    x=frame.to_ndarray().T
                    n=len(x);a=max(position,src0);b=min(position+n,src0+length)
                    if b>a:self.pcm[dst0+a-src0:dst0+b-src0]=x[a-position:b-position]
                    position+=n
            for frame in reader.decode(stream):
                copy(resampler.resample(frame))
                if position>=src0+length:break
            else:
                copy(resampler.resample(None))
            # A short encoder padding discrepancy at the end is permissible;
            # a missing/truncated source must not silently become silence.
            if length and position<src0+length-max(2048,round(rate*.08)):
                raise ValueError("Original audio ended before the requested clip.")

    def info(self):
        self.last=time.monotonic()
        return {"id":self.id,"sampleRate":self.rate,"channels":self.channels,"samples":self.total}

    def push_audio(self,index,raw):
        if self.complete or not self.channels or self.next_frame or index!=self.next_audio or len(raw)%(4*self.channels):
            raise ValueError("Unexpected master audio chunk.")
        x=self.np.frombuffer(raw,dtype="<f4").reshape(-1,self.channels)
        if not len(x) or index+len(x)>self.total or not self.np.isfinite(x).all():
            raise ValueError("Invalid master PCM.")
        self.pcm[index:index+len(x)]=x
        self.next_audio+=len(x);self.last=time.monotonic()

    def _audio_until(self,target):
        if not self.audio:return
        target=min(self.total,target)
        while self.audio_written<target:
            i=self.audio_written;n=min(4096,target-i)
            samples=self.np.asarray(self.pcm[i:i+n],dtype=self.np.float32).reshape(1,-1).copy()
            frame=self.av.AudioFrame.from_ndarray(samples,format="flt",layout=self.audio.layout.name)
            frame.sample_rate=self.rate;frame.pts=i;frame.time_base=Fraction(1,self.rate)
            for packet in self.audio.encode(frame):self.container.mux(packet)
            self.audio_written+=n

    def push_frame(self,index,raw):
        if self.complete or index!=self.next_frame or index>=self.count or len(raw)!=self.w*self.h*4 or self.next_audio!=self.total:
            raise ValueError("Unexpected or incomplete master frame/audio.")
        self._audio_until(round(index/self.fps*self.rate))
        array=self.np.frombuffer(raw,dtype=self.np.uint8).reshape(self.h,self.w,4)
        frame=self.av.VideoFrame.from_ndarray(array,format="rgba").reformat(format="bgr0")
        frame.pts=index;frame.time_base=Fraction(1,self.fps)
        for packet in self.video.encode(frame):self.container.mux(packet)
        self.next_frame+=1;self.last=time.monotonic()
        if index%max(1,self.fps//2)==0 or index==self.count-1:
            free=temp_free()
            if free<MIN_FREE: raise ValueError("暫存磁碟空間不足，已停止完整輸出。")
            return {"bytes":self.path.stat().st_size,"freeBytes":free}
        return {}

    def finish(self):
        if self.complete or self.next_frame!=self.count or self.next_audio!=self.total:raise ValueError("Master is incomplete.")
        self._audio_until(self.total)
        for packet in self.video.encode(None):self.container.mux(packet)
        if self.audio:
            for packet in self.audio.encode(None):self.container.mux(packet)
        self.container.close();self.container=None;self.complete=True;self.last=time.monotonic()
        if self.audio_written!=self.total or not self.path.stat().st_size:raise ValueError("Master output incomplete.")
        return {"frames":self.count,"audioSamples":self.total,"sampleRate":self.rate,"size":self.path.stat().st_size}

    def close(self):
        if self.container is not None:
            try:self.container.close()
            except Exception:pass
            self.container=None
        if self.pcm is not None:
            try:self.pcm._mmap.close()
            except Exception:pass
            self.pcm=None
        self.tmp.cleanup()
