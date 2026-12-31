const FFT_N=1024,zeroAnalysis={energy:0,bass:0,bands:Array(48).fill(0),wave:Array(72).fill(0)};
function pcmAnalysis(projectTime){if(!audioBuffer||!P.audio)return zeroAnalysis;let span=audioSpan();if(projectTime<span.start||projectTime>=span.end)return zeroAnalysis;let audioT=span.offset+projectTime-span.start,key=Math.floor(audioT*30);if(analysisCache.has(key))return analysisCache.get(key);let rate=audioBuffer.sampleRate,N=FFT_N,center=Math.floor(key/30*rate),a=new Float64Array(N),b=new Float64Array(N),channels=[];for(let i=0;i<audioBuffer.numberOfChannels;i++)channels.push(audioBuffer.getChannelData(i));let sum=0;
 for(let i=0;i<N;i++){let j=center+i-Math.floor(N/2),v=0;if(j>=0&&j<audioBuffer.length){for(let ch of channels)v+=ch[j];v/=channels.length}sum+=v*v;a[i]=v*(.5-.5*Math.cos(2*Math.PI*i/(N-1)))}
 let wave=[];for(let i=0;i<72;i++){let j=center+Math.round((i/71-.5)*rate*.1),v=0;if(j>=0&&j<audioBuffer.length){for(let ch of channels)v+=ch[j];v/=channels.length}wave.push(clamp(v*2,-1,1))}
 for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[a[i],a[j]]=[a[j],a[i]]}}
 for(let len=2;len<=N;len*=2){let angle=-2*Math.PI/len;for(let i=0;i<N;i+=len){for(let j=0;j<len/2;j++){let u=i+j,v=u+len/2,co=Math.cos(angle*j),si=Math.sin(angle*j),re=a[v]*co-b[v]*si,im=a[v]*si+b[v]*co;a[v]=a[u]-re;b[v]=b[u]-im;a[u]+=re;b[u]+=im}}}
 let bands=[],maxHz=Math.min(rate/2,16000),frequency=k=>Math.max(1,Math.min(N/2-1,Math.round(k*N/rate)));for(let i=0;i<48;i++){let low=frequency(35*Math.pow(maxHz/35,i/48)),high=Math.max(low,frequency(35*Math.pow(maxHz/35,(i+1)/48))),mag=0;for(let j=low;j<=high;j++)mag=Math.max(mag,Math.hypot(a[j],b[j])/N*4);let db=20*Math.log10(Math.max(1e-8,mag));bands.push(clamp((db+65)/60,0,1))}
 let bass=Math.max(...bands.slice(0,13)),res={energy:clamp(Math.sqrt(sum/N)*3,0,1),bass,bands,wave};if(analysisCache.size>6000)analysisCache.clear();analysisCache.set(key,res);return res}
// V1.5 Studio visualizers. Render from timestamped PCM only; legacy layers retain
// their original renderer. All dimensions are relative to the user's canvas.
const VIZ_PALETTES=[
 {name:"曜金",a:"#fff0ce",b:"#c89750"},
 {name:"月白",a:"#ffffff",b:"#a7b3c5"},
 {name:"冰藍",a:"#d4f7ff",b:"#398cc9"},
 {name:"玫瑰",a:"#ffe4e8",b:"#bd6288"}
];
function vizBand(bands,i,count){let x=clamp(i/Math.max(1,count-1)*(bands.length-1),0,bands.length-1),a=Math.floor(x),b=Math.min(a+1,bands.length-1);return bands[a]+(bands[b]-bands[a])*(x-a)}
// 4096-point stereo spectrum for Studio effects. A single complex FFT contains
// two real channels; recover their individual spectra before computing energy.
// This keeps out-of-phase stereo sound visible and improves bass resolution.
const STUDIO_FFT=4096,STUDIO_HOP_HZ=30;
let studioAnalysis={buffer:null,offset:0,length:0,frames:new Map()},studioFFTTable=null;
function studioFFT(){
 if(studioFFTTable)return studioFFTTable;const n=STUDIO_FFT,reverse=new Uint16Array(n),cos=new Float64Array(n/2),sin=new Float64Array(n/2),window=new Float64Array(n);
 for(let i=0;i<n;i++){let j=i,r=0;for(let b=0;b<12;b++){r=(r<<1)|(j&1);j>>=1}reverse[i]=r;window[i]=.5-.5*Math.cos(2*Math.PI*i/n)}
 for(let i=0;i<n/2;i++){cos[i]=Math.cos(2*Math.PI*i/n);sin[i]=-Math.sin(2*Math.PI*i/n)}
 return studioFFTTable={reverse,cos,sin,window}
}
function studioSpectrumFrame(t){
 let span=audioSpan(),buffer=audioBuffer;if(!buffer||t<span.start||t>=span.end)return zeroAnalysis;
 if(studioAnalysis.buffer!==buffer||studioAnalysis.offset!==span.offset||studioAnalysis.length!==span.length)studioAnalysis={buffer,offset:span.offset,length:span.length,frames:new Map()};
 let audioTime=span.offset+t-span.start,key=Math.floor(audioTime*STUDIO_HOP_HZ);if(studioAnalysis.frames.has(key))return studioAnalysis.frames.get(key);
 const n=STUDIO_FFT,rate=buffer.sampleRate,center=Math.round(key/STUDIO_HOP_HZ*rate),first=Math.floor(span.offset*rate),last=Math.min(buffer.length,Math.ceil((span.offset+span.length)*rate)),L=buffer.getChannelData(0),R=buffer.numberOfChannels>1?buffer.getChannelData(1):L,{reverse,cos,sin,window}=studioFFT(),a=new Float64Array(n),b=new Float64Array(n);let sum=0;
 for(let i=0;i<n;i++){let j=center+i-n/2;if(j<first||j>=last)continue;let l=L[j],r=R[j];a[reverse[i]]=l*window[i];b[reverse[i]]=r*window[i];sum+=(l*l+r*r)*.5}
 for(let len=2;len<=n;len*=2){let half=len/2,step=n/len;for(let i=0;i<n;i+=len)for(let j=0;j<half;j++){let u=i+j,v=u+half,k=j*step,re=a[v]*cos[k]-b[v]*sin[k],im=a[v]*sin[k]+b[v]*cos[k];a[v]=a[u]-re;b[v]=b[u]-im;a[u]+=re;b[u]+=im}}
 const magnitudes=new Float64Array(n/2);
 for(let k=1;k<n/2;k++){let j=n-k,lr=(a[k]+a[j])*.5,li=(b[k]-b[j])*.5,rr=(b[k]+b[j])*.5,ri=(a[j]-a[k])*.5;magnitudes[k]=Math.sqrt((lr*lr+li*li+rr*rr+ri*ri)*.5)*4/n}
 const maxHz=Math.min(rate/2-1,16000),minHz=40,bands=[];function at(f){let k=clamp(f*n/rate,1,n/2-1),lo=Math.floor(k);return magnitudes[lo]+(magnitudes[Math.min(lo+1,n/2-1)]-magnitudes[lo])*(k-lo)}
 for(let i=0;i<48;i++){let low=minHz*Math.pow(maxHz/minHz,i/48),high=minHz*Math.pow(maxHz/minHz,(i+1)/48),peak=Math.max(at(low),at(Math.sqrt(low*high)),at(high)),lo=Math.ceil(low*n/rate),hi=Math.min(n/2-1,Math.floor(high*n/rate));for(let j=lo;j<=hi;j++)peak=Math.max(peak,magnitudes[j]);bands.push(clamp((20*Math.log10(Math.max(1e-8,peak))+64)/58,0,1))}
 const wave=Array.from({length:72},(_,i)=>{let j=center+Math.round((i/71-.5)*rate*.10);return j>=first&&j<last?clamp(L[j]*2,-1,1):0});
 const result={energy:clamp(Math.sqrt(sum/n)*3,0,1),bass:Math.max(...bands.slice(0,13)),bands,wave};if(studioAnalysis.frames.size>=3600)studioAnalysis.frames.clear();studioAnalysis.frames.set(key,result);return result
}

function studioVizAnalysis(t){
 const span=audioSpan();if(t<span.start||t>=span.end||!audioBuffer)return zeroAnalysis;
 let v=studioSpectrumFrame(t),p=studioSpectrumFrame(t-1/30),q=studioSpectrumFrame(t-2/30);
 return {energy:v.energy*.62+p.energy*.25+q.energy*.13,bass:v.bass*.62+p.bass*.25+q.bass*.13,wave:v.wave,bands:v.bands.map((a,i)=>a*.62+p.bands[i]*.25+q.bands[i]*.13)}
}
function roundedBar(ctx,x,y,w,h,r){
 if(h<=0||w<=0)return;r=Math.min(r,w/2,h/2);ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath()
}
function smoothPoints(ctx,points){
 if(!points.length)return;ctx.moveTo(points[0][0],points[0][1]);
 for(let i=1;i<points.length-1;i++){let a=points[i],b=points[i+1];ctx.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}
 if(points.length>1)ctx.lineTo(...points.at(-1))
}
function vizColor(c,fallback){if(typeof c!=="string")return fallback;if(/^#[0-9a-f]{6}$/i.test(c))return c;if(/^#[0-9a-f]{3}$/i.test(c))return "#"+[...c.slice(1)].map(x=>x+x).join("");return fallback}
function vizGradient(ctx,x,y,x2,y2,a,b){let g=ctx.createLinearGradient(x,y,x2,y2);g.addColorStop(0,a);g.addColorStop(.58,b);g.addColorStop(1,a);return g}
function studioVinyl(ctx,l,t,x,y,r,color,color2){
 const span=audioSpan(),playT=clamp(t-span.start,0,span.length);
 ctx.save();ctx.translate(x,y);ctx.rotate(playT*(l.rpm??33.3)*Math.PI*2/60);ctx.shadowBlur=0;
 let body=ctx.createRadialGradient(-r*.15,-r*.18,r*.12,0,0,r);body.addColorStop(0,"#322d29");body.addColorStop(.65,"#141416");body.addColorStop(.92,"#0b0b0c");body.addColorStop(1,"#242021");ctx.fillStyle=body;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
 ctx.lineWidth=Math.max(.6,r*.005);for(let i=0;i<23;i++){ctx.strokeStyle=i%4===0?"#9f94804d":"#e5dcca20";ctx.beginPath();ctx.arc(0,0,r*(.38+i*.0255),0,Math.PI*2);ctx.stroke()}
 // Two muted, moving specular sweeps, not a false volume response.
 let glint=ctx.createLinearGradient(-r,-r,r,r);glint.addColorStop(0,"#ffffff00");glint.addColorStop(.47,"#eee1c32a");glint.addColorStop(.53,"#eee1c34a");glint.addColorStop(1,"#ffffff00");ctx.fillStyle=glint;
 for(let angle of [-.45,Math.PI-.45]){ctx.beginPath();ctx.arc(0,0,r*.96,angle,angle+.38);ctx.arc(0,0,r*.37,angle+.38,angle,true);ctx.closePath();ctx.fill()}
 ctx.strokeStyle=color2;ctx.lineWidth=Math.max(1,r*.012);ctx.beginPath();ctx.arc(0,0,r*.99,0,Math.PI*2);ctx.stroke();
 ctx.save();ctx.beginPath();ctx.arc(0,0,r*.34,0,Math.PI*2);ctx.clip();let art=l.labelArt!==false?imageFor(l.data||P.layers.find(q=>q.type==="background")?.data):null;
 if(art){let f=Math.max(r*.68/art.width,r*.68/art.height);ctx.drawImage(art,-art.width*f/2,-art.height*f/2,art.width*f,art.height*f)}else{let label=ctx.createRadialGradient(0,0,0,0,0,r*.35);label.addColorStop(0,color);label.addColorStop(1,color2);ctx.fillStyle=label;ctx.fillRect(-r,-r,r*2,r*2)}
 ctx.restore();ctx.strokeStyle="#100f10";ctx.lineWidth=Math.max(1,r*.02);ctx.beginPath();ctx.arc(0,0,r*.35,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle="#080809";ctx.beginPath();ctx.arc(0,0,Math.max(1.5,r*.028),0,Math.PI*2);ctx.fill();ctx.restore()
}
function paintStudioVisualizer(ctx,l,t){
 const W=C.width,H=C.height,m=animate(l,t),v=studioVizAnalysis(t),x=(l.x??50)/100*W,y=(l.y??60)/100*H,w=clamp(l.vizW??60,5,100)/100*W,h=clamp(l.vizH??16,3,90)/100*H,n=Math.round(clamp(l.barCount??48,12,72)),sens=clamp(l.sensitivity??1,.1,4),color=vizColor(l.color,"#fff0ce"),color2=vizColor(l.color2,"#c89750"),mag=i=>clamp(vizBand(v.bands,i,n)*sens,0,1),glow=clamp(l.glow??10,0,40)*H/1080;
 const type=l.vizType||"bars",unit=H/1080;
 ctx.save();ctx.globalAlpha=clamp(l.opacity??90,0,100)/100*m.a;ctx.lineCap="round";ctx.lineJoin="round";
 // Keep all treatments inside the declared bounds, including radial effects.
 ctx.beginPath();ctx.rect(x-w/2,y-h/2,w*m.reveal,h);ctx.clip();
 if(type==="sleeve"){
  let side=Math.min(h*.87,w*.62),r=side*.47,cx=x+side*.28,fx=x-side*.29,fy=y-side/2;
  studioVinyl(ctx,l,t,cx,y,r,color,color2);
  ctx.save();ctx.shadowColor="#000a";ctx.shadowBlur=unit*14;ctx.fillStyle="#151417";ctx.fillRect(fx-side/2,fy,side,side);ctx.shadowBlur=0;
  let art=imageFor(l.data||P.layers.find(q=>q.type==="background")?.data),inset=side*.025;ctx.beginPath();ctx.rect(fx-side/2+inset,fy+inset,side-2*inset,side-2*inset);ctx.clip();
  if(art){let scale=Math.max(side/art.width,side/art.height);ctx.drawImage(art,fx-art.width*scale/2,y-art.height*scale/2,art.width*scale,art.height*scale)}else{let g=ctx.createLinearGradient(fx-side/2,fy,fx+side/2,fy+side);g.addColorStop(0,"#24222b");g.addColorStop(1,color2);ctx.fillStyle=g;ctx.fillRect(fx-side/2,fy,side,side);ctx.strokeStyle=color;ctx.lineWidth=side*.006;ctx.beginPath();ctx.arc(fx,y,side*.29,0,Math.PI*2);ctx.stroke()}
  ctx.restore();ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,side*.014);ctx.strokeRect(fx-side/2,fy,side,side)
 }else if(type==="player"){
  const step=w/n,base=y+h*.08,amp=h*.52,bw=Math.max(1,step*.27);
  ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<n;i++){let v=mag(i),height=Math.max(unit*2,v*amp);roundedBar(ctx,x-w/2+i*step+step*.5-bw/2,base-height,bw,height,bw/2)}ctx.fill();
  let yy=y+h*.25,th=Math.max(2*unit,h*.045),progress=clamp(t/duration(),0,1);ctx.fillStyle=rgba(color,.23);ctx.beginPath();roundedBar(ctx,x-w/2,yy,w,th,th/2);ctx.fill();if(progress>0){ctx.fillStyle=color;ctx.beginPath();roundedBar(ctx,x-w/2,yy,w*progress,th,th/2);ctx.fill()}
  ctx.font="400 "+Math.max(9*unit,h*.11)+"px sans-serif";ctx.textBaseline="top";ctx.textAlign="left";ctx.fillStyle=rgba(color,.8);ctx.fillText(hh(t),x-w/2,yy+th+unit*3);ctx.textAlign="right";ctx.fillText(hh(duration()),x+w/2,yy+th+unit*3)
 }else if(type==="bars"||type==="mirror"){
  const mirrored=type==="mirror",step=w/n,bw=step*.63,base=mirrored?y:y+h*.30,amp=mirrored?h*.43:h*.76;
  let g=ctx.createLinearGradient(0,y-h/2,0,y+h/2);g.addColorStop(0,color);g.addColorStop(.56,color2);g.addColorStop(1,color);
  ctx.strokeStyle=rgba(color2,.27);ctx.lineWidth=Math.max(.6,unit);ctx.beginPath();ctx.moveTo(x-w/2,base);ctx.lineTo(x+w/2,base);ctx.stroke();
  ctx.fillStyle=g;ctx.shadowBlur=glow*.55;ctx.shadowColor=color2;ctx.beginPath();
  for(let i=0;i<n;i++){let a=mirrored?clamp(vizBand(v.bands,Math.abs(i-(n-1)/2)*2,n)*sens,0,1):mag(i),height=a*amp,xx=x-w/2+i*step+(step-bw)/2;if(a<=.002)continue;if(mirrored)roundedBar(ctx,xx,base-height,bw,height*2,bw/2);else roundedBar(ctx,xx,base-height,bw,height,bw/2)}
  ctx.fill();ctx.shadowBlur=0;
  if(!mirrored){ctx.fillStyle=rgba(color2,.18);ctx.beginPath();for(let i=0;i<n;i++){let height=mag(i)*h*.12,xx=x-w/2+i*step+(step-bw)/2;roundedBar(ctx,xx,base+unit*2,bw,height,bw/2)}ctx.fill()}
 }else if(type==="wave"){
  const points=v.wave.map((a,i)=>[x-w/2+w*i/(v.wave.length-1),y-clamp(a*sens,-1,1)*h*.43]);
  let fill=ctx.createLinearGradient(0,y-h/2,0,y+h/2);fill.addColorStop(0,rgba(color,.26));fill.addColorStop(.5,rgba(color2,.02));fill.addColorStop(1,rgba(color2,.24));ctx.fillStyle=fill;ctx.beginPath();smoothPoints(ctx,points);ctx.lineTo(x+w/2,y);ctx.lineTo(x-w/2,y);ctx.closePath();ctx.fill();
  ctx.strokeStyle=vizGradient(ctx,x-w/2,0,x+w/2,0,color,color2);ctx.lineWidth=Math.max(1.5,unit*2.6);ctx.shadowBlur=glow*.7;ctx.shadowColor=color2;ctx.beginPath();smoothPoints(ctx,points);ctx.stroke();
 }else if(type==="ribbon"){
  const N=64,top=[],bottom=[];for(let i=0;i<N;i++){let a=clamp(vizBand(v.bands,i,N)*sens,0,1),taper=Math.pow(Math.sin(Math.PI*i/(N-1)),.55),amp=a*h*.44*taper,xx=x-w/2+w*i/(N-1);top.push([xx,y-amp]);bottom.push([xx,y+amp])}
  let g=ctx.createLinearGradient(0,y-h/2,0,y+h/2);g.addColorStop(0,rgba(color,.84));g.addColorStop(.5,rgba(color2,.19));g.addColorStop(1,rgba(color,.54));ctx.fillStyle=g;ctx.beginPath();smoothPoints(ctx,top);for(let p of bottom.slice().reverse())ctx.lineTo(...p);ctx.closePath();ctx.fill();
  ctx.strokeStyle=vizGradient(ctx,x-w/2,0,x+w/2,0,color,color2);ctx.lineWidth=Math.max(1.1,unit*1.8);ctx.shadowBlur=glow*.55;ctx.shadowColor=color2;ctx.beginPath();smoothPoints(ctx,top);ctx.stroke();ctx.beginPath();smoothPoints(ctx,bottom);ctx.stroke();
 }else{
  let R=Math.min(w,h),vinyl=type==="vinyl",r=R*(vinyl?.31:.26),ring=R*(vinyl?.345:.285);
  if(vinyl)studioVinyl(ctx,l,t,x,y,r,color,color2);
  else{ctx.shadowBlur=0;ctx.strokeStyle=rgba(color2,.35);ctx.lineWidth=Math.max(.7,unit);for(let k of [.57,.78,1]){ctx.beginPath();ctx.arc(x,y,r*k,0,Math.PI*2);ctx.stroke()}ctx.strokeStyle=rgba(color,.65);ctx.beginPath();ctx.arc(x,y,r*(.91+clamp(v.bass*sens,0,1)*.07),0,Math.PI*2);ctx.stroke()}
  ctx.strokeStyle=vizGradient(ctx,x-R/2,y-R/2,x+R/2,y+R/2,color,color2);ctx.lineWidth=Math.max(1.25,Math.min(R*.016,R*Math.PI/n*.52));ctx.shadowBlur=glow*.55;ctx.shadowColor=color2;ctx.beginPath();
  for(let i=0;i<n;i++){let a=-Math.PI/2+i/n*Math.PI*2,value=mag(i),end=ring+R*(.012+value*(vinyl?.115:.18));ctx.moveTo(x+Math.cos(a)*ring,y+Math.sin(a)*ring);ctx.lineTo(x+Math.cos(a)*end,y+Math.sin(a)*end)}
  ctx.stroke()
 }
 ctx.restore()
}
function drawStudioVisualizer(l,t){paintStudioVisualizer(ctx,l,t)}
function applyVizPalette(l,palette){
 if(recording)return;beginEdit();let layers=P.layers.filter(q=>q.type==="visualizer"&&(q===l||selection.has("l:"+q.id)));for(let q of layers){q.color=palette.a;q.color2=palette.b}renderProperties();render(position);markChanged();status("已套用 "+palette.name+" 頻譜配色 · Ctrl+Z 復原")
}
function visualizerFields(root,l){
 let head=document.createElement("div");head.className="inspector-heading";head.textContent="頻譜造型";root.append(head);
 let g=fieldGrid(root);addField(g,l,"vizType","造型",{options:[["bars","柱狀頻譜"],["mirror","雙向鏡像"],["wave","流光波形"],["ribbon","絲綢頻譜"],["vinyl","動態黑膠"],["radial","星環頻譜"],["sleeve","仙音唱片 · 封套"],["player","唱片播放器 · 頻譜進度"]]});addField(g,l,"vizDesign","渲染風格",{options:[["studio","Studio 精緻"],["legacy","經典（舊版）"]],default:"legacy"});
 if(["sleeve","vinyl"].includes(l.vizType)){let art=document.createElement("button");art.textContent=l.data?"替換唱片封面":"自訂唱片封面（預設沿用背景）";art.onclick=()=>{if(!recording)$("fileReplaceImage").click()};root.append(art);if(l.data){let clear=document.createElement("button");clear.textContent="沿用背景封面";clear.onclick=()=>{if(recording)return;beginEdit();delete l.data;renderProperties();render(position);markChanged()};root.append(clear)}}
 let palettes=document.createElement("div");palettes.className="palette-row";for(let p of VIZ_PALETTES){let b=document.createElement("button");b.title="套用 "+p.name+" 配色";b.setAttribute("aria-label",b.title);let dot=document.createElement("span");dot.className="palette-dot";dot.style.background="linear-gradient(135deg,"+p.a+","+p.b+")";let name=document.createElement("span");name.textContent=p.name;b.append(dot,name);b.onclick=()=>applyVizPalette(l,p);palettes.append(b)}root.append(palettes);
 let colors=fieldGrid(root);addField(colors,l,"color","主色",{type:"color",default:"#fff0ce"});addField(colors,l,"color2","次色",{type:"color",default:"#c89750"});
 let h=document.createElement("div");h.className="inspector-heading";h.textContent="位置與反應";root.append(h);let pos=fieldGrid(root);addField(pos,l,"x","中心 X %",{min:0,max:100,step:.5});addField(pos,l,"y","中心 Y %",{min:0,max:100,step:.5});addField(pos,l,"vizW","寬度 %",{min:5,max:100});addField(pos,l,"vizH","高度 %",{min:3,max:90});addField(pos,l,"opacity","透明度 %",{min:0,max:100});addField(pos,l,"sensitivity","音量反應強度",{min:.1,max:4,step:.1});
 let advanced=document.createElement("details");advanced.className="inspector-details";let summary=document.createElement("summary");summary.textContent="進階頻譜與動畫";advanced.append(summary);let a=fieldGrid(advanced);addField(a,l,"barCount","頻譜柱數量",{min:12,max:72,step:1});addField(a,l,"glow","光暈強度",{min:0,max:40});addField(a,l,"rpm","唱片轉速 RPM",{min:0,max:80,step:1});addField(a,l,"labelArt","唱片中心封面",{type:"checkbox"});addField(a,l,"motion","入場動作",{options:[["none","無"],["fade","淡入淡出"],["reveal","橫拉"]]});addField(a,l,"fade","入場秒數",{min:.05,max:10,step:.1});root.append(advanced);
 title(root,"取樣自實際 PCM；暫停、拖曳與輸出使用同一套渲染。")
}
function drawVisualizer(l,t){if(l.vizDesign==="studio"||["mirror","ribbon","sleeve","player"].includes(l.vizType))return drawStudioVisualizer(l,t);let W=C.width,H=C.height,m=animate(l,t),v=pcmAnalysis(t),x=(l.x??50)/100*W,y=(l.y??60)/100*H,w=(l.vizW??60)/100*W,h=(l.vizH??16)/100*H,sens=l.sensitivity??1,energy=clamp(v.energy*sens,0,1),bass=clamp(v.bass*sens,0,1),count=Math.round(clamp(l.barCount??48,12,72)),color=l.color||"#f0f4ff",color2=l.color2||"#76b6ff";ctx.save();ctx.globalAlpha=(l.opacity??90)/100*m.a;ctx.shadowBlur=(l.glow??10)*H/1080;ctx.shadowColor=color2;ctx.strokeStyle=color;ctx.fillStyle=color;
 if(m.reveal<1){ctx.beginPath();ctx.rect(x-w/2,y-h/2,w*m.reveal,h);ctx.clip()}
 if(l.vizType==="wave"){ctx.lineWidth=Math.max(2,H*.003);ctx.beginPath();for(let i=0;i<v.wave.length;i++){let xx=x-w/2+w*i/(v.wave.length-1),yy=y-v.wave[i]*h*.5*sens;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}ctx.stroke()}
 else if(l.vizType==="vinyl"||l.vizType==="radial"){let R=Math.min(w,h)*.43,span=audioSpan(),playT=clamp(t-span.start,0,span.length),r=R*(1+energy*.035);if(l.vizType==="vinyl"){ctx.shadowBlur=0;ctx.save();ctx.translate(x,y);ctx.rotate(playT*(l.rpm??33.3)*Math.PI*2/60);let grad=ctx.createRadialGradient(0,0,r*.2,0,0,r);grad.addColorStop(0,"#202329");grad.addColorStop(.55,"#17191e");grad.addColorStop(1,"#040507");ctx.fillStyle=grad;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.lineWidth=Math.max(1,H*.001);for(let i=1;i<15;i++){ctx.strokeStyle=i%3===0?"#65687366":"#5a5c6240";ctx.beginPath();ctx.arc(0,0,r*(.36+i*.042),0,Math.PI*2);ctx.stroke()}let wedge=ctx.createLinearGradient(-r,-r,r,r);wedge.addColorStop(0,"#ffffff00");wedge.addColorStop(.5,"#ffffff33");wedge.addColorStop(1,"#ffffff00");ctx.fillStyle=wedge;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-.5,.25);ctx.closePath();ctx.fill();ctx.beginPath();ctx.arc(0,0,r*.33,0,Math.PI*2);ctx.clip();let artwork=l.labelArt!==false?imageFor(P.layers.find(q=>q.type==="background")?.data):null;if(artwork){let f=Math.max(r*.66/artwork.width,r*.66/artwork.height);ctx.drawImage(artwork,-artwork.width*f/2,-artwork.height*f/2,artwork.width*f,artwork.height*f)}else{ctx.fillStyle=color2;ctx.fillRect(-r*.34,-r*.34,r*.68,r*.68)}ctx.fillStyle="#080b10";ctx.beginPath();ctx.arc(0,0,r*.025,0,Math.PI*2);ctx.fill();ctx.restore()}
 let ring=l.vizType==="vinyl"?r*1.04:r*.65;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1.5,H*.002);ctx.shadowBlur=(l.glow??10)*H/1080;ctx.shadowColor=color2;for(let i=0;i<count;i++){let a=i/count*Math.PI*2,mag=clamp(v.bands[Math.floor(i/count*v.bands.length)]*sens,0,1),to=ring+R*(.04+mag*.31);ctx.beginPath();ctx.moveTo(x+Math.cos(a)*ring,y+Math.sin(a)*ring);ctx.lineTo(x+Math.cos(a)*to,y+Math.sin(a)*to);ctx.stroke()}if(l.vizType==="radial"){ctx.strokeStyle=color2;ctx.beginPath();ctx.arc(x,y,ring*(1+bass*.06),0,Math.PI*2);ctx.stroke()}}
 else{let gap=w/count*.22,bw=w/count-gap,g=ctx.createLinearGradient(0,y-h/2,0,y+h/2);g.addColorStop(0,color);g.addColorStop(1,color2);ctx.fillStyle=g;for(let i=0;i<count;i++){let mag=clamp(v.bands[Math.floor(i/count*v.bands.length)]*sens,0,1),height=Math.max(H*.0015,h*mag),xx=x-w/2+i*w/count;ctx.fillRect(xx,y+h/2-height,bw,height)}}ctx.restore()}
function addRecordLayout(){if(recording)return;beginEdit();let wide=P.ratio==="16:9",disc=baseLayer("visualizer",{name:"仙音唱片封套",vizDesign:"studio",vizType:"sleeve",x:wide?27:50,y:wide?48:37,vizW:wide?48:86,vizH:wide?62:45,color:"#ffffff",color2:"#c89750",opacity:100,rpm:33.3,labelArt:true}),player=baseLayer("visualizer",{name:"播放進度頻譜",vizDesign:"studio",vizType:"player",x:wide?73:50,y:wide?59:75,vizW:wide?45:80,vizH:wide?23:19,color:"#ffffff",color2:"#c89750",opacity:95,sensitivity:1.1,barCount:64,glow:3}),heading=baseLayer("text",{...baseText(),name:"唱片歌名",titleRole:"song",text:P.audio?.name?.replace(/\.[^.]+$/,"")||"歌名",x:wide?73:50,y:wide?40:60,maxWidth:wide?44:86,size:wide?5.8:4.8,motion:"none",font:"Microsoft JhengHei",weight:"700",letter:3,stroke:.5,shadow:10});P.layers.push(disc,player,heading);selected=disc.id;selectedSub=-1;selection.clear();selection.add("l:"+disc.id);anchorKey="l:"+disc.id;updateProjectUI();tabTo("layer");revealSelectedTrack("l:"+disc.id);status("已加入三個獨立唱片版型圖層 · 封套／頻譜進度／歌名 · Ctrl+Z 一次復原")}
$("addRecordLayout").onclick=addRecordLayout;
$("addParticles").onclick=addParticles;
$("addViz").onclick=()=>layerAdd(baseLayer("visualizer",{name:"音樂頻譜",vizType:"bars",vizDesign:"studio",x:50,y:72,vizW:56,vizH:16,color:"#fff0ce",color2:"#c89750",opacity:92,sensitivity:1.1,barCount:48,glow:8,rpm:33.3,labelArt:true}));

// V1.2 workspace, recovery and transport modules. Project format stays version 1.
