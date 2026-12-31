// V1.4 · optional, local ASR candidate workflow. No upload to an external service.
let aiBusy=false,aiStopRequested=false,aiJobId=null;
const AI_ORIGIN="http://127.0.0.1:8765";
let aiBridge=null,bridgePending=new Map(),bridgeSequence=0,bridgeConnectCancel=null;
function directAI(){return typeof location!=="undefined"&&location.origin===AI_ORIGIN}
function fileAI(){return typeof location!=="undefined"&&location.protocol==="file:"}
function aiLocal(){return directAI()||!!(aiBridge&&!aiBridge.window.closed)}
function connectAI(){
 if(aiLocal())return Promise.resolve();
 if(!fileAI())return Promise.reject(Error("請從本機 Start_Celestial.bat 開啟工作台。"));
 return new Promise((resolve,reject)=>{
  let nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
  let popup=window.open(AI_ORIGIN+"/bridge#"+nonce,"celestialLocalAI","popup,width=650,height=500");
  if(!popup)return reject(Error("瀏覽器阻擋連線視窗，請允許彈出視窗後重試。"));
  let done=false,timer;
  const finish=(err)=>{if(done)return;done=true;bridgeConnectCancel=null;clearTimeout(timer);window.removeEventListener("message",receive);if(err)reject(err);else resolve()};
  const receive=e=>{
   if(e.origin!==AI_ORIGIN||e.source!==popup||e.data?.kind!=="celestial-bridge-ready"||e.data.nonce!==nonce||done)return;
   let channel=new MessageChannel(),port=channel.port1;
   port.onmessage=event=>{
    let data=event.data;if(data?.kind==="connected"&&!done){aiBridge={window:popup,port};finish();return}
    let p=bridgePending.get(data?.id);if(!p)return;bridgePending.delete(data.id);clearTimeout(p.timer);if(data.error)p.reject(Error(data.error));else p.resolve(data.value)
   };
   popup.postMessage({kind:"celestial-bridge-bind",nonce},AI_ORIGIN,[channel.port2]);
  };
  window.addEventListener("message",receive);
  bridgeConnectCancel=()=>{try{popup.close()}catch{}finish(Error("已取消，原字幕未變更"))};
  timer=setTimeout(()=>finish(Error("本機 AI 尚未連線。若連線視窗無法開啟，先執行 Start_Celestial.bat 啟動引擎，再回到原工作台按一鍵對齊；不必儲存或重啟這個專案。")),45000);
  $("aiStatus").textContent="請在本機 AI 連線小視窗按允許（首次配對）；目前專案不變。";
 });
}
function bridgeAPI(path,payload){
 return new Promise((resolve,reject)=>{
  if(!aiBridge||aiBridge.window.closed){aiBridge=null;return reject(Error("本機 AI 連線視窗已關閉，請再次按一鍵對齊重新連線。"))}
  let id=++bridgeSequence,timer=setTimeout(()=>{bridgePending.delete(id);reject(Error("本機 AI 無回應；確認引擎仍在執行後重試，專案未變更。"))},30000);
  bridgePending.set(id,{resolve,reject,timer});
  try{aiBridge.port.postMessage({id,path,body:payload})}catch(e){clearTimeout(timer);bridgePending.delete(id);reject(e)}
 });
}
function aiSignature(){return JSON.stringify({span:audioSpan(),duration:duration(),cues:P.subtitles.map(s=>[ensureSubId(s),s.text,s.start,s.end,s.timingState,s.lyricOrder])})}
function aiTimingProtected(q){return ["timed","adjusted","calibrated","start-marked","end-marked"].includes(q.timingState)}
function aiPlan(cues,results,span,videoEnd,tail=.3){
  if(!Array.isArray(results)||results.length!==cues.length)throw Error("AI 回傳句數不符");
  let proposed=[],unmatched=[],fixed=[];
  for(let i=0;i<cues.length;i++){
    let q=cues[i],r=results[i];if(!r||r.index!==i)throw Error("AI 回傳順序不符");
    if(aiTimingProtected(q)){fixed.push(q);continue}
    let a=r.start,b=r.end,coverage=r.coverage;
    let minCoverage=r.reason==="phonetic_context_review"?.62:r.reason==="phonetic_context"?.68:.8;
    if(r.status!=="candidate"||!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(coverage)||coverage<minCoverage||a<0||b<=a||b>span.length+.015||span.start+b>videoEnd+.015){unmatched.push(q.sid);continue}
    proposed.push({sid:q.sid,start:Math.round((span.start+a)*1000)/1000,end:Math.round((span.start+b)*1000)/1000,review:r.reason==="phonetic_context_review",phonetic:r.reason==="phonetic_context"||r.reason==="phonetic_context_review"});
  }
  let conflicts=new Set();
  // Preserve manually verified ranges, and reject mutually overlapping suggestions.
  let all=[...fixed.map(q=>({...q,fixed:true})),...proposed].sort((a,b)=>a.start-b.start);
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length&&all[j].start<all[i].end-.015;j++){
    if(!all[i].fixed)conflicts.add(all[i].sid);if(!all[j].fixed)conflicts.add(all[j].sid)
  }
  unmatched.push(...conflicts);
  let accepted=proposed.filter(q=>!conflicts.has(q.sid));
  // Only extend an accepted speech end, never shorten validated evidence; cap
  // at the next visible cue or clip/video end. Unmatched cues retain old times.
  let pending=new Set(cues.filter(q=>unmatched.includes(q.sid)&&(q.timingState==="estimated"||q.timingState==="ai-unmatched"&&q.aiPending!==false)).map(q=>q.sid));
  let kept=cues.filter(q=>!accepted.some(a=>a.sid===q.sid)&&!pending.has(q.sid)),others=[...accepted,...kept];
  const pad=clamp(Number.isFinite(tail)?tail:.3,.1,.3),limit=Math.min(videoEnd,span.start+span.length);
  let padded=0;
  for(let q of accepted){let bound=limit;for(let other of others){if(other.sid!==q.sid&&other.start>=q.end-.000001)bound=Math.min(bound,other.start);else if(other.sid!==q.sid&&other.start>q.start&&other.start<q.end)bound=q.end}
    q.speechEnd=q.end;let end=Math.max(q.end,Math.min(q.end+pad,bound));end=Math.round(end*1000)/1000;if(end>q.end+.001)padded++;q.end=end
  }
  return {proposed:accepted,unmatched,fixed:fixed.length,padded,pending:[...pending],phonetic:accepted.filter(q=>q.phonetic).length,review:accepted.filter(q=>q.review).length};
}
function applyAiPlan(plan){
  pushSyncUndo();let map=new Map(plan.proposed.map(q=>[q.sid,q])),unknown=new Set(plan.unmatched),pending=new Set(plan.pending||[]);
  ensureSyncQueue().forEach((sid,i)=>{let cue=P.subtitles.find(q=>q.sid===sid);if(cue)cue.lyricOrder=i});
  for(let s of P.subtitles){let q=map.get(s.sid);if(q){s.start=q.start;s.end=q.end;s.timingState="ai-candidate";s.aiReview=q.review;s.candidateStart=q.start;s.candidateEnd=q.speechEnd??q.end;delete s.markedStart;delete s.markedEnd;delete s.reviewKind;delete s.aiPending}else if(unknown.has(s.sid)&&!aiTimingProtected(s)){s.aiPending=pending.has(s.sid);s.timingState="ai-unmatched"}}
  syncOpenId=null;syncAnchors={A:null,B:null};renderAnchorInfo();refreshSync();runSubtitleCheck(false);
}
function reviewItems(){
 ensureSyncQueue();const m=new Map(P.subtitles.map(q=>[q.sid,q]));return syncOrder.map(id=>m.get(id)).filter(q=>q&&["ai-unmatched","ai-candidate","estimated","imported"].includes(q.timingState)).sort((a,b)=>reviewRank(a)-reviewRank(b));
}
function timingEvidence(subs){
 let rows=subs.filter(q=>q.reviewKind==="marked"&&q.timingState==="timed"&&[q.candidateStart,q.candidateEnd,q.markedStart,q.markedEnd].every(Number.isFinite)&&q.start===q.markedStart&&q.end===q.markedEnd);
 let median=a=>{let b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?b.length%2?b[i]:(b[i-1]+b[i])/2:null};
 return {n:rows.length,startMedian:median(rows.map(q=>Math.abs(q.candidateStart-q.markedStart))),endMedian:median(rows.map(q=>Math.abs(q.candidateEnd-q.markedEnd)))};
}
function reviewRank(q){return q.timingState==="ai-unmatched"?0:q.timingState==="ai-candidate"&&q.aiReview?1:q.timingState==="estimated"?2:3}
function renderReviewPanel(){
 let rows=reviewItems(),sel=$("reviewSelect"),previous=sel.value;
 $("reviewPanel").classList.toggle("hidden",!rows.length);sel.replaceChildren();
 for(let q of rows){let o=document.createElement("option");o.value=q.sid;o.textContent=(reviewRank(q)===0?"未對齊":reviewRank(q)===1?"低信心":"待聽")+" · "+q.text.slice(0,30);sel.append(o)}
 let selectedId=syncOrder[syncCursor];sel.value=rows.some(q=>q.sid===selectedId)?selectedId:rows.some(q=>q.sid===previous)?previous:rows[0]?.sid||"";
 let q=rows.find(x=>x.sid===sel.value);$("reviewAccept").disabled=!q||q.timingState==="ai-unmatched"||q.timingState==="estimated";$("reviewListen").disabled=!q;
 let evidence=timingEvidence(P.subtitles);
 $("reviewSummary").textContent=rows.length+" 句待複核 · "+rows.filter(x=>x.timingState==="ai-unmatched").length+" 未對齊，"+rows.filter(x=>x.aiReview&&x.timingState==="ai-candidate").length+" 低信心；核聽後確認才算人工驗收。";
 $("reviewEvidence").textContent=evidence.n?"獨立 A/D 手動標註 "+evidence.n+" 句 · AI 起點中位差 "+Math.round(evidence.startMedian*1000)+" ms · 歌聲終點 "+Math.round(evidence.endMedian*1000)+" ms":"尚無獨立 A/D 起訖參考，候選覆蓋率不等於時間精度。";
}
function reviewChoose(id,seekIt=true){if(!id)return;selectSyncTarget(id,seekIt);renderSubList();refreshClipSelection();renderReviewPanel()}
function aiReviewNext(){let rows=reviewItems();if(!rows.length){status("暫無待校正句");return}let id=rows[0].sid;reviewChoose(id,true);$("reviewPanel").scrollIntoView?.({block:"nearest"});}
function reviewMove(delta){let rows=reviewItems(),i=rows.findIndex(q=>q.sid===$("reviewSelect").value);if(rows.length)reviewChoose(rows[(i+delta+rows.length)%rows.length].sid,true)}
function acceptReviewedCue(){let q=P.subtitles.find(s=>s.sid===$("reviewSelect").value);if(!q||!["ai-candidate","imported"].includes(q.timingState))return false;beginEdit();q.timingState="timed";q.reviewKind="listened";delete q.markedStart;delete q.markedEnd;delete q.aiPending;delete q.aiReview;refreshSync();runSubtitleCheck(false);aiReviewNext();status("已確認本句時間，可 Ctrl+Z 復原");return true}
$("reviewSelect").onchange=()=>reviewChoose($("reviewSelect").value,true);
$("reviewBack").onclick=()=>reviewMove(-1);$("reviewForward").onclick=()=>reviewMove(1);
$("reviewAccept").onclick=acceptReviewedCue;
$("reviewManual").onclick=()=>{let id=$("reviewSelect").value;reviewChoose(id,true);$("manualSync").open=true;$("manualSync").scrollIntoView?.({block:"nearest"})};
$("reviewListen").onclick=()=>{let q=P.subtitles.find(x=>x.sid===$("reviewSelect").value);if(!q)return;reviewChoose(q.sid,false);pause();loopEnabled=false;$("loopCue").classList.remove("activeDock");updateTime(Math.max(0,q.start-.35));reviewPlaybackEnd=Math.min(duration(),q.end+.35);startPlay()};

const AI_MANUAL_HINT="目前為檔案模式。可按一鍵對齊連接正在執行的本機 AI；引擎未啟動時先執行 Start_Celestial.bat，再回到這個工作台重試，不必存檔。";
function aiHealthMessage(health){
 if(health.version!==1||health.alignmentRevision!==4||health.editorVersion!=="1.6.0")return "舊版 AI 引擎仍在執行。請先儲存專案，關閉舊 AI 黑色視窗，再執行新版 Start_Celestial.bat。";
 if(!health.ready)return "AI 模型缺失或不完整。請執行 Setup_Celestial_AI.bat 修復。";
 return "";
}
async function refreshAIConnection(){
 let el=$("aiConnection");if(!el)return;
 if(!aiLocal()){el.textContent="檔案模式 · 可連接本機 AI";return}
 try{let health=await aiAPI("/api/status"),problem=aiHealthMessage(health);el.textContent=problem||"本機 AI 已連線 · 模型已偵測";}
 catch(e){el.textContent=e.message||"本機 AI 未連線";}
}
async function aiAPI(path,payload){
  if(!aiLocal())throw Error(AI_MANUAL_HINT);
  if(!directAI())return bridgeAPI(path,payload);
  let opts={headers:{"X-Celestial":"1"},cache:"no-store"};
  if(payload!==undefined){opts.method="POST";opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(payload)}
  let response;
  try{response=await fetch(path,opts)}catch{throw Error("本機 AI 引擎未連線。請確認黑色 AI 啟動視窗仍開啟；若已關閉，先執行 Start_Celestial.bat，再回原工作台重試。")}
  let data;try{data=await response.json()}catch{throw Error("本機 AI 回應異常，請關閉舊 AI 視窗並重新啟動。")}
  if(!response.ok)throw Error(data.error||"AI 本機引擎未回應");return data;
}
async function runAutoAlign(){
  if(recording||aiBusy)return;
  if(!audioBuffer||!P.audio?.data||!P.subtitles.length){$("aiStatus").textContent="請先匯入音樂與原始歌詞／SRT。";return}
  ensureSyncQueue();let cues=syncOrder.map(id=>P.subtitles.find(s=>s.sid===id)).filter(Boolean).map(s=>({...s})),span=audioSpan(),project=P,signature=aiSignature(),originalAudio=P.audio.data,tail=Number($("aiTail").value);
  if(span.length<.2||span.length>600||cues.length>300||cues.reduce((a,q)=>a+q.text.length,0)>2500){$("aiStatus").textContent="目前支援 10 分鐘內、300 句且 2500 字以內的音樂。";return}
  if(cues.every(aiTimingProtected)){$("aiStatus").textContent="所有字幕已有手動時間或調整，未啟動 AI 覆蓋。";return}
  let audio=originalAudio.split(",")[1];
  if(!audio||audio.length>85*1024*1024){$("aiStatus").textContent="音訊檔案過大，請改用 MP3 或較短音檔。";return}
  pause();aiBusy=true;aiStopRequested=false;aiJobId=null;$("aiAlign").disabled=true;$("autoAlignMain").disabled=true;$("aiCancel").disabled=false;
  try{
    if(!aiLocal())await connectAI();
    $("aiStatus").textContent="正在確認本機 AI 模型…";
    let health=await aiAPI("/api/status"),problem=aiHealthMessage(health);$("aiConnection").textContent=problem||"本機 AI 已連線 · 模型已偵測";if(problem)throw Error(problem);
    if(aiStopRequested)throw Error("已取消");
    let launched=await aiAPI("/api/align",{audio,offset:span.offset,length:span.length,lines:cues.map(q=>q.text)});
    aiJobId=launched.id; if(!aiJobId)throw Error("引擎沒有回傳工作編號");
    if(aiStopRequested)await aiAPI("/api/cancel?id="+encodeURIComponent(aiJobId),{});
    let result;
    while(true){
      let job=await aiAPI("/api/job?id="+encodeURIComponent(aiJobId));
      if(job.stage==="done"){result=job.results;break}
      if(job.stage==="error")throw Error(job.error||"AI 分析失敗");
      if(job.stage==="cancelled"||aiStopRequested)throw Error("已取消，原字幕未變更");
      $("aiStatus").textContent=({queued:"等待分析",loading:"載入模型",recognizing:"辨識實際歌聲",matching:"比對原始歌詞"})[job.stage]+" "+(job.progress||0)+"%";
      if(!["queued","loading","recognizing","matching"].includes(job.stage))throw Error("引擎狀態不明");
      await new Promise(resolve=>setTimeout(resolve,800));
    }
    if(aiStopRequested||recording||P!==project||P.audio?.data!==originalAudio||aiSignature()!==signature)throw Error("歌曲、字幕或輸出狀態已改變；結果未套用。");
    let plan=aiPlan(cues,result,span,duration(),tail);
    let description="AI 找到 "+plan.proposed.length+" 句時間候選、"+plan.unmatched.length+" 句未對齊；保留 "+plan.fixed+" 句手動時間；"+plan.padded+" 句補足句尾停留；近音補救 "+plan.phonetic+" 句（其中 "+plan.review+" 句優先複核）；"+plan.pending.length+" 句暫估未對齊，保留文字但不顯示。";
    $("aiStatus").textContent=description;

    applyAiPlan(plan);$("aiStatus").textContent=description+" 已自動套用，可 Ctrl+Z 復原。請抽聽確認。";status("AI 候選已自動套用 · Ctrl+Z 復原");
  }catch(e){$("aiStatus").textContent=e.message||"AI 分析失敗；原字幕未變更。"}
  finally{aiJobId=null;aiBusy=false;$("aiAlign").disabled=false;$("autoAlignMain").disabled=false;$("aiCancel").disabled=true}
}
function requestAutoAlign(){
 if(recording||aiBusy)return;
 layoutState.right=true;tabTo("sync");applyLayout();
 if(!audioBuffer||!P.audio?.data){$("aiStatus").textContent="請先匯入音樂，再按一鍵自動對齊。";$("fileAudio").click();return}
 if(!P.subtitles.length){showLyricsDialog();return}
 return runAutoAlign();
}
$("aiAlign").onclick=requestAutoAlign;$("autoAlignMain").onclick=requestAutoAlign;
$("aiCancel").onclick=async()=>{aiStopRequested=true;$("aiCancel").disabled=true;bridgeConnectCancel?.();try{if(aiJobId)await aiAPI("/api/cancel?id="+encodeURIComponent(aiJobId),{})}catch{}$("aiStatus").textContent="已要求停止，原字幕不變。"};
$("aiReview").onclick=aiReviewNext;
