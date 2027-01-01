import * as T from '../lib/three.module.min.js';
import {VIEW,Man,makeLook,lookOf,CLIPS,WET,SKIN} from './people.js';
import * as S from './stadium.js';
import {makePost} from './post.js';
import {Match,PX,PZ,GW,GH,adiff} from './match.js';
import {FORMS,STYLES,PRESS,MIND} from './tactics.js';
import {FEINTS,ACRO} from './skills.js';
import {TEAMS,LEAGUES} from './teams.js';
import {sfx,HYMN,start as audioStart} from './audio.js';
import {paintFlag} from './nations.js';
import {FAR} from './glsl.js';
const $=i=>document.getElementById(i),cl=(x,a,b)=>x<a?a:x>b?b:x,hy=Math.hypot,V=(x,y,z)=>new T.Vector3(x,y,z),mix=(a,b,t)=>a+(b-a)*t;
const Q=new URLSearchParams(location.search),touch=matchMedia('(pointer:coarse)').matches||Q.has('touch');if(touch)document.body.classList.add('t');
const store={get(k,d){try{return JSON.parse(localStorage.getItem('pitch.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('pitch.'+k,JSON.stringify(v))}catch{}}};
const set=Object.assign({a:0,b:1,mode:'match',view:'back',role:9,len:120,sky:'night',level:1,form:'auto',style:'auto',press:'auto',q:touch?'mid':'high',off:1,sens:1,vol:.8,assist:touch},store.get('set',{}));
const crashed=touch&&store.get('boot',0);
if(set.qv!==2){set.qv=2;set.q=touch?'mid':'high'} // a picture quality saved by an older version meant something else
if(crashed)set.q='low'; // the last start never got as far as a moving picture
const QUAL={high:{ao:1,grass:34000,grassR:6,crowd:1,shadow:2048,shadows:4,shadowR:26,msaa:4,pr:2},mid:{grass:20000,grassR:5,crowd:1,shadow:2048,shadows:2,shadowR:22,msaa:4,pr:2},low:{grass:8000,grassR:3.8,crowd:1,shadow:1024,shadows:1,shadowR:16,msaa:4,pr:1.5,low:true}};

// ---------- renderer
const r=new T.WebGLRenderer({canvas:$('gl'),antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:Q.has('shot')});r.debug.checkShaderErrors=Q.has('shot');r.toneMapping=T.NoToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
const cam=new T.PerspectiveCamera(66,1,.06,900);let W=null,post=null,scale=cl(store.get('gs',{})[set.q]??1,.5,1);
function resize(){const w=innerWidth,h=innerHeight,q=QUAL[set.q];r.setPixelRatio(Math.min(devicePixelRatio,q.pr)*scale);r.setSize(w,h,false);const d=r.getDrawingBufferSize(new T.Vector2());post&&post.size(d.x,d.y);cam.aspect=w/h;cam.updateProjectionMatrix()}
addEventListener('resize',resize);
const tick=()=>new Promise(f=>setTimeout(f,20)),bar=x=>{$('load').querySelector('u').style.width=x+'%'};

// ---------- a world: stadium, two teams, officials, a match
let queue=Promise.resolve();const build=()=>{alive=0;if(touch)store.set('boot',1);const p=queue=queue.catch(()=>{}).then(build_);p.catch(trouble);return p};
// says what is wrong instead of standing still; a tap starts again, on a phone with the lightest picture
function trouble(e){const l=$('load');l.hidden=false;l.querySelector('b').textContent='読み込みに失敗しました。画面をタップすると、軽い画質でやり直します';let s=l.querySelector('small');if(!s){s=document.createElement('small');s.style.cssText='opacity:.7;max-width:300px;word-break:break-all';l.append(s)}s.textContent=String(e&&e.message||e).slice(0,140);l.onclick=()=>location.reload()}
$('gl').addEventListener('webglcontextlost',e=>{e.preventDefault();trouble('グラフィックの処理が中断されました')}); // one after the other, also when somebody kicks off while the first one is still loading
async function build_(){$('load').hidden=false;bar(8);await tick();if(W){W.scene.traverse(o=>{if(o.geometry&&!o.isSkinnedMesh)o.geometry.dispose();if(o.isLight&&o.shadow)o.shadow.dispose();for(const m of[o.material].flat())for(const k of['map','emissiveMap']){const t=m&&m[k];if(t&&t.isCanvasTexture){t.dispose();if(t.image)t.image.width=t.image.height=0}}});for(const x of W.scene.userData.free||[])x.dispose();W.men.forEach(m=>m.dispose());W=null;r.renderLists.dispose()}
  const q=QUAL[set.q];if(!post||post.q!==set.q){post=makePost(r,q);post.q=set.q}
  if(document.fonts){try{await Promise.race([Promise.all([document.fonts.load('800 40px "Saira Condensed"','AB12'),document.fonts.ready]),new Promise(f=>setTimeout(f,1500))])}catch{}}
  const scene=new T.Scene(),sky=S.buildSky(scene,r,set.sky,q);WET.value=sky.S.rain?1:0;SKIN.value=sky.S.lamps?1:.80;bar(20);await tick();
  const pitch=S.buildPitch(scene,q,WET,sky.S),goals=S.buildGoals(scene);bar(34);await tick();
  const H=squadOf(TEAMS[set.a]),A=TEAMS[set.b];let ak=A.kit;sfx.nation(H.id==='jpn');const dist=(a,b)=>{const x=new T.Color(a),y=new T.Color(b);return hy(x.r-y.r,x.g-y.g,x.b-y.b)};
  if(dist(H.kit.a,ak.a)<.55&&A.kit2&&dist(H.kit.a,A.kit2.a)>=.55)ak=A.kit2;
  if(dist(H.kit.a,ak.a)<.55){const c=dist(H.kit.a,0xf4f4f4)>.8?0xf4f4f4:0x15181e;ak={...ak,a:c,s:c,k:c,p:'plain',b:A.kit.b,n:c===0xf4f4f4?0x15181e:0xf4f4f4,no:c}}
  const st=S.buildStands(scene,r,{...H},{...A,kit:ak},q,sky.env);st.crowd.uL.value=sky.S.crowd;{const s=V(...sky.S.sun).normalize(),f=scene.fog.color;st.crowd.uSun.value.set(s.x,s.y,s.z,sky.S.lamps?0:1);st.crowd.uF.value.set(f.r,f.g,f.b,sky.S.fog);st.uB.value=sky.S.lamps?1.35:1.1}if(!sky.S.lamps){st.strip.color.setRGB(.5,.52,.55);st.glow.forEach(g=>g.visible=false)}bar(62);await tick();
  const m=new Match({home:H,away:A,my:0,role:set.role,halfLen:set.len,level:set.level,offside:!!set.off,mode:set.mode,wet:sky.S.rain?1:0,first:0,plans:[myPlan(),{}]});
  let sd=97;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;const men=[];const gk=(t,k)=>({...k,a:t.gk,b:t.gk,s:t.gk,k:t.gk,s2:0xffffff,k2:0xffffff,p:'plain',n:0xffffff,no:0x101010});
  const mk=(p,rn=rnd)=>{const t=m.T[p.t],k=p.t?ak:H.kit,L=makeLook(rn,p.d.tone);if(p.gk)L.size=1.04;lookOf(p.d,L);L.cap=t.P.some(x=>x.cap)?p.d.cap:p.i===5;if(!p.gk)L.tape=p.d.num%7===3?1:p.d.num%11===8?2:0;const man=new Man(scene,L,{big:p===m.user||!!H.nat&&!p.t});man.dress(p.gk?gk(t,k):k,String(p.d.num),p.d.l,p.gk);r.initTexture(man.u.tKit.value);man.p=p;man.aid=0;return man};
  for(const p of m.P){men.push(mk(p));if(p.i===5){bar(70+p.t*14);await tick()}}
  const ref={a:0x18e0b0,b:0x101010,n:0x101010,no:0x18e0b0,s:0x101010,k:0x101010,p:'plain',sp:'',c1:0x101010,c2:0xffffff,mono:'R'};for(let i=0;i<3;i++){const x=new Man(scene,makeLook(rnd));x.dress(ref,'','');x.official=i;x.pos.set(i?(i-1.5)*50:-8,0,i?(i===1?-1:1)*(PZ+1.2):8);x.vx=x.vz=0;men.push(x)}
  const ball=S.makeBall(scene);W={mk,scene,sky,pitch,goals,st,m,men,ball,H,A,ak,ex:.2,exA:.15,rep:null,rec:[],rt:0};men.find(x=>x.p===m.user).setSelf(true);post.U.e.value=sky.S.expo;resize();
  $('na').textContent=H.s;$('nb').textContent=A.s;$('ca').style.background=hex(H.kit.a);$('cb').style.background=hex(ak.a);screenDraw();bar(94);await tick();place(true);cam.position.set(-30,14,38);cam.lookAt(0,0,0);// the shaders are made for the target the picture is drawn into, side by side where the browser can do that
  r.setRenderTarget(post.rt);const rd=r.compileAsync(scene,cam);r.setRenderTarget(null);await Promise.race([rd,new Promise(f=>setTimeout(f,9000))]);bar(100);await tick();$('load').hidden=true}
const hex=c=>'#'+new T.Color(c).getHexString();
function screenDraw(){const g=W.st.screen.getContext('2d'),m=W.m;g.fillStyle='#04070c';g.fillRect(0,0,1024,512);g.fillStyle=hex(W.H.kit.a);g.fillRect(40,70,300,24);g.fillStyle=hex(W.ak.a);g.fillRect(684,70,300,24);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='900 120px "Saira Condensed",Arial';g.fillText(W.H.s,190,180);g.fillText(W.A.s,834,180);g.font='900 210px "Saira Condensed",Arial';g.fillText((m.mode==='pk'?m.pk.s.map(a=>a.filter(Boolean).length):m.score).join(' - '),512,330);g.font='800 80px "Saira Condensed",Arial';g.fillStyle='#d8f03c';g.fillText(m.mode==='pk'?'PK':Math.floor(m.minute())+"'",512,90);W.st.screenT.needsUpdate=true}

// ---------- input
const K={},inp={yaw:0,pitch:-.06,cy:0,cp:0,charge:null,fx:0,fz:0,last:0,tsp:false};let playing=false,paused=false,mode='menu',T0=0;
const look=(dx,dy)=>{const k=.0021*set.sens;inp.yaw-=dx*k;inp.pitch=cl(inp.pitch-dy*k,-1.35,1.0);inp.last=T0};
const cv=$('gl');const lock=()=>{if(touch||document.pointerLockElement)return;try{const p=cv.requestPointerLock();p&&p.catch&&p.catch(()=>{})}catch{}};
addEventListener('mousemove',e=>{if(playing&&!paused&&!touch)look(e.movementX||0,e.movementY||0)});
cv.addEventListener('mousedown',e=>{if(!playing||paused||touch)return;if(W.rep||W.intro){skipRep();return}lock();if(e.button===0)press('shoot');if(e.button===2)press('pass');if(e.button===1){e.preventDefault();press('two')}});
addEventListener('mouseup',e=>{if(!playing)return;if(e.button===0)release('shoot');if(e.button===2)release('pass')});addEventListener('contextmenu',e=>{if(playing)e.preventDefault()});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&playing&&!paused&&!touch&&!W.rep&&!W.intro&&mode==='play'&&W.locked){pause(true)}W&&(W.locked=!!document.pointerLockElement)});
const KEY={KeyE:'pass',KeyQ:'lob',Space:'act',KeyR:'call',Tab:'sw',KeyJ:'shoot',KeyK:'pass',KeyL:'lob',KeyF:'two',Digit1:'m0',Digit2:'m1',Digit3:'m2',Digit4:'press',Digit5:'form'};
addEventListener('keydown',e=>{if(!playing)return;if(e.code==='Escape'||e.code==='KeyP'){pause(!paused);e.preventDefault();return}if(paused)return;if(/^(Space|Tab|Arrow)/.test(e.code))e.preventDefault();if(e.repeat)return;K[e.code]=1;if(W.rep||W.intro){if(e.code==='Space'||e.code==='Enter')skipRep();return}const a=KEY[e.code];if(a)press(a)});
addEventListener('keyup',e=>{K[e.code]=0;const a=KEY[e.code];if(a&&playing)release(a)});addEventListener('blur',()=>{for(const k in K)K[k]=0;inp.act=null;inp.charge=null});
function press(a){const m=W.m;if(paused||W.intro)return;readMove();if(m.mode==='pk'&&!m.pk.me){if(a==='shoot'||a==='act')dive();return}
  if(a==='act'&&m.ctl()!==m.user)return;if(a==='pass'&&!inp.charge&&m.mode!=='pk'&&m.askReturn()){inp.buf=null;return}
  if(a==='shoot'||a==='pass'||a==='lob')inp.charge={a,t:0};else if(a==='act'){if(inp.charge&&inp.charge.a==='shoot'&&m.ball.owner===m.user){inp.charge=null;inp.buf=null;m.feint(m.user,'fake',side()||(Math.random()<.5?1:-1))}else if(m.ball.owner===m.user)m.userTackle();else inp.act=0}else if(a==='two'){inp.buf={a:'pass',pow:.2,t:.5,o:{two:true}};tryBuf(0)}else if(/^m\d$/.test(a))plan_({mind:+a[1]});else if(a==='press'||a==='form')cycle(a);else if(a==='call'){m.call=3;if(m.ball.owner!==m.user&&m.ball.lastT===0)say(['こっち！','くれ！','フリーだ！'][Math.random()*3|0],1)}else if(a==='sw')m.switchNear()}
function release(a){if(a==='act'&&inp.act!=null){const t=inp.act;inp.act=null;if(t<.2&&W.m.ball.owner!==W.m.user)W.m.userTackle();return}const c=inp.charge;if(!c||c.a!==a)return;inp.charge=null;const pow=cl(c.t/.85,0,1);inp.buf={a,pow:a==='shoot'?Math.max(.12,pow):pow,t:.55,o:a==='shoot'?{curl:-side(),chip:back()&&W.m.ball.owner===W.m.user}:{}};tryBuf(0)}
/** an overhead or flying strike by himself: the world holds its breath until he hits it */
function drama(){const A=W.m.user.acro;if(A&&/bike|side|dive/.test(A.n)){if(!W.acS){W.acS=1;slow(Math.min(1.1,A.T/.36+.22),.36)}}else W.acS=0}
// which way he is pushing: 1 right, -1 left. Held while the shot is released it bends the ball
const lr=()=>touch?inp.fx:(K.KeyD?1:0)-(K.KeyA?1:0),side=()=>Math.abs(lr())>.55?Math.sign(lr()):0,back=()=>touch?inp.fz<-.5:!!K.KeyS;
function tryBuf(dt){const b=inp.buf;if(!b)return;b.t-=dt;b.o.fresh=b.t>.47;if(W.m.userKick(b.a,b.pow,b.o)||b.t<0)inp.buf=null}
const myPlan=()=>{const o={fixed:1};for(const k of['form','style','press'])if(set[k]!=='auto')o[k]=set[k];return o};
function plan_(o){const m=W.m;if(m.mode==='pk')return;m.setPlan(0,o);tacPanel();const c=m.tac[0];sfx.ui();say(o.mind!==undefined?MIND[c.mind].n:o.form?`並び ${c.form}`:o.press?PRESS[c.press].n:STYLES[c.style].n,1.8)}
function cycle(k){const L=Object.keys(k==='form'?FORMS:PRESS),c=W.m.tac[0];plan_({[k]:L[(L.indexOf(c[k])+1)%L.length]})}
function tacPanel(){const c=W.m.tac[0],R=[['mind','攻め守り',MIND.map((x,i)=>[i,x.n])],['form','並び',Object.keys(FORMS).map(f=>[f,f])],['style','攻めかた',Object.entries(STYLES).map(([k,x])=>[k,x.n])],['press','守りかた',Object.entries(PRESS).map(([k,x])=>[k,x.n])]];$('tac').hidden=W.m.mode==='pk';$('tac').innerHTML=R.map(([k,l,o])=>`<div class="row"><span>${l}</span><div class="seg">${o.map(([v,n])=>`<button data-k="${k}" data-v="${v}" aria-pressed="${c[k]===v}">${n}</button>`).join('')}</div></div>`).join('');$('tac').onclick=e=>{const x=e.target.closest('button');if(x)plan_({[x.dataset.k]:x.dataset.k==='mind'?+x.dataset.v:x.dataset.v})}}
function dive(){const m=W.m,g=m.pk.g,s=Math.sin(inp.yaw),c=Math.cos(inp.yaw);const b=m.ball,near=Math.max(.8,Math.abs(PX-11-g.x));const k=near/Math.max(.2,-s);m.userDive(cl(g.z+c*k*.62,-3.9,3.9),cl(1.65+Math.tan(inp.pitch)*k*.62,.2,2.6))}
// touch
if(touch){$('keys').dataset.t=1;let sid=null,lid=null,lx=0,ly=0;const sk=$('stick');const mv=t=>{const b=sk.getBoundingClientRect(),dx=t.clientX-b.left-b.width/2,dy=t.clientY-b.top-b.height/2,l=hy(dx,dy)||1,R=b.width*.40,k=Math.min(1,l/R);inp.fx=dx/l*k;inp.fz=-dy/l*k;inp.tsp=l>R*1.25&&inp.fz>.3;sk.firstElementChild.style.transform=`translate(${dx/l*k*R}px,${dy/l*k*R}px)`;sk.style.borderColor=inp.tsp?'#d8f03c':''};
  cv.addEventListener('touchstart',e=>{e.preventDefault();if(!playing||paused)return;if(W.rep||W.intro){skipRep();return}for(const t of e.changedTouches){if(t.clientX<innerWidth*.42&&sid===null){sid=t.identifier;mv(t)}else if(lid===null){lid=t.identifier;lx=t.clientX;ly=t.clientY}}},{passive:false});
  cv.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){if(t.identifier===sid)mv(t);else if(t.identifier===lid){look((t.clientX-lx)*2.4,(t.clientY-ly)*2.0);lx=t.clientX;ly=t.clientY}}},{passive:false});
  const end=e=>{for(const t of e.changedTouches){if(t.identifier===sid){sid=null;inp.fx=inp.fz=0;inp.tsp=false;sk.firstElementChild.style.transform='';sk.style.borderColor=''}if(t.identifier===lid)lid=null}};cv.addEventListener('touchend',end);cv.addEventListener('touchcancel',end);
  document.querySelectorAll('#touch button').forEach(b=>{let x=0,y=0,far=0;b.addEventListener('touchstart',e=>{e.preventDefault();b.classList.add('on');const t=e.changedTouches[0];x=t.clientX;y=t.clientY;far=0;press(b.dataset.a)},{passive:false});b.addEventListener('touchmove',e=>{e.preventDefault();const t=e.changedTouches[0];if(!far){if(hy(t.clientX-x,t.clientY-y)<14)return;far=1;x=t.clientX;y=t.clientY}look((t.clientX-x)*2.0,(t.clientY-y)*1.8);x=t.clientX;y=t.clientY},{passive:false});b.addEventListener('touchend',e=>{e.preventDefault();b.classList.remove('on');release(b.dataset.a)},{passive:false});b.addEventListener('touchcancel',()=>{b.classList.remove('on');inp.act=null;inp.charge=null})})}

// ---------- words
let capT=0,bigT=0;function say(t,s=2.6){$('cap').textContent=t;$('cap').classList.add('on');capT=s}
function big(t,sub='',s=2.4){const b=$('big');b.textContent=t;if(sub){const q=document.createElement('small');q.textContent=sub;b.append(q)}b.classList.add('on');bigT=s}
const tip=t=>{if($('tip').textContent!==t)$('tip').textContent=t};
const nm=p=>p.d.n,one=a=>a[Math.random()*a.length|0];
function events(){const m=W.m,u=m.user,b=m.ball,d=hy(b.x-cam.position.x,b.z-cam.position.z);for(const e of m.ev){switch(e.n){
  case'kick':sfx.kick(e.sp,d);if(e.p===u&&e.shot){inp.shake=.55+.3*(e.pow||.4);W.punch=1;if(m.state==='play'&&hy(m.goalX(0)-b.x,b.z)<32)slow(.34,.34)}if(e.shot&&(e.p===u||e.sp>21))burst(b,cl((e.sp-14)/16,0,1),e.p===u?[1,.95,.55]:[.8,.9,1]);if(e.shot&&m.mode!=='pk'){W.ex=Math.max(W.ex,.55);say(e.p===u?e.sty==='heel'?'ヒールキック！':e.sty==='curl'?'巻いてきた！':one(['自分で打った！','シュート！']):`${nm(e.p)}、シュート！`,1.6)}break;
  case'cut':{const q=hy(e.p.x-cam.position.x,e.p.z-cam.position.z);if(q<22){sfx.slide(q*3.5);if(W.fx&&W.fx.life<=.3&&(e.p===u||q<12))torn(e.p.x+e.p.vx*.06,e.p.z+e.p.vz*.06,e.p.vx,e.p.vz,.25,12)}break}
  case'head':sfx.touch(d);if(e.p===u)inp.shake=.4;break;case'trap':sfx.touch(d);if(e.p===u&&e.from&&e.from.t===0&&e.from!==u)say(`${nm(e.from)}からボールが来た`,1.6);else if(!e.p.gk&&Math.random()<.16)say(one([`${nm(e.p)}がボールを持つ`,`${nm(e.p)}、前を向いた`,`${nm(e.p)}へつなぐ`]),1.8);break;
  case'bounce':sfx.bounce(e.v,d);break;case'net':sfx.net(d);W.goals.hit(e.s,e.x,e.y,e.z,e.sp);break;case'post':sfx.post(d);sfx.ooh();say('ポスト！',1.6);W.ex=.8;break;
  case'tackle':sfx.thud(d);if(e.p===u)say('ボールを奪った！',1.6);else if(e.o===u){say(`${nm(e.p)}に奪われた`,1.6);inp.shake=.5}else if(Math.random()<.4)say(`${nm(e.p)}が奪う`,1.5);break;
  case'slide':sfx.slide(hy(e.p.x-cam.position.x,e.p.z-cam.position.z));break;case'block':sfx.thud(d);if(e.p!==u)say(`${nm(e.p)}がブロック`,1.4);break;
  case'dive':sfx.ooh(.35);break;case'save':sfx.thud(d);sfx.ooh();W.ex=.75;if(m.mode!=='pk')say(e.hold?`${nm(e.p)}ががっちりキャッチ`:`${nm(e.p)}がはじいた！`,2);break;
  case'miss':sfx.ooh();say(e.y>GH?'枠の上！':'わずかに外れた',2);break;
  case'foul':sfx.whistle();W.ex=.5;say(e.pen?'ペナルティーキック！':`${nm(e.p)}のファウル${e.card?'、イエローカード':''}`,2.6);if(e.pen)big('PK');if(e.card){W.card=2.4}break;
  case'offside':sfx.whistle();say(`${nm(e.p)}、オフサイド`,2.4);break;
  case'dead':if(e.type==='corner')say(`${m.T[e.t].n}のコーナーキック`,2.2);else if(e.type==='throw')say(`${m.T[e.t].n}のスローイン`,1.6);else if(e.type==='goalkick')say('ゴールキック',1.4);break;
  case'setup':if(e.user){fade();aimAtGoal()}break;
  case'whistle':sfx.whistle(e.k);if(e.k==='half'){big('前半終了',`${m.score.join(' - ')}`,3);W.after=3.2;W.next=()=>{m.second();fade()}}if(e.k==='full'){W.after=2.2;W.next=result;big('試合終了','',2.4)}break;
  case'reset':snapYaw();break;case'switch':W.men.forEach(x=>{if(x.p)x.setSelf(x.p===e.p)});if(VIEW.tv)break;W.sw=.28;W.from=eye.clone();{const a=Math.atan2(b.x-e.p.x,b.z-e.p.z);inp.yaw=a;inp.pitch=-.08}break;
  case'goal':{const mine=e.t===0;sfx.whistle('long');sfx.roar(mine?1:.5);W.ex=mine?1.2:.1;W.exA=mine?.05:1.2;big('GOAL',`${e.own?'オウンゴール ':''}${nm(e.p)}　${e.min}分${e.as?`　アシスト ${nm(e.as)}`:''}`,3);say(e.p===u&&!e.own?'決めた！ 自分のゴール！':mine?`${m.T[0].n}、ゴール！`:`${m.T[1].n}に決められた`,3);screenDraw();if(mine)sfx.cheer();W.after=3.4;W.next=()=>{const go=()=>{W.exA=.2;fade();m.kickoff(1-e.t)};replay(go)};break}
  case'mood':if(e.p===me()&&e.why)moodPop(e);break;
  case'sub':{const i=W.men.findIndex(x=>x.p===e.p);W.men[i].dispose();let q=e.d.num*7919+13;const x=W.mk(e.p,()=>(q=q*16807%2147483647)/2147483647);W.men[i]=x;x.L=-1;x.setSelf(e.p===m.user);x.setLod(0);if(!e.free)say(`${m.T[e.t].n}、選手交代。${e.old.n}に代わって${e.d.n}`,3.2);break}
  case'pkset':fade();snapYaw();if(e.me){say('自分のキック。狙って蹴る',2.4)}else say('自分がキーパー。コースを読む',2.4);W.men.forEach(x=>{if(x.p)x.setSelf(x.p===(e.me?m.user:m.pk.g))});pkbar();break;
  case'pkres':{const good=e.me===e.ok;big(e.ok?'GOAL':e.me?'失敗':'止めた！','',1.9);e.ok?sfx.roar(e.me?.9:.4):sfx.ooh(1);if(good)sfx.roar(.8);W.ex=good?1.1:.2;pkbar();screenDraw();break}
  case'pkover':W.after=1.4;W.next=result;break;case'feint':sfx.touch(d);if(e.p===u){say(`${FEINTS[e.k].n}`,1.2);W.beat=0;const g=$('b4');g.classList.remove('go');void g.offsetWidth;g.classList.add('go')}else if(e.k!=='push'&&d<30)say(`${nm(e.p)}、${FEINTS[e.k].n}`,1.3);break;
  case'beat':if(e.p===u){if(!W.beat)slow(.30,.45),W.punch=.6;W.ex=Math.max(W.ex,.6);if(!W.beat++)say(`${FEINTS[e.k].n}で${nm(e.q)}をかわした！`,1.8);sfx.ooh(.4)}else if(e.q===u)say(`${nm(e.p)}にかわされた`,1.5);break;
  case'onetwo':if(e.p===u)say(`${nm(e.m)}とワンツー。前へ走れ！`,1.8);break;case'return':if(e.to===u){say(`${nm(e.p)}から戻ってくる！`,1.6)}else if(d<40)say(`${nm(e.p)}と${nm(e.to)}のワンツー`,1.6);break;
  case'acro':if(e.p===u&&/side|bike|dive/.test(e.k)){W.punch=1;inp.shake=.9}if(e.shot){const w=ACRO[e.k];say(e.p===u?`${w}！`:`${nm(e.p)}、${w}！`,2);if(/side|bike|dive/.test(e.k)){W.ex=1;sfx.ooh(.8)}}break;case'whiff':if(e.p===u)say('空振り！',1.4);break;
  case'bench':if(e.t===1&&m.mode!=='pk')say(`${m.T[1].n}は${e.mind===2?'攻めに出てきた':e.mind===0?'守りを固めてきた':'いつもの形に戻した'}`,2.4);break;case'throw':sfx.touch(d);break}}m.ev.length=0;if(m.inp.yawSet!==undefined){inp.yaw=m.inp.yawSet;inp.pitch=-.05;delete m.inp.yawSet}}
function pkbar(){const m=W.m;$('pkbar').hidden=m.mode!=='pk';if(m.mode!=='pk')return;$('pkbar').innerHTML=[0,1].map(i=>`<div><b></b>${Array.from({length:Math.max(5,m.pk.s[0].length,m.pk.s[1].length)},(_,k)=>`<u class="${m.pk.s[i][k]===undefined?'':m.pk.s[i][k]?'o':'x'}"></u>`).join('')}</div>`).join('');$('pkbar').querySelectorAll('b').forEach((x,i)=>x.textContent=m.T[i].s)}
const snapYaw=()=>{const u=me();inp.yaw=u.yaw;inp.pitch=-.05},aimAtGoal=()=>{inp.pitch=.02};
let fadeT=0;function fade(){$('fade').style.transition='none';$('fade').style.opacity=1;fadeT=.12}
const me=()=>W.m.mode==='pk'&&!W.m.pk.me?W.m.pk.g:W.m.ctl();

// ---------- from the simulation to bodies
const qz=new T.Quaternion(),ax=V(0,0,0);
function pose(x,dt,skip){const p=x.p,m=W.m,b=m.ball,sp=hy(p.vx,p.vz);
  // kit gets dirty with the minutes, and at once when he slides, dives or falls
  x.dirt=Math.min(1,Math.max(x.dirt||0,.30*Math.min(1,(m.clock+(m.half-1)*m.halfLen)/(2*m.halfLen)))+(p.slide>0||p.down>0||p.dive?dt*.22:0));x.pos.set(p.x,0,p.z);x.quick=p.sty||p.kick||p.dive;x.turnTo(p.yaw,dt);
  if(p.act&&p.act.id!==x.aid){x.aid=p.act.id;const n=p.act.n,c=CLIPS[n],h=n==='jump'?c.peak:c.hit;x.play(n,{from:Math.max(0,h-p.act.dly),end:n==='jump'?h+.55:p.act.cut?h-.05:Math.min(c.T,h+.62),fade:Math.min(.12,p.act.dly+.03)});p.act.seen=1}
  const mv=sp>.3?adiff(Math.atan2(p.vx,p.vz),p.yaw):0,d=hy(b.x-p.x,b.z-p.z);x.look_=adiff(Math.atan2(b.x-p.x,b.z-p.z),p.yaw);if(Math.abs(x.look_)>2.1)x.look_=0;// he follows the ball with his eyes more than with his neck, and looks up again and again
  {const g=sm(.1,.9,Math.sin(T0*.83+p.i*1.9)+.6*Math.sin(T0*1.37+p.i*4.1)),near=b.owner===p?.10:0;x.lookP=cl(Math.atan2(1.6-b.y,Math.max(d,.5)),-.6,.8)*(d<14?mix(.62,.16,g*(d>.9?1:.35))+near:.12)}
  if(x.o.bare){x.look_=0;x.lookP=-.25}
  // lean into turns and runs
  const ca=adiff(p.yaw,x.py??p.yaw)/Math.max(dt,.001);x.py=p.yaw;const wantB=cl(-ca*sp*.018,-.28,.28);x.bank+=(wantB-x.bank)*Math.min(1,dt*7);const acc=(sp-(x.ps??sp))/Math.max(dt,.001);x.ps=sp;x.lean+=(cl(acc*.018+sp*.012,-.16,.24)-x.lean)*Math.min(1,dt*6);
  if(x.o.bare)x.lean=Math.min(x.lean,.02);
  const own=b.owner===p,close=sp<3.4&&(own||(b.owner&&b.owner.t!==p.t&&d<4.5));const rd=p.gk&&!p.dive&&!b.held&&m.mode!=='pk'||p.gk&&!p.dive&&m.mode==='pk'&&p===m.pk.g?(m.mode==='pk'?1:p.ready||0):0;x.rdy=(x.rdy||0)+(rd-(x.rdy||0))*Math.min(1,dt*(rd>.9?13:5));let cr=p.gk&&!b.held&&Math.abs(b.x-p.x)<40&&sp<3?.34+.52*x.rdy+(p.setT>0&&p.setT<.3?-.30*Math.sin(p.setT/.3*Math.PI):0):close?own?.30:.72-.34*cl((sp-1)/2,0,1):0;if(m.state!=='play'&&!p.gk)cr=0;x.crouch+=(cr-x.crouch)*Math.min(1,dt*(p.gk&&p.setT>0?16:6));x.arms+=((own&&sp<6?.30:close?.55:0)-x.arms)*Math.min(1,dt*5);
  // a defender stands side-on, the foot on the inside ahead, and shows the man with the ball the way to the touchline
  {const g=p.z*Math.sin(p.yaw);if(Math.abs(g)>2||!x.sd)x.sd=g<0?-1:1;x.stance+=((close&&!own&&!p.gk?x.sd:0)-x.stance)*Math.min(1,dt*4)}
  x.slide=p.slide>0?Math.min(1,(.85-p.slide)*6):p.up&&p.down>0?p.down/.55:0;if(!p.down)p.up=0;
  x.roll.identity();x.lift=0;x.floor=!!(x.act&&x.act.n==='jump');x.over=null;
  skill(x,p,dt);if(p.sty&&!p.acro)strike(x,p.sty);else if(!p.acro&&!p.fx)turnStep(x,p,dt,acc,sp);
  if(x.rdy>.02){const k=x.rdy,j=.05*Math.sin(T0*5+p.i);x.over=q=>{q.arm(0,V(.72,-.62+j+.16*k,.62),k*.85,.55);q.arm(1,V(-.72,-.62-j+.16*k,.62),k*.85,.55)}}
  if(p.down>0&&!p.up){const e=p.down,k=Math.min(1,(1.5-Math.min(e,1.5))*4.5+(e<.95?.0:0)+.2)*cl(e/.45,0,1);const a=adiff(p.fallA??p.yaw,p.yaw);x.roll.setFromAxisAngle(ax.set(Math.cos(a),0,-Math.sin(a)),1.42*k);x.lift=-.74*k;x.floor=k>.2;x.over=q=>{q.arm(0,V(.5,.7,.5),k,.2);q.arm(1,V(-.5,.6,.5),k,.2)}}
  if(p.dive){const D=p.dive,k=cl(D.t/D.T,0,1),e=k*(2-k),side=Math.sign(-D.dz*Math.sin(p.yaw)||1),aft=cl((D.t-D.T)/.28,0,1),up=cl((D.t-D.T-.72)/.33,0,1),w=e*(1-up);const big=Math.abs(D.dz)>.7;
    if(big){const an=side*(1.38+.15*aft)*w;x.roll.setFromAxisAngle(ax.set(0,0,1),-an);x.lift=mix((D.y-.98)*w*.9,-.76*(1-up),aft);x.floor=true;x.over=q=>{q.arm(0,V(side*.12+.08,1,.22),w,.05);q.arm(1,V(side*.12-.08,1,.22),w,.05)};
      // he pushes off with the near leg and pulls the other knee up
      const kn=w*(1-.5*aft);x.trick=q=>{q.leg(side,-1.05,-.10*side,.35,kn*.9);q.leg(-side,mix(-.5,.16,sm(0,.55,k)),.12*side,mix(.7,.22,sm(0,.55,k)),kn)}}
    else{x.crouch=Math.max(x.crouch,D.y<.9?w:0);x.over=q=>{const y=cl((D.y-1.35)*1.4,-1.1,1.6);q.arm(0,V(.12,y,.8),w,.1);q.arm(1,V(-.12,y,.8),w,.1)}}}
  grip(x,p,b,dt);
  if(m.state==='goal'&&m.st>.3){const g=m.goals.at(-1);if(p.t===g.t&&!x.o.bare){const s=(p===g.p?1:.0);x.over=s?q=>{q.arm(0,V(1,.25,.1),1,.1);q.arm(1,V(-1,.25,.1),1,.1)}:q=>{const j=.6+.4*Math.sin(m.st*7+p.i);q.arm(0,V(.4,j,.3),1,.2);q.arm(1,V(-.4,j,.3),1,.2)};if(sp<1&&!x.act&&Math.random()<.02)x.play('jump',{from:.4})}}
  if(W.intro){x.look_=.10*Math.sin(T0*.5+p.i*2.1);x.lookP=-.42}
  if(W.intro&&p.t===0)x.over=q=>{q.arm(0,V(1,-.16,-.24),p.i<10?1:0,0);q.arm(1,V(-1,-.16,-.24),p.i>0?1:0,0)};
  if(p.wall&&m.state==='dead')x.over=q=>{q.arm(0,V(-.25,-1,.42),1,0);q.arm(1,V(.25,-1,.42),1,0)};
  if(!skip)x.animate(dt,p.dive||p.down||p.slide||p.acro&&/bike|side|dive/.test(p.acro.n)?0:sp,mv)}
/** the palms lie on the ball as long as he has it: in front of the chest, back over the shoulder for a throw, dropped for a punt; afterwards the arms let go softly */
function grip(x,p,b,dt){const has=b.held===p&&!p.dive&&!p.down&&!p.slide,r=p.rel,g=x.gr||={x:0,y:0,z:0,L:0,R:0,back:0,l:[0,1.2,.33]};let L=has?1:0,R=L;if(has&&r){if(r.k==='throw')L=1-sm(.06,.22,r.t);else L=R=1-sm(.36,.48,r.t)}
  const k=Math.min(1,dt*(has?14:9));g.L+=(L-g.L)*k;g.R+=(R-g.R)*k;const s=Math.sin(p.yaw),c=Math.cos(p.yaw);if(has){const X=b.x-p.x,Z=b.z-p.z;g.l=[X*c-Z*s,b.y,Z*c+X*s];g.back=r&&r.k==='throw'?sm(.05,.30,r.t):0}g.x=p.x+g.l[0]*c+g.l[2]*s;g.y=g.l[1];g.z=p.z+g.l[2]*c-g.l[0]*s;
  x.grip=g.L+g.R>.02?g:null;x.palm=has&&!r?.72:undefined;
  if(has&&r){if(r.k==='throw'){const a=sm(.0,.34,r.t),f=sm(.44,.70,r.t);x.over=q=>{q.arm(0,V(.55,.10-.5*f,.85-1.1*f),a,.25);q.set('Spine1',.05+.22*f,-.5*a+.85*f,0,.8);q.set('Spine',.02+.16*f,-.3*a+.5*f,0,.7)}}}}
/** how far he is into the air: 0 standing, 1 at the ball */
const sm=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)},acW=A=>sm(Math.max(0,A.T-.34),A.T-.02,A.t);
/** the cut: the outside leg goes wide and takes the weight, hips low, trunk thrown to the new side, arms out for balance; then the push. And the short, sitting steps of a man who brakes */
function turnStep(x,p,dt,acc,sp){const C=p.cut;x.ct=mix(x.ct||0,C?1:0,Math.min(1,dt*(C?24:9)));if(C)x.cs=C;const c=x.cs;if(c&&x.ct>.02){const k=C?C.t/C.T:1,w=x.ct,s=c.s,o=s>0?1:-1,rev=sm(1.5,2.7,Math.abs(c.g)),pl=w*(1-sm(.55,1,k)),pu=w*sm(.45,.80,k);
    x.bank=mix(x.bank,-s*mix(.42,.20,rev),Math.min(1,dt*18)*w);x.lean+=((rev*-.20)*pl+.34*pu)*Math.min(1,dt*14);x.crouch=Math.max(x.crouch,.85*pl,.45*pu);
    x.trick=m=>{if(pl>.02){m.leg(o,mix(-.30,-.62,rev),-o*mix(.52,.16,rev),mix(.10,.06,rev),pl*.85);m.leg(-o,-.35,-o*.10,1.05,pl*.7);m.arm(o>0?1:0,V(-o*.85,-.20,.45),pl*.8,.35);m.arm(o>0?0:1,V(o*.80,.05,-.20),pl*.8,.30)}
      if(pu>.02){m.leg(o,.55,-o*.20,.85,pu*.6);m.leg(-o,-.85,0,.45,pu*.6)}}}
  const br=C?0:sm(7,16,-acc)*sm(2,4.5,sp);x.br=mix(x.br||0,br,Math.min(1,dt*9));if(x.br>.03){x.lean-=.10*x.br*Math.min(1,dt*10);x.crouch=Math.max(x.crouch,.42*x.br)}}
/** the strike laid over the recording: a long back-lift and follow-through, the curler round the ball, the heel */
function strike(x,S){const q=S.t-S.T,pre=Math.exp(-(((q+.07)/.06)**2)),aft=sm(.0,.07,q)*(1-sm(.20,.55,q)),s=S.s;
  if(S.k==='heel'){const back=sm(-.06,.03,q)*(1-sm(.12,.42,q)),fw=sm(-.20,-.10,q)*(1-sm(-.06,.02,q));x.lean+=.05*back;x.trick=m=>{if(fw>.01)m.leg(1,-.55,0,.05,fw);if(back>.01){m.leg(1,.42,0,2.0,back);m.set('Head',.10,-.95,0,back*.8);m.arm(0,V(.95,-.05,.25),back,.2);m.arm(1,V(-.9,.05,-.35),back,.2)}};return}
  const c=S.k==='curl';x.trick=m=>{if(pre>.02){m.leg(1,.62,c?-.18:0,1.75,pre*.8);m.arm(0,V(.92,.18,.35),pre*.9,.1);m.arm(1,V(-.7,-.35,-.6),pre*.8,.25)}
    if(aft>.02){m.leg(1,c?-.92:-1.32,c?.42:.16,c?-.62:-1.05,aft*.85);m.set('Spine1',.20,.38,c?.14:.05,aft*.7);m.set('Spine',.16,.22,c?.14:.04,aft*.6);m.arm(0,V(.75,-.1,-.65),aft*.9,.15);m.arm(1,V(-.55,.05,.85),aft*.9,.35)}}}
/** feints and acrobatic strikes: poses laid over the running or standing body */
function skill(x,p,dt){x.trick=null;x.twist=0;if(x.o.bare)x.u.uSelf.value=p.acro?2:1;const A=p.acro,X=p.fx;
  if(A){const w=acW(A),q=A.t-A.T,hit=Math.exp(-((q/.10)**2)),aft=sm(0,.40,q),s=A.side;
    if(A.n==='volley'||A.n==='first'){const h=cl((A.y-.2)*1.1,0,1);if(h>0)x.trick=m=>{m.leg(1,-.6-h*1.25,-.12*h,-.4-h*1.25,hit*.95);m.set('Spine',-.12*h,0,.12*h,hit*.6);m.arm(0,V(.9,.25,.3),hit*.8,.2)}}
    else if(A.n==='bike'){x.floor=true;x.roll.setFromAxisAngle(ax.set(1,0,0),-1.42*w);x.lift=mix((Math.max(.98,A.y-.82)-.95)*w,-.74,aft);const sw=sm(-.16,.02,q);
      x.trick=m=>{m.set('Spine',.25,0,0,w);m.set('Spine1',.35,0,0,w);m.set('Head',.45,0,0,w);m.leg(1,mix(.2,-2.15,sw)*(1-aft*.6),0,mix(.9,-1.95,sw)*(1-aft*.6),w);m.leg(-1,mix(-1.7,-.35,sw),.08,mix(-.9,.55,sw),w);m.arm(0,V(.9,-.2,-.45),w,.1);m.arm(1,V(-.9,-.2,-.45),w,.1)}}
    else if(A.n==='side'){x.floor=true;x.roll.setFromAxisAngle(ax.set(0,0,1),-mix(.80,1.42,aft)*s*w);x.lift=mix((Math.max(1.05,A.y-.12)-.95)*w,-.70,aft);const sw=sm(-.14,.03,q);
      x.trick=m=>{m.leg(s,-.55*sw+.25*(1-sw),-.62*s*sw,mix(1.2,-.55,sw),w);m.leg(-s,-.35,.12*s,.9,w);m.set('Spine1',0,-.35*s*sw,0,w*.7);m.arm(s>0?0:1,V(s*.8,.4,.35),w,.1);m.arm(s>0?1:0,V(-s*.8,.15,-.4),w,.2)}}
    else if(A.n==='dive'){x.floor=true;x.roll.setFromAxisAngle(ax.set(1,0,0),1.22*w);x.lift=mix((A.y-1.02)*w,-.76,aft);x.trick=m=>{m.set('Head',-.75,0,0,w);m.set('Neck1',-.5,0,0,w);m.set('Spine1',-.22,0,0,w);m.leg(1,.28,-.06,.75,w);m.leg(-1,.12,.06,.45,w);m.arm(0,V(.75,-.2,.5),w,.25);m.arm(1,V(-.75,-.2,.5),w,.25)}}}
  else if(X){const k=cl(X.t/X.F.T,0,1),s=X.s,w=Math.sin(Math.min(1,k*1.15)*Math.PI),self=x.o.bare;
    if(X.k==='step'){const a=k*6.28;x.bank=.24*s*Math.sin(a)*-1;x.trick=m=>m.leg(-s,-.82+.24*Math.cos(a),s*(.22+.36*Math.sin(a)),-.42-.2*Math.cos(a),w)}
    else if(X.k==='double'){x.bank=-.20*s*w;x.trick=m=>{m.leg(-s,-.70,s*(.40-.75*k)*-1,-.25,w)}}
    else if(X.k==='elastic'){const o=k<.45?1:-1;x.bank=.26*s*o*w;x.trick=m=>m.leg(s,-.78,o*s*.40*-1,-.42,w)}
    else if(X.k==='spin'){x.twist=self?0:s*6.283*sm(0,1,k);x.trick=m=>{m.leg(k<.5?1:-1,-.55,0,.35,w*.9);m.arm(0,V(.95,.1,.1),w,.2);m.arm(1,V(-.95,.1,.1),w,.2)}}
    else if(X.k==='drag'){x.lean=-.10*w;x.trick=m=>m.leg(1,-.98+.35*k,0,-.30+.55*k,w)}}
  x.yaw=p.yaw+x.twist}
const F=V(0,0,0),tmp=V(0,0,0);
function place(first){ // officials, ball
  const m=W.m,b=m.ball;for(const x of W.men){if(x.p)pose(x,first?.4:1/60);else x.animate(.1,0)}W.ball.position.set(b.x,b.y,b.z)}
function bodies(dt){const m=W.m,b=m.ball;cam.getWorldDirection(F);W.fr=(W.fr||0)+1;const near=[];for(const x of W.men){const px=x.p?x.p.x:x.pos.x,pz=x.p?x.p.z:x.pos.z;x.d=hy(px-cam.position.x,pz-cam.position.z);x.f=((px-cam.position.x)*F.x+(pz-cam.position.z)*F.z)/(x.d||1);near.push(x)}near.sort((a,c)=>a.d-c.d);W.near=near;const low=QUAL[set.q].low;
  near.forEach((x,i)=>{const L=x.o.self?0:x.d<(low?4.5:9)&&i<(low?3:6)?0:x.d<(low?16:30)?1:2;x.dt=(x.dt||0)+dt;const vis=x.o.self||(x.f>-.15||x.d<9)&&!(x.d<.85&&!VIEW.eye&&mode==='play'&&!W.intro); // nobody stands in the lens behind the shoulder
   
    {const f=!VIEW.eye&&mode==='play'&&!W.intro&&!x.o.self&&x.f>-.3?.28+.72*sm(1.0,2.3,x.d):1;x.u.uFade.value=f<.99?f:1;x.faded=f<.75}
    if(x.official!==undefined){let tx,tz;if(x.official===0){tx=b.x-9*(b.x>0?1:-1);tz=b.z+(b.z>0?-9:9)}else{const s=x.official===1?1:-1;tx=cl(s*Math.max(0,b.x*s),-PX,PX);tz=(s>0?-1:1)*(PZ+1.1)}const dx=tx-x.pos.x,dz=tz-x.pos.z,d=hy(dx,dz),v=d<.8?0:Math.min(6,d*.8);x.vx+=(dx/(d||1)*v-x.vx)*Math.min(1,dt*4);x.vz+=(dz/(d||1)*v-x.vz)*Math.min(1,dt*4);x.pos.x+=x.vx*dt;x.pos.z+=x.vz*dt;const sp=hy(x.vx,x.vz);const y=sp>1.5&&!x.official?Math.atan2(x.vx,x.vz):Math.atan2(b.x-x.pos.x,b.z-x.pos.z);x.yaw+=adiff(y,x.yaw)*Math.min(1,dt*6);x.over=x.official===0&&W.card>0?q=>q.arm(1,V(-.25,1,.2),1,0):null;if(vis&&(L<2||(W.fr+i)%2===0)){x.animate(x.dt,sp,sp>.3?adiff(Math.atan2(x.vx,x.vz),x.yaw):0);x.dt=0}}
    else if(vis||W.fr%3===0){const sk=L===2&&x.d>(low?26:40)&&(W.fr+i)%2;if(!sk){pose(x,x.dt);x.dt=0}}
    if(vis){if(x.L!==L||x.hid||x.faded!==x.fd_){x.setLod(L);x.hid=false;x.fd_=x.faded;if(x.faded){x.eyes.visible=false;if(x.hair)x.hair.visible=false}}}else if(!x.hid){x.hide(true);x.hid=true}})}
const rollQ=new T.Quaternion();
// the dark where something stands on the turf: the ball, then the men nearest to the eye
const cL=[];function contacts(){cL.length=0;const B=W.ball.position,h=Math.max(0,B.y-.11);cL.push([B.x,B.z,.78*Math.exp(-h*5),110/(1+h*14)]);const M=W.pitch.max;for(const x of W.near||[]){if(cL.length+3>M)break;if(x.hid)continue;const f=x.feet();for(const p of f){const s=.62*Math.exp(-Math.max(0,p.y-.05)*9);cL.push(s>.02?[p.x,p.z,s,75]:[0,0,0,1])}const lo=Math.min(f[0].y,f[1].y);cL.push([(f[0].x+f[1].x)/2,(f[0].z+f[1].z)/2,.30*Math.exp(-Math.max(0,lo-.05)*2),6])}W.pitch.contact(cL)}
function ballView(dt){const m0=W.m,b=m0.ball,B=W.ball;const dx=b.x-B.position.x,dz=b.z-B.position.z,l=hy(dx,dz);if(l>.0005&&l<3){ax.set(dz/l,0,-dx/l);rollQ.setFromAxisAngle(ax,l/.11*(b.held?0:1));B.quaternion.premultiply(rollQ)}B.position.set(b.x,b.y,b.z);
  if(b.held&&b.held.gk){const k=b.held,M=W.men.find(x=>x.p===k),low=k.dive||k.down>0?1:0;W.hk=mix(W.hk??low,low,Math.min(1,dt*(low?30:5)));if(W.hk>.02){tmp.addVectors(M.handP[0],M.handP[1]).multiplyScalar(.5);const u=hy(tmp.x-M.pos.x,tmp.z-M.pos.z)||1;tmp.x+=(tmp.x-M.pos.x)/u*.10;tmp.z+=(tmp.z-M.pos.z)/u*.10;tmp.y=Math.max(.11,tmp.y);B.position.lerp(tmp,W.hk)}}else W.hk=undefined;
  fx(dt,B.position);
  // a thin ring on the turf tells the ball from everything else; it grows with the distance
  const R=W.ring||=(()=>{const g=new T.RingGeometry(.21,.255,48);g.rotateX(-Math.PI/2);const o=new T.Mesh(g,new T.MeshBasicMaterial({color:0xd8f03c,transparent:true,depthWrite:false,toneMapped:false}));o.renderOrder=3;W.scene.add(o);return o})();R.visible=mode==='play'&&!W.intro&&!W.rep&&!b.held;if(R.visible){const d=hy(b.x-cam.position.x,b.z-cam.position.z);R.position.set(b.x,.035,b.z);R.scale.setScalar(cl(d/(m0.state==='kickoff'?6:9),.8,VIEW.tv?2.4:4));R.material.opacity=.85}
  // seen from far away his own man carries a mark
  const A=W.mark||=(()=>{const g=new T.ConeGeometry(.26,.42,4);g.rotateX(Math.PI);const o=new T.Mesh(g,new T.MeshBasicMaterial({color:0xd8f03c,toneMapped:false}));W.scene.add(o);return o})();A.visible=mode==='play'&&!W.intro&&!W.rep&&tvOn();if(A.visible){const u=me();A.position.set(u.x,2.5+.06*Math.sin(T0*5),u.z);A.rotation.y=T0*1.6}}

// ---------- what a hard shot leaves behind: a streak in the air, torn grass
const TN=26;function fx(dt,B){const X=W.fx||=(()=>{const g=new T.BufferGeometry(),n=TN*3;g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*4),4));const I=[];for(let i=0;i<TN-1;i++){const a=i*3;for(const o of[0,1])I.push(a+o,a+o+1,a+o+3,a+o+1,a+o+4,a+o+3)}g.setIndex(I);const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending}));m.frustumCulled=false;m.renderOrder=4;m.visible=false;W.scene.add(m);
    const t=new T.InstancedMesh(new T.PlaneGeometry(.016,.075),new T.MeshLambertMaterial({color:0x4f8a2c,side:T.DoubleSide}),22);t.frustumCulled=false;t.visible=false;W.scene.add(t);return{m,t,P:[],on:0,bits:[],life:0,c:[1,1,1],o:new T.Object3D()}})();
  X.on=Math.max(0,X.on-dt);if(X.on>0||X.P.length){if(X.on>0)X.P.unshift([B.x,B.y,B.z]);else X.P.pop();if(X.P.length>TN)X.P.length=TN;const a=X.m.geometry.attributes.position.array,c=X.m.geometry.attributes.color.array,n=X.P.length,q=Math.min(1,X.on*3);
    for(let i=0;i<TN;i++){const p=X.P[Math.min(i,n-1)]||[B.x,B.y,B.z],o=X.P[Math.min(i+1,n-1)]||p,z=X.P[Math.max(0,Math.min(i,n-1)-1)]||p;F.set(z[0]-o[0],z[1]-o[1],z[2]-o[2]);tmp.set(cam.position.x-p[0],cam.position.y-p[1],cam.position.z-p[2]);F.cross(tmp).normalize().multiplyScalar(.125*(1-.8*i/TN));a.set([p[0]+F.x,p[1]+F.y,p[2]+F.z,...p,p[0]-F.x,p[1]-F.y,p[2]-F.z],i*9);const v=i<n?.46*q*(1-i/TN)**1.5:0;for(const s of[0,1,2])c.set([X.c[0],X.c[1],X.c[2],s===1?v:0],i*12+s*4)}
    X.m.geometry.attributes.position.needsUpdate=X.m.geometry.attributes.color.needsUpdate=true;X.m.visible=n>1}else X.m.visible=false;
  if(X.life>0){X.life-=dt;const o=X.o;X.bits.forEach((q,i)=>{q.vy-=9.8*dt;for(const k of['x','y','z'])q[k]+=q['v'+k]*dt;if(q.y<.02){q.y=.02;q.vx=q.vy=q.vz=0}o.position.set(q.x,q.y,q.z);o.rotation.set(q.r+q.y*9,q.r*3,q.y*7);o.scale.setScalar(Math.min(1,X.life*3));o.updateMatrix();X.t.setMatrixAt(i,o.matrix)});X.t.instanceMatrix.needsUpdate=true;X.t.visible=X.life>0}}
function burst(b,pow,c){const X=W.fx;if(!X)return;X.on=.55+.35*pow;X.P.length=0;X.c=c;if(b.y<.5)torn(b.x,b.z,b.vx,b.vz,pow,22)}
/** blades of grass fly up at (x,z) */
function torn(x,z,vx,vz,pow,n){const X=W.fx;if(!X)return;{X.life=.9;X.bits=Array.from({length:22},(_,i)=>{const r=Math.random,a=Math.atan2(vx,vz)+(r()-.5)*1.9,s=1+r()*3.4*(.5+pow);return{x:x+(r()-.5)*.25,y:i<n?.05:-9,z:z+(r()-.5)*.25,vx:Math.sin(a)*s,vz:Math.cos(a)*s,vy:1.2+r()*2.6,r:r()*6}})}}
/** time runs slower for a moment; real seconds, factor */
const slow=(s,k)=>{if(W.m.mode!=='pk'||true){W.slow=s;W.slowK=k}};

// ---------- the eyes
const eye=V(0,1.68,0),dirV=V(0,0,1);let bob=0,roll=0,fov=66,stepN=0;
const sfxSteps=(man,sp,p)=>{const st=Math.floor(man.ph*2);if(st!==stepN){stepN=st;if(sp>1)sfx.step(sp);if(sp>6&&Math.random()<.4)sfx.breath(cl(1.4-p.st,.2,1))}};
/** the whole pitch as on television: from the side, and on an upright phone from behind his own team. For a kick he takes himself the picture goes behind him */
const tvOn=()=>{const m=W.m;return VIEW.tv&&m.mode!=='pk'&&!(m.state==='dead'&&m.dead&&m.dead.k===m.user&&m.dead.set)};
function tvCam(dt,b,p){const m=W.m,up=innerHeight>innerWidth,s=m.dir[0],C=W.tvc||={x:b.x,z:b.z,n:1,k:0},fx_=mix(b.x,p.x,.28)+(up?s*3:s*4.5),fz=mix(b.z,p.z,.28),k=C.n?1:Math.min(1,dt*3.2);C.n=0;C.x+=(fx_-C.x)*k;C.z+=(fz-C.z)*k;cam.up.set(0,1,0);roll=0;
  if(up){const x=cl(C.x,-PX+4,PX-2);cam.position.set(x-s*17.5,14,cl(C.z,-33,33)*.84);cam.lookAt(x+s*3,0,cl(C.z,-34,34)*.90);inp.yaw=s>0?Math.PI/2:-Math.PI/2;fov=54}
  else{const x=cl(C.x,-PX+5,PX-5);const e=sm(15,34,-C.z)*(m.state==='dead'&&m.dead.type==='corner'?.4:1),n=sm(17,34,C.z);cam.position.set(x,14.5,cl(C.z*.62+25,14,41)-7*e+3*n);cam.lookAt(x,0,cl(C.z*.80,-25,24)-9*e+5*n);inp.yaw=Math.PI;fov=33}
  fov-=3*(W.punch||0);W.punch=(W.punch||0)*Math.exp(-dt*3.2);const q=(inp.shake||0)**2*.05;cam.position.x+=Math.sin(T0*41)*q;cam.position.y+=Math.cos(T0*37)*q;if(Math.abs(cam.fov-fov)>.02){cam.fov=fov;cam.updateProjectionMatrix()}inp.pitch=-.04;W.aimP=-.02;W.aimY=p.yaw;post.U.blur.value=0;post.U.mv.value.set(0,0)}
function camera(dt){const back=!VIEW.eye,tv=tvOn(),m=W.m,p=me(),man=W.men.find(x=>x.p===p),sp=hy(p.vx,p.vz),b=m.ball;
  // help: turn towards the ball when the player is not looking himself
  const ko=m.state==='kickoff',own=b.owner===p;const idle=ko&&m.st<.8?9:T0-inp.last;
  if(back&&m.mode!=='pk'){ // from behind: the camera keeps the ball in the picture by itself; with the ball it looks towards the goal
    const turn=(a,k,max)=>{inp.yaw+=cl(adiff(a,inp.yaw)*Math.min(1,dt*k),-max*dt,max*dt)};
    if(idle>.7||K.KeyC){if(own&&m.state==='play')turn(Math.atan2(m.goalX(0)-p.x,-p.z*.6),1.6,1.3);
      else if(m.state==='play'||m.state==='goal'||ko||m.state==='dead'&&!(m.dead&&m.dead.k===p)){const dx=b.x-p.x,dz=b.z-p.z;if(ko){const near=hy(dx,dz)<2;turn(near?p.yaw:Math.atan2(dx,dz)+.10,8,4)}else if(hy(dx,dz)>1.2){const a=Math.atan2(dx,dz);turn(a,6,Math.abs(adiff(a,inp.yaw))>.6?6:3.2)}}
      if(own||m.state!=='dead'||!m.dead||m.dead.k!==p){const c=cam.position,e=Math.atan2(b.y-c.y,Math.max(1,hy(b.x-c.x,b.z-c.z))),h=cam.fov*Math.PI/360*.55,want=own?-.04:cl(-.05,e-h,e+h);inp.pitch+=(want-inp.pitch)*Math.min(1,dt*5)}}}
  else if(m.mode!=='pk'&&(K.KeyC||(set.assist&&idle>.7&&!own&&(m.state==='play'||ko||m.state==='dead'&&!(m.dead&&m.dead.k===p))))){const a=Math.atan2(b.x-p.x,b.z-p.z),d=hy(b.x-p.x,b.z-p.z),k=Math.min(1,dt*(K.KeyC||ko?9:3.2));if(d>1.2||ko){inp.yaw+=adiff(a,inp.yaw)*k;inp.pitch+=(cl(Math.atan2(b.y-1.6,d)*.8,ko?-.75:-.5,.4)-inp.pitch)*k}}
  if(!back&&set.assist&&own&&idle>.7){const gx=m.goalX(0),a=Math.atan2(gx-p.x,-p.z*.6),k=Math.min(1,dt*1.1);if(hy(inp.fx,inp.fz)>.2&&inp.fz>.2)inp.yaw+=adiff(a,inp.yaw)*k;inp.pitch+=(-.04-inp.pitch)*k}
  // with the ball at his feet he looks down only as far as he must to keep it in the lower part of the picture
  {const o=back?cam.position:eye,a=Math.atan2(o.y-b.y,Math.max(hy(b.x-o.x,b.z-o.z),.8));W.ba=W.ba===undefined||!own?a:W.ba+(a-W.ba)*Math.min(1,dt*2.6)}const want=own&&!K.KeyC?(inp.charge&&inp.charge.a==='shoot'?-.08:cl(-(W.ba-cam.fov*Math.PI/360*(back?innerWidth>innerHeight?.72:.50:innerWidth>innerHeight*1.9?.84:.80))-inp.pitch,-.46-Math.min(0,inp.pitch),0)):0;W.tilt=(W.tilt||0)+(want-(W.tilt||0))*Math.min(1,dt*3.6);W.own=(W.own||0)+((own?1:0)-(W.own||0))*Math.min(1,dt*2.4);
  inp.cy=inp.yaw;inp.cp=inp.pitch;const phase=man.ph*Math.PI*2,amp=cl(sp/7,0,1);bob+=(amp*(back?.4:1)-bob)*Math.min(1,dt*6);let h=1.67*man.size,rl=0,fw=.10;
  if(p.slide>0||p.up&&p.down>0){const k=man.slide;h=mix(h,.78,k);fw=-.42*k+.1}else if(p.down>0){const k=cl(p.down/.45,0,1);h=mix(h,.42,k);rl=.5*k}
  if(p.dive){const D=p.dive,k=cl(D.t/D.T,0,1),up=cl((D.t-D.T-.72)/.33,0,1),w=k*(1-up),s=Math.sign(-D.dz*Math.sin(p.yaw)||1);rl=(Math.abs(D.dz)>.7?-.95*s:0)*w;h=mix(h,D.t<D.T?Math.max(.6,D.y*.8):.45,w);tmp.set(p.x,h,p.z+D.dz*.32*w)}else tmp.set(p.x,h,p.z);
  if(back){rl=0;tmp.y=Math.max(tmp.y,1.2);W.acP=0}else if(p.acro){const A=p.acro,w=acW(A);if(A.n==='bike'){const H=man.head;tmp.set(mix(tmp.x,H.x,w),mix(h,H.y+.10,w),mix(tmp.z,H.z,w));if(A.t<A.T+.05){const f=Math.max(.05,(b.x-eye.x)*Math.sin(inp.yaw)+(b.z-eye.z)*Math.cos(inp.yaw));A.look=cl(Math.atan2(b.y-eye.y,f)-inp.pitch,.35,1.15)}W.acP=(W.acP||0)+(A.look*w-(W.acP||0))*Math.min(1,dt*16)}else if(A.n==='side'){tmp.y=mix(h,1.45,w);rl=-.62*A.side*w}else if(A.n==='dive'){tmp.y=mix(h,Math.max(.5,A.y+.1),w);tmp.x+=Math.sin(p.yaw)*.6*w;tmp.z+=Math.cos(p.yaw)*.6*w;W.acP=.18*w}}else W.acP=(W.acP||0)*Math.exp(-dt*7);
  if(back);else if(p.fx&&p.fx.k==='spin'){const k=p.fx.t/p.fx.F.T;rl+=.16*p.fx.s*Math.sin(k*3.14)}else if(p.fx)rl+=.07*p.fx.s*Math.sin(p.fx.t/p.fx.F.T*6.28);
  if(p.jump>0)tmp.y+=.42*Math.sin(Math.min(1,p.jump/.55)*Math.PI);
  tmp.y+=Math.cos(phase*2)*.032*bob;const sx=-Math.cos(inp.cy),sz=Math.sin(inp.cy);tmp.x+=Math.sin(inp.cy)*fw+sx*Math.sin(phase)*.022*bob;tmp.z+=Math.cos(inp.cy)*fw+sz*Math.sin(phase)*.022*bob;
  if(W.sw>0){W.sw=Math.max(0,W.sw-dt);const k=1-W.sw/.28,e=k*k*(3-2*k);eye.lerpVectors(W.from,tmp,e)}else{const k=1-Math.exp(-dt*(m.state==='kickoff'?60:back?11:38));if(eye.distanceTo(tmp)>2.5)eye.copy(tmp);else{eye.x+=(tmp.x-eye.x)*Math.min(1,k*1.4);eye.z+=(tmp.z-eye.z)*Math.min(1,k*1.4);eye.y+=(tmp.y-eye.y)*k*.6}}
  inp.shake=Math.max(0,(inp.shake||0)-dt*2.4);const s=inp.shake*inp.shake,pt=cl(inp.cp+W.tilt+(W.acP||0)+Math.sin(phase*2+.6)*.006*bob+Math.sin(T0*41)*.02*s,-1.45,1.2),yw=inp.cy+Math.sin(phase)*.004*bob+Math.cos(T0*37)*.018*s;W.aimP=pt;W.aimY=yw;
  const strafe=(-Math.cos(inp.cy)*p.vx+Math.sin(inp.cy)*p.vz)/8;roll+=((-strafe*.05+rl+Math.sin(phase)*.006*bob)-roll)*Math.min(1,dt*9);
  cam.position.copy(eye);if(back){const tall=innerHeight>innerWidth,B=tall?5.9:5.7,S=tall?.25:.75;cam.position.set(cl(eye.x-Math.sin(yw)*B-Math.cos(yw)*S,-PX-4,PX+4),Math.max(.4,eye.y+(tall?1.75:1.45)-Math.sin(pt)*B*.3),cl(eye.z-Math.cos(yw)*B+Math.sin(yw)*S,-PZ-3.6,PZ+3.6));
    if(Math.abs(cam.position.z)<GW+.3&&Math.abs(cam.position.x)>PX+1.1){cam.position.x=Math.sign(cam.position.x)*(PX+1.1);cam.position.y=Math.min(cam.position.y,2.05)}} // in the goal he stays in front of the net

  if(tv){tvCam(dt,b,p);sfxSteps(man,sp,p);return}W.tvc=null;
  dirV.set(Math.sin(yw)*Math.cos(pt),Math.sin(pt),Math.cos(yw)*Math.cos(pt));const e0=back&&ko?1-sm(.55,1.5,m.st):0;if(e0>0){const a=Math.atan2(b.x-cam.position.x,b.z-cam.position.z)+.35*e0;F.set(b.x-Math.sin(a)*3.1,.85,b.z-Math.cos(a)*3.1);cam.position.lerp(F,e0);F.set(b.x-cam.position.x,.30-cam.position.y,b.z-cam.position.z).normalize();dirV.lerp(F,e0).normalize()}cam.up.set(0,1,0);cam.lookAt(tmp.copy(cam.position).add(dirV));cam.rotateZ(-roll);
  const asp=innerWidth/innerHeight,base=asp<1?78:Math.min(63,114.6*Math.atan(1.10/asp))+(asp>1.9?7:4)*W.own;const f=base+cl(sp-5.2,0,3.2)*2.6-(inp.charge&&inp.charge.a==='shoot'?5*cl(inp.charge.t/.85,0,1):0)-7*(W.punch||0);W.punch=(W.punch||0)*Math.exp(-dt*3.2);fov+=(f-fov)*Math.min(1,dt*6);if(Math.abs(cam.fov-fov)>.02){cam.fov=fov;cam.updateProjectionMatrix()}
  post.U.blur.value+=((sp>6.4?cl((sp-6.4)*.42,0,.8):0)-post.U.blur.value)*Math.min(1,dt*5);
  // a quick turn of the head smears the picture, as on film
  {const y=cl(adiff(yw,W.py??yw),-.09,.09),q=cl(pt-(W.pp??pt),-.09,.09),h=Math.tan(cam.fov*Math.PI/360);W.py=yw;W.pp=pt;const k=.42*Math.min(1,.0167/Math.max(dt,.004));post.U.mv.value.set(y*k/(2*h*cam.aspect),-q*k/(2*h))}
  sfxSteps(man,sp,p);
  // he himself: the body hangs a little behind and below the eyes, whatever the clip does with its head
  if(!back&&!p.dive&&!p.down&&!p.slide&&!(p.acro&&/bike|side|dive/.test(p.acro.n))){const b_=.13+.07*cl(-pt,0,1.2);man.shift(cam.position.x-Math.sin(yw)*b_-man.head.x,Math.min(0,cam.position.y-.085-man.head.y)*.6,cam.position.z-Math.cos(yw)*b_-man.head.z)}}

// ---------- replay
const RF=30,RL=6;function record(dt){W.rt+=dt;if(W.rt<1/RF)return;W.rt%=1/RF;const f=W.rec.length>=RF*RL?W.rec.shift():{m:W.men.map(()=>new Float32Array(496*2))};W.men.forEach((x,i)=>f.m[i].set(x.skel.boneMatrices.subarray(0,496)));const b=W.ball;f.b=[b.position.x,b.position.y,b.position.z,...b.quaternion.toArray()];W.rec.push(f)}
function replay(done){if(W.rec.length<40){done();return}const e=W.m.goals.at(-1);W.rep={f:Math.max(0,W.rec.length-RF*(W.m.st+2.6)),cut:0,done,g:W.m.goalX(e.t),end:W.rec.length-RF*(W.m.st-1.1),t:0};W.rep.s0=W.rep.f;if(W.ring)W.ring.visible=false;W.repSelf=W.men.find(x=>x.o.self);W.repSelf.setSelf(false);fade();$('skip').textContent='リプレイをとばす';$('skip').hidden=false;$('radar').hidden=true;$('cross').hidden=true;$('mate').style.opacity=0;say('リプレイ',2)}
function skipRep(){if(W.intro){endIntro();return}const R=W.rep;if(!R||R.t<.3)return;W.rep=null;W.repSelf.setSelf(true);W.rec.length=0;$('skip').hidden=true;$('radar').hidden=false;$('cross').hidden=false;R.done()}
function repStep(dt){const R=W.rep;R.t+=dt;const s=R.cut?.45:.9;R.f+=dt*RF*s;if(R.f>=Math.min(R.end,W.rec.length-2)){if(R.cut===0){R.cut=1;R.f=Math.max(0,Math.min(R.end,W.rec.length)-RF*2.6);fade()}else{skipRep();return}}
  const i=R.f|0,k=R.f-i,a=W.rec[i],c=W.rec[Math.min(i+1,W.rec.length-1)];W.men.forEach((x,n)=>{const o=x.skel.boneMatrices,p=a.m[n],q=c.m[n],jump=hy(p[12]-q[12],p[14]-q[14])>1.2;for(let j=0;j<496;j++)o[j]=jump?p[j]:p[j]+(q[j]-p[j])*k;x.skel.boneTexture.needsUpdate=true;const hx=o[12],hz=o[14];x.u.uFade.value=1;if(x.hid||x.L!==1||x.fd_){x.setLod(1);x.hid=x.fd_=false}x.d=9;x.f=1});
  const B=W.ball.position.set(mix(a.b[0],c.b[0],k),mix(a.b[1],c.b[1],k),mix(a.b[2],c.b[2],k));W.ball.quaternion.fromArray(a.b,3);
  const sg=Math.sign(R.g);if(!R.look)R.look=B.clone();R.look.lerp(B,Math.min(1,dt*5));let to;if(R.cut===0){to=V(cl(B.x-sg*5,-46,46),9,PZ-4-Math.max(0,-0));cam.fov=34}else{to=V(R.g+sg*3.6,2.1,GW+2.2);cam.fov=52}if(R.last!==R.cut){R.last=R.cut;cam.position.copy(to);R.look.copy(B)}cam.position.lerp(to,Math.min(1,dt*1.6));cam.up.set(0,1,0);cam.lookAt(R.look);cam.updateProjectionMatrix();fov=cam.fov;post.U.blur.value=0;post.U.mv.value.set(0,0)}

// ---------- before the game: the eleven in line, the anthem, a card for every man
const LZ=-9,LW=.60;
function startIntro(){const m=W.m;W.intro={t:0,i:-1,snd:sfx.hymn()};W.introDone=set.a;m.P.forEach(p=>{const x=p.t?4.6+p.i*LW:-4.4+(p.i-10)*LW;m.place(p,x,LZ,0)});m.still(-4,30);W.men.forEach(x=>x.p&&x.setSelf(false));$('skip').textContent='整列をとばす';$('skip').hidden=false;for(const k of['radar','cross','me','bug'])$(k).hidden=true;$('mate').style.opacity=0;$('ballm').style.opacity=0;$('tip').textContent='';$('card').hidden=false;$('touch').hidden=true;fade()}
function endIntro(){const I=W.intro;if(!I)return;W.intro=null;I.snd&&I.snd.stop();$('card').hidden=true;$('skip').hidden=true;$('touch').hidden=!touch;for(const k of['radar','cross','me','bug'])$(k).hidden=false;W.m.kickoff(W.m.ko);W.men.forEach(x=>x.p&&x.setSelf(x.p===W.m.user));snapYaw();eye.set(0,-9,0);fade();inp.act=null;inp.charge=inp.buf=null;sfx.whistle('long');sfx.cheer();say(`${W.H.n} 対 ${W.A.n}、キックオフ`,3)}
function introStep(dt){const I=W.intro,m=W.m;I.t=Math.max(I.t+dt,I.snd?I.snd.time():0);const T_=HYMN,walk=T_*.84,k=cl(I.t/walk,0,1),x0=-4.4-10*LW,f=k*10;bodies(dt);ballView(dt);
  if(I.t<walk){const x=x0+f*LW;cam.position.set(x+.42,1.66,LZ+2.05);cam.up.set(0,1,0);cam.lookAt(x-.10,1.50,LZ);cam.fov=innerWidth<innerHeight?52:36;const i=Math.min(10,Math.round(f));if(i!==I.i){I.i=i;const p=m.P[i],d=p.d,c=$('card');c.innerHTML='<b></b><div><strong></strong><span></span><em></em></div>';c.querySelector('b').textContent=d.num;c.querySelector('strong').textContent=d.n;c.querySelector('span').textContent=[d.pos||'',d.h?d.h+'cm':''].filter(Boolean).join('　');c.querySelector('em').textContent=d.tr||''}}
  else{const q=cl((I.t-walk)/(T_-walk),0,1),e=q*q*(3-2*q);cam.position.set(mix(-7.4,-13,e),mix(1.5,3.4,e),mix(LZ+5.5,LZ+13,e));cam.up.set(0,1,0);cam.lookAt(mix(-7.4,0,e),mix(1.2,2.6,e),LZ);cam.fov=innerWidth<innerHeight?74:48;if(I.i!==99){I.i=99;$('card').innerHTML='<div><strong></strong><span></span></div>';$('card').querySelector('strong').textContent=`${W.H.n}代表`;$('card').querySelector('span').textContent=`${m.tac[0].form}　${STYLES[m.tac[0].style].n}`}}
  cam.updateProjectionMatrix();fov=cam.fov;post.U.blur.value=0;post.U.mv.value.set(0,0);W.ex=.3;if(I.t>T_+.6)endIntro()}

// ---------- the squad: tap a man on the pitch and one on the bench, and they change places
const squadOf=t=>{if(!t.bench)return t;const all=[...t.P,...t.bench],o=(set.xi||{})[t.id];const L=Array.isArray(o)&&o.length===all.length&&all.every(d=>o.includes(d.num))?o.map(n=>all.find(d=>d.num===n)):all;return{...t,P:L.slice(0,11),bench:L.slice(11)}};
function squadUI(el,P,B,en,note,swap){let a=null,b=null;const draw=()=>{const row=(d,i,k)=>`<button data-${k}="${i}" aria-pressed="${(k==='p'?a:b)===i}"><b>${d.num}</b><span>${d.n}<small>${d.pos}　${d.tr}</small></span>${en&&k==='p'?`<i><u style="width:${Math.round(en(i)[0]*100)}%"></u></i><i><u class="m" style="width:${Math.round(en(i)[1]*100)}%"></u></i>`:''}</button>`;
    el.innerHTML=`<p>${note}</p><div class="sq"><div><h3>出場</h3>${P.map((d,i)=>row(d,i,'p')).join('')}</div><div><h3>控え</h3>${B.map((d,i)=>row(d,i,'b')).join('')}</div></div>`};
  el.onclick=e=>{const x=e.target.closest('button');if(!x)return;if(x.dataset.p!==undefined)a=a===+x.dataset.p?null:+x.dataset.p;else b=b===+x.dataset.b?null:+x.dataset.b;if(a!==null&&b!==null){const ok=(a===0)===(B[b].pos==='GK');if(!ok){el.querySelector('p').textContent='キーパーはキーパーとだけ入れ替えられます。';if(x.dataset.p!==undefined)b=null;else a=null;const t=el.querySelector('p').textContent;const s=el.querySelector('.sq').scrollTop;draw();el.querySelector('p').textContent=t;el.querySelector('.sq').scrollTop=s;return}const i=a,j=b;a=b=null;swap(i,j);return}const s=el.querySelector('.sq').scrollTop;draw();el.querySelector('.sq').scrollTop=s};draw()}
function subPanel(){const m=W.m,on=m.mode!=='pk'&&W.H.bench;$('subs').hidden=!on;if(!on)return;const free=m.half===1&&m.clock<.5,left=5-m.subs[0];squadUI($('subsB'),m.team(0).map(p=>p.d),left||free?m.bn[0]:[],i=>[m.P[i].en,m.P[i].men],free?'キックオフ前なので、何人でも入れ替えられます。緑の線は体力、水色の線はメンタルです。':`交代はあと${left}人。緑の線は体力、水色の線はメンタルです。`,(i,j)=>{if(m.sub(0,i,j))sfx.ui();subPanel()})}

// ---------- what lies over the picture
const rc=$('radar').getContext('2d'),pv=V(0,0,0);
// three gauges: the legs for a sprint, the legs for the whole match, the head
const MOOD=[[.80,'絶好調'],[.68,'乗っている'],[.52,'落ち着いている'],[.36,'あせり'],[0,'心が折れそう']],gz={};let moodT=0;
function gauges(p){for(const[k,v,low]of[['st',p.st,.25],['en',p.en,.45],['mt',p.men,.40]]){const q=Math.round(v*100);if(gz[k]===q)continue;gz[k]=q;const e=$('g_'+k);e.querySelector('u').style.width=q+'%';e.querySelector('b').textContent=q;e.classList.toggle('low',v<low);if(k==='mt'){e.classList.toggle('hot',v>=.8);$('mood').textContent=MOOD.find(m=>v>=m[0])[1]}}}
function moodPop(e){const o=$('mup');o.textContent=`${e.why} ${e.v>0?'▲':'▼'}`;o.className=e.v>0?'up on':'dn on';moodT=1.8}
function hud(dt){if(moodT>0&&(moodT-=dt)<=0)$('mup').className='';const m=W.m,u=m.user,b=m.ball;if(capT>0&&(capT-=dt)<=0)$('cap').classList.remove('on');if(bigT>0&&(bigT-=dt)<=0)$('big').classList.remove('on');
  const mm=m.minute();const cap=m.half*45;$('ck').textContent=m.mode==='pk'?'PK':mm>cap?`${cap}+${Math.ceil(mm-cap)}`:`${Math.floor(mm)}:${String(Math.floor(mm%1*60)).padStart(2,'0')}`;$('sc').textContent=m.mode==='pk'?m.pk.s.map(a=>a.filter(Boolean).length).join(' - '):m.score.join(' - ');
  $('mn').textContent=`${me().d.num} ${nm(me())}`;gauges(me());{const Q=inp.charge&&inp.charge.a==='shoot'?m.shotSpot(cl(inp.charge.t/.85,0,1)):null;let t='';if(Q){pv.set(...Q).project(cam);if(pv.z<1)t=`translate(${(pv.x*.5*innerWidth).toFixed(1)}px,${(-pv.y*.5*innerHeight).toFixed(1)}px)`}$('cross').style.transform=t}$('cross').style.opacity=+(!!inp.charge||m.mode==='pk'||m.state==='dead'&&!!m.dead&&m.dead.k===u);if(touch){const c=m.ctl(),dir=c!==u||m.all&&m.state==='kickoff'&&m.ko===m.my||m.state==='dead'&&!!m.dead&&m.dead.k===u,o=b.owner===u||dir,hand=c!==u&&(b.held===c||m.state==='dead'&&m.dead.type==='throw'),cn=m.mode==='pk'?'pk':o?c!==u||m.state==='kickoff'?'own far':'own':'';if($('touch').className!==cn)$('touch').className=cn;const dt_=c!==u&&m.state==='dead'?m.dead.type:'',l1=dt_==='throw'?'遠くへ':dt_==='corner'?'クロス':dt_==='goalkick'||c!==u&&hand?'蹴る':'シュート',l2=hand?'投げる':'パス';for(const[k,l]of[['.b1',l1],['.b2',l2]]){const e=document.querySelector('#touch '+k);if(e.textContent!==l)e.textContent=l}const q=b.owner===u?'かわす':m.inp.press?'プレス':'奪う',e=$('b4'),l=e.lastElementChild;if(l.textContent!==q)l.textContent=q;const has=b.owner===u;e.classList.toggle('dodge',has);if(has){const r=cl(1-((u.fxCool||0)-m.t)/.6,0,1);if(W.rd!==r)e.style.setProperty('--r',W.rd=r);e.classList.toggle('hot',r>=1&&m.press(u)<3.4)}}if($('tt').textContent!==(m.mode==='pk'?'':`${m.tac[0].form} ${MIND[m.tac[0].mind].n}`))$('tt').textContent=m.mode==='pk'?'':`${m.tac[0].form} ${MIND[m.tac[0].mind].n}`;
  const c=inp.charge;$('pw').style.strokeDasharray=c?`${cl(c.t/.85,0,1)*100} 100`:'0 100';$('pw').style.stroke=c&&c.t>.8&&c.a==='shoot'?'#ff5a3c':'';
  // the man a pass would go to
  const can=b.owner===u||m.dead&&m.dead.k===u||m.ctl()!==u,t=!W.rep&&can&&m.mode!=='pk'?m.passFor(inp.charge&&inp.charge.a==='lob'?'lob':'pass',inp.charge&&inp.charge.a==='pass'?cl(inp.charge.t/.85,0,1):0).m:null;const ma=$('mate');if(t){pv.set(t.x,2.12,t.z).project(cam);if(pv.z<1&&Math.abs(pv.x)<1.1){ma.style.opacity=1;ma.firstElementChild.textContent=t.d.n;ma.style.transform=`translate(${(pv.x*.5+.5)*innerWidth}px,${(-pv.y*.5+.5)*innerHeight}px) translate(-50%,-100%)`}else ma.style.opacity=0}else ma.style.opacity=0;
  // where is the ball?
  pv.set(b.x,b.y,b.z);const bh=pv.clone().applyMatrix4(cam.matrixWorldInverse).z>0;pv.project(cam);const off=!W.rep&&(bh||Math.abs(pv.x)>1||Math.abs(pv.y)>1)&&b.owner!==u&&m.mode!=='pk';const bm=$('ballm');if(off){let x=pv.x,y=-pv.y;if(bh){x=-x;y=Math.abs(y)+.4}const a=Math.atan2(y*innerHeight,x*innerWidth),R=Math.min(innerWidth,innerHeight)*.36;bm.style.opacity=.9;bm.style.transform=`translate(${innerWidth/2+Math.cos(a)*R*1.25-9}px,${innerHeight/2+Math.sin(a)*R-11}px) rotate(${a}rad)`}else bm.style.opacity=0;
  // hints
  let h='';if(W.rep||m.state==='goal'||m.state==='half'||m.state==='full')h='';else if(m.mode==='pk'&&m.pk.ph!=='end'){h=m.pk.me?(m.state==='dead'&&!u.kick?(touch?'狙いを合わせて、シュートを長押しして離す':'狙いを合わせて、左クリックを長押しして離す'):''):(touch?'飛びたいほうへ視点を向けて「シュート」で飛ぶ':'飛びたいほうへ視点を向けて左クリックで飛ぶ')}
  else if(m.all&&m.state==='kickoff'&&m.ko===m.my&&m.st>1&&!m.koD)h=touch?'パスでキックオフ':'Eでキックオフ';
  else if(m.ctl()!==u&&!W.rep){const c=m.ctl(),D=m.state==='dead'?m.dead.type:'';h=m.order||c.rel||c.kick||capT>0?'':D==='throw'?'向きを決めて「投げる」':D==='corner'?(touch?'「クロス」でゴール前へ':'左クリックかQでクロス、Eで近くへ'):D?'向きを決めて、パスか浮き球で再開':touch?'投げると近く、蹴ると遠く':'Eで投げる、左クリックで蹴る'}
  else if(m.state==='dead'&&m.dead.k===u&&m.dead.set&&!u.kick)h=touch?'シュートか、パスで再開':'左クリックでシュート、Eでパス、Qで浮き球';else if(m.offside&&m.state==='play'&&!b.owner?.user&&b.lastT===0&&W.offT>.6)h='オフサイドの位置にいる';else if(m.state==='play'&&!b.owner&&!b.held&&u.cool<=0){if(W.fr%3===0){const c=m.contact(u,.75,0,true);W.cn=c&&(c.n!=='first'||hy(b.vx,b.vz)>5)?ACRO[c.n]:''}if(W.cn)h=W.cn===ACRO.bike?'いま！ オーバーヘッド':`いま打つと ${W.cn}`}else if(!u.user)h='';tip(h);
  const s=m.dir[0],O=m.team(1).map(q=>q.x*s).sort((a,c)=>c-a)[1];W.offT=m.mode!=='pk'&&u.x*s>Math.max(O,b.x*s,0)+.3?(W.offT||0)+dt:0;
  // radar
  if(W.fr%3===0){const w=260,h_=172,X=x=>w/2+x*m.dir[0]*2.3,Y=z=>h_/2+z*m.dir[0]*2.3;rc.clearRect(0,0,w,h_);rc.fillStyle=touch?'rgba(8,22,12,.42)':'rgba(10,30,16,.66)';rc.fillRect(0,0,w,h_);rc.strokeStyle='rgba(255,255,255,.45)';rc.lineWidth=1.5;rc.strokeRect(X(-PX*m.dir[0]),Y(-PZ*m.dir[0]),PX*4.6,PZ*4.6);rc.beginPath();rc.moveTo(w/2,Y(-PZ));rc.lineTo(w/2,Y(PZ));rc.moveTo(w/2+21,h_/2);rc.arc(w/2,h_/2,21,0,7);rc.stroke();for(const q of[-1,1])rc.strokeRect(q<0?w/2-PX*2.3:w/2+(PX-16.5)*2.3,h_/2-46,38,92);for(const p of m.P){rc.fillStyle=p.t?hex(W.ak.a):hex(W.H.kit.a);rc.beginPath();rc.arc(X(p.x),Y(p.z),p===me()?0:5,0,7);rc.fill();rc.strokeStyle='#000a';rc.lineWidth=1;if(p!==me())rc.stroke()}
    rc.save();rc.translate(X(me().x),Y(me().z));rc.rotate(Math.atan2(Math.cos(inp.yaw)*m.dir[0],Math.sin(inp.yaw)*m.dir[0]));rc.fillStyle='#d8f03c';rc.beginPath();rc.moveTo(10,0);rc.lineTo(-6,-6);rc.lineTo(-6,6);rc.fill();rc.restore();rc.fillStyle='#fff';rc.strokeStyle='#000';rc.lineWidth=2;rc.beginPath();rc.arc(X(b.x),Y(b.z),4,0,7);rc.stroke();rc.fill()}
  if(W.fr%60===0)screenDraw()}

// ---------- the loop
let lastT=0,lean=0; // lean: how much work is spared when the machine cannot keep up (see govern)
/** what the hands are doing at this very moment; read again at every press, so nothing waits for the next picture */
function readMove(){const I=W.m.inp;let f=(K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0),s=(K.KeyD?1:0)-(K.KeyA?1:0);if(touch){f=inp.fz;s=inp.fx}const a=inp.yaw;I.mx=Math.sin(a)*f-Math.cos(a)*s;I.mz=Math.cos(a)*f+Math.sin(a)*s;I.sprint=!!(K.ShiftLeft||K.ShiftRight||inp.tsp)}
function control(dt){const m=W.m,I=m.inp;if(K.ArrowLeft)look(-900*dt,0),inp.last=T0;if(K.ArrowRight)look(900*dt,0);readMove();const tv=tvOn();m.all=VIEW.tv&&m.mode!=='pk';I.yaw=tv?m.user.yaw:W.aimY??inp.yaw;I.pitch=W.aimP??inp.pitch;I.eye=VIEW.eye||tv||W.sw>0?null:cam.position;I.back=!VIEW.eye;if(inp.act!=null){inp.act+=dt;if(m.ball.owner===m.user||m.mode==='pk')inp.act=null}I.go=inp.act!=null;I.aim=!!inp.charge&&inp.charge.a==='shoot'&&m.ball.owner===m.user;I.press=inp.act>=.2;I.auto=tv||T0-inp.last>.7;if(inp.charge)inp.charge.t+=dt;tryBuf(dt);
  if(m.mode==='pk'&&!m.pk.me)I.mx=I.mz=0}
let alive=0,slips=0;
/** a number that went wrong must not spread and stop the match: whoever has one goes back to where he last stood */
function heal(){const m=W.m,ok=Number.isFinite;for(const p of m.P){if(ok(p.x+p.z+p.vx+p.vz+p.yaw)){p.okx=p.x;p.okz=p.z;p.oky=p.yaw;if(!ok(p.st))p.st=1;continue}m.place(p,p.okx??0,p.okz??0,p.oky??0);p.st=1}
  const b=m.ball;if(!ok(b.x+b.y+b.z+b.vx+b.vy+b.vz)){const u=m.user;m.still(cl(u.x,-50,50),cl(u.z,-32,32));b.owner=null}
  if(!ok(inp.yaw+inp.pitch)){inp.yaw=m.user.yaw;inp.pitch=-.06}if(!ok(eye.x+eye.y+eye.z+fov+roll+bob+(W.tilt||0)+(W.ba||0)+(W.acP||0))){eye.set(m.user.x,1.68,m.user.z);fov=66;roll=bob=0;W.tilt=W.acP=0;W.ba=undefined;W.aimY=inp.yaw;W.aimP=inp.pitch;cam.fov=0}}
function frame(ts){requestAnimationFrame(frame);const now=ts/1000;let dt=Math.min(.05,now-lastT);lastT=now;if(!W||!$('load').hidden)return;if(paused)return;if(!(dt>0))return; // some clocks stand still or step back for a moment
  try{step(dt)}catch(e){W.m.ev.length=0;if(!slips++)console.error(e)}heal();if(touch&&++alive===30)store.set('boot',0);
  // keep it fluid: trade resolution for frame rate
  if(!Q.has('shot'))govern(dt)}
const gv={n:0,t:0,ok:0,hold:0,prev:0,from:1,wait:4,up:0};
function govern(dt){gv.t+=dt;if(++gv.n<40)return;const a=gv.t/gv.n;gv.n=gv.t=0;if(gv.hold>0){gv.hold--;return}const to=x=>{scale=cl(x,.5,1);resize();store.set('gs',{...store.get('gs',{}),[set.q]:+scale.toFixed(3)})};
  // fewer dots did not help: the clock or the processor sets the pace. Give the sharpness back and spare work elsewhere
  if(gv.prev){const won=a<gv.prev*.94;gv.prev=0;if(!won&&a>.0205){lean=Math.min(2,lean+1);gv.hold=14;to(gv.from);return}}
  if(a>.0205&&scale>.5){if(gv.up>0){gv.wait=Math.min(60,gv.wait*2.5)}gv.prev=a;gv.from=scale;gv.ok=0;gv.up=0;to(scale*cl(Math.sqrt(.0175/a),.70,.93))}
  else if(a>.0205)lean=Math.min(2,lean+1);
  else if(a<.0180&&scale<1){if(gv.up>0)gv.up--;if(++gv.ok>gv.wait){gv.ok=0;gv.up=2;to(scale*1.09)}}else if(gv.up>0)gv.up--}
function step(dt,draw=true){if(W.slow>0&&mode==='play'&&!W.rep&&!W.intro){W.slow-=dt;dt*=mix(1,W.slowK,cl(W.slow/.10,0,1))}T0+=dt;const m=W.m,st=W.st;
  if(fadeT>0&&(fadeT-=dt)<=0){$('fade').style.transition='opacity .35s';$('fade').style.opacity=0}W.card=Math.max(0,(W.card||0)-dt);
  if(mode==='menu'){W.fly=(W.fly||0)+dt;const a=W.fly*.045+.6;cam.up.set(0,1,0);cam.position.set(Math.cos(a)*34,7+Math.sin(a*1.7)*3,Math.sin(a)*26);cam.lookAt(0,2,0);if(cam.fov!==50){cam.fov=50;cam.updateProjectionMatrix()}m.inp.mx=m.inp.mz=0;W.demo=(W.demo||0)+dt;m.user.user=false;m.step(dt);if(m.state==='goal'&&m.st>4)m.kickoff(0);if(m.state==='half'||m.state==='full'){m.half=1;m.clock=0;m.kickoff(0)}m.ev.length=0;bodies(dt);ballView(dt)}
  else if(W.rep){m.ev.length=0;repStep(dt);hud(dt)}
  else if(W.intro){if(capT>0&&(capT-=dt)<=0)$('cap').classList.remove('on');introStep(dt);if(W.fr%60===0)screenDraw()}
  else{control(dt);m.step(dt);drama();events();bodies(dt);camera(dt);ballView(dt);hud(dt);if(m.state==='play'||m.state==='goal')record(dt);if(W.after>0&&(W.after-=dt)<=0){const f=W.next;W.next=null;f&&f()}}
  // the mood of the crowd follows the ball
  const b=m.ball,da=m.mode==='pk'?.4:cl((b.x*m.dir[0]-14)/38,0,1),dz=m.mode==='pk'?.4:cl((b.x*m.dir[1]-14)/38,0,1);W.ex+=((.14+.42*da)-W.ex)*dt*.32;W.exA+=((.14+.5*dz)-W.exA)*dt*.32;st.update(T0,dt,W.ex,W.exA);if(mode==='play'){const me_=me();sfx.crowd(cl(Math.max(W.ex,W.exA*.5),0,1),hy(me_.vx,me_.vz))}
  W.goals.update(dt);cam.getWorldDirection(F);const fl=hy(F.x,F.z)||1;tmp.copy(cam.position);const far=mode==='menu'||W.rep||W.intro;if(far){tmp.set(b.x,0,b.z);if(W.intro)tmp.set(-4,0,LZ);if(W.rep)tmp.copy(W.ball.position);F.set(0,0,0)}else F.set(F.x/fl,0,F.z/fl);W.sky.follow(tmp,F);W.sky.update(T0,cam.position);const U=W.pitch.U;U.uCam.value.copy(cam.position);cam.getWorldDirection(dirV);U.uFw.value.set(dirV.x,dirV.z);W.st.staff(cam.position,dirV);U.uT.value=T0;U.uBalls.value.set(W.ball.position.x,W.ball.position.z,0,0);contacts();if(W.pitch.blades)W.pitch.blades.visible=cam.position.y<4;
  // the long lens of the line-up and the replays lets the stands melt away
  {const k=W.intro?1.7:W.rep?(W.rep.cut?1.5:1.0):.62;post.U.rad.value+=(k-post.U.rad.value)*Math.min(1,dt*6);post.U.dof.value=W.intro||W.rep?1:.8;FAR.value=W.intro?1:0}
  post.U.time.value=T0%10;if(draw){r.shadowMap.autoUpdate=lean<1||(W.fr&1)===0;if(W.pitch.blades)W.pitch.blades.geometry.instanceCount=QUAL[set.q].grass*(lean>1?.5:1)|0;post.render(W.scene,cam)}}

// ---------- menus
const flagURL={};const crest=t=>{if(t.flag)return`<img class="fl" alt="" src="${flagURL[t.id]??=paintFlag(t.flag,96,64).toDataURL()}">`;const a=hex(t.kit.c1),b=hex(t.kit.c2);return`<svg viewBox="0 0 30 34" aria-hidden="true"><path d="M2 2h26v15c0 8-7 12-13 15C9 29 2 25 2 17z" fill="${a}" stroke="${b}" stroke-width="2.500"/><text x="15" y="19.500" font-size="12.500" font-weight="900" text-anchor="middle" fill="${b}" font-family="Saira Condensed,Arial">${t.kit.mono}</text></svg>`};
const VIEWS=[['tv','ふつう'],['back','後ろから'],['eye','一人称']];
const OPT=[['mode','遊びかた',[['match','試合'],['pk','PK戦']]],['view','視点',VIEWS],['role','ポジション',[[9,'FW'],[8,'左ウイング'],[10,'右ウイング'],[7,'MF'],[3,'DF']]],['len','時間',[[60,'1分×2'],[120,'2分×2'],[240,'4分×2']]],['sky','天気',[['night','ナイター'],['day','昼'],['rain','雨']]],['level','強さ',[[0,'弱い'],[1,'ふつう'],[2,'強い']]],['form','並び',[['auto','クラブどおり'],...Object.keys(FORMS).map(f=>[f,f])]],['style','攻めかた',[['auto','クラブどおり'],...Object.entries(STYLES).map(([k,x])=>[k,x.n])]],['press','守りかた',[['auto','クラブどおり'],...Object.entries(PRESS).map(([k,x])=>[k,x.n])]],['off','オフサイド',[[1,'あり'],[0,'なし']]],['q','画質',[['low','軽い'],['mid','ふつう'],['high','きれい']]]];
const keep={};if(!TEAMS[set.a]||!TEAMS[set.b])set.a=0,set.b=1;let dirty=null;function menu(){for(const[id,k]of[['pa','a'],['pb','b']]){const lg=TEAMS[set[k]].lg;$(id).innerHTML=`<div class="tabs">${LEAGUES.map(([v,n])=>`<button data-l="${v}" aria-pressed="${v===lg}">${n}</button>`).join('')}</div><div class="list">${TEAMS.map((t,i)=>t.lg!==lg?'':`<button data-i="${i}" aria-pressed="${set[k]===i}">${crest(t)}<span>${t.n.replace('・','・<wbr>')}</span><em>${t.power}</em></button>`).join('')}</div>`;{const L=$(id).lastElementChild,x=L.querySelector('[aria-pressed=true]');L.scrollTop=keep[k]??Math.max(0,x.offsetTop-L.offsetTop-94)}$(id).onclick=e=>{const x=e.target.closest('button');if(!x)return;let i;if(x.dataset.l){if(x.dataset.l===TEAMS[set[k]].lg)return;i=TEAMS.findIndex((t,n)=>t.lg===x.dataset.l&&n!==set[k==='a'?'b':'a']);keep[k]=0}else{i=+x.dataset.i;keep[k]=$(id).lastElementChild.scrollTop}set[k]=i;const o=k==='a'?'b':'a';if(set[o]===i){const L=TEAMS.map((t,n)=>n).filter(n=>TEAMS[n].lg===TEAMS[i].lg);set[o]=L[(L.indexOf(i)+1)%L.length];keep[o]=undefined}saveMenu(true)}}
  const hs=squadOf(TEAMS[set.a]),row_=O=>O.map(([k,l,o])=>k==='role'&&set.mode==='pk'||/^(len|off|form|style|press)$/.test(k)&&set.mode==='pk'?'':`<div class="row"><span>${l}</span><div class="seg" data-k="${k}">${o.map(([v,n],i)=>`<button data-i="${i}" aria-pressed="${set[k]===v}">${n}</button>`).join('')}${k==='role'?`<small>${hs.P[set.role].num} ${hs.P[set.role].n}${hs.P[set.role].tr?`　${hs.P[set.role].tr}`:''}</small>`:''}</div></div>`).join(''),pl=['form','style','press'],top=['mode','view','level'],om=$('opts').querySelector('.more')?.open,op=$('opts').querySelector('.pl')?.open,oq=$('opts').querySelector('.xi')?.open;$('opts').innerHTML=row_(top.map(k=>OPT.find(o=>o[0]===k)))+`<details class="more"${om?' open':''}><summary>詳細設定</summary><div class="plan">`+row_(OPT.filter(o=>!pl.includes(o[0])&&!top.includes(o[0])))+(set.mode==='pk'?'':`${hs.bench?`<details class="xi"${oq?' open':''}><summary>先発を決める</summary><div id="xi"></div></details>`:''}<details class="pl"${op?' open':''}><summary>作戦を決める</summary><div class="plan">${row_(OPT.filter(o=>pl.includes(o[0])))}</div></details>`)+'</div></details>';if($('xi'))squadUI($('xi'),hs.P,hs.bench,null,'先発と控えを1人ずつ押すと入れ替わります。',(i,j)=>{const o=[...hs.P,...hs.bench].map(d=>d.num);[o[i],o[11+j]]=[o[11+j],o[i]];set.xi={...set.xi,[hs.id]:o};saveMenu(true)});$('opts').onclick=e=>{const x=e.target.closest('button');if(!x)return;const k=x.parentNode.dataset.k;if(!k)return;set[k]=OPT.find(o=>o[0]===k)[2][+x.dataset.i][0];saveMenu(k==='sky'||k==='q')}}
function saveMenu(re){store.set('set',set);sfx.ui();const s=$('menu').scrollTop;menu();$('menu').scrollTop=s;if(re){dirty=true}}
const KEYS=touch?[['左のスティック','走る（大きく前へ倒すとダッシュ）'],['右上のボタン','ボールを持つと「浮き球」、持っていないと「呼ぶ」と「交代」に変わる'],['ワンツー','パスしたあと、すぐにもう一度「パス」。前へ走ると戻ってくる'],['視点ボタン','右上。ふつう・後ろから・一人称を切り替える'],['横を向いてシュート','ゴールへ巻いていく'],['ゴールに背を向けてシュート','近くならヒールキック'],['浮いた球にタイミングよくシュート','ゴール前で横か後ろを向いていると、オーバーヘッド'],['かわす','相手の動きを見て、ダブルタッチ、エラシコ、キックフェイント、緩急、シザース、ルーレットなどを自動で選ぶ。スティックを横に倒すと、そちらへ抜ける'],['シュートをためて「奪う」','キックフェイント'],['離すとき横／後ろ','横は巻くシュート、後ろはループ'],['ボールが来る前に打つ','高さに合わせてボレー、ヘディング、オーバーヘッド'],['右側をなぞる','見まわす'],['シュート 長押し','力をためて、離して打つ'],['パス','軽く押すと近くの味方へ、長く押すほど遠くの味方へロングパス'],['パス・浮き球の向き','スティックを倒しているほうの味方へ（「一人称」では見ているほう）'],['視点','自動でボールを追う。ボールを持つとゴールのほうを向く'],['奪う','軽く押すとタックル。押しっぱなしでプレス（自動で追いかけて奪いに行き、近くの味方も寄せる）。味方のボールのときは、押しているあいだボールの近くへ走る'],['呼ぶ','パスを要求'],['交代','ボールに近い味方へ乗り移る'],['視点「ふつう」','全員を自分で操作。ボールを持った選手やパスの受け手へ自動で移る。キーパー、スローイン、コーナー、ゴールキックも自分で決める'],['走りながら急に向きを変える','踏ん張って切り返す。近くの相手を置き去りにできる']]:[['W A S D ＋ マウス','走る・見まわす'],['Shift','ダッシュ'],['左クリック 長押し','力をためて、離してシュート'],['右クリック / E','見ているほうの味方へパス。軽く押すと近くへ、長押しでロングパス'],['Q','浮き球'],['パスのあと、すぐもう一度パス','ワンツー。前へ走ると戻ってくる（F / 中クリックでも）'],['V','視点の切り替え（ふつう・後ろから・一人称）'],['横を向いてシュート','ゴールへ巻いていく'],['ゴールに背を向けてシュート','近くならヒールキック'],['浮いた球にタイミングよくシュート','ゴール前で横か後ろを向いていると、オーバーヘッド'],['Space','タックル。押しっぱなしでプレス'],['ボールを持って Space','相手の動きを見て、ダブルタッチ、エラシコ、キックフェイント、緩急、シザース、ルーレットなどを自動で選ぶ。A・Dを押すと、そちらへ抜ける'],['ためている間に Space','キックフェイント'],['離すとき A・D / S','巻くシュート / ループシュート'],['ボールが来る前に打つ','高さに合わせてボレー、ヘディング、オーバーヘッド'],['1・2・3 / 4 / 5','守備的・バランス・攻撃的 / 守りかた / 並び'],['R','パスを要求'],['Tab','ボールに近い味方へ乗り移る'],['視点「ふつう」','全員を自分で操作。ボールを持った選手やパスの受け手へ自動で移る。キーパー、スローイン、コーナー、ゴールキックも自分で決める'],['走りながら急に向きを変える','踏ん張って切り返す。近くの相手を置き去りにできる'],['C','押している間ボールを見る'],['Esc','一時停止']];
const kt='<table class="kt">'+KEYS.map(k=>`<tr><td>${k[0]}</td><td>${k[1]}</td></tr>`).join('')+'</table>';$('keys').innerHTML=kt;$('keys2').innerHTML=kt;
async function play(){view(set.view);audioStart();sfx.volume(set.vol);lock();$('menu').hidden=true;$('result').hidden=true;$('pause').hidden=true;paused=false;await build();mode='play';playing=true;$('hud').hidden=false;$('touch').hidden=!touch;$('skip').hidden=true;$('radar').hidden=false;$('cross').hidden=false;pkbar();W.locked=!!document.pointerLockElement;snapYaw();inp.act=null;inp.charge=inp.buf=null;eye.set(0,-9,0);if(W.m.mode!=='pk'&&W.H.id==='jpn'&&W.introDone!==set.a)startIntro();else if(W.m.mode!=='pk'){sfx.whistle('long');say(`${W.H.n} 対 ${W.A.n}、キックオフ`,3)}lastT=performance.now()/1000}
function pause(v){if(!playing||mode!=='play'||!$('result').hidden)return;paused=v;$('pause').hidden=!v;if(v){tacPanel();subPanel()}sfx.pause(v);if(v){for(const k in K)K[k]=0;inp.act=null;inp.charge=null;document.exitPointerLock&&document.pointerLockElement&&document.exitPointerLock();$('resume').focus()}else lock()}
function result(){const m=W.m;playing=false;document.exitPointerLock&&document.pointerLockElement&&document.exitPointerLock();$('hud').hidden=true;$('touch').hidden=true;const[a,b]=m.score;$('rt').textContent=a>b?'勝利':a<b?'敗戦':'引き分け';$('rs').innerHTML='<small></small><span></span><small></small>';const q=$('rs').children;q[0].textContent=W.H.n;q[1].textContent=`${a} - ${b}`;q[2].textContent=W.A.n;
  $('rd').textContent='';if(m.mode!=='pk'){const T_=m.poss[0]+m.poss[1]||1,R=[[Math.round(m.poss[0]/T_*100)+'%','ボール支配率',Math.round(m.poss[1]/T_*100)+'%'],[m.shots[0],'シュート',m.shots[1]],[m.on[0],'枠内',m.on[1]],[m.fouls[0],'ファウル',m.fouls[1]]];const t=document.createElement('table');for(const x of R){const tr=t.insertRow();x.forEach(v=>tr.insertCell().textContent=v)}for(const g of m.goals){const tr=t.insertRow();[g.t===0?g.min+"'":'',g.p.d.n+(g.own?'（OG）':''),g.t===1?g.min+"'":''].forEach(v=>tr.insertCell().textContent=v)}$('rd').append(t)}
  $('result').hidden=false;if(a>b)sfx.roar(1);$('again').focus()}
async function toMenu(){if(W.intro)endIntro();W.introDone=undefined;playing=false;paused=false;mode='menu';sfx.pause(false);$('pause').hidden=true;$('result').hidden=true;$('hud').hidden=true;$('touch').hidden=true;$('fade').style.opacity=0;post.U.blur.value=0;W.men.forEach(x=>{if(x.p)x.setSelf(false)});W.rep=null;W.after=0;W.m.mode='match';W.m.half=1;W.m.clock=0;W.m.dir=[1,-1];W.m.kickoff(0);$('menu').hidden=false;sfx.crowd(.05);menu()}
$('play').onclick=play;$('again').onclick=play;$('menuB').onclick=toMenu;$('quit').onclick=toMenu;$('resume').onclick=()=>pause(false);$('pauseB').onclick=()=>pause(true);$('skip').onclick=skipRep;
for(const k of['sens','vol']){$(k).value=set[k];$(k).oninput=e=>{set[k]=+e.target.value;store.set('set',set);if(k==='vol')sfx.volume(set.vol)}}$('assist').checked=set.assist;$('assist').onchange=e=>{set.assist=e.target.checked;store.set('set',set)};document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause(true)});
// over the shoulder, or out of his eyes: may be changed in the middle of a match
function view(v){set.view=v;VIEW.eye=v==='eye';VIEW.tv=v==='tv';if(W&&W.m&&playing){snapYaw();inp.last=-9}store.set('set',set);for(const b of $('view').children)b.setAttribute('aria-pressed',b.dataset.v===v);$('viewB').lastElementChild.textContent={tv:'ふつう',back:'後ろ',eye:'一人称'}[v];if(W){W.men.forEach(x=>{if(x.p&&x.o.self)x.setSelf(true)});W.ba=undefined}}
$('view').onclick=e=>{const b=e.target.closest('button');if(b)view(b.dataset.v)};const nextView=()=>{if(!playing||paused||W.rep||W.intro)return;const v=VIEWS[(VIEWS.findIndex(q=>q[0]===set.view)+1)%3];view(v[0]);say(`視点：${v[1]}`,1.4);sfx.ui()};$('viewB').onclick=nextView;addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat)nextView()});view(set.view);
menu();if(Q.has('shot'))window.G={r,get post(){return post},get W(){return W},set,step,play,cam,inp,K,press,release,result,toMenu,replay,build,me};
const mo=set.mode;set.mode='match';build().then(()=>{set.mode=mo;W.men.forEach(x=>x.p&&x.setSelf(false));W.m.user.user=false;if(!Q.has('shot'))requestAnimationFrame(frame);window.READY=1}).catch(e=>console.error(e));
