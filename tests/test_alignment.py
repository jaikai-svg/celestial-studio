import http.client
import threading
import sys
import unittest
import tempfile
from unittest.mock import patch
import json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"ai"))
from align import align_lines, lcs_matches, normalize
import server
from server import validate_payload

def words(items):
    return [{"word":s,"start":a,"end":b,"probability":.9} for s,a,b in items]

class Alignment(unittest.TestCase):
    def test_real_timestamp_source_and_gap(self):
        result=align_lines(["hello world","next line"],words([("hello",2,3),(" world",3,4),("next",10,11),(" line",11,12)]),20)
        self.assertEqual([(r["start"],r["end"]) for r in result],[(2,4),(10,12)])
    def test_traditional_matching(self):
        convert=lambda s:s.translate(str.maketrans("夢鄉","梦乡"))
        result=align_lines(["夢鄉"],words([("梦乡",2,3)]),10,convert)
        self.assertEqual(result[0]["status"],"candidate")
        self.assertEqual(normalize(" Ａ　！夢。",convert),"a梦")
    def test_missing_line_no_fake_timestamp(self):
        result=align_lines(["a unique verse","NOT SUNG","second verse"],words([("a unique verse",1,3),("second verse",5,7)]),15)
        self.assertEqual(result[1]["status"],"unmatched")
        self.assertNotIn("start", result[1])
    def test_repeated_lyrics_distinct_boundaries(self):
        result=align_lines(["repeat this","other verse","repeat this"],words([("repeat this",1,2),("other verse",4,5),("repeat this",8,9)]),10)
        self.assertEqual([r["start"] for r in result],[1,4,8])
    def test_repeated_context_with_recognition_typo(self):
        # Both repetition boundaries are observed; one internal character misrecognized.
        result=align_lines(["abcdefg", "unique bridge", "abcdefg"],
                           words([("abcdefg",1,2),("unique bridge",4,5),("abcxefg",8,9)]),15)
        self.assertEqual([r["status"] for r in result],["candidate","candidate","candidate"])
        self.assertEqual([r["start"] for r in result],[1,4,8])
        self.assertEqual(result[2]["reason"],"context_matched")
    def test_recover_boundary_typo_only_in_unique_local_window(self):
        result=align_lines(["alpha", "bravo", "omega"],
                           words([("alpha",1,2),("xravo",3,4),("omega",6,7)]),10)
        self.assertEqual(result[1]["status"],"candidate")
        self.assertEqual(result[1]["reason"],"local_context")
        self.assertEqual((result[1]["start"],result[1]["end"]),(3,4))
        self.assertEqual(result[1]["coverage"],.8)

    def test_recovery_does_not_invent_missing_or_choose_equal_repeats(self):
        for middle in ([], [("xravo",3,4),("xravo",4.5,5.5)], [("ravo",3,4)]):
            result=align_lines(["alpha", "bravo", "omega"],
                               words([("alpha",1,2),*middle,("omega",6,7)]),10)
            self.assertEqual(result[1]["status"],"unmatched")
            self.assertNotIn("end",result[1])
        self.assertEqual(align_lines(["bravo"],words([("xravo",3,4)]),10)[0]["status"],"unmatched")

    def test_phonetic_recovery_encodes_actual_recognized_word_bounds(self):
        result=align_lines(["明天出發","青山白浪向遠方","一起回家"],
                           words([("明天出發",1,2),("清山白狼向遠方",3,5),("一起回家",6,7)]),10)
        self.assertEqual(result[1]["status"],"candidate")
        self.assertEqual(result[1]["reason"],"phonetic_context")
        self.assertEqual((result[1]["start"],result[1]["end"]),(3,5))

    def test_phonetic_ambiguous_repeats_are_not_guessed(self):
        result=align_lines(["明天出發","青山白浪向遠方","一起回家"],
                         words([("明天出發",1,2),("清山白狼向遠方",3,4),("清山白狼向遠方",5,6),("一起回家",7,8)]),10)
        self.assertEqual(result[1]["status"],"unmatched")

    def test_repeat_missing(self):
        result=align_lines(["repeat this","repeat this"],words([("repeat this",1,2)]),10)
        self.assertTrue(all(r["status"]=="unmatched" for r in result))
    def test_word_spans_two_lines(self):
        result=align_lines(["long","word"],words([("longword",1,2)]),10)
        self.assertTrue(all(r["status"]=="unmatched" for r in result))
    def test_low_probability(self):
        result=align_lines(["abc"],[{"word":"abc","start":1,"end":2,"probability":.1}],10)
        self.assertEqual(result[0]["status"],"unmatched")
    def test_invalid_payload(self):
        validate_payload({"audio":"AQID","lines":["a"],"offset":0,"length":10})
        for p in ({"audio":"a","lines":["a"],"offset":0,"length":601},{"audio":"x","lines":["a"],"offset":float("nan"),"length":10},{}):
            with self.assertRaises(ValueError):
                validate_payload(p)

    def test_startup_reports_missing_or_empty_model_and_dependencies(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server.align, "MODEL_DIR", Path(folder)):
            self.assertIn("model", server.engine_check())
            for name in ("config.json", "tokenizer.json", "model.bin"):
                (Path(folder) / name).touch()
            self.assertFalse(server.align.model_ready())
            for name in ("config.json", "tokenizer.json", "model.bin"):
                (Path(folder) / name).write_bytes(b"fixture")
            self.assertTrue(server.align.model_ready())
            with patch.dict(sys.modules, {"faster_whisper": None}):
                self.assertIn("dependency check failed", server.engine_check())

    def test_local_http_boundary(self):
        old_port = server.PORT
        srv = server.ThreadingHTTPServer((server.HOST, 0), server.Handler)
        server.PORT = srv.server_port
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        def request(method, path, body=None, headers=None):
            conn=http.client.HTTPConnection(server.HOST, server.PORT, timeout=3)
            try:
                conn.request(method,path,body,headers or {})
                response=conn.getresponse()
                return response.status,response.read()
            finally:
                conn.close()
        try:
            status, content = request("GET","/")
            self.assertEqual(status,200)
            self.assertIn(b"V1.4",content)
            self.assertEqual(request("GET","/api/status")[0],403)
            status, raw = request("GET","/api/status",headers={"X-Celestial":"1"})
            self.assertEqual(status,200)
            self.assertEqual(json.loads(raw)["editorVersion"], server.EDITOR_VERSION)
            self.assertEqual(request("POST","/api/align","{}",{"Content-Type":"application/json","X-Celestial":"1","Origin":"http://example.invalid"})[0],403)
            self.assertEqual(request("GET","/api/job?id=invalid",headers={"X-Celestial":"1"})[0],404)
            self.assertEqual(request("POST","/api/master/start","{}",{"Content-Type":"application/json","X-Celestial":"1","Origin":"http://example.invalid"})[0],403)
            self.assertEqual(request("GET","/api/master/file?id=invalid")[0],403)
            self.assertEqual(request("GET","/api/master/file?id=invalid",headers={"X-Celestial":"1"})[0],404)
            self.assertEqual(request("GET","/",headers={"Host":"example.invalid"})[0],403)
        finally:
            srv.shutdown()
            srv.server_close()
            server.PORT=old_port

if __name__=="__main__":
    unittest.main()
