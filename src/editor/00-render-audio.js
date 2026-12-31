
"use strict";
const $=id=>document.getElementById(id), visibleCanvas=$("canvas"),visibleCtx=visibleCanvas.getContext("2d",{alpha:false}),clone=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let C=visibleCanvas,ctx=visibleCtx,previewSurface=null;
// Original OFL font binaries packaged locally; only selected families load.
const STUDIO_FONTS=[{"id":"ink","family":"CS Long Cang","weight":"400","label":"古風毛筆"},{"id":"hand","family":"CS Iansui","weight":"400","label":"繁中手寫芫荽"},{"id":"serif","family":"CS Noto Serif TC","weight":"200 900","label":"思源宋體"},{"id":"sans","family":"CS Noto Sans TC","weight":"100 900","label":"思源黑體"},{"id":"brush-en","family":"CS Knewave","weight":"400","label":"英文手刷"},{"id":"future","family":"CS Orbitron","weight":"400 900","label":"電子未來"},{"id":"poster","family":"CS Bebas Neue","weight":"400","label":"窄體海報"},{"id":"pop","family":"CS Montserrat","weight":"100 900","label":"流行幾何"},{"id":"cinzel","family":"CS Cinzel","weight":"400 900","label":"電影古典"},{"id":"hand-en","family":"CS Caveat","weight":"400 700","label":"英文手寫"}];
const fontJobs=new Map(),fontReady=new Set(),fontCallbacks=new Map(),fontBytes=new Map();
function studioFont(family){return STUDIO_FONTS.find(f=>f.family===family)}
window.registerCelestialFont=(id,data)=>{let job=fontCallbacks.get(id);if(!job)return;try{let decoded=atob(data),bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);fontBytes.set(id,bytes.buffer);let face=new FontFace(job.info.family,bytes.buffer,{weight:job.info.weight});face.load().then(f=>{document.fonts.add(f);fontReady.add(id);job.resolve(true)},job.reject)}catch(e){job.reject(e)}};
function loadStudioFont(family){let info=studioFont(family);if(!info||typeof FontFace==="undefined"||!document.head)return Promise.resolve(true);if(fontReady.has(info.id))return Promise.resolve(true);if(fontJobs.has(info.id))return fontJobs.get(info.id);let promise=new Promise(resolve=>{let script=document.createElement("script"),done=false,timer;let finish=ok=>{if(done)return;done=true;clearTimeout(timer);fontCallbacks.delete(info.id);script.remove();resolve(ok);if(!recording)render(position)};fontCallbacks.set(info.id,{info,resolve:()=>finish(true),reject:()=>finish(false)});script.onerror=()=>finish(false);timer=setTimeout(()=>finish(false),20000);script.src="fonts/"+info.id+".js";document.head.append(script)});fontJobs.set(info.id,promise);return promise}
function fontDependencies(family){return family==="CS Long Cang"?[family,"CS Iansui"]:studioFont(family)?[family]:[]}
function prepareTextFont(l){for(let family of fontDependencies(l.font))loadStudioFont(family)}
async function allFontsReady(){let used=[P.subtitleStyle,...P.layers.filter(l=>l.type==="text"&&l.visible!==false)],families=[...new Set(used.flatMap(l=>fontDependencies(l.font)))];if(!families.length)return;let result=await Promise.all(families.map(loadStudioFont));let failed=families.filter((f,i)=>!result[i]);if(failed.length)throw Error("內建字型尚未載入："+failed.map(f=>studioFont(f)?.label||f).join("、")+"；請將 fonts 資料夾與 HTML 一起解壓縮後重新開啟，或改用本機字型。")}

const fonts=[...STUDIO_FONTS.map(f=>[f.family,"內建 · "+f.label]),["Microsoft JhengHei","現代黑體 · 正黑"],["Microsoft JhengHei Light","細黑 · 透明感"],["Microsoft YaHei","俐落黑體"],["Noto Sans TC","思源黑體 TC"],["Noto Serif TC","思源宋體 TC"],["Source Han Serif TC","思源宋體"],["PMingLiU","新細明 · 電影明朝"],["DFKai-SB","標楷 · 手寫感"],["KaiTi","楷書"],["GenSenRounded TW","源泉圓體（自備）"],["jf open 粉圓","粉圓體（自備）"],["Impact","Impact · 重磅英字"],["Bahnschrift","Bahnschrift · 電子英字"],["Bebas Neue","Bebas Neue · 海報英字（自備）"],["Georgia","Georgia · 電影英字"],["Segoe Script","Segoe Script · 手寫英字"],["Arial","Arial（舊專案）"],["serif","Serif（舊專案）"],["sans-serif","Sans（舊專案）"]];
const POSTER_STYLES=[
 {id:"inkbrush",name:"古風落墨 · 毛筆",font:"CS Long Cang",weight:"400",letter:14,stroke:.6,shadow:12,textWidth:108,textSlant:0},
 {id:"handwritten",name:"手寫情書 · 繁中",font:"CS Iansui",weight:"400",letter:5,stroke:.3,shadow:9,textWidth:100,textSlant:0},
 {id:"festival",name:"EDM 手刷主標",font:"CS Knewave",weight:"400",letter:3,stroke:0,shadow:10,textWidth:105,textSlant:-7},
 {id:"futurewave",name:"EDM 未來科技",font:"CS Orbitron",weight:"800",letter:5,stroke:0,shadow:8,textWidth:101,textSlant:0},
 {id:"club",name:"EDM 窄體海報",font:"CS Bebas Neue",weight:"400",letter:6,stroke:0,shadow:14,textWidth:105,textSlant:-5},
 {id:"popclean",name:"主流英字 · 幾何",font:"CS Montserrat",weight:"700",letter:3,stroke:0,shadow:12,textWidth:100,textSlant:0},
 {id:"classic",name:"史詩電影 · 英字",font:"CS Cinzel",weight:"700",letter:8,stroke:0,shadow:10,textWidth:100,textSlant:0},
 {id:"englishhand",name:"手寫英字 · 自由",font:"CS Caveat",weight:"700",letter:2,stroke:0,shadow:9,textWidth:105,textSlant:0},
 {id:"cjkserif",name:"古典中文 · 思源宋",font:"CS Noto Serif TC",weight:"700",letter:10,stroke:.2,shadow:12,textWidth:103,textSlant:0},
 {id:"cjksans",name:"主流中文 · 思源黑",font:"CS Noto Sans TC",weight:"700",letter:3,stroke:.5,shadow:10,textWidth:100,textSlant:0},
 {id:"cinema",name:"電影片名",font:"Noto Serif TC",weight:"700",letter:8,stroke:.4,shadow:15,textWidth:104,textSlant:0},
 {id:"neon",name:"電音節拍",font:"Bahnschrift",weight:"900",letter:3,stroke:1,shadow:10,textWidth:85,textSlant:-9},
 {id:"anthem",name:"重磅主打",font:"Impact",weight:"900",letter:1,stroke:1.3,shadow:14,textWidth:84,textSlant:0},
 {id:"airy",name:"極簡留白",font:"Microsoft JhengHei Light",weight:"400",letter:13,stroke:0,shadow:8,textWidth:100,textSlant:0},
 {id:"ink",name:"詩意手寫",font:"DFKai-SB",weight:"400",letter:4,stroke:.3,shadow:11,textWidth:108,textSlant:0},
 {id:"soft",name:"青春圓體",font:"GenSenRounded TW",weight:"700",letter:4,stroke:.4,shadow:8,textWidth:108,textSlant:0},
 {id:"wide",name:"寬銀幕",font:"Microsoft JhengHei",weight:"700",letter:7,stroke:.5,shadow:12,textWidth:125,textSlant:0},
 {id:"lyric",name:"清晰歌詞",font:"Microsoft JhengHei",weight:"700",letter:0,stroke:1.4,shadow:12,textWidth:100,textSlant:0}
];
function typeFamily(l){prepareTextFont(l);const family=String(l.font||"Microsoft JhengHei").replace(/["\\\n\r]/g,"");if(studioFont(family)){let fallback=family==="CS Long Cang"?'"CS Iansui","DFKai-SB","Microsoft JhengHei",sans-serif':'"Microsoft JhengHei","Noto Sans TC","Noto Sans CJK TC",sans-serif';return '"'+family+'", '+fallback}if(!l.posterStyle&&!["Noto Serif TC","Source Han Serif TC","PMingLiU","Microsoft JhengHei Light","GenSenRounded TW","jf open 粉圓","Impact","Bahnschrift","Bebas Neue","Georgia","Segoe Script"].includes(family))return '"'+family+'", sans-serif';let serif=/Serif|Ming|Georgia|Kai/.test(family);let fall=serif?'"Noto Serif CJK TC","PMingLiU","DFKai-SB",serif':'"Microsoft JhengHei","Noto Sans TC","Noto Sans CJK TC",sans-serif';return '"'+family+'", '+fall}
function textFont(l,size){return (l.weight||"700")+" "+size+"px "+typeFamily(l)}
function applyPosterStyle(obj,preset){if(recording)return;beginEdit();for(let [k,v] of Object.entries(preset)){if(k==="id"||k==="name")continue;obj[k]=v;applyMultiProperty(obj,k,v)}obj.posterStyle=preset.id;applyMultiProperty(obj,"posterStyle",preset.id);renderProperties();render(position);markChanged();status("已套用 "+preset.name+" 字型風格 · Ctrl+Z 復原")}
function posterPicker(root,obj){let wrap=document.createElement("div");wrap.className="poster-picker";let label=document.createElement("label");label.textContent="海報字型風格";let select=document.createElement("select");select.setAttribute("aria-label","海報字型風格");select.dataset.key="posterPreset";for(let p of [{id:"",name:"自訂 / 原字型"},...POSTER_STYLES]){let o=document.createElement("option");o.value=p.id;o.textContent=p.name;select.append(o)}select.value=obj.posterStyle||"";select.onchange=()=>{let p=POSTER_STYLES.find(q=>q.id===select.value);if(p)applyPosterStyle(obj,p);else if(obj.posterStyle){beginEdit();obj.posterStyle="";applyMultiProperty(obj,"posterStyle","");markChanged();render(position)}};let sample=document.createElement("div");sample.className="poster-sample";sample.textContent=(obj.text||"音樂故事  /  MUSIC").slice(0,30);sample.style.fontFamily=typeFamily(obj);sample.style.fontWeight=obj.weight||"700";sample.style.letterSpacing=Math.min(5,(obj.letter||0)/3)+"px";sample.style.fontStyle=obj.textSlant?"italic":"normal";sample.title="內建字型離線載入；個別缺字依本機替代。自備字型須先安裝於 Windows。";wrap.append(label,select,sample);if(studioFont(obj.font)){let note=document.createElement("div");note.className="muted";note.textContent=fontReady.has(studioFont(obj.font).id)?"內建字型 · 離線":"內建字型載入中…";loadStudioFont(obj.font).then(ok=>note.textContent=ok?"內建字型 · 離線":"字型未載入 · 請檢查 fonts 資料夾");wrap.append(note)}root.append(wrap)}
const TEXT_EFFECTS=[["none","無"],["champagne","香檳金屬"],["aurora","冷暖漸層"],["neon","霓虹柔光"],["outline","空心描邊"],["echo","雙色偏移"],["sweep","緩慢流光"]];
function textEffectFields(root,l){let head=document.createElement("div");head.className="inspector-heading";head.textContent="藝術字特效";root.append(head);let g=fieldGrid(root);addField(g,l,"textFx","藝術字特效",{options:TEXT_EFFECTS,default:"none"});addField(g,l,"textFxColor","特效色",{type:"color",default:"#c9a66b"});addField(g,l,"textFxStrength","特效強度 %",{min:0,max:100,step:1,default:45});}
function textFxPaint(l,t,q,draw){let fx=l.textFx||"none",strength=clamp(safeNum(l.textFxStrength,45),0,100)/100;if(fx==="none"||!strength){draw("normal");return}let a=vizColor(l.color,"#ffffff"),raw=vizColor(l.textFxColor,"#c9a66b"),blend=(x,y,k)=>"#"+[1,3,5].map(i=>Math.round(parseInt(x.slice(i,i+2),16)*(1-k)+parseInt(y.slice(i,i+2),16)*k).toString(16).padStart(2,"0")).join(""),b=blend(a,raw,strength),size=q.size,half=Math.max(size,q.total/2);ctx.save();switch(fx){
 case"champagne":case"aurora":case"sweep":{let g;if(fx==="sweep"){let p=.5-.5*Math.cos((t-(Number.isFinite(l.animStart)?l.animStart:(Number(l.start)||0)))*Math.PI/2.8),w=Math.max(size,q.longest);g=ctx.createLinearGradient(-w/2,0,w/2,0);g.addColorStop(0,a);g.addColorStop(clamp(p-.22,0,1),a);g.addColorStop(p,b);g.addColorStop(clamp(p+.22,0,1),a);g.addColorStop(1,a)}else{g=ctx.createLinearGradient(0,-half,0,half);g.addColorStop(0,a);g.addColorStop(.28,b);g.addColorStop(.52,fx==="champagne"?blend(a,"#fff3d1",strength):a);g.addColorStop(1,b)}ctx.fillStyle=g;draw("normal");break}
 case"neon":ctx.shadowColor=b;ctx.shadowBlur=Math.min(C.height/1080*22,size*(.10+.25*strength));ctx.shadowOffsetY=0;ctx.strokeStyle=b;ctx.lineWidth=Math.max(.8,size*.025);draw("normal",true);break
 case"outline":ctx.strokeStyle=b;ctx.lineWidth=Math.max(1,size*(.015+strength*.055));ctx.shadowBlur=0;draw("outline");break
 case"echo":ctx.save();ctx.globalAlpha*=.65;ctx.translate(-size*.045*strength,size*.085*strength);ctx.fillStyle=b;ctx.shadowBlur=0;draw("fill");ctx.restore();draw("normal");break
 default:draw("normal")
 }ctx.restore()}
const IMAGE_FX=[["none","無"],["breath","慢速呼吸"],["shake","輕微抖動"],["softBlur","柔焦起伏"],["bassPulse","低音律動"],["drift","漂浮呼吸"],["cinemaBreath","電影慢呼吸"],["beatBreath","音樂呼吸"]];
function effectFields(root,l){let h=document.createElement("div");h.className="inspector-heading";h.textContent="畫面特效 · 可疊加原入場動畫";root.append(h);let g=fieldGrid(root);addField(g,l,"imageFx","特效",{options:IMAGE_FX,default:"none"});addField(g,l,"fxStrength","強度 %",{min:0,max:100,step:1,default:30});addField(g,l,"fxSpeed","速度倍率",{min:.25,max:3,step:.05,default:1});}
function imageEffect(l,t){let strength=clamp(safeNum(l.fxStrength,30),0,100)/100,clock=Math.max(0,t-(Number.isFinite(l.animStart)?l.animStart:(Number(l.start)||0)))*clamp(safeNum(l.fxSpeed,1),.25,3),z=1,dx=0,dy=0,blur=0;if(!strength)return{z,dx,dy,blur};switch(l.imageFx){case"breath":z+=strength*.10*(.5-.5*Math.cos(clock*Math.PI/2));break;case"shake":dx=strength*.005*(.6*Math.sin(clock*13)+.4*Math.sin(clock*19));dy=strength*.006*Math.sin(clock*17);if(l.type==="background")z+=strength*.035;break;case"softBlur":blur=strength*8*(.5-.5*Math.cos(clock*Math.PI/1.7));if(l.type==="background")z+=strength*.035;break;case"bassPulse":z+=strength*.12*studioVizAnalysis(t).bass;break;case"drift":dx=strength*.013*Math.sin(clock*1.4);dy=strength*.009*Math.sin(clock*.85);z+=strength*.06;break;case"cinemaBreath":z+=strength*(.026+.055*(.5-.5*Math.cos(clock*Math.PI/4)));dx=strength*.006*Math.sin(clock*.51);dy=strength*.004*Math.sin(clock*.38);break;case"beatBreath":z+=strength*(.025+.035*(.5-.5*Math.cos(clock*Math.PI/4))+.045*studioVizAnalysis(t).bass);break}return{z,dx,dy,blur}}

const motionOptions=[["none","無"],["zoomIn","緩慢放大"],["zoomOut","緩慢縮小"],["panLeft","向左平移"],["panRight","向右平移"],["fade","淡入淡出"],["fadeInHold","淡入並保持"],["reveal","由左至右橫拉"],["slide","左側滑入"]];
function baseText(){return {font:"Microsoft JhengHei",size:3.5,color:"#ffffff",weight:"700",x:50,y:90,opacity:100,align:"center",stroke:1.4,strokeColor:"#000000",shadow:12,letter:0,lineHeight:1.25,maxWidth:90,motion:"fade",fade:.24}}
function baseLayer(type,extra={}){return {id:uid(),type,name:({text:"文字",image:"圖片",mask:"遮罩",background:"封面",visualizer:"音樂特效",particles:"仙音光塵"})[type],visible:true,start:0,end:0,x:50,y:50,opacity:100,scale:100,scaleX:100,scaleY:100,motion:"none",fade:1.2,fit:"cover",maskShape:"none",maskX:50,maskY:50,maskW:100,maskH:100,maskFeather:0,...extra}}
function initial(){return {version:1,name:"我的音樂影片",ratio:"16:9",quality:1080,fps:30,duration:0,backdropStyle:"studio",audio:null,subtitles:[],subtitleStyle:{...baseText(),motion:"none",fade:.05},layers:[baseLayer("background",{name:"封面背景",motion:"zoomIn"}),baseLayer("mask",{name:"底部暗色漸層",maskMode:"bottom",color:"#000000",opacity:60,maskX:50,maskY:74,maskW:100,maskH:52,maskFeather:60}),baseLayer("text",{...baseText(),name:"廠牌",brandMark:true,text:"仙音製所   ─   CELESTIAL STUDIO",x:5,y:6,align:"left",size:2.0,color:"#f4dca8",weight:"400",opacity:85,motion:"reveal",fade:1.2,stroke:0,shadow:0,start:0,end:0})]}}
let P=initial(),imageCache=new Map(),audioBuffer=null,AC=null,source=null,playing=false,recording=false,rec=null,renderToken=0,position=0,startedAt=0,startPos=0,selected=P.layers[0].id,selectedSub=-1,tab="layer",cancelled=false;
function status(t){$("status").textContent=t;$("status").title=t}
function controlState(id,icon,label,text=label){let b=$(id);b.dataset.icon=icon;b.title=label;b.setAttribute("aria-label",label);b.textContent=text}
function duration(){return Math.max(.2,Number(P.duration)||Math.max(audioSpan().end,...P.subtitles.map(s=>s.end),...P.layers.map(l=>Number(l.end)||0))||15)}
function hh(t,ms=false){t=Math.max(0,t);let n=Math.round(t*1000),h=Math.floor(n/3600000),m=Math.floor(n/60000)%60,s=Math.floor(n/1000)%60;return (ms||h?String(h).padStart(2,"0")+":":"")+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+(ms?","+String(n%1000).padStart(3,"0"):"")}
function srtTime(t){let m=t.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);return m?Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4].padEnd(3,"0"))/1000:NaN}
function parseSrt(text){let a=[];for(let block of text.replace(/^\uFEFF/,"").replace(/\r/g,"").split(/\n\s*\n/)){let lines=block.trim().split("\n"),i=lines.findIndex(l=>l.includes("-->"));if(i<0)continue;let [l,r]=lines[i].split("-->"),start=srtTime(l),end=srtTime(r.trim().split(/\s+/)[0]),txt=lines.slice(i+1).join("\n").replace(/<[^>]*>/g,"");if(Number.isFinite(start)&&end>start&&txt.trim())a.push({start,end,text:txt,timingState:"imported"})}return a.sort((a,b)=>a.start-b.start)}
function srtString(){return P.subtitles.filter(subtitleVisible).map((s,i)=>`${i+1}\n${hh(s.start,true)} --> ${hh(s.end,true)}\n${s.text}\n`).join("\n")}
function download(blob,name){let a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function safeName(n){return (n||"仙音製所").replace(/[\\/:*?"<>|]/g,"_")}
function jsonFile(data,name){download(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),name)}
function asData(f){return new Promise((res,rej)=>{let r=new FileReader;r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)})}
function fromData(s){let parts=s.split(","),bytes=atob(parts[1]),b=new Uint8Array(bytes.length);for(let i=0;i<bytes.length;i++)b[i]=bytes.charCodeAt(i);return b.buffer}
function imageFor(data){if(!data)return null;if(!imageCache.has(data)){let im=new Image();im.onload=()=>render(position);im.src=data;imageCache.set(data,im)}let im=imageCache.get(data);return im.complete&&im.naturalWidth?im:null}
function allImagesReady(){return Promise.all(P.layers.filter(l=>l.data).map(l=>new Promise((resolve,reject)=>{let im=imageCache.get(l.data)||new Image();imageCache.set(l.data,im);if(im.complete&&im.naturalWidth)return resolve();if(im.complete&&im.src&&!im.naturalWidth)return reject(new Error("圖片無法讀取："+l.name));im.addEventListener("load",resolve,{once:true});im.addEventListener("error",()=>reject(new Error("圖片無法讀取："+l.name)),{once:true});if(!im.src)im.src=l.data})))}
function canvasSize(){let q=Number(P.quality);return P.ratio==="9:16"?[q,Math.round(q*16/9)]:P.ratio==="1:1"?[q,q]:[Math.round(q*16/9),q]}
function times(l){let s=Number(l.start)||0,e=Number(l.end)||duration();return [s,e]}
function active(l,t){let [s,e]=times(l);return l.visible!==false&&t>=s&&t<e}
function animationTimes(l){let [s,e]=times(l);return [Number.isFinite(l.animStart)?l.animStart:s,Number.isFinite(l.animEnd)?l.animEnd:e]}
function animate(l,t){let [s,e]=animationTimes(l),len=Math.max(.001,e-s),p=clamp((t-s)/len,0,1),f=clamp(Number(l.fade)||.01,.01,len/2),inP=clamp((t-s)/f,0,1),outP=clamp((e-t)/f,0,1),a=1,z=1,dx=0,dy=0,reveal=1;
 switch(l.motion){case"fade":a=Math.min(inP,outP);break;case"fadeInHold":a=inP;break;case"zoomIn":z=1+.12*p;break;case"zoomOut":z=1.12-.12*p;break;case"panLeft":z=1.13;dx=(.5-p)*.08;break;case"panRight":z=1.13;dx=(p-.5)*.08;break;case"reveal":reveal=inP;break;case"slide":dx=-(1-inP)*.18;a=inP;break}let blur=0;if((l.type==="background"||l.type==="image")&&l.imageFx&&l.imageFx!=="none"){let fx=imageEffect(l,t);z*=fx.z;dx+=fx.dx;dy+=fx.dy;blur=fx.blur}return{a,z,dx,dy,reveal,blur}}
function clipShape(l,W,H){let x=(l.maskX??50)/100*W,y=(l.maskY??50)/100*H,w=(l.maskW??100)/100*W,h=(l.maskH??100)/100*H;if(l.maskShape==="rect"){ctx.beginPath();ctx.rect(x-w/2,y-h/2,w,h);ctx.clip()}else if(l.maskShape==="ellipse"){ctx.beginPath();ctx.ellipse(x,y,Math.max(1,w/2),Math.max(1,h/2),0,0,Math.PI*2);ctx.clip()}}
function drawImage(l,t){let im=imageFor(l.data);if(!im)return;let W=C.width,H=C.height,m=animate(l,t),f=l.fit==="contain"?Math.min(W/im.width,H/im.height):Math.max(W/im.width,H/im.height);if(l.type==="image")f*=.45;f*=Number(l.scale)/100*m.z;let w=im.width*f*(l.scaleX??100)/100,h=im.height*f*(l.scaleY??100)/100,x=(Number(l.x)/100+m.dx)*W-w/2,y=(Number(l.y)/100+m.dy)*H-h/2;ctx.save();ctx.globalAlpha=l.opacity/100*m.a;clipShape(l,W,H);if(m.reveal<1){ctx.beginPath();ctx.rect(x,y,w*m.reveal,h);ctx.clip()}if(m.blur>0&&"filter" in ctx)ctx.filter="blur("+(m.blur*H/1080).toFixed(2)+"px)";ctx.drawImage(im,x,y,w,h);ctx.restore()}
function rgba(hex,a){let v=parseInt(hex.slice(1),16);return `rgba(${v>>16&255},${v>>8&255},${v&255},${a})`}
function drawMask(l,t){let W=C.width,H=C.height,m=animate(l,t),x=(l.maskX??50)*W/100,y=(l.maskY??50)*H/100,w=(l.maskW??100)*W/100,h=(l.maskH??100)*H/100,xx=x-w/2,yy=y-h/2,fe=clamp((l.maskFeather??50)/100,0,1),color=l.color||"#000000";ctx.save();ctx.globalAlpha=l.opacity/100*m.a;let g;
 if(l.maskMode==="vignette"){g=ctx.createRadialGradient(x,y,Math.min(w,h)*.5*(1-fe),x,y,Math.max(w,h)*.65);g.addColorStop(0,rgba(color,0));g.addColorStop(1,color);ctx.fillStyle=g;ctx.fillRect(xx,yy,w,h)}
 else if(l.maskMode==="solid"){ctx.fillStyle=color;ctx.fillRect(xx,yy,w,h)}
 else{let v=l.maskMode==="left"||l.maskMode==="right",reverse=l.maskMode==="top"||l.maskMode==="left";let x0=v?xx:0,y0=v?0:yy,x1=v?xx+w:0,y1=v?0:yy+h;g=ctx.createLinearGradient(x0,y0,x1,y1);if(reverse){g.addColorStop(0,color);g.addColorStop(Math.max(.001,fe),rgba(color,0));g.addColorStop(1,rgba(color,0))}else{g.addColorStop(0,rgba(color,0));if(fe<1)g.addColorStop(1-fe,rgba(color,0));g.addColorStop(1,color)}ctx.fillStyle=g;ctx.fillRect(xx,yy,w,h)}ctx.restore()}
function textLines(str,max,gap=0){let out=[];for(let ln of String(str).split("\n")){let s="";for(let ch of Array.from(ln)){let next=s+ch;if(s&&(gap?Array.from(next).reduce((n,c)=>n+ctx.measureText(c).width,0)+gap*(Array.from(next).length-1):ctx.measureText(next).width)>max){out.push(s);s=ch}else s=next}out.push(s)}return out}
function drawBrandMark(x,y,size,color){ctx.save();ctx.shadowBlur=0;ctx.translate(x,y);ctx.scale(size/48,size/48);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineCap="round";ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,20,0,Math.PI*2);ctx.stroke();ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,15,-.7,Math.PI*2-.9);ctx.stroke();ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-17,5);ctx.quadraticCurveTo(-2,-10,20,-13);ctx.moveTo(-14,10);ctx.quadraticCurveTo(0,-2,16,-3);ctx.stroke();ctx.beginPath();ctx.moveTo(9,-21);ctx.lineTo(11,-15);ctx.lineTo(17,-13);ctx.lineTo(11,-11);ctx.lineTo(9,-5);ctx.lineTo(7,-11);ctx.lineTo(1,-13);ctx.lineTo(7,-15);ctx.closePath();ctx.fill();ctx.beginPath();ctx.arc(0,0,2,0,Math.PI*2);ctx.fill();ctx.restore()}
function brandMode(l){return l.brandMarkStyle==="record"?"record":l.brandMarkStyle==="orbit"?"orbit":l.brandMarkStyle==="none"?"none":l.brandMark===true?"orbit":"none"}
function drawRecordMark(x,y,size,color){ctx.save();ctx.translate(x,y);ctx.scale(size/48,size/48);ctx.shadowBlur=0;ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.7;for(let r of [20,16,12,5]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,16,-1.22,-.2);ctx.moveTo(12*Math.cos(2),12*Math.sin(2));ctx.arc(0,0,12,2,2.9);ctx.stroke();ctx.beginPath();ctx.arc(0,0,1.8,0,Math.PI*2);ctx.fill();ctx.restore()}
function textTransform(l){return{width:clamp(safeNum(l.textWidth,100),60,150)/100,slant:Math.tan(clamp(safeNum(l.textSlant,0),-15,15)*Math.PI/180)}}
function textLayout(l,t,txt){let W=C.width,H=C.height,m=animate(l,t),size=Number(l.size)/100*H*m.z,x=(Number(l.x)/100+m.dx)*W,y=(Number(l.y)/100+m.dy)*H;ctx.save();ctx.font=textFont(l,size);const tr=textTransform(l),brand=brandMode(l)!=="none"&&l.align==="left",markSize=brand?size*1.5:0,offset=markSize?markSize+size*.45:0,max=Math.max(size,W*(Number(l.maxWidth)||90)/100/tr.width-offset),gap=Number(l.letter||0)*H/1080,lines=textLines(txt,max,l.posterStyle?gap:0),lineH=size*(Number(l.lineHeight)||1.2),total=lines.length*lineH,longest=Math.max(...lines.map(q=>gap?Array.from(q).reduce((n,ch)=>n+ctx.measureText(ch).width,0)+gap*Math.max(0,Array.from(q).length-1):ctx.measureText(q).width))+offset;ctx.restore();return {m,size,x,y,tr,brand,markSize,offset,lines,lineH,total,longest,gap}}
function drawText(l,t,txt=l.text){if(!txt)return;let H=C.height,{m,size,x,y,tr,brand,markSize,offset,lines,lineH,total,longest,gap}=textLayout(l,t,txt);ctx.save();ctx.translate(x,y);ctx.transform(tr.width,0,tr.slant,1,0,0);x=0;y=0;ctx.font=textFont(l,size);ctx.textBaseline="middle";ctx.textAlign=l.align||"center";ctx.globalAlpha=Number(l.opacity)/100*m.a;ctx.lineJoin="round";ctx.lineCap="round";ctx.fillStyle=l.color||"#fff";ctx.strokeStyle=l.strokeColor||"#000";ctx.lineWidth=Number(l.stroke||0)*H/1080;ctx.shadowColor="rgba(0,0,0,0.9)";ctx.shadowBlur=Number(l.shadow||0)*H/1080;ctx.shadowOffsetY=Number(l.shadow||0)>0?2:0;let left=l.align==="left"?0:l.align==="right"?-longest:-longest/2;
 if(m.reveal<1){ctx.beginPath();ctx.rect(left-5,-Math.max(total,markSize)/2-20,(longest+10)*m.reveal,Math.max(total,markSize)+40);ctx.clip()}if(brand){(brandMode(l)==="record"?drawRecordMark:drawBrandMark)(markSize/2,0,markSize,l.color||"#fff");x+=offset}
 const paint=(mode,forceStroke=false)=>{const glyph=(txt,xx,yy)=>{if(mode==="outline"||(mode==="normal"&&(l.stroke||forceStroke)))ctx.strokeText(txt,xx,yy);if(mode!=="outline")ctx.fillText(txt,xx,yy)};lines.forEach((line,i)=>{let yy=(i-(lines.length-1)/2)*lineH;ctx.textAlign=l.align||"center";if(gap){let chars=Array.from(line),width=chars.reduce((s,c)=>s+ctx.measureText(c).width,0)+gap*(chars.length-1),xx=l.align==="left"?x:l.align==="right"?x-width:x-width/2;ctx.textAlign="left";for(let ch of chars){glyph(ch,xx,yy);xx+=ctx.measureText(ch).width+gap}}else{glyph(line,x,yy)}})};textFxPaint(l,t,{size,total,longest},paint);ctx.restore()}
const PARTICLE_STYLES=[["starlight","星塵微光"],["ember","暖色流螢"],["petal","花瓣飄落"],["mist","景深光斑"],["meteor","流光星雨"]];
function seedFloat(seed,i,k){let n=(seed|0)^Math.imul(i+1,0x9e3779b1)^Math.imul(k+1,0x85ebca6b);n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296}
const fract=x=>x-Math.floor(x);
function particleFrame(l,t){let n=Math.round(clamp(safeNum(l.particleCount,68),8,160)),elapsed=Math.max(0,t-(Number.isFinite(l.animStart)?l.animStart:(Number(l.start)||0)))*clamp(safeNum(l.particleSpeed,1),.1,3),seed=safeNum(l.particleSeed,42),kind=l.particleStyle||"starlight",size=clamp(safeNum(l.particleSize,100),10,300)/100,dir=kind==="petal"||kind==="meteor"?1:-1,energy=l.particleReactive?studioVizAnalysis(t).bass:0,out=[];
 for(let i=0;i<n;i++){let depth=.3+seedFloat(seed,i,1)*.7,ph=seedFloat(seed,i,2)*Math.PI*2,vy=dir*(.017+depth*.04)*(kind==="meteor"?2.1:1),vx=kind==="meteor"?-.075:kind==="petal"?.027:.009,xx=fract(seedFloat(seed,i,3)+elapsed*vx*depth+.018*Math.sin(elapsed*.47+ph)),yy=fract(seedFloat(seed,i,4)+elapsed*vy+.009*Math.sin(elapsed*.36+ph)),edge=clamp(Math.min(xx,1-xx,yy,1-yy)*13,0,1),pulse=.7+.3*Math.sin(elapsed*(.65+depth*.7)+ph),radius=(.8+depth*3.4)*(kind==="mist"?3.3:kind==="petal"?1.8:1)*size*(1+.17*energy);out.push({x:xx,y:yy,radius,depth,alpha:edge*pulse*(.17+depth*.62),angle:ph+elapsed*(.12+depth*.17)})}return out}
// Bounded, reusable soft sprite: smooth optical falloff with no hard concentric rings.
const particleSprites=new Map();
function particleSprite(color,kind){let key=color+":"+kind;if(particleSprites.has(key))return particleSprites.get(key);let c=document.createElement("canvas");if(typeof c.getContext!=="function")return null;c.width=c.height=64;let g=c.getContext("2d");if(!g)return null;let r=g.createRadialGradient(32,32,0,32,32,31);r.addColorStop(0,rgba(color,kind==="mist"?.46:1));r.addColorStop(.12,rgba(color,kind==="mist"?.40:.86));r.addColorStop(.34,rgba(color,kind==="mist"?.25:.38));r.addColorStop(.65,rgba(color,.09));r.addColorStop(1,rgba(color,0));g.fillStyle=r;g.fillRect(0,0,64,64);if(particleSprites.size>=16)particleSprites.delete(particleSprites.keys().next().value);particleSprites.set(key,c);return c}
function drawParticles(l,t){let W=C.width,H=C.height,unit=H/1080,color=vizColor(l.color,"#eac07d"),kind=l.particleStyle||"starlight",m=animate(l,t);ctx.save();ctx.lineCap="round";ctx.lineJoin="round";ctx.fillStyle=color;ctx.strokeStyle=color;let opacity=clamp(safeNum(l.opacity,45),0,100)/100*m.a,sprite=["meteor","petal"].includes(kind)?null:particleSprite(color,kind);
 for(let p of particleFrame(l,t)){let x=p.x*W,y=p.y*H,r=Math.max(.45,p.radius*unit),a=opacity*p.alpha;ctx.globalAlpha=a;if(kind==="meteor"){ctx.lineWidth=Math.max(.65,r*.44);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+r*2.6,y-r*4.8);ctx.stroke();ctx.beginPath();ctx.arc(x,y,r*.49,0,Math.PI*2);ctx.fill()}else if(kind==="petal"){ctx.save();ctx.translate(x,y);ctx.rotate(p.angle);ctx.beginPath();ctx.moveTo(0,-r);ctx.quadraticCurveTo(r*.9,-r*.25,0,r);ctx.quadraticCurveTo(-r*.65,-r*.1,0,-r);ctx.fill();ctx.restore()}else{if(sprite){ctx.globalAlpha=a;let d=r*4.4;ctx.drawImage(sprite,x-d/2,y-d/2,d,d)}else{ctx.globalAlpha=a*.6;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}if(kind==="starlight"&&p.depth>.95){ctx.globalAlpha=a*.65;ctx.lineWidth=Math.max(.5,unit*.7);ctx.beginPath();ctx.moveTo(x-r*1.9,y);ctx.lineTo(x+r*1.9,y);ctx.moveTo(x,y-r*1.9);ctx.lineTo(x,y+r*1.9);ctx.stroke()}}}
 ctx.restore()}
const PARTICLE_PRESETS={starlight:{color:"#fff0ce",particleCount:72,particleSize:82,opacity:58},ember:{color:"#f5b775",particleCount:58,particleSize:115,opacity:75},petal:{color:"#efc0c9",particleCount:42,particleSize:165,opacity:62},mist:{color:"#c7b8df",particleCount:36,particleSize:145,opacity:38},meteor:{color:"#9bdce9",particleCount:56,particleSize:100,opacity:57}};
function applyParticlePreset(l,key){if(recording)return;let preset=PARTICLE_PRESETS[key];if(!preset)return;beginEdit();Object.assign(l,preset,{particleStyle:key});renderProperties();render(position);markChanged()}
function particleFields(root,l){let label=document.createElement("div");label.className="inspector-heading";label.textContent="仙音光塵 · 獨立畫面圖層";root.append(label);let g=fieldGrid(root);let style=addField(g,l,"particleStyle","粒子造型",{options:PARTICLE_STYLES,default:"starlight"});addField(g,l,"color","色彩",{type:"color"});addField(g,l,"particleCount","粒子數量",{min:8,max:160,step:1});addField(g,l,"particleSize","尺寸 %",{min:10,max:300,step:5});addField(g,l,"particleSpeed","速度倍率",{min:.1,max:3,step:.05});addField(g,l,"opacity","透明度 %",{min:0,max:100,step:1});addField(g,l,"particleReactive","低音微律動",{type:"checkbox",default:false});addField(g,l,"particleSeed","分布種子",{min:1,max:99999,step:1});addField(g,l,"motion","入場",{options:[["none","無"],["fade","淡入淡出"]]});addField(g,l,"fade","動畫秒數",{min:.05,max:10,step:.1});title(root,"粒子可疊加背景呼吸，預覽／輸出依時間一致。文字與字幕不會被粒子改寫。")}
function addParticles(){if(recording)return;beginEdit();let layer=baseLayer("particles",{name:"仙音光塵",...PARTICLE_PRESETS.starlight,particleStyle:"starlight",particleSpeed:.75,particleSeed:Math.floor(Date.now()%99999)+1,particleReactive:false});let idx=P.layers.findIndex(l=>l.type==="text");if(idx<0)P.layers.push(layer);else P.layers.splice(idx,0,layer);selection.clear();selection.add("l:"+layer.id);selected=layer.id;selectedSub=-1;anchorKey="l:"+layer.id;updateProjectUI();tabTo("layer");revealSelectedTrack("l:"+layer.id);status("已加入仙音光塵 · 在屬性面板選擇粒子造型")}
function subtitleVisible(q){return q.timingState!=="ai-unmatched"||q.aiPending===false}
function currentCaption(t){let best=null;for(let q of P.subtitles)if(subtitleVisible(q)&&t>=q.start&&t<q.end&&(!best||q.start>=best.start))best=q;return best}
function renderScene(t){let W=C.width,H=C.height;t=Math.min(t,Math.max(0,duration()-0.000001));ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.shadowBlur=0;ctx.shadowColor="transparent";ctx.shadowOffsetX=ctx.shadowOffsetY=0;if("filter" in ctx)ctx.filter="none";let backdrop=ctx.createLinearGradient(0,0,W,H);if(P.backdropStyle==="studio"){backdrop.addColorStop(0,"#111112");backdrop.addColorStop(.62,"#23211f");backdrop.addColorStop(1,"#3b2a1c")}else{backdrop.addColorStop(0,"#101e3c");backdrop.addColorStop(.62,"#263454");backdrop.addColorStop(1,"#43324e")}ctx.fillStyle=backdrop;ctx.fillRect(0,0,W,H);for(let l of P.layers){if(!active(l,t))continue;if(l.type==="background"||l.type==="image")drawImage(l,t);else if(l.type==="mask")drawMask(l,t);else if(l.type==="text")drawText(l,t);else if(l.type==="visualizer")drawVisualizer(l,t);else if(l.type==="particles")drawParticles(l,t)}
 let cue=currentCaption(t);if(cue)drawText({...P.subtitleStyle,start:cue.start,end:cue.end},t,cue.text);ctx.restore()}
function render(t=position){
 // Compose away from the visible backing store. Publish exactly one finished opaque frame.
 // While playing, choose at least half output resolution (or the actual display size).
 // Paused inspection and any compatibility export remain full-resolution.
 if(typeof OffscreenCanvas==="function"){
   const w=visibleCanvas.width,h=visibleCanvas.height,dpr=Math.min(1.5,window.devicePixelRatio||1);
   const scale=playing&&!recording?clamp(Math.max(visibleCanvas.clientWidth/w,visibleCanvas.clientHeight/h)*dpr,.5,1):1;
   const rw=Math.round(w*scale),rh=Math.round(h*scale);
   if(!previewSurface||previewSurface.width!==rw||previewSurface.height!==rh)previewSurface=new OffscreenCanvas(rw,rh);
   let buffer=previewSurface.getContext("2d",{alpha:false});
   if(buffer){C=previewSurface;ctx=buffer;try{renderScene(t)}finally{C=visibleCanvas;ctx=visibleCtx}ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="copy";ctx.shadowBlur=0;ctx.shadowColor="transparent";ctx.shadowOffsetX=ctx.shadowOffsetY=0;if("filter" in ctx)ctx.filter="none";ctx.imageSmoothingEnabled=true;ctx.drawImage(previewSurface,0,0,w,h);ctx.restore()}
   else renderScene(t);
 }else renderScene(t);
 updateResizeBox()
}
function updateTime(t){position=clamp(t,0,duration());updateCueDisplay();$("seek").value=position;$("clock").textContent=hh(position)+" / "+hh(duration());updatePlayhead();render(position)}
function ensureAudio(){if(!AC)AC=new (window.AudioContext||window.webkitAudioContext)();return AC}
// V1.4.3: deterministic, center-focused de-essing. Worker-only DSP; no network or model.
// Matches the approved offline spectral repair: 2048 Hann, 512 hop, dynamic 5–13 kHz.
function repairPCM(channels,rate,progress=()=>{}){
 const N=2048,H=512,B=N/2+1,L=channels[0]?.length||0;
 if(channels.length<1||channels.length>2||!L||channels.some(c=>c.length!==L)||rate<16000||L/rate>600||L>30000000)throw Error("人聲修復支援 10 分鐘內的單／雙聲道音樂（最高 3000 萬取樣）");
 const frames=Math.ceil(L/H)+1,window=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N)),rev=new Uint16Array(N),cos=new Float64Array(N/2),sin=new Float64Array(N/2);
 for(let i=0;i<N;i++){let x=i,r=0;for(let b=0;b<11;b++){r=(r<<1)|(x&1);x>>=1}rev[i]=r}
 for(let i=0;i<N/2;i++){cos[i]=Math.cos(2*Math.PI*i/N);sin[i]=Math.sin(2*Math.PI*i/N)}
 function fft(re,im,inverse=false){
  for(let i=0;i<N;i++){let k=rev[i];if(k>i){let a=re[i];re[i]=re[k];re[k]=a;a=im[i];im[i]=im[k];im[k]=a}}
  for(let size=2;size<=N;size*=2){let half=size/2,step=N/size;
   for(let i=0;i<N;i+=size)for(let j=0;j<half;j++){let a=i+j,b=a+half,k=j*step,c=cos[k],s=(inverse?1:-1)*sin[k],r=re[b]*c-im[b]*s,q=re[b]*s+im[b]*c;re[b]=re[a]-r;im[b]=im[a]-q;re[a]+=r;im[a]+=q}
  }
  if(inverse)for(let i=0;i<N;i++){re[i]/=N;im[i]/=N}
 }
 const re=new Float64Array(N),im=new Float64Array(N),sr=new Float64Array(N),si=new Float64Array(N),voice=new Float64Array(frames),ratio=new Float64Array(frames);
 const left=channels[0],right=channels[1]||left,stereo=channels.length===2;
 function frame(at,withSide){for(let k=0;k<N;k++){let j=at+k-N/2,a=j>=0&&j<L?left[j]:0,b=j>=0&&j<L?right[j]:0;re[k]=(a+b)*.5*window[k];im[k]=0;if(withSide){sr[k]=(a-b)*.5*window[k];si[k]=0}}fft(re,im);if(withSide)fft(sr,si)}
 for(let j=0;j<frames;j++){
  frame(j*H,false);let v=0,h=0;
  for(let k=0;k<B;k++){let f=k*rate/N,p=(re[k]*re[k]+im[k]*im[k])/(N*N/4);if(f>=350&&f<3500)v+=p;if(f>=5000&&f<13000)h+=p}
  voice[j]=v;ratio[j]=10*Math.log10((h+1e-12)/(v+1e-12));if(j%128===0)progress(j/frames*.35);
 }
 let sorted=Array.from(voice).sort((a,b)=>a-b),index=(frames-1)*.3,lo=Math.floor(index),floor=sorted[lo]+(sorted[Math.ceil(index)]-sorted[lo])*(index-lo);
 let kernel=Array.from({length:7},(_,i)=>Math.exp(-.5*((i-3)/.8)**2)),sum=kernel.reduce((a,b)=>a+b,0);kernel=kernel.map(v=>v/sum);
 const env=new Float64Array(frames);let last=0;
 for(let j=0;j<frames;j++){let r=0;for(let k=-3;k<=3;k++){let i=j+k;if(i<0)i=-i-1;if(i>=frames)i=2*frames-i-1;i=Math.max(0,Math.min(frames-1,i));r+=ratio[i]*kernel[k+3]}let active=Math.max(0,Math.min(1,(10*Math.log10(voice[j]+1e-13)-10*Math.log10(floor+1e-13))/15)),target=Math.min(6,Math.max(0,(r+17)*.48))*active;last+=(target>last ? .48 : .12)*(target-last);env[j]=last}
 function interp(x,xx,yy){for(let i=1;i<xx.length;i++)if(x<=xx[i])return yy[i-1]+(yy[i]-yy[i-1])*(x-xx[i-1])/(xx[i]-xx[i-1]);return yy.at(-1)}
 const base=new Float64Array(B),shape=new Float64Array(B);
 for(let k=0;k<B;k++){let f=k*rate/N;base[k]=interp(f,[0,3500,5000,6500,8500,12000,15000,24000],[0,0,.15,.65,1.3,1.5,1.2,1]);shape[k]=interp(f,[0,3000,4200,5000,6500,8500,12000,15500,19000,24000],[0,0,.08,.45,.9,1,1,.78,.5,.3])}
 let out=channels.map(()=>new Float32Array(L)),norm=new Float32Array(L);
 for(let j=0;j<frames;j++){
  frame(j*H,stereo);
  for(let k=0;k<B;k++){
   let g=Math.pow(10,-(base[k]+shape[k]*env[j])/20),s=Math.pow(10,-(base[k]*.10+shape[k]*env[j]*.12)/20);
   re[k]*=g;im[k]*=g;if(stereo){sr[k]*=s;si[k]*=s}
   if(k>0&&k<N/2){re[N-k]*=g;im[N-k]*=g;if(stereo){sr[N-k]*=s;si[N-k]*=s}}
  }
  fft(re,im,true);if(stereo)fft(sr,si,true);
  for(let k=0;k<N;k++){let i=j*H+k-N/2;if(i<0||i>=L)continue;let w=window[k],m=re[k],s=stereo?sr[k]:0;out[0][i]+=(m+s)*w;if(stereo)out[1][i]+=(m-s)*w;norm[i]+=w*w}
  if(j%128===0)progress(.35+j/frames*.65)
 }
 let peak=0;for(let c of out)for(let i=0;i<L;i++){c[i]/=norm[i]||1;if(!Number.isFinite(c[i]))throw Error("修復結果無效");peak=Math.max(peak,Math.abs(c[i]))}
 if(peak>.999)for(let c of out)for(let i=0;i<L;i++)c[i]*=.999/peak;
 progress(1);return out
}
const REPAIR_MODE="deess-v1",repairCache=new WeakMap();
let originalAudioBuffer=null,repairJob=null,audioLoadSerial=0;
function updateRepairUI(){
 let b=$("audioRepair"),label=$("audioRepairState");
 b.disabled=recording||(!audioBuffer&&!repairJob);
 let labelText=repairJob?"取消修復":P.audio?.repair===REPAIR_MODE?"切回原音":"一鍵人聲修復";controlState("audioRepair",repairJob?"stop":P.audio?.repair===REPAIR_MODE?"recover":"mic",labelText);b.setAttribute("aria-pressed",String(P.audio?.repair===REPAIR_MODE));
 b.classList.toggle("activeDock",P.audio?.repair===REPAIR_MODE);
 label.textContent=repairJob?"本機修復中 "+Math.round(repairJob.progress*100)+"%":P.audio?.repair===REPAIR_MODE?"已修復 · 預覽與輸出同步":"原音 · 去齒音與高頻毛刺";
}
function cancelRepairJob(){
 if(!repairJob)return;let j=repairJob;repairJob=null;j.worker.terminate();j.reject(new DOMException("修復已取消","AbortError"));updateRepairUI();
}
function invalidateAudioWork(){audioLoadSerial++;cancelRepairJob()}
async function repairBuffer(original){
 let cached=repairCache.get(original);if(cached)return cached;
 if(repairJob)throw Error("音質修復正在進行");
 if(!original||original.numberOfChannels>2||original.duration>600||original.length>30000000||original.sampleRate<16000)throw Error("人聲修復支援 10 分鐘內的單／雙聲道音樂");
 const url=URL.createObjectURL(new Blob(["const repairPCM="+repairPCM.toString()+";onmessage=e=>{try{const channels=e.data.channels.map(x=>new Float32Array(x));const out=repairPCM(channels,e.data.rate,p=>postMessage({progress:p}));const result=out.map(x=>x.buffer);postMessage({result},result)}catch(error){postMessage({error:error.message})}}"],{type:"text/javascript"}));
 let worker;try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
 try{
  const result=await new Promise((resolve,reject)=>{
   let job=repairJob={worker,reject,progress:0};updateRepairUI();
   worker.onmessage=e=>{if(repairJob!==job)return;if(e.data.error)reject(Error(e.data.error));else if(e.data.result)resolve(e.data.result);else{job.progress=e.data.progress;updateRepairUI()}};
   worker.onerror=e=>reject(Error(e.message||"修復工作失敗"));
   const channels=Array.from({length:original.numberOfChannels},(_,i)=>original.getChannelData(i).slice().buffer);worker.postMessage({channels,rate:original.sampleRate},channels)
  });
  let buffer=ensureAudio().createBuffer(original.numberOfChannels,original.length,original.sampleRate);
  for(let i=0;i<result.length;i++)buffer.copyToChannel(new Float32Array(result[i]),i);
  repairCache.set(original,buffer);return buffer;
 }finally{worker.terminate();if(repairJob?.worker===worker){repairJob=null;updateRepairUI()}}
}
async function toggleAudioRepair(){
 if(recording||pendingOutput)return;
 if(repairJob){invalidateAudioWork();status("已取消音質修復，原音不變");return}
 if(!P.audio||!audioBuffer)return;
 let project=P,asset=P.audio,original=originalAudioBuffer||audioBuffer;
 if(asset.repair===REPAIR_MODE){let was=playing;pause();beginEdit();delete asset.repair;audioBuffer=original;analysisCache.clear();waveMemo=null;updateProjectUI();if(was)startPlay();status("已切回原音 · 可一鍵切回修復版");return}
 try{
  let repaired=await repairBuffer(original);
  if(P!==project||P.audio!==asset||originalAudioBuffer!==original||recording)return;
  let was=playing;pause();beginEdit();asset.repair=REPAIR_MODE;audioBuffer=repaired;analysisCache.clear();waveMemo=null;updateProjectUI();if(was)startPlay();status("人聲修復完成 · 影片輸出將使用修復音訊 · Ctrl+Z 復原");
 }catch(e){if(e.name!=="AbortError"&&P===project&&P.audio===asset)status(e.message+" · 原音不變")}
}
$("audioRepair").onclick=toggleAudioRepair;

async function prepareAudioData(data,mode){
 invalidateAudioWork();let serial=audioLoadSerial;
 if(!data)return {buffer:null,original:null,serial};
 if(typeof data!=="string"||!data.startsWith("data:"))throw Error("音樂資料格式無效");
 let original=await ensureAudio().decodeAudioData(fromData(data));
 if(serial!==audioLoadSerial)throw new DOMException("音樂讀取已取消","AbortError");
 let active=mode===REPAIR_MODE?await repairBuffer(original):original;
 if(serial!==audioLoadSerial||recording)throw new DOMException("音樂讀取已取消","AbortError");
 return {buffer:active,original,serial};
}
function commitAudioData(asset){
 if(asset.serial!==audioLoadSerial||recording)throw new DOMException("音樂讀取已取消","AbortError");
 audioBuffer=asset.buffer;originalAudioBuffer=asset.original;analysisCache.clear();waveMemo=null;
}
async function loadAudioData(data,mode){commitAudioData(await prepareAudioData(data,mode))}
async function stageImages(project){
 let cache=new Map();
 for(let l of project.layers){if(!l.data)continue;
  if(typeof l.data!=="string"||!l.data.startsWith("data:image/"))throw Error("圖片資料無效："+l.name);
  if(cache.has(l.data))continue;
  let im=await new Promise((resolve,reject)=>{let x=new Image();x.onload=()=>resolve(x);x.onerror=()=>reject(Error("圖片無法讀取："+l.name));x.src=l.data});
  cache.set(l.data,im);
 }
 return cache;
}
function validateProjectEnvelope(raw){
 if(!raw||raw.version!==1||!Array.isArray(raw.layers)||!Array.isArray(raw.subtitles)||raw.layers.length>2000||raw.subtitles.length>10000)throw Error("不相容或過大的專案");
 if(raw.duration!=null&&(!Number.isFinite(Number(raw.duration))||Number(raw.duration)<0))throw Error("專案長度無效");
 for(let q of raw.subtitles)if(!q||typeof q.text!=="string"||!Number.isFinite(Number(q.start))||!Number.isFinite(Number(q.end))||Number(q.start)<0||Number(q.end)<=Number(q.start))throw Error("專案內有無效字幕時間");
 for(let l of raw.layers){if(!l||typeof l!=="object"||!["background","image","text","mask","visualizer","particles"].includes(l.type))throw Error("專案內有不支援的圖層");for(let k of ["start","end","x","y","scale","scaleX","scaleY","opacity","size","maskW","maskH","vizW","vizH"])if(l[k]!=null&&!Number.isFinite(Number(l[k])))throw Error("專案圖層屬性無效："+k)}
 if(raw.audio&&(!raw.audio.data||typeof raw.audio.data!=="string"||!raw.audio.data.startsWith("data:")||["start","offset","length"].some(k=>raw.audio[k]!=null&&(!Number.isFinite(Number(raw.audio[k]))||Number(raw.audio[k])<0))))throw Error("專案音訊資料無效");
}
async function openProjectTransaction(raw,at=0){
 validateProjectEnvelope(raw);
 let previous=P, snapshot=projectCopy(P), next=normalProject(raw),seq=++projectLoadSequence;
 let cache=await stageImages(next);
 if(seq!==projectLoadSequence||P!==previous||!projectEqual(snapshot,P)||recording)throw new DOMException("專案已變更，開啟已取消","AbortError");
 let asset=await prepareAudioData(next.audio?.data,next.audio?.repair);
 if(seq!==projectLoadSequence||P!==previous||!projectEqual(snapshot,P)||recording)throw new DOMException("專案已變更，開啟已取消","AbortError");
 await flushDirtyDraft();
 if(seq!==projectLoadSequence||P!==previous||!projectEqual(snapshot,P)||asset.serial!==audioLoadSerial||recording)throw new DOMException("專案已變更，開啟已取消","AbortError");
 let wasRestoring=restoring;restoring=true;
 try{commitAudioData(asset);P=next;newDraftSlot();selection.clear();imageCache=cache;
 selected=P.layers.at(-1)?.id;selectedSub=P.subtitles.length?0:-1;position=clamp(at||0,0,duration());
 updateProjectUI();loopEnabled=false;$("loopCue").classList.remove("activeDock");return true
 }finally{restoring=wasRestoring}
}
let projectLoadSequence=0;
function stopSound(){if(source){try{source.stop()}catch{}try{source.disconnect()}catch{}source=null}}
let reviewPlaybackEnd=null,playRequest=0;
function playbackPosition(){return playing?startPos+Math.max(0,(AC?.currentTime||0)-startedAt):position}
function pause(){playRequest++;if(playing){position=clamp(playbackPosition(),0,duration())}reviewPlaybackEnd=null;playing=false;++renderToken;stopSound();controlState("play","play","播放 (Space)");updateTime(position)}
async function startPlay(repeat=false){if(recording)return;if(playing){pause();return}if(repeat!==true)playLoop=loopSpan();if(position>=duration()-.02)position=0;let loop=playLoop;if(loop&&(position<loop.start||position>=loop.end-.005))position=loop.start;const ac=ensureAudio(),request=++playRequest;await ac.resume();if(request!==playRequest||recording)return;startPos=position;startedAt=ac.currentTime;playing=true;controlState("play","pause","暫停 (Space)");scheduleAudio(ac.destination,position);let token=++renderToken,lastFrame=-1;function tick(now){if(!playing||token!==renderToken)return;let t=playbackPosition();if(reviewPlaybackEnd!==null&&t>=reviewPlaybackEnd){let end=reviewPlaybackEnd;pause();updateTime(end);return}let loop=playLoop;if(loopEnabled&&loop&&t>=loop.end){pause();updateTime(loop.start);startPlay(true);return}if(t>=duration()){pause();updateTime(duration());return}let frame=Math.floor(t*(Number(P.fps)||30));if(frame!==lastFrame){lastFrame=frame;updateTime(t)}requestAnimationFrame(tick)}requestAnimationFrame(tick)}
function seek(t){if(recording)return;let was=playing;pause();updateTime(t);if(was)startPlay()}
function safeNum(v,f=0){return Number.isFinite(Number(v))?Number(v):f}
function updateAssetSummary(bg){
 const root=$("assets");root.replaceChildren();root.style.whiteSpace="normal";let music=document.createElement("div");music.className="asset-song";let icon=document.createElement("span");icon.className="glyph";icon.dataset.icon="audio";let name=document.createElement("span");name.className="asset-name";name.textContent=P.audio?.name||"尚未匯入音樂";name.title=name.textContent;let length=document.createElement("span");length.className="asset-length";length.textContent=audioBuffer?hh(audioBuffer.duration):"—";music.append(icon,name,length);
 let meta=document.createElement("div");meta.className="asset-meta";let cover=document.createElement("span");cover.textContent=bg?.data?"封面已匯入":"無封面";cover.title=bg?.data?bg.name:"尚未匯入封面";let subs=document.createElement("span");subs.textContent=P.subtitles.length+" 句字幕";meta.append(cover,subs);root.append(music,meta)
}
function updateProjectUI(){if(studioAnalysis.buffer!==audioBuffer)studioAnalysis={buffer:audioBuffer,offset:0,length:0,frames:new Map()};updateRepairUI();markChanged();cleanSelection();let [w,h]=canvasSize();if(C.width!==w)C.width=w;if(C.height!==h)C.height=h;$("canvasLabel").textContent=w+" × "+h;$("ratio").value=P.ratio;$("quality").value=P.quality;$("fps").value=P.fps;$("duration").value=P.duration;$("seek").max=duration();let bg=P.layers.find(l=>l.type==="background");updateAssetSummary(bg);renderLayers();drawTimeline();renderProperties();renderSubList();updateTime(position);fitPreview()}
function addField(root,obj,k,label,opts={}){let box=document.createElement("div");box.className="field";let lab=document.createElement("label");lab.textContent=label;box.append(lab);let el=document.createElement(opts.options?"select":opts.area?"textarea":"input");el.dataset.key=k;if(opts.options){for(let p of opts.options){let [v,t]=Array.isArray(p)?p:[p,p],op=document.createElement("option");op.value=v;op.textContent=t;el.append(op)}}else if(opts.area){el.rows=opts.rows||3}else{el.type=opts.type||"number";if(opts.min!=null)el.min=opts.min;if(opts.max!=null)el.max=opts.max;if(opts.step!=null)el.step=opts.step}
 el.value=obj[k]??opts.default??"";if(el.type==="checkbox")el.checked=(obj[k]??opts.default)!==false;
 el.addEventListener("focus",beginEdit);el.addEventListener("blur",closeHistoryGroup);el.addEventListener("input",()=>{if(recording)return;let val=el.type==="checkbox"?el.checked:(el.type==="number"||el.type==="range")?safeNum(el.value):el.value;if(typeof val==="number"){if(opts.min!=null)val=Math.max(opts.min,val);if(opts.max!=null)val=Math.min(opts.max,val)}if(obj.type==="visualizer"&&k==="vizDesign"&&val==="legacy"&&["mirror","ribbon","sleeve","player"].includes(obj.vizType)){el.value="studio";status("此造型使用 Studio 渲染");return}if(obj.type==="particles"&&k==="particleStyle"){applyParticlePreset(obj,val);return}let before=obj[k];obj[k]=val;applyMultiProperty(obj,k,val);if(["font","weight","letter","stroke","shadow","textWidth","textSlant"].includes(k)){if(obj.posterStyle){obj.posterStyle="";applyMultiProperty(obj,"posterStyle","");let picker=el.closest?.(".grid2")?.parentElement?.querySelector?.("[data-key=posterPreset]");if(picker)picker.value=""}let sample=el.closest?.(".grid2")?.parentElement?.querySelector?.(".poster-sample");if(sample){sample.style.fontFamily=typeFamily(obj);sample.style.fontWeight=obj.weight;sample.style.letterSpacing=Math.min(5,(obj.letter||0)/3)+"px";sample.style.fontStyle=obj.textSlant?"italic":"normal"}}if(obj.type==="visualizer"&&k==="vizType"&&selection.size<=1){let round=v=>["vinyl","radial","sleeve"].includes(v);if(!round(before)&&round(val)&&obj.vizW===56&&obj.vizH===16){obj.vizW=36;obj.vizH=45;if(obj.y===72)obj.y=59}else if(round(before)&&!round(val)&&obj.vizW===36&&obj.vizH===45){obj.vizW=56;obj.vizH=16;if(obj.y===59)obj.y=72}for(let key of ["vizW","vizH","y"]){let field=$("propLayer").querySelector?.('[data-key="'+key+'"]');if(field)field.value=obj[key]}}if(obj.type==="visualizer"&&k==="vizType"&&["mirror","ribbon","sleeve","player"].includes(val)){obj.vizDesign="studio";applyMultiProperty(obj,"vizDesign","studio");let selector=$("propLayer").querySelector?.('[data-key="vizDesign"]');if(selector)selector.value="studio"}render(position);markChanged(el);if(k==="name"||k==="visible"){renderLayers();drawTimeline()}if(k==="vizType")renderProperties();if(k==="start"||k==="end"||(obj===P.audio&&["offset","length"].includes(k))){drawTimeline();$("seek").max=duration();updateTime(position)}});el.id="field-"+uid();lab.htmlFor=el.id;box.append(el);root.append(box);return el}
function fieldGrid(parent){let g=document.createElement("div");g.className="grid2";parent.append(g);return g}
function title(root,text){let h=document.createElement("div");h.className="muted";h.style.margin="10px 0 4px";h.textContent=text;root.append(h)}
function textFields(root,obj){posterPicker(root,obj);let g=fieldGrid(root);let choices=fonts.some(f=>f[0]===obj.font)?fonts:[...fonts,[obj.font,obj.font+"（專案字型）"]];addField(g,obj,"font","字型",{options:choices});let custom=document.createElement("button");custom.textContent="自訂已安裝字型";custom.title="輸入 Windows 已安裝的字型名稱";custom.onclick=()=>{if(recording)return;let input=document.createElement("input");input.type="text";input.placeholder="Windows 字型名稱";input.setAttribute("aria-label","自訂已安裝字型名稱");let apply=document.createElement("button");apply.textContent="套用";apply.onclick=()=>{let family=input.value.trim();if(!family||family.length>80||/["\\]/.test(family))return;beginEdit();obj.font=family;obj.posterStyle="";applyMultiProperty(obj,"font",family);applyMultiProperty(obj,"posterStyle","");renderProperties();render(position);markChanged()};let holder=document.createElement("div");holder.className="row";holder.append(input,apply);root.append(holder);input.focus?.();custom.disabled=true};g.append(custom);addField(g,obj,"weight","粗細",{options:[["300","細體"],["400","一般"],["500","中等"],["600","半粗"],["700","粗體"],["800","重粗"],["900","極粗"]]});addField(g,obj,"size","文字大小（% 高度）",{min:.5,max:30,step:.1});addField(g,obj,"color","字色",{type:"color"});addField(g,obj,"x","水平位置 %",{min:0,max:100,step:.5});addField(g,obj,"y","垂直位置 %",{min:0,max:100,step:.5});addField(g,obj,"align","對齊",{options:[["left","靠左"],["center","置中"],["right","靠右"]]});addField(g,obj,"opacity","透明度 %",{min:0,max:100});addField(g,obj,"stroke","描邊（px）",{min:0,max:12,step:.2});addField(g,obj,"strokeColor","描邊色",{type:"color"});addField(g,obj,"shadow","陰影（px）",{min:0,max:50});addField(g,obj,"letter","字距（px）",{min:0,max:40});addField(g,obj,"lineHeight","行距倍率",{min:.8,max:3,step:.05});addField(g,obj,"maxWidth","自動換行寬度 %",{min:10,max:100});addField(g,obj,"motion","文字動畫",{options:motionOptions});addField(g,obj,"fade","動畫秒數",{min:.05,max:10,step:.05});addField(g,obj,"textWidth","字面寬度 %",{min:60,max:150,default:100});addField(g,obj,"textSlant","傾斜角度",{min:-15,max:15,default:0});textEffectFields(root,obj)}
function renderProperties(){let root=$("propLayer");root.replaceChildren();let l=P.layers.find(x=>x.id===selected);if(!l){root.textContent="請先選取圖層";renderSubtitleStyle();return}if(selection.size>1){title(root,"已多選 "+selection.size+" 項；相同屬性同步套用。")}let identity=document.createElement("div");identity.className="inspector-ident";root.append(identity);addField(identity,l,"name","圖層名稱",{type:"text"});addField(identity,l,"visible","顯示",{type:"checkbox"});let g=fieldGrid(root);addField(g,l,"start","開始秒數",{min:0,step:.1});addField(g,l,"end","結束（0=影片末尾）",{min:0,step:.1});
 if(l.type==="visualizer"){visualizerFields(root,l)}else if(l.type==="particles"){particleFields(root,l)}else if(l.type==="text"){addField(root,l,"text","文字內容",{area:true});if(brandLayer(l)||l.brandMark===true||l.brandMarkStyle)addField(root,l,"brandMarkStyle","廠牌標誌（左對齊）",{options:[["none","僅文字"],["orbit","仙音星環"],["record","仙音唱片"]],default:brandMode(l)});textFields(root,l)}
 else if(l.type==="mask"){addField(root,l,"maskMode","遮罩類型",{options:[["bottom","底部漸層"],["top","頂部漸層"],["left","左側漸層"],["right","右側漸層"],["vignette","暗角"],["solid","純色矩形"]]});let gg=fieldGrid(root);addField(gg,l,"color","遮罩色",{type:"color"});addField(gg,l,"opacity","透明度 %",{min:0,max:100});addField(gg,l,"maskX","中心 X %",{min:0,max:100});addField(gg,l,"maskY","中心 Y %",{min:0,max:100});addField(gg,l,"maskW","寬度 %",{min:1,max:200});addField(gg,l,"maskH","高度 %",{min:1,max:200});addField(gg,l,"maskFeather","漸層羽化 %",{min:0,max:100});addField(gg,l,"motion","動畫",{options:motionOptions.filter(x=>["none","fade","fadeInHold"].includes(x[0]))});addField(gg,l,"fade","動畫秒數",{min:.05,max:10,step:.1})}
 else{let replace=document.createElement("button");replace.textContent="替換圖片（保留位置與動畫）";replace.onclick=()=>{if(!recording)$("fileReplaceImage").click()};root.append(replace);let gg=fieldGrid(root);addField(gg,l,"x","中心 X %",{min:-100,max:200,step:.5});addField(gg,l,"y","中心 Y %",{min:-100,max:200,step:.5});addField(gg,l,"scale","等比例縮放 %",{min:1,max:400});addField(gg,l,"scaleX","水平拉伸 %",{min:1,max:400});addField(gg,l,"scaleY","垂直拉伸 %",{min:1,max:400});addField(gg,l,"opacity","透明度 %",{min:0,max:100});addField(gg,l,"fit","圖片填滿",{options:[["cover","填滿"],["contain","完整顯示"]]});addField(gg,l,"motion","畫面動作",{options:motionOptions});addField(gg,l,"fade","動畫秒數",{min:.05,max:10,step:.1});effectFields(root,l);title(root,"裁切遮罩（圖片）");addField(root,l,"maskShape","形狀",{options:[["none","無"],["rect","矩形"],["ellipse","圓形／橢圓"]]});let m=fieldGrid(root);for(let [k,n] of [["maskX","中心 X %"],["maskY","中心 Y %"],["maskW","寬度 %"],["maskH","高度 %"]])addField(m,l,k,n,{min:k.endsWith("W")||k.endsWith("H")?1:0,max:100,step:.5})}
 renderSubtitleStyle()}
function renderSubtitleStyle(){let rootS=$("propStyle");rootS.replaceChildren();title(rootS,"套用至整份 SRT · 不改變時間碼");textFields(rootS,P.subtitleStyle);
 let copyStyle=document.createElement("button");copyStyle.textContent="只套用舊專案字幕樣式";copyStyle.onclick=()=>{styleOnly=true;$("fileStyle").click()};rootS.append(copyStyle);let reset=document.createElement("button");reset.textContent="還原預設字幕樣式";reset.onclick=()=>{beginEdit();P.subtitleStyle=baseText();renderProperties();render(position);markChanged()};rootS.append(reset)}
function selectLayer(id){setSelection("l:"+id);showSelection("l:"+id)}
function renderLayers(){let root=$("layers");root.replaceChildren();for(let l of [...P.layers].reverse()){let d=document.createElement("div");d.className="layer"+(selection.has("l:"+l.id)||l.id===selected?" active":"");d.dataset.visible=String(l.visible!==false);let eye=document.createElement("button");eye.className="small icon-only layer-eye";eye.dataset.icon=l.visible===false?"eyeoff":"view";eye.textContent=l.visible===false?"顯示圖層":"隱藏圖層";eye.title=eye.textContent;eye.setAttribute("aria-label",eye.textContent+"："+l.name);eye.setAttribute("aria-pressed",String(l.visible!==false));eye.onclick=e=>{e.stopPropagation();beginEdit();l.visible=l.visible===false;renderLayers();render(position);markChanged()};let n=document.createElement("span");n.className="layer-name";n.textContent=l.name||l.type;n.title=n.textContent;let tag=document.createElement("span");tag.className="layer-type glyph";tag.dataset.icon=({background:"image",text:"text",mask:"mask",image:"image",visualizer:"viz",particles:"particles"})[l.type];tag.title=({background:"背景",text:"文字",mask:"遮罩",image:"圖片",visualizer:"音樂特效",particles:"光塵粒子"})[l.type];tag.setAttribute("aria-label",tag.title);d.append(eye,tag,n);d.onclick=e=>{setSelection("l:"+l.id,e);showSelection("l:"+l.id)};root.append(d)}}
function tabTo(t){tab=t;for(const [key,button,prop] of [["layer","tabLayer","propLayer"],["style","tabStyle","propStyle"],["sub","tabSub","propSub"],["sync","tabSync","propSync"]]){$(button).classList.toggle("sel",key===t);$(button).setAttribute("aria-pressed",String(key===t));$(prop).classList.toggle("hidden",key!==t)}if(t==="sync")renderSyncPanel()}
function renderSubList(){P.subtitles.forEach(ensureSubId);let list=$("subList");list.replaceChildren();$("subCount").textContent=P.subtitles.length+" 句字幕";P.subtitles.forEach((s,i)=>{let d=document.createElement("div");d.className="subrow"+((selectedSub===i||selection.has("s:"+s.sid))?" active":"");let a=document.createElement("small");a.textContent=hh(s.start,true)+" → "+hh(s.end,true);let tag=document.createElement("span");tag.className="syncStatusTag"+(s.timingState==="timed"?"":" pending");tag.textContent=s.timingState==="ai-candidate"&&s.aiReview?"近音待優先複核":timingLabel(s.timingState);a.append(tag);let b=document.createElement("b");b.textContent=s.text;d.append(a,b);d.onclick=e=>{let key="s:"+ensureSubId(s);setSelection(key,e);showSelection(key)};list.append(d)});let s=P.subtitles[selectedSub];for(let [id,k] of [["subStart","start"],["subEnd","end"],["subText","text"]]){$(id).value=s?.[k]??"";$(id).disabled=!s}renderSyncPanel()}
function layerAdd(l){if(recording)return;beginEdit();P.layers.push(l);selected=l.id;selectedSub=-1;selection.clear();selection.add("l:"+l.id);anchorKey="l:"+l.id;updateProjectUI();tabTo("layer");revealSelectedTrack("l:"+l.id)}
