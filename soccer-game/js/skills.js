// What a man can do with the ball: feints, one-twos, first-time and acrobatic strikes.
import {PX,PZ,GW,G,BR,PD,flyTo,rollSpeed,rollTime} from './flight.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,hy=Math.hypot,mix=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)},ad=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
// T seconds; at(k,s): ball [ahead, to the side s] of the man; go(k,s): his own [ahead, sideways] speed; out: way he leaves (angle, times s); fool: how well it deceives
export const FEINTS={
 step:{n:'シザース',T:.40,fool:.10,cost:.03,at:()=>[.66,0],go:()=>[.75,0],out:.75,burst:.42},
 double:{n:'ダブルタッチ',T:.32,fool:.16,cost:.05,at:(k,s)=>[.62+.35*k,s*1.0*sst(.1,.8,k)],go:(k,s)=>[.8,s*5.2*sst(0,.5,k)],out:.35,burst:.34},
 elastic:{n:'エラシコ',T:.36,fool:.27,cost:.08,at:(k,s)=>[.66+.2*k,s*(k<.45?-.62*sst(0,.42,k):-.62+1.6*sst(.45,.95,k))],go:(k,s)=>[.8,s*(k<.4?-1.6:5.4)],out:.55,burst:.45},
 spin:{n:'ルーレット',T:.56,fool:.22,cost:.09,at:(k,s)=>[.62+.35*Math.cos(k*6.28)+.5*sst(.7,1,k),s*.75*Math.sin(k*3.14)],go:(k,s)=>[.72,s*3.0*Math.sin(k*3.14)],out:.18,burst:.45},
 drag:{n:'引き技',T:.36,fool:.20,cost:.04,at:k=>[mix(.95,.40,sst(0,.6,k)),0],go:k=>[k<.6?-.15:-.35,0],out:1.5,burst:.36},
 fake:{n:'キックフェイント',T:.34,fool:.24,cost:.04,at:()=>[.80,0],go:()=>[.55,0],out:.95,burst:.45},
 pace:{n:'緩急',T:.44,fool:.20,cost:.04,at:k=>[k<.6?.50:.50+1.5*(k-.6),0],go:k=>[k<.6?mix(.8,.22,sst(0,.35,k)):1.25,0],out:.12,burst:.75},
 push:{n:'蹴り出し',T:.22,fool:.06,cost:.05,at:(k,s)=>[1.0+1.4*sst(0,1,k),s*1.1*sst(0,1,k)],go:(k,s)=>[1.05,s*2.4*k],out:.42,burst:.85}};
export const ACRO={first:'ダイレクト',head:'ヘディング',volley:'ボレー',side:'ジャンピングボレー',bike:'オーバーヘッド',dive:'ダイビングヘッド'};
const HARD={first:.9,head:1.0,volley:1.1,side:1.3,bike:1.5,dive:1.15},PACE={first:[17,33],head:[10,19],volley:[18,34],side:[17,31],bike:[15,28],dive:[12,22]};
export const skills={
  // ---------------------------------------------- feints
  /** reads the men around him and picks the move and the side; a: where he pushes, seen from his chest (null: nowhere) */
  readMan(u,a){const fx=Math.sin(u.yaw),fz=Math.cos(u.yaw),sp=hy(u.vx,u.vz),L=[];
    for(const q of this.team(1-u.t)){if(q.down||q.wrong>0)continue;const dx=q.x-u.x,dz=q.z-u.z,d=hy(dx,dz);if(d>5)continue;L.push({q,d,f:(dx*fx+dz*fz)/(d||1),lat:dx*fz-dz*fx,close:-((q.vx-u.vx)*dx+(q.vz-u.vz)*dz)/(d||1),own:-(q.vx*dx+q.vz*dz)/(d||1)})}
    L.sort((x,y)=>x.d-y.d);const F=L.filter(x=>x.f>.05),n=F[0],gx=this.goalX(u.t),gd=hy(gx-u.x,u.z),toGoal=Math.abs(ad(Math.atan2(gx-u.x,-u.z),u.yaw));
    // the side: where he pushes, else away from the men and from the touchline (lat > 0 is the left of the pitch as he sees it)
    let s;if(a!==null&&Math.abs(a)>.45&&Math.abs(a)<2.7)s=a>0?1:-1;else{let w=0;for(const x of F)w-=Math.sign(x.lat||.01)*(x===n?1.2:.8)/(x.d+.5);w+=(u.z>PZ-5?-1:u.z<-PZ+5?1:0)*-fx*1.5;s=w>=0?1:-1}
    let k,alt;
    if(a!==null&&Math.abs(a)>2.2)k='drag',alt='spin'; // he pulls away from them
    else if(!n)k=L.length||sp<4?'pace':'push',alt=k==='pace'?'push':'pace'; // nobody in the way: shake off the man beside him, or knock it on and run
    else if(F.length>1&&F[1].d<3||n.d<1.05)k='spin',alt='double'; // crowded
    else if(gd<25&&toGoal<.8&&n.own<2.2&&n.f>.55)k='fake',alt='elastic'; // near the goal everybody fears the shot
    else if(n.own>2.2)k='double',alt='elastic'; // he comes flying in: past him with two touches
    else if(sp>5.2)k=n.d>2.6?'pace':'elastic',alt='double';
    else if(n.d>3)k='pace',alt='step';
    else k=sp<2.6?'step':'elastic',alt='double';
    if(u.fxK===k&&(u.fxT||-9)>this.t-4)k=alt;u.fxK=k;return{k,s}}, // twice the same fools nobody
  feint(p,k,s=1){const b=this.ball,F=FEINTS[k];if(b.owner!==p||p.kick||p.fx||p.down||this.state!=='play'||(p.fxCool||0)>this.t)return false;
    p.fx={k,F,s,t:0,yaw:p.yaw,v:Math.max(2.4,hy(p.vx,p.vz))};p.fxCool=this.t+F.T+.22;p.burst=0;p.safe=F.T*.85;p.st=Math.max(0,p.st-F.cost);p.fxN=(p.fxT||-9)>this.t-3.5?(p.fxN||0)+1:0;p.fxT=this.t;if(k==='fake')p.act={n:'shoot',dly:.30,id:(p.aid=(p.aid||0)+1),cut:.2};this.emit('feint',{p,k,s});
    const ex=p.yaw+F.out*s,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);for(const q of this.team(1-p.t)){if(q.user||q.down||q.gk&&k!=='fake')continue;const dx=q.x-p.x,dz=q.z-p.z,d=hy(dx,dz);if(d>3.6||(dx*fx+dz*fz)/d<.05)continue;
      const close=-((q.vx-p.vx)*dx+(q.vz-p.vz)*dz)/d; // a man who rushes in is the easiest to beat; so is one at the right distance
      const c=.30+F.fool+(p.a.dri-q.d.def)*.009+(d>1.1&&d<2.7?.16:-.08)+(close>2?.14:0)-p.fxN*.20+(p.user?.10-.07*this.level:0)-(1-p.en)*.15+.30*(this.mood(p)-this.mood(q));
      if(this.rnd()<cl(c,.05,.90)){q.wrong=F.T*.6+.32+this.rnd()*.28;const a=ex-s*1.75;q.wx=Math.sin(a);q.wz=Math.cos(a);q.cool=Math.max(q.cool,q.wrong);this.emit('beat',{p,q,k})}}
    return true},
  feintStep(p,dt){const X=p.fx,F=X.F;X.t+=dt;const k=cl(X.t/F.T,0,1);if(this.ball.owner!==p||p.down){p.fx=null;return}if(k>=1){const a=X.yaw+F.out*X.s;p.fx=null;p.burst=F.burst;p.bx=Math.sin(a);p.bz=Math.cos(a);if(X.k==='push')p.long=.5}},
  // ---------------------------------------------- passes: solved for the moment they reach the runner
  run(m,o){const s=this.dir[m.t],v=hy(m.vx,m.vz),top=this.vmax(m);if(o.ret){const w=v>1.5?[m.vx/v,m.vz/v]:[s,0],q=Math.max(v,top*.70);return[w[0]*q,w[1]*q]}if(o.rv)return[mix(m.vx,o.rv[0],.72),mix(m.vz,o.rv[1],.72)];if(o.thru)return[mix(m.vx,s*top*.86,.62),m.vz*.72];return[m.vx*.97,m.vz*.97]},
  /** a pass along the turf to this man: where the ball meets him, and how many seconds the quickest opponent comes too late to cut it out. To his feet, or a step to the side where nobody stands */
  ground(u,m){const b=this.ball,mu=this.mu(),L=hy(m.x-b.x,m.z-b.z)||1,nx=-(m.z-b.z)/L,nz=(m.x-b.x)/L,O=this.team(1-u.t);let B=null;
    const tab=(V,d)=>{const A=[0];let v=V,p=0,t=0;while(p<d&&t<5){v-=(mu*G+.1*v)*.03;if(v<=.1){t=5;break}p+=v*.03;t+=.03;while(A.length*.5<=p)A.push(t)}A.push(t);return A};
    for(const w of[0,-1.5,1.5,-2.8,2.8]){if(B&&B.g>.30)break;const R=[m.vx*.95+nx*w,m.vz*.95+nz*w];let t,tx,tz,d,V;t=L/12;for(let i=0;i<3;i++){tx=m.x+R[0]*t;tz=m.z+R[1]*t;d=hy(tx-b.x,tz-b.z)||1;V=Math.max(rollSpeed(d,6.2,mu),12-(d<9?(9-d)*.6:0));t=rollTime(V,d,mu)}
      if(Math.abs(tx)>PX-.8||Math.abs(tz)>PZ-.8)continue;let g=9;const A=tab(V,d),ux=(tx-b.x)/d,uz=(tz-b.z)/d;
      for(const q of O){if(q.down||q.gk&&d<1)continue;const a=(q.x-b.x)*ux+(q.z-b.z)*uz;if(a<-2||a>d+6)continue;for(const k of[a-1.5,a,a+1.5,d]){const s=cl(k,.6,d),T=.07+A[Math.min(A.length-1,Math.round(s*2))],x=b.x+ux*s,z=b.z+uz*s;g=Math.min(g,Math.max(0,hy(x-q.x-q.vx*Math.min(T,.5),z-q.z-q.vz*Math.min(T,.5))-.75)/6.6+.12-T*.92)}}
      const v=Math.min(g,.5)-Math.abs(w)*.03;if(!B||v>B.v)B={v,g,R,d,x:tx,z:tz}}
    return B},
  passFire(p,m,o={}){const b=this.ball,mu=this.mu(),R=o.sht&&!o.ret&&!o.lob&&this.state==='play'&&this.ground(p,m)?.R||o.R||this.run(m,o),lob=o.lob;let t=.8,V=null,tx,tz,d;const off=!o.rv&&(o.thru||o.ret)?1.1:0,s=this.dir[p.t];
    const k=(1.15-p.d.pass/100)*(o.err??1)*(1.25-.25*p.en);let ex=0,ez=0;const ang=o.ang??cl(.80-hy(m.x-b.x,m.z-b.z)*.006,.50,.75),y=o.y??(lob?.9:BR),back=lob?5:0;
    if(!lob){const base=o.ret||o.thru?16:o.fast?15:o.sht?12:11,va=o.sht&&!o.fast?6.2:o.fast?7:o.thru||o.ret?4.2:5.6;for(t=.25;t<4;t+=.05){tx=cl(m.x+R[0]*t+s*off,-PX+1.2,PX-1.2);tz=cl(m.z+R[1]*t,-PZ+1.2,PZ-1.2);d=hy(tx-b.x,tz-b.z);V=Math.min(27,Math.max(rollSpeed(d,va,mu),base-(d<9?(9-d)*.6:0)));if(rollTime(V,d,mu)<=t)break}} // the first place where ball and runner can meet
    else for(let i=0;i<6;i++){tx=cl(m.x+R[0]*t+s*off,-PX+1.2,PX-1.2);tz=cl(m.z+R[1]*t,-PZ+1.2,PZ-1.2);d=hy(tx-b.x,tz-b.z);const f=flyTo(b,tx,y,tz,{ang,back});V=f.V;t=f.t}
    ex=this.err(p,k*d*.085);ez=this.err(p,k*d*.085);const a=Math.atan2(tx+ex-b.x,tz+ez-b.z);if(lob)V=flyTo(b,tx+ex,y,tz+ez,{ang,back}).V;else V=[Math.sin(a)*V,0,Math.cos(a)*V];
    this.strike(p,V,{to:m,back,recv:t+1.3,lng:o.lng,sht:o.sht});this.goal_={x:tx,z:tz,t:this.t+t,m}},
  // ---------------------------------------------- one-two
  oneTwo(u,m,o={}){if(!m)return false;m.ret={to:u,till:this.t+4};this.passTo(u,m,{fast:true,err:.2,sht:u.t===this.my&&!!u.user,dly:.07,...o});this.emit('onetwo',{p:u,m});return true},
  /** the wall: he plays it back first time, into the run */
  wall_(p,dt){const r=p.ret;if(!r)return false;const u=r.to;if(this.t>r.till||u.down){p.ret=null;return false}const s=this.dir[p.t];if(this.offside){const O=this.team(1-p.t).map(q=>q.x*s).sort((a,b)=>b-a);if(u.x*s>Math.max(O[1],this.ball.x*s,0)+.25){r.wait=(r.wait||0)+dt;if(r.wait>.7)p.ret=null;return!!p.ret}}
    p.ret=null;const ln=this.lane(p,u.x+u.vx*.8,u.z+u.vz*.8,p.t),d=hy(u.x-p.x,u.z-p.z);this.passTo(p,u,{ret:true,lob:ln<.22&&d>7,ang:.62,err:.55,dly:.07});this.emit('return',{p,to:u});return true},
  // ---------------------------------------------- strikes at a ball that is still moving
  reachY(p){return 1.74+.26+p.a.tall+p.a.jmp*.0046*(.85+.15*p.en)},
  /** first moment within tmax at which he can meet the ball, and how. fresh: the button came at the right moment, then he dares the overhead kick also from side-on */
  contact(p,tmax,gz=0,fresh=false){const L=this.path;if(!L||p.kick||p.down||p.slide||p.acro)return null;const gx=this.goalX(p.t),top=this.reachY(p),va=hy(p.vx,p.vz);
    for(let i=1;i*PD<=tmax;i++){const t=i*PD,[x,y,z]=L[i];if(y>top)continue;const px=p.x+p.vx*t,pz=p.z+p.vz*t,dx=x-px,dz=z-pz,d=hy(dx,dz);if(d>1.0+Math.min(1.4,t*2.6))continue;
      const ga=Math.atan2(gx-x,gz-z),turn=Math.abs(ad(ga,p.yaw)),lat=dx*-Math.cos(p.yaw)+dz*Math.sin(p.yaw),ahead=(x-p.x)*Math.sin(p.yaw)+(z-p.z)*Math.cos(p.yaw);let n;
      if(y<.42)n='first';else if(turn>1.75&&y>.95&&y<2.35||fresh&&turn>1.05&&t>.14&&t<.52&&y>.80&&y<2.35&&hy(gx-x,z)<24)n='bike';else if(y>1.52)n='head';else if(ahead>1.5&&va>3.6&&y>.45&&y<1.5&&turn<1.2)n='dive';else if(y>.88)n=Math.abs(lat)>.30||turn>.9?'side':'volley';else n='volley';
      return{t,x,y,z,n,turn,lat}}
    return null},
  /** meets the ball at contact c; to = [x,y,z] for a shot, or a team-mate m for a pass */
  aerial(p,c,o){const n=c.n,a=o.m?Math.atan2(o.m.x-c.x,o.m.z-c.z):Math.atan2(o.to[0]-c.x,o.to[2]-c.z);let bk={first:.62,volley:.72,head:.12,dive:1.05,bike:-.44,side:.35}[n],sd=n==='side'?.72:0;const side=c.lat>=0?1:-1,ya=n==='bike'?a+Math.PI:a;
    p.acro={n,t:0,T:c.t,x:c.x-Math.sin(ya)*bk+Math.cos(p.yaw)*side*sd,z:c.z-Math.cos(ya)*bk-Math.sin(p.yaw)*side*sd,y:c.y,side,face:p.user||n==='head'||n==='side'?null:ya};p.cool=0;
    if(n==='head'){p.jump=c.t+.3;p.act={n:'jump',dly:c.t,id:(p.aid=(p.aid||0)+1)}}else if(n==='first'||n==='volley')p.act={n:o.m?'pass':'shoot',dly:c.t,id:(p.aid=(p.aid||0)+1)};
    p.kick={t:c.t,fn:()=>{const b=this.ball;if(b.owner||b.held||hy(b.x-c.x,b.z-c.z)>.95||Math.abs(b.y-c.y)>.55||this.state!=='play'){this.emit('whiff',{p,k:n});p.cool=.4;return}
      this.emit('acro',{p,k:n,shot:!o.m&&!o.clear});if(n==='head'||n==='dive')this.emit('head',{p});
      if(o.m){this.passFire(p,o.m,{err:(o.err??1)*(HARD[n]+.2),lob:n==='head'||n==='bike'?false:o.lob,thru:o.thru,rv:o.rv,ret:o.ret,fast:o.fast});return}
      const v=mix(...PACE[n],o.pow)*(.90+p.d.shot/900),d=hy(o.to[0]-b.x,o.to[2]-b.z),k=(o.err??1)*(this.boxT>this.t?2.1+1.1*cl((2.4-this.press(p))/1.4,0,1):1)*(1.27-p.a.tec/100)*d*.10*HARD[n]*(1.25-.25*p.en);const f=flyTo(b,o.to[0],Math.max(.12,o.to[1]+this.err(p,k*.7)),o.to[2]+this.err(p,k),{v,curl:o.curl||0,back:n==='head'||n==='dive'?0:-4});this.strike(p,f.V,{shot:!o.clear,curl:o.curl||0,back:n==='head'||n==='dive'?0:-4,noOff:true,cool:.5})}}},
  acroStep(p,dt){const A=p.acro;A.t+=dt;if(A.t<A.T){const r=Math.max(.02,A.T-A.t),k=Math.min(1,dt/r*1.0),vx=(A.x-p.x)/r,vz=(A.z-p.z)/r,l=hy(vx,vz),m=Math.min(1,8.4/(l||1));p.vx=mix(p.vx,vx*m,Math.min(1,dt*22+k));p.vz=mix(p.vz,vz*m,Math.min(1,dt*22+k));if(A.face!=null)p.yaw+=ad(A.face,p.yaw)*Math.min(1,dt*14)}
    else{const fall=/bike|dive|side/.test(A.n);p.vx*=Math.exp(-(fall?2.6:1.4)*dt);p.vz*=Math.exp(-(fall?2.6:1.4)*dt);if(A.t>A.T+(fall?.42:.22)){p.acro=null;if(fall){p.down=A.n==='side'?.55:.85;p.up=0;p.fallA=A.n==='bike'?p.yaw+Math.PI:A.n==='side'?p.yaw-A.side*1.57:p.yaw}}}
    p.x+=p.vx*dt;p.z+=p.vz*dt},
  /** the computer decides about a ball in the air */
  air(p){if((p.airT||0)>this.t||p.cool>0||p.kick||this.ball.held)return;p.airT=this.t+.09+this.rnd()*.05;const c=this.contact(p,.45);if(!c)return;if(p.ret&&p.ret.to){if(c.n!=='first'&&c.n!=='bike'){const u=p.ret.to;p.ret=null;this.aerial(p,c,{m:u,ret:true,err:.8});this.emit('return',{p,to:u})}return} // he was asked to play it back
    const s=this.dir[p.t],gx=this.goalX(p.t),dg=hy(gx-c.x,c.z),att=p.x*s>0,ang=Math.abs(Math.atan2(GW-c.z,Math.abs(gx-c.x))+Math.atan2(GW+c.z,Math.abs(gx-c.x)));
    const lt=this.ball.lastT;if(att&&dg<(c.n==='head'||c.n==='dive'?14:20)&&ang>.24){let q={first:.55,head:.9,volley:.65,side:.45,bike:.40,dive:.7}[c.n];if(c.n==='bike'||c.n==='side')q*=cl((p.a.tec-68)/18,0,1);if(this.rnd()>q*(this.weak(p)?.25:1))return;const k=this.team(1-p.t)[0],w=k.z>0?-1:1;this.aerial(p,c,{to:[gx,.3+this.rnd()*1.7,w*(1.2+this.rnd()*2.0)],pow:.45+this.rnd()*.4,err:1.1});return}
    if(c.n!=='head'&&c.n!=='dive')return;if(this.rnd()<.25){p.airT=this.t+.3;return}
    if(p.x*s<-18)this.aerial(p,c,{to:[c.x+s*20,2.2,cl(c.z+Math.sign(c.z||1)*9,-PZ+2,PZ-2)],pow:.7,clear:true});else{const m=this.bestMate(p,17,true);if(m)this.aerial(p,c,{m,err:1})}}};
