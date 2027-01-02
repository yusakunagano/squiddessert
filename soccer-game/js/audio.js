// Everything heard is synthesised: the crowd, the ball, the whistle.
let C=null,out,cr={},vol=.8;export const audio={on:false};
const noise=(s)=>{const b=C.createBuffer(1,C.sampleRate*s,C.sampleRate),d=b.getChannelData(0);let p=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;p=p*.97+w*.03;d[i]=w*.5+p*3}return b};
export function start(){try{begin()}catch(e){console.warn(e)}}
function begin(){if(C){C.resume();return}try{C=new(window.AudioContext||window.webkitAudioContext)()}catch{return}audio.on=true;const cmp=C.createDynamicsCompressor();cmp.threshold.value=-16;out=C.createGain();out.gain.value=vol;out.connect(cmp).connect(C.destination);const N=audio.N=noise(4);
  const layer=(f,q,g,rate=1)=>{const s=C.createBufferSource();s.buffer=N;s.loop=true;s.playbackRate.value=rate;const b=C.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=q;const a=C.createGain();a.gain.value=g;s.connect(b).connect(a).connect(out);s.start(0,Math.random()*3);return a.gain};
  cr.low=layer(320,.7,.10,.6);cr.mid=layer(700,.9,.07,.8);cr.high=layer(1500,1.1,.012);cr.roar=layer(950,.6,0,.9);cr.ooh=layer(480,2.2,0,.7);cr.wind=layer(420,.5,0,.5);
  // chanting: detuned voices on a vowel, with drums
  const v=C.createGain();v.gain.value=0;const f1=C.createBiquadFilter();f1.type='bandpass';f1.frequency.value=520;f1.Q.value=2.2;const f2=C.createBiquadFilter();f2.type='bandpass';f2.frequency.value=930;f2.Q.value=3;v.connect(f1).connect(out);v.connect(f2).connect(out);cr.osc=[];for(let i=0;i<9;i++){const o=C.createOscillator();o.type='sawtooth';o.detune.value=(i-4)*11+Math.random()*8;o.connect(v);o.start();cr.osc.push(o)}cr.choir=v.gain;chant()}
const NOTE=[[196,1],[196,.5],[220,.5],[247,1],[196,1],[165,1.5],[0,.5],[196,.5],[220,.5],[247,.5],[262,.5],[247,1],[220,1],[196,2],[0,3]];
// Japan's own call: "Nip-pon!" and three claps, over the big drum
let nation=false,hymn=null;
const clap=(t,g)=>{const at=t-C.currentTime;burst(1500,.9,g,.07,'bandpass',at);burst(2500,1.1,g*.6,.05,'bandpass',at+.012);burst(1100,.8,g*.7,.09,'bandpass',at+.024)};
function call(n){let t=C.currentTime+.15;const amp=.016+.020*(cr.ex||0),b=.40;for(let r=0;r<n;r++){for(const[at,f,l]of[[0,233,.42],[1,196,.85]]){cr.osc.forEach((o,i)=>{o.frequency.setTargetAtTime(f*(i%3===2?.5:i%3===1?1.5:1),t+at*b,.012);if(at)o.frequency.setTargetAtTime(f*.94*(i%3===2?.5:i%3===1?1.5:1),t+at*b+.2,.08)});cr.choir.setTargetAtTime(amp,t+at*b,.02);cr.choir.setTargetAtTime(0,t+at*b+l*b,.03)}drum(t,.10);drum(t+b,.10);for(const c of[2,2.5,3]){clap(t+c*b,.05+.05*(cr.ex||0));drum(t+c*b,.07)}t+=4*b}cr.choir.setTargetAtTime(0,t,.1);return t}
// Kimigayo (melody of 1880): [note, beats]
const D4=293.66,TN={d:0,c:-2,e:2,g:5,a:7,b:9,C:10,D:12};
const KIMI='d1 c1 d1 e1 g1 e1 d2 e1 g1 a1 g.5 a.5 D1 b1 a1 g1 e1 g1 a2 D1 C1 D2 e1 g1 a1 g1 e1.5 g.5 d2 a1 C1 D2 C1 D1 a1 g1 a1 g.5 e.5 d2'.split(' ').map(x=>[D4*2**(TN[x[0]]/12),+x.slice(1)]);
export const HYMN=44*60/84;
function chant(){if(!C)return;if(hymn){setTimeout(chant,1500);return}if(nation){const e=call(3+(Math.random()*3|0));setTimeout(chant,(e-C.currentTime+3+Math.random()*7)*1000);return}let t=C.currentTime+.2;const amp=.010+.012*(cr.ex||0),b=.46;for(let r=0;r<2;r++)for(const[f,l]of NOTE){if(f)cr.osc.forEach((o,i)=>o.frequency.setTargetAtTime(f*(i%3===2?.5:1),t,.03));cr.choir.setTargetAtTime(f?amp:0,t,.06);cr.choir.setTargetAtTime(f?amp*.5:0,t+l*b*.8,.05);for(let k=0;k<l;k++)drum(t+k*b,.05);t+=l*b}cr.choir.setTargetAtTime(0,t,.1);setTimeout(chant,(t-C.currentTime+4+Math.random()*9)*1000)}
function drum(t,g){const o=C.createOscillator(),a=C.createGain();o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(55,t+.12);a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0001,t+.28);o.connect(a).connect(out);o.start(t);o.stop(t+.3)}
const burst=(f,q,g,d,type='bandpass',t0=0)=>{if(!C)return;const t=C.currentTime+t0,s=C.createBufferSource();s.buffer=audio.N;const b=C.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const a=C.createGain();a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b).connect(a).connect(out);s.start(t,Math.random()*3);s.stop(t+d)};
const near=d=>1/(1+d*d*.006);
export const sfx={
  nation(v){nation=v},cheer(){if(C&&nation&&!hymn)call(4)},
  /** a brass band and the whole ground singing; stop() ends it, time() is how far it is */
  hymn(){if(!C)return null;const m=C.createGain();m.gain.value=.9;const lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1500;m.connect(lp).connect(out);const t0=C.currentTime+.6,b=60/84,os=[];let t=t0;
    for(const[oct,type,g,det]of[[1,'sawtooth',.045,-5],[1,'sawtooth',.045,6],[.5,'sawtooth',.05,0],[.5,'triangle',.09,3],[2,'triangle',.018,0]]){const o=C.createOscillator(),a=C.createGain();o.type=type;o.detune.value=det;a.gain.value=0;o.connect(a).connect(m);t=t0;for(const[f,l]of KIMI){const e=t+l*b;o.frequency.setValueAtTime(f*oct,t);a.gain.setTargetAtTime(g,t,.035);a.gain.setTargetAtTime(g*.72,t+.18,.2);a.gain.setTargetAtTime(g*.12,e-.07,.025);t=e}a.gain.setTargetAtTime(0,t,.25);o.start(t0);o.stop(t+2);os.push(o)}
    cr.choir.cancelScheduledValues(C.currentTime);t=t0;for(const[f,l]of KIMI){cr.osc.forEach((o,i)=>o.frequency.setTargetAtTime(f*(i%2?.5:1),t,.03));cr.choir.setTargetAtTime(.022,t,.06);cr.choir.setTargetAtTime(.010,t+l*b-.08,.04);t+=l*b}cr.choir.setTargetAtTime(0,t,.2);
    const h=hymn={time:()=>C.currentTime-t0,stop(){if(hymn!==h)return;hymn=null;const n=C.currentTime;m.gain.setTargetAtTime(0,n,.12);os.forEach(o=>{try{o.stop(n+1)}catch{}});cr.choir.cancelScheduledValues(n);cr.choir.setTargetAtTime(0,n,.1);cr.osc.forEach(o=>o.frequency.cancelScheduledValues(n))}};return h},
  volume(v){vol=v;if(out)out.gain.value=v},pause(p){if(C)p?C.suspend():C.resume()},
  crowd(ex,sp=0){if(!C)return;cr.ex=ex;const t=C.currentTime;cr.low.setTargetAtTime(.09+.07*ex,t,.5);cr.mid.setTargetAtTime(.055+.12*ex,t,.4);cr.high.setTargetAtTime(.008+.035*ex,t,.4);cr.wind.setTargetAtTime(Math.max(0,sp-3)*.010,t,.15)},
  roar(k=1){if(!C)return;const t=C.currentTime;cr.roar.cancelScheduledValues(t);cr.roar.setTargetAtTime(.55*k,t,.12);cr.roar.setTargetAtTime(.22*k,t+1.8,1);cr.roar.setTargetAtTime(0,t+5,1.8)},
  ooh(k=1){if(!C)return;const t=C.currentTime;cr.ooh.cancelScheduledValues(t);cr.ooh.setTargetAtTime(.5*k,t,.10);cr.ooh.setTargetAtTime(0,t+.65,.35)},
  kick(sp,d){if(!C)return;const g=near(d)*Math.min(1,.25+sp/30),t=C.currentTime,o=C.createOscillator(),a=C.createGain();o.frequency.setValueAtTime(150+sp*3,t);o.frequency.exponentialRampToValueAtTime(58,t+.09);a.gain.setValueAtTime(.8*g,t);a.gain.exponentialRampToValueAtTime(.0001,t+.16);o.connect(a).connect(out);o.start(t);o.stop(t+.18);burst(1900,.8,.35*g,.05);burst(500,1,.4*g,.07)},
  tap(v,d){burst(260+v*14,1,Math.min(.24,.05+v*.016)*near(d),.055)},touch(d){burst(420,1.2,.22*near(d),.05)},bounce(v,d){burst(260,1,Math.min(.4,v*.05)*near(d),.09)},
  net(d){for(let i=0;i<3;i++)burst(2600-i*500,.7,.35*near(d*.5),.30,'bandpass',i*.05)},
  post(d){if(!C)return;const t=C.currentTime;[410,1130,1890,2760].forEach((f,i)=>{const o=C.createOscillator(),a=C.createGain();o.frequency.value=f;a.gain.setValueAtTime(.24*near(d*.5)/(i+1),t);a.gain.exponentialRampToValueAtTime(.0001,t+.9/(i*.5+1));o.connect(a).connect(out);o.start(t);o.stop(t+1)})},
  whistle(k='short'){if(!C)return;const seq=k==='short'?[[0,.28]]:k==='half'?[[0,.35],[.5,.9]]:k==='full'?[[0,.35],[.5,.35],[1,1.2]]:[[0,.55]];for(const[t0,l]of seq){const t=C.currentTime+t0,a=C.createGain(),tr=C.createOscillator(),tg=C.createGain();a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(.10,t+.02);a.gain.setValueAtTime(.10,t+l-.04);a.gain.linearRampToValueAtTime(0,t+l);tr.frequency.value=34;tg.gain.value=110;tr.connect(tg);for(const f of[2750,2930]){const o=C.createOscillator();o.frequency.value=f;tg.connect(o.frequency);o.connect(a);o.start(t);o.stop(t+l)}a.connect(out);tr.start(t);tr.stop(t+l)}},
  step(sp){burst(900,.6,.035+sp*.006,.05);burst(180,1,.05+sp*.008,.06)},breath(k){burst(1300,.7,.035*k,.28)},slide(d){burst(1100,.5,.4*near(d),.6)},thud(d){burst(140,1,.7*near(d),.16);burst(700,.6,.2*near(d),.08)},ui(){burst(2200,3,.1,.03)}};

// a sound that fails must never stop the picture
for(const k in sfx){const f=sfx[k];sfx[k]=function(...a){try{return f.apply(sfx,a)}catch{return null}}}
