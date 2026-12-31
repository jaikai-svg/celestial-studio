const fs=require('fs'),vm=require('vm'),assert=require('assert'),{createCanvas,Image,GlobalFonts}=require('@napi-rs/canvas');
// Register the same licensed offline font on every runner; host fallback fonts vary.
const fontSource=fs.readFileSync('fonts/poster.js','utf8');
const fixtureFont=Buffer.from(fontSource.match(/"([A-Za-z0-9+/=]+)"\);/)[1],'base64');
assert(GlobalFonts.register(fixtureFont,'Celestial Test Poster'),'fixture font must load');
const canvas=createCanvas(1920,1080),ctx=canvas.getContext('2d');
class El {constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.clientWidth=800;this.clientHeight=360;this.checked=true;let classes=new Set();this.classList={toggle(k,force){let v=force===undefined?!classes.has(k):force;v?classes.add(k):classes.delete(k);return v},add(k){classes.add(k)},remove(k){classes.delete(k)},contains(k){return classes.has(k)}};this.disabled=false}append(...els){this.children.push(...els)}replaceChildren(...els){this.children=els}addEventListener(){}click(){this.onclick?.()}setAttribute(){}blur(){}setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,right:this.clientWidth,bottom:this.clientHeight,width:this.clientWidth,height:this.clientHeight}}}
const nodes={};const cn=new El();Object.defineProperties(cn,{width:{get(){return canvas.width},set(v){canvas.width=v}},height:{get(){return canvas.height},set(v){canvas.height=v}}});cn.getContext=()=>ctx;nodes.canvas=cn;
const el=id=>nodes[id]??(nodes[id]=new El());
const code=fs.readFileSync('Celestial_Studio.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
let local=new Map();let context={console,localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},document:{getElementById:el,createElement:()=>new El(),querySelectorAll:()=>{const out=[];function walk(e){if(e.dataset.key)out.push(e);for(const child of e.children||[])if(child&&typeof child==="object")walk(child)}walk(el("tracks"));return out}},window:{addEventListener(){},innerWidth:1440,innerHeight:900},performance:{now:()=>0},setTimeout,clearTimeout,requestAnimationFrame(){},Image,URL,Blob,atob,Uint8Array,TextDecoder,TextEncoder,alert(){},confirm(){return true}};vm.createContext(context);vm.runInContext(code,context);const run=s=>vm.runInContext(s,context);
assert.equal(run('P.subtitleStyle.size'),3.5);assert.equal(run('P.subtitleStyle.y'),90);assert.equal(run('duration()'),15);
context.srt=fs.readFileSync('tests/sample.srt','utf8');run('P.subtitles=parseSrt(srt);P.duration=2;updateProjectUI()');assert.equal(run('P.subtitles.length'),2);assert.equal(run('parseSrt(srtString()).length'),2);
run('selection.clear();for(let s of P.subtitles)selection.add("s:"+ensureSubId(s));let spans=[...selection].map(k=>clipRange(k));let delta=rangeDelta(spans,"move",-.3);for(let r of spans)applyRange(r,"move",delta)');
assert(Math.abs(run('P.subtitles[0].start'))<1e-8);assert(Math.abs(run('P.subtitles[1].start')-.95)<1e-8);
run('restoreRanges(spans);let d2=rangeDelta(spans,"right",.25);for(let r of spans)applyRange(r,"right",d2)');assert(Math.abs(run('P.subtitles[0].end')-1.25)<1e-8);assert(Math.abs(run('P.subtitles[1].end')-2.1)<1e-8);
run('restoreRanges(spans);P.subtitleStyle.size=4.5;let template=exportStyle();P.subtitleStyle.size=2;applyStyle(template,true)');assert.equal(run('P.subtitleStyle.size'),4.5);assert.equal(run('P.subtitles.length'),2);
run('let pcm=Float32Array.from({length:48000*2},(_,i)=>i<48000?Math.sin(2*Math.PI*440*i/48000)*.4:0);audioBuffer={duration:2,sampleRate:48000,length:pcm.length,numberOfChannels:1,getChannelData:()=>pcm};P.audio={name:"TEST",data:"data:audio/wav;base64,",start:0,offset:0,length:2};analysisCache.clear()');assert(run('pcmAnalysis(.5).energy')>.5);assert.equal(run('pcmAnalysis(1.5).energy'),0);assert(run('Math.max(...pcmAnalysis(.5).bands)')>.7);assert.equal(run('Math.max(...pcmAnalysis(1.5).bands)'),0);
run('let as=clipRange("a");let ad=rangeDelta([as],"left",.5);applyRange(as,"left",ad)');assert.equal(run('audioSpan().offset'),.5);assert.equal(run('audioSpan().start'),.5);assert.equal(run('audioSpan().length'),1.5);assert.equal(run('pcmAnalysis(.25).energy'),0);assert(run('pcmAnalysis(.75).energy')>.5);
run('restoreRanges([as]);P.layers.push(baseLayer("visualizer",{name:"TEST FFT",vizType:"bars",color:"#ffffff",color2:"#7bb6ff",vizW:65,vizH:32,x:50,y:50,barCount:48,sensitivity:1.4,glow:10}));render(.5)');fs.writeFileSync('tests/bars.png',canvas.toBuffer('image/png'));
run('P.layers.at(-1).vizType="vinyl";render(.5)');fs.writeFileSync('tests/vinyl.png',canvas.toBuffer('image/png'));run('P.layers.at(-1).vizType="wave";render(.5)');fs.writeFileSync('tests/wave.png',canvas.toBuffer('image/png'));run('P.layers.at(-1).vizType="radial";render(.5)');
run('let v2=normalProject(JSON.parse(JSON.stringify(P)));P=v2;updateProjectUI()');assert.equal(run('P.layers.at(-1).type'),'visualizer');assert.equal(run('P.audio.start'),0);
run('P.ratio="9:16";P.quality=720;updateProjectUI()');assert.equal(canvas.width,720);assert.equal(canvas.height,1280);
run('P.layers=[];selected=null;selection.clear();renderProperties()');assert(el('propStyle').children.length>0);
run('P=initial();P.duration=10;P.subtitles=[{start:1,end:3,text:"A"},{start:4,end:6,text:"B"}];audioBuffer=null;selection.clear();updateProjectUI()');let clips=context.document.querySelectorAll(".clip[data-key]"),first=clips.find(x=>x.dataset.key.startsWith("s:"));let event={button:0,target:{dataset:{},closest:()=>first},clientX:200,pointerId:1,preventDefault(){},stopPropagation(){}};el("snap").checked=false;el("timeline").onpointerdown(event);el("timeline").onpointermove({...event,clientX:264.4});el("timeline").onpointerup(event);assert(Math.abs(run('P.subtitles[0].start')-2)<1e-8);
run('selection.clear();for(let s of P.subtitles)selection.add("s:"+ensureSubId(s));refreshClipSelection()');clips=context.document.querySelectorAll(".clip[data-key]");first=clips.find(x=>x.dataset.key.startsWith("s:"));event={...event,target:{dataset:{edge:"right"},closest:()=>first}};el("timeline").onpointerdown(event);el("timeline").onpointermove({...event,clientX:232.2});el("timeline").onpointerup(event);assert(Math.abs(run('P.subtitles[0].end')-4.5)<1e-8);assert(Math.abs(run('P.subtitles[1].end')-6.5)<1e-8);
console.log('PASS: timeline pointer handler selection, move, multi edge trim');
run('toggleDock("left")');assert(el("leftPanel").classList.contains("dock-off"));assert.equal(run('layoutState.left'),false);run('toggleDock("left")');assert(!el("leftPanel").classList.contains("dock-off"));run('$("modeSubs").onclick()');assert.equal(run('layoutState.left'),false);assert.equal(run('layoutState.right'),true);assert.equal(run('tab'),"sub");run('$("resetLayout").onclick()');assert.equal(run('layoutState.left'),true);assert.equal(run('layoutState.time'),true);
assert.equal(run('parseSeek("01:23.500")'),83.5);assert.equal(run('formatSeek(83.5)'),"01:23.500");assert.equal(run('parseSeek("105.6")'),105.6);
run('selection.clear();selection.add("s:"+ensureSubId(P.subtitles[0]));loopEnabled=true');assert.equal(run('loopSpan().start'),run('P.subtitles[0].start'));assert.equal(run('loopSpan().end'),run('P.subtitles[0].end'));run('loopEnabled=false');
assert.equal(run('fileKind({name:"test.SRT",type:""})'),"srt");assert.equal(run('fileKind({name:"test.mp3",type:""})'),"audio");assert.equal(run('fileKind({name:"test.webp",type:""})'),"image");assert.equal(run('fileKind({name:"test.exe",type:""})'),null);
run('markChanged()');assert.equal(run('dirty'),true);run('markClean()');assert.equal(run('dirty'),false);
assert.equal(run('isFullPreview()'),false);run('$("previewPanel").classList.add("fullscreenFallback")');assert.equal(run('isFullPreview()'),true);run('$("previewPanel").classList.remove("fullscreenFallback")');
const layout=run('previewDimensions(1290,335,1920,1080,1)');assert.equal(layout.height,335);assert(Math.abs(layout.width-595)<=1);assert.equal(layout.stageHeight,335);assert.equal(layout.stageWidth,1290);let zoom=run('previewDimensions(1290,335,1920,1080,2)');assert.equal(zoom.height,670);assert(Math.abs(zoom.width-1191)<=1);assert.equal(zoom.stageHeight,670);
let portrait=run('previewDimensions(800,440,1080,1920,1)');assert.equal(portrait.height,440);assert(Math.abs(portrait.width-247)<=1);run('$("expandWork").onclick()');assert.equal(run('layoutState.left'),false);assert.equal(run('layoutState.time'),false);run('$("expandWork").onclick()');assert.equal(run('layoutState.left'),true);assert.equal(run('layoutState.time'),true);
// V1.5: Studio spectrum is deterministic, stereo-aware, and opt-in for legacy projects.
run('P=initial();P.quality=720;P.duration=3;let zL=Float32Array.from({length:48000*3},(_,i)=>i<48000*1.8?.22*Math.sin(2*Math.PI*100*i/48000)+.12*Math.sin(2*Math.PI*5000*i/48000):0),zR=Float32Array.from(zL,x=>-x);audioBuffer={duration:3,sampleRate:48000,length:zL.length,numberOfChannels:2,getChannelData:i=>i?zR:zL};originalAudioBuffer=audioBuffer;P.audio={name:"synthetic",data:"data:audio/wav;base64,",start:0,offset:0,length:3};P.layers=[];updateProjectUI()');
assert(run('studioSpectrumFrame(.7).energy')>.4);
assert(run('Math.max(...studioSpectrumFrame(.7).bands)')>.7);
assert.equal(run('Math.max(...studioSpectrumFrame(2.8).bands)'),0);
assert.equal(run('Math.max(...studioSpectrumFrame(3.1).bands)'),0);
run('let studioViz=baseLayer("visualizer",{vizDesign:"studio",vizType:"bars",name:"Studio",x:50,y:50,vizW:72,vizH:55,color:"#fff0ce",color2:"#c89750",opacity:95,glow:8,barCount:48,sensitivity:1,rpm:33.3,labelArt:false});P.layers=[studioViz];selected=studioViz.id;selection.clear();selection.add("l:"+studioViz.id);updateProjectUI()');
const crypto=require("node:crypto"),digest=()=>crypto.createHash("sha256").update(canvas.toBuffer("image/png")).digest("hex"),seenViz=new Set();
for(const type of ["bars","mirror","wave","ribbon","vinyl","radial"]){
 context.vizType=type;run('studioViz.vizType=vizType;render(.7)');let hash=digest();run('render(.7)');assert.equal(digest(),hash,type+" same timestamp must match");seenViz.add(hash);run('render(2.8)');assert.notEqual(digest(),hash,type+" responds to actual PCM");
}
assert.equal(seenViz.size,6);run('studioViz.vizType="bars";updateProjectUI();applyVizPalette(studioViz,VIZ_PALETTES[2])');assert.equal(run('studioViz.color'),"#d4f7ff");run('undoEdit()');assert.equal(run('P.layers[0].color'),"#fff0ce");
assert.equal(run('normalProject({version:1,layers:[{type:"visualizer",vizType:"bars",name:"legacy"}],subtitles:[]}).layers[0].vizDesign'),undefined);
assert.equal(run('normalProject({version:1,layers:[],subtitles:[]}).backdropStyle'),undefined);
assert.equal(run('initial().layers.find(q=>q.name==="廠牌").brandMark'),true);
console.log("PASS: V1.5 six deterministic studio effects, stereo anti-phase PCM, silence, palette undo and legacy compatibility");
// V1.5.1: record sleeve, player progress, deterministic image effects and typography.
run('P=initial();P.duration=3;P.quality=720;P.layers=[];updateProjectUI();addRecordLayout()');
assert.equal(run('P.layers.length'),3);
assert.equal(run('P.layers[0].vizType'),"sleeve");assert.equal(run('P.layers[1].vizType'),"player");
run('render(.7)');let recordHash=digest();run('render(.7)');assert.equal(digest(),recordHash);run('render(1.7)');assert.notEqual(digest(),recordHash);
run('undoEdit()');assert.equal(run('P.layers.length'),0);
run('addRecordLayout();let titlePoster=P.layers[2];applyPosterStyle(titlePoster,POSTER_STYLES.find(q=>q.id==="cinema"))');assert.equal(run('titlePoster.posterStyle'),"cinema");assert.equal(run('normalProject(P).layers[2].textWidth'),104);
assert.equal(run('brandMode({brandMark:true})'),"orbit");assert.equal(run('brandMode({brandMark:true,brandMarkStyle:"record"})'),"record");assert.equal(run('brandMode({brandMark:true,brandMarkStyle:"none"})'),"none");
run('let fxTest=baseLayer("background",{imageFx:"shake",fxStrength:50,fxSpeed:1})');assert.equal(run('JSON.stringify(imageEffect(fxTest,.7))'),run('JSON.stringify(imageEffect(fxTest,.7))'));assert.notEqual(run('JSON.stringify(imageEffect(fxTest,.7))'),run('JSON.stringify(imageEffect(fxTest,1.7))'));
run('fxTest.imageFx="bassPulse"');assert(run('imageEffect(fxTest,.7).z')>=1);assert.equal(run('imageEffect(fxTest,2.8).z'),1);
run('let visSize=P.layers[0];let ratioBefore=visSize.vizW/visSize.vizH;resizeObject(visSize,30)');assert(Math.abs(run('visSize.vizW/visSize.vizH-ratioBefore'))<1e-7);assert(run('visSize.vizW')<=100&&run('visSize.vizH')<=90);
console.log("PASS: V1.5.1 record composition, undo, deterministic render, type presets, brand compatibility and bounded aspect-preserving scale");
// V1.5.2 independent timeline particle layer and timestamp-based effects.
run('P=initial();P.duration=10;P.quality=720;P.layers=[baseLayer("text",{...baseText(),text:"CELESTIAL",font:"Celestial Test Poster",weight:"400",size:10,y:45,motion:"none"})];updateProjectUI();addParticles()');
assert.equal(run('P.layers[0].type'),"particles");
assert.equal(run('normalProject(JSON.parse(JSON.stringify(P))).layers[0].type'),"particles");
assert.equal(run('exportStyle().layers[0].type'),"particles");
run('let particleTest=P.layers[0];let originalParticle=JSON.stringify(particleFrame(particleTest,2));');
assert(run('originalParticle===JSON.stringify(particleFrame(particleTest,2))'));
assert(run('originalParticle!==JSON.stringify(particleFrame(particleTest,4))'));
run('render(2)');let ph=digest();run('render(2)');assert.equal(digest(),ph);run('render(4)');assert.notEqual(digest(),ph);
run('applyParticlePreset(particleTest,"ember")');assert.equal(run('particleTest.particleStyle'),"ember");run('undoEdit()');assert.equal(run('P.layers[0].particleStyle'),"starlight");
run('P.layers[0].visible=false;P.layers[1].textFx="none";render(2)');const normalText=digest(),fxHashes=new Set([normalText]);
run('P.layers[1].visible=false;render(2)');assert.notEqual(digest(),normalText,'fixture text must be visibly rendered');run('P.layers[1].visible=true');
for(let fx of ["champagne","aurora","neon","outline","echo","sweep"]){context.textFX=fx;run('P.layers[1].textFx=textFX;P.layers[1].textFxColor="#72ddff";P.layers[1].textFxStrength=72;render(2)');fxHashes.add(digest());let h=digest();run('render(2)');assert.equal(digest(),h)}
assert(fxHashes.size>=5,"distinct text treatments");
assert.equal(run('imageEffect({type:"background",imageFx:"cinemaBreath",fxStrength:0},2).z'),1);
assert(run('imageEffect({type:"background",imageFx:"cinemaBreath",fxStrength:60},4).z')>1);
console.log("PASS: V1.5.2 deterministic particle simulation+render, particle style round trip/undo, artistic text treatments and slow breathing");


console.log('PASS: V1.2.1 preview fit math (reported panel dimensions and portrait), zoom stage, expand/restore');
console.log('PASS: V1.2 modular dock modes, layout restore, timecode parsing, selected loop, file classification, dirty project flag, fullscreen CSS fallback');
console.log('PASS: V1 SRT/style/project, default subtitle position, multi-move/trim/restore, audio trim source mapping, PCM FFT signal/silence differentiation, rendered 4 visualizers, 9:16 size');
// V1.3 lyric tap workflow and calibration.
run('P=initial();P.duration=12;audioBuffer=null;P.subtitles=lyricsToCues("[Verse 1]\\n第一句\\n\\n【副歌】\\n第二句\\n第三句",0,12);selectedSub=0;resetSyncQueue();updateProjectUI()');
assert.equal(run('P.subtitles.length'),3);assert.equal(run('P.subtitles[0].timingState'),"estimated");assert.equal(run('P.subtitles[2].end'),12);
el("stampOffset").value=0;el("stampGap").value=100;
run('position=1.2;stampStart();position=2.4;stampEnd()');assert.equal(run('P.subtitles[0].start'),1.2);assert.equal(run('P.subtitles[0].end'),2.4);assert.equal(run('P.subtitles[0].timingState'),"timed");assert.equal(run('syncCursor'),1);
run('position=3;stampContinuous();position=4.2;stampContinuous();position=5.2;stampEnd()');assert(Math.abs(run('P.subtitles[1].end')-4.1)<1e-8);assert.equal(run('P.subtitles[2].start'),4.2);assert.equal(run('P.subtitles[2].end'),5.2);assert.equal(run('P.subtitles.filter(q=>q.timingState==="timed").length'),3);
run('undoSync()');assert.equal(run('P.subtitles[2].timingState'),"start-marked");
run('let manualProject=normalProject(JSON.parse(JSON.stringify(P)))');assert.equal(run('manualProject.subtitles[0].timingState'),"timed");
run('let check=[{start:1,end:2,text:"A",sid:"a"},{start:1.8,end:3,text:"B",sid:"b"},{start:4,end:4.1,text:"C",sid:"c"}]');assert.equal(run('validateSubtitleTimings(check,3.8,null).length'),3);
run('let m=calibrationTransform({source:1,actual:1.5},{source:4,actual:4.8})');assert(Math.abs(run('m.slope')-1.1)<1e-8);assert(Math.abs(run('m.offset')-.4)<1e-8);
run('let cs=[{start:1,end:2,text:"A"},{start:4,end:5,text:"B"}];applySubtitleCalibration({source:1,actual:1.5},{source:4,actual:4.8},cs)');assert.equal(run('cs[0].start'),1.5);assert.equal(run('cs[1].start'),4.8);
run('let songTpl=initial();songTpl.name="Previous";songTpl.audio={name:"old.wav",data:"synthetic"};songTpl.subtitles=[{start:1,end:2,text:"A"}];songTpl.layers[0].data="synthetic cover";let titleLayer=baseLayer("text",{...baseText(),name:"歌名",text:"Old song",start:2,end:4});songTpl.layers.push(titleLayer,baseLayer("image",{data:"synthetic logo",name:"logo.png"}));let songNext=buildNextSong(songTpl,"New song",titleLayer.id,false,false)');
assert.equal(run('songNext.name'),"New song");assert.equal(run('songNext.audio'),null);assert.equal(run('songNext.subtitles.length'),0);assert.equal(run('songNext.layers[0].data'),undefined);assert.equal(run('songNext.layers.find(l=>l.name==="歌名").text'),"New song");assert.equal(run('songNext.layers.find(l=>l.name==="歌名").end'),0);assert.equal(run('songTpl.layers[0].data'),"synthetic cover");assert.equal(run('songNext.layers.find(l=>l.name==="廠牌").text'),run('songTpl.layers.find(l=>l.name==="廠牌").text'));
assert.equal(run('buildNextSong(songTpl,"Other",titleLayer.id,true,true).layers.find(l=>l.type==="image").data'),"synthetic logo");
console.log("PASS: V1.3 lyric text estimates, manual onset/end, continuous tap, undo, timing flags, two anchors, warning checks, next-song template strips previous media");

// V1.4: project mapping, manual protection, conflict rejection, rollback, persistence.
run('P=initial();P.duration=30;P.subtitles=[{sid:"one",start:0,end:1,text:"測試一",timingState:"estimated"},{sid:"two",start:3,end:4,text:"測試二",timingState:"timed"},{sid:"three",start:9,end:10,text:"測試三",timingState:"estimated"}];resetSyncQueue();updateProjectUI()');
run('let aiDemo=aiPlan(P.subtitles,[{index:0,status:"candidate",start:.5,end:1.5,coverage:1},{index:1,status:"candidate",start:1,end:2,coverage:1},{index:2,status:"unmatched",coverage:0}],{start:5,length:15},30)');
assert.equal(run('aiDemo.proposed[0].start'),5.5);
assert.equal(run('aiDemo.fixed'),1);
assert.equal(run('aiDemo.unmatched[0]'),"three");
run('applyAiPlan(aiDemo)');
assert.equal(run('P.subtitles.find(q=>q.sid==="one").start'),5.5);
assert.equal(run('P.subtitles.find(q=>q.sid==="one").text'),"測試一");
assert.equal(run('P.subtitles.find(q=>q.sid==="two").start'),3);
assert.equal(run('P.subtitles.find(q=>q.sid==="three").timingState'),"ai-unmatched");
assert.equal(run('normalProject(P).subtitles.find(q=>q.text==="測試一").timingState'),"ai-candidate");
run('undoSync()');assert.equal(run('P.subtitles.find(q=>q.sid==="one").start'),0);
assert.equal(run('P.subtitles.find(q=>q.sid==="three").timingState'),"estimated");
assert.equal(run('aiPlan(P.subtitles,[{index:0,status:"candidate",start:2.5,end:3.5,coverage:1},{index:1,status:"unmatched"},{index:2,status:"candidate",start:14,end:20,coverage:1}],{start:0,length:15},30).proposed.length'),0);
assert.throws(()=>run('aiPlan(P.subtitles,[],{start:0,length:15},30)'));
// New tail hold cannot create overlap or overwrite adjusted times.
run('let padCues=[{sid:"a",start:0,end:1,timingState:"estimated"},{sid:"b",start:1,end:2,timingState:"estimated"},{sid:"c",start:4,end:5,timingState:"adjusted"},{sid:"d",start:6,end:7,timingState:"estimated"}],padResults=[{index:0,status:"candidate",coverage:1,start:0,end:1},{index:1,status:"candidate",coverage:1,start:1.2,end:3.9},{index:2,status:"candidate",coverage:1,start:4,end:5},{index:3,status:"candidate",coverage:1,start:6,end:7.9}],padPlan=aiPlan(padCues,padResults,{start:0,length:8},8,.35)');
assert.equal(run('padPlan.proposed[0].end'),1.2);
assert.equal(run('padPlan.proposed[1].end'),4);
assert.equal(run('padPlan.proposed[2].end'),8);
assert.equal(run('padPlan.fixed'),1);
assert.equal(run('aiPlan(padCues,padResults,{start:0,length:8},8,0).proposed[0].end'),1.1);
assert.equal(run('aiPlan(padCues,padResults,{start:0,length:8},8,.75).proposed[0].end'),1.2);
run('P=initial();P.duration=20;P.subtitles=[{sid:"a",start:0,end:3,text:"A",timingState:"estimated",lyricOrder:0},{sid:"b",start:3,end:6,text:"B",timingState:"estimated",lyricOrder:1},{sid:"c",start:6,end:9,text:"C",timingState:"estimated",lyricOrder:2}];resetSyncQueue();updateProjectUI();let recovery=aiPlan(P.subtitles,[{index:0,status:"candidate",start:5,end:7,coverage:.7,reason:"phonetic_context"},{index:1,status:"unmatched",coverage:0},{index:2,status:"candidate",start:10,end:11,coverage:.63,reason:"phonetic_context_review"}],{start:0,length:20},20);applyAiPlan(recovery)');
assert.equal(run('recovery.proposed.length'),2);
assert.equal(run('recovery.proposed[0].end'),7.3);
assert.equal(run('recovery.pending.length'),1);
assert.equal(run('currentCaption(4)'),null);
assert.equal(run('srtString().includes(String.fromCharCode(10)+"B"+String.fromCharCode(10))'),false);
assert.equal(run('P.subtitles.find(q=>q.text==="C").aiReview'),true);
run('P=normalProject(JSON.parse(JSON.stringify(P)));resetSyncQueue()');
assert.equal(run('syncOrder.map(id=>P.subtitles.find(q=>q.sid===id).text).join("")'),"ABC");
// Native master PCM uses direct sample copies and bounded silence.
run('let masterFixture=[Float32Array.from([0,.25,.5,.75,1]),Float32Array.from([0,-.25,-.5,-.75,-1])],masterSpan={start:.1,end:.4,offset:.1,length:.3};let nativeBlock=nativePcmBlock(masterFixture,10,masterSpan,0,0,5)');
assert.deepEqual(Array.from(run('nativeBlock')),[0,0,.25,-.25,.5,-.5,.75,-.75,0,0]);
let same=run('exportAudioSampler(masterFixture,10,10,masterSpan,0)(0,5,true)');
assert.deepEqual(Array.from(same),Array.from(run('nativeBlock')));
console.log("PASS: V1.4 AI candidate mapping, timing-state persistence, manual protection, rollback and bounds/conflict rejection");


// V1.4.1: overlapping clips pack into non-overlapping rows without changing timestamps.
assert(!fs.readFileSync('Celestial_Studio.html','utf8').includes('id="demo"'));
run('P=initial();P.duration=20;P.layers=[baseLayer("image",{id:"lower",name:"Lower",start:0,end:15}),baseLayer("text",{id:"upper",name:"Upper",start:3,end:5}),baseLayer("mask",{id:"mask",start:6,end:8})];P.subtitles=[{sid:"u",start:1,end:4,text:"U",timingState:"timed"},{sid:"v",start:2,end:5,text:"V",timingState:"estimated"},{sid:"w",start:5,end:6,text:"W",timingState:"estimated"}];audioBuffer=null;selection.clear();selected=null;selectedSub=-1;updateProjectUI()');
assert.equal(run('timelineGroups().sub.length'),2);
assert.equal(run('timelineGroups().layers.length'),2);
assert.equal(run('timelineGroups().layers[0].some(q=>q.key==="l:upper")'),true);
assert.equal(run('timelineGroups().layers[1].some(q=>q.key==="l:lower")'),true);
assert.equal(run('P.subtitles[1].start'),2);
assert.equal(run('timelineGroups().sub.every(row=>row.every((q,i)=>!i||row[i-1].end<=q.start))'),true);
function shortcut(key,opts={}){let prevented=false;context.kEvent={key,code:key===" "?"Space":"",preventDefault:()=>{prevented=true},...opts};run('handleEditorKey(kEvent)');return prevented}
const ctrl={ctrlKey:true};
run('selection.add("s:u");selection.add("l:upper");position=8;showSelection("l:upper")');
assert(shortcut("c",ctrl));assert(shortcut("v",ctrl));
assert.equal(run('P.subtitles.length'),4);assert.equal(run('P.layers.length'),4);
assert.equal(run('P.subtitles.find(q=>q.sid!=="u"&&q.text==="U").start'),8);
assert.equal(run('P.layers.find(q=>q.id!=="upper"&&q.name==="Upper").start'),10);
assert.equal(run('P.subtitles.find(q=>q.sid!=="u"&&q.text==="U").timingState'),"adjusted");
assert.equal(run('selection.size'),2);
assert(shortcut("Delete"));assert.equal(run('P.subtitles.length'),3);assert.equal(run('P.layers.length'),3);
assert(shortcut("z",ctrl));assert.equal(run('P.subtitles.length'),4);assert.equal(run('P.layers.length'),4);
assert(shortcut("z",ctrl));assert.equal(run('P.subtitles.length'),3);assert.equal(run('P.layers.length'),3);
assert(shortcut("y",ctrl));assert.equal(run('P.subtitles.length'),4);
assert(shortcut("z",{ctrlKey:true,shiftKey:true})===true);assert.equal(run('P.subtitles.length'),3); // redo delete if available
// Sync mode does not collapse timeline multiselection.
run('selection.clear();selection.add("s:u");selection.add("s:v");tabTo("sync");showSelection("s:v")');assert.equal(run('selection.size'),2);
// Typing focus preserves native browser shortcuts and text deletion.
context.document.activeElement={tagName:"TEXTAREA"};
assert.equal(shortcut("Delete"),false);assert.equal(shortcut("z",ctrl),false);
assert.equal(run('P.subtitles.length'),3);
delete context.document.activeElement;
// Delete audio and restore actual decoded buffer without re-decoding; clipboard can restore a removed song.
run('P=initial();P.duration=10;P.audio={name:"Synthetic",data:"data:audio/wav;base64,AAAA",start:1,offset:.5,length:1};audioBuffer={duration:2,sampleRate:48000,length:pcm.length,numberOfChannels:1,getChannelData:()=>pcm};selection.clear();selection.add("a");updateProjectUI();let originalBuffer=audioBuffer');
assert(shortcut("c",ctrl));assert(shortcut("Delete"));assert.equal(run('P.audio'),null);assert.equal(run('audioBuffer'),null);
assert(shortcut("z",ctrl));assert.equal(run('audioBuffer===originalBuffer'),true);assert.equal(run('audioSpan().offset'),.5);
assert(shortcut("Delete"));run('position=3');assert(shortcut("v",ctrl));assert.equal(run('audioSpan().start'),3);assert.equal(run('audioSpan().offset'),.5);
assert.equal(run('audioBuffer===originalBuffer'),true);
console.log("PASS: V1.4.1 lane packing, visual order, multi-object C/V, Delete, undo/redo, native text focus and decoded-audio restoration");

(async()=>{
  const utf8=new TextEncoder().encode("測試");context.testUtf8={arrayBuffer:async()=>utf8.buffer};assert.equal(await run("decodeSubtitleFile(testUtf8)"),"測試");
  let queued=[];
  context.requestAnimationFrame=()=>{};context.setTimeout=(fn,ms)=>{if(fn.name==="tick"){queued.push(fn);return 0}return setTimeout(fn,ms)};
  const tr={stop(){}};
  const stream={getVideoTracks:()=>[tr],getAudioTracks:()=>[tr],getTracks:()=>[tr]};
  cn.captureStream=()=>stream;
  class FakeMS{constructor(tracks){this.tracks=tracks}getTracks(){return this.tracks}}
  class FakeRecorder{
    static isTypeSupported(){return true}
    constructor(stream,opts){this.mimeType=opts.mimeType;this.state="inactive"}
    start(){this.state="recording"}
    stop(){this.state="inactive";this.ondataavailable({data:new Blob(["fake"])});this.onstop()}
  }
  context.MediaStream=FakeMS;context.MediaRecorder=FakeRecorder;context.window.MediaRecorder=FakeRecorder;
  context.fakeAC={currentTime:0,resume:async()=>{},createMediaStreamDestination:()=>({stream})};
  run('P=initial();P.name="test";P.duration=30;audioBuffer=null;AC=fakeAC;position=5;let capturedName=null;download=(b,n)=>{capturedName=n};updateProjectUI()');
  await run('startExport({preview:true,realtime:true})');
  assert.equal(run('recording'),true);assert.equal(run('position'),5);
  context.fakeAC.currentTime=2;queued.shift()(0);assert.equal(run('position'),7);
  context.fakeAC.currentTime=10;queued.shift()(0);assert.equal(run('recording'),false);assert.equal(run('position'),5);
  assert(run('capturedName').endsWith('_試輸出.mp4'));assert.equal(run('P.duration'),30);
  console.log('PASS: 10s export controller preserves project duration, starts at playhead and restores position (mock MediaRecorder)');
})().catch(e=>{console.error(e);process.exitCode=1});
