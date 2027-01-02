// The football itself: ball physics, players, tactics, rules. No graphics here, so it also runs under node (see tools/check.mjs).
import {PX,PZ,GW,GH,GD,BR,G,PD,air as airV,roll,bounceY,flyTo,path} from './flight.js';
import {FORMS,STYLES,PRESS,MIND,plan,tactics} from './tactics.js';
import {skills,FEINTS} from './skills.js';
import {mental} from './mental.js';
export {PX,PZ,GW,GH,GD,BR};
const TAU=Math.PI*2,sst=(a,b,x)=>{const t=x<a?0:x>b?1:(x-a)/(b-a);return t*t*(3-2*t)},cl=(x,a,b)=>x<a?a:x>b?b:x,hy=Math.hypot,mix=(a,b,t)=>a+(b-a)*t;
export const adiff=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const beh_=(p,w)=>Math.cos(adiff(Math.atan2(p.sx,p.sz),w.yaw))>.5; // from behind
export class Match{
  constructor(o){Object.assign(this,{half:1,clock:0,halfLen:o.halfLen||150,score:[0,0],state:'kickoff',t:0,st:0,ev:[],rnd:o.rnd||Math.random,wet:o.wet||0,level:o.level??1,offside:o.offside??true,mode:o.mode||'match',last:null,dead:null,call:0,poss:[0,0],shots:[0,0],on:[0,0],fouls:[0,0],goals:[],hush:0});
    this.T=[o.home,o.away];this.tac=[{...plan(o.home),...(o.plans?.[0]||{})},{...plan(o.away),...(o.plans?.[1]||{})}];this.my=o.my??0;this.dir=[1,-1];this.ball={x:0,y:BR,z:0,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,owner:null,lastT:0,lastP:null,held:null,spin:0,inNet:0};
    this.bn=[[...(o.home.bench||[])],[...(o.away.bench||[])]];this.subs=[0,0];
    this.P=[];for(let t=0;t<2;t++)for(let i=0;i<11;i++){const d=this.T[t].P[i];this.P.push({t,i,d,men:this.base(d,i),men0:this.base(d,i),en:1,wrong:0,a:this.quality(d,i),gk:i===0,x:0,z:0,vx:0,vz:0,yaw:0,st:1,cool:0,think:this.rnd()*.4,kick:null,act:null,slide:0,down:0,dive:null,tx:0,tz:0,run:0,yel:0,face:null,jump:0})}
    this.user=this.P[this.my*11+(o.role??9)];this.user.user=true;this.inp={mx:0,mz:0,sprint:false,yaw:0,pitch:0};
    if(this.mode==='pk')this.startPK();else this.kickoff(o.first??(this.rnd()<.5?0:1))}
  /** qualities that follow from the four on his card, his place and his height; some men have their own */
  quality(d,i){const role=i===0?0:i<5?1:i<8?2:3,z=(i*7+d.num*3)%9-4;return{dri:cl(d.pace*.30+d.pass*.45+d.shot*.25+(role===3?6:role===2?2:-6),30,98),tec:cl(d.shot*.65+d.pass*.35+(role===3?3:0),30,98),jmp:cl(58+(role===1&&i>1&&i<4?20:i===9?17:role===0?16:5)+z*2.2,45,96),sta:cl(70+(role===2?14:role===1?8:4)+z*1.8,55,97),tall:d.h?(d.h-181)*.01:0,...d.x}}
  emit(n,o={}){this.feel(n,o);this.ev.push({n,...o})}
  team(t){return this.P.slice(t*11,t*11+11)}
  goalX(t){return this.dir[t]*PX}                          // the goal team t attacks
  // ------------------------------------------------ restarts
  form(p,push=0){const f=FORMS[this.tac[p.t].form][p.i],d=this.dir[p.t];return[f[0]*d*PX*.93+push*d,f[1]*30*d]}
  place(p,x,z,yaw){p.x=x;p.z=z;p.vx=p.vz=0;p.yaw=yaw??Math.atan2(-x,-z);p.kick=null;p.act=null;p.slide=0;p.down=0;p.dive=null;p.acro=null;p.fx=null;p.ret=null;p.rel=null;p.heelT=0;p.cut=null;p.wrong=0;p.burst=0;p.jump=0;p.tx=x;p.tz=z;p.cool=0}
  still(x,z){const b=this.ball;Object.assign(b,{x,y:BR,z,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,owner:null,held:null,inNet:0,out:0})}
  kickoff(t){for(const p of this.P)p.two=0;this.state='kickoff';this.st=0;this.ko=t;this.still(0,0);for(const p of this.P){let[x,z]=this.form(p);const d=this.dir[p.t];x=p.i===0?-d*(PX-3):d*Math.min(-1.2,x*d*.62-6);if(p.t===t){if(p.i===9){x=-d*.62;z=-d*.66}if(p.i===7){x=-d*3;z=5*d}}else if(hy(x,z)<9.8)x=-d*10.2;this.place(p,x,z,d>0?Math.PI/2:-Math.PI/2)}this.offP=null;this.emit('reset')}
  setDead(type,t,x,z,o={}){if(this.state!=='play')return;this.state='dead';this.st=0;const b=this.ball;this.dead={type,t,x,z,ready:false,...o};this.order=null;this.keep=0;b.owner=null;for(const p of this.P){p.kick=null;p.acro=null;p.fx=null;p.ret=null;p.wrong=0;p.run=0}this.offP=null;this.call=0;
    const M=this.team(t).filter(p=>!p.gk);let k;if(type==='goalkick')k=this.team(t)[0];else k=M.reduce((a,p)=>hy(p.x-x,p.z-z)<hy(a.x-x,a.z-z)?p:a);
    if(type==='pen'||(type==='free'&&t===this.my&&hy(this.goalX(t)-x,z)<32))k=t===this.my?this.user:this.team(t)[9];
    else if(k.user)k=M.filter(p=>!p.user).reduce((a,p)=>hy(p.x-x,p.z-z)<hy(a.x-x,a.z-z)?p:a);
    this.dead.k=k;this.emit('dead',{type,t,k,...o})}
  setup(){const D=this.dead,b=this.ball,s=this.dir[D.t];this.still(D.x,D.z);D.set=true;const k=D.k,gx=this.goalX(D.t);
    const aim=D.type==='pen'?0:Math.atan2(gx-D.x,-D.z);const dx=gx-D.x,dz=-D.z,l=hy(dx,dz)||1;
    if(k.user||D.type==='pen'){const r=D.type==='pen'?3:3.2;this.place(k,D.x-dx/l*r,D.z-dz/l*r,Math.atan2(dx,dz));this.inp.yawSet=Math.atan2(dx,dz)}
    if(D.type==='pen'){for(const p of this.P){if(p===k)continue;if(p.gk&&p.t!==D.t){this.place(p,gx-s*.3,0,Math.atan2(-s,0));continue}if(p.gk)continue;this.place(p,gx-s*(18+this.rnd()*4),(this.rnd()-.5)*34,Math.atan2(s,0))}}
    if(D.type==='free'&&l<34){const W=this.team(1-D.t).filter(p=>!p.gk).sort((a,c)=>hy(a.x-D.x,a.z-D.z)-hy(c.x-D.x,c.z-D.z)).slice(0,l<27?4:2);W.forEach((p,i)=>{const o=(i-(W.length-1)/2)*.62;this.place(p,D.x+dx/l*9.2-dz/l*o,D.z+dz/l*9.2+dx/l*o,Math.atan2(-dx,-dz));p.wall=1})}}
  // ------------------------------------------------ kicking
  strike(p,v,o={}){const b=this.ball;this.lng=!!o.lng;this.sht=!!o.sht;this.shtT=this.t;b.owner=null;b.held=null;b.vx=v[0];b.vy=v[1];b.vz=v[2];if(b.y<BR+.01&&v[1]>.05)b.y=BR+.005;const s=hy(v[0],v[2])||1;const c=o.curl||0;b.wy=c;b.wx=v[2]/s*(o.back||0);b.wz=-v[0]/s*(o.back||0);b.lastT=p.t;b.lastP=p;p.cool=p.gk?1.2:o.cool||.45;if(p.gk){p.rel=null;this.guard={t:p.t,till:this.t+1.1}}this.markOff(p);this.aim=o.to||null;if(o.to){o.to.recv=o.recv||2.2}for(const q of this.P)if(q.ret&&q!==o.to)q.ret=null;this.order=null;if(p===this.keepM||p.t!==this.my)this.keep=0;p.fx=null;p.long=0;this.emit('kick',{p,sp:hy(...v),shot:o.shot,sty:o.sty,pow:o.pow});
    if(o.shot){this.shots[p.t]++;this.shot={p,t:this.t}}if(this.state==='dead'||this.state==='kickoff'){this.state='play';this.dead=null;this.P.forEach(q=>q.wall=0);if(o.noOff)this.offP=null}}
  markOff(p){this.offP=null;if(!this.offside||this.dead&&/corner|throw|goalkick/.test(this.dead.type))return;const s=this.dir[p.t],O=this.team(1-p.t).map(q=>q.x*s).sort((a,b)=>b-a),L=Math.max(O[1],this.ball.x*s,0);this.offP={t:p.t,L:this.team(p.t).filter(q=>q!==p&&q.x*s>L+.35)}}
  /** plays the clip so that the foot meets the ball after `dly` seconds, then runs fn */
  swing(p,clip,dly,fn){if(p.kick)return;p.kick={t:dly,fn};p.act={n:clip,dly,id:(p.aid=(p.aid||0)+1)}}
  err(p,k){const near=this.press(p);return(this.rnd()+this.rnd()-1)*k*(this.weak(p)?2.8:1)*(1+(near<2?.7:near<3.2?.25:0))*(1-.55*this.mood(p))}
  press(p){let m=99;for(const q of this.team(1-p.t))if(!q.down){const d=hy(q.x-p.x,q.z-p.z);if(d<m)m=d}return m}
  /** what spoils a shot: distance, a man close by, running flat out, tired legs, too much power, a twisted body */
  shotErr(p,d,pow,to){const v=hy(p.vx,p.vz),tw=Math.abs(adiff(to,p.yaw));return(1.25-p.d.shot/100)*d*.105*(pow>.92?1.7:pow>.45&&pow<.80?.72:1)*(1+Math.max(0,v-6.5)*.16)*(1.30-.30*p.en)*(1+Math.max(0,tw-.7)*.6)}
  shootAt(p,x,y,z,pow,o={}){const v=o.chip?null:(o.v||mix(17,33,pow))*(.90+p.d.shot/900),dl=o.dly??.16;p.sty=o.act?{k:o.act,t:0,T:dl,s:o.side||1}:pow>.5&&!o.chip?{k:'full',t:0,T:dl,s:1}:null;this.swing(p,o.act==='heel'?'pass':pow>.35&&!o.chip?'shoot':'drive',dl,()=>{const b=this.ball,d=hy(x-b.x,z-b.z),k=(o.err??1)*this.shotErr(p,d,pow,Math.atan2(x-b.x,z-b.z)),ez=this.err(p,k),ey=this.err(p,k*.62);const c=o.curl??((z-b.z)>0?-1:1)*18*(1-pow*.5),back=o.chip?7:-6;const f=flyTo(b,x,Math.max(.12,y+ey),z+ez,o.chip?{ang:cl(.95-d*.012,.55,.88),back}:{v,curl:c,back});this.strike(p,f.V,{shot:true,curl:o.chip?0:c,back,noOff:true,sty:o.act,pow})})}
  passTo(p,m,o={}){this.swing(p,'pass',o.dly??.13,()=>this.passFire(p,m,o))}
  lobV(x,z,d){const b=this.ball;return flyTo(b,x,.4,z,{ang:cl(.80-d*.006,.50,.75),back:5}).V}
  mu(){return this.wet?.062:.080}
  // ------------------------------------------------ the user
  /** what the user would pass to, looking along yaw */
  /** whom the buttons move. all: he plays the whole team, so it is whoever has the ball: also the keeper, the thrower, the man at the corner flag */
  ctl(){if(!this.all||this.mode==='pk')return this.user;const b=this.ball,D=this.dead;if(this.state==='dead')return D&&D.t===this.my?D.k:this.user;if(this.state==='kickoff')return this.ko===this.my?this.team(this.ko)[9]:this.user;return this.state==='play'&&b.held&&b.held.gk&&b.held.t===this.my?b.held:this.user}
  /** control goes with the ball: to the man who has it, to the one it is played to, and without it to the one best placed */
  follow(dt){const b=this.ball,u=this.user,o=b.owner;this.swT=(this.swT||0)+dt;if(this.state!=='play'||b.held||u.kick||u.acro)return;if((this.keep||0)>this.t){const k=this.keepM;if(k.ret||k.kick)return;this.keep=0} // a one-two: he stays with the man who runs

    if(o&&o.t===u.t){if(o!==u&&!o.gk)this.take(o);return}
    const a=this.aim;if(!o&&a&&a.t===u.t&&!a.gk&&a.recv>0){if(a!==u)this.take(a);return}
    if(this.swT<(u.down>0?.3:1.1)||u.slide||this.inp.press&&this.swT<2.2)return;const gx=-this.dir[u.t]*PX,L=this.team(u.t).filter(p=>!p.gk&&!p.down&&!p.slide&&!(p.wrong>0));
    const f=p=>{if(!o)return this.eta(p).t*7;const dx=gx-b.x,dz=-b.z,l=hy(dx,dz)||1;return hy(b.x+dx/l*1.6-p.x,b.z+dz/l*1.6-p.z)};let n=null,nv=1e9;for(const p of L){const v=f(p);if(v<nv){nv=v;n=p}}
    if(n&&n!==u&&f(u)>nv+(u.down>0?0:o?4.5:3))this.take(n)}
  take(p){this.swT=0;this.switchTo(p)}
  /** he decides for the man with the ball in his hands or at a restart */
  direct(c,kind,pow){if(this.state==='kickoff'){if(this.st<1||this.koD||c.kick)return false;const{m,long}=this.passFor(kind,pow,c);if(!m)return false;this.koD=1;this.passTo(c,m,{dly:.12,err:.3,lob:long||kind==='lob',lng:long});this.emit('whistle',{k:'start'});return true}
    if(c.rel||c.dive||c.down||c.kick||this.order)return false;if(kind==='thru')kind='long';const q=this.passFor(kind==='shoot'?'long':kind,pow,c);this.order={kind,pow,m:q.m,long:q.long||kind!=='pass'};return true}
  /** out on the wing, near enough to cross */
  wing(p){return p.x*this.dir[p.t]>PX-27&&Math.abs(p.z)>14.5}
  /** the shooting button crosses from there, unless he looks at the goal through his own eyes */
  wantCross(u=this.user){const I=this.inp;return this.state==='play'&&this.mode!=='pk'&&this.ball.owner===u&&this.wing(u)&&(!!I.back||Math.abs(adiff(Math.atan2(this.goalX(u.t)-u.x,-u.z),I.yaw))>.30)}
  /** a cross: to the near post, the middle or the far post, where a team-mate can be when the ball comes down and the fewest defenders are. pow: a tap is driven low and hard, a long press hangs in the air. pick: -1 the far post, 1 the near one */
  cross(p,pow,o={}){const s=this.dir[p.t],gx=this.goalX(p.t),sg=Math.sign(p.z)||1;this.swing(p,'drive',o.dly??.16,()=>{const b=this.ball,low=pow<.22,y=low?.75:1.75,cu=low?0:s*sg*(p.x*s>PX-9?-1:1)*(8+pow*8);let B=null;
      for(const[k,dx,dz]of[[1,5.5,sg*3.4],[0,9.5,-sg*.6],[-1,6.8,-sg*5.4]]){const x=gx-s*dx,z=dz,f=flyTo(b,x,y,z,{ang:low?.17:mix(.36,.62,pow),curl:cu,back:2});let m=null,mt=9;for(const q of this.team(p.t)){if(q===p||q.gk||q.down)continue;const t=Math.max(0,hy(x-q.x-q.vx*.2,z-q.z-q.vz*.2)-.6)/(this.vmax(q)*.88);if(t<mt){mt=t;m=q}}if(!m)continue;
        let d=9;for(const q of this.team(1-p.t))if(!q.gk&&!q.down)d=Math.min(d,hy(q.x-x,q.z-z));const v=-Math.max(0,mt-f.t)*3+Math.min(d,4)*.22+(o.pick===k?1.6:0)+(k===1?.05:0)+this.rnd()*.25;if(!B||v>B.v)B={v,m,x,z,t:f.t}}
      if(!B)return;const e=(1.25-p.d.pass/100)*(o.err??1)*(this.weak(p)?2:1),f=flyTo(b,B.x+(this.rnd()+this.rnd()-1)*e*4,y+(this.rnd()-.5)*e*.8,B.z+(this.rnd()+this.rnd()-1)*e*5,{ang:low?.17:mix(.36,.62,pow),curl:cu,back:2});
      this.boxT=this.t+f.t+.7;this.boxO=p;this.claim=this.rnd()<(low?.10:.14+.42*pow)*(this.level===0&&p.t===this.my?.5:1);this.strike(p,f.V,{to:B.m,curl:cu,back:2,recv:f.t+.7,noOff:false});this.emit('cross',{p,m:B.m,low})})}
  /** who goes into the box for it: the four nearest, each to a place of his own */
  boxRun(p,own){const s=this.dir[p.t],b=this.ball;if(own&&own.t===p.t&&!own.gk&&own.x*s>PX-32&&Math.abs(own.z)>12.5){this.boxO=own;this.boxT=this.t+.3}
    const o=this.boxO;if(!o||o.t!==p.t||!(this.boxT>this.t)||p===o||p.i<5)return null;if(this.boxF!==this.t){this.boxF=this.t;this.boxL=this.team(p.t).filter(q=>!q.gk&&q!==o&&q.i>4&&!q.down).sort((a,c)=>hy(a.x*s-PX+9,a.z)-hy(c.x*s-PX+9,c.z)).slice(0,4).sort((a,c)=>(c.z-a.z)*(Math.sign(o.z)||1))}
    const k=this.boxL.indexOf(p),n=this.boxL.length,sg=Math.sign(o.z)||1;if(k<0)return null;const S=[[5.5,3.4],[9.5,0],[6.8,-5.4],[15.5,-1]][n>3&&k===2?3:n>3&&k===3?2:k],w=b.owner===o&&!o.kick?4.5:0;return[PX-S[0]-w,S[1]*sg]}
  passPick(yaw,wide=.62,u=this.user){let best=null;for(const m of this.team(u.t)){if(m===u||m.down)continue;const dx=m.x-u.x,dz=m.z-u.z,d=hy(dx,dz);if(d<3||d>48)continue;const a=Math.abs(adiff(Math.atan2(dx,dz),yaw));if(a>wide)continue;const s=a*3.2+Math.abs(d-15)*.012+(1-this.lane(u,m.x,m.z,u.t))*.35+(m.gk?.6:0);if(!best||s<best.s)best={m,s}}return best&&best.m}
  /** a ball the keeper has just played is nobody else's yet: opponents must let it go */
  guarded(p){const g=this.guard;return!!g&&this.t<g.till&&g.t!==p.t}
  canKick(){const u=this.user,b=this.ball;return b.owner===u||(this.state!=='play'?this.dead&&this.dead.k===u&&this.dead.set:!b.held&&hy(b.x-u.x,b.z-u.z)<1.5&&b.y<.6&&u.cool<=0&&!b.owner&&!this.guarded(u))}
  /** o: curl -1..1 (bend), chip, two (one-two) */
  /** whom a pass finds: a tap the man close by, a long press one further away the longer it is held */
  /** a flick of the long button: which runner can be sent into the space that way, and where he has to run */
  thruFor(yaw,u=this.user,short){const sx=Math.sin(yaw),sz=Math.cos(yaw);let B=null;for(const m of this.team(u.t)){if(m===u||m.down||m.gk)continue;const top=this.vmax(m)*.86,T=short?.9:1.5,x=cl(m.x+m.vx*.3+sx*top*T*.8,-PX+2,PX-2),z=cl(m.z+m.vz*.3+sz*top*T*.8,-PZ+2,PZ-2),dx=x-u.x,dz=z-u.z,d=hy(dx,dz);if(d<(short?4:7)||d>(short?30:55))continue;const a=Math.abs(adiff(Math.atan2(dx,dz),yaw));if(a>.85)continue;
      let off=0;if(this.offside){const s=this.dir[u.t],O=this.team(1-u.t).map(q=>q.x*s).sort((p,q)=>q-p);if(m.x*s>Math.max(O[1],this.ball.x*s,0)+.3)off=1}let f=9;for(const q of this.team(1-u.t))if(!q.gk)f=Math.min(f,hy(q.x+q.vx*.5-x,q.z+q.vz*.5-z));const v=-a*2.6-Math.abs(d-(short?13:28))*(short?.06:.035)+Math.min(f,7)*.13-off*2.2;if(!B||v>B.v)B={m,v,x,z,d,rv:[sx*top,sz*top]}}
    if(B)B.lob=short?this.lane(u,B.x,B.z,u.t)<.22:B.d>27||this.lane(u,B.x,B.z,u.t)<.55;return B}
  passFor(kind,pow,u=this.ctl(),short){const yaw=this.aimYaw(u),w=this.inp.back&&(this.state==='play'||u!==this.user)?.95:.62;if(kind==='thru'){const B=this.thruFor(pow,u,short);return{m:B&&B.m,long:!!B&&B.lob,B}}if(kind==='lob')return{m:this.passPick(yaw,w,u),long:false};
    const long=kind==='long',want=mix(19,46,cl(pow/.85,0,1));const OL=long&&this.offside&&this.state==='play'?Math.max(this.team(1-u.t).map(q=>q.x*this.dir[u.t]).sort((a,b)=>b-a)[1],this.ball.x*this.dir[u.t],0)+.25:99;let best=null,bs=1e9;for(const m of this.team(u.t)){if(m===u||m.down)continue;const dx=m.x-u.x,dz=m.z-u.z,d=hy(dx,dz);if(d<(long?14:2.5)||d>62)continue;const a=Math.abs(adiff(Math.atan2(dx,dz),yaw));
      if(long&&a>1.5)continue;let free=9;if(long)for(const q of this.team(1-u.t))free=Math.min(free,hy(q.x-m.x,q.z-m.z));const s=long?a*1.8+(a>w?2:0)-Math.min(free,7)*.2+Math.abs(d-want)*.10+(m.x*this.dir[u.t]>OL?2.2:0)+(m.gk?1.5:0):a*1.1+(a>1.2?2.5:0)+d*.11+(1-this.lane(u,m.x,m.z,u.t))*.5+(m.gk?1:0);if(s<bs){bs=s;best=m}}
    // the short one: the man he points at, if the ball gets there; else the nearest to that line whom nobody cuts off
    if(!long){let b0=null,v0=1e9;const ey=this.state==='play',C=[];for(const m of this.team(u.t)){if(m===u||m.down)continue;const dx=m.x-u.x,dz=m.z-u.z,d=hy(dx,dz);if(d<2.5||d>34)continue;const a=Math.abs(adiff(Math.atan2(dx,dz),yaw));if(a>1.45)continue;C.push([a*1.25+(a>.9?(a-.9)*2:0)+d*.07+(d<4.5?(4.5-d)*.3:0)+(m.gk?1.2:0),m])}
      C.sort((p,q)=>p[0]-q[0]);for(const[s0,m]of C){if(s0>=v0)break;const G=ey?this.ground(u,m):null;if(ey&&!G)continue;const s=s0+(G?cl((.16-G.g)/.5,0,1)*2.4:0);if(s<v0){v0=s;b0={m,long,G}}}if(b0)return b0}
    return{m:best,long}}
  /** where a pass goes. Seen from behind it is the way he pushes, else the way he faces; through his own eyes it is where he looks */
  aimYaw(u=this.user){const I=this.inp;if(u!==this.user)return hy(I.mx,I.mz)>.35?Math.atan2(I.mx,I.mz):Math.atan2(this.goalX(u.t)-u.x,-u.z*.5);if(!I.back||this.state!=='play')return I.yaw;return hy(I.mx,I.mz)>.35?Math.atan2(I.mx,I.mz):this.ball.owner===u?u.yaw:I.yaw}
  /** the camera turned by itself, so nobody aimed: near the goal he goes for it, to the side he pushes or the open one */
  shotSpot(pow){if(this.wantCross())return null;const u=this.user,I=this.inp,gx=this.goalX(u.t);if(!I.back||!I.auto||this.state!=='play'||this.ball.owner!==u||hy(gx-u.x,u.z)>30||Math.abs(adiff(Math.atan2(gx-u.x,-u.z),I.yaw))>1.2)return null;
    const K=this.team(1-u.t)[0],s=Math.abs(I.mz)>.45?Math.sign(I.mz):K.z>u.z*.12?-1:1;return[gx,.45+pow*1.35,s*2.75]}
  userKick(kind,pow,o={}){{const c=this.ctl();if(c!==this.user)return this.direct(c,kind,pow)}const u=this.user,b=this.ball,I=this.inp;if(u.kick||u.down||u.slide||u.acro)return false;const ya=o.clear?Math.atan2(this.goalX(u.t)-u.x,(Math.sign(u.z)||1)*16):kind==='shoot'?I.yaw:this.aimYaw(),sy=Math.sin(ya),cy=Math.cos(ya),dead=this.state==='dead',turn=a=>{if(I.back){u.ky=a;u.kyT=.42}};
    const gx=this.goalX(u.t),E=I.eye||{x:u.x,y:1.68,z:u.z},dx=gx-E.x,tt=dx/(sy||1e-6),ty=E.y+Math.tan(I.pitch)*Math.abs(tt),tz=E.z+cy*tt,ongoal=tt>0&&tt<60&&Math.abs(tz)<7.5&&(ty>-2.5||tt<38)&&ty<6,gy=ty<.3?.25+pow*1.1:Math.min(ty,5),curl=(o.curl||0)*30;
    if(this.state==='play'&&!b.owner&&!b.held&&u.cool<=0&&!this.guarded(u)){ // the ball is on its way: meet it first time
      const c=this.contact(u,.75,ongoal?tz:0,o.fresh),K=this.team(1-u.t)[0],near=!ongoal&&Math.abs(gx-u.x)<24&&Math.abs(u.z)<20,ps=o.curl?-o.curl*Math.sign(gx):K.z>0?-1:1,zs=ps*2.35;if(c){ // eyes on the ball, not on the goal: then he goes for the open side
        if(kind==='shoot')this.aerial(u,c,{to:near?[gx,.5+pow*1.3,zs]:ongoal?[gx,gy,tz]:[u.x+sy*26,c.n==='head'?.6:1.6,u.z+cy*26],pow:c.n==='bike'?Math.max(pow,.6):pow,err:c.n==='bike'&&o.fresh?.34:.55,curl,clear:!ongoal&&!near});
        else{const{m,long,B}=this.passFor(kind,kind==='thru'?o.yaw:pow,u,o.short);if(!m)return false;if(B){this.aerial(u,c,{m,err:.5,lob:long,thru:1,rv:B.rv});return true}this.up={m,t:this.t,u};if(o.two)m.ret={to:u,till:this.t+4};this.aerial(u,c,{m,err:.5,lob:kind==='lob'||long,fast:o.two})}return true}}
    if(!this.canKick())return false;
    if(this.ball.owner===u&&this.state==='play'&&(kind==='shoot'?this.wantCross(u):kind==='lob'&&this.wing(u)&&!(hy(I.mx,I.mz)>.35&&I.mx*this.dir[u.t]<-.5))){const a=Math.atan2(gx-this.dir[u.t]*8-u.x,-u.z),z=Math.abs(I.mz)>.5?Math.sign(I.mz)*(Math.sign(u.z)||1):0;u.ky=a;u.kyT=.42;this.up=null;this.cross(u,pow,{dly:.13,err:.7,pick:z>0?1:z<0?-1:undefined});return true}
    if(dead&&this.dead.type!=='pen'&&this.dead.type!=='free')return false;const dly=dead?.42:kind==='shoot'?.10:.07;if(dead)u.runup=.42;
    if(kind==='shoot'){ // the crosshair picks the spot in the goal; otherwise the kick just follows the eyes
      turn(ongoal?Math.atan2(gx-u.x,tz-u.z):ya);
      const ga=Math.atan2(gx-u.x,-u.z),tw=adiff(ga,u.yaw),at=Math.abs(tw),dg=hy(gx-u.x,u.z);
      if(this.state==='play'&&b.owner===u&&(at>2.15?dg<23:!o.chip)&&dg<27&&at>.62&&(!ongoal||at>1)){const K=this.team(1-u.t)[0],zs=ongoal?tz:(I.back&&Math.abs(I.mz)>.45?Math.sign(I.mz):K.z>u.z*.12?-1:1)*2.75,h=.35+pow*1.25;
        if(at>2.15){u.kyT=0;u.heelT=.5;this.shootAt(u,gx,Math.min(h,1.1),zs,pow,{dly:.20,err:.30,curl:0,v:mix(15,24,pow),act:'heel'});this.emit('style',{p:u,k:'heel'})}
        else{const s=Math.sign(tw);turn(u.yaw+tw*.55);this.shootAt(u,gx,h,zs,pow,{dly:.11,err:.40,curl:s*mix(30,42,cl((at-.6)/1.2,0,1)),act:'curl',side:s});this.emit('style',{p:u,k:'curl'})}return true}
      const Q=this.shotSpot(pow);if(Q){turn(Math.atan2(gx-u.x,Q[2]-u.z));this.shootAt(u,gx,o.chip?cl(Q[1],1.2,2.1):Q[1],Q[2],pow,{dly,err:.46,curl,chip:o.chip})}
      else if(ongoal)this.shootAt(u,gx,o.chip?cl(gy,1.2,2.1):gy,tz,pow,{dly,err:dead?.42:.5,curl,chip:o.chip});
      else this.swing(u,pow>.4?'shoot':'drive',dly,()=>{const v=mix(12,31,pow),e=cl(I.pitch*.8+.10+pow*.16,.02,.95);this.strike(u,[sy*Math.cos(e)*v,Math.sin(e)*v,cy*Math.cos(e)*v],{back:3,curl})})}
    else if(kind==='thru'){const{m,B}=this.passFor(kind,o.yaw,u,o.short);turn(B?Math.atan2(B.x-u.x,B.z-u.z):o.yaw);this.up=null;if(B){this.passTo(u,m,{lob:B.lob,ang:B.lob?.55:undefined,thru:1,rv:B.rv,err:.35,dly});this.emit('through',{p:u,m})}
      else this.swing(u,'pass',dly,()=>this.strike(u,[Math.sin(o.yaw)*17,0,Math.cos(o.yaw)*17],{}))}
    else{const{m,long,G}=this.passFor(kind,pow),sht=kind==='pass';turn(m?Math.atan2(m.x-u.x,m.z-u.z):ya);
      this.up=m?{m,t:this.t,u}:null;if(m&&o.two&&!dead)return this.oneTwo(u,m);
      if(m)this.passTo(u,m,{lob:kind==='lob'||long,ang:long?.68:kind==='lob'?mix(.46,.92,pow):undefined,thru:0,err:long?.12:sht?.14:.4,lng:long,sht,R:G&&G.R,dly}); // the long one is flat and quick
      else this.swing(u,'pass',dly,()=>{const v=kind==='lob'?mix(12,21,pow):long?mix(17,25,pow):10,e=kind==='lob'?mix(.5,.85,pow):long?.50:0;this.strike(u,[sy*Math.cos(e)*v,Math.sin(e)*v,cy*Math.cos(e)*v],{back:kind==='lob'?5:0})})}
    return true}
  /** the pass button again right after a pass: he wants it back */
  askReturn(){const b=this.ball,L=this.up,u=L&&L.u;if(!L||this.state!=='play'||this.t-L.t>(this.all?1.0:1.7)||u.down||u.t!==this.my||L.m.down||L.m.ret||b.held)return false;if(!(u.kick||b.owner===L.m||!b.owner&&b.lastP===u))return false;L.m.ret={to:u,till:this.t+4};this.up=null;if(this.all){this.keep=this.t+3.2;this.keepM=L.m;if(u!==this.user)this.take(u)}this.emit('onetwo',{p:u,m:L.m});return true}
  /** without the ball: the standing tackle. He steps in and puts a foot to the ball; a ball nobody has is cleared */
  userStand(){const u=this.user,b=this.ball,o=b.owner;if(this.state!=='play'||u.down||u.slide||u.acro||u.kick||u.cool>0||b.held||o&&o.t===u.t)return false;if(!o)return false;const dx=b.x+o.vx*.12-u.x,dz=b.z+o.vz*.12-u.z,d=hy(dx,dz)||1;if(d<1.35){this.poke(u,.78);return true}if(d>3.1){this.poke(u,0);return true}
    const v=Math.min(8.6,Math.max(d/.20,5.5));u.vx=dx/d*v;u.vz=dz/d*v;u.ky=Math.atan2(dx,dz);u.kyT=.3;u.kick={t:.15,fn:()=>this.poke(u,.70)};return true}
  /** and the sliding one: at the ball when it is near, else the way he runs */
  userSlide(){const u=this.user,b=this.ball,o=b.owner;if(this.state!=='play'||u.down||u.slide||u.acro||u.kick||o===u||b.held)return false;const q=o||b,k=hy(b.x-u.x,b.z-u.z)/9,dx=b.x+q.vx*Math.min(k,.5)-u.x,dz=b.z+q.vz*Math.min(k,.5)-u.z;this.slideGo(u,hy(dx,dz)<6.5&&!(o&&o.t===u.t)?Math.atan2(dx,dz):hy(u.vx,u.vz)>1?Math.atan2(u.vx,u.vz):u.yaw);return true}
  userTackle(){const u=this.user,b=this.ball;if(u.down||u.slide||u.cool>0&&!b.owner)return;const sp=hy(u.vx,u.vz);
    if(b.owner===u){const I=this.inp,l=hy(I.mx,I.mz);if(I.back&&u.yl!==undefined&&l>.2)u.yaw=u.yl;const c=this.readMan(u,l>.2?adiff(Math.atan2(I.mx,I.mz),u.yaw):null);return this.feint(u,c.k,c.s)}
    if(u.acro||u.kick||b.owner&&b.owner.t===u.t)return;
    if(sp>4.6||hy(b.x-u.x,b.z-u.z)>2){const a=sp>1?Math.atan2(u.vx,u.vz):u.yaw;this.slideGo(u,a)}else this.poke(u,.78)}
  /** the button held down: he runs to the ball, whoever has it. An opponent is hunted (the nearest team-mate comes along), a team-mate is given support from close by */
  hunt(dt){const u=this.user,b=this.ball,I=this.inp,o=b.owner;if(this.state!=='play'||o===u||u.down||u.slide||u.acro||u.kick)return;let x,z;const d=hy(b.x-u.x,b.z-u.z),a=this.aim;
    if(b.held||o&&o.t===u.t||!o&&a&&a!==u&&a.t===u.t&&a.recv>0){const k=cl((d-(b.held?5:2.8))/1.5,0,1);I.mx=(b.x-u.x)/(d||1)*k;I.mz=(b.z-u.z)/(d||1)*k;I.sprint=d>7&&u.st>.06;return}
    if(!o){const e=this.eta(u);x=e.x;z=e.z}else{const gx=-this.dir[u.t]*PX,dx=gx-o.x,dz=-o.z,l=hy(dx,dz)||1,g=d<3?.1:1.1,k=cl(d*.09,.1,.6);x=b.x+o.vx*k+dx/l*g;z=b.z+o.vz*k+dz/l*g}
    const ax=x-u.x,az=z-u.z,l=hy(ax,az);I.mx=l>.15?ax/l*Math.min(1,l):0;I.mz=l>.15?az/l*Math.min(1,l):0;I.sprint=d>1.6&&u.st>.06;
    if(I.press&&o&&d<1.5&&u.cool<=0&&!(o.safe>0)&&this.rnd()<dt*5)this.poke(u,[.75,.46,.36][this.level])}
  slideGo(p,a){p.slide=.85;p.sx=Math.sin(a)*7.6;p.sz=Math.cos(a)*7.6;p.yaw=a;p.hit=0;this.emit('slide',{p})}
  poke(p,ch){const b=this.ball,o=b.owner;p.cool=.5;p.act={n:'pass',dly:.08,id:(p.aid=(p.aid||0)+1)};if(!o||o.t===p.t||o.gk&&b.held)return;if(hy(b.x-p.x,b.z-p.z)>1.55)return;if(o.safe>0)ch*=.25;if(o.user&&this.inp.keep)ch*=.22;
    if(this.rnd()<ch){this.loose(p,o);this.emit('tackle',{p,o})}else if(this.rnd()<.10)this.foul(p,o,false);else p.down=Math.max(p.down,0)}
  loose(p,o){const b=this.ball,a=Math.atan2(p.vx+p.x*0+(b.x-p.x),p.vz+(b.z-p.z))+(this.rnd()-.5)*1.2,v=2.5+this.rnd()*3;b.owner=null;b.vx=Math.sin(a)*v;b.vz=Math.cos(a)*v;b.vy=this.rnd()*.8;b.lastT=p.t;b.lastP=p;o.cool=.75;p.cool=.12;this.offP=null}
  foul(p,o,hard){if(this.state!=='play')return;this.fouls[p.t]++;o.down=1.5;o.fallA=Math.atan2(o.vx,o.vz);const s=this.dir[o.t],x=o.x,z=o.z,inBox=x*s>PX-16.5&&Math.abs(z)<20.16;let card=null;if(hard&&this.rnd()<.45){p.yel++;card=p}this.emit('foul',{p,o,card,pen:inBox});
    if(inBox)this.setDead('pen',o.t,s*(PX-11),0,{card});else this.setDead('free',o.t,cl(x,-PX+1,PX-1),cl(z,-PZ+1,PZ-1),{card})}
  switchTo(p){if(!p||p.t!==this.my||p.gk||p.down||this.dead&&this.dead.k===this.user&&this.dead.set)return;this.user.user=false;p.user=true;this.user=p;this.emit('switch',{p})}
  switchNear(){const b=this.ball;const L=this.team(this.my).filter(p=>!p.gk&&!p.user&&!p.down);const f=p=>this.eta(p).t;this.switchTo(L.reduce((a,p)=>f(p)<f(a)?p:a))}
  // ------------------------------------------------ reading the game
  lane(p,x,z,t){const dx=x-p.x,dz=z-p.z,l=hy(dx,dz)||1;let m=9;for(const q of this.team(1-t)){const a=((q.x-p.x)*dx+(q.z-p.z)*dz)/l;if(a<.8||a>l+.5)continue;const d=Math.abs((q.x-p.x)*dz-(q.z-p.z)*dx)/l-a*.06;if(d<m)m=d}return cl(m/2.6,0,1)}
  open(p,x=p.x,z=p.z){let m=99;for(const q of this.team(1-p.t))m=Math.min(m,hy(q.x-x,q.z-z));return m}
  predict(){this.path=path(this.ball,this.mu(),this.wet)}
  eta(p){const L=this.path;if(!L)return{t:9,x:this.ball.x,z:this.ball.z};const v=this.vmax(p)*.93;for(let i=0;i<L.length;i++){const[x,y,z]=L[i];if(y>(p.gk&&this.claim&&this.boxT>this.t?2.55:1.9))continue;const t=i*PD;if(hy(x-p.x-p.vx*Math.min(t,.25)*.5,z-p.z-p.vz*Math.min(t,.25)*.5)-.6<v*Math.max(0,t-.08))return{t,x,z}}const e=L[L.length-1];return{t:3.4+hy(e[0]-p.x,e[2]-p.z)/v,x:e[0],z:e[2]}}
  /** the weakest level: everything the other side does is slow and loose */
  weak(p){return this.level===0&&p.t!==this.my&&this.mode!=='pk'}
  vmax(p){return(this.weak(p)?.76:1)*(6.55+(p.d.pace-55)*.066)*(.84+.16*sst(0,.35,p.st))*(.88+.12*p.en)}
  // ------------------------------------------------ one step
  step(dt){if(!(dt>0))return;if(this.inp.go||this.inp.press)this.hunt(dt);this.t+=dt;this.st+=dt;const b=this.ball;
    if(this.mode==='pk')this.pkStep(dt);
    else if(this.state==='play'||this.state==='dead'&&this.st<8){this.clock+=dt;if(this.clock>=this.halfLen&&this.state==='play'){const danger=b.owner&&Math.abs(b.x)>33&&b.x*this.dir[b.lastT]>0;if(!danger&&!this.shotLive()||this.clock>this.halfLen+14)return this.whistleEnd()}}
    if(this.state==='kickoff'&&this.mode!=='pk'&&this.st>(this.all&&this.ko===this.my?6:2.5)&&!this.hold){const k=this.team(this.ko)[9],m=this.team(this.ko)[7];if(!k.kick&&!this.koD){this.koD=1;this.passTo(k,m,{dly:.3,err:.2});this.emit('whistle',{k:'start'})}}else if(this.state!=='kickoff')this.koD=0;
    if(this.state==='dead')this.deadStep(dt);
    if(this.state==='play'&&!b.owner&&!b.held)this.predict();else this.path=null;
    if((this.benchT=(this.benchT||0)-dt)<0){this.benchT=2;if(this.mode!=='pk')this.bench()}if(this.mode!=='pk'&&this.state==='play')this.calm(dt);
    this.think(dt);if(this.all)this.follow(dt);for(const p of this.P)this.move(p,dt);this.collide();
    for(const p of this.P){p.x=cl(p.x,-PX-4,PX+4);p.z=cl(p.z,-PZ-3.4,PZ+3.4);const X=Math.abs(p.x)-PX+6,Z=Math.abs(p.z)-PZ+6,d=hy(X,Z);if(X>0&&Z>0&&d>11.5){p.x-=Math.sign(p.x)*X*(1-11.5/d);p.z-=Math.sign(p.z)*Z*(1-11.5/d)}} // nobody runs through the boards
    const n=Math.max(1,Math.ceil(dt/.0085));for(let i=0;i<n;i++)this.phys(dt/n);
    if(this.state==='play'){this.touch(dt);this.rules();if(b.owner)this.poss[b.owner.t]+=dt}}
  shotLive(){return this.shot&&this.t-this.shot.t<1.6}
  whistleEnd(){this.state=this.half===1?'half':'full';this.st=0;this.ball.owner=null;this.emit('whistle',{k:this.state})}
  second(){for(const p of this.P){p.en=Math.min(1,p.en+.14);p.st=1}this.half=2;this.clock=0;this.dir=[-1,1];this.kickoff(1-(this.first??0));}
  minute(){return(this.half-1)*45+Math.min(this.clock/this.halfLen,1)*45+Math.max(0,this.clock-this.halfLen)*45/this.halfLen}
  deadStep(dt){const D=this.dead,b=this.ball,k=D.k;if(!D.set){if(this.st>(D.type==='pen'?2.6:1.5)){this.emit('setup',{type:D.type,user:k.user});this.setup()}return}
    if(k.user){if(!k.kick)D.wait=(D.wait||0)+dt;if(D.wait>14)this.userKick('shoot',.6);return}
    if(k.kick)return;const mine=this.all&&D.t===this.my,R=mine?this.order:null;D.w=(D.w||0)+dt;if(mine&&!R&&D.w<10&&D.type!=='throw')return;const d=hy(k.x-b.x,k.z-b.z);if(D.type==='throw'){if(d<.7||this.st>6){if(d>=.7)this.place(k,b.x,b.z);b.held=k;b.owner=k;D.hold=(D.hold||0)+dt;k.face=Math.atan2(-b.x*.2+this.dir[k.t]*6,-b.z);if(mine?D.hold>.35&&(R||D.hold>9):D.hold>1.1){const m=R&&R.m&&hy(R.m.x-k.x,R.m.z-k.z)<30?R.m:this.bestMate(k,20,true)||this.team(k.t)[6];b.held=null;b.y=2.15;const dd=hy(m.x-b.x,m.z-b.z),t=cl(dd/11,.35,1.3);this.dead.type='throw';this.strike(k,[(m.x+m.vx*t*.6-b.x)/t,(0.6-2.15)/t+G*t/2,(m.z+m.vz*t*.6-b.z)/t],{to:m,cool:.9});this.emit('throw',{p:k})}}return}
    const need=D.type==='pen'?2.2:.75;if((d<need+.35&&(mine||this.st>(D.type==='corner'?4.2:D.type==='pen'?4.6:3)))||this.st>8){if(d>3.5)this.place(k,b.x-this.dir[k.t]*.7,b.z);const s=this.dir[k.t],gx=this.goalX(k.t);
      if(R&&R.m&&(R.kind==='pass'||D.type==='goalkick'||D.type==='free'&&!(R.kind==='shoot'&&hy(gx-b.x,b.z)<36))){const fl=R.kind!=='pass'||R.long;this.passTo(k,R.m,{lob:fl,lng:fl,err:.4,dly:.25});this.order=null;return}
      if(D.type==='pen'){const c=this.rnd()<.5?-1:1;k.runup=.55;this.shootAt(k,gx,.3+this.rnd()*1.7,c*(1.6+this.rnd()*1.7),.55+this.rnd()*.3,{dly:.55,err:.7})}
      else if(D.type==='corner'){this.swing(k,'drive',.3,()=>{const I=this.inp,x=gx-s*(5+this.rnd()*(R?4:7)),z=R?cl((hy(I.mx,I.mz)>.35?I.mz*4.5:-Math.sign(b.z)*1)+(this.rnd()-.5)*2.5,-7,7):(this.rnd()-.5)*7,d=hy(x-b.x,z-b.z);this.strike(k,this.lobV(x,z,d),{curl:(b.z>0?1:-1)*s*14})})}
      else if(D.type==='goalkick'){const m=this.rnd()<.45?this.bestMate(k,34):null;if(m)this.passTo(k,m,{dly:.3});else{const q=this.team(k.t)[7+(this.rnd()*4|0)];this.swing(k,'shoot',.3,()=>this.strike(k,this.lobV(q.x+s*3,q.z,Math.min(52,hy(q.x-b.x,q.z-b.z))),{back:5}))}}
      else{const dg=hy(gx-b.x,b.z);if(dg<27)this.shootAt(k,gx,1.2+this.rnd()*1,(this.rnd()<.5?-1:1)*(1.5+this.rnd()*1.8),.55,{dly:.3,err:1,curl:(this.rnd()-.5)*50});else{const m=this.bestMate(k,40)||this.team(k.t)[9];this.passTo(k,m,{lob:hy(m.x-k.x,m.z-k.z)>24,dly:.25})}}}}
  // ------------------------------------------------ tactics
  bestMate(p,max=38,any){let best=null;const s=this.dir[p.t],gx=this.goalX(p.t);for(const m of this.team(p.t)){if(m===p||m.down||m.gk&&!(p.x*s<-20&&this.press(p)<4))continue;const d=hy(m.x-p.x,m.z-p.z);if(d<4||d>max)continue;if(this.offside&&!any){const O=this.team(1-p.t).map(q=>q.x*s).sort((a,b)=>b-a);if(m.x*s>Math.max(O[1],this.ball.x*s,0)+.3)continue}
      const Y=STYLES[this.tac[p.t].style],ln=this.lane(p,m.x+m.vx*.4,m.z+m.vz*.4,p.t),op=cl(this.open(m)/6,0,1),pr=((m.x-p.x)*s)/16,dg=hy(gx-m.x,m.z);let v=ln*1.25+op*.9+pr*(Y.fwd+(this.turn>this.t&&this.tac[p.t].style==='ctr'?.35:0))+(dg<20?.45:0)-d*Y.len-(m.gk?.7:0)+this.rnd()*.22;if(m.user)v+=.22+(this.call>0?1.15:0);if(p.lastFrom===m&&this.t-(p.lastT||0)<2)v-=.4;if(ln<.22)v-=1;if(!best||v>best.v)best={m,v,ln,op}}
    p.bv=best;return best&&(best.v>.35||any)?best.m:null}
  think(dt){const b=this.ball,own=b.owner;if(this.state==='goal'){const g=this.goals.at(-1),h=g.own?this.team(g.t)[9]:g.p,gx=this.goalX(g.t);for(const p of this.P){p.face=null;p.cool=0;if(p.user)continue;if(p===h){p.tx=gx-Math.sign(gx)*7;p.tz=(p.z>0?1:-1)*(PZ-4);p.run=.6}else if(p.t===g.t&&!p.gk){p.tx=h.x+Math.cos(p.i*2.1)*1.5;p.tz=h.z+Math.sin(p.i*2.1)*1.5;p.run=.8}else{const f=this.form(p);p.tx=f[0]*.7;p.tz=f[1];p.run=.05}}return}this.call=Math.max(0,this.call-dt);if(this.state!=='play'&&this.state!=='dead'&&this.mode!=='pk'){for(const p of this.P){p.tx=p.x;p.tz=p.z;p.run=0}return}if(this.mode==='pk')return;
    const att=own?own.t:this.dead?this.dead.t:b.lastT;const near=[null,null];
    for(let t=0;t<2;t++){let L=this.team(t).filter(p=>!p.down&&!p.gk);if(this.path)L.forEach(p=>p.e=this.eta(p));else L.forEach(p=>p.e={t:hy(p.x-b.x,p.z-b.z)/7,x:b.x,z:b.z});L.sort((a,c)=>a.e.t-c.e.t);near[t]=L}
    for(const p of this.P){p.think-=dt;p.cool=Math.max(0,p.cool-dt);p.recv=Math.max(0,(p.recv||0)-dt);p.safe=Math.max(0,(p.safe||0)-dt);p.wrong=Math.max(0,p.wrong-dt);if(p.user||p.down)continue;if(p.gk){this.keeper(p,dt);continue}if(p.wall)continue;const s=this.dir[p.t];
      if(this.state==='dead'&&this.dead.k===p){const D=this.dead,l=D.type==='throw'?0:D.type==='pen'?2.4:.75,a=Math.atan2(this.goalX(p.t)-D.x,-D.z);p.tx=D.x-Math.sin(a)*l;p.tz=D.z-Math.cos(a)*l;p.run=D.set&&D.type!=='pen'?.8:.5;p.face=a;continue}p.face=null;
      const C=this.tac[p.t],Y=STYLES[C.style],R=PRESS[C.press],N=MIND[C.mind];if(p.wrong>0){p.tx=p.x+p.wx*3;p.tz=p.z+p.wz*3;p.run=.1;continue} // sent the wrong way
      if(own===p){this.carry(p,dt);continue}
      // shape: the block slides with the ball
      let[fx,fz]=this.form(p);const bx=b.x*s,push=(att===p.t?17:-8+R.line)+N.push;let x=(fx*s)*.62+bx*.66+push,z=fz*(att===p.t?Y.wide:.74)+b.z*(att===p.t?.12:.34);if(att!==p.t&&fx*s<-.5*PX*.93)x=mix(x,-.66*PX*.58+bx*.66+push,.65);x=cl(x,-PX+9,PX-6);
      if(this.state==='dead'&&/corner|free/.test(this.dead.type)&&this.dead.x*this.dir[this.dead.t]>22){const D=this.dead;if(p.i>=2&&p.i!==4&&p.i!==5){const j=(p.i*37%11)/11;if(p.t===D.t){x=PX-6-j*8;z=(j-.5)*15}else{x=-PX+4.5+j*7;z=((p.i*53%11)/11-.5)*13}}}
      const O=this.team(1-p.t);
      if(att===p.t){ // off the ball: runs into space, staying onside
        const lim=O.map(q=>q.x*s).sort((a,c)=>c-a)[1];if(p.think<0){p.think=.7+this.rnd()*1.2;p.oz=(this.rnd()-.5)*11;p.ox=(this.rnd()-.35)*9;const F=FORMS[C.form][p.i][0];p.dash=this.rnd()<Y.runs*N.runs*(F>.2?1:F>-.3?.5:C.style==='side'&&F>-.65&&Math.abs(FORMS[C.form][p.i][1])>.6?.4:0)?2:0}p.dash=Math.max(0,(p.dash||0)-dt);x+=p.ox||0;z+=p.oz||0;if(p.two>this.t){x=Math.max(x,p.x*s+10);p.dash=.5}if(p.dash>0)x+=11;if(this.offside&&this.state==='play')x=Math.min(x,Math.max(lim,bx,0)-.5);const c=O.reduce((m,q)=>{const d=hy(q.x-p.x,q.z-p.z);return d<m[0]?[d,q]:m},[99,null]);if(c[0]<3.5&&c[1]){z+=Math.sign(p.z-c[1].z||1)*3}p.run=p.dash>0?1:.45;const X=this.state==='play'&&this.boxRun(p,own);if(X){x=this.offside&&own?Math.min(X[0],Math.max(lim,bx,0)-.4):X[0];z=X[1];p.run=hy(x-p.x*s,z-p.z)>1.5?1:.5}else
        if(hy(b.x-x*s,b.z-z)<7&&own){z+=Math.sign(z-b.z||1)*5}}
      else{ // goal side of a man
        const gx=-s*PX;let bq=null,bd=11;for(const q of O){if(q.gk||q===own)continue;const d=hy(q.x-x*s,q.z-z);if(d<bd){bd=d;bq=q}}if(bq&&p.i<8){const dx=gx-bq.x,dz=-bq.z,l=hy(dx,dz)||1,g=1.6+cl(hy(bq.x-b.x,bq.z-b.z)*.09,0,3);const bxd=this.boxT>this.t&&this.boxO.t!==p.t&&bq.x*s<-PX+20,k=bxd?.9:1,mk=bxd?.88:bx<-24?.55:.26;x=mix(x,(bq.x+dx/l*Math.min(g,bxd?1.0:9)*k)*s,mk);z=mix(z,bq.z+dz/l*(bxd?1:g)*k,mk);p.run=bxd?(this.weak(p)?.6:.95):.5}else p.run=.5}
      p.tx=x*s;p.tz=cl(z,-PZ+1,PZ-1);
      const rank=near[p.t].indexOf(p),first=near[p.t][0],um=this.user.t===p.t?near[p.t].indexOf(this.user):9;
      if(this.state==='play'){
        if(!own&&!b.held){const mine=this.aim===p&&p.recv>0&&!(p.e.t>first.e.t+1.6);const ofs=this.offP&&this.offP.t===p.t&&this.offP.L.includes(p);if(mine||!ofs&&(rank===0||(rank===1&&(um===0||this.offP&&this.offP.L.includes(first))&&p.e.t-first.e.t<1.2&&(um!==0||p.e.t-first.e.t<.6)))){if(!(this.aim&&this.aim.t===p.t&&this.aim.recv>0&&this.aim!==p&&p.e.t>this.aim.e?.t-.3)){p.tx=p.e.x;p.tz=p.e.z;p.run=1}}const L=this.longFor(),S=this.shortFor();if(S&&p.t!==S.t&&this.t-this.shtT<[.42,.30,.16][this.level])p.run=Math.min(p.run,.35);if(!L||L.t===p.t)this.air(p);else p.run=Math.min(p.run,.7)}
        else if(own&&own.t!==p.t&&!b.held){const r=rank,wk=this.weak(p),help=this.inp.press&&p.t===this.my&&own!==this.user;if(r===0&&bx<R.chase||r===1&&bx<R.second&&!wk||help&&r<=(um===0?1:0)){const gx=-s*PX,dx=gx-own.x,dz=-own.z,l=hy(dx,dz)||1,d=hy(b.x-p.x,b.z-p.z);const g=r===0?(d<4?.0:1.2):4;p.tx=b.x+own.vx*.32+dx/l*g;p.tz=b.z+own.vz*.32+dz/l*g;p.run=wk?.55:help?1:r===0?(d<6||bx<0||C.press==='high'?1:.72):.8;if(d<2.4&&own.fx&&!p.gk)p.run=.6;
          if(d<1.5&&p.cool<=0&&this.rnd()<dt*(wk?.5:own.user?1.2+this.level*1.0:1.5)){const lv=wk?.10:own.user?[.24,.36,.48][this.level]:.38;this.poke(p,lv+.16*(this.mood(p)-this.mood(own))+(p.d.def-own.d.pace)*.004)}
          else if(r===0&&d>1.8&&d<3&&own.user&&p.cool<=0&&this.rnd()<dt*.14*this.level)this.slideGo(p,Math.atan2(b.x+own.vx*.25-p.x,b.z+own.vz*.25-p.z))}}}}}
  carry(p,dt){const b=this.ball,s=this.dir[p.t],gx=this.goalX(p.t),dx=gx-p.x,dg=hy(dx,p.z),pr=this.press(p);if(p.kick||p.fx)return;if(p.ret&&this.wall_(p,dt))return;p.hold=(p.hold||0)+dt;const Y=STYLES[this.tac[p.t].style];
    // dribble: head for goal, round whoever is in the way
    let a=Math.atan2(dx,-p.z*(dg<30?1:.25)),best=-9,ba=a;for(let i=-4;i<=4;i++){const q=a+i*.32,x=p.x+Math.sin(q)*6,z=p.z+Math.cos(q)*6;if(Math.abs(z)>PZ-1.5||Math.abs(x)>PX-1.5)continue;let o=9;for(const e of this.team(1-p.t)){const ax=(e.x-p.x)*Math.sin(q)+(e.z-p.z)*Math.cos(q);if(ax<-.5||ax>9)continue;o=Math.min(o,Math.abs((e.x-p.x)*Math.cos(q)-(e.z-p.z)*Math.sin(q))+ax*.18)}const v=Math.min(o,4)*.55-Math.abs(i)*.17;if(v>best){best=v;ba=q}}
    if(Math.abs(p.z)>13&&p.x*s>0&&p.x*s<PX-11&&p.i>0&&pr>1.2){const q=Math.atan2(s,Math.sign(p.z)*.12);if(Math.abs(adiff(q,ba))<1.3)ba=q} // a man on the wing goes down the line
    p.tx=p.x+Math.sin(ba)*8;p.tz=p.z+Math.cos(ba)*8;p.run=pr>5?.95:.72;
    if(p.think>0)return;const wk=this.weak(p);p.think=(.16+this.rnd()*.22)*(wk?2.4:1);const lv=wk?.16:[1,1,1.15][this.level];
    // shoot?
    const ang=Math.abs(Math.atan2(GW-p.z,Math.abs(dx))+Math.atan2(GW+p.z,Math.abs(dx)));if(dg<29&&ang>.17){let q=.10+(ang-.16)*1.2+(20-dg)*.040+(p.d.shot-75)*.008+(pr<2?-.10:.05);q*=lv;const blk=this.lane(p,gx,0,p.t);q+=blk*.18-.12;if(this.rnd()<Math.min(1,q*2.8)*(wk?.12:1)){if(pr<2.6&&p.a.dri>80&&this.rnd()<.16&&this.feint(p,'fake',this.rnd()<.5?-1:1))return;const k=this.team(1-p.t)[0],c=k.z>p.z*.1?-1:1;this.shootAt(p,gx,.25+this.rnd()*this.rnd()*2,c*(1.7+this.rnd()*1.7),cl(.45+dg*.016+this.rnd()*.15,.4,.95),{dly:.2,err:1.15});return}}
    // cross?
    if(this.wing(p)){const n=this.team(p.t).filter(m=>m!==p&&!m.gk&&m.x*s>PX-22&&Math.abs(m.z)<12).length,deep=p.x*s>PX-15;if(n&&this.rnd()<(.30+(deep?.40:0)+(n>1?.20:0)+(pr<2.5?.15:0))*Y.cross*(wk?.5:1)){this.cross(p,this.rnd()<.25?.1:.35+this.rnd()*.5);return}}
    const m=this.bestMate(p),v=p.bv?p.bv.v:0;if(pr>1.2&&pr<3.1&&this.rnd()<(p.a.dri-62)*.0085){const k=p.d.fav&&p.d.fav!=='fake'&&this.rnd()<.6?p.d.fav:pr<1.9?(this.rnd()<.5?'double':'spin'):p.a.dri>84&&this.rnd()<.4?'elastic':this.rnd()<.6?'step':'double';if(this.feint(p,k,this.rnd()<.5?-1:1))return}
    if(p.x*s<18&&this.rnd()<Y.long*.5){const q=this.team(p.t)[9],d=hy(q.x-p.x,q.z-p.z);if(q!==p&&d>20&&d<52){this.passTo(p,q,{lob:true,y:1.7,dly:.18});return}}
    const want=(pr<2.2?.80:pr<4?.34:.07)/Y.hold+(p.hold>2.5?.25:0)+(this.call>0&&m&&m.user?.8:0)+(v>2?.25:0)-(best>1.9?.15:0);
    if(m&&this.rnd()<want){const d=hy(m.x-p.x,m.z-p.z),ln=p.bv.ln;const two=d<17&&d>4&&(m.x-p.x)*s>-3&&pr<6&&p.i>4&&!m.gk&&this.rnd()<.34;if(two){m.ret={to:p,till:this.t+3};p.two=this.t+2.2}this.passTo(p,m,{lob:ln<.32&&d>16||d>36,fast:two,thru:!two&&p.bv.op>.7&&(m.x-p.x)*s>4&&this.rnd()<.6,dly:.17});if(m.user)this.call=0;return}
    if(pr<1.8&&p.x*s<-24&&this.rnd()<.5){this.swing(p,'shoot',.16,()=>this.strike(p,this.lobV(p.x+s*38,cl(p.z*1.2+(this.rnd()-.5)*10,-PZ+3,PZ-3),40),{back:3}))}
    else if(pr<1.7&&this.rnd()<.30){this.feint(p,'push',1)}}
  // ------------------------------------------------ goalkeeper
  keeper(p,dt){const b=this.ball,s=this.dir[p.t],gx=-s*PX;if(p.dive){return}if(b.held===p){p.hold=(p.hold||0)+dt;p.tx=gx+s*9;p.tz=p.z*.8;p.run=.3;p.face=Math.atan2(s,0);for(const q of this.team(1-p.t)){const dx=q.x-p.x,dz=q.z-p.z,d=hy(dx,dz)||1;if(d<3.4&&!q.down&&!q.slide){const k=Math.min(3.4-d,3.2*dt);q.x+=dx/d*k;q.z+=dz/d*k}} // they have to keep away from him
    if(p.rel){p.rel.t+=dt;p.run=p.rel.k==='kick'?.42:.15;p.tx=p.x+Math.sin(p.rel.a)*3;p.tz=p.z+Math.cos(p.rel.a)*3;p.face=p.rel.a}
    else if(this.all&&p.t===this.my&&this.state==='play'&&!this.order&&p.hold<8){const I=this.inp,l=hy(I.mx,I.mz);if(l>.25){p.tx=cl(p.x+I.mx*3,Math.min(gx+s*.8,gx+s*15),Math.max(gx+s*.8,gx+s*15));p.tz=cl(p.z+I.mz*3,-18,18);p.run=.5;p.face=Math.atan2(I.mx,I.mz)}else{p.tx=p.x;p.tz=p.z;p.run=0}}
    else if((p.hold>2.4||this.order)&&this.state==='play'&&!p.kick){const O=this.all&&p.t===this.my?this.order:null,m=O?O.m&&O.kind==='pass'&&hy(O.m.x-p.x,O.m.z-p.z)<36?O.m:null:this.rnd()<.6?this.bestMate(p,30):null;p.hold=0;const q=m||O&&O.m||this.team(p.t)[6+(this.rnd()*5|0)],k=m?'throw':'kick',T=.72;p.rel={k,t:0,T,a:Math.atan2(q.x-p.x,q.z-p.z)};
      const go=()=>{const d=hy(q.x-b.x,q.z-b.z);if(m){const t=Math.min(1.5,d*.05);this.strike(p,this.lobV(q.x+q.vx*t,q.z+q.vz*t,d),{to:q})}else this.strike(p,this.lobV(q.x+s*4,q.z,Math.min(56,d+4)),{back:5})};if(m)p.kick={t:T,fn:go};else this.swing(p,'shoot',T,go)}return}
    p.rel=null;
    if(b.owner===p&&!b.held){b.held=p;p.hold=0}
    if(this.state==='dead'&&this.dead.k===p){p.tx=b.x-s*.8;p.tz=b.z;p.run=.5;p.face=Math.atan2(s,0);return}
    // he reads the man with the ball: on his toes when a shot is possible, feet set the moment the leg goes back
    {const o=b.owner,l=hy(b.x-gx,b.z),near=o&&o.t!==p.t&&l<34&&Math.abs(b.z)<l*.95+4,wind=near&&(o.kick&&o.act&&/shoot|drive/.test(o.act.n)||o.user&&this.inp.aim),fly=!o&&this.shotLive()&&this.shot.p.t!==p.t;p.setT=wind||fly?(p.setT||0)+dt:0;p.ready=wind||fly?1:near?.62:0;
      if(wind){p.tx=p.x;p.tz=p.z+cl(b.z/(l||1)*Math.abs(p.x-gx)-p.z,-.5,.5);p.run=.35;p.face=Math.atan2(b.x-p.x,b.z-p.z);return}}
    // a shot on its way?
    const v=hy(b.vx,b.vz),to=(gx-b.x)*b.vx>0;if(!b.owner&&to&&v>7.5&&Math.abs(b.x-gx)<36){const L=this.path||[];let t=0,z=b.z,y=b.y,zg=b.z,ok=0;for(let i=1;i<L.length;i++){const q=L[i],o=L[i-1];if(!ok&&(p.x-q[0])*(p.x-o[0])<=0){const k=(p.x-o[0])/((q[0]-o[0])||1e-6);t=(i-1+k)*PD;z=mix(o[2],q[2],k);y=mix(o[1],q[1],k);ok=1}if((gx-q[0])*(gx-o[0])<=0){const k=(gx-o[0])/((q[0]-o[0])||1e-6);zg=mix(o[2],q[2],k);if(!ok){ok=1;t=(i-1+k)*PD;z=zg;y=mix(o[1],q[1],k)}break}}if(ok&&Math.abs(zg)<GW+1.1&&y<3.1&&b.lastT!==p.t){p.react=(p.react||0)+dt;const rt=(b.user?.27:.43)+(this.weak(p)?.30:0)-.05*this.level-p.d.def*.0006-.07*this.mood(p);p.tz=cl(z,-GW-.3,GW+.3);p.tx=p.x;p.run=.75;const late=p.react<=rt&&t<.24&&p.react>.07;if(p.react>rt&&t<.66||late){const dz=(z-p.z)*(late?.62:1);if(Math.abs(dz)>.55||y>1.9||t<.22)this.dive(p,dz+(this.rnd()-.5)*(this.weak(p)?3.4:1.45-.3*this.level),y+(this.rnd()-.5)*.5,t)}return}}else p.react=0;
    // come for a loose ball in the box
    if(!b.owner&&this.path){const e=this.eta(p);const O=Math.min(...this.team(1-p.t).map(q=>q.e?q.e.t:9));if(Math.abs(e.x-gx)<15&&Math.abs(e.z)<18&&e.t<O-(this.boxT>this.t?(this.claim?-.12:.35):.15)&&e.t<2){p.tx=e.x;p.tz=e.z;p.run=1;return}}
    const o=b.owner;if(o&&o.t!==p.t&&hy(b.x-gx,b.z)<11&&this.team(p.t).every(q=>q===p||hy(q.x-b.x,q.z-b.z)>2.2)){p.tx=b.x;p.tz=b.z;p.run=.9;const d=hy(b.x-p.x,b.z-p.z);if(d<1.7&&p.cool<=0){p.cool=.7;if(this.rnd()<(o.user?.42:.5)){this.dive(p,b.z-p.z,.3,.2)}}return}
    const dx=b.x-gx,l=hy(dx,b.z)||1,r=cl(l*.13,.7,b.owner&&b.owner.t===p.t?14:4.6);p.tx=gx+dx/l*r;p.tz=cl(b.z/l*r,-3.2,3.2);p.run=.45;p.face=Math.atan2(b.x-p.x,b.z-p.z)}
  dive(p,dz,y,t){p.react=0;const reach=.55+p.d.def*.0125,l=cl(dz,-reach-.6,reach+.6);p.dive={dz:l,y:cl(y,.15,2.7),t:0,T:cl(t,.16,.5),x0:p.x,z0:p.z,hit:0};p.vx=0;p.vz=0;this.emit('dive',{p})}
  // ------------------------------------------------ bodies
  move(p,dt){const b=this.ball;if(p.jump>0)p.jump=Math.max(0,p.jump-dt);if(p.heelT>0)p.heelT-=dt;if(p.sty&&(p.sty.t+=dt)>p.sty.T+.7)p.sty=null;
    if(this.mode!=='pk'){const i=cl(hy(p.vx,p.vz)/9,0,1.05);p.en=cl(p.en-dt/this.halfLen*(.045+.95*i*i*i)*(1.5-p.a.sta*.0075)*PRESS[this.tac[p.t].press].tired,.12,1)} // the legs for ninety minutes
    if(p.kick){p.kick.t-=dt;if(p.kick.t<=0){const f=p.kick.fn;p.kick=null;f()}}
    if(p.down>0){p.down=Math.max(0,p.down-dt);p.vx*=Math.exp(-3.4*dt);p.vz*=Math.exp(-3.4*dt);p.x+=p.vx*dt;p.z+=p.vz*dt;return}
    if(p.dive){const D=p.dive;D.t+=dt;const k=cl(D.t/D.T,0,1),e=k*(2-k);p.z=D.z0+D.dz*.55*e;if(D.t>D.T+1.05){p.dive=null}return}
    if(p.slide>0){p.slide=Math.max(0,p.slide-dt);const k=p.slide/.85;p.vx=p.sx*k;p.vz=p.sz*k;p.x+=p.vx*dt;p.z+=p.vz*dt;if(this.state==='play'&&!p.hit){const o=b.owner,d=hy(b.x-(p.x+p.sx*.09),b.z-(p.z+p.sz*.09));if(d<1.05&&b.y<.6&&!b.held&&!this.guarded(p)){p.hit=1;const w=o;let bad=0;if(p.user&&w&&w.t!==p.t){const beh=Math.cos(adiff(Math.atan2(p.sx,p.sz),w.yaw)),c=.80-.34*Math.max(0,beh)-(w.safe>0?.3:0)+(p.d.def-75)*.006,r=this.rnd();bad=r<c?0:r<c+.10+.22*Math.max(0,beh)?2:1}if(bad===2)this.foul(p,w,beh_(p,w));else if(bad)w.safe=.3;else if(!w||w.t!==p.t){if(w){w.cool=.9;if(this.rnd()<.35){w.down=.9;w.fallA=Math.atan2(w.vx,w.vz)}}const a=Math.atan2(p.sx,p.sz)+(this.rnd()-.5);b.owner=null;b.vx=Math.sin(a)*7;b.vz=Math.cos(a)*7;b.vy=1;b.lastT=p.t;b.lastP=p;this.offP=null;this.emit('tackle',{p,o:w})}}
        else for(const q of this.team(1-p.t))if(!q.down&&hy(q.x-p.x-p.sx*.06,q.z-p.z-p.sz*.06)<.62){p.hit=1;const hard=b.owner!==q||Math.abs(adiff(Math.atan2(q.vx,q.vz),Math.atan2(p.sx,p.sz)))<.8;this.foul(p,q,hard);break}}if(p.slide===0)p.down=.55,p.up=1;return}
    if(p.acro){this.acroStep(p,dt);return}
    let wx,wz,sp;const vm=this.vmax(p);
    if(p.user){const I=this.inp;let l=hy(I.mx,I.mz);if(l>1){I.mx/=l;I.mz/=l;l=1}if(this.all&&p.recv>0&&this.aim===p&&!b.owner&&!b.held&&this.path){const e=this.eta(p),dx=e.x-p.x,dz=e.z-p.z,d=hy(dx,dz),g=cl((d-.3)/1.2,0,1)*(l>.3?.72:1);if(d>.3){I.mx=I.mx*(1-g)+dx/d*g;I.mz=I.mz*(1-g)+dz/d*g;l=hy(I.mx,I.mz);if(d>3&&e.t<d/5.5)I.sprint=true}}const lock=(this.dead&&this.dead.k===p&&this.dead.set)||this.state==='kickoff'||this.mode==='pk';const spr=I.sprint&&l>.5&&p.st>.03;const f=Math.cos(adiff(Math.atan2(I.mx,I.mz),I.yaw)),bk=l>.05&&!I.back?mix(.62,1,cl(f*.8+.55,0,1)):1;sp=lock?0:(spr?vm:Math.min(5.6,vm*.7))*l*bk;wx=l?I.mx/l:0;wz=l?I.mz/l:0;p.st=cl(p.st+(spr&&sp>3?-dt*.072*(1.35-p.a.sta*.004):dt*.075*(.4+.6*p.en)*(.88+.2*p.men)*(l<.2?1.6:1)),0,1);
      if(!I.back||lock)p.yaw+=adiff(I.yaw,p.yaw)*Math.min(1,dt*(I.back?10:30));
      else{ // he faces the way he runs; standing, he faces the ball; kicking, he turns into the kick. yl: the way he was going a moment ago
        let y=p.yaw,k=11;const v=hy(p.vx,p.vz);if(p.kyT>0){p.kyT-=dt;y=p.ky;k=22}else if(p.fx)y=p.fx.yaw;else if(p.cut){const q=p.cut.t/p.cut.T;if(q>.30){y=p.cut.a0+p.cut.g;k=15}}else if(v>.7)y=Math.atan2(p.vx,p.vz);else if(l>.2)y=Math.atan2(I.mx,I.mz);else if(b.owner!==p){y=Math.atan2(b.x-p.x,b.z-p.z);k=6}
        p.yaw+=adiff(y,p.yaw)*Math.min(1,dt*k)}
      p.yl=p.yl===undefined?p.yaw:p.yl+adiff(p.yaw,p.yl)*Math.min(1,dt*3.5)}
    else{const dx=p.tx-p.x,dz=p.tz-p.z,d=hy(dx,dz);const lim=p.run>.9?vm:mix(3.0,vm,p.run);sp=d<.25?0:Math.min(lim,d*2.6);wx=d?dx/d:0;wz=d?dz/d:0;if(this.state==='play'&&!p.gk&&b.owner!==p&&!(p.recv>0)&&p.run<.7&&d<1.3&&hy(p.vx,p.vz)<.35)sp=0;const fast=hy(p.vx,p.vz)>7;p.st=cl(p.st+(fast?-dt*.05*(1.35-p.a.sta*.004):dt*.05*(.4+.6*p.en)),.05,1);
      let y;if(p.face!=null)y=p.face;else if(hy(p.vx,p.vz)>2.2)y=Math.atan2(p.vx,p.vz);else y=Math.atan2(b.x-p.x,b.z-p.z);if(b.owner!==p&&p.face==null&&hy(p.vx,p.vz)>1.2){const lb=Math.atan2(b.x-p.x,b.z-p.z),df=adiff(lb,y);y+=cl(df,-.7,.7)*(hy(p.vx,p.vz)<4.5?1:.35)}p.yaw+=adiff(y,p.yaw)*Math.min(1,dt*7)}
    if(p.user&&this.inp.keep&&b.owner===p&&!p.fx&&!(p.burst>0))sp=Math.min(sp,3.9);if(b.owner===p)sp*=p.burst>0?1.05:.86+p.a.dri*.0012;if(p.wrong>0)sp=Math.min(sp,2.4);if(p.kick)sp*=.72;if(p.burst>0){p.burst-=dt;sp=vm*1.04;wx=p.bx;wz=p.bz;if(p.user){const I=this.inp,l=hy(I.mx,I.mz);if(l>.3&&p.burst<.25){wx=I.mx/l;wz=I.mz/l}}}
    if(p.fx){this.feintStep(p,dt);const X=p.fx;if(X){const[f,c]=X.F.go(X.t/X.F.T,X.s),y=X.yaw,q=f*X.v;wx=Math.sin(y)*q+Math.cos(y)*c;wz=Math.cos(y)*q-Math.sin(y)*c;sp=hy(wx,wz);wx/=sp||1;wz/=sp||1}}
    if(p.runup>0){p.runup-=dt;const dx=b.x-p.x,dz=b.z-p.z,d=hy(dx,dz);if(d>.55){wx=dx/d;wz=dz/d;sp=Math.max(0,(d-.45)/Math.max(.12,p.runup+.05));p.vx=wx*sp;p.vz=wz*sp}else sp=0}
    const C=this.cutStep(p,wx,wz,sp,dt);if(C)sp=C.sp;
    const ax=wx*sp-p.vx,az=wz*sp-p.vz,al=hy(ax,az),v0=hy(p.vx,p.vz),q0=.80+p.d.pace*.0026,A=(C?C.A:p.fx?30:sp>v0?(p.user?11.5:10.5)*q0*(1.12-.72*Math.min(1,v0/vm))+(p.burst>0?6:0):p.user?17:14)*(this.wet?.88:1)*(.88+.12*p.en)*dt;if(al<=A||al<1e-6){p.vx=wx*sp;p.vz=wz*sp}else{p.vx+=ax/al*A;p.vz+=az/al*A}
    p.x=cl(p.x+p.vx*dt,-PX-4,PX+4);p.z=cl(p.z+p.vz*dt,-PZ-3.3,PZ+3.3)}
  /** a sharp change of direction at speed. The outside foot is planted and takes the speed out of the run, then the legs push the body the new way; a man close to the ball is easily left standing */
  cutStep(p,wx,wz,sp,dt){const v=hy(p.vx,p.vz);if(p.cut){p.cut.t+=dt;if(p.cut.t>=p.cut.T||p.fx||p.kick)p.cut=null}
    else if(!p.fx&&!p.kick&&!(p.burst>0)&&!(p.runup>0)&&!p.gk&&sp>2.4&&v>3.4&&(p.cutT||0)<this.t){const a0=Math.atan2(p.vx,p.vz),g=adiff(Math.atan2(wx,wz),a0);if(Math.abs(g)>(p.user?.85:1.4)){const T=cl(.13+.0125*v*Math.abs(g),.18,.48);p.cut={t:0,T,s:g>0?1:-1,g,a0,v};p.cutT=this.t+T+(p.user?.10:.9);p.st=Math.max(0,p.st-.008);this.emit('cut',{p,v});
      if(this.ball.owner===p&&this.state==='play')for(const q of this.team(1-p.t)){if(q.user||q.down||q.gk||q.wrong>0)continue;const dx=q.x-p.x,dz=q.z-p.z,d=hy(dx,dz);if(d>3||(dx*Math.sin(a0)+dz*Math.cos(a0))/(d||1)<-.2)continue;const go=Math.max(0,(q.vx*p.vx+q.vz*p.vz)/(v||1));if(this.rnd()<cl(.10+Math.abs(g)*.10+go*.035+(p.a.dri-q.d.def)*.007-(p.user?.06*this.level:.08),.04,.62)){q.wrong=.20+this.rnd()*.22;q.wx=Math.sin(a0);q.wz=Math.cos(a0);q.cool=Math.max(q.cool,q.wrong)}}}}
    const X=p.cut;if(!X)return null;const k=X.t/X.T,g=(this.wet?.8:1)*(.85+.15*p.en);return k<.45?{sp:Math.min(sp,v*.30),A:28*g}:{sp,A:22*g}}
  collide(){const P=this.P;for(let i=0;i<22;i++){const a=P[i];for(let j=i+1;j<22;j++){const c=P[j],dx=c.x-a.x,dz=c.z-a.z;if(Math.abs(dx)>.62||Math.abs(dz)>.62)continue;const d=hy(dx,dz)||.01,m=a.t===c.t?.55:.62;if(d<m&&!a.down&&!c.down){const k=(m-d)/d*.5;a.x-=dx*k;a.z-=dz*k;c.x+=dx*k;c.z+=dz*k}}}}
  /** where the keeper has the ball: [to his left, height, ahead]. In front of the chest; for a throw back over the right shoulder and forward; for a punt dropped onto the foot */
  carryAt(p){const r=p.rel,H=[0,1.20,.33];if(!r)return H;const K=r.k==='throw'?[[0,...H],[.34,-.40,1.50,-.20],[.54,-.36,1.86,.10],[r.T,-.24,1.84,.50]]:[[0,...H],[.34,-.06,1.02,.46],[.40,-.08,.98,.50],[r.T,-.10,.42,.66]];
    let i=0;while(i<K.length-2&&r.t>K[i+1][0])i++;const a=K[i],b=K[i+1];let k=cl((r.t-a[0])/(b[0]-a[0]),0,1);k=r.k==='kick'&&i===2?k*k:k*k*(3-2*k);return[1,2,3].map(j=>mix(a[j],b[j],k))}
  /** ball at the feet, or free flight */
  /** running with the ball: he kicks it on, it rolls and slows down, he catches up and kicks it again. The touches fall in with his strides. a: the way he wants to go */
  dribble(p,a,sp,E,dt){const b=this.ball,c=1.9,sx=Math.sin(a),sz=Math.cos(a),ld=(E?.95:.52)+sp*(E?.05:.02)+(p.long>0?.9:0),dx=b.x-p.x,dz=b.z-p.z,e=dx*sx+dz*sz,d=hy(dx,dz);if(p.long>0)p.long-=dt;let D=p.drb;const K=p.user&&this.inp.keep;let ox=0,oz=0;if(K){let q=null,m=3.2;for(const e of this.team(1-p.t)){const l=hy(e.x-p.x,e.z-p.z);if(l<m){m=l;q=e}}if(q){ox=(p.x-q.x)/m*.34;oz=(p.z-q.z)/m*.34}} // the ball on the side away from his man
    const off=D?Math.abs(adiff(Math.atan2(b.vx,b.vz),a)):0;if(D)D.t+=dt;
    if(!D||D.t>=D.T||e<(E?.6:.34)&&D.t>.13||off>.40&&D.t>.15&&d<1.3){const len=mix(2.3,3.05,cl((sp-2.5)/4,0,1)),Tc=cl(len/sp,.30,1.1),w=mix(.38,.66,cl((sp-2)/7,0,1))*(p.long>0?1.35:this.press(p)<2.6?.82:1);let T=.5*Tc;for(const n of[1,1.5,2,2.5])if(Math.abs(n*Tc-w)<Math.abs(T-w))T=n*Tc;T=K?.34:cl(T,.28,.95);
      const f=c/(1-Math.exp(-c*T)),vx=(p.x+p.vx*T+sx*ld+ox-b.x)*f,vz=(p.z+p.vz*T+sz*ld+oz-b.z)*f,l=hy(vx,vz)||1,k=Math.min(1,(sp*2+3.5)/l),hit=hy(vx*k-b.vx,vz*k-b.vz);if(D||d<1.6){b.vx=vx*k;b.vz=vz*k}D=p.drb={t:0,T,n:D?D.n+1:0,v:hit};this.emit('tap',{p,v:hit})}
    else{const r=Math.max(.06,D.T-D.t),g=(1-Math.exp(-c*r))/c,k=Math.min(1,dt*(off>.4||d>1.9?7:2.5));b.vx+=((p.x+p.vx*r+sx*ld-b.x)/g-b.vx)*k;b.vz+=((p.z+p.vz*r+sz*ld-b.z)/g-b.vz)*k}
    const q=Math.exp(-c*dt);b.vx*=q;b.vz*=q;b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.y>BR){b.vy-=G*dt;b.y=Math.max(BR,b.y+b.vy*dt)}else{b.y=BR;b.vy=0}if(hy(b.x-p.x,b.z-p.z)>(p.user?3.3:2.9)+(p.long>0||p.burst>0?1.5:0))b.owner=null}
  phys(dt){const b=this.ball;
    if(b.held){const p=b.held;b.vx=p.vx;b.vz=p.vz;b.vy=0;if(p.gk){const[l,y,f]=this.carryAt(p),s=Math.sin(p.yaw),c=Math.cos(p.yaw);b.x=p.x+s*f+c*l;b.z=p.z+c*f-s*l;b.y=y}else{b.x=p.x;b.z=p.z;b.y=2.1}return}
    if(b.owner&&this.state==='play'){const p=b.owner,sp=hy(p.vx,p.vz);let a;if(p.user)a=sp>1&&Math.abs(adiff(Math.atan2(p.vx,p.vz),p.yaw))<2.2?p.yaw+cl(adiff(Math.atan2(p.vx,p.vz),p.yaw),-.75,.75):p.yaw;else a=sp>.8?Math.atan2(p.vx,p.vz):p.yaw;if(p.cut)a=p.cut.a0+p.cut.g*sst(.10,.75,p.cut.t/p.cut.T);const E=p.user&&!this.inp.back;if(!p.fx&&!p.cut&&!p.kick&&!(p.heelT>0)&&sp>1.3&&b.y<.3){this.dribble(p,a,sp,E,dt);return}p.drb=null;const ld=p.cut?.52:(E?.95:p.user?.55:.50)+sp*(E?.075:.05),rt=p.user&&!E?.20:0;let tx=p.x+Math.sin(a)*(ld+(p.long>0?1.5:0))-Math.cos(a)*rt,tz=p.z+Math.cos(a)*(ld+(p.long>0?1.5:0))+Math.sin(a)*rt;if(p.long>0)p.long-=dt;if(p.heelT>0){tx=p.x+Math.sin(p.yaw)*.02-Math.cos(p.yaw)*.15;tz=p.z+Math.cos(p.yaw)*.02+Math.sin(p.yaw)*.15}if(p.fx){const[f,c]=p.fx.F.at(cl(p.fx.t/p.fx.F.T,0,1),p.fx.s),y=p.fx.yaw,g=f+(p.user?.42:0);tx=p.x+Math.sin(y)*g+Math.cos(y)*c;tz=p.z+Math.cos(y)*g-Math.sin(y)*c}const k=p.fx?24:p.user?13:15;const nx=p.vx+(tx-b.x)*k*.62,nz=p.vz+(tz-b.z)*k*.62,q=1-Math.exp(-(p.fx?45:22)*dt);b.vx+=(nx-b.vx)*q;b.vz+=(nz-b.vz)*q;b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.y>BR){b.vy-=G*dt;b.y=Math.max(BR,b.y+b.vy*dt)}else{b.y=BR;b.vy=0}if(hy(b.x-p.x,b.z-p.z)>(p.user?3.3:2.9)+(p.long>0||p.burst>0?1.5:0))b.owner=null;return}
    if(b.y>BR+.004||Math.abs(b.vy)>.35)airV(b,dt);else roll(b,this.mu(),dt);
    const ox=b.x;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
    if(b.y<BR){const v=bounceY(b,this.wet);if(v)this.emitB(v)}
    // woodwork
    for(const sx of[-1,1]){const gx=sx*PX;if(Math.abs(b.x-gx)>.6)continue;for(const pz of[-GW-.06,GW+.06]){const dx=b.x-gx,dz=b.z-pz,d=hy(dx,dz);if(d<BR+.06&&b.y<GH+.12)this.bounce(dx/d,0,dz/d,BR+.06-d)}if(Math.abs(b.z)<GW+.12){const dx=b.x-gx,dy=b.y-(GH+.06),d=hy(dx,dy);if(d<BR+.06)this.bounce(dx/d,dy/d,0,BR+.06-d)}}
    // inside the net
    const a=Math.abs(b.x),sx=Math.sign(b.x);if(a>PX&&a<PX+GD+.3&&Math.abs(b.z)<GW+.05&&b.y<GH+.1){if(!b.inNet)b.inNet=1;const back=GD-.05-(b.y>GH-.6?.5:0);let hit=0;if(a>PX+back){b.x=sx*(PX+back);hit=Math.abs(b.vx);b.vx*=-.10;b.vz*=.45;b.vy*=.5}if(Math.abs(b.z)>GW-.12){b.z=Math.sign(b.z)*(GW-.12);hit=Math.max(hit,Math.abs(b.vz));b.vz*=-.15;b.vx*=.5}if(b.y>GH-.12){b.y=GH-.12;b.vy=-Math.abs(b.vy)*.2}if(hit>2)this.emit('net',{x:b.x,y:b.y,z:b.z,sp:hit,s:sx})}
    else if(a>PX+.15&&a<PX+GD+.2&&Math.abs(b.z)<GW+.35&&b.y<GH+.2&&!b.inNet){const sd=Math.sign(b.z);if(Math.abs(b.z)>GW-.1){b.z=sd*(GW+.35);b.vz=Math.abs(b.vz)*sd*.2;b.vx*=.5;this.emit('net',{x:b.x,y:b.y,z:sd*GW,sp:4,s:sx})}}
    if(Math.abs(b.x)>PX+4.6){b.x=Math.sign(b.x)*(PX+4.6);if(b.y<1.05)b.vx*=-.45}if(Math.abs(b.z)>PZ+3.8){b.z=Math.sign(b.z)*(PZ+3.8);if(b.y<1.05)b.vz*=-.45}}
  emitB(v){if(v>1.5)this.emit('bounce',{v})}
  bounce(nx,ny,nz,pen){const b=this.ball,v=b.vx*nx+b.vy*ny+b.vz*nz;b.x+=nx*pen;b.y+=ny*pen;b.z+=nz*pen;if(v<0){b.vx-=1.62*v*nx;b.vy-=1.62*v*ny;b.vz-=1.62*v*nz;if(v<-3)this.emit('post',{v:-v})}}
  /** who gets a touch on a free ball */
  /** a short pass of the user on its way, and whom it is for: opponents have to read it before they can go for it */
  shortFor(){const a=this.aim;return this.sht&&a&&a.recv>0&&a.t===this.my?a:null}
  longFor(){const a=this.aim,b=this.ball;return this.lng&&a&&a.recv>0&&(this.level<2||hy(a.x-b.x,a.z-b.z)<3.2)?a:null}
  touch(dt){const b=this.ball;if(b.held)return;const v=hy(b.vx,b.vy,b.vz),L=this.longFor(),S=this.shortFor(); // the man a long ball is meant for comes first
    for(const p of this.P)if(p.gk&&p.dive&&!p.dive.hit){const D=p.dive,k=cl(D.t/D.T,0,1.15),hz=D.z0+D.dz*k,hy_=mix(1.1,D.y,k);const dx=b.x-p.x,dz=b.z-hz,dy=b.y-hy_;const lo=Math.min(D.z0,hz)-.3,hi=Math.max(D.z0,hz)+.3;const body=b.z>lo&&b.z<hi&&Math.abs(dy)<.42;if(Math.abs(dx)<.55+Math.abs(b.vx)*dt&&(hy(dz,dy)<.46||body)){D.hit=1;const o=b.owner;if(o&&o.t===p.t)continue;if(o)o.cool=.7;b.owner=null;const hold=v<17&&this.rnd()<.6+p.d.def*.002&&hy(dz,dy)<.4||o;this.saves=(this.saves||0)+1;if(b.lastT!==p.t&&this.shotLive())this.on[b.lastT]++;if(hold){b.held=p;b.owner=p;p.hold=-.7}else{const s=this.dir[p.t];const wide=this.rnd()<.45;b.vx=wide?-s*(3+this.rnd()*4):s*(2+this.rnd()*5);if(wide&&Math.abs(b.z)<GW+.6)b.z=Math.sign(D.dz||1)*(GW+.7);b.vz=Math.sign(D.dz||1)*(3+this.rnd()*5);b.vy=1+this.rnd()*3;b.x=p.x+s*.35}const sh_=this.shot&&this.shot.p.t!==p.t?this.shot.p:null;b.lastT=p.t;b.lastP=p;this.shot=null;this.offP=null;this.emit('save',{p,hold,from:sh_});return}}
    if(b.owner)return;let best=null,bd=9;for(const p of this.P){if(p.down||p.slide||p.cool>0||p.dive||L&&p.t!==L.t&&!p.gk||S&&this.level<2&&p.t!==S.t&&!p.gk&&hy(S.x-b.x,S.z-b.z)<1.9&&!S.down&&hy(p.x-b.x,p.z-b.z)>.24||this.guarded(p))continue;const d=hy(b.x-p.x,b.z-p.z);const r=p.gk?1.05:p.user?1.25:S&&p.t!==S.t?this.t-this.shtT<.22?[.22,.30,.50][this.level]:[.42,.52,.66][this.level]:S===p?1.2:.85,top=p.gk&&Math.abs(p.x)>PX-16.5?2.5:1.15;if(d<r&&b.y<top&&d<bd){bd=d;best=p}}if(!best)return;const p=best;
    if(v>(p.gk?24:p.user?27:21)&&this.rnd()<.6||p.kick){if(p.kick)return;b.vx*=.35;b.vz*=.35;b.vx+=(this.rnd()-.5)*5;b.vz+=(this.rnd()-.5)*5;b.vy=Math.abs(b.vy)*.3+1.5;b.lastT=p.t;b.lastP=p;p.cool=.3;this.offP=null;this.emit('block',{p});return}
    if(this.offP&&this.offP.t===p.t&&this.offP.L.includes(p)){this.offP=null;this.emit('offside',{p});this.setDead('free',1-p.t,cl(p.x,-PX+1,PX-1),cl(p.z,-PZ+1,PZ-1),{off:p});return}
    this.offP=null;if(b.lastT!==p.t)this.turn=this.t+6;const from=b.lastP;if(from&&from.t===p.t){p.lastFrom=from;p.lastT=this.t;from.gave=(from.gave||0)+1;p.asst=from}else p.asst=null;b.owner=p;b.lastT=p.t;b.lastP=p;p.hold=0;if(this.sht&&this.aim===p)p.safe=Math.max(p.safe||0,[.8,.6,.35][this.level]);p.think=p.user?0:.14+this.rnd()*.22;this.aim=null;if(p.gk){b.held=p;p.hold=0}b.vx=mix(b.vx,p.vx,.7);b.vz=mix(b.vz,p.vz,.7);b.wy=0;if(b.y>.3)b.vy=Math.min(b.vy,0);this.emit('trap',{p,v,from})}
  rules(){const b=this.ball;if(this.mode==='pk')return; // penalties are scored in pkStep
    if(Math.abs(b.x)>PX+BR&&Math.abs(b.z)<GW&&b.y<GH&&b.inNet){const t=b.x*this.dir[0]>0?0:1;this.score[t]++;const own=b.lastP&&b.lastP.t!==t;const who=own?b.lastP:(this.shot&&this.shot.p.t===t?this.shot.p:b.lastP);if(!own)this.on[t]++;const as=who&&!own&&who.asst&&who.asst!==who?who.asst:null;const g={t,p:who,own,min:Math.ceil(this.minute()),as};this.goals.push(g);this.state='goal';this.st=0;this.b0=null;b.owner=null;this.emit('goal',g);return}
    if(b.held)return;if(Math.abs(b.z)>PZ+BR){const t=1-b.lastT;this.setDead('throw',t,cl(b.x,-PX+1,PX-1),Math.sign(b.z)*PZ)}
    else if(Math.abs(b.x)>PX+BR){const e=b.x*this.dir[0]>0?1:0;/* side defended by team e */const c=b.lastT===e;const sx=Math.sign(b.x),sz=Math.sign(b.z||1);if(this.shotLive())this.emit('miss',{p:this.shot.p,z:b.z,y:b.y});if(c)this.setDead('corner',1-e,sx*(PX-.35),sz*(PZ-.35));else this.setDead('goalkick',e,sx*(PX-5.5),sz*5)}}
  // ------------------------------------------------ penalties: he takes every kick and keeps goal himself
  startPK(){this.pk={r:0,turn:0,s:[[],[]],ph:'set',t:0};this.dir=[1,1];this.pkSet()}
  pkSet(){const K=this.pk,me=K.turn===0;K.ph='set';K.t=0;K.me=me;const b=this.ball;this.still(PX-11,0);b.lastT=me?this.my:1-this.my;const kT=me?this.my:1-this.my;const k=me?this.user:this.team(kT)[10-(K.r%5)],g=me?this.team(1-this.my)[0]:this.team(this.my)[0];K.k=k;K.g=g;
    this.P.forEach((p,i)=>{if(p===k||p===g)return;this.place(p,2+(p.t?0:-4),(p.i-5)*.8,Math.PI/2)});this.place(k,PX-14.2,k.user?0:-.9,Math.PI/2);this.place(g,PX-.25,0,-Math.PI/2);if(me){this.inp.yawSet=Math.PI/2}else{this.inp.yawSet=-Math.PI/2}this.state='dead';this.dead={type:'pen',t:kT,x:PX-11,z:0,k,set:true};this.dir=[1,1];this.dir[kT]=1;this.dir[1-kT]=-1;this.shot=null;this.emit('pkset',{me})}
  pkStep(dt){const K=this.pk,b=this.ball,g=K.g;K.t+=dt;if(K.ph==='set'){if(K.me){if(this.state==='play'){K.ph='fly';K.t=0}else if(K.t>.6&&!K.k.kick&&K.t>16)this.userKick('shoot',.6)}
      else if(K.t>2.4&&!K.k.kick&&this.state==='dead'){const c=this.rnd()<.5?-1:1;K.k.runup=.6;this.shootAt(K.k,PX,.25+this.rnd()*1.9,c*(1.2+this.rnd()*2.1),.42+this.rnd()*.3,{dly:.6,err:.55})}else if(this.state==='play'){K.ph='fly';K.t=0}
      return}
    if(K.ph==='fly'){if(K.me&&!g.dive&&K.t>.10){const t=Math.max(.15,(PX-b.x)/Math.max(6,b.vx)),z=b.z+b.vz*t,y=b.y+b.vy*t-G*t*t/2;const guess=K.g_===undefined?(K.g_=this.rnd()<.40+.12*this.level?1:-1):K.g_;const dz=guess>0?z:-z*.8;this.dive(g,dz,Math.max(.2,y),Math.min(.5,t))}
      for(const p of[K.k])p.tx=p.x;const done=b.inNet||K.t>2.3||b.held||b.x>PX+1||b.vx<-.5&&K.t>.3||this.state!=='play'||hy(b.vx,b.vz)<.3&&K.t>.6;if(done){K.ph='end';K.t=0;const ok=!!b.inNet&&Math.abs(b.z)<GW;K.s[K.turn].push(ok);K.ok=ok;this.state='pkend';this.emit('pkres',{me:K.me,ok})}return}
    if(K.ph==='end'&&K.t>2.6){K.g_=undefined;const[a,c]=K.s,sa=a.filter(Boolean).length,sc=c.filter(Boolean).length,n=5;let over=false;if(a.length<=n&&c.length<=n&&(a.length<n||c.length<n||true)){const la=Math.max(0,n-a.length),lc=Math.max(0,n-c.length);if(a.length<n||c.length<n){if(sa>sc+lc||sc>sa+la)over=true}else if(a.length===c.length&&sa!==sc)over=true}else if(a.length===c.length&&sa!==sc)over=true;
      if(over){K.ph='over';this.state='full';this.score=this.my===0?[sa,sc]:[sc,sa];this.emit('pkover',{win:sa>sc,sa,sc});return}K.turn=1-K.turn;if(K.turn===0)K.r++;this.pkSet()}}
  /** the user as goalkeeper throws himself at the point (z,y) of the goal line */
  userDive(z,y){const g=this.pk&&this.pk.g;if(!g||this.pk.me||g.dive||this.pk.ph==='end')return;const b=this.ball;this.dive(g,z-g.z,y,.34)}
}
Object.assign(Match.prototype,skills,tactics,mental);
export {FEINTS};
