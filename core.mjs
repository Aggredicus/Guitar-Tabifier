// SPDX-License-Identifier: GPL-3.0-only
function pitch(samples, rate) {
  const step=Math.max(1,Math.floor(rate/12000)), n=Math.floor(samples.length/step), sr=rate/step;
  const x=new Float64Array(n); let mean=0;
  for(let i=0;i<n;i++){for(let j=0;j<step;j++)x[i]+=samples[i*step+j]/step;mean+=x[i]/n;}
  let energy=0;for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]/n;}
  const rms=Math.sqrt(energy);if(rms<0.008)return null;
  const low=Math.max(2,Math.floor(sr/1350)),high=Math.min(Math.floor(sr/65),Math.floor(n/2)-1);
  if(high<=low)return null;
  const d=new Float64Array(high+1);let running=0;d[0]=1;
  for(let t=1;t<=high;t++){let v=0;for(let i=0;i<n-high;i++){const z=x[i]-x[i+t];v+=z*z;}running+=v;d[t]=running?v*t/running:1;}
  let lag=-1;for(let t=low;t<high;t++){if(d[t]<0.15){while(t<high&&d[t+1]<d[t])t++;lag=t;break;}}
  if(lag<0||d[lag]>0.15)return null;
  const a=d[lag-1],b=d[lag],c=d[Math.min(high,lag+1)],den=a-2*b+c;
  const correction=lag<high&&Math.abs(den)>1e-9?Math.max(-0.5,Math.min(0.5,0.5*(a-c)/den)):0;
  const hz=sr/(lag+correction), exact=69+12*Math.log2(hz/440), midi=Math.round(exact);
  if(midi<38||midi>88)return null;return {hz,midi,cents:Math.round((exact-midi)*100),confidence:1-b,rms};
}

function fingerings(midi,tuning=[40,45,50,55,59,64],last=null) {
  return tuning.map((open,i)=>({string:6-i,fret:midi-open})).filter(p=>p.fret>=0&&p.fret<=24).sort((a,b)=>(Math.abs(a.fret-(last?.fret??3))+.55*Math.abs(a.string-(last?.string??3))+.04*a.fret)-(Math.abs(b.fret-(last?.fret??3))+.55*Math.abs(b.string-(last?.string??3))+.04*b.fret));
}

function noteName(m){return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][m%12]+(Math.floor(m/12)-1);}

function tracker() {
 let pending=null,count=0,active=null,quiet=0;
 return {push(p,t){if(!p){quiet++;pending=null;count=0;if(quiet>=2)active=null;return null;}quiet=0;
 if(p.midi===pending)count++;else{pending=p.midi;count=1;}
 if(count>=2&&active!==pending){active=pending;return {...p,time:t};}return null;},reset(){pending=active=null;count=quiet=0;}};
}

function tone(midi,rate,variant=0){const f=440*2**((midi-69)/12),x=new Float32Array(Math.round(rate*.12));for(let i=0;i<x.length;i++){const a=2*Math.PI*f*i/rate;x[i]=.25*Math.sin(a)+(variant?.10*Math.sin(2*a)+.06*Math.sin(3*a):0);}return x;}

function selfTest(){let passed=0;const failures=[];for(const rate of [44100,48000])for(let m=40;m<=80;m++)for(let variant=0;variant<2;variant++){const p=pitch(tone(m,rate,variant),rate);if(p?.midi===m&&Math.abs(p.cents)<=15)passed++;else failures.push({rate,m,variant,p});}const checks=[pitch(new Float32Array(5760),48000)===null,fingerings(40)[0]?.string===6,fingerings(64).some(p=>p.string===1&&p.fret===0),fingerings(38,[38,45,50,55,59,64])[0]?.fret===0];const t=tracker(),p={midi:60};checks.push(!t.push(p,0),t.push(p,.1)?.midi===60,!t.push(p,.2),!t.push(null,.3),!t.push(null,.4),!t.push(p,.5),t.push(p,.6)?.midi===60);return {passed,total:164,checks:checks.filter(Boolean).length,checkTotal:checks.length,failures};}
export {pitch,fingerings,noteName,tracker,tone,selfTest};
