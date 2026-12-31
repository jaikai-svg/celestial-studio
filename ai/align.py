"""Local lyric alignment: timestamped ASR followed by original-text matching."""
import math
import os
import unicodedata
from collections import Counter
from pathlib import Path

MODEL_DIR = Path(__file__).resolve().parent / "models" / "whisper-small"
MODEL_REPO = "Systran/faster-whisper-small"
MODEL_REVISION = "536b0662742c02347bc0e980a01041f333bce120"
MAX_SECONDS = 600
MAX_LYRICS = 2500
MAX_RECOGNIZED = 5000
_MODEL = None

def normalize(text, convert=lambda x: x):
    return "".join(c for c in convert(unicodedata.normalize("NFKC", text)).lower()
                   if c.isalnum())

def lcs_matches(reference, heard):
    """Monotone exact-character LCS. Only matched characters receive evidence."""
    n, m = len(reference), len(heard)
    if n > MAX_LYRICS or m > MAX_RECOGNIZED:
        raise ValueError("Lyrics or recognized text exceeds the alignment limit.")
    width = m + 1
    trace = bytearray((n + 1) * width)
    prev = [0] * width
    for i, char in enumerate(reference, 1):
        row = [0] * width
        offset = i * width
        for j, other in enumerate(heard, 1):
            if char == other:
                row[j] = prev[j-1] + 1
                trace[offset+j] = 1
            elif prev[j] > row[j-1]:
                row[j] = prev[j]
                trace[offset+j] = 2
            else:
                row[j] = row[j-1]
                trace[offset+j] = 3
        prev = row
    matches = {}
    i, j = n, m
    while i and j:
        direction = trace[i*width+j]
        if direction == 1:
            matches[i-1] = j-1
            i -= 1
            j -= 1
        elif direction == 2:
            i -= 1
        else:
            j -= 1
    return matches

def recover_local_context(clean, heard, times, result, spans):
    """Recover a narrow class of ASR typos using real adjacent token timestamps.

    Only consider a unique contiguous window between established lyric anchors.
    Substitutions may affect the edges, but no time is invented for missing tokens.
    Every recovered interval remains a reviewable candidate.
    """
    anchors = {i: spans[i] for i, item in enumerate(result)
               if item["status"] == "candidate" and i in spans}
    if not anchors:
        return
    recovered = {}
    for index, (line, item) in enumerate(zip(clean, result)):
        if item["status"] == "candidate" or item.get("reason") not in ("partial", "repeat_ambiguous", "no_match"):
            continue
        n = len(line)
        if n < 5:
            continue
        before = max((i for i in anchors if i < index), default=None)
        after = min((i for i in anchors if i > index), default=None)
        lo = anchors[before][1] if before is not None else 0
        hi = anchors[after][0] if after is not None else len(heard)
        if hi-lo < n or hi-lo > 160 or times[hi-1][1]-times[lo][0] > 45:
            continue
        matches = []
        for pos in range(lo, hi-n+1):
            endpos = pos+n
            # Never split an ASR word shared by two cues.
            if pos and times[pos] == times[pos-1]:
                continue
            if endpos < len(times) and times[endpos-1] == times[endpos]:
                continue
            score = sum(a == b for a,b in zip(line, heard[pos:endpos]))
            if score < math.ceil(.8*n) or n-score > 2:
                continue
            selected = times[pos:endpos]
            start,end = selected[0][0],selected[-1][1]
            probability = sum(t[2] for t in selected)/n
            gap = max((b[0]-a[1] for a,b in zip(selected,selected[1:])), default=0)
            if probability < .45 or gap > 1.2 or end-start < .15 or end-start > min(12,n*2.2):
                continue
            if before is not None and start < result[before]["end"]-.015:
                continue
            if after is not None and end > result[after]["start"]+.015:
                continue
            matches.append((score,pos,endpos,start,end,probability))
        if not matches:
            continue
        best = max(m[0] for m in matches)
        # An equally plausible second occurrence is not evidence of the right chorus.
        winners = [m for m in matches if m[0] == best]
        if len(winners) != 1:
            continue
        recovered[index] = winners[0]
    conflicts = set()
    for i,a in recovered.items():
        for j,b in recovered.items():
            if i < j and (a[2] > b[1] or a[4] > b[3]+.015):
                conflicts.update((i,j))
    for i,(score,pos,endpos,start,end,probability) in recovered.items():
        if i in conflicts:
            continue
        result[i].update(status="candidate", reason="local_context", coverage=round(score/len(clean[i]),3),
                         start=round(start,3), end=round(end,3), probability=round(probability,3))

def align_lines(lines, words, clip_length, convert=lambda x: x):
    """Returns line index and evidence-based candidates, never invented timings."""
    clean = [normalize(line, convert) for line in lines]
    heard, times = [], []
    for token in words:
        try:
            start, end, prob = map(float, (token["start"], token["end"], token["probability"]))
        except (KeyError, TypeError, ValueError):
            continue
        if not all(map(math.isfinite, (start, end, prob))) or not (0 <= start < end <= clip_length + .05):
            continue
        chars = normalize(token["word"], convert)
        heard.extend(chars)
        # Do not invent individual character boundaries within a multi-character word.
        times.extend([(start, min(end, clip_length), prob)] * len(chars))
    heard = "".join(heard)
    ref = "".join(clean)
    mapping = lcs_matches(ref, heard)
    counts = Counter(clean)
    # Opposite-direction optimal matching exposes ambiguous repeated choruses.
    # An ASR typo can change exact occurrence counts without making time boundaries ambiguous.
    reverse = lcs_matches(ref[::-1], heard[::-1])
    alternate = {len(ref)-1-i: len(heard)-1-j for i,j in reverse.items()}
    result, offset, spans = [], 0, {}
    for index, line in enumerate(clean):
        hits = [(i, mapping[offset+i]) for i in range(len(line)) if offset+i in mapping]
        alternate_hits = [(i, alternate[offset+i]) for i in range(len(line)) if offset+i in alternate]
        # Explicit boundary evidence from both monotone alignments, not estimated offsets.
        stable = bool(hits and alternate_hits and
                      hits[0][0] == alternate_hits[0][0] == 0 and
                      hits[-1][0] == alternate_hits[-1][0] == len(line)-1 and
                      len(alternate_hits) >= .8*len(line) and
                      abs(times[hits[0][1]][0]-times[alternate_hits[0][1]][0]) <= .08 and
                      abs(times[hits[-1][1]][1]-times[alternate_hits[-1][1]][1]) <= .08)
        repeat_mismatch = bool(line and counts[line] > 1 and heard.count(line) != counts[line])
        offset += len(line)
        coverage = len(hits) / len(line) if line else 0
        item = {"index": index, "coverage": round(coverage, 3), "status": "unmatched"}
        if not hits or not line:
            item["reason"] = "no_match"
        elif repeat_mismatch and not stable:
            item["reason"] = "repeat_ambiguous"
        elif coverage < .8 or hits[0][0] != 0 or hits[-1][0] != len(line)-1:
            item["reason"] = "partial"
        elif len(line) <= 2 and heard.count(line) != 1:
            item["reason"] = "short_ambiguous"
        else:
            selected = [times[j] for _, j in hits]
            start, end = selected[0][0], selected[-1][1]
            probability = sum(t[2] for t in selected)/len(selected)
            gap = max((b[0]-a[1] for a,b in zip(selected, selected[1:])), default=0)
            if probability < .25 or gap > 3 or end-start < .15 or end-start > max(12, len(line)*2.2):
                item["reason"] = "weak_timing"
            else:
                item.update(status="candidate", start=round(start,3), end=round(end,3),
                            probability=round(probability,3), reason="context_matched" if repeat_mismatch else "matched")
                spans[index] = (hits[0][1], hits[-1][1]+1)
        result.append(item)
    # A word can span boundaries of two lines. Neither boundary is trustworthy.
    last = None
    for item in result:
        if item["status"] != "candidate":
            continue
        if last is not None and item["start"] < last["end"]-.015:
            for conflict in (last, item):
                conflict.update(status="unmatched", reason="overlap")
                # retain no suggested timing for conflicted cues
        last = item
    recover_local_context(clean, heard, times, result, spans)
    from phonetic import recover_phonetic
    recover_phonetic(clean, heard, times, result)
    for item in result:
        if item["status"] != "candidate":
            for k in ("start", "end", "probability"):
                item.pop(k, None)
    return result

def prepare_model():
    from huggingface_hub import snapshot_download
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    snapshot_download(MODEL_REPO, revision=MODEL_REVISION, local_dir=str(MODEL_DIR),
                      allow_patterns=["config.json", "model.bin", "tokenizer.json",
                                      "vocabulary.json", "vocab*", "preprocessor_config.json"])
    if not model_ready():
        raise RuntimeError("Incomplete model files.")
    print("Model downloaded. Offline inference ready.")

def model_ready():
    try:
        return all((MODEL_DIR / f).is_file() and (MODEL_DIR / f).stat().st_size > 0
                   for f in ("config.json", "model.bin", "tokenizer.json"))
    except OSError:
        return False

def analyze_pcm(pcm, clip_length, lines, progress, cancel):
    global _MODEL
    if not model_ready():
        raise RuntimeError("AI model missing. Run Setup_Celestial_AI.bat first.")
    from faster_whisper import WhisperModel
    from opencc import OpenCC
    progress("loading", 0)
    if _MODEL is None:
        _MODEL = WhisperModel(str(MODEL_DIR), device="cpu", compute_type="int8",
                              cpu_threads=min(4, os.cpu_count() or 1), local_files_only=True)
    if cancel.is_set():
        raise InterruptedError()
    progress("recognizing", 0)
    segments, _ = _MODEL.transcribe(pcm, language="zh", word_timestamps=True, beam_size=3,
                                    condition_on_previous_text=False, vad_filter=False)
    words = []
    for seg in segments:
        if cancel.is_set():
            raise InterruptedError()
        for word in seg.words or []:
            words.append(dict(word=word.word, start=word.start, end=word.end,
                              probability=word.probability))
        progress("recognizing", min(95, int(95*seg.end/max(.1, clip_length))))
    progress("matching", 97)
    result = align_lines(lines, words, clip_length, OpenCC("t2s").convert)
    return result

if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--setup"]:
        prepare_model()
