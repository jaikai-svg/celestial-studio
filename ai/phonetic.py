"""Bounded line-level recovery with actual ASR word-time evidence.

The original lyric text is never rewritten. Pinyin is used only to compare
transcription errors, not as an acoustic or phoneme-level alignment.
"""
import gzip
import json
import math
from functools import lru_cache
from pathlib import Path

@lru_cache(maxsize=1)
def readings():
    with gzip.open(Path(__file__).with_name("pinyin_readings.json.gz"), "rt", encoding="utf-8") as f:
        return json.load(f)

@lru_cache(maxsize=16384)
def char_cost(a,b):
    if a == b:
        return 0.
    pa, pb = readings().get(a,()), readings().get(b,())
    if not pa or not pb:
        return 1.
    if set(pa).intersection(pb):
        return .12
    def parts(p):
        initial=next((x for x in ("zh","ch","sh","b","p","m","f","d","t","n","l","g","k","h","j","q","x","r","z","c","s","y","w") if p.startswith(x)),"")
        return initial,p[len(initial):]
    def near(p,q):
        i,f=parts(p);j,g=parts(q)
        # Similar sounds only if the other half agrees.
        related=[{"zh","z","ch","c"},{"sh","s","x"},{"n","l"},{"j","q","x"},{"b","p"},{"d","t"},{"g","k"},{"f","h"},{"r","l"}]
        finals=[{"an","ang"},{"en","eng"},{"in","ing"},{"ian","iang"},{"uan","uang"},{"un","ong"},{"ai","an"},{"ei","e"},{"i","ie"},{"a","ai"},{"e","eng"}]
        if f==g and any(i in group and j in group for group in related):
            return True
        if i==j and any(f in group and g in group for group in finals):
            return True
        # One-character insertion, deletion or substitution in the final.
        if i==j and min(len(f),len(g))>=2:
            if len(f)==len(g) and sum(x!=y for x,y in zip(f,g))==1:return True
            shorter,longer=sorted((f,g),key=len)
            if len(longer)==len(shorter)+1 and any(longer[:k]+longer[k+1:]==shorter for k in range(len(longer))):return True
        return False
    return .48 if any(near(p,q) for p in pa for q in pb) else 1.

def distance(line,window):
    prev=[j*.9 for j in range(len(window)+1)]
    for i,a in enumerate(line,1):
        row=[i*.9]
        for j,b in enumerate(window,1):
            row.append(min(row[-1]+.9,prev[j]+.9,prev[j-1]+char_cost(a,b)))
        prev=row
    return prev[-1]

def recover_phonetic(clean,heard,times,result):
    """Choose a monotone sequence of unique, high-similarity line windows.

    Previously credible exact/context candidates are immutable anchors.
    Unmatched consecutive blocks are independently searched between anchors;
    competing distinct occurrences with near-equal global path score are not
    promoted. A matched window always has real whole-word ASR timestamps.
    """
    anchors=[i for i,r in enumerate(result) if r["status"]=="candidate"]
    if not anchors:
        return
    for before,after in zip([-1]+anchors,anchors+[len(clean)]):
        if after<=before+1:
            continue
        lo_time=result[before]["end"] if before>=0 else 0
        hi_time=result[after]["start"] if after<len(clean) else times[-1][1] if times else 0
        lo=next((k for k,t in enumerate(times) if t[0]>=lo_time-.015),len(times))
        hi=next((k for k,t in enumerate(times) if t[1]>hi_time+.015),len(times))
        if hi<=lo or hi-lo>240 or hi_time-lo_time>65:
            continue
        block=list(range(before+1,after))
        windows=[]
        for i in block:
            line=clean[i];n=len(line);choices=[]
            if n<4 or sum(c in readings() for c in line)<max(4,math.ceil(.8*n)):
                windows.append(choices);continue
            for pos in range(lo,hi):
                if pos and times[pos]==times[pos-1]:continue
                for m in range(max(3,n-2),min(n+2,hi-pos)+1):
                    endpos=pos+m
                    if endpos<len(times) and times[endpos-1]==times[endpos]:continue
                    selected=times[pos:endpos]
                    start,end=selected[0][0],selected[-1][1]
                    if end-start<.15 or end-start>min(12,n*2.2):continue
                    if max((b[0]-a[1] for a,b in zip(selected,selected[1:])),default=0)>1.5:continue
                    probability=sum(v[2] for v in selected)/m
                    if probability<.25:continue
                    sim=1-distance(line,heard[pos:endpos])/max(n,m)
                    threshold=.79 if n<=4 else .68
                    if sim<threshold:continue
                    # Positive reward only for sufficiently supported windows.
                    # Favor better boundaries and equal-length windows, not more ASR filler.
                    score=n*(sim-.55)+.35-.12*abs(m-n)
                    choices.append((pos-lo,endpos-lo,start,end,sim,probability,score))
            windows.append(choices)
        width=hi-lo
        # DP across lines and ASR character positions. Skips are allowed, so a
        # missing verse never forces a match or shifts subsequent anchors.
        forward=[[0.]*(width+1)]
        for choices in windows:
            prev=forward[-1];row=prev.copy()
            for a,b,_,_,_,_,score in choices:
                row[b]=max(row[b],prev[a]+score)
            for k in range(1,width+1):row[k]=max(row[k],row[k-1])
            forward.append(row)
        backward=[[0.]*(width+1) for _ in range(len(block)+1)]
        for idx in range(len(block)-1,-1,-1):
            nxt=backward[idx+1];row=nxt.copy()
            for a,b,_,_,_,_,score in windows[idx]:
                row[a]=max(row[a],score+nxt[b])
            for k in range(width-1,-1,-1):row[k]=max(row[k],row[k+1])
            backward[idx]=row
        optimum=forward[-1][-1]
        selected=[]
        cursor=0
        for j,choices in enumerate(windows):
            remaining=backward[j][cursor]
            # Trace one optimal monotone path.
            best=max((c for c in choices if c[0]>=cursor),key=lambda c:c[6]+backward[j+1][c[1]],default=None)
            if best is None or best[6]+backward[j+1][best[1]]<remaining-1e-6:
                continue
            a,b,start,end,sim,prob,score=best;cursor=b
            # Near-equal *distinct occurrence* would make the chorus ambiguous.
            competing=[c for c in choices if (c[3]<=start+.05 or c[2]>=end-.05 or abs(c[2]-start)>.7 and abs(c[3]-end)>.7)
                       and forward[j][c[0]]+c[6]+backward[j+1][c[1]]>=optimum-.40]
            if competing:continue
            # If just skipping this line can yield essentially the same evidence,
            # leave it unresolved rather than manufacture a subtitle.
            if max(forward[j][k]+backward[j+1][k] for k in range(width+1))>=optimum-.25:continue
            selected.append((block[j],start,end,sim,prob))
        for i,start,end,sim,prob in selected:
            result[i].update(status="candidate",reason="phonetic_context",coverage=round(sim,3),
                             start=round(start,3),end=round(end,3),probability=round(prob,3))

    # A single missing line enclosed by two established neighbours is much less
    # ambiguous than a free search. If the entire remaining ASR interval has
    # near-equal syllable count and meaningful sound similarity, surface a
    # *review-priority* candidate rather than silently discarding the sung line.
    # Do not use these weaker candidates as further anchors.
    anchors={i for i,r in enumerate(result) if r["status"]=="candidate"}
    for i,line in enumerate(clean):
        if i in anchors or i-1 not in anchors or i+1 not in anchors or len(line)<4 or sum(c in readings() for c in line)<max(4,math.ceil(.8*len(line))):
            continue
        lo_time=result[i-1]["end"];hi_time=result[i+1]["start"]
        n=len(line)
        idx=[k for k,t in enumerate(times) if t[0]>=lo_time-.015 and t[1]<=hi_time+.015]
        if not idx or idx[-1]-idx[0]+1!=len(idx) or abs(len(idx)-n)>1:
            continue
        a,b=idx[0],idx[-1]+1
        if (a and times[a]==times[a-1]) or (b<len(times) and times[b-1]==times[b]):
            continue
        selected=times[a:b];start,end=selected[0][0],selected[-1][1]
        if not .15<=end-start<=min(9,n*1.8) or hi_time-lo_time>min(12,n*2.2):
            continue
        if max((y[0]-x[1] for x,y in zip(selected,selected[1:])),default=0)>1.2:
            continue
        prob=sum(t[2] for t in selected)/len(selected)
        sim=1-distance(line,heard[a:b])/max(n,b-a)
        if prob<.35 or sim<(.75 if n==4 else .62):
            continue
        result[i].update(status="candidate",reason="phonetic_context_review",coverage=round(sim,3),
                         start=round(start,3),end=round(end,3),probability=round(prob,3))
