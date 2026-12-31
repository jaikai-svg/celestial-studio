const TRACK_LABEL_WIDTH=156;
let anchorKey=null,rangeDrag=null,previewDrag=null,trackDrag=null,boxDrag=null,timelineZoom=1,timelineLaneSignature="";
// V1.4.1: shared, bounded edit history; media data and decoded buffers are referenced, not re-encoded.
let editHistory=[],redoHistory=[],lastEdit=null,historyProject=null,historyApplying=false,historyGroup=null,clipClipboard=null;
function projectCopy(p){return {...p,audio:p.audio?{...p.audio}:null,subtitleStyle:{...p.subtitleStyle},layers:p.layers.map(l=>({...l})),subtitles:p.subtitles.map(q=>({...q}))}}
function shallowEqual(a,b){if(a===b)return true;if(!a||!b)return false;let ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>Object.hasOwn(b,k)&&a[k]===b[k])}
function projectEqual(a,b){
  let keys=Object.keys(a).filter(k=>!["audio","subtitleStyle","layers","subtitles"].includes(k));
  let other=Object.keys(b).filter(k=>!["audio","subtitleStyle","layers","subtitles"].includes(k));
  return keys.length===other.length&&keys.every(k=>Object.hasOwn(b,k)&&a[k]===b[k])&&shallowEqual(a.audio,b.audio)&&shallowEqual(a.subtitleStyle,b.subtitleStyle)&&
    a.layers.length===b.layers.length&&a.layers.every((l,i)=>shallowEqual(l,b.layers[i]))&&a.subtitles.length===b.subtitles.length&&a.subtitles.every((q,i)=>shallowEqual(q,b.subtitles[i]));
}
function captureEdit(){
  P.subtitles.forEach(ensureSubId);timelineGroups();
  return {project:projectCopy(P),buffer:audioBuffer,original:originalAudioBuffer||audioBuffer,keys:[...selection],selected,sub:P.subtitles[selectedSub]?.sid??null,anchor:anchorKey,position,tab,
    sync:{order:[...syncOrder],cursor:syncCursor,open:syncOpenId,anchors:clone(syncAnchors)}};
}
function refreshHistoryButtons(){let canUndo=editHistory.length>0,canRedo=redoHistory.length>0;for(let id of ["syncUndo","undoMain"]){let b=$(id);if(b)b.disabled=recording||!canUndo}let r=$("redoMain");if(r)r.disabled=recording||!canRedo}
function resetEditHistory(){editHistory=[];redoHistory=[];historyGroup=null;historyProject=P;lastEdit=captureEdit();refreshHistoryButtons()}
function rememberEdit(group=null){
  if(historyApplying)return;
  if(historyProject!==P||!lastEdit){resetEditHistory();return}
  let next=captureEdit(),changed=!projectEqual(lastEdit.project,next.project)||lastEdit.buffer!==next.buffer;
  if(changed){if(!group||historyGroup!==group){editHistory.push(lastEdit);if(editHistory.length>60)editHistory.shift()}redoHistory=[];lastEdit=next;historyGroup=group}
  else if(!group){lastEdit=next;historyGroup=null}
  refreshHistoryButtons();
}
function beginEdit(){if(historyApplying)return;if(historyProject!==P||!lastEdit)resetEditHistory();else{rememberEdit();lastEdit=captureEdit()}historyGroup=null}
function closeHistoryGroup(){historyGroup=null}
function restoreEdit(entry){
  invalidateAudioWork();pause();historyApplying=true;
  try{P=projectCopy(entry.project);historyProject=P;audioBuffer=entry.buffer;originalAudioBuffer=entry.original||entry.buffer;analysisCache.clear();waveMemo=null;
    selection.clear();for(let k of entry.keys)if(itemFor(k))selection.add(k);
    selected=entry.selected;selectedSub=P.subtitles.findIndex(q=>q.sid===entry.sub);anchorKey=entry.anchor;position=clamp(entry.position,0,duration());tab=entry.tab;
    syncViewProject=P;syncQueueSignature=P.subtitles.map(ensureSubId).sort().join("|");syncOrder=entry.sync.order.filter(id=>P.subtitles.some(q=>q.sid===id));
    if(syncOrder.length!==P.subtitles.length)syncOrder=P.subtitles.map(ensureSubId);
    syncCursor=clamp(entry.sync.cursor,0,Math.max(0,syncOrder.length-1));syncOpenId=entry.sync.open;syncAnchors=clone(entry.sync.anchors);syncIssues=[];renderAnchorInfo();
    updateProjectUI();tabTo(tab);if(selection.size&&selection.has("a")&&selected==null&&selectedSub<0)showSelection("a");
    lastEdit=captureEdit();historyGroup=null;
  }finally{historyApplying=false;refreshHistoryButtons()}
}
function undoEdit(){if(recording||rangeDrag||previewDrag)return false;rememberEdit();if(!editHistory.length){status("沒有可復原的操作");return false}redoHistory.push(captureEdit());let h=editHistory.pop();restoreEdit(h);status("已復原上一次操作 · 可繼續 Ctrl+Z");return true}
function redoEdit(){if(recording||rangeDrag||previewDrag)return false;rememberEdit();if(!redoHistory.length){status("沒有可重做的操作");return false}editHistory.push(captureEdit());let h=redoHistory.pop();restoreEdit(h);status("已重做操作");return true}
$("undoMain").onclick=()=>undoEdit();$("redoMain").onclick=()=>redoEdit();
function focusTimeline(){if(document.activeElement!==$("timeline"))document.activeElement?.blur?.();$("timeline").focus?.({preventScroll:true})}
function clearEditorSelection(){selection.clear();selected=null;selectedSub=-1;anchorKey=null;renderLayers();renderSubList();renderProperties();refreshClipSelection();render(position)}
function primarySelection(){return [...selection].filter(k=>itemFor(k)).at(-1)}
function deleteSelected(keys=[...selection]){
  if(recording||rangeDrag||previewDrag)return false;
  let chosen=new Set(keys.filter(k=>itemFor(k)));if(!chosen.size)return false;if(chosen.has("a"))pause();beginEdit();
  if(chosen.has("a")){invalidateAudioWork();P.audio=null;audioBuffer=null;originalAudioBuffer=null;analysisCache.clear();waveMemo=null}
  P.layers=P.layers.filter(l=>!chosen.has("l:"+l.id));P.subtitles=P.subtitles.filter(q=>!chosen.has("s:"+ensureSubId(q)));
  for(let k of chosen)selection.delete(k);selected=null;selectedSub=-1;anchorKey=null;normalizeAndRefresh();
  let primary=primarySelection();if(primary)showSelection(primary);status("已刪除 "+chosen.size+" 個片段 · Ctrl+Z 復原");return true
}
// Subtitle text split uses grapheme boundaries and favors a nearby natural break.
function splitSubtitleText(text,fraction){
 let chars=typeof Intl.Segmenter==="function"?[...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(String(text))].map(x=>x.segment):Array.from(String(text));
 if(chars.length<2)return null;
 let first=chars.findIndex(c=>c.trim()),last=chars.findLastIndex(c=>c.trim());if(first===last||first<0)return null;
 let ideal=clamp(Math.round(chars.length*fraction),first+1,last),at=ideal,best=Infinity;
 for(let n=first+1;n<=last;n++){let natural=/[\s，。！？、；：,.!?;:]/u.test(chars[n-1])||/\s/u.test(chars[n]);let score=Math.abs(n-ideal)-(natural?1.1:0);if(score<best){best=score;at=n}}
 return [chars.slice(0,at).join(""),chars.slice(at).join("")];
}
function lyricSourceIds(){let q=P.subtitles;return q.every(x=>Number.isFinite(x.lyricOrder))&&new Set(q.map(x=>x.lyricOrder)).size===q.length?[...q].sort((a,b)=>a.lyricOrder-b.lyricOrder).map(ensureSubId):null}
function assignLyricOrder(ids){if(!ids)return;let m=new Map(P.subtitles.map(q=>[ensureSubId(q),q]));ids.forEach((id,i)=>{if(m.has(id))m.get(id).lyricOrder=i})}
function insertLyricByTime(ids,cue){if(!ids)return;let nearest=-1,best=-Infinity;for(let i=0;i<ids.length;i++){let q=P.subtitles.find(s=>s.sid===ids[i]);if(q&&q.start<=cue.start&&q.start>=best){best=q.start;nearest=i}}ids.splice(nearest+1,0,cue.sid)}
function splitSelected(at=position){if(recording||rangeDrag||previewDrag||trackDrag)return false;let cut=Math.round(at*1000)/1000,eligible=[];for(let key of selection){let item=itemFor(key),r=clipRange(key);if(!item||!r||item.kind==="audio"||cut-r.start<.05||r.end-cut<.05)continue;let parts=item.kind==="subtitle"?splitSubtitleText(item.obj.text,(cut-r.start)/(r.end-r.start)):null;if(item.kind==="subtitle"&&!parts)continue;eligible.push({item,r,parts})}if(!eligible.length){status("將播放頭移到選取字幕或圖層內再切割；音樂維持單音軌。");return false}beginEdit();let keys=[],sourceIds=lyricSourceIds();for(let {item,r,parts} of eligible){let l=item.obj,right={...l,start:cut};l.end=cut;if(item.kind==="layer"){right.id=uid();let [a,b]=[Number.isFinite(l.animStart)?l.animStart:r.start,Number.isFinite(l.animEnd)?l.animEnd:r.end];Object.assign(l,{animStart:a,animEnd:b});Object.assign(right,{animStart:a,animEnd:b});P.layers.splice(P.layers.indexOf(l)+1,0,right);keys.push("l:"+right.id)}else{right.sid=uid();l.text=parts[0];right.text=parts[1];l.timingState=right.timingState="adjusted";P.subtitles.push(right);if(sourceIds)sourceIds.splice(sourceIds.indexOf(l.sid)+1,0,right.sid);delete l.aiPending;delete right.aiPending;delete l.aiReview;delete right.aiReview;for(let k of ["candidateStart","candidateEnd","markedStart","markedEnd","reviewKind"]){delete l[k];delete right[k]}keys.push("s:"+right.sid)}}assignLyricOrder(sourceIds);selection.clear();keys.forEach(k=>selection.add(k));anchorKey=keys.at(-1);normalizeAndRefresh();showSelection(anchorKey);status("已切割 "+eligible.length+" 個片段 · 右段已選取 · 字幕可調整分句 · Ctrl+Z 復原");return true}
$("splitClip").onclick=()=>splitSelected();
const OUTROS={gold:{title:"感謝收聽",sub:"仙音製所  ·  CELESTIAL STUDIO",color:"#f0d8a5",background:"#100e0c",font:"CS Noto Serif TC",particle:"ember",motion:"fade"},moon:{title:"下首歌見",sub:"謝謝你，聽到最後",color:"#f4f5ff",background:"#0d1625",font:"CS Iansui",particle:"mist",motion:"fade"},neon:{title:"THANKS FOR LISTENING",sub:"CELESTIAL STUDIO",color:"#a8eaff",background:"#0a1425",font:"CS Orbitron",particle:"meteor",motion:"reveal"}};
function addOutro(key){let preset=OUTROS[key];if(!preset||recording)return false;beginEdit();let existing=P.layers.filter(l=>l.outroPreset),D=duration(),last=Math.max(0,...P.subtitles.filter(subtitleVisible).map(q=>q.end)),start=Math.max(0,D-4,last),end=D;if(existing.length){let oldStart=Math.min(...existing.map(l=>l.start)),oldEnd=Math.max(...existing.map(l=>l.end));if(oldStart>=last&&oldEnd-oldStart>=2.5&&Math.abs(oldEnd-D)<.01){start=oldStart;end=oldEnd}P.layers=P.layers.filter(l=>!l.outroPreset)}if(end-start<2.5){start=Math.max(last,D);end=start+3.5;P.duration=end}let range={start,end,outroPreset:key},mask=baseLayer("mask",{...range,name:"片尾 · 暗幕",maskMode:"solid",color:preset.background,opacity:100,motion:"fadeInHold",fade:.5}),dust=baseLayer("particles",{...range,start:start+.3,name:"片尾 · 光塵",...PARTICLE_PRESETS[preset.particle],particleStyle:preset.particle,particleSpeed:.55,particleSeed:713,particleReactive:false,motion:"fade",fade:.7}),title=baseLayer("text",{...baseText(),...range,start:start+.5,name:"片尾 · 主標題",text:preset.title,font:preset.font,x:50,y:46,size:key==="neon"?(P.ratio==="9:16"?3.1:5.8):6.8,maxWidth:86,color:preset.color,stroke:0,shadow:10,weight:"700",motion:preset.motion,fade:.7,letter:key==="neon"?4:6}),sub=baseLayer("text",{...baseText(),...range,start:start+.65,name:"片尾 · 感謝字幕",text:preset.sub,font:"CS Noto Sans TC",x:50,y:57,size:2.5,maxWidth:86,weight:"400",color:preset.color,opacity:73,stroke:0,shadow:0,letter:2,motion:"fade",fade:.7});P.layers.push(mask,dust,title,sub);selection.clear();selection.add("l:"+title.id);selected=title.id;anchorKey="l:"+title.id;selectedSub=-1;updateProjectUI();showSelection(anchorKey);if(!playing)seek(start+.8);status("已套用片尾 · "+preset.title+" · "+(end-start).toFixed(1)+" 秒 · 四層可個別調整／Ctrl+Z 復原");return true}
$("outroPreset").onchange=()=>{let v=$("outroPreset").value;$("outroPreset").value="";if(v)addOutro(v)};
function copySelection(keys=[...selection]){
  let chosen=new Set(keys),items=[];
  // Visual order is preserved relative to the original project, not selection click order.
  for(let k of ["a",...P.layers.map(l=>"l:"+l.id),...P.subtitles.map(q=>"s:"+ensureSubId(q))]){
    if(!chosen.has(k))continue;let item=itemFor(k),range=clipRange(k);if(!item||!range||range.end<=range.start)continue;
    items.push({kind:item.kind,obj:{...item.obj},start:range.start,end:range.end,buffer:item.kind==="audio"?audioBuffer:null,original:item.kind==="audio"?(originalAudioBuffer||audioBuffer):null});
  }
  if(!items.length)return false;clipClipboard={items,origin:Math.min(...items.map(q=>q.start))};status("已複製 "+items.length+" 個片段 · Ctrl+V 貼到播放頭");return true;
}
function pasteClipboard(at=position,duplicate=false){
  if(recording||rangeDrag||previewDrag||!clipClipboard?.items.length)return false;
  let entries=clipClipboard.items,canPaste=entries.filter(q=>q.kind!=="audio"||(!P.audio&&q.buffer));
  if(!canPaste.length){status("專案只支援一首音樂；請先刪除原音軌再貼上音樂。");return false}
  pause();beginEdit();let startAt=Math.max(0,Number(at)||0),shift=duplicate?0:startAt-clipClipboard.origin,keys=[],endMax=0,sourceIds=lyricSourceIds();
  for(let e of canPaste){let start=Math.max(0,e.start+shift),end=start+(e.end-e.start),obj={...e.obj,start,end};endMax=Math.max(endMax,end);
    if(e.kind==="layer"){obj.id=uid();if(Number.isFinite(obj.animStart))obj.animStart+=shift;if(Number.isFinite(obj.animEnd))obj.animEnd+=shift;P.layers.push(obj);keys.push("l:"+obj.id)}
    else if(e.kind==="subtitle"){obj.sid=uid();obj.timingState="adjusted";delete obj.aiPending;delete obj.aiReview;for(let k of ["candidateStart","candidateEnd","markedStart","markedEnd","reviewKind"])delete obj[k];P.subtitles.push(obj);insertLyricByTime(sourceIds,obj);keys.push("s:"+obj.sid)}
    else{P.audio={...e.obj,start,length:end-start};audioBuffer=e.buffer;originalAudioBuffer=e.original||e.buffer;analysisCache.clear();waveMemo=null;keys.push("a")}
  }
  assignLyricOrder(sourceIds);if(Number(P.duration)>0&&endMax>P.duration)P.duration=endMax;
  selection.clear();for(let k of keys)selection.add(k);selected=null;selectedSub=-1;anchorKey=keys.at(-1);timelineGroups(duration(),keys);normalizeAndRefresh();if(keys.length)showSelection(keys.at(-1));
  status("已貼上 "+keys.length+" 個片段"+(entries.length>canPaste.length?"（原音樂已存在，略過音軌）":"")+" · Ctrl+Z 復原");return true
}
function duplicateSelection(keys=[...selection]){
  // Duplicate visuals and subtitles in-place; retain the previous clipboard.
  let old=clipClipboard,usable=keys.filter(k=>k!=="a");if(!usable.length){status("專案只保留一首音樂");return false}
  let ok=copySelection(usable)&&pasteClipboard(0,true);clipClipboard=old;return ok
}
function ensureSubId(s){return s.sid||(s.sid=uid())}
function audioSpan(){let a=P.audio;if(!a||!audioBuffer)return {start:0,end:0,offset:0,length:0};let offset=clamp(Number(a.offset)||0,0,audioBuffer.duration),start=Math.max(0,Number(a.start)||0),length=clamp(a.length==null?audioBuffer.duration-offset:Number(a.length),0,audioBuffer.duration-offset);return {start,end:start+length,offset,length}}
function scheduleAudio(dest,projectTime){if(!audioBuffer||!P.audio)return;const a=audioSpan();if(projectTime>=a.end||a.length<=0)return;let relative=Math.max(0,projectTime-a.start),delay=Math.max(0,a.start-projectTime);source=ensureAudio().createBufferSource();source.buffer=audioBuffer;source.connect(dest);source.start(ensureAudio().currentTime+delay,a.offset+relative,a.length-relative)}
function selectionKeys(){let a=[];if(P.audio&&audioBuffer)a.push("a");for(let s of P.subtitles)a.push("s:"+ensureSubId(s));for(let l of [...P.layers].reverse())a.push("l:"+l.id);return a}
function itemFor(k){if(k==="a")return P.audio?{kind:"audio",obj:P.audio,key:k}:null;if(k.startsWith("s:")){let s=P.subtitles.find(q=>ensureSubId(q)===k.slice(2));return s?{kind:"subtitle",obj:s,key:k}:null}if(k.startsWith("l:")){let l=P.layers.find(q=>q.id===k.slice(2));return l?{kind:"layer",obj:l,key:k}:null}return null}
function cleanSelection(){for(let k of selection)if(!itemFor(k))selection.delete(k);if(selected&&!P.layers.some(l=>l.id===selected))selected=null;if(selectedSub>=P.subtitles.length)selectedSub=-1;if(anchorKey&&!itemFor(anchorKey))anchorKey=null}
function updateSelectionCount(){let n=selection.size;$("selectionCount").textContent=n?n+" 項已選取":"未選取"}
function setSelection(k,e={}){if(e.shiftKey&&anchorKey){let seq=selectionKeys(),i=seq.indexOf(anchorKey),j=seq.indexOf(k);if(i>=0&&j>=0){if(!e.ctrlKey&&!e.metaKey)selection.clear();for(let x of seq.slice(Math.min(i,j),Math.max(i,j)+1))selection.add(x)}else selection.add(k)}else if(e.ctrlKey||e.metaKey){if(selection.has(k))selection.delete(k);else selection.add(k);anchorKey=k}else{if(!selection.has(k)||selection.size===1){selection.clear();selection.add(k)}anchorKey=k}updateSelectionCount()}
function revealSelectedTrack(k){
 if(!layoutState.time)return;let clip=[...document.querySelectorAll(".clip[data-key]")].find(e=>e.dataset.key===k),view=$("timelineView");if(!clip||!view?.getBoundingClientRect)return;let c=clip.getBoundingClientRect(),v=view.getBoundingClientRect(),top=v.top+22,bottom=v.bottom-3,scroll=Number(view.scrollTop)||0;if(c.top<top)view.scrollTop=Math.max(0,scroll+c.top-top);else if(c.bottom>bottom)view.scrollTop=Math.max(0,scroll+c.bottom-bottom)
}
function showSelection(k){if(!selection.has(k)&&selection.size)k=primarySelection();let i=k?itemFor(k):null;if(!i||!selection.has(k)){clearEditorSelection();return}if(i.kind==="layer"){selected=i.obj.id;selectedSub=-1;tabTo("layer")}else if(i.kind==="subtitle"){selected=null;selectedSub=P.subtitles.indexOf(i.obj);if(tab==="sync"){ensureSyncQueue();syncCursor=Math.max(0,syncOrder.indexOf(i.obj.sid));tabTo("sync")}else tabTo("sub")}else{tabTo("layer");selected=null;selectedSub=-1}
 renderLayers();renderSubList();renderProperties();refreshClipSelection();render(position);revealSelectedTrack(k);
 if(i.kind==="audio"){let r=$("propLayer");r.replaceChildren();title(r,"音樂剪裁（拖曳時間軸可直接調整）");let g=fieldGrid(r);let a=audioSpan();i.obj.start=a.start;i.obj.offset=a.offset;i.obj.length=a.length;addField(g,i.obj,"start","影片開始秒",{min:0,step:.01});addField(g,i.obj,"offset","音源起始秒",{min:0,max:audioBuffer.duration,step:.01});addField(g,i.obj,"length","播放長度（秒）",{min:.01,max:audioBuffer.duration,step:.01});title(r,"音源保留原檔，剪裁不改變原音訊。")}}
function applyMultiProperty(obj,k,val){if(selection.size<2||k==="name"||k==="text"||k==="data"||k==="id"||k==="type")return;let primary=[...selection].map(itemFor).find(i=>i?.obj===obj);if(!primary)return;for(let key of selection){let item=itemFor(key);if(item&&item.obj!==obj&&(Object.hasOwn(item.obj,k)||(k==="vizDesign"&&item.obj.type==="visualizer")||(["posterStyle","textWidth","textSlant","brandMarkStyle","textFx","textFxColor","textFxStrength"].includes(k)&&item.obj.type==="text")||(["imageFx","fxSpeed","fxStrength"].includes(k)&&["image","background"].includes(item.obj.type)))&&item.kind===primary.kind){if(primary.kind==="layer"&&item.obj.type!==obj.type&&!["x","y","opacity","scale","scaleX","scaleY","start","end","visible","motion","fade"].includes(k))continue;if(k==="vizDesign"&&val==="legacy"&&["mirror","ribbon","sleeve","player"].includes(item.obj.vizType))continue;item.obj[k]=val}}}
function timelinePixels(){return Math.max(1,$("timeline").clientWidth-TRACK_LABEL_WIDTH)}
function timelineLength(){return Math.max(0,Number($("timeline").dataset.length)||duration())}
function updatePlayhead(){let tl=$("timeline"),D=timelineLength(),x=TRACK_LABEL_WIDTH+clamp(position/D,0,1)*timelinePixels();$("playhead").style.left=x+"px";let view=$("timelineView");if(playing&&!recording&&!boxDrag&&view.clientWidth&&x>view.scrollLeft+view.clientWidth-32)view.scrollLeft=Math.max(0,x-view.clientWidth*.7)}
function trackButton(icon,label,fn){let b=document.createElement("button");b.className="icon-only track-control";b.dataset.icon=icon;b.title=label;b.setAttribute("aria-label",label);b.textContent=label;b.onclick=e=>{e?.stopPropagation?.();if(!recording)fn(e)};return b}
function selectTrack(row,e){if(!row.length)return;focusTimeline();let keys=row.map(c=>c.key);if(!e?.ctrlKey&&!e?.metaKey&&!e?.shiftKey)selection.clear();for(let key of keys)selection.add(key);anchorKey=keys[0];showSelection(keys[0])}
function makeTrack(label,group="audio",lane=0,clips=[]){let row=document.createElement("div");row.className="track";row.dataset.group=group;row.dataset.lane=lane;let lab=document.createElement("div");lab.className="track-label";let content=document.createElement("div");content.className="track-content";
 if(group==="layers"&&clips.length){let allVisible=clips.every(c=>c.obj.visible!==false),grip=trackButton("grip","拖曳調整圖層前後順序",()=>{});grip.className+=" track-grip";grip.onkeydown=e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();e.stopPropagation();reorderVisualLane(lane,lane+(e.key==="ArrowUp"?-1:1))}};lab.append(grip);let eye=trackButton(allVisible?"view":"eyeoff",allVisible?"隱藏此列圖層":"顯示此列圖層",()=>{beginEdit();for(let c of clips)c.obj.visible=!allVisible;updateProjectUI()});eye.setAttribute("aria-pressed",String(allVisible));lab.append(eye)}
 let name=document.createElement("button");name.className="track-name"+(group==="layers"&&clips.every(c=>c.obj.visible===false)?" hidden-layer":"");name.textContent=label;name.title=group==="layers"?(clips.length===1?label+" · 雙擊或 F2 重新命名":label+" · 雙擊個別片段命名"):label;name.onclick=e=>selectTrack(clips,e);if(group==="layers"&&clips.length===1)name.ondblclick=e=>{e.stopPropagation();startLayerRename(clips[0].key,lab)};lab.append(name);row.append(lab,content);$("tracks").append(row);return content}
function reorderVisualLane(from,to){if(recording||rangeDrag||previewDrag)return false;let rows=timelineGroups().layers;if(from===to||from<0||to<0||from>=rows.length||to>=rows.length)return false;beginEdit();let moved=rows.splice(from,1)[0];rows.splice(to,0,moved);rows.forEach((row,i)=>row.forEach(c=>c.obj.lane=i));let layout=new Map(rows.flatMap((row,i)=>row.map(c=>[c.obj.id,i])));P.layers.sort((a,b)=>(layout.get(b.id)??9999)-(layout.get(a.id)??9999));updateProjectUI();status("已調整圖層合成順序 · 上方為前景 · Ctrl+Z 復原");return true}
function startLayerRename(key,host=null){if(recording||!key?.startsWith("l:"))return false;let l=itemFor(key)?.obj;if(!l)return false;host=host||[...document.querySelectorAll(".clip[data-key]")].find(d=>d.dataset.key===key);if(!host||host.querySelector?.(".timeline-rename"))return false;let input=document.createElement("input");input.type="text";input.className="timeline-rename";input.value=l.name||"";input.maxLength=100;input.setAttribute("aria-label","重新命名圖層");let done=false;function finish(commit,refocus=true){if(done)return;done=true;let value=input.value.trim();input.remove();if(commit&&value&&value!==l.name&&P.layers.includes(l)){beginEdit();l.name=value;updateProjectUI();status("已重新命名圖層 · Ctrl+Z 復原")}if(refocus)focusTimeline()}input.onpointerdown=e=>e.stopPropagation();input.ondblclick=e=>e.stopPropagation();input.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"&&!e.isComposing){e.preventDefault();finish(true)}else if(e.key==="Escape"){e.preventDefault();finish(false)}};input.onblur=()=>finish(true,false);host.append(input);input.focus();input.select();return true}
function makeClip(root,key,start,end,label,cls,D){if(end<=start)return;let d=document.createElement("div");d.className="clip "+cls+(selection.has(key)?" selected":"")+(itemFor(key)?.obj.visible===false?" hidden-layer":"");d.dataset.key=key;d.style.left=start/D*100+"%";d.style.width=(end-start)/D*100+"%";d.title=label+" · "+start.toFixed(2)+"s – "+end.toFixed(2)+"s";let left=document.createElement("i"),right=document.createElement("i"),txt=document.createElement("span");left.className="edge left";left.dataset.edge="left";right.className="edge right";right.dataset.edge="right";txt.className="cliptext";txt.textContent=label;d.append(left,txt,right);root.append(d)}
function validLane(v){return Number.isInteger(v)&&v>=0&&v<1000}
function overlap(a,b){return a.start<b.end&&b.start<a.end}
function fixedLanes(items,moving=new Set(),visual=false){
  let rows=[],valid=items.filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start);
  const assigned=valid.filter(c=>validLane(c.obj.lane)&&!moving.has(c.key));
  const changed=valid.filter(c=>validLane(c.obj.lane)&&moving.has(c.key));
  const fresh=valid.filter(c=>!validLane(c.obj.lane)).sort(visual?(a,b)=>a.priority-b.priority:(a,b)=>a.start-b.start||a.priority-b.priority);
  function put(c,lane){while(rows.length<=lane)rows.push([]);rows[lane].push(c);c.obj.lane=lane}
  function free(c,lane){return !rows[lane]?.some(other=>overlap(c,other))}
  // Retain all pre-existing row numbers before allocating a conflicting moved item.
  let originalMax=Math.max(-1,...valid.map(c=>validLane(c.obj.lane)?c.obj.lane:-1));
  while(rows.length<=originalMax)rows.push([]);
  for(let c of [...assigned,...changed]){
    let lane=c.obj.lane;
    // Never auto-merge an assigned clip into another existing row.
    if(!free(c,lane))lane=rows.length;
    put(c,lane);
  }
  for(let c of fresh){let lane=0;
    if(visual&&!assigned.length&&!changed.length){
      // Legacy projects: top visible layers precede lower overlapping layers on first layout.
      for(let i=0;i<rows.length;i++)if(!free(c,i))lane=i+1;
    }else{while(!free(c,lane))lane++}
    put(c,lane);
  }
  if(!rangeDrag){rows=rows.filter(row=>row.length);if(visual)rows=orderVisualRows(rows);rows.forEach((row,i)=>row.forEach(c=>c.obj.lane=i))}return rows.map(row=>row.sort((a,b)=>a.start-b.start||a.priority-b.priority));
}
function orderVisualRows(rows){
 // Across occupied rows, every simultaneous pair must agree with the painter's order.
 // Preserve the order of unrelated rows; if legacy shared lanes form a cycle, separate
 // only the cyclic shared rows, never merge existing lanes automatically.
 for(let pass=0;pass<2;pass++){let n=rows.length,edges=rows.map(()=>new Set()),incoming=new Array(n).fill(0);
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)for(let x of rows[a])for(let y of rows[b])if(overlap(x,y)){let from=x.priority<y.priority?a:b,to=from===a?b:a;if(!edges[from].has(to)){edges[from].add(to);incoming[to]++}}
  let remaining=new Set(rows.map((_,i)=>i)),ordered=[];while(remaining.size){let i=[...remaining].find(k=>incoming[k]===0);if(i===undefined)break;remaining.delete(i);ordered.push(rows[i]);for(let k of edges[i])incoming[k]--}
  if(!remaining.size)return ordered;
  rows=rows.flatMap((row,i)=>remaining.has(i)&&row.length>1?row.map(c=>[c]):[row]);
 }return rows.sort((a,b)=>Math.min(...a.map(c=>c.priority))-Math.min(...b.map(c=>c.priority)));
}
function packSubtitleLanes(items,moving=new Set(),original=null){
 const rows=[],valid=items.filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start);
 const laneOf=c=>original?.has(c.key)?original.get(c.key):c.obj.lane;
 // Existing primary lanes have priority over a clip dragged earlier in time.
 // Within a lane, reserve stationary clips before moving ones. All clips still
 // take the lowest available row, so a truly cleared secondary clip returns.
 valid.sort((a,b)=>(validLane(laneOf(a))?laneOf(a):0)-(validLane(laneOf(b))?laneOf(b):0)
    ||Number(moving.has(a.key))-Number(moving.has(b.key))||a.start-b.start||a.priority-b.priority);
 for(let c of valid){
   let lane=0;while(rows[lane]?.some(other=>overlap(c,other)))lane++;
   if(!rows[lane])rows[lane]=[];rows[lane].push(c);c.obj.lane=lane
 }
 return rows.map(row=>row.sort((a,b)=>a.start-b.start||a.priority-b.priority))
}
function timelineGroups(D=duration(),movingKeys=[]){
  const prefix={background:"▣ ",text:"T ",image:"▧ ",mask:"▨ ",visualizer:"♫ ",particles:"✦ "};
  let subtitles=P.subtitles.map((q,i)=>({key:"s:"+ensureSubId(q),obj:q,start:q.start,end:q.end,label:q.text,cls:subtitleVisible(q)?"lyrics":"lyrics pending-lyric",priority:i}));
  let layers=[...P.layers].reverse().map((l,i)=>({key:"l:"+l.id,obj:l,start:Number(l.start)||0,end:Number(l.end)||D,label:prefix[l.type]+l.name,cls:["visualizer","particles"].includes(l.type)?"visualclip":"overlay",priority:i}));
  let moving=new Set(movingKeys.length?movingKeys:rangeDrag?.items.map(q=>q.key)||[]);
  return {sub:packSubtitleLanes(subtitles,moving,rangeDrag?.subtitleLanes),layers:fixedLanes(layers,moving,true)};
}
function requestLaneMove(items,targetLane){
  let first=items[0];if(!first||first.kind!=="layer"||!validLane(targetLane))return false;
  let group=items.filter(q=>q.kind===first.kind),drift=targetLane-first.lane;
  let target=new Map(group.map(q=>[q.key,q.lane+drift]));
  if([...target.values()].some(l=>!validLane(l)))return false;
  let active=group.map(q=>({key:q.key,range:clipRange(q.key),lane:target.get(q.key)}));
  for(let a of active){
    if(!a.range) return false;
    for(let k of selectionKeys()){
      if(k===a.key)continue;let other=clipRange(k);if(!other||other.kind!==a.range.kind)continue;
      let lane=target.has(k)?target.get(k):other.lane;
      if(lane===a.lane&&overlap(a.range,other))return false;
    }
  }
  for(let [k,lane] of target)itemFor(k).obj.lane=lane;
  return true;
}
function verticalLaneAt(y,kind){
  let group=kind==="subtitle"?"sub":kind==="layer"?"layers":null;if(!group)return null;
  for(let row of $("tracks").children){if(row.dataset.group!==group)continue;let rect=row.getBoundingClientRect();if(y>=rect.top&&y<rect.bottom)return Number(row.dataset.lane)}
  return null;
}
function laneSignature(groups){return JSON.stringify([groups.sub,groups.layers].map(rows=>rows.map(row=>row.map(c=>c.key))))}
function drawTimeline(fixedDuration=null){
  let D=fixedDuration??duration(),tl=$("timeline");tl.dataset.length=D;tl.style.width=(Math.max(1,timelineZoom)*100)+"%";$("tracks").replaceChildren();$("ruler").replaceChildren();
  let count=Math.max(5,Math.round(5*timelineZoom));for(let i=0;i<=count;i++){let sp=document.createElement("span");sp.textContent=hh(D*i/count);sp.style.left=(i/count*100)+"%";$("ruler").append(sp)}
  let span=audioSpan();if(audioBuffer&&P.audio){let a=makeTrack("♫ 音樂","audio",0,[{key:"a"}]);makeClip(a,"a",span.start,span.end,P.audio.name,"voice",D);drawTimelineWave(a,span)}
  let groups=timelineGroups(D);timelineLaneSignature=laneSignature(groups);
  for(let [i,row] of groups.sub.entries()){if(!row.length)continue;let root=makeTrack("CC 字幕 "+(i+1),"sub",i,row);for(let c of row)makeClip(root,c.key,c.start,c.end,c.label,c.cls,D)}
  for(let [i,row] of groups.layers.entries()){if(!row.length)continue;let root=makeTrack(row.length===1?row[0].obj.name:"圖層 "+(i+1)+" · "+row.length+" 項","layers",i,row);for(let c of row)makeClip(root,c.key,c.start,c.end,c.label,c.cls,D)}
  if(!$("tracks").children.length){let empty=document.createElement("div");empty.className="timeline-empty";empty.textContent="匯入素材或新增圖層即可開始剪輯";$("tracks").append(empty)}refreshClipSelection();updatePlayhead();
}
function refreshClipSelection(){for(let d of document.querySelectorAll(".clip[data-key]"))d.classList.toggle("selected",selection.has(d.dataset.key));for(let row of $("tracks").children)row.classList.toggle("track-picked",[...(row.querySelectorAll?.(".clip[data-key]")||[])].some(d=>selection.has(d.dataset.key)));updateSelectionCount()}
function clipRange(key,D=duration()){let i=itemFor(key);if(!i)return null;if(i.kind==="audio"){let a=audioSpan();return {key,start:a.start,end:a.end,offset:a.offset,originalEnd:a.end,kind:i.kind,total:audioBuffer.duration}}let o=i.obj;return {key,start:Number(o.start)||0,end:i.kind==="layer"?Number(o.end)||D:Number(o.end),originalEnd:o.end,kind:i.kind,lane:o.lane,timingState:o.timingState,animStart:o.animStart,animEnd:o.animEnd}}
function rangeDelta(items,mode,delta){let min=-Infinity,max=Infinity,minLength=.05;for(let o of items){if(mode==="move")min=Math.max(min,-o.start);else if(mode==="left"){min=Math.max(min,-o.start);max=Math.min(max,o.end-o.start-minLength);if(o.kind==="audio")min=Math.max(min,-o.offset)}else{min=Math.max(min,o.start+minLength-o.end);if(o.kind==="audio")max=Math.min(max,o.total-o.offset-(o.end-o.start))}}return clamp(delta,min,max)}
function applyRange(o,mode,delta){let i=itemFor(o.key);if(!i)return;let start=o.start,end=o.end,offset=o.offset;if(mode==="move"){start+=delta;end+=delta}else if(mode==="left"){start+=delta;if(o.kind==="audio")offset+=delta}else end+=delta;if(o.kind==="audio"){Object.assign(i.obj,{start,offset,length:end-start})}else{Object.assign(i.obj,{start,end});if(i.kind==="layer"&&mode==="move"){if(Number.isFinite(o.animStart))i.obj.animStart=o.animStart+delta;if(Number.isFinite(o.animEnd))i.obj.animEnd=o.animEnd+delta}if(i.kind==="subtitle"&&Math.abs(delta)>.00001)i.obj.timingState="adjusted"}return {start,end}}
function restoreRanges(items){for(let o of items){let i=itemFor(o.key);if(!i)continue;if(o.kind==="audio")Object.assign(i.obj,{start:o.start,offset:o.offset,length:o.end-o.start});else{Object.assign(i.obj,{start:o.start,end:o.originalEnd,lane:o.lane});if(i.kind==="layer"){if(Number.isFinite(o.animStart))i.obj.animStart=o.animStart;if(Number.isFinite(o.animEnd))i.obj.animEnd=o.animEnd}if(i.kind==="subtitle")i.obj.timingState=o.timingState}}}
function normalizeAndRefresh(){let current=P.subtitles[selectedSub];P.subtitles.sort((a,b)=>a.start-b.start);selectedSub=P.subtitles.indexOf(current);updateProjectUI()}
function snapDelta(raw,items,mode){if(!$("snap").checked)return raw;let v=Math.round(raw/.05)*.05;let primary=items[0],target=(mode==="right"?primary.end:primary.start)+v;let near=[0,position];for(let s of P.subtitles)if(!selection.has("s:"+ensureSubId(s)))near.push(s.start,s.end);for(let l of P.layers)if(!selection.has("l:"+l.id))near.push(l.start,l.end||duration());let threshold=clamp(timelineLength()/timelinePixels()*5,.015,.25),best=threshold;for(let x of near){let e=Math.abs(target-x);if(e<best){best=e;v=x-(mode==="right"?primary.end:primary.start)}}return v}
// Row-scoped marquee: selecting must not edit the project, seek, or interrupt playback.
function startTrackBox(e,content){
 let row=content.closest(".track"),group=row?.dataset.group,lane=row?.dataset.lane;
 e.preventDefault();e.stopPropagation();focusTimeline();
 if(!content.isConnected)content=[...$("tracks").children].find(r=>r.dataset.group===group&&r.dataset.lane===lane)?.querySelector(".track-content");
 if(!content)return;
 let rect=content.getBoundingClientRect();
 boxDrag={content,pointer:e.pointerId,x:e.clientX,start:clamp(e.clientX-rect.left,0,rect.width),latest:e.clientX,moved:false,add:e.ctrlKey||e.metaKey||e.shiftKey,initial:[...selection],anchor:anchorKey,frame:null};
 $("timeline").setPointerCapture(e.pointerId);
}
function updateTrackBox(clientX,scroll=false){
 let d=boxDrag;if(!d)return;if(!d.content.isConnected){finishTrackBox(true);return}
 d.latest=clientX;
 if(!d.moved&&Math.abs(clientX-d.x)<4)return;
 if(!d.moved){d.moved=true;d.overlay=document.createElement("div");d.overlay.className="track-marquee";d.content.append(d.overlay);$("timeline").classList.add("marquee-active")}
 let view=$("timelineView"),v=view.getBoundingClientRect();
 if(scroll){let left=v.left+TRACK_LABEL_WIDTH+18,right=v.right-18;let n=clientX<left?-Math.min(28,Math.max(2,(left-clientX)*.35)):clientX>right?Math.min(28,Math.max(2,(clientX-right)*.35)):0;if(n)view.scrollLeft+=n}
 let rect=d.content.getBoundingClientRect(),x=clamp(clientX-rect.left,0,rect.width),lo=Math.min(d.start,x),hi=Math.max(d.start,x);
 d.overlay.style.left=lo+"px";d.overlay.style.width=Math.max(1,hi-lo)+"px";
 selection.clear();if(d.add)for(let k of d.initial)if(itemFor(k))selection.add(k);
 for(let c of d.content.querySelectorAll(".clip[data-key]")){let r=c.getBoundingClientRect();if(r.right-rect.left>lo&&r.left-rect.left<hi&&itemFor(c.dataset.key))selection.add(c.dataset.key)}
 refreshClipSelection();
 if(d.frame===null&&typeof requestAnimationFrame==="function"){d.frame=requestAnimationFrame(()=>{if(boxDrag!==d)return;d.frame=null;let before=view.scrollLeft;let vr=view.getBoundingClientRect();if(d.latest<vr.left+TRACK_LABEL_WIDTH+18||d.latest>vr.right-18)updateTrackBox(d.latest,true);if(view.scrollLeft===before&&d.frame!==null){cancelAnimationFrame(d.frame);d.frame=null}})}
}
function finishTrackBox(cancel=false){
 let d=boxDrag;if(!d)return;boxDrag=null;if(d.frame!==null)cancelAnimationFrame(d.frame);d.overlay?.remove();$("timeline").classList.remove("marquee-active");
 if($("timeline").hasPointerCapture?.(d.pointer))$("timeline").releasePointerCapture(d.pointer);
 if(cancel){selection.clear();for(let k of d.initial)if(itemFor(k))selection.add(k);anchorKey=d.anchor;let primary=primarySelection();if(primary)showSelection(primary);else clearEditorSelection();return}
 if(!d.moved){if(!d.add)clearEditorSelection();let rect=$("timeline").getBoundingClientRect();seek(clamp((d.x-rect.left-TRACK_LABEL_WIDTH)/timelinePixels()*timelineLength(),0,duration()));return}
 let primary=primarySelection();if(primary){anchorKey=primary;showSelection(primary)}else clearEditorSelection();
 status("框選 "+selection.size+" 個片段 · 拖曳片段可一起調整");
}
$("timeline").onclick=null;
$("timeline").onpointerdown=e=>{if(recording||boxDrag||e.button!==0)return;if(e.target.classList?.contains("timeline-rename"))return;let grip=e.target.closest?.(".track-grip");if(grip?.className?.includes("track-grip")){let row=grip.closest(".track");if(row?.dataset.group==="layers"){e.preventDefault();focusTimeline();trackDrag={from:Number(row.dataset.lane),to:Number(row.dataset.lane)};$("timeline").setPointerCapture(e.pointerId)}return}let clip=e.target.closest?.(".clip[data-key]");if(!clip){if(e.target.closest?.(".track-label"))return;let content=e.target.closest?.(".track-content");if(content&&e.pointerType!=="touch"){startTrackBox(e,content);return}focusTimeline();if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)clearEditorSelection();let rect=$("timeline").getBoundingClientRect();seek(clamp((e.clientX-rect.left-TRACK_LABEL_WIDTH)/timelinePixels()*timelineLength(),0,duration()));return}e.preventDefault();e.stopPropagation();focusTimeline();let key=clip.dataset.key,setWas=selection.has(key),plain=!e.ctrlKey&&!e.metaKey&&!e.shiftKey;setSelection(key,e);showSelection(key);if((e.ctrlKey||e.metaKey)&&setWas&&!selection.has(key))return;if(!selection.has(key))return;let D=timelineLength(),items=[...selection].map(k=>clipRange(k,D)).filter(Boolean);if(!items.length)return;let main=items.find(x=>x.key===key);if(main)items=[main,...items.filter(x=>x!==main)];beginEdit();rangeDrag={key,subtitleLanes:new Map(P.subtitles.map(q=>["s:"+ensureSubId(q),q.lane])),mode:e.target.dataset.edge||"move",x:e.clientX,y:e.clientY,D,width:timelinePixels(),items,moved:false,delta:0,verticalTarget:null,collapseClick:plain&&selection.size>1};$("timeline").setPointerCapture(e.pointerId)};
$("timeline").onpointermove=e=>{
  if(boxDrag){if(e.pointerId===boxDrag.pointer)updateTrackBox(e.clientX);return}
  if(trackDrag){let lane=verticalLaneAt(e.clientY,"layer");if(lane!==null)trackDrag.to=lane;for(let row of $("tracks").children)row.classList.toggle("track-target",row.dataset.group==="layers"&&Number(row.dataset.lane)===trackDrag.to);return}if(!rangeDrag)return;let r=rangeDrag,raw=(e.clientX-r.x)/r.width*r.D,dy=Number.isFinite(e.clientY)&&Number.isFinite(r.y)?e.clientY-r.y:0;
  if(!r.moved&&Math.abs(e.clientX-r.x)<3&&Math.abs(dy)<10)return;if(!r.moved&&playing&&r.items.some(q=>q.kind==="audio")){r.resumeAudio=true;pause()}r.moved=true;
  let v=rangeDelta(r.items,r.mode,snapDelta(raw,r.items,r.mode));r.delta=v;
  for(let o of r.items){
    let item=itemFor(o.key);if(!item)continue;let range;
    if(Math.abs(v)<.00001&&o.kind!=="audio"){Object.assign(item.obj,{start:o.start,end:o.originalEnd});if(o.kind==="layer"){if(Number.isFinite(o.animStart))item.obj.animStart=o.animStart;if(Number.isFinite(o.animEnd))item.obj.animEnd=o.animEnd}if(o.kind==="subtitle")item.obj.timingState=o.timingState;range={start:o.start,end:o.end}}
    else range=applyRange(o,r.mode,v);
    if(!range)continue;
    let clip=[...document.querySelectorAll(".clip[data-key]")].find(x=>x.dataset.key===o.key);
    if(clip){clip.style.left=range.start/r.D*100+"%";clip.style.width=(range.end-range.start)/r.D*100+"%";clip.title=range.start.toFixed(2)+" – "+range.end.toFixed(2)}
  }
  if(r.mode==="move"&&Math.abs(dy)>=10){let lane=verticalLaneAt(e.clientY,r.items[0].kind);
    if(lane!==null&&requestLaneMove(r.items,lane))r.verticalTarget=lane;
  }
  let groups=timelineGroups(r.D,r.items.map(q=>q.key));
  if(laneSignature(groups)!==timelineLaneSignature)drawTimeline(r.D);
  render(position);status("拖曳 "+(r.mode==="move"?"移動":r.mode==="left"?"裁切左端":"裁切右端")+" · "+(v>=0?"+":"")+v.toFixed(2)+" 秒"+(r.verticalTarget!==null?" · 軌道 "+(r.verticalTarget+1):""));
};
function finishRange(e,cancel=false){if(trackDrag){let d=trackDrag;trackDrag=null;for(let row of $("tracks").children)row.classList.remove("track-target");if(!cancel)reorderVisualLane(d.from,d.to);return}if(!rangeDrag)return;let r=rangeDrag;rangeDrag=null;if(cancel){restoreRanges(r.items);for(let q of P.subtitles){let old=r.subtitleLanes?.get("s:"+ensureSubId(q));if(old!==undefined)q.lane=old}normalizeAndRefresh();if(r.resumeAudio)startPlay();return}if(r.moved){if(Math.abs(r.delta)<.00001&&r.items.every(o=>itemFor(o.key)?.obj.lane===o.lane))restoreRanges(r.items);else if(Number(P.duration)>0){let end=Math.max(...r.items.map(o=>clipRange(o.key,r.D)?.end||0));if(end>P.duration)P.duration=end}normalizeAndRefresh();showSelection(r.key);status("已調整 "+r.items.length+" 個片段 · "+r.delta.toFixed(2)+" 秒；Ctrl+Z 可復原")}else{if(r.collapseClick){selection.clear();selection.add(r.key);showSelection(r.key)}}if(r.resumeAudio)startPlay()}
$("timeline").onpointerup=e=>{if(boxDrag){if(e.pointerId===boxDrag.pointer){updateTrackBox(e.clientX);finishTrackBox()}return}finishRange(e)};$("timeline").onpointercancel=e=>{if(boxDrag){finishTrackBox(true);return}finishRange(e,true)};$("timeline").onlostpointercapture=e=>{if(boxDrag&&boxDrag.pointer===e.pointerId)finishTrackBox(true)};
$("timelineZoom").oninput=()=>{timelineZoom=Number($("timelineZoom").value);drawTimeline();let view=$("timelineView");view.scrollLeft=Math.max(0,TRACK_LABEL_WIDTH+position/timelineLength()*timelinePixels()-view.clientWidth*.5)};
$("selectAllSubs").onclick=()=>{selection.clear();for(let s of P.subtitles)selection.add("s:"+ensureSubId(s));selectedSub=P.subtitles.length?0:-1;tabTo("sub");renderSubList();refreshClipSelection()};
for(let id of ["subStart","subEnd"]){$(id).onchange=()=>{let s=P.subtitles[selectedSub];if(!s)return;let mode=id==="subStart"?"left":"right",D=duration(),key="s:"+ensureSubId(s),keys=selection.has(key)?[...selection].filter(k=>k.startsWith("s:")):[key],items=keys.map(k=>clipRange(k,D)).filter(Boolean),delta=Number($(id).value)-(mode==="left"?s.start:s.end);if(!Number.isFinite(delta))return;let v=rangeDelta(items,mode,delta);beginEdit();for(let o of items)applyRange(o,mode,v);timelineGroups(duration(),items.map(o=>o.key));normalizeAndRefresh();status("已同步調整 "+items.length+" 句字幕")}}
$("subDelete").onclick=()=>deleteSelected([...selection].filter(k=>k.startsWith("s:")).length?[...selection].filter(k=>k.startsWith("s:")):selectedSub>=0&&P.subtitles[selectedSub]?["s:"+ensureSubId(P.subtitles[selectedSub])]:[]);
$("deleteLayer").onclick=()=>deleteSelected([...selection].filter(k=>k.startsWith("l:")).length?[...selection].filter(k=>k.startsWith("l:")):selected?["l:"+selected]:[]);
$("clone").onclick=()=>duplicateSelection(selection.size?[...selection]:selected?["l:"+selected]:[]);
function previewDimensions(vw,vh,cw,ch,z=1){if(vw<=0||vh<=0||cw<=0||ch<=0)return null;let fit=Math.min(vw/cw,vh/ch),k=fit*Math.max(1,z);let width=Math.max(1,Math.floor(cw*k)),height=Math.max(1,Math.floor(ch*k));return {width,height,stageWidth:Math.max(vw,width),stageHeight:Math.max(vh,height)}}
function fitPreview(){let frame=$("canvasFrame"),stage=$("canvasStage");if(!frame||!stage)return;let d=previewDimensions(frame.clientWidth,frame.clientHeight,C.width,C.height,previewZoomFactor);if(!d)return;for(let [el,key,value] of [[C,"width",d.width],[C,"height",d.height],[stage,"width",d.stageWidth],[stage,"height",d.stageHeight]])if(el.style[key]!==value+"px")el.style[key]=value+"px";updateResizeBox()}
function imageRect(l,t){let im=imageFor(l.data);if(!im)return null;let W=C.width,H=C.height,m=animate(l,t),f=l.fit==="contain"?Math.min(W/im.width,H/im.height):Math.max(W/im.width,H/im.height);if(l.type==="image")f*=.45;f*=Number(l.scale)/100*m.z;let w=im.width*f*(l.scaleX??100)/100,h=im.height*f*(l.scaleY??100)/100;return{x:(Number(l.x)/100+m.dx)*W-w/2,y:(Number(l.y)/100+m.dy)*H-h/2,w,h}}
function updateResizeBox(){let box=$("resizeBox");if(!box)return;let l=P.layers.find(x=>x.id===selected);if(recording||playing||isFullPreview()||tab!=="layer"||!l||!["image","background"].includes(l.type)||!l.data){box.style.display="none";return}let b=imageRect(l,position);if(!b){box.style.display="none";return}let rr=C.getBoundingClientRect(),fr=$("canvasStage").getBoundingClientRect(),scaleX=rr.width/C.width,scaleY=rr.height/C.height;let x=rr.left-fr.left+b.x*scaleX,y=rr.top-fr.top+b.y*scaleY,w=b.w*scaleX,h=b.h*scaleY;let right=x+w,bottom=y+h;let minX=rr.left-fr.left+8,maxX=rr.right-fr.left-8,minY=rr.top-fr.top+8,maxY=rr.bottom-fr.top-8;x=clamp(x,minX,maxX-12);y=clamp(y,minY,maxY-12);right=clamp(right,x+12,maxX);bottom=clamp(bottom,y+12,maxY);box.style.display="block";box.style.left=x+"px";box.style.top=y+"px";box.style.width=(right-x)+"px";box.style.height=(bottom-y)+"px"}
$("resizeBox").onpointerdown=e=>{let corner=e.target.dataset.corner;if(!corner||recording)return;e.preventDefault();e.stopPropagation();let l=P.layers.find(x=>x.id===selected),b=imageRect(l,position);if(!b)return;let rr=C.getBoundingClientRect(),sx=rr.width/C.width,sy=rr.height/C.height;beginEdit();previewDrag={kind:"resize",obj:l,corner,x:e.clientX,y:e.clientY,b,baseX:l.scaleX??100,baseY:l.scaleY??100,ox:l.x,oy:l.y,sx,sy,ratio:b.w/b.h};$("resizeBox").setPointerCapture(e.pointerId)};
$("resizeBox").onpointermove=e=>{let d=previewDrag;if(!d||d.kind!=="resize")return;let dx=(e.clientX-d.x)/d.sx,dy=(e.clientY-d.y)/d.sy,ex=d.corner.includes("r")?1:-1,ey=d.corner.includes("b")?1:-1,w=Math.max(10,d.b.w+dx*ex),h=Math.max(10,d.b.h+dy*ey);if(e.shiftKey){let k=Math.abs(w/d.b.w-1)>Math.abs(h/d.b.h-1)?w/d.b.w:h/d.b.h;w=d.b.w*k;h=d.b.h*k}let scaleX=clamp(d.baseX*w/d.b.w,1,400),scaleY=clamp(d.baseY*h/d.b.h,1,400);w=d.b.w*scaleX/d.baseX;h=d.b.h*scaleY/d.baseY;d.obj.scaleX=scaleX;d.obj.scaleY=scaleY;d.obj.x=d.ox+(w-d.b.w)*ex/2/C.width*100;d.obj.y=d.oy+(h-d.b.h)*ey/2/C.height*100;render(position)};
$("resizeBox").onpointerup=()=>{if(previewDrag)markChanged();previewDrag=null;renderProperties();render(position)};$("resizeBox").onpointercancel=()=>{let d=previewDrag;if(d?.kind==="resize"){Object.assign(d.obj,{scaleX:d.baseX,scaleY:d.baseY,x:d.ox,y:d.oy});previewDrag=null;renderProperties();render(position)}};
// Hit-test in source-pixel space. Masks are deliberately transparent to clicks
// unless explicitly selected in the timeline; foreground objects win over the cover.
function boxContains(b,x,y){return b&&x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h}
function previewBounds(l,t,txt){if(l.type==="image"||l.type==="background")return imageRect(l,t);if(l.type==="visualizer"){let w=(l.vizW??60)*C.width/100,h=(l.vizH??16)*C.height/100;return{x:l.x*C.width/100-w/2,y:l.y*C.height/100-h/2,w,h}}if(l.type==="mask"){let w=l.maskW*C.width/100,h=l.maskH*C.height/100;return{x:l.maskX*C.width/100-w/2,y:l.maskY*C.height/100-h/2,w,h}}if(l.type==="text"||txt){let q=textLayout(l,t,txt??l.text??"");let width=q.longest*q.tr.width,hh=Math.max(q.total,q.markSize,q.size),slant=Math.abs(q.tr.slant)*hh/2,pad=Math.max(4,C.height*.005);return{x:q.x-(l.align==="left"?0:l.align==="right"?width:width/2)-pad-slant,y:q.y-hh/2-pad,w:width+2*(pad+slant),h:hh+2*pad}}return null}
function previewHit(x,y,t=position){let mask=P.layers.find(l=>l.id===selected&&l.type==="mask"&&active(l,t));if(mask&&boxContains(previewBounds(mask,t),x,y))return {obj:mask,key:"l:"+mask.id};for(let cue of [currentCaption(t)].filter(Boolean)){let l={...P.subtitleStyle,start:cue.start,end:cue.end};if(boxContains(previewBounds(l,t,cue.text),x,y))return{obj:P.subtitleStyle,key:null,style:true}}for(let l of [...P.layers].reverse()){if(l.type==="mask"||l.type==="particles"||!active(l,t)||l.opacity===0||animate(l,t).a<=.001||(l.type==="text"&&!l.text))continue;let b=previewBounds(l,t);if(!boxContains(b,x,y))continue;if(["image","background"].includes(l.type)&&l.maskShape!=="none"){let mx=l.maskX*C.width/100,my=l.maskY*C.height/100,mw=l.maskW*C.width/100,mh=l.maskH*C.height/100;if(l.maskShape==="ellipse"&&((x-mx)/(mw/2))**2+((y-my)/(mh/2))**2>1)continue;if(l.maskShape==="rect"&&!boxContains({x:mx-mw/2,y:my-mh/2,w:mw,h:mh},x,y))continue}return{obj:l,key:"l:"+l.id}}return null}
function pickPreview(e){const r=C.getBoundingClientRect();return previewHit((e.clientX-r.left)*C.width/r.width,(e.clientY-r.top)*C.height/r.height)}
function previewPick(hit,e={}){if(hit.style){selection.clear();selected=null;selectedSub=-1;anchorKey=null;tabTo("style");renderLayers();renderSubList();refreshClipSelection();renderProperties();return [hit.obj]}setSelection(hit.key,e);showSelection(hit.key);if(!selection.has(hit.key))return [];return [...selection].map(itemFor).filter(q=>q?.kind==="layer"&&q.obj.type!=="particles").map(q=>q.obj)}
function transformSnapshot(obj){return{obj,values:Object.fromEntries((obj.type==="mask"?["maskX","maskY","maskW","maskH"]:obj.type==="visualizer"?["x","y","vizW","vizH"]:obj.type==="image"||obj.type==="background"?["x","y","scale"]:["x","y","size"]).map(k=>[k,obj[k]]))}}
function resizeObject(obj,factor){const ratio=(a,b,minA,maxA,minB,maxB)=>{let k=clamp(factor,Math.max(minA/a,minB/b),Math.min(maxA/a,maxB/b));return[a*k,b*k]};if(obj.type==="mask"){[obj.maskW,obj.maskH]=ratio(obj.maskW||100,obj.maskH||100,1,200,1,200)}else if(obj.type==="visualizer"){[obj.vizW,obj.vizH]=ratio(obj.vizW||60,obj.vizH||16,5,100,3,90)}else if(obj.type==="image"||obj.type==="background")obj.scale=clamp((obj.scale||100)*factor,1,400);else obj.size=clamp((obj.size||3.5)*factor,.5,30)}
let wheelGroup=null,wheelTimer=null;
function endWheel(){clearTimeout(wheelTimer);wheelGroup=null;closeHistoryGroup()}
function canvasWheel(e){if(recording||isFullPreview()||!e.deltaY)return;let held=previewDrag?.kind==="move",hit=held?null:pickPreview(e);if(!held&&!hit)return;e.preventDefault();let targets;if(held){targets=previewDrag.items.map(a=>a.obj);if(!previewDrag.changed){beginEdit();previewDrag.changed=true}for(let o of targets)resizeObject(o,Math.exp(clamp(-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1)*.0015,-.35,.35)));render(position);return}
 targets=previewPick(hit,e);if(!targets.length)return;let key=targets.map(o=>o.id||"style").join("|");if(!wheelGroup||wheelGroup.project!==P||wheelGroup.key!==key){endWheel();beginEdit();wheelGroup={project:P,key}}for(let o of targets)resizeObject(o,Math.exp(clamp(-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1)*.0015,-.35,.35)));markChanged(wheelGroup);clearTimeout(wheelTimer);wheelTimer=setTimeout(endWheel,300);renderProperties();render(position)}
C.addEventListener("wheel",canvasWheel,{passive:false});
C.onpointerdown=e=>{if(recording||isFullPreview()||e.button!==0)return;endWheel();let hit=pickPreview(e);if(!hit)return;e.preventDefault();focusTimeline();let items=previewPick(hit,e);if(!items.length)return;let r=C.getBoundingClientRect();previewDrag={kind:"move",x:e.clientX,y:e.clientY,w:r.width,h:r.height,items:items.map(transformSnapshot),changed:false};C.setPointerCapture(e.pointerId)};
C.onpointermove=e=>{let d=previewDrag;if(!d||d.kind!=="move")return;if(!d.changed&&Math.abs(e.clientX-d.x)+Math.abs(e.clientY-d.y)<3)return;if(!d.changed){beginEdit();d.changed=true}for(let a of d.items){let kx=a.obj.type==="mask"?"maskX":"x",ky=a.obj.type==="mask"?"maskY":"y";a.obj[kx]=Math.round(clamp(a.values[kx]+(e.clientX-d.x)/d.w*100,-100,200)*10)/10;a.obj[ky]=Math.round(clamp(a.values[ky]+(e.clientY-d.y)/d.h*100,-100,200)*10)/10}render(position)};
C.onpointerup=()=>{if(previewDrag?.changed)markChanged();previewDrag=null;renderProperties();render(position)};
C.onpointercancel=()=>{let d=previewDrag;if(d?.kind==="move")for(let x of d.items)Object.assign(x.obj,x.values);previewDrag=null;renderProperties();render(position)};
if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{fitPreview();updatePlayhead()}).observe($("canvasFrame"));
window.addEventListener("resize",()=>{fitPreview();updatePlayhead()});
// FFT directly from the user's decoded PCM at the project timestamp. This produces
// identical values during scrubbing, preview and video export; no synthetic motion.
