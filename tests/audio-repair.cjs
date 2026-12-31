// Synthetic DSP regression. No user songs or proprietary fixtures.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('Celestial_Studio.html','utf8');
const repair=vm.runInNewContext('('+html.slice(html.indexOf('function repairPCM('),html.indexOf('const REPAIR_MODE='))+')');
const rate=48000,L=rate*2;
const x=[new Float32Array(L),new Float32Array(L)];
for(let i=0;i<L;i++){let t=i/rate,voice=(t>.5&&t<1.5?.2:.01)*Math.sin(2*Math.PI*440*t),hiss=(t>.5&&t<1.5?.19:.005)*Math.sin(2*Math.PI*9000*t),side=.07*Math.sin(2*Math.PI*9000*t);x[0][i]=voice+hiss+side;x[1][i]=voice+hiss-side}
const orig=x.map(c=>c.slice()),progress=[];
let y=repair(x,rate,p=>progress.push(p));
assert.equal(y.length,2);assert.equal(y[0].length,L);assert.deepEqual(x,orig);assert.equal(progress.at(-1),1);assert(progress.every((p,i)=>!i||p>=progress[i-1]));
function magnitude(a,b,f,side=false){let v=0,q=0;for(let i=rate*.7;i<rate*1.3;i++){let z=(a[i]+(side?-1:1)*b[i])/2;v+=z*Math.cos(2*Math.PI*f*i/rate);q+=z*Math.sin(2*Math.PI*f*i/rate)}return Math.hypot(v,q)}
let db=(a,b)=>20*Math.log10(a/b);
let low=db(magnitude(...y,440),magnitude(...x,440)),high=db(magnitude(...y,9000),magnitude(...x,9000)),stereo=db(magnitude(...y,9000,true),magnitude(...x,9000,true));
console.log({low,high,stereo});
assert(Math.abs(low)<.15);assert(high<-3&&high>-8);assert(stereo>-.9&&stereo<0);assert(y.every(c=>c.every(Number.isFinite)));
let mono=repair([x[0]],rate);assert.equal(mono[0].length,L);
let silent=repair([new Float32Array(16000)],16000);assert(silent[0].every(v=>v===0));
assert.throws(()=>repair([new Float32Array(1),new Float32Array(1),new Float32Array(1)],rate));
console.log('PASS: one-click repair preserves source, samples, low band and stereo; center hiss reduced, mono/silence supported');
