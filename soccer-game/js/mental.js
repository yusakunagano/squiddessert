// The head: how a man feels, 0..1, .6 is his ordinary self. It moves with what happens on the pitch and it matters for what he does next.
const cl=(x,a,b)=>x<a?a:x>b?b:x;
export const mental={
  base(d,i){return cl(.60+((d.x&&d.x.men||0))+((d.num*7+i*5)%9-4)*.008,.45,.78)},
  /** k: how strongly it counts. 0 at his ordinary self, + when he is flying, - when his head is down */
  mood(p){return p.men-.6},
  mind_(p,v,why){if(!p||p.men===undefined)return;const o=p.men;p.men=cl(p.men+v*(v>0?1.15-p.men*.5:1.0),.05,1);if(p.user&&Math.abs(v)>=.03)this.ev.push({n:'mood',p,v:p.men-o,why})},
  /** everything the match reports passes here once */
  feel(n,o){const T=(t,v,why)=>{for(const p of this.team(t))this.mind_(p,v,why)};switch(n){
    case'goal':{const l=this.score[o.t]-this.score[1-o.t];T(o.t,l===1?.12:.08,'得点');T(1-o.t,l>=2?-.13:-.09,'失点');if(!o.own){this.mind_(o.p,.22,'自分のゴール');if(o.as)this.mind_(o.as,.12,'アシスト')}else this.mind_(o.p,-.25,'オウンゴール');break}
    case'beat':this.mind_(o.p,.055,'かわした');this.mind_(o.q,-.045,'抜かれた');break;
    case'tackle':this.mind_(o.p,.055,'奪った');this.mind_(o.o,-.045,'奪われた');break;
    case'miss':this.mind_(o.p,-.05,'シュートが外れた');break;
    case'save':this.mind_(o.p,.08,'止めた');this.mind_(o.from,-.025,'止められた');break;
    case'block':this.mind_(o.p,.03,'体で止めた');break;case'post':this.mind_(this.shot&&this.shot.p,-.04,'ポスト');break;case'whiff':this.mind_(o.p,-.05,'空振り');break;
    case'return':this.mind_(o.p,.02);this.mind_(o.to,.035,'ワンツー');break;
    case'foul':this.mind_(o.p,o.card?-.12:-.04,o.card?'イエローカード':'ファウル');this.mind_(o.o,.02);break;
    case'trap':if(o.from&&o.from.t===o.p.t&&o.from!==o.p){this.mind_(o.from,.006);this.mind_(o.p,.004)}break;
    case'pkres':{const k=this.pk.k,g=this.pk.g;this.mind_(k,o.ok?.12:-.18,o.ok?'決めた':'外した');this.mind_(g,o.ok?-.06:.15,o.ok?'決められた':'止めた');break}}},
  /** time heals: back towards his own level; a captain on the pitch lifts the others; tired legs weigh on the head */
  calm(dt){const C=[0,1].map(t=>this.team(t).some(p=>p.d.cap)),u=dt/this.halfLen;for(const p of this.P){const b=p.men0-(1-p.en)*.10+(C[p.t]&&p.men<p.men0?.05:0);p.men=cl(p.men+(b-p.men)*u*(C[p.t]&&p.men<b?3.4:2.2),.05,1)}}};
