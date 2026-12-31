// Formations and ways to play. Places are in the order GK LB CB CB RB DM CM CM LW ST RW; x runs from the own goal (-1) to the other (1).
export const FORMS={
 '4-3-3':[[-1,0],[-.60,-.72],[-.70,-.25],[-.70,.25],[-.60,.72],[-.40,0],[-.18,-.38],[-.12,.38],[.30,-.74],[.42,0],[.30,.74]],
 '4-4-2':[[-1,0],[-.60,-.72],[-.70,-.25],[-.70,.25],[-.60,.72],[-.30,-.22],[-.10,-.78],[-.24,.22],[.36,-.18],[.42,.20],[-.10,.78]],
 '4-2-3-1':[[-1,0],[-.60,-.72],[-.70,-.25],[-.70,.25],[-.60,.72],[-.36,-.24],[-.34,.24],[.10,0],[.14,-.70],[.44,0],[.14,.70]],
 '3-5-2':[[-1,0],[-.22,-.84],[-.68,-.44],[-.68,.44],[-.22,.84],[-.72,0],[-.26,-.28],[-.22,.28],[.38,-.20],[.42,.20],[.06,0]],
 '3-4-3':[[-1,0],[-.24,-.82],[-.68,-.44],[-.68,.44],[-.24,.82],[-.72,0],[-.26,-.24],[-.24,.24],[.32,-.60],[.44,0],[.32,.60]],
 '5-3-2':[[-1,0],[-.52,-.84],[-.70,-.44],[-.70,.44],[-.52,.84],[-.74,0],[-.26,-.42],[-.20,.42],[.34,-.20],[.40,.20],[-.30,0]],
 '4-1-4-1':[[-1,0],[-.60,-.72],[-.70,-.25],[-.70,.25],[-.60,.72],[-.44,0],[-.12,-.26],[-.12,.26],[.02,-.78],[.42,0],[.02,.78]],
 '3-4-2-1':[[-1,0],[-.16,-.84],[-.68,-.44],[-.68,.44],[-.16,.84],[-.72,0],[-.30,-.22],[-.26,.22],[.26,-.36],[.44,0],[.26,.36]]};
// fwd: how much a pass forward is worth; len: price of a metre of pass; hold: patience on the ball; runs: runs in behind; wide: width; cross: crosses
export const STYLES={pos:{n:'ポゼッション',fwd:.42,len:.015,hold:1.15,runs:.40,wide:1.04,cross:.8,long:0},ctr:{n:'カウンター',fwd:.85,len:.003,hold:.8,runs:.75,wide:.96,cross:.9,long:.12},side:{n:'サイド攻撃',fwd:.55,len:.008,hold:1,runs:.55,wide:1.13,cross:1.9,long:.04},long:{n:'ロングボール',fwd:.75,len:-.004,hold:.7,runs:.65,wide:1,cross:1.2,long:.38}};
export const PRESS={high:{n:'ハイプレス',line:8,chase:52,second:40,tired:1.30},mid:{n:'ふつう',line:0,chase:16,second:-14,tired:1},low:{n:'引いて守る',line:-9,chase:-6,second:-20,tired:.84}};
export const MIND=[{n:'守備的',push:-6,runs:.5},{n:'バランス',push:0,runs:1},{n:'攻撃的',push:6,runs:1.45}];
const F=Object.keys(FORMS).slice(0,7),S=Object.keys(STYLES),P=['high','mid','mid','low'];
/** the plan a club comes with */
export const plan=t=>{let h=7;for(const c of t.id)h=(h*31+c.charCodeAt(0))%9973;return{form:t.form||F[h%F.length],style:t.style||S[(h>>3)%(t.power>82?3:S.length)],press:t.press||(t.power>86&&h%3?'high':P[(h>>5)%4]),mind:1}};
export const tactics={
  setPlan(t,o){Object.assign(this.tac[t],o)},
  /** man i of team t goes off, substitute k comes on; before the clock starts it is simply the line-up */
  sub(t,i,k){const B=this.bn[t],p=this.P[t*11+i],d=B[k],free=this.half===1&&this.clock<.5;if(!d||(d.pos==='GK')!==p.gk||!free&&this.subs[t]>=5||this.mode==='pk')return false;const old=p.d;p.d=d;p.a=this.quality(d,i);p.men=p.men0=this.base(d,i);p.men=Math.min(1,p.men+.08);p.en=1;p.st=1;p.yel=0;p.kick=p.acro=p.fx=p.ret=null;p.down=0;if(free)B[k]=old;else{B.splice(k,1);this.subs[t]++}this.emit('sub',{t,p,old,d,free});return true},
  /** the computer changes tired legs when the ball is out */
  fresh(t){if(this.minute()<58||this.state!=='dead'||this.subs[t]>=4||this.t<(this.nextSub||0))return;const kind=d=>/CB/.test(d.pos)?0:/WB/.test(d.pos)?1:/MF/.test(d.pos)?2:3;const L=this.team(t).filter(p=>!p.gk&&!p.user&&p!==this.dead.k).sort((a,b)=>a.en-b.en);for(const p of L){const k=this.bn[t].findIndex(d=>d.pos!=='GK'&&kind(d)===kind(p.d));if(k>=0&&p.en<.8){this.nextSub=this.t+12;this.sub(t,p.i,k);return}}},
  /** the computer's bench: chase the game when behind, close it when ahead */
  bench(){for(let t=0;t<2;t++){if(this.bn[t].length&&!(t===this.my&&this.user.user))this.fresh(t);const c=this.tac[t];if(c.fixed)continue;const d=this.score[t]-this.score[1-t],m=this.minute();const k=m>60&&d<0||d<-1?2:m>70&&d>0?0:1;if(c.mind!==k){c.mind=k;this.emit('bench',{t,mind:k})}}}};
