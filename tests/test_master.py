"""Lossless master checks with synthetic RGB and audio, not user media."""
import base64
import io
import sys
import unittest
import wave
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"ai"))
import master
try:
    import av
    import numpy as np
except ImportError:
    av=np=None

@unittest.skipUnless(av is not None and master.available(),"Optional native encoder not installed")
class MasterTests(unittest.TestCase):
    def args(self,**kwargs):
        return dict(id="a"*32,width=720,height=720,fps=24,length=.25,frames=6,**kwargs)

    def test_exact_rgb_and_float_pcm(self):
        m=master.Master(self.args(audioMode="pcm",sampleRate=44100,channels=2))
        try:
            x=np.random.default_rng(5).uniform(-.7,.7,(m.total,2)).astype("<f4")
            # Use nontrivial pixels and distinct later frames.
            f=np.random.default_rng(8).integers(0,256,(720,720,4),dtype=np.uint8);f[:,:,3]=255
            m.push_audio(0,x[:4000].tobytes())
            with self.assertRaises(ValueError):m.push_frame(0,f.tobytes())
            m.push_audio(4000,x[4000:].tobytes())
            with self.assertRaises(ValueError):m.finish()
            for i in range(6):
                f[0,0,0]=i
                m.push_frame(i,f.tobytes())
            info=m.finish()
            self.assertEqual((info["frames"],info["audioSamples"],info["sampleRate"]),(6,11025,44100))
            with av.open(str(m.path)) as c:
                self.assertEqual(c.streams.video[0].codec_context.name,"ffv1")
                frames=list(c.decode(video=0))
                self.assertEqual(len(frames),6)
                for i,img in enumerate(frames):
                    f[0,0,0]=i
                    self.assertTrue(np.array_equal(img.to_ndarray(format="rgba")[:,:,:3],f[:,:,:3]))
            with av.open(str(m.path)) as c:
                self.assertEqual(c.streams.audio[0].codec_context.name,"pcm_f32le")
                z=np.concatenate([a.to_ndarray().reshape(-1,2) for a in c.decode(audio=0)])
                self.assertTrue(np.array_equal(z,x))
        finally:
            path=m.path
            m.close()
            self.assertFalse(path.exists())

    def test_native_sample_rate_trim_and_silence(self):
        rate=44100
        data=(np.sin(2*np.pi*440*np.arange(rate)/rate)*20000).astype("<i2")
        buf=io.BytesIO()
        with wave.open(buf,"wb") as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(data.tobytes())
        p=self.args(audioMode="original",source=base64.b64encode(buf.getvalue()).decode(),
                    audioStart=.05,audioOffset=.1,audioLength=.1,exportStart=0)
        m=master.Master(p)
        try:
            self.assertEqual(m.rate,44100)
            zero=np.zeros((720,720,4),dtype=np.uint8)
            for i in range(6):m.push_frame(i,zero.tobytes())
            m.finish()
            with av.open(str(m.path)) as c:
                z=np.concatenate([a.to_ndarray().reshape(-1) for a in c.decode(audio=0)])
            expected=np.zeros(11025,dtype=np.float32)
            expected[2205:6615]=data[4410:8820].astype(np.float32)/32768
            self.assertTrue(np.array_equal(z,expected))
        finally:m.close()

if __name__=="__main__":unittest.main()
