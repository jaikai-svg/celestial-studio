// Optional real Chromium smoke test. Install playwright and provide CHROMIUM_EXECUTABLE
// or install @sparticuz/chromium for a local headless binary. No personal media used.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  let executablePath=process.env.CHROMIUM_EXECUTABLE,args=['--no-sandbox'];
  if(!executablePath){let headless=require('@sparticuz/chromium');headless=headless.default||headless;executablePath=await headless.executablePath();args=headless.args}
  if(process.env.CHROMIUM_CPU)args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--autoplay-policy=no-user-gesture-required"];
  const browser=await chromium.launch({headless:true,executablePath,args});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve('Celestial_Studio.html')).href);
    assert.equal(await page.locator('#demo').count(),0);
    assert.equal(await page.locator('#clearSelection').count(),0);
    // Design contract: controls remain present, have meaningful accessible names,
    // and the timeline/canvas never require scrolling the whole workspace.
    assert.equal(await page.locator('.brand-emblem').count(),1);
    assert.equal(await page.getByRole('button',{name:'儲存專案 (Ctrl+S)',exact:true}).count(),1);
    assert(await page.evaluate(()=>[...document.querySelectorAll('button.icon-only')].every(b=>b.getAttribute('aria-label')&&b.title&&getComputedStyle(b,'::before').maskImage!=='none')));
    for(let viewport of [{width:1920,height:1080},{width:1440,height:900},{width:1280,height:720},{width:1024,height:768},{width:820,height:720}]){
      await page.setViewportSize(viewport);await page.evaluate(()=>fitPreview());await page.waitForTimeout(100);
      let geometry=await page.evaluate(()=>{let c=C.getBoundingClientRect(),f=$("canvasFrame").getBoundingClientRect(),t=$("timelinePanel").getBoundingClientRect(),controls=document.querySelector(".controls").getBoundingClientRect();return {ratio:c.width/c.height,target:C.width/C.height,cw:c.width,ch:c.height,fw:f.width,fh:f.height,bottom:t.bottom,view:innerHeight,scroll:document.body.scrollWidth,width:innerWidth,controls:controls.right,seek:$("seekTime").getBoundingClientRect().right}});
      assert(Math.abs(geometry.ratio-geometry.target)<.025);assert(geometry.cw<=geometry.fw+1&&geometry.ch<=geometry.fh+1);assert(geometry.bottom<=geometry.view);assert(geometry.scroll<=geometry.width);assert(geometry.seek<=geometry.controls);
    }
    await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>fitPreview());
    await page.locator('#dockLeft').click();assert.equal(await page.locator('#dockLeft').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#leftPanel').isVisible(),false);
    await page.locator('#dockLeft').click();assert.equal(await page.locator('#dockLeft').getAttribute('aria-pressed'),'true');
    console.log('PASS: black-gold icon accessibility, dock controls, 5 desktop viewport sizes, aspect-preserving preview and visible timeline');

    await page.evaluate(()=>{
      P=initial();P.duration=20;P.layers=[baseLayer("image",{id:"low",name:"Lower",start:0,end:15}),baseLayer("text",{...baseText(),id:"high",name:"Upper",text:"Upper",start:3,end:5})];
      P.subtitles=[{sid:"a1",start:1,end:4,text:"First",timingState:"timed"},{sid:"a2",start:5,end:7,text:"Second",timingState:"estimated"},{sid:"a3",start:12,end:14,text:"Third",timingState:"estimated"}];
      selection.clear();selected=null;selectedSub=-1;updateProjectUI();
    });
    const clip=id=>page.locator(`.clip[data-key="${id}"]`);
    const rows=()=>page.evaluate(()=>timelineGroups().sub.length);
    assert.equal(await rows(),1);
    // Drag a subtitle backwards into the previous subtitle. The live DOM separates rows.
    const box=await clip('s:a2').boundingBox();
    const px=await page.evaluate(()=>timelinePixels()/timelineLength());
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();await page.mouse.move(box.x+box.width/2-3*px,box.y+box.height/2,{steps:5});
    assert.equal(await rows(),2);
    const a=await clip('s:a1').boundingBox(),b=await clip('s:a2').boundingBox();
    assert.notEqual(a.y,b.y,'overlap tracks physically separate in the browser');
    await page.mouse.up();
    // V1.5.4: only actual overlap occupies secondary subtitle lanes.
    const moved=await clip('s:a2').boundingBox();
    await page.mouse.move(moved.x+moved.width/2,moved.y+moved.height/2);
    await page.mouse.down();await page.mouse.move(moved.x+moved.width/2+6*px,moved.y+moved.height/2,{steps:7});await page.mouse.up();
    assert.equal(await rows(),1);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="a2").lane),0);
    await page.keyboard.press('Control+z');assert.equal(await rows(),2);
    await page.keyboard.press('Control+z');assert.equal(await rows(),1);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="a2").start),5);
    // A moving CC2 clip starting before CC1 must not displace the stationary primary cue.
    await page.evaluate(()=>{P.subtitles=[{sid:"stable",start:4,end:8,text:"Stable",lane:0},{sid:"moving",start:5,end:6,text:"Moving",lane:1}];selection.clear();updateProjectUI()});
    const second=await clip('s:moving').boundingBox();
    await page.mouse.move(second.x+second.width/2,second.y+second.height/2);await page.mouse.down();
    await page.mouse.move(second.x+second.width/2-1.5*px,second.y+second.height/2,{steps:6});
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="stable").lane),0);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="moving").lane),1);
    await page.mouse.up();
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="stable").lane),0);
    await page.evaluate(()=>{P.subtitles=[{sid:"a1",start:1,end:4,text:"First",timingState:"timed"},{sid:"a2",start:5,end:7,text:"Second",timingState:"estimated"},{sid:"a3",start:12,end:14,text:"Third",timingState:"estimated"}];selection.clear();updateProjectUI()});
    // Row-scoped marquee, crossing into another row still selects only the origin row.
    const ca=await clip('s:a1').boundingBox(),cb=await clip('s:a2').boundingBox(),cc=await clip('s:a3').boundingBox();
    const originalPosition=await page.evaluate(()=>position);
    await page.mouse.move(ca.x-8,ca.y+ca.height/2);
    await page.mouse.down();await page.mouse.move(cb.x+cb.width+8,cb.y+cb.height+18,{steps:8});
    assert.equal(await page.locator('.track-marquee').count(),1);
    assert.deepEqual(await page.evaluate(()=>[...selection].sort()),['s:a1','s:a2']);
    await page.mouse.up();
    assert.equal(await page.locator('.track-marquee').count(),0);
    assert.equal(await page.evaluate(()=>position),originalPosition);
    // Hold Ctrl to add a disjoint range, reverse drag and Escape restore selection.
    await page.keyboard.down('Control');await page.mouse.move(cc.x+cc.width+8,cc.y+cc.height/2);
    await page.mouse.down();await page.mouse.move(cc.x-8,cc.y+cc.height/2,{steps:5});await page.mouse.up();await page.keyboard.up('Control');
    assert.equal(await page.evaluate(()=>selection.size),3);
    await page.mouse.move(ca.x-8,ca.y+ca.height/2);await page.mouse.down();await page.mouse.move(ca.x+ca.width+8,ca.y+ca.height/2,{steps:5});
    await page.keyboard.press('Escape');await page.mouse.up();
    assert.equal(await page.evaluate(()=>selection.size),3);
    // Box selection is usable immediately for grouped move with a single undo.
    await page.mouse.move(ca.x-8,ca.y+ca.height/2);await page.mouse.down();await page.mouse.move(cb.x+cb.width+8,cb.y+cb.height/2,{steps:6});await page.mouse.up();
    const moveA=await clip('s:a1').boundingBox();
    await page.mouse.move(moveA.x+moveA.width/2,moveA.y+moveA.height/2);await page.mouse.down();await page.mouse.move(moveA.x+moveA.width/2+px*.5,moveA.y+moveA.height/2,{steps:5});await page.mouse.up();
    assert(Math.abs(await page.evaluate(()=>P.subtitles.find(q=>q.sid==='a1').start)-1.5)<.06);
    assert(Math.abs(await page.evaluate(()=>P.subtitles.find(q=>q.sid==='a2').start)-5.5)<.06);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==='a3').start),12);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==='a1').start),1);
    console.log("PASS: same-track marquee, additive reverse box, cancel, batch move and undo");
    // Actual multi-select and keyboard copy/paste at a blank ruler position.
    await clip('s:a1').click();await clip('s:a2').click({modifiers:['Control']});
    assert.equal(await page.evaluate(()=>selection.size),2);
    await page.keyboard.press('Control+c');
    const ruler=await page.locator('#ruler').boundingBox();
    await page.mouse.click(ruler.x+ruler.width*.4,ruler.y+5);
    await page.keyboard.press('Control+v');
    assert.equal(await page.evaluate(()=>P.subtitles.length),5);
    assert.equal(await page.evaluate(()=>[...selection].length),2);
    assert(Math.abs(await page.evaluate(()=>P.subtitles.find(q=>q.sid!=="a1"&&q.text==="First").start)-8)<.06);
    await page.keyboard.press('Delete');
    assert.equal(await page.evaluate(()=>P.subtitles.length),3);
    await page.keyboard.press('Control+z');assert.equal(await page.evaluate(()=>P.subtitles.length),5);
    await page.keyboard.press('Control+z');assert.equal(await page.evaluate(()=>P.subtitles.length),3);
    await page.keyboard.press('Control+y');assert.equal(await page.evaluate(()=>P.subtitles.length),5);
    await page.keyboard.press('Control+Shift+z');assert.equal(await page.evaluate(()=>P.subtitles.length),3);
    // Native text editing does not delete selected timeline clips.
    await clip('s:a1').click();await page.locator('#subText').focus();
    await page.keyboard.press('Home');await page.keyboard.press('Delete');
    assert.equal(await page.evaluate(()=>P.subtitles.length),3);
    // Real CSS z-order for overlapping layers.
    let upper=await clip('l:high').boundingBox(),lower=await clip('l:low').boundingBox();
    assert(upper.y<lower.y);
    // Project title / path only appear after pressing save; native picker tested via controlled adapter.
    await page.locator('#subText').blur();
    assert.equal(await page.locator('#projectName').count(),0);
    assert.equal(await page.locator('#outputDialog').isVisible(),false);
    await page.evaluate(()=>{
      window.showSaveFilePicker=async opts=>{window.savedOptions=opts;return {name:opts.suggestedName,createWritable:async()=>({write:async blob=>{window.savedFile=await blob.text()},close:async()=>{}})}};
    });
    await page.locator('#save').click();
    await page.locator('#outputName').fill('Browser Test');
    await page.locator('#confirmOutput').click();
    await page.waitForFunction(()=>!!window.savedFile);
    assert.equal(await page.evaluate(()=>JSON.parse(window.savedFile).name),'Browser Test');
    assert.equal(await page.evaluate(()=>window.savedOptions.suggestedName),'Browser Test.celestial.json');
    await page.waitForFunction(()=>!document.getElementById("outputDialog").classList.contains("show"));
    // Direct file mode tells the user why AI is unavailable, without changing cues.
    await page.locator('#autoAlignMain').click();
    assert.match(await page.locator('#aiStatus').textContent(), /請先匯入音樂/);
    assert.match(await page.locator('#aiConnection').textContent(), /檔案模式/);
    assert.equal(await page.evaluate(()=>aiHealthMessage({ready:true,version:1,alignmentRevision:2,editorVersion:"1.5.4"}).includes("舊版")),true);
    assert.equal(await page.evaluate(()=>aiHealthMessage({ready:false,version:1,alignmentRevision:4,editorVersion:"1.5.7"}).includes("模型缺失")),true);
    // One-click action with a synthetic backend response, no extra confirmation.
    let unexpectedDialogs=0;page.on('dialog',async d=>{unexpectedDialogs++;await d.dismiss()});
    await page.evaluate(()=>{
      P=initial();P.duration=10;P.audio={name:"Fixture",data:"data:audio/wav;base64,AAAA",start:0,offset:0,length:10};
      audioBuffer=ensureAudio().createBuffer(1,160000,16000);
      P.subtitles=[{sid:"one",start:0,end:1,text:"First",timingState:"estimated"},{sid:"two",start:3,end:4,text:"Second",timingState:"estimated"}];
      selection.clear();selected=null;selectedSub=-1;updateProjectUI();
      aiLocal=()=>true;
      aiAPI=async p=>p==="/api/status"?{ready:true,version:1,alignmentRevision:4,editorVersion:"1.5.7"}:p==="/api/align"?{id:"mock"}:{stage:"done",results:[{index:0,start:2,end:3,coverage:1,status:"candidate"},{index:1,start:7,end:8,coverage:1,status:"candidate"}]};
    });
    await page.locator('#autoAlignMain').click();
    await page.waitForFunction(()=>P.subtitles.every(q=>q.timingState==="ai-candidate"));
    assert.equal(await page.evaluate(()=>P.subtitles[0].start),2);
    assert.equal(await page.evaluate(()=>P.subtitles[0].end),3.35);
    assert.equal(unexpectedDialogs,0);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>P.subtitles[0].start),0);
    console.log("PASS: subtitle overlap lanes automatically return to main row, save dialog, one-click AI application (mock API)");
    // Actual offline file import, Worker repair, A/B, undo/redo, persistence and playback routing.
    function syntheticWav(seconds){
      const rate=48000,n=rate*seconds,b=Buffer.alloc(44+n*4);
      b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(n*4,40);
      for(let i=0;i<n;i++){let t=i/rate,active=t%2>.5&&t%2<1.5,voice=(active?.2:.01)*Math.sin(2*Math.PI*440*t),h=(active?.19:.005)*Math.sin(2*Math.PI*9000*t),side=.07*Math.sin(2*Math.PI*9000*t);b.writeInt16LE(Math.round((voice+h+side)*32767),44+i*4);b.writeInt16LE(Math.round((voice+h-side)*32767),46+i*4)}
      return b;
    }
    await page.locator('#resetLayout').click();
    await page.locator('#fileAudio').setInputFiles({name:'synth.wav',mimeType:'audio/wav',buffer:syntheticWav(4)});
    await page.waitForFunction(()=>P.audio?.name==="synth.wav"&&originalAudioBuffer===audioBuffer);
    await page.evaluate(()=>{window.originalRef=audioBuffer;window.originalData=P.audio.data;P.audio.start=2;P.audio.offset=.5;P.audio.length=2;updateProjectUI()});
    await page.locator('#audioRepair').click();
    await page.waitForFunction(()=>P.audio?.repair===REPAIR_MODE,{},{timeout:30000});
    assert(await page.evaluate(()=>audioBuffer!==window.originalRef&&P.audio.data===window.originalData&&audioBuffer.length===window.originalRef.length&&audioBuffer.numberOfChannels===2));
    assert.deepEqual(await page.evaluate(()=>[audioSpan().start,audioSpan().offset,audioSpan().length]),[2,.5,2]);
    // Both playback and export call this same scheduler, using the selected PCM buffer.
    assert(await page.evaluate(()=>{scheduleAudio(ensureAudio().destination,2.5);let ok=source.buffer===audioBuffer;stopSound();return ok}));
    await page.evaluate(()=>window.repairRef=audioBuffer);
    await page.locator('#audioRepair').click();
    assert(await page.evaluate(()=>audioBuffer===window.originalRef&&!P.audio.repair));
    await page.locator('#audioRepair').click();
    assert(await page.evaluate(()=>audioBuffer===window.repairRef&&P.audio.repair===REPAIR_MODE));
    await page.keyboard.press('Control+z');
    assert(await page.evaluate(()=>audioBuffer===window.originalRef&&!P.audio.repair));
    await page.keyboard.press('Control+y');
    assert(await page.evaluate(()=>audioBuffer===window.repairRef&&P.audio.repair===REPAIR_MODE));
    // Save/reopen via the real file input, not duplicated repaired PCM.
    let saved=await page.evaluate(()=>JSON.stringify(P));
    assert.equal(JSON.parse(saved).audio.data,await page.evaluate(()=>window.originalData));
    await page.locator('#fileOpen').setInputFiles({name:'repaired.celestial.json',mimeType:'application/json',buffer:Buffer.from(saved)});
    await page.waitForFunction(()=>P.audio?.repair===REPAIR_MODE&&audioBuffer!==window.repairRef&&audioBuffer!==originalAudioBuffer,{},{timeout:30000});
    assert.deepEqual(await page.evaluate(()=>[audioSpan().start,audioSpan().offset,audioSpan().length]),[2,.5,2]);
    await page.locator('#audioRepair').click();
    assert(await page.evaluate(()=>audioBuffer===originalAudioBuffer&&!P.audio.repair));
    // Cancellation while processing a longer synthetic file must not mutate it.
    await page.locator('#fileAudio').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:syntheticWav(40)});
    await page.waitForFunction(()=>P.audio?.name==="long.wav"&&audioBuffer===originalAudioBuffer);
    await page.locator('#audioRepair').click();
    await page.waitForFunction(()=>!!repairJob);
    await page.locator('#audioRepair').click();
    await page.waitForFunction(()=>!repairJob);
    assert(await page.evaluate(()=>!P.audio.repair&&audioBuffer===originalAudioBuffer));
    console.log("PASS: real Chromium offline Worker, repair/original switch, undo/redo, trim, save/reopen, playback routing, cancellation");
    await page.locator('#addViz').click();await page.waitForFunction(()=>P.layers.at(-1).vizDesign==="studio");
    await page.locator('[data-key="vizType"]').selectOption('vinyl');
    assert.deepEqual(await page.evaluate(()=>[P.layers.at(-1).vizW,P.layers.at(-1).vizH,P.layers.at(-1).y]),[36,45,59]);
    await page.locator('[data-key="vizType"]').selectOption('ribbon');
    assert.deepEqual(await page.evaluate(()=>[P.layers.at(-1).vizW,P.layers.at(-1).vizH,P.layers.at(-1).y]),[56,16,72]);
    assert.equal(await page.evaluate(()=>P.layers.at(-1).vizType),'ribbon');
    await page.getByRole('button',{name:'套用 月白 配色',exact:true}).click();
    assert.equal(await page.evaluate(()=>P.layers.at(-1).color),'#ffffff');
    await page.locator('#undoMain').click();assert.equal(await page.evaluate(()=>P.layers.at(-1).color),'#fff0ce');
    await page.locator('#redoMain').click();assert.equal(await page.evaluate(()=>P.layers.at(-1).color),'#ffffff');
    assert.equal(await page.evaluate(()=>normalProject(JSON.parse(JSON.stringify(P))).layers.at(-1).vizDesign),'studio');
    console.log('PASS: Studio visualization UI, palette selection, icon undo/redo and project round trip');

    // V1.5.1 clipboard/timeline selection must not replace the running audio source or jump.
    await page.evaluate(()=>{P.duration=12;P.layers=[baseLayer("background",{id:"back",start:0,end:12}),baseLayer("text",{...baseText(),id:"poster",text:"音樂故事",x:70,y:35,size:8,motion:"none",start:0,end:12})];P.subtitles=[{sid:"later",start:9,end:11,text:"Later"}];selection.clear();selected=null;updateProjectUI();updateTime(2)});
    await page.locator('#play').click();await page.waitForFunction(()=>playing&&position>2.1);
    const before=await page.evaluate(()=>{window.playingSource=source;return position});
    await clip('s:later').click();assert(await page.evaluate(p=>playing&&source===window.playingSource&&position>=p&&position<9,before));
    await page.locator('#play').click();assert.equal(await page.evaluate(()=>playing),false);
    const paused=await page.evaluate(()=>position);await clip('s:later').click();assert.equal(await page.evaluate(()=>position),paused);
    // One-click layout independent layers with single undo and real image picking.
    await page.locator('#addRecordLayout').click();
    assert.deepEqual(await page.evaluate(()=>P.layers.slice(-3).map(l=>l.vizType||l.type)),["sleeve","player","text"]);
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.length),2);
    await page.locator('#addRecordLayout').click();
    await page.evaluate(()=>{let l=P.layers.at(-1);l.text="我的歌";l.x=72;l.y=40;updateProjectUI();updateTime(3)});
    // Hit the heading using real preview coordinates, hold the pointer, wheel then release.
    const cbox=await page.locator('#canvas').boundingBox(),mx=cbox.x+cbox.width*.72,my=cbox.y+cbox.height*.4;
    const oldSize=await page.evaluate(()=>P.layers.at(-1).size);
    await page.mouse.move(mx,my);await page.mouse.down();await page.mouse.wheel(0,-140);await page.waitForTimeout(160);await page.mouse.up();
    assert(await page.evaluate(size=>P.layers.at(-1).size>size,oldSize));assert.equal(await page.evaluate(()=>selected),await page.evaluate(()=>P.layers.at(-1).id));
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.at(-1).size),oldSize);
    await page.locator('#propLayer [data-key="posterPreset"]').selectOption("cinema");assert.equal(await page.evaluate(()=>P.layers.at(-1).posterStyle),"cinema");
    await page.locator('#undoMain').click();assert.notEqual(await page.evaluate(()=>P.layers.at(-1).posterStyle),"cinema");
    await page.locator('#redoMain').click();assert.equal(await page.evaluate(()=>P.layers.at(-1).posterStyle),"cinema");
    // Actual background art, click directly, independent image motion fields.
    await page.evaluate(async()=>{const c=document.createElement("canvas");c.width=256;c.height=256;let x=c.getContext("2d");x.fillStyle="#28505b";x.fillRect(0,0,256,256);x.fillStyle="#ffd4a0";x.fillRect(64,64,128,128);P.layers[0].data=c.toDataURL();await allImagesReady();updateProjectUI();updateTime(3)});
    await page.evaluate(()=>selectLayer("back"));await page.locator('#propLayer [data-key="imageFx"]').selectOption("softBlur");
    assert.equal(await page.evaluate(()=>P.layers[0].imageFx),"softBlur");
    assert(await page.evaluate(()=>{let l=P.layers[0];return imageEffect(l,1).blur>0&&imageEffect(l,0).blur===0}));
    await page.evaluate(()=>{let l=P.layers.find(q=>q.vizType==="sleeve");selectLayer(l.id)});
    // Custom cover uses the same existing validated file-import path; no upload.
    let img=await page.evaluate(()=>P.layers[0].data.split(",")[1]);
    await page.locator('#fileReplaceImage').setInputFiles({name:"cover.png",mimeType:"image/png",buffer:Buffer.from(img,"base64")});
    await page.waitForFunction(()=>!!P.layers.find(q=>q.vizType==="sleeve")?.data);
    assert.equal(await page.evaluate(()=>normalProject(JSON.parse(JSON.stringify(P))).layers.find(q=>q.vizType==="sleeve").data),await page.evaluate(()=>P.layers.find(q=>q.vizType==="sleeve").data));
    console.log("PASS: continuous playback during clip selection, paused selection unchanged, record layout single undo, held wheel hit/scale undo, poster style, image effect and custom cover");
    if(process.env.TEST_V151_SCREENSHOT){await page.evaluate(()=>{selectLayer(P.layers.find(q=>q.vizType==="sleeve").id);updateTime(3)});await page.screenshot({path:process.env.TEST_V151_SCREENSHOT})}
    // V1.5.2 original typefaces genuinely load via FontFace from the offline pack.
    await page.evaluate(()=>{P.layers=P.layers.filter(l=>l.type!=="text");let a=baseLayer("text",{...baseText(),name:"Brush",text:"摘星以前",x:50,y:35,size:10,motion:"none"});P.layers.push(a);updateProjectUI();selectLayer(a.id)});
    await page.locator('#propLayer [data-key="posterPreset"]').selectOption('inkbrush');
    await page.waitForFunction(()=>fontReady.has("ink")&&fontReady.has("hand"),{},{timeout:30000});
    assert(await page.evaluate(()=>document.fonts.check('400 80px "CS Long Cang"')&&document.fonts.check('400 80px "CS Iansui"')));
    await page.locator('#propLayer [data-key="textFx"]').selectOption("champagne");
    assert.equal(await page.evaluate(()=>P.layers.find(l=>l.name==="Brush").textFx),"champagne");
    await page.locator('#propLayer [data-key="posterPreset"]').selectOption('festival');
    await page.waitForFunction(()=>fontReady.has("brush-en"),{},{timeout:30000});
    assert(await page.evaluate(()=>document.fonts.check('400 80px "CS Knewave"')));
    await page.locator('#addParticles').click();const beforeParticles=await page.evaluate(()=>P.layers.find(l=>l.type==="particles").particleStyle);
    assert.equal(beforeParticles,"starlight");
    await page.locator('#propLayer [data-key="particleStyle"]').selectOption("ember");
    assert.equal(await page.evaluate(()=>P.layers.find(l=>l.type==="particles").particleStyle),"ember");
    await page.locator('#undoMain').click();assert.equal(await page.evaluate(()=>P.layers.find(l=>l.type==="particles").particleStyle),"starlight");
    await page.locator('#redoMain').click();assert.equal(await page.evaluate(()=>P.layers.find(l=>l.type==="particles").particleStyle),"ember");
    assert(await page.evaluate(()=>{render(2);let a=C.toDataURL();render(2);let b=C.toDataURL();render(4);return a===b&&a!==C.toDataURL()}));
    assert.equal(await page.evaluate(()=>normalProject(JSON.parse(JSON.stringify(P))).layers.find(l=>l.type==="particles").particleStyle),"ember");
    // Every bundled face resolves locally, never an installed-font guess.
    assert(await page.evaluate(async()=>{let ok=await Promise.all(STUDIO_FONTS.map(f=>loadStudioFont(f.family)));return ok.every(Boolean)&&fontReady.size===STUDIO_FONTS.length}));
    console.log("PASS: V1.5.2 real offline FontFace loads (10/10), text effect, particles preset undo/redo, deterministic render and project compatibility");
    // V1.5.3: actual timeline drag reorder, inline rename, split, empty-row cleanup and outro preset.
    await page.evaluate(()=>{pause();P=initial();P.quality=720;P.duration=12;P.audio=null;audioBuffer=null;originalAudioBuffer=null;P.layers=[baseLayer("mask",{id:"back153",name:"背景遮罩",maskMode:"solid",color:"#224466",motion:"none",start:0,end:12}),baseLayer("text",{...baseText(),id:"front153",name:"舊標題",text:"CELESTIAL",motion:"none",y:50,start:0,end:12})];P.subtitles=[{sid:"split153",start:1,end:5,text:"第一句 第二句",lane:3,timingState:"imported"},{sid:"overlap153",start:4,end:6,text:"下一句",lane:7}];selection.clear();selected=null;updateProjectUI();updateTime(3)});
    assert.deepEqual(await page.evaluate(()=>timelineGroups().sub.map(r=>r.length)),[1,1]);
    assert.equal(await page.locator(".track[data-group=layers]").count(),2);
    let grip=page.locator('.track[data-group="layers"][data-lane="0"] .track-grip'),target=page.locator('.track[data-group="layers"][data-lane="1"] .track-name');
    await grip.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();
    let g=await grip.boundingBox(),dest=await target.boundingBox();await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+g.width/2,dest.y+dest.height/2,{steps:5});await page.mouse.up();
    assert.deepEqual(await page.evaluate(()=>P.layers.map(l=>l.id)),["front153","back153"]);
    assert.equal(await page.evaluate(()=>position),3);
    await page.keyboard.press("Control+z");assert.deepEqual(await page.evaluate(()=>P.layers.map(l=>l.id)),["back153","front153"]);
    await clip('l:front153').click();await page.keyboard.press("F2");await page.locator(".timeline-rename").fill("新標題");await page.locator(".timeline-rename").press("Enter");
    assert.equal(await page.evaluate(()=>P.layers.find(l=>l.id==="front153").name),"新標題");
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.find(l=>l.id==="front153").name),"舊標題");
    await clip('s:split153').click();await page.evaluate(()=>updateTime(3));await page.keyboard.press("Control+b");
    assert.deepEqual(await page.evaluate(()=>P.subtitles.filter(q=>q.sid!=="overlap153").map(q=>[q.start,q.end,q.text,q.timingState])),[[1,3,"第一句 ","adjusted"],[3,5,"第二句","adjusted"]]);
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.subtitles.length),2);
    assert.equal(await page.evaluate(()=>currentCaption(4.5).sid),"overlap153");
    assert(await page.evaluate(()=>{render(4.5);let before=C.toDataURL(),q=P.subtitles.shift();render(4.5);let after=C.toDataURL();P.subtitles.unshift(q);return before===after}));
    await clip('s:overlap153').click();await page.keyboard.press("Delete");assert.equal(await page.locator(".track[data-group=sub]").count(),1);
    await page.keyboard.press("Control+z");assert.equal(await page.locator(".track[data-group=sub]").count(),2);
    await clip('l:front153').click();await page.evaluate(()=>{updateTime(4);window.preSplitHash=C.toDataURL()});await page.keyboard.press("Control+b");
    assert(await page.evaluate(()=>P.layers.length===3&&P.layers.filter(q=>q.type==="text").every(q=>q.animStart===0&&q.animEnd===12)&&C.toDataURL()===window.preSplitHash));
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.length),2);
    let resetCount=await page.evaluate(()=>{let obs=new MutationObserver(()=>{});obs.observe(C,{attributes:true,attributeFilter:["width","height"]});updateProjectUI();let n=obs.takeRecords().length;obs.disconnect();return n});assert.equal(resetCount,0);
    await page.locator("#outroPreset").selectOption("gold");assert.equal(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset).length),4);
    assert(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset).every(q=>q.start>=6&&q.end===12)));
    await page.locator("#outroPreset").selectOption("neon");assert.equal(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset==="neon").length),4);assert.equal(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset==="gold").length),0);
    await page.evaluate(async()=>{await allFontsReady();updateTime(10)});
    assert(await page.evaluate(()=>{render(10);let before=C.toDataURL(),old=P.layers;P.layers=old.filter(q=>q.outroPreset);render(10);let after=C.toDataURL();P.layers=old;render(10);return before===after}),"outro must cover the old foreground completely");
    if(process.env.TEST_V153_SCREENSHOT)await page.screenshot({path:process.env.TEST_V153_SCREENSHOT});
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset==="gold").length),4);
    await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>P.layers.filter(q=>q.outroPreset).length),0);
    // Style-only export/import does not carry old sleeve art/title; project save still does.
    assert(await page.evaluate(()=>{P.layers.push(baseLayer("visualizer",{vizType:"sleeve",data:"old-art"}),baseLayer("text",{...baseText(),name:"唱片歌名",text:"OLD TRACK"}));let st=exportStyle();if(st.layers.some(l=>l.data||l.text==="OLD TRACK"))return false;let old=normalProject(JSON.parse(JSON.stringify(P)));if(!old.layers.some(l=>l.data==="old-art"))return false;P.layers.find(trackTitleLayer).text="NEW TRACK";applyStyle(st);return P.layers.find(trackTitleLayer).text==="NEW TRACK"&&!P.layers.some(l=>l.data==="old-art")}));
    console.log("PASS: V1.5.3 real timeline header reorder/undo, inline rename, subtitle and visual splits, overlapping-cue composition, blank lane cleanup, no canvas reset, editable outro swap/undo, portable style");
    await page.evaluate(()=>{P.subtitles=[];updateProjectUI()});
    await page.locator("#fileSrt").setInputFiles({name:"annotated.txt",mimeType:"text/plain",buffer:Buffer.from("排練提示）\n【主歌一】（鋼琴輕輕進場）\n這是／第一句（6）\n另一句（3）\n(保留間隔)\n【副歌】（鼓進場）\n我們再唱（4）\n（只剩伴奏）\n最後一句")});
    await page.waitForFunction(()=>$("lyricDialog").classList.contains("show"));
    assert.equal(await page.locator("#cleanedLyricsPreview").inputValue(),"這是第一句\n另一句\n(保留間隔)\n我們再唱\n最後一句");
    await page.locator("#createLyrics").click();
    assert.deepEqual(await page.evaluate(()=>P.subtitles.map(q=>q.text)),["這是第一句","另一句","我們再唱","最後一句"]);
    assert(await page.evaluate(()=>P.subtitles[2].start>P.subtitles[1].end));
    console.log("PASS: V1.5.4 TXT import and annotated lyric cleanup preview, breath marks, counts, explicit gap and clean cues");
    // Capability-dependent mode and cancellation don't disturb editing.
    const cancelConfig=await page.evaluate(()=>findBackgroundConfig());
    if(cancelConfig){
      await page.evaluate(config=>{window.cancelExportPromise=startExport({backgroundConfig:config})},cancelConfig);
      await page.waitForFunction(()=>!!backgroundJob);await page.locator("#cancelExport").click();
      await page.waitForFunction(()=>!backgroundJob);assert.equal(await page.evaluate(()=>recording),false);
      console.log("PASS: background export cancellation leaves editor unlocked");
    }
    // Optional actual video encoder round trip (decoded externally by ffprobe/ffmpeg).
    if(process.env.TEST_REPAIR_EXPORT){
      await page.locator('#fileOpen').setInputFiles({name:'export.celestial.json',mimeType:'application/json',buffer:Buffer.from(saved)});
      await page.waitForFunction(()=>P.audio?.repair===REPAIR_MODE&&audioBuffer!==originalAudioBuffer,{},{timeout:30000});
      await page.evaluate(()=>{P.duration=2;P.quality=720;P.audio.start=0;P.audio.offset=.5;P.audio.length=2;P.subtitles=[];P.layers.push(baseLayer("visualizer",{vizDesign:"studio",vizType:"ribbon",x:50,y:86,vizW:70,vizH:15,color:"#fff0ce",color2:"#c89750",opacity:95,sensitivity:1,glow:8,barCount:48}));addRecordLayout();let cover=document.createElement("canvas");cover.width=128;cover.height=128;let c=cover.getContext("2d");c.fillStyle="#614452";c.fillRect(0,0,128,128);c.fillStyle="#e9c684";c.fillRect(32,32,64,64);let bg=P.layers.find(l=>l.type==="background");bg.data=cover.toDataURL();bg.imageFx="cinemaBreath";bg.fxStrength=40;addParticles();let poster=P.layers.find(q=>q.name==="唱片歌名");poster.font="CS Knewave";poster.text="CELESTIAL";poster.textFx="neon";poster.textFxColor="#71cbea";updateProjectUI();download=(blob,name)=>{window.exportedBlob=blob;window.exportedFilename=name}});
      const family=await page.evaluate(()=>{window.recDebug=[];const MR=window.MediaRecorder;window.MediaRecorder=class extends MR{constructor(...args){super(...args);for(let type of ["start","error","stop","dataavailable"])this.addEventListener(type,e=>window.recDebug.push({type,size:e.data?.size,error:e.error?.message,mime:this.mimeType}));}};return supportedMimes().some(m=>m.includes("webm"))?"webm":"mp4"});
      if(process.env.TEST_EXPORT_CODEC)await page.evaluate(codec=>{let list=supportedMimes();supportedMimes=()=>list.filter(m=>m.includes(codec))},process.env.TEST_EXPORT_CODEC);
      const bgConfig=await page.evaluate(family=>findBackgroundConfig(family),family);
      if(bgConfig){
        await page.evaluate(config=>{window.bgExportCompletion=startExport({family:config.family,backgroundConfig:config})},bgConfig);
        await page.waitForFunction(()=>!!backgroundJob,{}, {timeout:5000});
        // The pending worker holds an independent snapshot. Edit the current project and focus another tab.
        let stillEditable=await page.evaluate(()=>{let old=P.layers.length;layerAdd(baseLayer("text",{...baseText(),text:"EDIT DURING EXPORT",start:0,end:2}));return !recording&&P.layers.length===old+1});assert(stillEditable);
        const other=await browser.newPage();await other.goto("about:blank");await other.bringToFront();
        await page.waitForFunction(()=>!!window.exportedBlob,{},{timeout:60000});await other.close();
        assert(await page.evaluate(()=>!backgroundJob));
        console.log("PASS: actual WebCodecs background export while editor remains editable and another page is foreground");
      }else{console.log("Background codec unavailable in this host; checking compatibility capture");await page.evaluate(family=>startExport({family,realtime:true}),family);}

      try{await page.waitForFunction(()=>!!window.exportedBlob,{},{timeout:15000})}catch(e){console.error(await page.evaluate(()=>({status:$("status").textContent,recording,contextState:AC?.state,currentTime:AC?.currentTime,mimes:supportedMimes(),recState:rec?.state,progress:$("progress").value,events:window.recDebug})));throw e}
      const data=await page.evaluate(async()=>({name:window.exportedFilename,data:Array.from(new Uint8Array(await window.exportedBlob.arrayBuffer()))}));
      require('node:fs').writeFileSync(process.env.TEST_REPAIR_EXPORT+'.'+data.name.split('.').pop(),Buffer.from(data.data));
      console.log('PASS: actual Chromium export contains repaired audio and video');
    }
    assert.deepEqual(errors,[]);
    if(process.env.TEST_SCREENSHOT)await page.screenshot({path:process.env.TEST_SCREENSHOT});
    console.log('PASS: real Chromium pointer drag, live lane reflow, Ctrl-click, C/V, Delete, multi-step undo/redo, text focus, visual lane order');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
