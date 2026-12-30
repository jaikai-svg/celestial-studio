// Optional real Chromium smoke test. Install playwright and provide CHROMIUM_EXECUTABLE
// or install @sparticuz/chromium for a local headless binary. No personal media used.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  let executablePath=process.env.CHROMIUM_EXECUTABLE,args=['--no-sandbox'];
  if(!executablePath){let headless=require('@sparticuz/chromium');headless=headless.default||headless;executablePath=await headless.executablePath();args=headless.args}
  const browser=await chromium.launch({headless:true,executablePath,args});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve('Celestial_Studio.html')).href);
    assert.equal(await page.locator('#demo').count(),0);
    assert.equal(await page.locator('#clearSelection').count(),0);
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
    // Moving horizontally out of overlap must not collapse the second row.
    const moved=await clip('s:a2').boundingBox();
    await page.mouse.move(moved.x+moved.width/2,moved.y+moved.height/2);
    await page.mouse.down();await page.mouse.move(moved.x+moved.width/2+6*px,moved.y+moved.height/2,{steps:7});await page.mouse.up();
    assert.equal(await rows(),2);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="a2").lane),1);
    const stored=await page.evaluate(()=>normalProject(JSON.parse(JSON.stringify(P))).subtitles.find(q=>q.text==="Second").lane);
    assert.equal(stored,1,"persistent row survives project serialization");
    // Intentional vertical drag can join a non-overlapping track.
    const moved2=await clip('s:a2').boundingBox(),row1=await clip('s:a1').boundingBox();
    await page.mouse.move(moved2.x+moved2.width/2,moved2.y+moved2.height/2);
    await page.mouse.down();await page.mouse.move(moved2.x+moved2.width/2,row1.y+row1.height/2,{steps:6});await page.mouse.up();
    assert.equal(await rows(),1);
    await page.keyboard.press('Control+z');assert.equal(await rows(),2);
    await page.keyboard.press('Control+z');assert.equal(await rows(),2);
    await page.keyboard.press('Control+z');
    assert.equal(await rows(),1);
    assert.equal(await page.evaluate(()=>P.subtitles.find(q=>q.sid==="a2").start),5);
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
    // One-click action with a synthetic backend response, no extra confirmation.
    let unexpectedDialogs=0;page.on('dialog',async d=>{unexpectedDialogs++;await d.dismiss()});
    await page.evaluate(()=>{
      P=initial();P.duration=10;P.audio={name:"Fixture",data:"data:audio/wav;base64,AAAA",start:0,offset:0,length:10};
      audioBuffer=ensureAudio().createBuffer(1,160000,16000);
      P.subtitles=[{sid:"one",start:0,end:1,text:"First",timingState:"estimated"},{sid:"two",start:3,end:4,text:"Second",timingState:"estimated"}];
      selection.clear();selected=null;selectedSub=-1;updateProjectUI();
      aiLocal=()=>true;
      aiAPI=async p=>p==="/api/status"?{ready:true,version:1,alignmentRevision:2}:p==="/api/align"?{id:"mock"}:{stage:"done",results:[{index:0,start:2,end:3,coverage:1,status:"candidate"},{index:1,start:7,end:8,coverage:1,status:"candidate"}]};
    });
    await page.locator('#autoAlignMain').click();
    await page.waitForFunction(()=>P.subtitles.every(q=>q.timingState==="ai-candidate"));
    assert.equal(await page.evaluate(()=>P.subtitles[0].start),2);
    assert.equal(unexpectedDialogs,0);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>P.subtitles[0].start),0);
    console.log("PASS: persistent lanes across horizontal edits/project load, intentional vertical merge, save dialog, one-click AI application (mock API)");
    assert.deepEqual(errors,[]);
    if(process.env.TEST_SCREENSHOT)await page.screenshot({path:process.env.TEST_SCREENSHOT});
    console.log('PASS: real Chromium pointer drag, live lane reflow, Ctrl-click, C/V, Delete, multi-step undo/redo, text focus, visual lane order');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
