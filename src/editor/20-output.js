let pendingOutput=null;
function outputBase(){let n=P.name?.trim();if(!n||n==="我的音樂影片"||n==="新音樂影片")n=P.audio?.name?.replace(/\.[^.]+$/,"")||"我的音樂影片";return safeName(n)}
function outputSpec(mode,background=null){
 let name=outputBase();
 if(mode==="project")return {title:"儲存專案",name,ext:".celestial.json",mime:"application/json"};
 if(mode==="style")return {title:"儲存風格",name:name+"_風格",ext:".json",mime:"application/json"};
 if(mode==="srt")return {title:"匯出 SRT",name,ext:".srt",mime:"text/plain"};
 if(background)return {title:mode==="preview"?"試輸出 10 秒":"輸出影片",name:name+(mode==="preview"?"_試輸出":""),ext:"."+background.family,mime:background.family==="mkv"?"video/x-matroska":"video/"+background.family,family:background.family,background};
 if(!window.MediaRecorder||!C.captureStream)throw Error("此瀏覽器不支援影片錄製，請使用最新版 Edge 或 Chrome。");
 let mime=supportedMimes()[0];if(!mime)throw Error("瀏覽器沒有可用的影片編碼器。");
 let family=mime.includes("mp4")?"mp4":"webm";
 return {title:mode==="preview"?"試輸出 10 秒":"輸出影片",name:name+(mode==="preview"?"_試輸出":""),ext:"."+family,mime:"video/"+family,family};
}
function outputFilename(base,ext){
  let name=safeName(String(base||"").trim()).replace(/[ .]+$/,"");
  if(name.toLowerCase().endsWith(ext.toLowerCase()))name=name.slice(0,-ext.length);
  if(!name||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name))name="仙音製所";
  return name+ext;
}
function canPickOutput(){return typeof window.showSaveFilePicker==="function"}
function outputVideoDescription(spec){
 if(!spec)return "背景編碼不支援，請選擇相容錄製或從本機啟動器開啟無損母帶。";
 if(spec.background?.family==="mkv")return "格式：.mkv · RGB 無損影格 + 原音 PCM；背景逐幀，檔案可能較大。暫存與成品若在同一磁碟，需預留兩份空間。"+(spec.background.tempFreeBytes?" 暫存磁碟可用 "+(spec.background.tempFreeBytes/1073741824).toFixed(1)+" GB。":"");
 if(spec.background)return "格式："+spec.ext+" · 高品質背景逐幀（發布壓縮格式，非無損）。";
 return "格式："+spec.ext+" · 相容即時錄製，必須留在前景；離開前景會取消。";
}
function updateOutputProfile(){
 let p=pendingOutput;if(!p||!p.video)return;
 let compat=$("exportCompat").checked;
 $("exportProfile").disabled=compat;
 p.spec=compat?p.compatSpec:$("exportProfile").value==="master"?p.masterSpec:p.standardSpec;
 $("outputExtension").textContent=outputVideoDescription(p.spec);
 $("confirmOutput").disabled=!p.spec||p.busy||(p.requiresAck&&!$("outputAck").checked);
}
async function requestOutput(mode){
 let video=mode==="video"||mode==="preview";if(recording||pendingOutput||outputProbe||(video&&backgroundJob))return false;
 if(repairJob){status("請等人聲修復完成或取消後再儲存／輸出。");return false}
 let spec,standardSpec=null,masterSpec=null,compatSpec=null,project=P;
 try{
  outputProbe=true;
  if(video){let background=await findBackgroundConfig(),master=await findMasterConfig();if(P!==project)return false;
   if(background)standardSpec=outputSpec(mode,background);
   if(master)masterSpec=outputSpec(mode,master);
   try{compatSpec=outputSpec(mode,null)}catch{}
   spec=masterSpec||standardSpec||compatSpec;if(!spec)throw Error("沒有可用的影片編碼器。");
  }else spec=outputSpec(mode);
 }catch(e){status(e.message);return false}finally{outputProbe=false}
 let warnings=(video||mode==="srt")?validateSubtitleTimings(P.subtitles,duration(),audioBuffer?audioSpan().end:null):[];
 if(video&&P.subtitles.length&&P.subtitleStyle.motion==="fade"&&Number(P.subtitleStyle.fade)>=.15)warnings.push({kind:"fade",message:"目前字幕會淡出 "+Number(P.subtitleStyle.fade).toFixed(2)+" 秒，可能較早看不清。可在字幕風格改為無動畫。"});
 let needsAck=warnings.some(w=>["invalid","overlap","outside","audio","ai-unmatched"].includes(w.kind));
 $("outputPreflight").classList.toggle("hidden",!warnings.length);$("outputAckRow").classList.toggle("hidden",!needsAck);$("outputAck").checked=false;
 $("outputWarnings").textContent=warnings.length?"字幕檢查："+warnings.length+" 個提醒。"+warnings.slice(0,5).map(w=>"\n"+w.message).join("")+(warnings.length>5?"\n…":""):"";
 pause();$("outputTitle").textContent=spec.title;$("outputName").value=spec.name;
 $("outputExtension").textContent=video?outputVideoDescription(masterSpec||standardSpec):"格式："+spec.ext;
 $("exportProfileRow").classList.toggle("hidden",!video);
 $("exportProfile").querySelector?.('option[value="quality"]')?.toggleAttribute("disabled",!standardSpec);
 $("exportProfile").querySelector?.('option[value="master"]')?.toggleAttribute("disabled",!masterSpec);
 $("exportProfile").disabled=false;$("exportProfile").value=masterSpec?"master":"quality";
 $("exportCompat").checked=false;$("exportCompatRow").classList.toggle("hidden",!(video&&compatSpec));
 $("outputLocation").textContent=(canPickOutput()?"按下確認後可選擇 Windows 資料夾與檔名。":"此瀏覽器將使用下載設定。")+(video&&!masterSpec?" 無損母帶需從最新版 Start_Celestial.bat 開啟。":"");
 $("confirmOutput").textContent=canPickOutput()?"選擇位置並"+(video?"輸出":"儲存"):(video?"開始輸出":"儲存");
 $("confirmOutput").disabled=(video&&!masterSpec&&!standardSpec)||needsAck;$("cancelOutput").disabled=false;$("outputDialog").classList.add("show");$("outputName").focus?.();
 return new Promise(resolve=>{pendingOutput={mode,spec:video?masterSpec||standardSpec:spec,video,standardSpec,masterSpec,compatSpec,requiresAck:needsAck,project:P,resolve}});
}
function closeOutput(ok){let p=pendingOutput;pendingOutput=null;$("outputDialog").classList.remove("show");p?.resolve(ok)}
async function writeOutputBlob(blob,filename,handle){
 if(!handle){download(blob,filename);return}
 let stream=await handle.createWritable();
 try{await stream.write(blob);await stream.close()}catch(e){try{await stream.abort()}catch{}throw e}
}
async function finishOutput(){
 let p=pendingOutput;if(!p||p.busy||!p.spec||(p.requiresAck&&!$("outputAck").checked))return;
 p.busy=true;$("confirmOutput").disabled=true;$("cancelOutput").disabled=true;
 let filename=outputFilename($("outputName").value,p.spec.ext),handle=null;
 try{
   if(canPickOutput()){
     try{handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:p.spec.title,accept:{[p.spec.mime]:[p.spec.ext===".celestial.json"?".json":p.spec.ext]}}]})}
     catch(e){if(e.name==="AbortError")return;if(e.name==="SecurityError"||e.name==="NotSupportedError"){$("outputLocation").textContent="瀏覽器不允許選擇位置，改用一般下載。"}else throw e}
   }
   if(P!==p.project||recording)throw Error("專案已變更，請重新操作。");
   if(handle?.name){let chosen=handle.name;if(!chosen.toLowerCase().endsWith(p.spec.ext.toLowerCase())&&!(p.mode==="project"&&chosen.toLowerCase().endsWith(".json")))throw Error("請保留正確的副檔名 "+p.spec.ext);filename=chosen}
   if(p.mode==="video"||p.mode==="preview"){closeOutput(true);await startExport({preview:p.mode==="preview",filename,handle,family:p.spec.family,backgroundConfig:p.spec.background||null,realtime:!p.spec.background});return}
   let suffix=filename.toLowerCase().endsWith(p.spec.ext.toLowerCase())?p.spec.ext:".json",name=filename.slice(0,-suffix.length),blob,savedBefore=projectCopy(P);
   if(p.mode==="project"){blob=new Blob([JSON.stringify({...P,name},null,2)],{type:"application/json"})}
   else if(p.mode==="style")blob=new Blob([JSON.stringify(exportStyle(),null,2)],{type:"application/json"});
   else blob=new Blob(["\uFEFF",srtString()],{type:"text/plain;charset=utf-8"});
   await writeOutputBlob(blob,filename,handle);
   let unchanged=P===p.project&&projectEqual(savedBefore,P);
   if(p.mode==="project"&&unchanged){P.name=name;markChanged();markClean(handle?"已儲存專案":"已送交下載");queueDraft()}
   status((handle?"已儲存 ":"已送交瀏覽器下載 ")+filename+(p.mode==="project"&&!unchanged?"；後續變更尚未儲存":""));closeOutput(true);
 }catch(e){status("儲存失敗："+e.message);$("outputLocation").textContent=e.message}
 finally{if(pendingOutput===p){p.busy=false;$("confirmOutput").disabled=!p.spec||(p.requiresAck&&!$("outputAck").checked);$("cancelOutput").disabled=false}}
}
$("exportCompat").onchange=updateOutputProfile; $("exportProfile").onchange=updateOutputProfile;
$("outputAck").onchange=()=>{let p=pendingOutput;if(p)$("confirmOutput").disabled=!p.spec||p.busy||(p.requiresAck&&!$("outputAck").checked)};
$("outputReview").onclick=()=>{if(pendingOutput&&!pendingOutput.busy){closeOutput(false);enableSync();runSubtitleCheck(false);aiReviewNext()}};
$("confirmOutput").onclick=finishOutput;
$("cancelOutput").onclick=()=>{if(pendingOutput&&!pendingOutput.busy)closeOutput(false)};
$("outputName").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();finishOutput()}};
let exportStopRequest=null,backgroundJob=null,outputProbe=false;
function validateRecordedVideo(blob){
 return new Promise(resolve=>{let element=document.createElement("video"),url=URL.createObjectURL(blob),timer=null,done=false;function finish(result){if(done)return;done=true;clearTimeout(timer);element.onloadedmetadata=null;element.onerror=null;element.removeAttribute("src");element.load?.();URL.revokeObjectURL(url);resolve(result)}element.preload="metadata";element.muted=true;element.onloadedmetadata=()=>finish(element.videoWidth>0&&element.videoHeight>0?"video":"missing-video");element.onerror=()=>finish("unverified");timer=setTimeout(()=>finish("unverified"),3500);element.src=url})
}
function supportedMimes(){if(typeof MediaRecorder==="undefined")return [];return ["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].filter(s=>MediaRecorder.isTypeSupported(s))}
// V1.5.4: explicit frame-clock export in a dedicated worker. The scene functions
// below are the same functions used for the editor, not a second visual implementation.
async function findMasterConfig(){
 if(typeof Worker!=="function"||typeof OffscreenCanvas!=="function"||!directAI())return null;
 try{let health=await aiAPI("/api/status");if(!health.masterReady||health.editorVersion!=="1.6.0")return null;
  let [width,height]=canvasSize(),framerate=Number(P.fps)||30;
  if(audioBuffer&&![1,2].includes(audioBuffer.numberOfChannels))return null;
  return {family:"mkv",tempFreeBytes:health.masterFreeBytes||null,video:{width,height,framerate},audio:P.audio&&audioBuffer?{sampleRate:audioBuffer.sampleRate,numberOfChannels:audioBuffer.numberOfChannels}:null}
 }catch{return null}
}
async function findBackgroundConfig(family=null){
 if(typeof Worker!=="function"||typeof OffscreenCanvas!=="function"||typeof VideoEncoder==="undefined"||typeof VideoFrame==="undefined"||!$("mp4MuxerSource")?.textContent)return null;
 let [width,height]=canvasSize(),fps=Number(P.fps)||30,hasAudio=!!(P.audio&&audioBuffer),channels=hasAudio?audioBuffer.numberOfChannels:0;
 if(hasAudio&&(typeof AudioEncoder==="undefined"||typeof AudioData==="undefined"||channels<1||channels>2))return null;
 let bitrate=Number(P.quality)===1080?20000000:12000000,level=width*height>1280*720?"28":"1f",aRate=hasAudio?audioBuffer.sampleRate:48000;
 let list=[];
 for(let codec of ["avc1.6400"+level,"avc1.4200"+level])for(let sampleRate of [...new Set([aRate,48000])]){
  list.push({family:"mp4",video:{codec,width,height,framerate:fps,bitrate,bitrateMode:"variable",latencyMode:"quality",avc:{format:"avc"}},audio:hasAudio?{codec:"mp4a.40.2",sampleRate,numberOfChannels:channels,bitrate:channels===2?320000:192000}:null})
 }
 for(let codec of ["vp09.00.40.08","vp8"])list.push({family:"webm",video:{codec,width,height,framerate:fps,bitrate,bitrateMode:"variable",latencyMode:"quality"},audio:hasAudio?{codec:"opus",sampleRate:48000,numberOfChannels:channels,bitrate:channels===2?320000:192000}:null});
 for(let c of list.filter(q=>!family||q.family===family))try{let v=await VideoEncoder.isConfigSupported(c.video),a=c.audio?await AudioEncoder.isConfigSupported(c.audio):{supported:true};if(v.supported&&a.supported)return c}catch{}
 return null
}
function workerSceneSource(){
 const functions=[safeNum,studioFont,typeFamily,textFont,hh,duration,audioSpan,times,animationTimes,active,animate,clipShape,drawImage,rgba,drawMask,textLines,drawBrandMark,brandMode,drawRecordMark,textTransform,textLayout,drawText,textFxPaint,imageEffect,seedFloat,particleFrame,particleSprite,drawParticles,subtitleVisible,currentCaption,renderScene,pcmAnalysis,vizBand,studioFFT,studioSpectrumFrame,studioVizAnalysis,roundedBar,smoothPoints,vizColor,vizGradient,studioVinyl,paintStudioVisualizer,drawStudioVisualizer,drawVisualizer];
 return `const STUDIO_FONTS=${JSON.stringify(STUDIO_FONTS)};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),fract=x=>x-Math.floor(x),FFT_N=1024,STUDIO_FFT=4096,STUDIO_HOP_HZ=30;
 const zeroAnalysis={energy:0,bass:0,bands:Array(48).fill(0),wave:Array(72).fill(0)},analysisCache=new Map(),particleSprites=new Map(),images=new Map();
 let P,C,ctx,audioBuffer=null,studioAnalysis={buffer:null,offset:0,length:0,frames:new Map()},studioFFTTable=null;
 const document={createElement:()=>new OffscreenCanvas(64,64)};
 const imageFor=data=>images.get(data)||null,prepareTextFont=()=>{};
 ${functions.map(fn=>fn.toString()).join("\n")}`;
}
function exportAudioSampler(src,sourceRate,rate,span,start){
 let channels=src.length,origin=(span.offset+start-span.start)*sourceRate,step=sourceRate/rate;
 let exact=sourceRate===rate&&Math.abs(origin-Math.round(origin))<1e-7;
 const phases=256,radius=16,cutoff=Math.min(1,rate/sourceRate)*.97,table=[];
 if(!exact)for(let p=0;p<phases;p++){
  let frac=p/phases,w=new Float64Array(radius*2),sum=0;
  for(let j=0;j<w.length;j++){let d=j-radius+1-frac,x=d*cutoff,z=Math.abs(d)/radius;w[j]=z>=1?0:cutoff*(Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x))*(.42+.5*Math.cos(Math.PI*z)+.08*Math.cos(2*Math.PI*z));sum+=w[j]}
  for(let j=0;j<w.length;j++)w[j]/=sum||1;table.push(w);
 }
 return (first,frames,interleaved=false)=>{
  let out=new Float32Array(frames*channels);
  for(let k=0;k<frames;k++){
   let t=start+(first+k)/rate;if(t<span.start||t>=span.end)continue;
   let at=origin+(first+k)*step;
   if(exact){let idx=Math.round(at);for(let c=0;c<channels;c++)out[interleaved?k*channels+c:c*frames+k]=src[c][idx]||0;continue}
   let i=Math.floor(at),p=Math.round((at-i)*phases);if(p===phases){i++;p=0}let w=table[p];
   // Respect trim bounds; don't import audio from before/after the kept clip.
   let min=Math.ceil(span.offset*sourceRate-1e-7),max=Math.ceil((span.offset+span.length)*sourceRate-1e-7);
   for(let c=0;c<channels;c++){let sum=0;for(let j=0;j<w.length;j++){let si=i+j-radius+1;if(si>=min&&si<max)sum+=(src[c][si]||0)*w[j]}out[interleaved?k*channels+c:c*frames+k]=sum}
  }return out
 }
}
function nativePcmBlock(src,rate,span,start,first,frames){
 const shift=Math.round((span.offset+start-span.start)*rate),lo=Math.max(0,Math.round((span.start-start)*rate)),hi=Math.max(lo,Math.round((span.end-start)*rate)),out=new Float32Array(frames*src.length);
 for(let k=0;k<frames;k++){let i=first+k;if(i<lo||i>=hi)continue;for(let c=0;c<src.length;c++){let val=src[c][shift+i];out[k*src.length+c]=Number.isFinite(val)?val:0}}
 return out
}
async function compactMasterFrame(bytes){
 if(typeof CompressionStream!=="function")return {body:bytes,encoding:null};
 // Compression is transport-only; server validates exact decoded RGBA length.
 try{let body=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();if(body.byteLength<bytes.byteLength*.9)return {body,encoding:"deflate"}}catch{}
 return {body:bytes,encoding:null};
}
async function nativeMaster(job){
 const {config,start,length,fps,masterId}=job,span=audioSpan(),count=Math.max(1,Math.ceil(length*fps-1e-6));
 const audioMode=config.audio?(job.originalAudio?"original":"pcm"):"none";
 async function post(action,body,index,encoding=null){
  let path="http://127.0.0.1:8765/api/master/"+action+"?id="+masterId+(index==null?"":"&index="+index),json=!(body instanceof ArrayBuffer)&&!ArrayBuffer.isView(body);
  let response=await fetch(path,{method:"POST",headers:{"X-Celestial":"1","Content-Type":json?"application/json":"application/octet-stream",...(encoding?{"Content-Encoding":encoding}:{})},body:json?JSON.stringify(body):body,cache:"no-store"});
  let data=await response.json();if(!response.ok)throw Error(data.error||"本機無損編碼器錯誤");return data
 }
 let meta=await post("start",{id:masterId,width:C.width,height:C.height,fps,frames:count,length,audioMode,name:job.filename,source:job.originalAudio||undefined,exportStart:start,audioStart:span.start,audioOffset:span.offset,audioLength:span.length,sampleRate:config.audio?.sampleRate,channels:config.audio?.numberOfChannels});
 if(audioMode==="pcm"){
  let n=meta.channels,rate=meta.sampleRate,src=Array.from({length:n},(_,i)=>audioBuffer.getChannelData(i));if(rate!==audioBuffer.sampleRate)throw Error("修復音源取樣率不一致");
  for(let i=0;i<meta.samples;i+=16384){let frames=Math.min(16384,meta.samples-i),data=nativePcmBlock(src,rate,span,start,i,frames);await post("audio",data,i)}
 }
 self.postMessage({type:"progress",value:.08});let sent=0,rawTotal=0,pending=null,skipCompression=0;
 // One frame may render/compress while the preceding one encodes. Only one
 // request is in flight; backend receives exactly ascending indexes.
 async function collect(p){if(!p)return;let r=await p;if(r.error)throw r.error;let {i,state}=r;
  if(i%Math.max(1,Math.floor(fps/2))===0||i===count-1)self.postMessage({type:"progress",value:.08+.9*(i+1)/count,framesDone:i+1,totalFrames:count,bytes:state.bytes,freeBytes:state.freeBytes,transportRatio:sent/rawTotal});
 }
 for(let i=0;i<count;i++){
  renderScene(start+i/fps);
  let bytes=ctx.getImageData(0,0,C.width,C.height).data,packed;
  if(skipCompression){skipCompression--;packed={body:bytes,encoding:null}}else{packed=await compactMasterFrame(bytes);if(!packed.encoding)skipCompression=14}
  rawTotal+=bytes.byteLength;sent+=packed.body.byteLength;
  await collect(pending);pending=post("frame",packed.body,i,packed.encoding).then(state=>({i,state}),error=>({error}));
 }
 await collect(pending);
 let result=await post("finish",{});
 if(result.frames!==count||result.audioSamples!==meta.samples||!result.size)throw Error("無損母帶幀數或音訊取樣數不符");
 self.postMessage({type:"done",native:true,...result});
}
async function waitExportQueue(encoder,limit,check){
 while(encoder.encodeQueueSize>=limit){check();await new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);encoder.removeEventListener("dequeue",done);resolve()};encoder.addEventListener("dequeue",done,{once:true});timer=setTimeout(done,250)})}
}
async function backgroundWorkerMain(e){
 let videoEncoder,audioEncoder;
 try{
  const job=e.data,{config,start,length,fps}=job;
  P=job.project;C=new OffscreenCanvas(config.video.width,config.video.height);ctx=C.getContext("2d",{alpha:false,willReadFrequently:config.family==="mkv"});
  if(!ctx)throw Error("無法初始化離屏畫布");
  for(let [key,bitmap] of job.images)images.set(key,bitmap);
  for(let {info,bytes} of job.fonts){let face=await new FontFace(info.family,bytes,{weight:info.weight}).load();self.fonts.add(face)}
  if(job.pcm){let channels=job.pcm.channels.map(b=>new Float32Array(b)),rate=job.pcm.sampleRate;audioBuffer={sampleRate:rate,length:channels[0].length,duration:channels[0].length/rate,numberOfChannels:channels.length,getChannelData:i=>channels[i]}}
  if(config.family==="mkv"){await nativeMaster(job);return}
  let api=config.family==="mp4"?Mp4Muxer:WebMMuxer,target=new api.ArrayBufferTarget(),isMp4=config.family==="mp4",
   video=isMp4?{codec:"avc",width:C.width,height:C.height}: {codec:config.video.codec.startsWith("vp09")?"V_VP9":"V_VP8",width:C.width,height:C.height,frameRate:fps},
   audio=config.audio?{codec:isMp4?"aac":"A_OPUS",numberOfChannels:config.audio.numberOfChannels,sampleRate:config.audio.sampleRate}:null,
   mux=new api.Muxer({target,video,...(audio?{audio}:{}),...(isMp4?{fastStart:"in-memory"}:{}),firstTimestampBehavior:"offset"});
  let failure=null,videoCount=0,audioCount=0;
  const fail=e=>{failure=e instanceof Error?e:Error(String(e))};
  const check=()=>{if(failure)throw failure};
  if(audio){
   audioEncoder=new AudioEncoder({output:(chunk,meta)=>{try{mux.addAudioChunk(chunk,meta);audioCount++}catch(e){fail(e)}},error:fail});
   audioEncoder.configure(config.audio);
   let rate=config.audio.sampleRate,n=config.audio.numberOfChannels,total=Math.round(length*rate),span=audioSpan(),sourceRate=audioBuffer.sampleRate,src=Array.from({length:n},(_,i)=>audioBuffer.getChannelData(i)),sample=exportAudioSampler(src,sourceRate,rate,span,start);
   for(let i=0;i<total;i+=960){
    check();let frames=Math.min(960,total-i),samples=sample(i,frames);
    let data=new AudioData({format:"f32-planar",sampleRate:rate,numberOfFrames:frames,numberOfChannels:n,timestamp:Math.round(i/rate*1e6),data:samples});
    try{audioEncoder.encode(data)}finally{data.close()}
    if(audioEncoder.encodeQueueSize>=32)await waitExportQueue(audioEncoder,32,check);
   }
   await audioEncoder.flush();check();audioEncoder.close();
   if(!audioCount)throw Error("音訊編碼未產生資料");
  }
  self.postMessage({type:"progress",value:.10});
  videoEncoder=new VideoEncoder({output:(chunk,meta)=>{try{mux.addVideoChunk(chunk,meta);videoCount++}catch(e){fail(e)}},error:fail});
  videoEncoder.configure(config.video);
  let count=Math.max(1,Math.ceil(length*fps-1e-6)),endUs=Math.round(length*1e6);
  for(let i=0;i<count;i++){
   check();let timestamp=Math.round(i/fps*1e6),next=Math.min(endUs,Math.round((i+1)/fps*1e6));renderScene(start+i/fps);
   let frame=new VideoFrame(C,{timestamp,duration:Math.max(1,next-timestamp)});
   try{videoEncoder.encode(frame,{keyFrame:i%Math.round(fps*2)===0})}finally{frame.close()}
   if(videoEncoder.encodeQueueSize>=6)await waitExportQueue(videoEncoder,6,check);
   if(i%Math.max(1,Math.floor(fps/2))===0)self.postMessage({type:"progress",value:.10+.88*(i+1)/count,framesDone:i+1,totalFrames:count});
  }
  await videoEncoder.flush();check();videoEncoder.close();
  if(videoCount!==count)throw Error("影片缺幀："+videoCount+" / "+count+"；未儲存不完整影片");
  mux.finalize();
  if(!target.buffer?.byteLength)throw Error("影片封裝沒有資料");
  self.postMessage({type:"done",buffer:target.buffer,frames:videoCount,audioChunks:audioCount},[target.buffer]);
 }catch(e){self.postMessage({type:"error",message:e?.message||String(e)})}
 finally{try{if(videoEncoder&&videoEncoder.state!=="closed")videoEncoder.close()}catch{}try{if(audioEncoder&&audioEncoder.state!=="closed")audioEncoder.close()}catch{}for(let bitmap of images.values())bitmap.close?.()}
}
function backgroundSource(config){
 let vendor=config.family==="mkv"?"":$(config.family==="mp4"?"mp4MuxerSource":"webmMuxerSource").textContent;
 return vendor+"\n"+workerSceneSource()+"\n"+exportAudioSampler.toString()+"\n"+nativePcmBlock.toString()+"\n"+compactMasterFrame.toString()+"\n"+nativeMaster.toString()+"\n"+waitExportQueue.toString()+"\nself.onmessage="+backgroundWorkerMain.toString()+";";
}
function updateBackgroundStatus(job,text,value,metrics=null){
 if(backgroundJob!==job)return;
 if(metrics?.framesDone&&metrics.totalFrames){let now=performance.now();if(job.frameStarted==null){job.frameStarted=now;job.firstFrame=metrics.framesDone}let n=metrics.framesDone-job.firstFrame,remain=metrics.totalFrames-metrics.framesDone;
  if(n>1){let eta=Math.max(0,(now-job.frameStarted)/1000/n*remain);text+=" · 約剩 "+hh(eta)}
  if(metrics.bytes>0&&metrics.framesDone>=10){let predicted=metrics.bytes/metrics.framesDone*metrics.totalFrames;text+=" · 預估 "+(predicted/1048576).toFixed(0)+" MB";if(metrics.freeBytes&&predicted-metrics.bytes>metrics.freeBytes)text+="（暫存空間可能不足）"}
 }
 $("exportLabel").textContent=text;if(value!=null)$("progress").value=value;
}
function finishBackground(job,message){
 if(backgroundJob!==job)return false;
 backgroundJob=null;exportStopRequest=null;job.worker?.terminate();if(job.url)URL.revokeObjectURL(job.url);
 $("export").disabled=false;$("quickExport").disabled=false;$("cancelExport").disabled=false;$("exportbox").classList.remove("show");status(message);
 return true
}
async function startBackgroundExport(config,opts={}){
 if(backgroundJob||recording||repairJob)return false;
 let project=projectCopy(P),buffer=audioBuffer,start=opts.preview&&position<duration()-.05?position:0,length=opts.preview?Math.min(10,duration()-start):duration(),fps=Number(project.fps)||30;
 if(config.family!=="mkv"&&((config.video.bitrate||0)+(config.audio?.bitrate||0))*length/8>1200*1024*1024){status("預估發布版超過 1.2 GB，請改用無損母帶串流輸出或分段輸出。");return false}
 if(length>900){status("背景輸出目前支援 15 分鐘內影片；請分段輸出或使用相容模式。");return false}
 const [w,h]=canvasSize();if(config.video.width!==w||config.video.height!==h||config.video.framerate!==fps){status("畫布設定已變更，請重新選擇輸出。");return false}
 // Keep the editor live; freeze a separate project snapshot and decoded source.
 let job={worker:null,url:null,snapshot:project,masterId:config.family==="mkv"?Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join(""):null};backgroundJob=job;$("export").disabled=true;$("quickExport").disabled=true;$("exportbox").classList.add("show");
 $("exportHint").textContent="背景逐幀輸出中：可以切換視窗、分頁或繼續剪輯，請勿關閉工作台或讓電腦睡眠。";
 updateBackgroundStatus(job,"背景準備素材…",0);status("背景輸出已啟動；目前編輯不影響這次影片。");
 let bitmaps=[],transfers=[];
 exportStopRequest=()=>{if(finishBackground(job,"已取消背景輸出")){job.cancel?.();if(job.masterId)cancelNativeMaster(job.masterId)}};
 try{
  let families=[...new Set([project.subtitleStyle,...project.layers.filter(l=>l.type==="text"&&l.visible!==false)].flatMap(l=>fontDependencies(l.font)))];
  let fontResults=await Promise.all(families.map(loadStudioFont));
  if(backgroundJob!==job)return false;
  if(fontResults.some(x=>!x))throw Error("內建字型尚未載入；請確認 fonts 資料夾");
  let outFonts=families.map(f=>{let info=studioFont(f),bytes=fontBytes.get(info.id);if(!bytes)throw Error("字型資料遺失："+info.label);let copy=bytes.slice(0);transfers.push(copy);return {info,bytes:copy}});
  for(let data of new Set(project.layers.map(l=>l.data).filter(Boolean))){
   if(backgroundJob!==job){for(let [,b] of bitmaps)b.close();return false}
   if(typeof data!=="string"||!data.startsWith("data:image/"))throw Error("背景輸出僅使用已匯入的本機圖片");
   let im=imageCache.get(data);
   if(!im?.complete||!im.naturalWidth)im=await new Promise((resolve,reject)=>{let x=new Image();x.onload=()=>resolve(x);x.onerror=()=>reject(Error("圖片無法讀取"));x.src=data});
   let bitmap=await createImageBitmap(im);bitmaps.push([data,bitmap]);transfers.push(bitmap)
  }
  if(backgroundJob!==job){for(let [,b] of bitmaps)b.close();return false}
  let pcm=null;if(config.audio&&buffer){let channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice().buffer);transfers.push(...channels);pcm={sampleRate:buffer.sampleRate,channels}}
  // The worker needs metadata only, not the original encoded audio payload.
  let originalAudio=config.family==="mkv"&&project.audio&&!project.audio.repair?project.audio.data?.split(",")[1]:null;
  if(config.family==="mkv"&&project.audio&&!project.audio.repair&&!originalAudio)throw Error("無法取得原始音檔，未降級或改用其他音源");
  if(project.audio)delete project.audio.data;
  let filename=opts.filename||safeName(project.name)+(opts.preview?"_試輸出":"")+"."+config.family;
  job.url=URL.createObjectURL(new Blob([backgroundSource(config)],{type:"application/javascript"}));job.worker=new Worker(job.url);
  let result=await new Promise((resolve,reject)=>{
   job.cancel=()=>resolve(null);
   job.worker.onmessage=e=>{let m=e.data;if(m.type==="progress")updateBackgroundStatus(job,"背景輸出 "+config.family.toUpperCase()+" · "+Math.round(m.value*100)+"%",m.value,m);else if(m.type==="done")resolve(m);else if(m.type==="error")reject(Error(m.message))};
   job.worker.onerror=e=>reject(Error(e.message||"背景編碼器無法啟動"));
   job.worker.onmessageerror=()=>reject(Error("背景編碼資料傳遞失敗"));
   job.worker.postMessage({project,config,start,length,fps,pcm,images:bitmaps,fonts:outFonts,originalAudio,masterId:job.masterId,filename},transfers);bitmaps=[];
  });
  if(!result||backgroundJob!==job)return false;
  updateBackgroundStatus(job,"背景輸出完成，正在儲存…",1);$("cancelExport").disabled=true;job.worker.terminate();
  if(result.native){let path="/api/master/file?id="+job.masterId,stored=false;
   if(opts.handle){try{let res=await fetch(path,{headers:{"X-Celestial":"1"},cache:"no-store"});if(!res.ok||!res.body)throw Error("無損母帶下載失敗");let stream=await opts.handle.createWritable();await res.body.pipeTo(stream);stored=true;cancelNativeMaster(job.masterId)}catch(e){status("指定位置寫入失敗，將交付瀏覽器下載，不重新編碼。")}}
   if(!stored){let a=document.createElement("a");a.href=path;a.download=filename;a.click()}
   finishBackground(job,(stored?"已完成無損母帶 ":"無損母帶已交付瀏覽器下載 ")+filename+" · "+result.frames+" 幀 · "+(result.sampleRate||0)+" Hz PCM · "+(result.size/1048576).toFixed(1)+" MB");return true
  }
  let blob=new Blob([result.buffer],{type:"video/"+config.family});
  try{await writeOutputBlob(blob,filename,opts.handle)}catch(e){if(backgroundJob===job){download(blob,filename);finishBackground(job,"指定位置寫入失敗，已送交瀏覽器下載副本。")}return false}
  finishBackground(job,"已完成背景輸出 "+filename+" · "+result.frames+" 幀 · "+(blob.size/1048576).toFixed(1)+" MB");
  return true
 }catch(e){for(let [,b] of bitmaps)b.close?.();if(job.masterId)cancelNativeMaster(job.masterId);finishBackground(job,"背景輸出失敗："+e.message+"；未宣稱完成影片，可重新輸出。");return false}
}
function cancelNativeMaster(id){fetch("/api/master/cancel?id="+id,{method:"POST",headers:{"X-Celestial":"1"},cache:"no-store"}).catch(()=>{})}
async function startExport(opts={}){
 if(recording||backgroundJob||repairJob)return false;
 if(opts.realtime!==true){let config=opts.backgroundConfig||await findBackgroundConfig(opts.family);if(config)return startBackgroundExport(config,opts);status("背景編碼不支援；請在輸出選擇明確的相容模式。");return false}
 return startRealtimeExport(opts)
}
async function startRealtimeExport(opts={}){if(recording||backgroundJob||repairJob){status("請等人聲修復完成或取消後再輸出。");return;}let test=opts.preview===true,exportStart=test&&position<duration()-.05?position:0,exportLockFields=[],captureStream=null,captureTimer=null,finalizeTimer=null,settled=false;function clearCaptureTick(){if(captureTimer!==null)clearTimeout(captureTimer);captureTimer=null}if(!window.MediaRecorder||!C.captureStream){alert("此瀏覽器不支援影片錄製，請使用新版 Edge 或 Chrome。");return}pause();recording=true;$("export").disabled=true;status("準備影片素材及內建字型…");try{await allImagesReady();await allFontsReady();let mimes=supportedMimes().filter(m=>!opts.family||m.includes(opts.family)),mime;if(!mimes.length)throw Error("瀏覽器沒有可用的影片編碼器");let ac=ensureAudio();await ac.resume();if(document.hidden===true)throw Error("相容即時錄製須保持前景");if(repairJob)throw Error("請等人聲修復完成");let dest=ac.createMediaStreamDestination(),video=C.captureStream(Number(P.fps)||30),stream=new MediaStream([...video.getVideoTracks(),...dest.stream.getAudioTracks()]);captureStream=stream;let chunks=[],d=test?Math.min(10,duration()-exportStart):duration(),origPos=position;for(let candidate of mimes){try{rec=new MediaRecorder(stream,{mimeType:candidate,videoBitsPerSecond:P.quality===1080?20000000:12000000,audioBitsPerSecond:320000});mime=candidate;break}catch{}}if(!rec){stream.getTracks().forEach(t=>t.stop());throw Error("影片編碼器初始化失敗")}let ext=mime.includes("mp4")?"mp4":"webm";cancelled=false;recording=true;$("exportbox").classList.add("show");$("export").disabled=true; $("exportHint").textContent="相容模式：請保持視窗前景，勿關閉或切換分頁。";$("exportLabel").textContent="輸出 "+ext.toUpperCase()+" · "+hh(d);$("progress").value=0;
 // Disable editing controls during capture to prevent inconsistent frames.
 let fields=exportLockFields=[...document.querySelectorAll("main button,main input,main select,main textarea,header button,.workspacebar button,.timeline-tools button,.timeline-tools input")].filter(e=>!e.disabled);fields.forEach(e=>e.disabled=true);
 let encoder=rec;
 function stopEncoder(cancel=false){if(settled)return;if(cancel)cancelled=true;clearCaptureTick();if(encoder.state!=="inactive")encoder.stop();else if(cancel){encoder.onstop?.();return}if(!settled&&finalizeTimer===null)finalizeTimer=setTimeout(()=>{if(settled)return;cancelled=true;encoder.onstop?.();status("編碼器未完成封裝，已安全停止；請重新試輸出。")},15000)}
 exportStopRequest=stopEncoder;
 rec.ondataavailable=e=>{if(!settled&&e.data.size)chunks.push(e.data)};
 rec.onerror=e=>{status("輸出錯誤："+(e.error?.message||"編碼器失敗"));stopEncoder(true)};
 rec.onstop=async()=>{if(settled)return;settled=true;clearTimeout(finalizeTimer);exportStopRequest=null;clearCaptureTick();stopSound();stream.getTracks().forEach(t=>t.stop());let actual=encoder.mimeType||mime,wasCancelled=cancelled;recording=false;fields.forEach(e=>e.disabled=false);updateRepairUI();refreshHistoryButtons();$("export").disabled=false;$("exportbox").classList.remove("show");updateTime(origPos);rec=null;
 if(!wasCancelled&&chunks.length){let blob=new Blob(chunks,{type:actual}),filename=opts.filename||safeName(P.name)+(test?"_試輸出":"")+"."+ext;
   try{let verified="video";if(typeof HTMLVideoElement==="function")verified=await validateRecordedVideo(blob);if(verified==="missing-video"){status("影片編碼未產生影像軌，請重新試輸出；未寫入空白影片。");return}if(opts.handle)await writeOutputBlob(blob,filename,opts.handle);else download(blob,filename);status((opts.handle?"已儲存 ":"已送交瀏覽器下載 ")+ext.toUpperCase()+"（"+(blob.size/1048576).toFixed(1)+" MB）"+(verified==="unverified"?" · 影像軌未確認，請開啟檔案檢查":""))}catch(e){status("影片存檔失敗："+e.message+"；改用瀏覽器下載副本。");download(blob,filename)}
 }else status(wasCancelled?"已取消輸出":"瀏覽器未產生影片資料，請保持視窗在前景後重試。");
};
 updateTime(exportStart);rec.start(500);let zero=ac.currentTime,fps=Number(P.fps)||30,lastFrame=-1;scheduleAudio(dest,exportStart);
 function scheduleCaptureTick(){let next=(lastFrame+1)/fps,elapsed=Math.max(0,ac.currentTime-zero);captureTimer=setTimeout(tick,clamp((next-elapsed)*1000,4,1000/fps))}
 function tick(){captureTimer=null;if(!recording||!rec||rec.state==="inactive")return;let t=Math.max(0,ac.currentTime-zero),frame=Math.floor(t*fps);if(frame!==lastFrame||t>=d){lastFrame=frame;updateTime(exportStart+Math.min(d,t))}$("progress").value=clamp(t/d,0,1);$("exportLabel").textContent="輸出 "+ext.toUpperCase()+" · "+Math.round(clamp(t/d,0,1)*100)+"%";if(t>=d){stopEncoder();return}scheduleCaptureTick()}scheduleCaptureTick()
 }catch(e){clearCaptureTick();clearTimeout(finalizeTimer);exportStopRequest=null;if(rec&&rec.state!=="inactive"){cancelled=true;rec.stop()}else{rec=null;captureStream?.getTracks().forEach(t=>t.stop())}exportLockFields.forEach(e=>e.disabled=false);recording=false;updateRepairUI();refreshHistoryButtons();$("export").disabled=false;$("exportbox").classList.remove("show");status("輸出失敗："+e.message);alert("輸出失敗："+e.message)}}
document.addEventListener?.("visibilitychange",()=>{if(recording&&document.hidden===true){exportStopRequest?.(true);status("相容錄製離開前景，已取消，避免儲存缺幀影片。")}});
$("export").onclick=()=>requestOutput("video");$("cancelExport").onclick=()=>{if(exportStopRequest)exportStopRequest(true)};
// V1.1: non-destructive editor controls and PCM-driven visual effects.
const selection=new Set(),analysisCache=new Map();
