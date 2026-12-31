const LAYOUT_KEY="celestial.workspace.v12";
const defaultLayout={left:true,right:true,time:true,leftW:250,rightW:295,timeH:220,folds:[]};
let layoutState={...defaultLayout},booting=true,dirty=false,draftTimer=null,dbPromise=null,restoring=false,draftAvailable=false,loopEnabled=false,playLoop=null,splitDrag=null,dropCount=0,waveMemo=null,pendingLayoutFrame=false,previewZoomFactor=1,expandedLayout=null;
function readLayout(){try{let raw=JSON.parse(localStorage.getItem(LAYOUT_KEY)||"null");if(raw&&typeof raw==="object")layoutState={...defaultLayout,...raw};layoutState.leftW=clamp(Number(layoutState.leftW)||250,180,520);layoutState.rightW=clamp(Number(layoutState.rightW)||295,220,520);layoutState.timeH=clamp(Number(layoutState.timeH)||220,140,Math.max(180,(window.innerHeight||800)*.6));if(!Array.isArray(layoutState.folds))layoutState.folds=[]}catch{layoutState={...defaultLayout}}}
function storeLayout(){try{localStorage.setItem(LAYOUT_KEY,JSON.stringify(layoutState))}catch{}}
function applyLayout(save=true){if(save&&expandedLayout){expandedLayout=null;controlState("expandWork","expand","放大工作區")}let root=document.documentElement;document.body?.classList.toggle("timelineCustom",layoutState.timeH!==defaultLayout.timeH);document.body?.classList.toggle("timeline-managed",!!layoutState.time);if(root?.style){root.style.setProperty("--leftW",layoutState.leftW+"px");root.style.setProperty("--rightW",layoutState.rightW+"px");root.style.setProperty("--timeH",layoutState.timeH+"px")}
 for(let [k,panel,grip,btn] of [["left","leftPanel","leftGrip","dockLeft"],["right","rightPanel","rightGrip","dockRight"],["time","timelinePanel","timeGrip","dockTime"]]){$(panel).classList.toggle("dock-off",!layoutState[k]);$(grip).classList.toggle("dock-off",!layoutState[k]);$(btn).classList.toggle("activeDock",!!layoutState[k]);$(btn).setAttribute?.("aria-pressed",String(!!layoutState[k]))}
 for(let section of document.querySelectorAll("#leftPanel .section[data-module]"))section.classList.toggle("folded",layoutState.folds.includes(section.dataset.module));if(save)storeLayout();if(!pendingLayoutFrame){pendingLayoutFrame=true;requestAnimationFrame(()=>{pendingLayoutFrame=false;fitPreview();drawTimeline()})}}
function toggleDock(k){layoutState[k]=!layoutState[k];applyLayout()}
for(let [btn,k] of [["dockLeft","left"],["dockRight","right"],["dockTime","time"],["hideLeft","left"],["hideRight","right"],["hideTime","time"]])$(btn).onclick=()=>{if(!recording)toggleDock(k)};
$("modeSubs").onclick=()=>{layoutState.left=false;layoutState.right=true;layoutState.time=true;tabTo("sub");applyLayout()};
$("modeView").onclick=()=>{let allHidden=!layoutState.left&&!layoutState.right&&!layoutState.time;layoutState.left=allHidden;layoutState.right=allHidden;layoutState.time=allHidden;applyLayout()};
$("resetLayout").onclick=()=>{layoutState={...defaultLayout,folds:[]};applyLayout()};
function initModules(){let i=0;for(let section of document.querySelectorAll("#leftPanel .section")){let h=section.querySelector?.("h3");if(!h)continue;let k=section.dataset.module||"section"+i;i++;section.dataset.module=k;h.dataset.fold="1";h.setAttribute("role","button");h.tabIndex=0;let toggle=()=>{if(layoutState.folds.includes(k))layoutState.folds=layoutState.folds.filter(x=>x!==k);else layoutState.folds.push(k);applyLayout()};h.onclick=toggle;h.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle()}}}}
for(let [id,key,sign,vertical] of [["leftGrip","leftW",1,false],["rightGrip","rightW",-1,false],["timeGrip","timeH",-1,true]]){let grip=$(id);grip.onpointerdown=e=>{if(recording)return;e.preventDefault();splitDrag={id,key,sign,vertical,start:vertical?e.clientY:e.clientX,base:vertical?$("timelinePanel").getBoundingClientRect().height:layoutState[key]};grip.classList.add("dragging");grip.setPointerCapture(e.pointerId)};grip.onpointermove=e=>{if(splitDrag?.id!==id)return;let d=splitDrag,pos=vertical?e.clientY:e.clientX,other=key==="leftW"?(layoutState.right?layoutState.rightW:0):(layoutState.left?layoutState.leftW:0),max=vertical?Math.max(180,(window.innerHeight||800)*.6):Math.max(220,Math.min(520,(window.innerWidth||1200)-other-230));layoutState[key]=Math.round(clamp(d.base+(pos-d.start)*sign,vertical?130:key==="leftW"?180:205,max));applyLayout(false)};let done=()=>{if(splitDrag?.id===id){splitDrag=null;grip.classList.remove("dragging");storeLayout();fitPreview();drawTimeline()}};grip.onpointerup=done;grip.onpointercancel=done}
function isFullPreview(){let p=$("previewPanel");return document.fullscreenElement===p||!!p.classList.contains?.("fullscreenFallback")}
function fullscreenChanged(){controlState("fullPreview",isFullPreview()?"screen-exit":"screen",isFullPreview()?"離開全螢幕 (F)":"全螢幕預覽 (F)");requestAnimationFrame(()=>{fitPreview();render(position)})}
async function toggleFullscreen(){let p=$("previewPanel");if(document.fullscreenElement===p){await document.exitFullscreen();return}if(p.classList.contains?.("fullscreenFallback")){p.classList.remove("fullscreenFallback");fullscreenChanged();return}try{if(!p.requestFullscreen)throw Error("不支援全螢幕 API");await p.requestFullscreen()}catch{p.classList.add("fullscreenFallback");fullscreenChanged()}}
$("previewZoom").onchange=()=>{previewZoomFactor=Number($("previewZoom").value)||1;fitPreview();let f=$("canvasFrame");f.scrollLeft=Math.max(0,($("canvasStage").clientWidth-f.clientWidth)/2);f.scrollTop=Math.max(0,($("canvasStage").clientHeight-f.clientHeight)/2)};
$("expandWork").onclick=()=>{if(recording)return;if(expandedLayout){layoutState={...expandedLayout};expandedLayout=null;controlState("expandWork","expand","放大工作區")}else{expandedLayout={...layoutState};layoutState.left=false;layoutState.right=false;layoutState.time=false;controlState("expandWork","collapse","還原工作區")}applyLayout(false)};
$("fullPreview").onclick=()=>toggleFullscreen();document.addEventListener?.("fullscreenchange",fullscreenChanged);$("timeline").ondblclick=e=>{let clip=e.target.closest?.(".clip[data-key]");if(clip&&!recording){if(clip.dataset.key.startsWith("l:")){startLayerRename(clip.dataset.key,clip);return}layoutState.right=true;applyLayout();showSelection(clip.dataset.key)}};
function formatSeek(t){let n=Math.round(Math.max(0,t)*1000),h=Math.floor(n/3600000),m=Math.floor(n/60000)%60,sec=Math.floor(n/1000)%60,ms=n%1000;return (h?String(h).padStart(2,"0")+":":"")+String(m).padStart(2,"0")+":"+String(sec).padStart(2,"0")+"."+String(ms).padStart(3,"0")}
function parseSeek(v){v=String(v).trim().replace(",",".");if(/^\d+(?:\.\d+)?$/.test(v))return Number(v);let xs=v.split(":").map(Number);return xs.length>=2&&xs.length<=3&&xs.every(x=>Number.isFinite(x)&&x>=0)?xs.reduce((a,x)=>a*60+x,0):NaN}
function updateCueDisplay(){let s=currentCaption(position),el=$("captionNow");el.textContent=s?s.text.replace(/\n/g," / "):"目前無字幕";el.classList.toggle("active",!!s);if(document.activeElement!==$("seekTime"))$("seekTime").value=formatSeek(position);if(tab==="sync")$("syncClock").textContent=formatSeek(position)}
$("seekTime").onchange=()=>{let t=parseSeek($("seekTime").value);if(Number.isFinite(t)){seek(t);$("seekTime").value=formatSeek(position)}else{$("seekTime").value=formatSeek(position);status("請輸入秒數或 mm:ss.mmm 格式")}};
$("seekTime").onkeydown=e=>{if(e.key==="Enter"){$("seekTime").blur();e.preventDefault()}};
function cueJump(dir){let ss=[...P.subtitles].sort((a,b)=>a.start-b.start);if(!ss.length)return;let q=dir>0?ss.find(s=>s.start>position+.015):ss.filter(s=>s.start<position-.015).at(-1);if(q){seek(q.start);let key="s:"+ensureSubId(q);selection.clear();selection.add(key);selectedSub=P.subtitles.indexOf(q);renderSubList();refreshClipSelection()}}
$("prevCue").onclick=()=>cueJump(-1);$("nextCue").onclick=()=>cueJump(1);
function loopSpan(){if(!loopEnabled)return null;let clips=[...selection].map(k=>clipRange(k)).filter(Boolean);if(!clips.length){let s=P.subtitles.find(s=>position>=s.start&&position<s.end);return s?{start:s.start,end:s.end}:{start:0,end:duration()}}let start=clamp(Math.min(...clips.map(s=>s.start)),0,duration()),end=clamp(Math.max(...clips.map(s=>s.end)),0,duration());return end-start>.05?{start,end}:null}
function toggleLoop(){loopEnabled=!loopEnabled;$("loopCue").classList.toggle("activeDock",loopEnabled);$("loopCue").setAttribute?.("aria-pressed",String(loopEnabled));let r=loopSpan();if(playing)playLoop=r;status(loopEnabled?(r?"循環播放："+formatSeek(r.start)+" → "+formatSeek(r.end):"循環已啟用"):"已關閉循環播放")}
$("loopCue").onclick=toggleLoop;$("quickExport").onclick=()=>requestOutput("preview");
$("helpKeys").onclick=()=>$("helpDialog").classList.add("show");$("closeHelp").onclick=()=>$("helpDialog").classList.remove("show");
function editorTextFocus(){let el=document.activeElement;return !!(el?.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(el?.tagName))}
function editorDialogOpen(){return ["helpDialog","lyricDialog","nextSongDialog","outputDialog","draftDialog"].some(id=>$(id).classList.contains("show"))}
function handleEditorKey(e){
  if(e.defaultPrevented||e.isComposing)return;let key=String(e.key||"").toLowerCase(),control=e.ctrlKey||e.metaKey;
  if(key==="escape"){if(boxDrag){e.preventDefault();finishTrackBox(true);return}if(pendingOutput){e.preventDefault();if(!pendingOutput.busy)closeOutput(false);return}if($("helpDialog").classList.contains("show"))$("helpDialog").classList.remove("show");if($("draftDialog").classList.contains("show"))$("draftDialog").classList.remove("show");else if($("previewPanel").classList.contains("fullscreenFallback"))toggleFullscreen();else if(!editorTextFocus()&&!editorDialogOpen())clearEditorSelection();return}
  if(editorDialogOpen()||boxDrag)return;
  if(control&&key==="s"&&!recording){e.preventDefault();$("save").click();return}
  if(editorTextFocus()||recording)return;
  if(control){
    if(key==="z"){e.preventDefault();if(!e.repeat)(e.shiftKey?redoEdit():undoEdit());return}
    if(key==="y"){e.preventDefault();if(!e.repeat)redoEdit();return}
    if(key==="b"){e.preventDefault();if(!e.repeat)splitSelected();return}
    if(key==="c"&&selection.size){e.preventDefault();copySelection();return}
    if(key==="v"&&clipClipboard){e.preventDefault();if(!e.repeat)pasteClipboard();return}
    if(key==="d"&&selection.size){e.preventDefault();if(!e.repeat)duplicateSelection();return}
    if(key==="a"){e.preventDefault();selection.clear();for(let k of selectionKeys())selection.add(k);let primary=primarySelection();if(primary)showSelection(primary);return}
    return;
  }
  if(key==="f2"){let k=primarySelection();if(k?.startsWith("l:")){e.preventDefault();startLayerRename(k)}return}
  if(e.altKey&&(key==="arrowup"||key==="arrowdown")){let k=primarySelection(),l=k&&itemFor(k)?.obj;if(k?.startsWith("l:")&&validLane(l?.lane)){e.preventDefault();reorderVisualLane(l.lane,l.lane+(key==="arrowup"?-1:1))}return}
  if(key==="delete"){if(selection.size){e.preventDefault();if(!e.repeat)deleteSelected()}return}
  if(e.code==="Space"||key===" "){if(document.activeElement?.tagName!=="BUTTON"){e.preventDefault();if(!e.repeat)startPlay()}return}
  if(key==="f"){e.preventDefault();toggleFullscreen()}else if(key==="l"){e.preventDefault();toggleLoop()}else if(key==="arrowleft"||key==="arrowright"){e.preventDefault();let dir=key==="arrowright"?1:-1;if(e.altKey)cueJump(dir);else seek(position+dir*(e.shiftKey?1:.1))}else if(key==="home"){e.preventDefault();seek(0)}else if(key==="end"){e.preventDefault();seek(duration())}
}
window.addEventListener("keydown",handleEditorKey);
// Audio waveform under the actual audio clip (not part of video output).
function drawTimelineWave(root,span){if(!audioBuffer||!span.length)return;let d=root.children?.[0];if(!d)return;let cv=document.createElement("canvas");cv.className="waveMini";cv.width=480;cv.height=22;let c=cv.getContext?.("2d");if(!c)return;let N=cv.width,rate=audioBuffer.sampleRate,ch=audioBuffer.getChannelData(0);if(!waveMemo||waveMemo.buffer!==audioBuffer||waveMemo.offset!==span.offset||waveMemo.length!==span.length){let env=[];for(let i=0;i<N;i++){let a=Math.floor((span.offset+i/N*span.length)*rate),b=Math.min(ch.length,Math.floor((span.offset+(i+1)/N*span.length)*rate)),peak=0;let step=Math.max(1,Math.floor((b-a)/80));for(let j=a;j<b;j+=step)peak=Math.max(peak,Math.abs(ch[j]||0));env.push(peak)}waveMemo={buffer:audioBuffer,offset:span.offset,length:span.length,env}}c.strokeStyle="#b8e4d4";c.lineWidth=1;c.beginPath();for(let i=0;i<N;i++){let h=Math.max(.5,waveMemo.env[i]*11);c.moveTo(i+.5,11-h);c.lineTo(i+.5,11+h)}c.stroke();d.prepend?.(cv)}
// Local-only draft recovery. No network and no changes to the downloaded project.
let draftSlot="draft:"+uid(),draftRows=[];
function newDraftSlot(){clearTimeout(draftTimer);draftSlot="draft:"+uid()}
function openDraftDB(){if(typeof indexedDB==="undefined")return Promise.reject(Error("瀏覽器不支援本機草稿"));if(!dbPromise){dbPromise=new Promise((resolve,reject)=>{let req=indexedDB.open("celestial_drafts_v1",2);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("drafts"))req.result.createObjectStore("drafts");if(!req.result.objectStoreNames.contains("draftMeta"))req.result.createObjectStore("draftMeta")};req.onsuccess=()=>resolve(req.result);req.onerror=()=>{dbPromise=null;reject(req.error||Error("無法開啟草稿庫"))};req.onblocked=()=>{$("recoveryIndicator").textContent="請關閉舊版分頁以更新草稿庫"}})}return dbPromise}
async function draftList(){
 let db=await openDraftDB();return new Promise((resolve,reject)=>{let tx=db.transaction(["drafts","draftMeta"],"readonly"),meta=tx.objectStore("draftMeta").getAll(),old=tx.objectStore("drafts").get("latest");tx.oncomplete=()=>{let rows=meta.result||[];if(old.result)rows.push({key:"latest",name:old.result.project?.name||"舊版草稿",time:old.result.time||0});resolve(rows.sort((a,b)=>b.time-a.time))};tx.onerror=()=>reject(tx.error)})
}
async function readDraft(key=null){if(!key){let rows=await draftList();key=rows[0]?.key;if(!key)return null}let db=await openDraftDB();return new Promise((resolve,reject)=>{let req=db.transaction("drafts","readonly").objectStore("drafts").get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)})}
async function writeDraft(snapshot=null,key=draftSlot){
 if(!snapshot){if(booting||restoring||recording)return;snapshot={project:projectCopy(P),position,time:Date.now()}}
 try{let db=await openDraftDB();await new Promise((resolve,reject)=>{let tx=db.transaction(["drafts","draftMeta"],"readwrite");tx.objectStore("drafts").put(snapshot,key);tx.objectStore("draftMeta").put({key,name:snapshot.project.name||snapshot.project.audio?.name||"未命名",time:snapshot.time},key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});draftAvailable=true;$("restoreDraft").disabled=false;if(key===draftSlot)$("recoveryIndicator").textContent="本機草稿已更新";return true}catch(e){$("recoveryIndicator").textContent="本機草稿不可用，請手動儲存";return false}
}
function flushDirtyDraft(){clearTimeout(draftTimer);return dirty?writeDraft({project:projectCopy(P),position,time:Date.now()},draftSlot):Promise.resolve(true)}
function queueDraft(){clearTimeout(draftTimer);if(typeof indexedDB!=="undefined"){let key=draftSlot,project=P;draftTimer=setTimeout(()=>{if(key===draftSlot&&project===P)writeDraft()},1800)}else $("recoveryIndicator").textContent="本機草稿不可用"}
function markChanged(group=null){if(booting||restoring){if(historyProject!==P)resetEditHistory();return}rememberEdit(group);dirty=true;$("saveIndicator").textContent="● 尚未儲存";$("saveIndicator").classList.add("dirty");queueDraft()}
function markClean(label="已儲存"){dirty=false;$("saveIndicator").textContent=label;$("saveIndicator").classList.remove("dirty")}
window.addEventListener("beforeunload",e=>{if(dirty||backgroundJob||recording){e.preventDefault();e.returnValue=""}});
let newOriginal=$("new").onclick;$("new").onclick=()=>{let prior=P;newOriginal();if(P!==prior){clearTimeout(draftTimer);markClean("新專案");loopEnabled=false;$("loopCue").classList.remove("activeDock")}};
let openOriginal=$("open").onclick;$("open").onclick=()=>{if(!dirty||confirm("目前專案尚未手動儲存，確定開啟其他專案？"))openOriginal()};
let openFileOriginal=$("fileOpen").onchange;$("fileOpen").onchange=async()=>{let old=P;await openFileOriginal();if(P!==old){markClean("已開啟專案");loopEnabled=false;$("loopCue").classList.remove("activeDock")}};
$("restoreDraft").onclick=async()=>{try{draftRows=await draftList();if(!draftRows.length){status("尚無可復原草稿");return}let el=$("draftChoice");el.replaceChildren();for(let d of draftRows){let o=document.createElement("option");o.value=d.key;o.textContent=(d.name||"未命名")+" · "+new Date(d.time).toLocaleString();el.append(o)}el.value=draftRows[0].key;$("draftDialog").classList.add("show")}catch(e){status("讀取草稿失敗："+e.message)}};
$("draftCancel").onclick=()=>$("draftDialog").classList.remove("show");
$("draftDelete").onclick=async()=>{let key=$("draftChoice").value;if(!key||!confirm("刪除這份本機草稿？不影響已儲存的專案檔。"))return;try{let db=await openDraftDB();await new Promise((resolve,reject)=>{let tx=db.transaction(["drafts","draftMeta"],"readwrite");tx.objectStore("drafts").delete(key);tx.objectStore("draftMeta").delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});if(key===draftSlot)newDraftSlot();$("draftDialog").classList.remove("show");await inspectDraft();if(draftAvailable)$("restoreDraft").click();status("已刪除選取草稿")}catch(e){status("草稿刪除失敗："+e.message)}};
$("draftRestore").onclick=async()=>{if(dirty&&!confirm("目前畫面尚未手動儲存，確定復原本機草稿？"))return;let d;try{d=await readDraft($("draftChoice").value);if(!d)throw Error("草稿不存在");pause();await openProjectTransaction(d.project,d.position);markClean("已復原草稿");$("draftDialog").classList.remove("show");status("已復原 "+new Date(d.time).toLocaleString()+" 的草稿")}catch(e){status("草稿復原失敗："+e.message)}};
async function inspectDraft(){try{let rows=await draftList();draftAvailable=!!rows.length;$("restoreDraft").disabled=!draftAvailable;$("recoveryIndicator").textContent=rows.length?"有 "+rows.length+" 份可復原草稿":"本機草稿待建立"}catch{$("restoreDraft").disabled=true;$("recoveryIndicator").textContent="本機草稿不可用"}}
// Drag-drop batching: first image creates the cover; additional images are overlays.
function fileKind(f){let name=f.name.toLowerCase(),type=f.type||"";return /\.srt$/.test(name)?"srt":/\.txt$/.test(name)?"lyrics":type.startsWith("audio/")||/\.(mp3|wav|m4a|flac|ogg|aac|wma)$/.test(name)?"audio":type.startsWith("image/")||/\.(png|jpe?g|webp|gif|bmp)$/.test(name)?"image":null}
async function validImageData(f){let data=await asData(f);await new Promise((resolve,reject)=>{let im=new Image();im.onload=resolve;im.onerror=()=>reject(Error("圖片格式無法讀取"));im.src=data});return data}
let batchGeneration=0;
async function batchImport(files){
 if(recording||!files.length)return;let project=P,token=++batchGeneration,grouped={audio:[],srt:[],lyrics:[],image:[]},failed=[],lyricsText=null,images=[],subs=null,asset=null,audioData=null,audioFile=null;
 let guard=()=>{if(P!==project||token!==batchGeneration||recording)throw new DOMException("專案或批次匯入已變更，取消此批次","AbortError")};
 for(let f of files){let k=fileKind(f);if(k)grouped[k].push(f);else failed.push(f.name+"（不支援）")}
 if((P.audio&&grouped.audio.length||P.subtitles.length&&grouped.srt.length)&&!confirm("多檔匯入將替換目前音樂／字幕（圖片會新增），是否繼續？"))return;
 pause();status("正在匯入 "+files.length+" 個檔案…");
 try{
  if(grouped.srt.length){let f=grouped.srt[0];try{subs=parseSrt(await decodeSubtitleFile(f));if(!subs.length){subs=null;throw Error("無有效字幕")}}catch(e){failed.push(f.name+"："+e.message)}for(let extra of grouped.srt.slice(1))failed.push(extra.name+"（每專案一份 SRT）")}
  if(grouped.lyrics.length){if(grouped.srt.length){for(let f of grouped.lyrics)failed.push(f.name+"（同批次已選 SRT；TXT 請另外匯入）")}else{let f=grouped.lyrics[0];try{lyricsText=await decodeSubtitleFile(f);if(!lyricsText.trim()){lyricsText=null;throw Error("空白文字")}}catch(e){failed.push(f.name+"："+e.message)}for(let f of grouped.lyrics.slice(1))failed.push(f.name+"（每次只匯入一份歌詞）")}}
  for(let f of grouped.image){guard();try{images.push({name:f.name,data:await validImageData(f)})}catch(e){failed.push(f.name+"："+e.message)}}
  guard();
  if(grouped.audio.length){audioFile=grouped.audio[0];try{audioData=await asData(audioFile);guard();asset=await prepareAudioData(audioData)}catch(e){if(e.name==="AbortError")throw e;failed.push(audioFile.name+"："+e.message)}for(let extra of grouped.audio.slice(1))failed.push(extra.name+"（每專案只支援一首音樂）")}
  guard();let n=0;beginEdit();
  if(asset){commitAudioData(asset);P.audio={name:audioFile.name,data:audioData,start:0,offset:0,length:audioBuffer.duration};n++}
  if(subs){P.subtitles=subs;selectedSub=0;selection.clear();n++}
  if(lyricsText!==null)n++;
  for(let f of images){let bg=P.layers.find(l=>l.type==="background"&&!l.data);if(bg){bg.data=f.data;bg.name=f.name;selected=bg.id}else{let l=baseLayer("image",{name:f.name,data:f.data,fit:"contain"});P.layers.push(l);selected=l.id}n++}
  updateProjectUI();status("已匯入 "+n+" 個檔案"+(failed.length?"；略過："+failed.join("、"):""));
  if(failed.length)alert("部分檔案未匯入：\n"+failed.join("\n"));if(lyricsText!==null)showLyricsDialog(lyricsText);
 }catch(e){status(e.message||"批次匯入已取消，原專案未變更")}
}

$("importBatch").onclick=()=>{if(!recording)$("fileBatch").click()};$("fileBatch").onchange=async()=>{let files=Array.from($("fileBatch").files||[]);$("fileBatch").value="";await batchImport(files)};
function hasFiles(e){return Array.from(e.dataTransfer?.types||[]).includes("Files")}
window.addEventListener("dragenter",e=>{if(!hasFiles(e)||recording)return;e.preventDefault();dropCount++;$("dropzone").classList.add("show")});
window.addEventListener("dragover",e=>{if(hasFiles(e)){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect=recording?"none":"copy"}});
window.addEventListener("dragleave",e=>{if(hasFiles(e)){dropCount=Math.max(0,dropCount-1);if(!dropCount)$("dropzone").classList.remove("show")}});
window.addEventListener("drop",e=>{if(!hasFiles(e))return;e.preventDefault();dropCount=0;$("dropzone").classList.remove("show");if(!recording)batchImport(Array.from(e.dataTransfer.files||[]))});
function finishBoot(){readLayout();initModules();applyLayout(false);booting=false;resetEditHistory();markClean("新專案");inspectDraft();fullscreenChanged()}
