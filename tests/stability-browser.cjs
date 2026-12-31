// Real Chromium edge tests, no user media. Local fixture server only.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const host=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(fs.readFileSync('Celestial_Studio.html'));return}if(/^\/fonts\/[a-z-]+\.js$/.test(req.url)){let file=path.join(process.cwd(),req.url);if(fs.existsSync(file)){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(file));return}}res.writeHead(404);res.end()});
 await new Promise(r=>host.listen(0,'127.0.0.1',r));let b;
 try{
  let executablePath=process.env.CHROMIUM_EXECUTABLE;if(!executablePath){let h=require('@sparticuz/chromium');executablePath=await (h.default||h).executablePath()}
  b=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
  const context=await b.newContext({viewport:{width:1440,height:900}}),url='http://127.0.0.1:'+host.address().port;
  const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);
  await p.evaluate(async()=>{let cv=document.createElement('canvas');cv.width=cv.height=32;let g=cv.getContext('2d');g.fillStyle='#368a70';g.fillRect(0,0,32,32);P.layers[0].data=cv.toDataURL();P.layers[0].name='Original';await allImagesReady();updateProjectUI();window.good=P.layers[0].data;markClean()});
  await p.locator('#fileBg').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not PNG')});
  await p.waitForFunction(()=>$('status').textContent.startsWith('讀取失敗'));
  assert(await p.evaluate(()=>P.layers[0].data===window.good&&P.layers[0].name==='Original'&&!dirty));
  const invalid=await p.evaluate(()=>JSON.stringify({...P,name:'Broken',layers:P.layers.map((q,i)=>i===0?{...q,data:'data:image/png;base64,YWJj'}:q)}));
  await p.evaluate(()=>{window.old=P;window.oldBuf=audioBuffer;markChanged()});
  await p.locator('#fileOpen').setInputFiles({name:'broken.celestial.json',mimeType:'application/json',buffer:Buffer.from(invalid)});
  await p.waitForFunction(()=>$('status').textContent.includes('讀取失敗'));
  assert(await p.evaluate(()=>P===window.old&&audioBuffer===window.oldBuf&&dirty&&$('saveIndicator').textContent.includes('尚未')));
  console.log('PASS: failed cover/project import preserves original data and dirty state');
  const c=await context.newPage();await c.goto(url);
  await p.evaluate(async()=>{P.name='Draft A';markChanged();clearTimeout(draftTimer);await writeDraft()});
  await c.evaluate(async()=>{P.name='Draft B';markChanged();clearTimeout(draftTimer);await writeDraft()});
  const names=await p.evaluate(async()=>(await draftList()).map(x=>x.name));
  assert(names.includes('Draft A')&&names.includes('Draft B'));
  await p.locator('#restoreDraft').click();
  assert.equal(await p.locator('#draftDialog').isVisible(),true);
  let options=await p.locator('#draftChoice option').allTextContents();assert(options.some(t=>t.includes('Draft A'))&&options.some(t=>t.includes('Draft B')));
  await p.locator('#draftCancel').click();
  console.log('PASS: separate tabs preserve distinct drafts; recovery selector sees both');
  await p.evaluate(()=>{P=initial();P.duration=12;P.subtitles=[{sid:'a',start:7,end:8,text:'First original',lyricOrder:0},{sid:'b',start:1,end:4,text:'Second original',lyricOrder:1},{sid:'c',start:5,end:6,text:'Third original',lyricOrder:2}];selection.clear();selectedSub=-1;updateProjectUI();selection.add('s:b');splitSelected(2.5)});
  let order=await p.evaluate(()=>ensureSyncQueue().map(id=>P.subtitles.find(q=>q.sid===id).text));
  assert.equal(order[0],'First original');assert.equal(order[1]+order[2],'Second original');assert.equal(order[3],'Third original');
  await p.evaluate(()=>{P=initial();P.duration=12;P.subtitles=[{sid:'one',start:1,end:2,text:'first'},{sid:'two',start:2,end:3,text:'second'}];selection.clear();updateProjectUI();shiftAll(-3)});
  assert.deepEqual(await p.evaluate(()=>P.subtitles.map(q=>[q.start,q.end,q.lane])),[[0,1,0],[1,2,0]]);
  assert.equal(await p.evaluate(()=>initial().subtitleStyle.motion),'none');
  console.log('PASS: split source order preserved; negative batch shift preserves intervals; new caption no fade');
  await p.evaluate(()=>{P=initial();P.duration=10;P.subtitles=[{sid:'a',start:1,end:2,text:'待校正',timingState:'ai-unmatched',aiPending:true,lyricOrder:0},{sid:'b',start:3,end:4,text:'低信心',timingState:'ai-candidate',aiReview:true,lyricOrder:1,candidateStart:3,candidateEnd:3.7}];updateProjectUI();tabTo('sync')});
  // SRT export is deterministic regardless of video encoder capability.
  await p.locator('#subExport').evaluate(el=>el.click());await p.waitForFunction(()=>$('outputDialog').classList.contains('show'));
  assert(await p.locator('#confirmOutput').isDisabled());assert.match(await p.locator('#outputWarnings').textContent(),/未對齊/);
  await p.locator('#outputAck').check();assert(!(await p.locator('#confirmOutput').isDisabled()));
  await p.locator('#outputReview').click();assert.equal(await p.locator('#reviewSelect').inputValue(),'a');assert(await p.locator('#reviewAccept').isDisabled());
  await p.locator('#reviewForward').click();assert.equal(await p.locator('#reviewSelect').inputValue(),'b');
  await p.locator('#reviewAccept').click();assert.equal(await p.evaluate(()=>P.subtitles.find(q=>q.sid==='b').timingState),'timed');
  assert.equal(await p.evaluate(()=>timingEvidence(P.subtitles).n),0);
  await p.evaluate(()=>{let q=P.subtitles.find(q=>q.sid==='b');setCueStart(q,3.1);setCueEnd(q,3.9);refreshSync()});
  let e=await p.evaluate(()=>timingEvidence(P.subtitles));assert.equal(e.n,1);assert(Math.abs(e.startMedian-.1)<1e-8);assert(Math.abs(e.endMedian-.2)<1e-8);
  assert.deepEqual(errors,[]);
  console.log('PASS: export preflight acknowledgement, review queue, human marking metrics without false precision');
 }finally{if(b)await b.close();await new Promise(r=>host.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1})
