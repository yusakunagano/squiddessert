// Medero's neutral-stance forehand, seconds from the string-bed contact.
// Waist and rib cage are independent. Ground reaction starts the pelvis
// turning while the shoulders are still closed and the racket head is dropping.
//       time  pelvis chest sink lean shift forward  wrist (R,F,H)     guide hand     shaft (R,up,F)
const medDriveKeys=[
  [-.80, 0,    0,  .12,.28,  0,    0,   .29,.4,.85,    .175,.35,1.065,  .22,.95,.2],
  [-.62, .26, .48,.132,.26, .03, -.012, .4,.33,1.02,   .25,.42,1.21,    .3,.91,.13],
  [-.46, .59,1.05,.142,.24, .09, -.059, .55,.05,1.22,  .31,.56,1.29,    .32,.87,-.36],
  [-.31, .69,1.31,.166,.23, .139, -.068, .56,-.29,1.18, .33,.63,1.26,    .29,.73,-.64],
  [-.21, .47,1.23,.18, .27, .13, -.055, .57,-.42,.91,  .23,.67,1.2,     .25,.15,-.96],
  [-.13, .16, .94,.172,.29, .09, -.048, .59,-.27,.792, .065,.67,1.19,   .31,-.2,-.93],
  [-.068,-.12,.55,.137,.25, .052,.008,  .55,.105,.793,-.15,.62,1.21,    .6,-.31,-.76],
  [-.03,-.29, .24,.118,.2,  .03, .041,  .46,.337,.867,-.27,.453,1.16,    .83,-.23,-.51],
  [0,  -.414,-.055,.1,.17, .012,.063,  .397,.50,.97,  -.363,.328,1.101,   .966,-.085,-.244],
  [.04,-.526,-.39,.087,.15,-.024,.094,  .27,.626,1.113,-.347,.263,1.098,  .79,.34,.51],
  [.09,-.599,-.766,.072,.13,-.066,.12,  .097,.661,1.269,-.321,.204,1.102,  .395,.829,.394],
  [.16,-.67,-1.065,.065,.137,-.1,.137,-.205,.478,1.419, -.295,.27,1.066, -.211,.906,-.371],
  [.255,-.74,-1.23,.076,.154,-.127,.13,-.34,.206,1.4,-.28,.21,1.028,   .077,.272,-.961],
  [.339,-.73,-1.19,.094,.18,-.13,.123, -.336,.152,1.337,-.25,.218,1.046,.16,-.42,-.89],
  [.454,-.56,-.913,.121,.213,-.088,.078,-.295,.35,1.29,-.23,.31,1.07,   -.273,-.403,-.845],
  [.602,-.205,-.373,.129,.249,-.027,.022,.024,.498,1.044,-.01,.43,1.124,-.632,.68,-.24],
  [.764,0,    0,  .12,.28,  0,   0,   .29,.4,.85,    .175,.35,1.065,  .22,.95,.2]
];
function medDrive(time,point,p){
  const keys=medDriveKeys;
  let i=0;
  while(i<keys.length-2 && time>keys[i+1][0])i++;
  const prev=keys[Math.max(i-1,0)],a=keys[i],b=keys[i+1],next=keys[Math.min(keys.length-1,i+2)];
  const duration=b[0]-a[0],u=THREE.MathUtils.clamp((time-a[0])/duration,0,1);
  // Time-aware Hermite interpolation, with a stationary tangent at extrema.
  const sample=k=>{
    const slope=(l,r)=>(r[k]-l[k])/(r[0]-l[0]);
    const tangent=(l,r)=>l*r>0?2*l*r/(l+r):0;
    const v=slope(a,b),m=i?tangent(slope(prev,a),v):0;
    const n=next===b?0:tangent(v,slope(b,next));
    return a[k]+(b[k]-a[k])*u*u*(3-2*u)+duration*u*(1-u)*(m*(1-u)-n*u);
  };
  const window=(a,b,c,d)=>serveEase((time-a)/(b-a))*(1-serveEase((time-c)/(d-c)));
  const load=window(-.76,-.355,.35,.75);
  const reach=window(-.129,-.016,.014,.114);
  // Move the target through the contact, even while correcting for reach.
  // The ball and collision remain controlled by the match simulation.
  const t=THREE.MathUtils.clamp(time,-.116,.116),side=sideSign(p.team);
  const path=point.clone();
  path.z-=side*12.4*t/(1+41*t*t);
  path.y+=t*(5.32+13*t);
  path.x-=side*(p.lefty?-1:1)*t*(1.4+44*t);
  
  const push=window(-.218,-.02,.112,.495);
  const depth=THREE.MathUtils.clamp(1.02-point.y*1.8/p.char.h,-.37,.49)*window(-.45,-.09,.07,.42);
  const pose={tw:sample(2),cr:sample(3)+.31*depth,bend:sample(4)+.22*depth,
    h:[sample(7),sample(8),sample(9)-.54*depth],l:[sample(10),sample(11),sample(12)],
    hy:-.31*sample(2),hp:-.092*push,eu:.43*window(-.66,-.38,-.28,-.11)+.48*window(.035,.145,.34,.564),
    wr:-1.61*window(-.046,.213,.358,.663),wf:-.34*(1-load),wl:.64*(1-load)};
  return {pose,time,drive:load,point,reach,forehand:true,med:{
    path,hip:sample(1),x:sample(5),f:sample(6),axis:new V3(sample(13),sample(14),sample(15)).normalize(),
    guide:window(-.74,-.438,.438,.75),coil:window(-.74,-.367,-.153,.012),
    extend:window(-.091,.07,.222,.542),step:window(-.373,-.128,.381,.656),
    pivot:window(-.075,.184,.309,.583),swing:window(-.47,-.22,.322,.704)
  }};
}
// Handle centre in the palm, measured from the wrist.
const GRIP_Y=.092,GRIP_Z=.016;
// 打点の高さによる打ち分け。同じ構えに、低い球・高い球の形を足す。
// Low balls: long stride, deep knees, racket head under the ball, high finish.
// High balls: tall posture, take-back at shoulder height, a flatter swing that
// wraps lower. Volleys block down from above, or lift from beside the shin.
const HEIGHT_FORMS={
  fs:{
    low:{start:{h:[0,.02,-.2],cr:.08,bend:.2,l:[0,.02,-.12]},hit:{h:[0,.05,-.3],cr:.14,bend:.27,sl:.14,l:[0,0,-.14]},
      mid:{h:[0,-.05,.1],cr:.06,bend:.12},end:{h:[.14,-.02,.27],cr:.02,bend:.03,wr:.2}},
    high:{start:{h:[.05,.06,.34],cr:-.09,bend:-.14,l:[0,.05,.16]},hit:{h:[.05,.05,.38],cr:-.07,bend:-.12,eu:.35,l:[0,0,.1]},
      mid:{h:[-.05,.04,.03],cr:-.03,bend:-.03,tw:-.12},end:{h:[-.07,.05,-.25],bend:.03,tw:-.08}}
  },
  bs:{
    low:{start:{h:[0,.02,-.2],cr:.08,bend:.2,bsAxis:[.1,-.2,0]},hit:{h:[0,.04,-.3],cr:.14,bend:.27,sr:.12,bsAxis:[.1,-.42,0]},
      mid:{h:[0,0,.08],cr:.06,bend:.12},end:{h:[0,0,.13],cr:.02}},
    high:{start:{h:[.02,.04,.34],cr:-.11,bend:-.15,bsAxis:[0,.42,0]},hit:{h:[.03,.04,.4],cr:-.09,bend:-.12,bsAxis:[0,.2,0]},
      mid:{h:[.04,.03,.02],cr:-.02,bend:-.02},end:{h:[.08,.05,-.18],bend:.02}}
  },
  bs1:{
    low:{start:{h:[0,.02,-.2],cr:.1,bend:.22},hit:{h:[0,.05,-.3],cr:.15,bend:.3,sr:.14},
      mid:{h:[0,.02,-.02],cr:.08,bend:.14},end:{h:[-.03,.1,.08],cr:.03}},
    high:{start:{h:[0,.05,.38],cr:-.07,bend:-.1},hit:{h:[.02,.03,.42],cr:-.05,bend:-.1},
      mid:{h:[.03,.03,.1],bend:-.03},end:{h:[.08,.1,-.2]}}
  },
  slice:{
    low:{start:{h:[0,.02,-.14],cr:.12,bend:.24},hit:{h:[0,.04,-.34],cr:.18,bend:.34,sl:.1,sr:.1},
      mid:{h:[0,.05,-.2],cr:.16,bend:.28},end:{h:[0,.06,-.02],cr:.08,bend:.12}},
    high:{start:{h:[0,0,.2],cr:-.08},hit:{h:[0,.02,.42],cr:-.11,bend:-.05},
      mid:{h:[0,0,.22],cr:-.08},end:{h:[0,0,.06],cr:-.05}}
  },
  fv:{
    low:{start:{h:[0,.03,-.22],cr:.05,bend:.1},hit:{h:[0,.05,-.2]},mid:{h:[0,.04,-.1]},end:{h:[0,.02,.03]}},
    high:{start:{h:[.05,-.16,.52],cr:-.13,bend:-.3,tw:.16,eu:.55,l:[-.04,.06,.52]},hit:{h:[.02,-.02,.62],cr:-.14,bend:-.24,tw:.05,eu:.5,l:[-.06,-.05,.2]},
      mid:{h:[-.05,.02,.3],cr:-.11,bend:-.12,tw:-.12,eu:.25},end:{h:[-.12,.02,.14],cr:-.08,bend:-.08,tw:-.1}}
  },
  bv:{
    low:{start:{h:[0,.05,-.3],cr:.1,bend:.24,l:[0,.03,-.3]},hit:{h:[.02,.08,-.5],cr:.12,bend:.42,sr:.1,l:[-.04,-.05,-.2]},
      mid:{h:[0,.05,-.4],cr:.13,bend:.38},end:{h:[0,.03,-.12],cr:.1,bend:.18}},
    high:{start:{h:[.04,-.05,.4],cr:-.08,bend:-.12,tw:-.12,l:[.04,-.05,.36]},hit:{h:[.04,.02,.66],cr:-.12,bend:-.12,tw:-.12,eu:.5,l:[-.06,-.1,.05]},
      mid:{h:[.04,.02,.4],cr:-.1,bend:-.08,eu:.3},end:{h:[.05,.02,.18],cr:-.06,bend:-.06}}
  }
};
HEIGHT_FORMS.fsl=HEIGHT_FORMS.bsl=HEIGHT_FORMS.slice;
HEIGHT_FORMS.fvs=HEIGHT_FORMS.fv;HEIGHT_FORMS.bvs=HEIGHT_FORMS.bvc=HEIGHT_FORMS.bv;
// Contact height as one number: -1 at the shins, 0 at the waist, +1 above the shoulder.
function heightLevel(y,volley,p){
  const h=y*1.8/(p.char?.h||1.8);
  return volley?serveEase((h-1.4)/.45)-serveEase((.98-h)/.5):serveEase((h-1.12)/.4)-serveEase((.88-h)/.45);
}
function shapeByHeight(pose,key,stage,level,amount=1){
  const form=HEIGHT_FORMS[key]?.[level>0?'high':'low']?.[stage],k=Math.abs(level)*amount;
  if(!form||k<.01)return pose;
  const o={...pose};
  for(const name in form){
    const add=form[name],base=pose[name];
    if(!Array.isArray(add))o[name]=(base||0)+add*k;
    else if(Array.isArray(base))o[name]=base.map((v,i)=>v+add[i]*k);
  }
  return o;
}
// Read the height of the next contact while preparing, and ease towards it.
function aimLevel(p,point){
  const swing=p.st<.6&&p.hitPt;
  const key=swing?p.shot:p.prepType,volley=key?.[1]==='v';
  let goal=0;
  if(point)goal=heightLevel(point.y,volley,p);
  else if(VIEWER&&p===human&&p.previewContact&&p.prep>.05)goal=heightLevel(p.previewContact.y,volley,p)*serveEase(p.prep*1.3-.2);
  else if(swing)goal=heightLevel(p.hitPt.y,volley,p);
  else if(state==='rally'&&ball&&lastHitter&&lastHitter.team!==p.team&&(p.prep||0)>.05&&(bounces||volley)){
    const t=contactIn(p);
    if(t!==null)goal=heightLevel(ball.z+ball.vz*t-flightG(ball)*t*t/2,volley,p)*serveEase(1.5-t*1.6);
  }
  p.level=(p.level||0)+(goal-(p.level||0))*(1-Math.exp(-Math.min(.05,frameDt)*15));
  return p.level;
}
// 端での踏ん張り（simulation.js の braceT/K/Dir）。打つ少し前に沈み、振り抜くまで保ち、蹴り返して起き上がる。
function braceForm(p){
  const t=p.braceT??9;
  if(!(p.braceK>0)||t>.62||t<-.5)return 0;
  return p.braceK*serveEase((t+.27)/.21)*(1-serveEase((t-.13)/.34));
}
function rallyMotion(p){
  if(state==='serve'||p.serveSwing&&p.st<.89)return null;
  if((p.shot==='reachF'||p.shot==='reachB')&&p.st<.56){
    const fore=p.shot==='reachF',time=p.st;
    const drive=serveEase((time+.18)/.18)*(1-serveEase((time-.105)/.455));
    const block={...(fore?POSES.fvs.mid:POSES.bvs.mid),cr:.21,bend:.29,er:0};
    const pose=lerpPose(READY_NET,block,drive,true);
    const point=p.hitPt||new V3(p.x+sideSign(p.team)*p.lungeDir*1.55,1,p.y);
    return {pose,drive,point,reach:drive,volley:true,time,stretch:true};
  }
  const preview=VIEWER&&p===human&&p.previewContact;
  const awaiting=preview?p.st>5:state==='rally'&&lastHitter&&p.team!==lastHitter.team&&p.st>.5&&p.prep>.05;
  const key=awaiting?p.prepType:p.shot;
  if(!/^(fs|bs|bs1|fsl|bsl|fv|bv|bvc|fvs|bvs)$/.test(key))return null;
  const volley=key[1]==='v',slice=key.endsWith('sl');
  const compact=volley||(!awaiting?p.compact:isServe&&!preview);
  const medero=p.char?.id==='mederer' && !p.classic && key==='fs' && !compact && !p.akPlanned &&
    (p.lungeT??9)>.8 && (p.jumpT??9)>.84 && !((p.braceT??9)<.9&&p.braceK>.3);
  const wind=medero?.8:key==="fv"?.23:volley?.135:compact?.17:.235,finish=volley?.18:compact?.29:.39;
  const recovery=volley?.28:compact?.32:.41;
  let time=p.st,point=p.hitPt;
  if(awaiting){
    if(preview){time=vw.t-(vw.hitAt||.8);point=p.previewContact;}
    else{
      if(!ball||isServe&&!bounces||p.akPlanned||ball.z>2.9)return null;
      const ahead=contactIn(p);
      if(ahead===null)return null;
      time=-ahead;
      if(time < -(medero?.39:wind))return null;
      const height=ball.z+ball.vz*ahead-flightG(ball)*ahead*ahead/2;
      if(height<0)return null;
      point=new V3(ball.x+ball.vx*ahead,height+.055,ball.y+ball.vy*ahead);
    }
  }
  if(!point||time< -wind||time>=finish+recovery)return null;
  const level=aimLevel(p,point);
  if(medero){
    const sequence=medDrive(time,point,p);
    // A live rally can acquire a landing prediction later than a scripted drill.
    if(!preview && time<-.22){
      const amount=serveEase((time+.39)/.17);
      sequence.pose=lerpPose(prepPose(p),sequence.pose,amount,true);
      sequence.drive*=amount;
    }
    return sequence;
  }
  const backVolley=key==='bv'||key==='bvs';
  const q=backVolley?POSES.bv:POSES[key],ready=volley&&Math.abs(p.y)<7?READY_NET:READY;
  const start=awaiting?prepPose(p):shapeByHeight(q.back2,key,'start',level);
  // Stay taller when hitting on the run, with the legs still driving underneath.
  const running=serveEase((Math.hypot(p.vxs||0,p.vys||0)-1.2)/2.2)*(1-braceForm(p));
  const low=key==='fv'?0:Math.min(.18,Math.max(0,(1-point.y)*.31))*(1-.6*running);
  // Blend by contact height relative to the player's stature.
  const depth=key==='fv'?serveEase((1.1-point.y*1.8/(p.char?.h||1.8))/.68):0;
  const shape=(pose,stage)=>shapeByHeight(pose,key,stage,level,1-.35*running);
  const hit=shape({...q.hit,cr:(q.hit.cr||0)+low,bend:(q.hit.bend||0)+low*.75},'hit');
  const mid=shape(compact&&!volley?lerpPose(hit,q.mid,.68):q.mid,'mid');
  const end=shape(backVolley?{...q.fol,h:key==='bvs'?[-.09,.67,.9]:q.fol.h}:compact?lerpPose(hit,q.fol,volley?.86:.54):q.fol,'end');
  const drive=serveEase((time+wind)/wind)*(1-serveEase((time-finish*.4)/(finish*.6+recovery)));
  // ある瞬間の姿勢。前後の瞬間も求めて混ぜ、ポーズの切り替わり目で動きが折れないようにする。
  // 打点では混ぜる幅を0にして、決めたポーズをそのまま通る。
  const poseAt=time=>{
    let pose;
    if(time<0){
      const u=Math.max(0,1+time/wind);
      pose=timedPose(start,hit,u*u*(1.35-.35*u),volley?'punch':'drive',true);
      pose.tw=(start.tw||0)+((hit.tw||0)-(start.tw||0))*serveEase(u)+.035*Math.sin(Math.PI*u)**2*Math.sign((hit.tw||0)-(start.tw||0));
      if(backVolley){
        // Release the throat before the hitting hand accelerates.
        pose.l=lerp3(start.l,hit.l,serveEase((u-.12)/.82));
        pose.setBV=start.setBV*(1-serveEase((u-.1)/.56));
      }
      if(!volley&&!slice)pose.h[2]-=.105*Math.sin(Math.PI*u);
    }else if(time<finish){
      const u=1-(1-time/finish)**2;
      if(key==='bs'&&!compact){
        const high={...mid,h:[.37,.29,1.48],tw:.74,kl:.13,bsAxis:[.21,.96,-.16]};
        pose=u<.52?timedPose(hit,mid,u/.52,'sweep',true):u<.76?timedPose(mid,high,(u-.52)/.24,'wrap',true):timedPose(high,end,(u-.76)/.24,'wrap');
      }else if(key==='fs'&&!compact&&u>.58){
        // Lead with the elbow, then turn the forearm over the opposite shoulder.
        const wrap={...mid,h:[-.28,.48,1.47],tw:-.91,eu:.49,wr:-1.24,wf:.1};
        pose=u<.83?timedPose(mid,wrap,(u-.58)/.25,'wrap',true):timedPose(wrap,end,(u-.83)/.17,'wrap');
      }else pose=u<.58?timedPose(hit,mid,u/.58,volley?'carry':'sweep',true):timedPose(mid,end,(u-.58)/.42,volley?'carry':'wrap',true);
    }else pose=timedPose(end,ready,(time-finish)/recovery,'reset');
    if(key==='fv'){
      const load=serveEase((time+wind)/wind)*(1-serveEase((time-.11)/.35));
      pose.cr+=load*(.27*depth);
      pose.bend+=load*(.32*depth);
      pose.h[2]-=.31*depth*load;
      if(Array.isArray(pose.l)){
        pose.l[0]-=.39*load;
        pose.l[1]-=.39*load;
        pose.l[2]+=.08*load;
      }
    }
    // Load the legs before accelerating, then let the hips lead the shoulder turn.
    if(!volley&&!slice){
      const load=serveEase((time+wind)/(.54*wind))*(1-serveEase((time+.46*wind)/(.46*wind)));
      const unwind=serveEase((time+.12)/.12)*(1-serveEase(time/.17));
      pose.cr=(pose.cr||0)+.062*load;
      pose.bend=(pose.bend||0)+.055*load;
      pose.tw=(pose.tw||0)+(key==='fs'?1:-1)*.12*load;
      pose.h[2]-=.09*load;
      pose.er=(pose.er||0)+.08*unwind;
    }
    return pose;
  };
  const gap=.034*serveEase(Math.abs(time)/.06),now=poseAt(time);
  const pose=gap<.002?now:lerpPose(now,lerpPose(poseAt(time-gap),poseAt(time+gap),.5,true),.5,true);
  pose.cr=(pose.cr||0)*(1-.35*running);
  // Plant the opposite foot before contact and keep it loaded through the finish.
  const lead=key[0]==='f'?'sl':'sr';
  pose[lead]=Math.max(pose[lead]||0,(volley?.36:.235)*drive);
  const reach=serveEase(1-Math.abs(time)/(time<0?wind*.72:key==='fv'?.15+.12*depth:volley?.15:.14));
  // Stay behind the ball through the push, then ease out into recovery.
  const push=key==='fv'?serveEase((time+wind)/.185)*(1-serveEase((time-.105)/.22)):0;
  return {pose,drive,point,level,reach:key==='fv'?push:reach,volley,slice,time,depth,foreVolley:key==="fv",forehand:key==='fs',backVolley,oneHand:key==='bs1',twoHands:key==='bs'};
}

// Jumping drives and smashes keep their own body motion. Around contact the
// racket still has to be where the ball is.
function overheadStrike(p){
  if(p.serveSwing||p.fallT<FALL_T||VIEWER&&!p.hitPt)return null;
  let time=p.st,point=p.hitPt;
  if(!/^(jk|bjk|sm)$/.test(p.shot||'')||time>.2){
    if(state!=='rally'||!ball||!lastHitter||lastHitter.team===p.team||p.st<.5||!(p.akPlanned||p.prepType==='sm'))return null;
    const ahead=contactIn(p);
    if(ahead===null||ahead>.16)return null;
    time=-ahead;
    point=new V3(ball.x+ball.vx*ahead,ball.z+ball.vz*ahead-flightG(ball)*ahead*ahead/2+.055,ball.y+ball.vy*ahead);
  }
  const reach=serveEase(1-Math.abs(time)/(time<0?.16:.13));
  return point&&reach>0?{point,reach,time}:null;
}

function airForehand(p){
  return p.jumpT<1 && (p.shot==='jk'&&p.st<.85 ||
    p.akPlanned&&p.akSide==='f' || VIEWER&&vw.act==='jk');
}

function computePose(p,onCourt=state==='rally'){
  if (EDITOR && edPlay && p === human) return { pose: edPlayPose(), yaw: 0, ph: 0, mv: 0, sprint: 0, sideStep: false };
  if (EDITOR && edPose && p === human) return { pose: edPose, yaw: 0, ph: 0, mv: 0, sprint: 0, sideStep: false };
  if(p.fallT<FALL_T){
    const t=p.fallT, right=(p.lungeDir||1)*(p.lefty?-1:1)>0;
    const reach={h:[.64,.37,1.06],l:[-.53,.36,1.04],cr:.17,bend:.38};
    const brace={h:right?[.51,.34,.44]:[.47,.52,.94],
      l:right?[-.43,.41,.9]:[-.51,.34,.44],bend:.8,cr:.27,sl:.13,sr:-.1};
    const tuck={...brace,cr:.32,bend:.91,sl:.2,sr:-.15};
    const pose=t<.18?lerpPose(READY,reach,t/.18):
      t<.5?lerpPose(reach,brace,(t-.18)/.32):
      t<1.14?lerpPose(brace,tuck,(t-.5)/.64):lerpPose(tuck,READY,(t-1.14)/(FALL_T-1.14));
    return {pose,yaw:0,ph:0,mv:0,sprint:0,sideStep:false};
  }
  const ph = p.walk || 0, mv = p.mv || 0;
  // 走る向きに体を向ける。速く遠くへ走るほど、はっきりその方向を向く（後ろへ下がるときは横向きで）
  const sgn = sideSign(p.team), latV = (p.vxs || 0) * sgn, fwdV = -(p.vys || 0) * sgn, spd = Math.hypot(latV, fwdV);
  const sprint = Math.max(0, Math.min(1, (spd - 0.9) / 1.3));
  const hustle = onCourt && ball ? sprint * Math.max(0, Math.min(1, (Math.hypot(ball.x - p.x, ball.y - p.y) - 5) / 6)) : 0; // ボールが遠いほど必死に
  // Backpedal until the outside hip opens. A tiny change in lateral
  // velocity must not flip the player 180 degrees while retreating.
  const runYaw=Math.atan2(latV,Math.max(.13,fwdV,-.54*fwdV));
  const netPos=Math.abs(p.y)<7;
  const recovery=/^(fs|bs|fv|bv)/.test(p.shot||'')&&!p.serveSwing
    ? serveEase(((p.st??9)-.085)/.22)*(1-serveEase(((p.st??9)-.78)/.52)):0;
  const cross=serveEase((Math.abs(latV)-Math.abs(fwdV)*.85)/Math.max(.25,spd*.6));
  const close=1-serveEase((Math.abs(p.y)-5.8)/2.2);
  const chase=serveEase((spd-1.48-.57*close)/1.78)*(1-.5*recovery)*(1-.16*close);
  const shuffle=onCourt?cross*(1-chase):0;
  const sideStep=shuffle>.48;
  const open=sprint*(1-shuffle);
  let yaw=runYaw*open+.097*latV*(1-open);
  const handY = p.lefty ? -1 : 1;
  // Drop step: nobody backpedals at speed. Open one hip and run back sideways,
  // on the racket side unless the ball is clearly over the other shoulder.
  if(fwdV>-.5)p.backSide=0;
  const retreat=onCourt?serveEase((-fwdV-1.05)/1.2)*(1-serveEase((Math.abs(latV)-.8)/1.1)):0;
  if(retreat>0){
    if(!p.backSide)p.backSide=ball&&(ball.x-p.x)*sgn*handY<-1.4&&Math.abs(ball.x)<12?-handY:handY;
    yaw+=(p.backSide*1.12-yaw)*retreat;
  }
  if (state === 'serve' && p === servingPlayer()) yaw = 0.9 * handY;
  else if (p.prepType === 'sm' && (p.prep || 0) > 0.03 && (p.st ?? 9) > 0.7) yaw = 0.9 * p.prep * handY; // スマッシュの構えも横向き
  else if (p.shot === 'sm' && (p.st ?? 9) < 0.5) { const st = p.st ?? 9; yaw = handY * (0.9 * Math.max(0, 1 - st / 0.3) - 0.25 * Math.min(1, st / 0.3) * Math.max(0, 1 - (st - 0.3) / 0.2)); }
  let pose;
  const isStroke = /^(f|b)s/.test(p.shot || ''), svSw = p.shot === 'sm' && p.fromPose === SERVE_DROP, cpt = isStroke && p.compact, D = cpt ? 0.5 : isStroke ? 0.66 : svSw ? 0.8 : 0.5, BACK = isStroke ? 0.42 : svSw ? 0.45 : 0.35, st = p.st ?? 9;
  const serveTime=serveClock(p);
  const rally=rallyMotion(p);
  const tracked=p.hitPt && !p.serveSwing && /^(fs|bs|fv|bv)/.test(p.shot||'');
  if(rally){
    if(recovery && !rally.stretch){
      const run=serveEase((spd-.3)/2.2)*recovery*(1-braceForm(p));
      const ready=rally.volley?READY_NET:READY;
      rally.pose=lerpPose(rally.pose,ready,.62*run*serveEase((rally.time-.14)/.29),true);
      rally.drive*=1-.68*run;
    }
    return {pose:rally.pose,yaw:yaw*(1-rally.drive),ph,mv,sprint,sideStep,shuffle,hustle,rally};
  }
  const jumpBack=(p.akPlanned&&p.akSide==='b')||(VIEWER&&vw.act==='bjk');
  if(jumpBack&&st>.85&&p.jumpT>1){
    pose=lerpPose(READY,POSES.bjk.back1,p.prep||0);
    pose.h[1]+=.2*Math.sin(Math.PI*(p.prep||0));
  }else if(jumpBack&&st>.85&&p.jumpT<.7){
    const q=POSES.bjk;
    const lift=timedPose(q.back1,q.back2,p.jumpT/.22, 'leap');
    pose=lerpPose(VIEWER?q.back1:prepPose(p),lift,p.jumpT/.13);
    pose=timedPose(pose,q.hit,(p.jumpT-.24)/.17, 'leap');
    yaw*=1-serveEase(p.jumpT/.14);
  }else if(p.shot==='bjk'&&st<.85){
    const q=POSES.bjk;
    // Carry the handle above the shoulder before folding the elbows behind it.
    const high={...q.mid,h:[.4,.27,1.56],tw:.84,eu:.42,bsAxis:[.23,.93,-.28],kl:.17};
    const reset={...q.mid,h:[.39,.36,1.25],tw:.48,bsAxis:[.45,.88,.15],kl:0,sr:0};
    pose=st<.14?timedPose(q.hit,q.mid,st/.14, 'sweep',true):
      st<.23?timedPose(q.mid,high,(st-.14)/.09, 'sweep',true):
      st<.43?timedPose(high,q.fol,(st-.23)/.2, 'wrap'):
      st<.49?q.fol:st<.61?lerpPose(q.fol,{...high,kl:0},(st-.49)/.12):
      st<.7?lerpPose({...high,kl:0},reset,(st-.61)/.09):
      lerpPose(reset,READY,(st-.7)/.15);
    yaw*=serveEase((st-.42)/.32);
  }else if(airForehand(p)&&p.prepType==='fs'&&p.st>.5&&p.jumpT<.65){
    const q=POSES.jk;
    const load=timedPose(q.back1,q.back2,p.jumpT/.24, 'leap');
    pose=lerpPose(prepPose(p),load,p.jumpT/.13);
    pose=timedPose(pose,q.hit,(p.jumpT-.26)/.16, 'leap');
    yaw*=1-serveEase(p.jumpT/.14);
  }else if(p.shot==='jk'&&st<.5){
    const q=POSES.jk;
    pose=st<.17?timedPose(q.hit,q.mid,st/.17, 'sweep',true):timedPose(q.mid,q.fol,(st-.17)/.21, 'wrap');
    yaw*=serveEase((st-.33)/.17);
  }else if(serveTime!==null){
    const form=SERVE_FORMS[p.serveForm]||SERVE_FORMS.flat;
    // A kick stays sideways longest, a flat serve turns through the soonest.
    yaw=handY*((.9+form.yaw)*(1-serveEase((serveTime+.25-form.open)/(.28+form.open)))-(.34-form.yaw)* Math.sin(Math.PI*Math.min(1,Math.max(0,serveTime/.72))));
    pose=serveMotion(serveTime,form);
  } else if (!tracked && st < D && POSES[p.shot]) {
    // スイング：引いた位置 → 打点 → 振り抜き途中 → フィニッシュ
    let P0 = POSES[p.shot], k = st / D, from = p.fromPose || P0.back2;
    if (cpt) { P0 = { hit: P0.hit, mid: lerpPose(P0.hit, P0.mid, 0.55), fol: lerpPose(P0.hit, P0.fol, 0.45) }; from = lerpPose(P0.hit, from, 0.65); } // リターン：小さく引いて短く振り抜く
    const a1 = isStroke ? 0.09 : svSw ? 0.1 : 0.12, a2 = isStroke ? 0.36 : svSw ? 0.32 : 0.45, a3 = isStroke ? 0.8 : svSw ? 0.72 : 1; // サーブは最後まで振り切って、フィニッシュで止める // ストロークは振り切った形でひと呼吸止める
    pose = k < a1 ? timedPose(from, P0.hit, k / a1, 'rise',true) : k < a2 ? timedPose(P0.hit, P0.mid, (k - a1) / (a2 - a1), 'sweep',true) : timedPose(P0.mid, P0.fol, 1 - Math.pow(1 - Math.min(1, (k - a2) / (a3 - a2)), 2), 'wrap',true); // 区切りで止まらず、最後だけゆっくり止まる
  } else if(p.shot==='jk'&&st<.85){
    const reset={h:[.04,.65,.91],l:[-.29,.4,1.04],tw:-.26,bend:.17,cr:.09,wr:-.78};
    pose=st<.68?lerpPose(POSES.jk.fol,reset,(st-.5)/.18):lerpPose(reset,READY,(st-.68)/.17);
  } else if (!tracked && !p.serveSwing && st < D + BACK && POSES[p.shot]) {
    pose = lerpPose(cpt ? lerpPose(POSES[p.shot].hit, POSES[p.shot].fol, 0.45) : POSES[p.shot].fol, READY, (st - D) / BACK);
  } else if (state === 'serve' && p === servingPlayer() && !tossing) {
    // ボールつき：横向きのまま腰から前にかがみ、左手でつく
    const q = dribbleQ(timer);
    const pz = dribblePause(timer);
    const D=serveStance();
    // The ball hand leads. Absorb each bounce with a small shift of the
    // shoulders, keeping the racket hand relaxed above the trailing hip.
    const dip=1-q;
    pose={...D,h:[D.h[0],D.h[1]+.016*dip,D.h[2]-.024*dip],
      l:[D.l[0],D.l[1],D.l[2]+.18*q],bend:D.bend-(pz?.15:.09*q),
      tw:D.tw-.026*dip,cr:D.cr+.009*dip};
  } else if ((p.prep || 0) > 0.03 && POSES[p.prepType]) {
    aimLevel(p);
    pose = prepPose(p);
    if (isServe && lastHitter && lastHitter !== p && p.prepType[1] === 's' && !(p.isHuman && p.inp && (p.inp.power || p.inp.lob || p.inp.drop || p.inp.slice))) pose = lerpPose(READY, pose, 0.6); // リターンはテイクバックも小さく
  } else if (recovery>.03 && onCourt && mv>.15){
    pose=netPos?READY_NET:READY;
  } else if (onCourt && mv>.01) {
    // Stay square to the net on small adjustments. The arms are driven by
    // the feet below, without a second, distance-based arm cycle.
    const ready=lerpPose(READY,READY_NET,close,true);
    ready.yw*=1-.7*mv;
    const running={h:[.352,.33,.935],l:[-.25,.32,1.025],tw:.1,wr:-.28,wf:-.13,
      bend:.38+.075*hustle,cr:.055-.041*sprint};
    pose=lerpPose(ready,running,(1-.9*shuffle)*mv*serveEase((spd-.18)/1.85),true);
  } else if(state==='serve' && p.team!==server){
    pose=RECEIVE_READY;
  } else pose = netPos && onCourt ? READY_NET : READY;
  return { pose, yaw, ph, mv, sprint, sideStep, shuffle, hustle, strike:overheadStrike(p) };
}

function liftShoe(f, beat, moving, run, brake, first, early=0){
  // Keep the landing on the same beat even when the player pushes off
  // earlier to change direction. The shin can fold before the knee leads.
  f.flight={
    from:f.point.clone(),beat,early,
    span:1+(first?0:.32*run+.14*moving*(1-run))*(1-.69*brake),
    height:(.027+.052*moving+.117*run)*(1-.36*brake),
    roll:(.17*moving+1.02*run)*(1-.53*brake)
  };
}
// 切り返し：外側の足を進む先へ大きく踏み込んで止まり、その足で逆へ蹴り出す。
// The braking foot lands beyond the point where the body will stop, slides a
// little, holds while the hips sink and come back over it, then pushes off.
const SKID={hard:.05,clay:.34,grass:.13};
function startCut(g,p,h,sg,hand,vx,vz){
  const s=Math.hypot(vx,vz),ux=vx/s,uz=vz/s,across=Math.abs(ux);
  const stop=Math.min(.75,s*s/34),swinging=g.swing&&g.feet[g.swing.i].flight;
  // Sideways the outside foot brakes. Up and back it is whichever foot is coming through.
  const i=across>.5?(ux*sg*hand>=0?1:0):swinging&&g.swing.u<.75?g.swing.i:1-(g.swing?.i??0);
  const c=g.cut={i,ux,uz,across,s,t:0,hold:true,release:0,forward:-uz*sg};
  const at=k=>({x:p.x+ux*(stop+k*h),z:p.y+uz*(stop+k*h)});
  const brake=g.feet[i],inner=g.feet[1-i],sideOf=n=>(n===1?1:-1)*sg*hand;
  const far=at(across>.5?.40:c.forward>0?.36:.31),wide=(1-across)*.15*h;
  const travel=Math.hypot(far.x-brake.point.x,far.z-brake.point.z);
  brake.flight={cut:true,from:brake.point.clone(),goal:new V3(far.x+sideOf(i)*wide,.05*h,far.z),u:0,
    time:Math.min(.17,Math.max(.1,.075+travel*.07)),height:.05+.05*Math.min(1,travel),heel:across<.5&&c.forward>0?1:0};
  const near=at(across>.5?-.17:-.20);
  if(inner.flight||Math.hypot(inner.point.x-near.x,inner.point.z-near.z)>.42*h)
    inner.flight={cut:true,from:inner.point.clone(),goal:new V3(near.x+sideOf(1-i)*wide*1.1,.05*h,near.z),u:0,time:.1,height:.03,heel:0,wait:inner.flight?0:.07};
}
// 端で打つ時の踏み込み：打点の少し前に外側の足を遠くへ着き、滑りながら止まる。
// 片手バックは、前の足を体の前へ大きく交差させて踏み込む。
function startBrace(g,p,h,sg,hand){
  const dir=p.braceDir,T=Math.max(.06,-p.braceT),K=p.braceK,v=Math.max(0,g.vx*dir),stroke=p.prepType||'';
  const outside=dir*sg*hand>=0?1:0,cross=stroke==='bs1'||/^bsl/.test(stroke)&&outside===0;
  const i=cross?1:outside,brake=g.feet[i],inner=g.feet[1-i];
  // Where the body will be at contact, once it has slowed down.
  const x=p.x+dir*(p.braceStop||p.braceT>=0?Math.min(v*Math.max(T,.2),v*v/44+.03*v):v*T*.9+v*v/48),z=p.y+g.vz*T*.6;
  const wide=(cross?.50:.47)*h*(.72+.28*K),slide=(SKID[surf]||.05)*Math.min(1,v/4);
  const net=-sg*(cross?.33:.05)*h;
  const goal=new V3(x+dir*(wide-slide),.05*h,z+net),travel=Math.hypot(goal.x-brake.point.x,goal.z-brake.point.z);
  const c=g.cut={i,ux:dir,uz:0,across:1,s:Math.max(v,3*K),t:0,hold:true,release:0,forward:0,brace:K,cross,slide};
  brake.slide=inner.slide=null;
  brake.flight={cut:true,from:brake.point.clone(),goal,u:0,time:Math.min(Math.max(.07,T-.06),.09+travel*.075),height:.06+.07*Math.min(1,travel),heel:0};
  // The other leg trails, stretched out on the toes behind the stroke.
  const back=new V3(x-dir*(cross?.36:.48)*h*(.7+.3*K),.05*h,z+sg*(cross?.33:.13)*h);
  inner.flight={cut:true,from:inner.point.clone(),goal:back,u:0,time:.13,height:.03,heel:0,wait:inner.flight?0:.05};
  return c;
}
function runCut(g,p,h,v,dt){
  const c=g.cut;c.t+=dt;
  const along=g.vx*c.ux+g.vz*c.uz,foot=g.feet[c.i];
  if(foot.slide){
    const k=foot.slide,u0=k.t/.17;k.t+=dt;const u=Math.min(1,k.t/.17),step=k.d*((1-(1-u)**2)-(1-(1-Math.min(1,u0))**2));
    foot.point.x+=c.ux*step;foot.point.z+=c.uz*step;if(u>=1)foot.slide=null;
  }
  const gone=Math.hypot(p.x-foot.point.x,p.y-foot.point.z)/h;
  if(c.brace){
    // Hold the ground through the hit, then drive back off the same foot.
    const free=!((p.braceT??9)<.17),out=(foot.point.x-p.x)*c.ux/h;
    // The shoe stops skidding once the leg is long enough.
    if(!foot.flight&&out>.60){foot.slide=null;foot.point.x-=c.ux*h*(out-.60)*Math.min(1,dt*20);}
    // Drag the trailing toes along rather than leaving them behind.
    const inner=g.feet[1-c.i],behind=(p.x-inner.point.x)*c.ux/h;
    if(!inner.flight&&behind>.56)inner.point.x+=c.ux*h*(behind-.56);
    // Running past the foot: another step if the ball is still coming, or on into the run.
    if(c.hold&&p.braceT<.08&&!foot.flight&&out<.08){g.cut=null;return;}
    if(c.hold&&(free||!foot.flight&&out<.08)){
      c.hold=false;g.next=1-c.i;g.swing=null;
      for(const f of g.feet){f.slide=null;if(f.flight?.cut)f.flight=null;}
    }
    if(!c.hold)c.release+=dt;
    g.dig=0;g.brace=c.brace*(c.hold?serveEase(c.t/.14):1-serveEase(c.release/.2));
    if(!c.hold&&c.release>.2){g.cut=null;g.brace=0;}
    return;
  }
  if(c.hold&&!foot.flight&&(along<-.55||along<-.1&&gone>.42||v<.3&&c.t>.34||gone>.62||c.t>.7)){
    // Push off: the inside foot opens towards the new direction first.
    c.hold=false;g.next=1-c.i;g.swing=null;
    for(const f of g.feet)f.slide=null;
  }
  const deep=c.hold?serveEase(c.t/.13):1-serveEase((c.release+=dt)/.24);
  g.dig=deep*Math.min(1,c.s/3.6);
  if(!c.hold&&c.release>.24){g.cut=null;g.dig=0;}
}
// Schedule takeoffs in seconds, retaining the fractional step at each frame.
// In a run the trailing foot can leave the ground just before the other lands.
// On a shuffle it stays planted until the outside shoe can take the weight.
function courtSteps(R,enabled,h,sg,hand,shuffle,dt){
  const p=R.p;
  let g=R.gait;
  if(!enabled||!g||Math.hypot(p.x-g.x,p.y-g.z)>.65){
    R.gait=enabled?{x:p.x,z:p.y,vx:0,vz:0,ax:0,az:0,load:0,feet:[],active:false,shuffle:0}:null;
    return null;
  }
  const dx=p.x-g.x,dz=p.y-g.z;
  g.x=p.x;g.z=p.y;
  if(dt<=0)return g.active?g:null;
  const speed=Math.hypot(dx,dz)/dt;
  const k=1-Math.exp(-dt*28),oldX=g.vx,oldZ=g.vz;
  g.vx+=(dx/dt-g.vx)*k;
  g.vz+=(dz/dt-g.vz)*k;
  const limit=v=>Math.max(-1,Math.min(1,v));
  g.ax+=(limit((g.vx-oldX)/(dt*17))-g.ax)*k;
  g.az+=(limit((g.vz-oldZ)/(dt*17))-g.az)*k;
  const v=Math.hypot(g.vx,g.vz);
  const brake=Math.max(0,-(g.ax*oldX+g.az*oldZ)/Math.max(1,Math.hypot(oldX,oldZ)));
  g.load+=(Math.min(1,brake*1.55)-g.load)*(1-Math.exp(-dt*(brake>.1?22:9)));
  g.shuffle+=(shuffle-g.shuffle)*(1-Math.exp(-dt*18));
  if(!g.active&&speed>.14&&g.feet.length===2){
    g.active=true;
    g.next=dx*sg*hand>=0?1:0;
    g.settled=0;
    g.swing=null;
  }
  const bracing=p.braceT<.08&&p.braceK>0&&(p.braceStop||p.braceT>-.2)&&!g.cut?.brace&&g.feet.length===2;
  if(bracing&&!g.active){g.active=true;g.next=p.braceDir*sg*hand>=0?1:0;g.settled=0;g.swing=null;}
  if(!g.active){g.cut=null;g.dig=g.brace=0;return null;}
  const was=Math.hypot(oldX,oldZ);
  if(bracing)startBrace(g,p,h,sg,hand);
  if(!g.cut)g.brace=0;
  if(!g.cut&&brake>.34&&was>1.7&&was>v&&g.feet.length===2)startCut(g,p,h,sg,hand,oldX,oldZ);
  if(g.cut)runCut(g,p,h,v,dt);

  const moving=serveEase((v-.09)/1.12);
  const run=serveEase((v/h-1.12)/2.04)*(1-g.shuffle);
  const settling=v<.24 && speed<.2;
  if(!settling)g.settled=0;
  // Short, quick adjustment steps on approach. Lengthen a full chase stride.
  const period=(.161+.046*moving+.031*run)*Math.min(1,3.21*h/Math.max(1,v));
  let beat=g.swing;
  const held=g.cut?.hold;
  if(held){beat=g.swing||{i:1-g.cut.i,u:0,index:0};beat.u=Math.min(.98,beat.u);}
  else if(!beat||beat.u>=1){
    if(settling&&g.settled>=2){
      g.active=false;
      return null;
    }
    if(settling)g.settled++;
    const i=g.next,f=g.feet[i];
    const first=!beat;
    beat=g.swing={i,first,index:first?0:beat.index+1,u:first?0:beat.u-1};
    g.next=1-i;
    if(!f.flight)liftShoe(f,beat.index,moving,run,g.load,first);
  }
  const support=g.feet[1-beat.i].point;
  const span=Math.hypot(p.x-support.x,p.y-support.z)/h;
  const closing=(g.vx*(p.x-support.x)+g.vz*(p.y-support.z))/Math.max(.1,h*v);
  const hurry=serveEase((closing-.105)/.23)*serveEase((span-.125)/.23);
  const duration=beat.first?.141:period;
  const trailing=g.feet[1-beat.i];
  if(!held && !trailing.flight && closing>.245 && span>.35 && beat.u<1 && v>.6){
    liftShoe(trailing,beat.index+1,moving,run,g.load,false,1-beat.u);
  }
  if(!held)beat.u+=dt*(1+.44*hurry*(1-.86*run))/duration;
  const phase=beat.u;
  // Load the support side at midstance. Keep the head quiet on the bounce.
  const sign=beat.i===0?1:-1;
  g.cycle=sign*Math.cos(Math.PI*(phase-.12*run));
  g.arc=Math.sin(Math.PI*(phase-.095*run))**2;
  g.run=run;
  g.moving=moving;
  g.speed=v;
  g.duration=duration;g.dt=dt;
  const transfer=.024*sg*hand*sign*g.arc*moving;
  g.dx=h*(.044*g.ax+.006*g.vx+transfer*(1-.75*run));
  g.dz=h*(.044*g.az+.006*g.vz+transfer*run*limit(sg*g.vx/2.5));
  g.down=.068*g.load+moving*(.012+g.arc*(.019+.027*run));
  if(g.cut){
    // Sink on the braking leg and lean back over it, towards the way out.
    const c=g.cut,dig=g.dig;
    g.dx-=h*c.ux*.115*dig;g.dz-=h*c.uz*.10*dig;
    g.down+=.085*dig;
  }
  return g;
}
// ラリーの待ち：左右へ軽く跳び、片足ずつ着地する。浮いている足は外へ振り出す。
// goal＝動きの大きさ（0で止まる）、rate＝1秒あたりの着地の数。着いている足は動かさない。
function waitSteps(R,goal,rate,dt){
  const w=R.wait??={k:0,t:Math.random()*2,feet:[0,1].map(()=>({out:0,y:0,roll:0})),x:0,y:0,turn:0};
  w.k+=(goal-w.k)*(1-Math.exp(-dt*(goal<w.k?17:10)));
  if(w.k<.004&&!goal)w.k=0;
  w.t=(w.t+dt*rate)%2;
  const LAND=.60,i=Math.floor(w.t),u=w.t-i,side=i===0?-1:1; // この拍で着地する足の側（体から見て）
  w.feet.forEach((f,n)=>{
    const since=(w.t-n-LAND+4)%2,ground=1-LAND; // その足が着いてからの時間
    const s=since<ground?0:(since-ground)/(2-ground),arc=Math.sin(Math.PI*s);
    f.out=.19*arc;f.y=.125*arc;f.roll=.07+.5*arc*(1-.35*s);
  });
  const air=Math.min(1,u/LAND),rest=Math.max(0,(u-LAND)/(1-LAND));
  const ease=1-Math.exp(-dt*34);
  w.x+=(side*(-1+2*serveEase(air))*.105-w.x)*ease;
  w.y+=(.085*4*air*(1-air)-.045*Math.sin(Math.PI*rest)-w.y)*ease;
  w.turn+=(side*(-1+2*serveEase(air))*.05-w.turn)*ease;
  return w;
}
function placeStep(g,i,foot,toe,h,side,p){
  const f=g.feet[i],flight=f.flight;
  f.landed=false;f.roll=0;
  if(!flight)f.point.y+=(.05*h-f.point.y)*(1-Math.exp(-30*g.dt)); // 足踏みの途中で走り出しても、残った足はすぐ着く
  if(flight?.cut){
    flight.wait=(flight.wait||0)-g.dt;
    if(flight.wait<=0){
      flight.u=Math.min(1,flight.u+g.dt/flight.time);
      const u=flight.u,arc=Math.sin(Math.PI*u);
      f.point.lerpVectors(flight.from,flight.goal,serveEase(u));
      f.point.y=.05*h+h*flight.height*arc;
      // Forward stops land on the heel, sideways stops on the edge of the sole.
      f.roll=flight.heel?-.42*serveEase((u-.3)/.5):.3*arc;
      // Braced feet open towards the ball; a sideways stop stays on the edge.
      const open=g.cut?.brace?(i===g.cut.i?(g.cut.cross?.62:-.58):.06)*g.cut.brace:.12*(g.cut?.across||0);
      const turn=toe+side*open-f.toe;
      f.toe+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,16*g.dt);
      if(u>=1){
        f.flight=null;f.landed=true;f.point.y=.05*h;
        if(g.cut&&i===g.cut.i){f.stomp=Math.min(1,g.cut.s/4.5);f.slide={t:0,d:g.cut.brace?g.cut.slide:(SKID[surf]||.05)*Math.min(1,g.cut.s/4)};}
      }
    }
  }else if(flight){
    // Before the next takeoff an early swing has negative phase. The
    // previous shoe can still be finishing its flight at phase > 1.
    const phase=g.swing.u+g.swing.index-flight.beat;
    const u=Math.min(1,(phase+flight.early)/(flight.span+flight.early));
    // Stay over the toes during push-off, then bring the shoe through
    // underneath the pelvis. Zero travel speed on both ends of the arc.
    const t=serveEase(u-.26*g.run*u*(1-u));
    const arc=Math.sin(Math.PI*u);
    // Predict the landing in court space. Reduce lead sharply under braking.
    const ahead=g.duration*(flight.span-phase+.5*(2-flight.span));
    const lead=Math.min(Math.max(0,ahead),.99*h/Math.max(.1,g.speed))*(1-.76*g.load);
    const lateral=g.shuffle*(.083+.044*g.moving);
    const width=(.161+.038*g.load+lateral-.048*g.run)*h;
    // Follow the running lane with the feet even as the torso turns
    // towards the ball. At low speeds keep a parallel, wider base.
    const steer=g.run*serveEase((Math.abs(g.vx)-.7)/1.52);
    const acrossX=Math.cos(toe)*(1-steer)-steer*g.vz/Math.max(.1,g.speed);
    const acrossZ=-Math.sin(toe)*(1-steer)+steer*g.vx/Math.max(.1,g.speed);
    const goal=new V3(p.x+side*width*acrossX+g.vx*lead,.05*h,p.y+side*width*acrossZ+g.vz*lead);
    const outer=side*sideSign(p.team);
    const other=g.feet[1-i].point;
    const separation=(goal.x-other.x)*outer;
    goal.x+=outer*serveEase((g.shuffle-.23)/.6)*Math.max(0,.242*h-separation);
    const rest=1-g.moving;
    goal.x+=(p.x+outer*.327*h-goal.x)*rest;
    goal.z+=(p.y-goal.z)*rest;
    // The net stance has a different width and yaw from the baseline.
    // Use its actual feet as the final targets so neither shoe snaps on stop.
    goal.lerp(foot,1-serveEase((g.speed-.10)/.39));
    goal.y=.05*h;
    // Ease into a fixed target over the last few centimetres, with an
    // early heel recovery followed by a low, quiet landing.
    const track=1-serveEase((u-.74)/.26);
    if(!flight.target)flight.target=goal;
    else {
      const delta=goal.sub(flight.target).clampLength(0,g.dt*(3.85+.77*g.speed));
      flight.target.addScaledVector(delta,track);
    }
    f.point.lerpVectors(flight.from,flight.target,t);
    f.point.y+=h*flight.height*arc*arc*(1+.42*Math.cos(Math.PI*u));
    // Curve the passing shoe around the support ankle during a crossover.
    // Leave the planted foot alone, including on a sudden reversal.
    const gap=f.point.distanceTo(other)/h;
    if(gap<.38){
      const lane=Math.atan2(g.vx,Math.max(.32,-sideSign(p.team)*g.vz))
        *sideSign(p.team)*serveEase((Math.abs(g.vx)-.8)/1.72);
      const nx=outer*Math.cos(lane),nz=outer*Math.sin(lane);
      const space=nx*(f.point.x-other.x)+nz*(f.point.z-other.z);
      const bend=serveEase((.38-gap)/.33)*Math.min(.17*h,Math.max(0,.229*h-space));
      f.point.x+=nx*bend;f.point.z+=nz*bend;
    }
    const turn=toe-f.toe;
    f.toe+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,10*g.dt+2.1*t)*track;
    f.roll=flight.roll*arc*arc*(.38+1.28*Math.cos(Math.PI*u));
    if(u>=1){f.flight=null;f.landed=true;}
  }
  // The trailing leg of a braced stroke stays on the toes.
  if(g.cut?.brace&&i!==g.cut.i&&!f.flight)f.roll=.62*g.brace;
  // A planted shoe is fixed in court coordinates. Limit only the swing.
  const dx=f.point.x-p.x,dz=f.point.z-p.y,d=Math.hypot(dx,dz)/h;
  const reach=.378+.035*g.shuffle;
  if(flight && !flight.cut && d>reach){
    const extra=d-reach;
    const ratio=(reach+.112*Math.tanh(extra/.112))/d;
    f.point.x=p.x+dx*ratio;
    f.point.z=p.y+dz*ratio;
  }
  foot.copy(f.point);
  return f.toe;
}
// ストロークの踏み込み：前足はつま先を上げてかかとから着き、打つ前に靴底全体で踏みしめる。
// 後ろ足は振り抜きでかかとが浮き、つま先立ちになる。戻り値は靴の傾き（＋でかかとが上がる）。
function weightShift(R,i,rally,standing,trailing,height){
  const roll=R.heelRoll??=[0,0];
  let goal=0;
  const p=R.p,t=rally?rally.time:-1;
  const stroke=rally?!rally.volley&&!rally.stretch:(p.prep||0)>.05&&/^(fs|bs)/.test(p.prepType||'');
  if(standing&&stroke){
    const back=rally?rally.oneHand||rally.twoHands||/^b/.test(p.prepType||p.shot||''):p.prepType[0]==='b';
    if(i===(back?1:0))goal=t<-.03?-.4*serveEase(height/.028):0;
    else if(!trailing&&t>-.05)goal=.44*serveEase((t+.05)/.17)*(1-serveEase((t-.38)/.24));
  }
  roll[i]+=(goal-roll[i])*(1-Math.exp(-Math.min(frameDt,.05)*24));
  return Math.abs(roll[i])<.001?0:roll[i];
}
function updateRig(R){
  // During the slow replay the scoreboard is between points. Run the
  // legs and arms on the recorded clock, without changing match state.
  const playback=typeof replay!=='undefined' && replay?.live;
  const onCourt=state==='rally'||!!playback;
  const p = R.p, cp = computePose(p,onCourt), { ph, mv } = cp;
  // ポーズを毎フレームなめらかに追いかける（急な切り替わりでカクつかないように）
  const inSwing = (p.st ?? 9) < 0.5;
  let tgt = cp.pose;
  // Braking to change direction: square up to the net, arms out for balance,
  // trunk back on a forward stop and over the toes on a retreating one.
  const cut=R.gait?.cut,dig=cut?R.gait.dig*(1-(p.prep||0))*(cp.rally?0:1):0;
  if(dig>.01){
    const side=cut.ux*sideSign(p.team)*(p.lefty?-1:1),back=cut.forward;
    tgt={...tgt,h:[tgt.h[0]+dig*(.07+.09*Math.max(0,-side)),tgt.h[1]-.05*dig,tgt.h[2]-.05*dig],
      bend:(tgt.bend||0)*(1-.45*dig)+dig*(.20*cut.across-.10*Math.max(0,back)+.34*Math.max(0,-back)),tw:(tgt.tw||0)-.22*side*dig};
    if(tgt.l!=='grip')tgt.l=[tgt.l[0]-dig*(.10+.12*Math.max(0,side)),tgt.l[1]-.04*dig,tgt.l[2]-.02*dig];
    cp.yaw*=1-.8*dig*cut.across;
  }
  // 端での踏ん張り打ち：腰を深く落とし、上体は流されずに中へ残す。空いた腕を広げてつり合いを取る。
  const brace=(p.lungeT??9)>.65&&(p.fallT??9)>=FALL_T?braceForm(p):0;
  if(brace>.01){
    const key=cp.rally?p.shot&&p.st<.9?p.shot:p.prepType:p.prepType,side=p.braceDir*sideSign(p.team)*(p.lefty?-1:1);
    const t=p.braceT,up=serveEase((t+.02)/.2)*(1-serveEase((t-.22)/.3)); // 打ちながら脚を伸ばし返す
    const contact=cp.rally?.reach||0,room=cp.rally?Math.hypot(cp.rally.point.x-p.x,cp.rally.point.z-p.y):1;
    const spare=1-contact*serveEase((room-.85)/.3);
    tgt={...tgt,cr:(tgt.cr||0)+brace*(.12-.035*up),bend:(tgt.bend||0)+brace*(.13-.10*up),
      sd:(tgt.sd||0)-side*brace*(.02+.055*up)*spare,h:[tgt.h[0],tgt.h[1],tgt.h[2]+.05*brace*(1-contact)]};
    if(Array.isArray(tgt.l)&&!/^bs$/.test(key||'')){
      const open=/^f/.test(key||'')?[-.68,.16+.12*up,1.20]:[-.52,-.34,1.12],k=brace*(/^f/.test(key||'')?.72*serveEase((t+.16)/.16):.45*serveEase(t/.12));
      tgt.l=tgt.l.map((n,i)=>n+(open[i]-n)*k);
    }
  }
  // 強打：深くためて、腰と肩を大きく回し、地面を蹴り上げながら振り抜く。
  const heavy=cp.rally&&!cp.rally.volley&&!cp.rally.slice&&!cp.rally.med?
    p.st<.9?p.tag==='強打！'?1:p.tag==='踏ん張り！'?.55:0:!playback&&p===human&&p.inp?.power?1:0:0;
  let spring=0;
  if(heavy){
    const t=cp.rally.time,turn=cp.rally.forehand?1:-1;
    const load=heavy*serveEase((t+.235)/.12)*(1-serveEase((t+.09)/.09));
    spring=heavy*serveEase((t+.05)/.10)*(1-serveEase((t-.17)/.3));
    tgt={...tgt,cr:(tgt.cr||0)+.055*load-.05*spring,bend:(tgt.bend||0)+.06*load-.05*spring,tw:(tgt.tw||0)+turn*(.17*load-.15*spring)};
  }
  const svTime=serveClock(p);
  const svFast=svTime!==null && svTime>=-.21 && svTime<.24;
  const motionDt=Math.min(.05,frameDt*(VIEWER?(vw.speed??1):playback?replay.motionScale:1));
  const lock=serveEase(((cp.rally?.reach||0)-.04)/.89);
  const follow=cp.rally?1-serveEase((cp.rally.time-.11)/.4):0;
  const med=cp.rally?.med;
  const kk=svFast?1:med?1-(1-lock)*Math.exp(-motionDt*56):1-(1-lock)*Math.exp(-motionDt*(14+12*(cp.rally?follow:inSwing?1:0))); // 毎フレーム少しずつ追いかけて、角をまるめる
  const tl = tgt.l === 'grip' ? null : tgt.l;
  // Spawn directly in the opening stance instead of unwinding from zero angles.
  if(!R.sm)R.sm={...lerpPose(tgt,tgt,0),yaw:cp.yaw,
    l:tl?tl.slice():[tgt.h[0]-.02,tgt.h[1]-.04,tgt.h[2]-.1]};
  const sm = R.sm, ap = (a, b) => { for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * kk; };
  ap(sm.h, tgt.h);
  sm.bsAxis??=[0,0,0];
  ap(sm.bsAxis,tgt.bsAxis||[0,0,0]);
  const [bx,by,bf]=sm.bsAxis;
  const bsWeight=Math.min(1,Math.hypot(bx,by,bf)*1.4);
  const shaft=new V3(sideSign(p.team)*bx,by,-sideSign(p.team)*bf).normalize();
  ap(sm.l, tl || [sm.h[0] - 0.02, sm.h[1] - 0.04, sm.h[2] - 0.1]);
  for (const k of ['tw', 'cr', 'sl', 'sr', 'kr', 'kl', 'bend', 'eu', 'yw', 'hy', 'hp', 'wr', 'wl', 'er', 'el', 'wf', 'setBV', 'finishBV', 'sd']) sm[k] += ((tgt[k] || 0) - sm[k]) * kk;
  // Damped yaw retains angular velocity through a change of direction.
  if(svTime!==null || !motionDt){sm.yaw=cp.yaw;sm.turnRate=0;}
  else {
    const k=22+18*lock, decay=Math.exp(-k*motionDt);
    const delta=sm.yaw-cp.yaw, v=sm.turnRate||0, slope=v+k*delta;
    sm.yaw=cp.yaw+(delta+slope*motionDt)*decay;
    sm.turnRate=(v-k*slope*motionDt)*decay;
  }
  const pose = { h: sm.h, l: tl ? sm.l : 'grip', tw: sm.tw, cr: sm.cr, sl: sm.sl, sr: sm.sr, kr: sm.kr, kl: sm.kl, bend: sm.bend, eu: sm.eu, yw: sm.yw, hy: sm.hy, hp: sm.hp, wr: sm.wr, wl: sm.wl, er: sm.er, el: sm.el, wf: sm.wf, setBV:sm.setBV, finishBV:sm.finishBV, sd: sm.sd };
  if (!tl) sm.l = [sm.h[0] - 0.02, sm.h[1] - 0.04, sm.h[2] - 0.1];
  const hand = p.lefty ? -1 : 1, hsc = (p.char ? p.char.h : 1.8) / 1.8; // 左利きは左右反転、身長で大きさを変える
  const yaw = sm.yaw + hand * (pose.yw || 0); // 体全体（足ごと）の向き：フォアは右向き、バックは左向き
  const st0 = p.st ?? 9;
  const receiving0 = state === 'serve' && p.team !== server;
  p.rcvK = (p.rcvK ?? 0) + ((receiving0 ? 1 : 0) - (p.rcvK ?? 0)) * Math.min(1, frameDt * (receiving0 ? 4 : 2.5)); // 構えをいきなり解かず、少しずつ戻す
  const receiving = p.rcvK > 0.01, rK = p.rcvK;
  const wideOK = (state === 'serve' && p !== servingPlayer()) || Math.abs(p.y) < HL / 2;
  const sg = sideSign(p.team);
  const rx = sg, fz = -sg; // 右手方向 = (sg,0,0)、ネット方向 = (0,0,-sg)
  const yc = Math.cos(yaw), ys = Math.sin(yaw);
  // 止まっている時も小刻みにステップ（フットワーク）
  // Keep the hitting arm behind the shoulder until the toss starts.
  const backswing=state==='serve' && p===servingPlayer() ? (tossing?1-serveEase((tossT-.035)/.365):1):0;
  const serviceFeet=state==='serve' && p===servingPlayer() || svTime!==null;
  const resting=1-serveEase((mv-.02)/.82);
  R.settle=(R.settle??resting)+(resting-(R.settle??resting))*(1-Math.exp(-24*motionDt));
  const idle=(1-(cp.rally?.drive||0))*(serviceFeet?resting*serveEase(((svTime??0)-.36)/.38):R.settle);
  { const ftT = state === 'rally' && !receiving && Math.abs(p.y) >= HL / 2 && (p.st ?? 9) > 0.9 ? 1 : 0; p.ftK = (p.ftK || 0) + (ftT - (p.ftK || 0)) * (1-Math.exp(-5*motionDt)); } // ストロークの待ち：左右に体重を移しながら足踏み

  const crouch = 0.035 * idle;
  // エアKのジャンプ：空中では脚をピンと伸ばし、着地でひざを深く曲げて衝撃を受ける
  const jt0 = p.jumpT ?? 9, bigJump = (p.jumpAmp ?? 0.5) >= 0.45;
  const airK=airForehand(p);
  const airStraight = !airK && bigJump && jt0 > 0.05 && jt0 < 0.63;
  const landK = bigJump && jt0 >= 0.63 && jt0 < 1.0 ? Math.sin(Math.PI * (jt0 - 0.63) / 0.37) * 0.3 : 0;
  // 前衛はサーブを待つ間は揺れず、腰を深く落としてじっと構える
  const netWait=state==='serve'&&p.role==='front';
  p.lowK=(p.lowK||0)+((netWait?1:0)-(p.lowK||0))*(1-Math.exp(-(netWait?6:7)*motionDt));
  pose.bend+=.13*p.lowK*idle;
  p.swK=(p.swK||0)+((netWait?0:receiving0?1:state==='dead'||state==='serve'&&!serviceFeet?.45:0)-(p.swK||0))*(1-Math.exp(-3.5*motionDt));
  R.swayT=(R.swayT??Math.random()*6)+motionDt*2.75; // レシーブの構え：足を着けたまま、左右へゆらゆら体重を移す
  const swayT = R.swayT, lull=Math.sin(swayT)*idle*p.swK, sway = lull * 0.19 + Math.sin(gtime * 5.2 + p.team * 1.7) * 0.07 * idle * (p.ftK || 0); // レシーブの構え：左右にゆっくり体重を移す
  const gait=courtSteps(R,!serviceFeet && !EDITOR && onCourt && jt0>.71 &&
    (p.fallT??9)>=FALL_T && (p.lungeT??9)>.65,hsc,sg,hand,cp.shuffle||0,motionDt);
  // Drive the pelvis and shoulders from opposite phases of the actual swing foot.
  const freeRun=gait && !cp.rally && st0>.55 && !serviceFeet;
  const effort=freeRun?serveEase((gait.speed-.4)/2.93)*(1-(p.prep||0))*(1-.65*gait.load):0;
  const cycle=freeRun?gait.cycle:0;
  const torsion=freeRun?cycle*effort*(.185-.138*gait.shuffle):0;
  R.counter=(R.counter||0)+(torsion-(R.counter||0))*(1-Math.exp(-motionDt*32));
  const counter=R.counter*(1-(cp.rally?.drive||0));
  pose.tw+=counter;
  const breathing=(1-.8*p.lowK)*idle*(1-(p.prep||0))*(serviceFeet||cp.rally?0:1)*Math.sin(gtime*3.8+1.7*p.team);
  pose.bend+=.026*breathing;
  // A small rise between footfalls, fading under braking and before contact.
  const rebound=gait&&!cp.rally&&st0>.85
    ? .016*(1-gait.arc)*gait.run*(1-gait.load)*(1-(p.prep||0)):0;
  // One split step per incoming shot, with a soft knee bend on landing.
  const incoming=VIEWER&&p.previewContact?vw.t-.16:
    state==='rally'&&lastHitter?lastHitter.team!==p.team?lastHitter.st:
      -Math.min(...players.map(o=>o.team===p.team?9:contactIn(o)??9)):
    state==='serve'&&tossing&&p.team!==server?tossT-tossTc:9;
  const split=st0>.8 && jt0>.85 && (p.lungeT??9)>.8 && (p.fallT??9)>=FALL_T && !cp.rally && incoming>-.11 && incoming<.42
    ? Math.max(idle,1-serveEase(((gait?.speed||0)-1.4)/1.7))*serveEase(1.35-1.35*(p.prep||0)) : 0;
  // Leave the ground just before the strike and land as the ball's direction is clear.
  const hop=split ? .072*split*Math.max(0,1-((incoming-.012)/.121)**2) : 0;
  const cushion=split ? .085*split*serveEase((incoming-.115)/.075)*(1-serveEase((incoming-.2)/.2)) : 0;
  // 相手が打つ直前には両足をそろえ、スプリットステップへつなげる。自分が構え始めたら止める。
  const free=!VIEWER&&!EDITOR&&!playback&&!gait&&!serviceFeet&&!cp.rally&&!split&&st0>.62&&jt0>.85&&(p.lungeT??9)>.8&&(p.fallT??9)>=FALL_T;
  const waitGoal=!free?0:(state==='rally'?1:0)*(1-serveEase((p.prep||0)/.25));
  const wait=waitSteps(R,waitGoal,2.75*(R.pace??=.93+.14*Math.random()),motionDt),waitK=wait.k;
  pose.tw+=hand*wait.turn*waitK+.05*lull;
  const strideY=gait?rebound-gait.down:Math.abs(Math.sin(ph))*.04*mv;
  R.strideY=(R.strideY??strideY)+(strideY-(R.strideY??strideY))*(1-Math.exp(-motionDt*32));
  // Come up on the toes for a high contact.
  const rise=gait||serviceFeet||jt0<1?0:Math.max(0,cp.rally?.level||0)*(cp.rally?.drive||0);
  const bob = (wait.y+(wideOK?.055:.02))*waitK+hop-cushion-landK-(R.sink||0)+.05*rise+.028*spring + (serviceFeet?strideY:R.strideY) - (1 - Math.abs(Math.sin(swayT))) * 0.025 * idle * rK * (1-p.lowK) - .105*p.lowK*idle - crouch - (wideOK ? 0.06 : 0) * idle - (pose.cr || 0) - 0.07 * rK;
  const spineLength=p.char?.id==='mederer'&&!p.classic ? .046 : 0;
  // Keep the peak shoulder height matched to the toss as trunk length varies.
  const jt = p.jumpT ?? 9, jumpH = svTime!==null ? Math.max(0,.184-spineLength*hsc-4.9*(svTime-.01)**2) : jt < 0.7 ? Math.sin(Math.PI * jt / 0.7) * (p.jumpAmp ?? 0.5) : 0; // エアKのジャンプ
  // 体勢を崩したとき：ボールの方へ上半身を大きく傾け、腰を落とす
  const lt = p.lungeT ?? 9, lean = !(p.fallT<FALL_T) && lt < 0.8 ? Math.sin(Math.PI * Math.min(1, lt / 0.8)) * (p.lungeDir || 1) : 0;
  const bendV = pose.bend || 0;
  const LEG = 0.165; // 脚を長くした分だけ上半身を持ち上げる
  // 転んだとき：体ごと横に倒れて、しばらくして起き上がる
  const ft = p.fallT ?? 9, fallK = serveEase(ft/.47)*(1-serveEase((ft-.72)/.68)), fallDir = p.lungeDir || 1;
  // 前足への荷重と着地。両足が浮く前に腰から回り、肩が遅れて返る。
  const drive=svTime===null?(cp.rally?.drive||0):serveEase((svTime+.31)/.43)*(1-serveEase((svTime-.26)/.6));
  const shoulderLift=svTime===null?0:serveEase(tossT/.45)*(-.085+.218*serveEase((svTime+.24)/.24)-.03*(1-serveEase((svTime+.38)/.2)))*(1-serveEase(svTime/.24));
  // Transfer weight toward wide backhands without moving the planted shoes.
  const widePoint=cp.rally?.stretch||cp.rally?.backVolley||cp.rally?.twoHands||cp.rally?.oneHand||brace>.05&&cp.rally&&!cp.rally.volley?cp.rally.point:null;
  let stepX=0,stepZ=0;
  if(widePoint){
    const dx=widePoint.x-p.x,dz=widePoint.z-p.y,d=Math.hypot(dx,dz);
    const load=drive*Math.min(cp.rally.stretch?.46:.29+.09*brace,Math.max(0,d-(cp.rally.twoHands?.39+.62*hsc:.46+.61*hsc)))/Math.max(.01,d);
    stepX=dx*load;stepZ=dz*load;
  }
  // Load the outside hip, unload through contact, and settle over the lead shoe.
  // The shoulder and grip IK keep the contact point in court coordinates.
  if(med){
    stepX+=sg*hand*hsc*med.x;
    stepZ+=fz*hsc*med.f;
  }else if(cp.rally && (cp.rally.forehand||cp.rally.twoHands) && ft>=FALL_T && jt0>.85){
    const t=cp.rally.time;
    const load=serveEase((t+.17)/.091)*(1-serveEase((t+.079)/.079));
    const settle=serveEase(t/.16)*(1-serveEase((t-.16)/.42));
    const side=sg*hand*(cp.rally.forehand?1:-1);
    stepX+=side*hsc*(.086*load-.067*settle);
    stepZ+=fz*hsc*(.049*settle-.048*load);
  }
  // Keep the support shoe down as the opposite foot steps into the volley.
  const blockStep=cp.rally?.foreVolley && !gait && !serviceFeet && ft>=FALL_T && jt0>.85;
  if(!blockStep) R.volleyBase=null;
  else {
    const t=cp.rally.time;
    if(!R.volleyBase || t<R.volleyBase.time-.05)
      R.volleyBase={x:p.x,y:p.y,begin:Math.max(-.19,t),feet:R.plants?.map(v=>v.clone())};
    R.volleyBase.time=t;
    stepZ+=fz*.127*cp.rally.depth*hsc*drive;
    stepX+=sg*hand*.085*hsc*drive;
  }
  // Right-handed one-hander: step across to the left, then pivot over that shoe.
  const one=cp.rally?.oneHand;
  const across=p.prepType==='bs1'&&st0>.8&&!gait?.cut?.brace?serveEase(((p.prep||0)-.18)/.68):0;
  const phase=one?cp.rally.time:0;
  let plant=ft<FALL_T||serviceFeet?0:one?
    Math.max(across,serveEase((phase+.18)/.14))*(1-serveEase((phase-.23)/.37)):across;
  if(gait?.cut?.brace)plant=0;
  if(!plant)R.backAnchor=null;
  if(plant){
    const target=new V3(p.x-sg*hand*.23*hsc,.05*hsc,p.y+fz*.43*hsc);
    if(!R.backAnchor||plant<.99&&phase<=0)R.backAnchor=target;
    // Give the foot back to the running cycle if the player moves out of reach.
    plant*=1-serveEase((R.backAnchor.distanceTo(target)-.24*hsc)/(.35*hsc));
    stepX-=sg*hand*.14*hsc*plant;
    stepZ+=fz*.09*hsc*plant;
  }
  // Slightly lengthen the rib cage between hip and clavicle in Medero's
  // skeleton. The contact constraints still use court coordinates.
  const W0 = (a, f, u, noBob) => { a *= hand; if (!noBob) { u += LEG+(.008*breathing+spineLength)*THREE.MathUtils.smoothstep(u,.78,1.18); a += (sway * hand + hand * (pose.sd || 0)) * Math.min(1, u / 1.2); } if (!noBob && bendV) { const hgt = Math.max(0, u - 0.66 - LEG); f += bendV * 0.55 * hgt; u -= Math.abs(bendV) * 0.25 * hgt * Math.abs(bendV); } if (!noBob && lean) { a += lean * 0.32 * Math.max(0, u - 0.3); u -= Math.abs(lean) * 0.14 * Math.min(1, u); } const a2 = a * yc + f * ys, f2 = -a * ys + f * yc; const shift=gait&&!noBob?Math.min(1.35,Math.max(0,u-.2))*(1-(cp.rally?.reach||0)):0;
    const weight=noBob?0:THREE.MathUtils.smoothstep(u,0,1.25);
    return new V3(p.x+stepX*weight+rx*a2*hsc+(noBob?0:sg*hand*wait.x*waitK*hsc*(1-.35*Math.min(1,Math.max(0,u-.9))))+(shift?shift*gait.dx:0),(u+(noBob?0:bob))*hsc+jumpH,p.y+stepZ*weight+fz*(f2+(med?0:.16*drive))*hsc+(shift?shift*gait.dz:0)); };
  // Match the position that simulation.js commits at the end of the fall.
  const getUp=ft>.72&&ft<FALL_T?Math.sin(1.105)-Math.sin(fallK*1.105):0;
  const W = !fallK && !getUp ? W0 : (a,f,u,noBob)=>{
    const v=W0(a,f,u,noBob), angle=1.105*fallK;
    v.x+=rx*fallDir*(v.y*Math.sin(angle)+1.05*getUp);
    if(!noBob)v.y=v.y*Math.cos(angle)+.068*fallK;
    return v;
  };
  const heading = (T) => { const a2 = Math.cos(T + yaw), f2 = -Math.sin(T + yaw); return Math.atan2(-(fz * f2), rx * a2); }; // ローカル右軸の向き
  const headY = hand * (pose.hy || 0), headP = pose.hp || 0; // 顔の向き（首から上だけ回す）
  const twist = hand * (pose.tw || 0), twc = Math.cos(twist), tws = Math.sin(pose.tw || 0); // tws は W() の中で左右反転されるので、利き手を掛けない値を使う
  // Initiate the forward turn with the pelvis while the shoulders stay wound.
  const kinetic=cp.rally&&!cp.rally.volley&&!cp.rally.slice;
  const phaseT=kinetic?cp.rally.time:0;
  const releaseHip=kinetic?hand*(cp.rally.forehand?-1:1)*.21*
    serveEase((phaseT+.19)/.14)*(1-serveEase((phaseT+.05)/.24)):0;
  const hipTurn=med?hand*med.hip:twist*.3+releaseHip-hand*counter*.94;
  const spineTurn=med?hipTurn*.54+twist*.46:twist*.45+releaseHip*.55;
  if (!R.body && window.HUMAN) setBody(R);
  if(R.tension)R.tension.value.set(twist-hipTurn,pose.bend+(gait?.load||0)*.42);
  if (!R.blendHair && R.g) applyHair(R);
  if (R.body) { const fwd = T => { const h = heading(T); return new V3(-Math.sin(h), 0, -Math.cos(h)); };
    R.bj = { pelvis: W(0, 0, 0.75), belly: W(0, 0, 0.87), chest: W(0, 0, 1.06), neck0: W(0, 0, 1.22), neck1: W(0, .021, 1.384), clav: W(0, 0, 1.18) };
    R.bref = { f: fwd(twist * 0.6) }; R.bfw = { hips: fwd(hipTurn), spine: fwd(spineTurn), chest: fwd(twist * 0.85), neck: fwd(twist * 0.5), legs: fwd(0) }; }
  // 胴体・腰・頭
  const tilt = Math.atan(0.55 * (pose.bend || 0)); // ＋で前かがみ、−で背中を反らす
  R.belly.position.copy(W(0, 0, 0.81)); R.belly.rotation.set(-tilt * 0.35, heading(spineTurn), 0, 'YXZ');
  R.torso.position.copy(W(0, 0, 1.06)); R.torso.rotation.set(-tilt, heading(twist * 0.85), 0, 'YXZ');
  R.chest.position.copy(W(0, 0, 1.21)); R.chest.rotation.set(-tilt, heading(twist * 0.85), 0, 'YXZ');
  R.hips.position.copy(W(0, 0, 0.7)); R.hips.rotation.set(0, heading(hipTurn), 0);
  setLimb(R.neck, W(0, 0, 1.22), W(0, 0, 1.36));
  R.head.position.copy(W(0, .024, 1.407)); R.head.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ');
  R.hair.position.copy(W(0, .009, 1.432)); R.hair.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ'); R.hair.scale.y = 1.1 * R.kW;
  R.hair.rotateX(-0.35 * (1)); // 後頭部側を厚く
  if (R.hairB) { R.hairB.position.copy(W(0, 0, 1.455)); R.hairB.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ'); }
  if (R.hairX) {
    if (p.char.hair === 'long') setLimbMesh(R.hairX, W(0, -0.09, 1.44), W(0, -0.13, 1.17));
    else if (p.char.hair === 'bun') R.hairX.position.copy(W(0, -0.07, 1.57));
    else { R.hairX.position.copy(W(0, -0.01, 1.42)); R.hairX.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ'); }
  }
  { // サーブ中（ボールつき〜振り切るまで）は、顔をずっと相手コートへ向ける
    const svLook = (state === 'serve' && p === servingPlayer()) || (p.shot === 'sm' && p.fromPose === SERVE_DROP && (p.st ?? 9) < 1.3);
    R.lookK = (R.lookK || 0) + ((svLook ? 1 : 0) - (R.lookK || 0)) * (1-Math.exp(-10*motionDt));
    if (R.lookK > 0.01) { const hp0 = R.head.position, tz = -Math.sign(p.y || 1) * HL, tx = 0;
      const want = Math.atan2(-(tx - hp0.x), -(tz - hp0.z)); let cur = R.head.rotation.y, dlt = want - cur; dlt = Math.atan2(Math.sin(dlt), Math.cos(dlt));
      const yv = cur + dlt * R.lookK; for (const o of [R.head, R.hair, R.hairB, R.hairX]) if (o && o !== R.hairX) o.rotation.y = yv; } }
  // Track the incoming ball, hold the contact point briefly, then follow the exit.
  const holdPoint=cp.rally && cp.rally.time>=0 && cp.rally.time<(med ? .196 : .115);
  const eye=R.head.position;
  const focus=holdPoint?cp.rally.point:null;
  const dx=(focus?focus.x:ball?.x)-eye.x,dz=(focus?focus.z:ball?.y)-eye.z;
  const dy=(focus?focus.y:ball?.z)-eye.y;
  const track=onCourt && !serviceFeet && !EDITOR && ft>=FALL_T &&
    Number.isFinite(dx+dy+dz) && Math.abs(dx)<18 && dz*sg<.32;
  const wrapAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
  // Lead the ball with the eyes, not the whole neck. Keep the head still in
  // court space through the contact, even while the chest continues to turn.
  const baseYaw=R.head.rotation.y;
  const local=track?wrapAngle(Math.atan2(-dx,-dz)-baseYaw):0;
  const gazeYaw=THREE.MathUtils.clamp(local*.84,-.96,.96);
  const gazePitch=track?THREE.MathUtils.clamp(Math.atan2(dy,Math.hypot(dx,dz))*.79,-.35,.42):0;
  const followEyes=1-Math.exp(-motionDt*(track?15:8));
  R.eyeYaw=(R.eyeYaw||0)+(gazeYaw-(R.eyeYaw||0))*followEyes;
  R.eyePitch=(R.eyePitch||0)+(gazePitch-(R.eyePitch||0))*followEyes;
  for(const obj of [R.head,R.hair,R.hairB]){
    if(obj){obj.rotation.y+=R.eyeYaw;obj.rotation.x+=R.eyePitch;}
  }
  if(med){
    const t=cp.rally.time;
    const still=serveEase((t+.076)/.076)*(1-serveEase((t-.123)/.192));
    const point=cp.rally.point;
    const fixation=Math.atan2(eye.x-point.x,eye.z-point.z);
    const direction=wrapAngle(fixation-(sg>0?0:Math.PI));
    const target=(sg>0?0:Math.PI)+THREE.MathUtils.clamp(direction*.79,-.82,.82);
    R.head.rotation.y+=still*wrapAngle(target-R.head.rotation.y);
  }
  if(R.hairX && p.char.hair!=='long' && p.char.hair!=='bun')R.hairX.quaternion.copy(R.head.quaternion);
  if(R.head.userData.effort){
    const t=cp.rally?.time??svTime??9;
    const focus=Math.max(.33*(p.prep||0),serveEase((t+.37)/.28)*(1-serveEase((t-.13)/.33)));
    const breath=serveEase((t+.025)/.12)*(1-serveEase((t-.18)/.28));
    const face=R.head.userData.effort.value,k=1-Math.exp(-18*motionDt);
    face.x+=(focus-face.x)*k;
    face.y+=(breath+.26*mv-face.y)*k;
  }
  if(R.head.userData.lid){
    const interval=3.7+.29*p.team;
    const elapsed=(((VIEWER?vw.t:gtime)+1.63*p.team+.61)%interval);
    const tracking=cp.rally||serviceFeet||p.prep>.1;
    R.head.userData.lid.value=tracking?0:serveEase(elapsed/.06)*(1-serveEase((elapsed-.07)/.094));
  }
  animateFace(R);
  if(R.band){
    R.band.position.set(0,.059*R.kW,.004).applyQuaternion(R.head.quaternion).add(R.head.position);
    R.band.quaternion.copy(R.head.quaternion);
    R.band.rotateX(.095);
    R.band.scale.set(R.kW,R.kW,1.14*R.kW);
  }
  // 腕
  // Pump the free arm opposite its leg, reaching back as that foot lands.
  // Keep shuffles, two-handed grips and the swing itself independent.
  const pumping=freeRun&&pose.l!=='grip'?effort*(1-.92*gait.shuffle):0;
  const pumpK=1-Math.exp(-motionDt*19);
  R.runBlend=serviceFeet||pose.l==='grip'?0:
    ((R.runBlend||0)+(pumping-(R.runBlend||0))*pumpK)*(1-lock);
  const armLag=1-Math.exp(-motionDt*38);
  R.armPhase=(R.armPhase||0)+(cycle-(R.armPhase||0))*armLag;
  if(R.runBlend>.001){
    const swing=R.armPhase;
    // The free elbow drives back, with a shorter arc on the racket side.
    const wrist=[-.284+.058*swing,.146+.398*swing,.807+.16*swing+.131*swing*swing];
    pose.l=lerp3(pose.l,wrist,R.runBlend);
    pose.h=lerp3(pose.h,[.348,.237-.195*swing,.91-.1*swing+.06*swing*swing],.83*R.runBlend);
    pose.wr-=.23*R.runBlend;
  }
  const lh = pose.l === 'grip' ? [pose.h[0] - 0.02, pose.h[1] - 0.04, pose.h[2] - 0.1] : pose.l;
  // 肩→肘→手首を2本の骨として解く（IK）。肘は外側・下・後ろ寄りに自然に曲がる
  const L1 = .345 * hsc, L2 = .30 * hsc;
  const handsW = [];
  const fv=cp.rally?.foreVolley?cp.rally:null;
  const setting=!cp.rally && p.prepType==='fv' && !serviceFeet && ft>=FALL_T && p.prep>.03;
  const hold=fv?1-serveEase((fv.time-.105)/.22):setting?serveEase(p.prep/.33):0;
  // Face the incoming line. Keep that line after impact, when ball velocity reverses.
  if(setting || fv?.time<0){
    R.volleyLine=VIEWER?.093:THREE.MathUtils.clamp(-(ball?.vx||0)/Math.max(1,Math.abs(ball?.vy||0)),-.45,.45);
  }
  const setProgress=fv?serveEase((fv.time+.23)/.18):0;
  const normal=(fv||hold) && new V3(R.volleyLine||0,.06+.22*(fv?.depth||0)*setProgress,fz).normalize();
  // A high ball is punched with the head above the wrist, not laid out sideways.
  const level=cp.rally?.level||0,above=Math.max(0,level);
  const angle=.12+setProgress*(.41*(1-.75*above)+1.32*(fv?.depth||0));
  const blockAxis=(fv||hold) && new V3(rx*(p.lefty?-1:1)*Math.sin(angle),Math.cos(angle),0).projectOnPlane(normal).normalize();
  const carry=fv?Math.min(.15,fv.time*1.34):0;

  const strike=cp.rally||cp.strike;
  // ラケットの中心が通る道：打点で止まらず、前へ振り抜きながらボールの位置をちょうど通る。
  const through=(()=>{
    const q=cp.rally;
    if(!q||q.med||q.volley||q.stretch||!q.point)return null;
    const t=THREE.MathUtils.clamp(q.time,-.14,.14),s=t/(1+26*t*t),level=q.level||0;
    return {z:fz*s*(q.slice?8.2:q.twoHands?10.2:11.6),y:s*(q.slice?-2.2-.7*Math.max(0,level):4.6-2.2*level)};
  })();
  const solveArm=(sa,hand,i,upperGrip)=>{
    // Let the collarbone lift as the arm reaches above shoulder level.
    const raise=THREE.MathUtils.smoothstep(hand[2],1.19,1.82);
    const span=sa*(.858-.05*raise);
    const s = [span*twc, -span*tws+.024*raise, 1.17+.055*raise+(i===0?1:-1)*shoulderLift];
    if(R.body?.medero){
      // Protract the leading shoulder and let the opposite scapula slide back.
      const glide=med?(i===0?.056*med.extend-.024*med.coil:.038*med.coil-.02*med.extend):0;
      s[0]+=glide*tws;
      s[1]+=glide*twc;
      s[2]+=(i===0?1:-1)*(med?.032*(med.extend-med.coil):0);
    }
    const S0 = W(...s), Ht = W(...hand); if (!strike && svTime===null && i === 0 && R.hitOff && R.hitW > 0) Ht.addScaledVector(R.hitOff, R.hitW); // 打った瞬間はラケット面がボールに来るよう手を寄せる
    if(ft<FALL_T&&(i===0?1:-1)*(p.lefty?-1:1)===fallDir){
      const brace=serveEase((ft-.16)/.32)*(1-serveEase((ft-1.02)/.37));
      Ht.lerp(new V3(p.x+rx*fallDir*1.12*hsc,.085*hsc,p.y+fz*.37*hsc),brace);
    }
    if(upperGrip)Ht.lerp(upperGrip,bsWeight);
    if(strike?.reach && (i===0||pose.l==='grip'&&!bsWeight)){
      const {reach,volley,slice}=strike;
      const point=med?med.path:strike.point;
      const time=strike.stretch?0:strike.time;
      const axis=point.clone().sub(S0);
      if(med){
        // The wrist leads the racket. A wide ball can straighten the arm, but
        // never displace the player or lengthen the racket to fake a return.
        const delta=axis.clone(),length=Math.hypot(.48,GRIP_Y*R.kW,GRIP_Z*R.kW);
        axis.set(rx*(p.lefty?-1:1)*med.axis.x,med.axis.y,fz*med.axis.z);
        const residual=delta.clone().addScaledVector(axis,-length);
        if(residual.length()>.68*hsc){
          const towards=delta.normalize();
          const angle=axis.angleTo(towards),d=point.distanceTo(S0);
          const maxAngle=Math.acos(THREE.MathUtils.clamp((d*d+length*length-(.68*hsc)**2)/(2*Math.max(.001,d)*length),-1,1));
          if(angle>maxAngle)axis.applyQuaternion(new THREE.Quaternion().slerp(
            new THREE.Quaternion().setFromUnitVectors(axis,towards),1-maxAngle/angle));
        }
      }else if(strike.foreVolley){
        // Set the grip below the head for a chest-high block, flatten for a low pickup.
        axis.copy(blockAxis);
        // Allow extra shaft reach for balls beyond the arm span.
        const delta=point.clone().sub(S0);
        delta.z+=fz*carry;
        const far=serveEase((delta.clone().addScaledVector(axis,-.48).length()-.64*hsc)/.37);
        axis.lerp(delta.normalize(),far);
      }else if(volley)axis.y+=.32+.5*above;
      axis.normalize();
      const grip=point.clone().addScaledVector(axis,kinetic?-Math.hypot(.48,GRIP_Y*R.kW,GRIP_Z*R.kW):-.48);
      if(fv){
        const span=Math.hypot(.48,GRIP_Y*R.kW,GRIP_Z*R.kW);
        grip.sub(point).addScaledVector(normal,-.064*R.kW).setLength(span).add(point);
      }
      grip.z+=med?0:fv?fz*carry:through?through.z*.46:fz*time*(volley?1.15:strike.twoHands&&time>0?1.2:3.1);
      grip.y+=time*(med?0:fv?-.13+.41*fv.depth-1.1*above:slice?-1.7-.6*above:volley?-.35-.9*level:2.45-1.35*level);
      if(i===1)grip.copy(handsW[0]).addScaledVector(point.clone().sub(handsW[0]).normalize(),.09);
      Ht.lerp(grip,reach);
      if(i===0&&strike.twoHands&&time>0)Ht.z-=fz*.115*Math.sin(Math.PI*Math.min(1,time/.14))**2;
    }
    // Allow for the palm offset as well as the grip length. The shoulder
    // can elevate slightly, but the elbow must not force the wrist beyond
    // this target after the IK solve.
    let serveReach=0;
    if(i===0 && svTime!==null && Math.abs(svTime)<.09){
      const point=tossing && ball?new V3(ball.x-(ball.vx||0)*svTime,
        serveContactZ(p)+.055,ball.y-(ball.vy||0)*svTime):p.hitPt;
      if(point){
        serveReach=serveEase(1-Math.abs(svTime)/.09);
        const length=Math.hypot(.48,GRIP_Y*R.kW,GRIP_Z*R.kW);
        const reach=point.clone().sub(S0);
        const span=length+L1+L2-.009*hsc;
        const height=Math.sqrt(Math.max(0,span*span-reach.x*reach.x-reach.z*reach.z));
        S0.y+=serveReach*THREE.MathUtils.clamp(reach.y-height,-.035,.055);
        const grip=point.clone().addScaledVector(reach.subVectors(point,S0).normalize(),-length);
        Ht.lerp(grip,serveReach);
      }
    }
    // Catch up to the ready pose in shoulder space, independent of the run speed.
    if(i===1 && !upperGrip && R.freeArm && st0>.16 && st0<.78 &&
       /^(fv|bv)/.test(p.shot||'') && !p.prep && ft>=FALL_T){
      const target=Ht.clone().sub(S0);
      target.sub(R.freeArm).clampLength(0,3.6*motionDt*hsc);
      Ht.copy(S0).add(R.freeArm).add(target);
    }
    const dir = new V3().subVectors(Ht, S0); let d = dir.length(); dir.normalize();
    const ekA = ((i === 0 ? pose.er : pose.el) || 0)*(i===0 && kinetic ? 1-cp.rally.reach : 1)*(1-serveReach), maxD = L1 + L2 - (ekA > 0.97 ? 1e-5 : 0.002); // 伸ばし切るときは完全にまっすぐ
    if (ekA > 0) d += (L1 + L2 - d) * Math.min(1, ekA / 0.97); else if (ekA < 0) d *= 1 + 0.75 * ekA; // ひじを伸ばす／たたむ（肩と手の距離を変える）
    d = Math.min(d, maxD); d = Math.max(d, 0.12);
    let H = S0.clone().addScaledVector(dir, d);
    { // 体の反対側へ手を伸ばすときは、胸の前を通す（腕が背中に回らないように）
      const C0 = W(0, 0, 1.0), fW = W(tws, twc, 1.0).sub(C0).normalize(), rW = W(twc, -tws, 1.0).sub(C0).normalize();
      const rel = H.clone().sub(C0), cross = Math.max(0, -rel.dot(rW) * Math.sign(sa)), minF = 0.2 + 0.35 * cross, f0 = rel.dot(fW);
      if (i === 0 && ft>=FALL_T && f0 < minF) { H.addScaledVector(fW, (minF - f0) * .5*(1-backswing)*(svTime===null?1:serveEase(Math.abs(svTime)/.09))); /* 元の位置との中間くらい */ dir.subVectors(H, S0); d = Math.min(dir.length(), maxD); dir.normalize(); H = S0.clone().addScaledVector(dir, d); } }
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    // 肘の向き：ふだんは外・後ろ・下。サーブ／スマッシュの右腕は肘を高く上げて曲げる（外・上）
    const eu = i === 0 ? (pose.eu || 0) : 0;
    const pole = new V3().subVectors(W(sa * (2.2 - 0.6 * eu), -0.35 + 0.1 * eu, 0.2 + 2.6 * eu), W(0, 0, 1.25));
    if(med&&i===0){
      const t=cp.rally.time;
      const through=serveEase((t+.166)/.137)*(1-serveEase((t-.38)/.234));
      const wrap=serveEase((t-.015)/.145);
      pole.lerp(new V3(rx*(p.lefty?-1:1)*(.044+.815*wrap),-.92+.43*wrap,fz*(-.39+1.39*wrap)),through);
    }
    if(i===1&&R.runBlend>.001) pole.lerp(W(-.39,-.87,.74).sub(S0),R.runBlend);
    // Keep the elbow behind and above the grip during the service dribble.
    if(i===0 && backswing) pole.lerp(W(.42,-.72,1.31).sub(S0),backswing);
    if(i===0 && hold){
      const lateral=new V3().crossVectors(blockAxis,normal).multiplyScalar(p.lefty?-1:1);
      const along=normal.clone().multiplyScalar(.88).addScaledVector(lateral,-.47);
      // Pick the elbow bend plane that lets the forearm continue into the palm.
      const inside=along.projectOnPlane(dir).negate().normalize();
      pole.lerp(inside,hold);
    }
    pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0); pole.normalize();
    // Carry the elbow bend plane through near-straight arm configurations.
    R.bendPlane??=[];
    const prior=R.bendPlane[i];
    if(prior && !serviceFeet && ft>=FALL_T && jt0>.85 && (cp.rally||st0>.4)){
      prior.addScaledVector(dir,-prior.dot(dir));
      if(prior.lengthSq()>.001){
        prior.normalize();
        const angle=Math.atan2(dir.dot(prior.clone().cross(pole)),prior.dot(pole));
        const limit=motionDt*(med?16:(!cp.rally||cp.rally.time>.26)?6:14);
        pole.copy(prior.applyAxisAngle(dir,Math.max(-limit,Math.min(limit,angle))));
      }
    }
    R.bendPlane[i]=pole.clone();
    const E = S0.clone().addScaledVector(dir, a).addScaledVector(pole, hh);
    R.shoulders[i].position.copy(S0); R.shoulders[i].scale.set(0.062 * R.kW, 0.05 * R.kW, 0.058 * R.kW); setLimb(R.traps[i], W(sa * 0.25 * twc, -sa * 0.25 * tws, 1.27), W(sa * 0.85 * twc, -sa * 0.85 * tws, 1.185)); R.elbows[i].position.copy(E); R.hands[i].position.copy(H);
    if (R.body) { const n = (sa > 0) !== !!p.lefty ? 'R' : 'L'; /* 左利きは鏡写しなので、体のモデルの左右の骨も入れ替える */ R.bj['sho' + n] = S0; R.bj['elb' + n] = E; R.bj['wri' + n] = H; R.bref['p' + n] = pole.clone(); }
    setLimb(R.ua[i], S0, E); setLimb(R.fa[i], E, H); setLimb(R.sleeves[i], S0, S0.clone().lerp(E, 0.45));
    // 拳：手首の先に、前腕の向きにそろえた握りこぶし
    if(i===1){
      R.freeArm??=new V3();
      R.freeArm.subVectors(H,S0);
    }
    const fd = new V3().subVectors(H, E).normalize();
    R.fists[i].position.copy(H).addScaledVector(fd, 0.0); R.fists[i].userData.fd = fd;
    handsW.push(H);
  };
  solveArm(.24,pose.h,0);
  // Volleys aim toward the support hand. On drives the handle leads that hand.
  const followGrip=bsWeight>0&&!(pose.setBV>.001||pose.finishBV>.001);
  if(!followGrip)solveArm(-.24,lh,1);
  // ラケット（手首から先）：向きは前腕から決まる。手首を手のひら⇔手の甲側に曲げる（wf）・手首を回す（wr）で変える
  const Hp = handsW[0].clone(), Cp = new V3();
  // 左利きは、いったん右利きの向きに直して計算し、最後に鏡写しにする（右利きとぴったり左右対称になる）
  const Mx = v => { if (p.lefty) v.x = -v.x; return v; };
  const fdR = Mx((R.fists[0].userData.fd || new V3(0, 1, 0)).clone()).normalize();
  let upR = new V3(0, 1, 0).addScaledVector(fdR, -fdR.y); if (upR.lengthSq() < 1e-3) { const fw0 = new V3(0, 0, fz); upR = fw0.addScaledVector(fdR, -fdR.dot(fw0)); } upR.normalize();
  const wAng = 1.15; // 前腕からラケットまでの角度（親指側）。手首の上下（wf）は後で手のひら⇔手の甲の向きに曲げる
  const yAx = fdR.clone().multiplyScalar(Math.cos(wAng)).addScaledVector(upR, Math.sin(wAng)).normalize();
  let hint = new V3(0, 0, fz); if (Math.abs(yAx.dot(hint)) > 0.9) hint = new V3(0, 1, 0);
  const fa0 = fdR.clone(), wrQ = new THREE.Quaternion().setFromAxisAngle(fa0, pose.wr || 0), yAx0 = yAx.clone(); yAx.applyQuaternion(wrQ); hint.applyQuaternion(wrQ); // 手首を回す：前腕を軸に手のひらを上向き⇔下向きへ。ラケットも一緒に回る
  const xAx = new V3().crossVectors(yAx, hint).normalize(), zAx = new V3().crossVectors(xAx, yAx);
  { // 手は柄に合わせて向け（イースタングリップ：手のひらがラケット面と平行）、柄が指の輪の中心を通るようにする
    const f0 = fdR.clone(); let hint0 = new V3(0, 0, fz); if (Math.abs(yAx0.dot(hint0)) > 0.9) hint0 = new V3(0, 1, 0);
    let gy = new V3().crossVectors(yAx0, hint0).normalize(); if (gy.dot(f0) < 0) gy.negate(); // ラケットの横方向（面に沿う）を指の付け根の向きに
    const gp = f0.clone().addScaledVector(yAx0, -f0.dot(yAx0)); if (gp.lengthSq() > 1e-4) gy.lerp(gp.normalize(), 0.25).normalize(); // 手首が無理に曲がらないよう少しだけ前腕へ寄せる
    gy.applyQuaternion(wrQ); // 手首を回した分だけ手も回す（一周しても途中で裏返らない）
    const gz = new V3().crossVectors(yAx, gy);
    if (pose.wf) { // 手首の上下：親指以外の指が曲がる向き（手のひら側⇔手の甲側）に、手とラケットをいっしょに曲げる
      const fax = new V3().crossVectors(f0, gz); if (fax.lengthSq() > 1e-6) { fax.normalize(); const qf = new THREE.Quaternion().setFromAxisAngle(fax, -pose.wf);
        yAx.applyQuaternion(qf); gy.applyQuaternion(qf); gz.applyQuaternion(qf); xAx.applyQuaternion(qf); zAx.applyQuaternion(qf); } }
    if(ft<FALL_T){
      const out=new V3(sg*.88,.23,fz*.46).normalize();
      const amount=serveEase(ft/.32)*(1-serveEase((ft-1.08)/.55));
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,out),amount);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
    }
    if(R.runBlend>.001 && !cp.rally && !bsWeight && !hold && !serviceFeet){
      // Carry the head just forward of the hand, keeping the grip and
      // string bed together as the elbow moves beside the ribs.
      const carry=Mx(W(.09,.49+.12*R.armPhase,1,true).sub(W(0,0,.24,true))).normalize();
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,carry),.76*R.runBlend);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
    }
    if(bsWeight){
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,shaft),bsWeight);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
    }
    // Keep the head upright by the supporting hand, then lower it across the body.
    if(pose.setBV>.001||pose.finishBV>.001){
      const target=pose.setBV>pose.finishBV?Mx(handsW[1].clone().sub(Hp)):new V3(-sg,-.34,fz*.32);
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,target.normalize()),Math.max(pose.setBV,pose.finishBV));
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
    }
    if(hold){
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,Mx(blockAxis.clone())),hold);
      for(const v of [yAx,gy,gz,xAx,zAx])v.applyQuaternion(turn);
    }
    if(med){
      const direction=new V3(rx*med.axis.x,med.axis.y,fz*med.axis.z);
      // Preserve a continental-to-eastern grip as the arm comes across the
      // chest. Let the wrist rotate, without letting the shaft fold onto it.
      const angle=fdR.angleTo(direction);
      const limit=THREE.MathUtils.clamp(angle,.86,1.75);
      const radial=direction.clone().projectOnPlane(fdR).normalize();
      const bias=med.guide*(1-cp.rally.reach);
      direction.lerp(radial.multiplyScalar(Math.sin(limit)).addScaledVector(fdR,Math.cos(limit)),bias).normalize();
      const align=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,direction),med.guide);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(align);
      // Align the fingers with the direction from the elbow to the handle.
      const palm=fdR.clone().projectOnPlane(yAx).normalize();
      const roll=Math.atan2(palm.dot(gz),palm.dot(gy));
      gy.applyAxisAngle(yAx,roll*med.guide);
      gz.crossVectors(yAx,gy).normalize();
      // Keep the strings facing into the oncoming ball during compression.
      const face=new V3(0,.045,fz).projectOnPlane(yAx).normalize();
      const spin=cp.rally.reach*Math.atan2(face.dot(xAx),face.dot(zAx));
      for(const axis of [xAx,zAx])axis.applyAxisAngle(yAx,spin);
    }else if(strike?.reach && !fv){
      const {point,reach,volley,slice}=strike;
      const time=strike.stretch?0:strike.time;
      const path=point.clone().sub(Hp);
      path.z+=fz*time*(volley?1.6:4.2);
      path.y+=time*(slice?-2-.7*above:volley?-.45-.9*level:3-1.6*level);
      if(through)path.copy(point).sub(Hp).add(new V3(0,through.y,through.z));
      if(path.lengthSq()>.001){
        const swing=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,Mx(path).normalize()),reach);
        for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(swing);
      }
    }
    if(backswing){
      // Let the head hang behind the wrist, with the strings facing out.
      const down=fdR.clone().multiplyScalar(.57);
      down.y-=.86;down.normalize();
      const turn=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(yAx,down),backswing);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
    }
    if(serviceFeet){
      const grip=.68*(svTime===null?1:1-serveEase((svTime-.18)/.39));
      gy.applyAxisAngle(yAx,grip);gz.applyAxisAngle(yAx,grip);
    }
    if(backswing){
      // Set the string bed broadside and keep the knuckles beyond the wrist.
      const rollTo=(axis,target,other)=>{
        target.addScaledVector(yAx,-target.dot(yAx)).normalize();
        const angle=Math.atan2(yAx.dot(axis.clone().cross(target)),axis.dot(target));
        axis.applyAxisAngle(yAx,angle*backswing);
        other.applyAxisAngle(yAx,angle*backswing);
      };
      rollTo(zAx,new V3(.62*sg,0,.78*sg),xAx);
      rollTo(gy,fdR.clone().applyAxisAngle(yAx,.32),gz);
    }
    if(!tossing)R.serveStart=null;
    // Keep the hand on the same bevel through the drop, edge-led rise and pronation.
    if(svTime!==null && svTime<.42){
      const t=svTime, blend=serveEase(tossT/.36)*(1-serveEase((t-.18)/.24));
      const lift=serveEase((t+.62)/.29);
      const drop=serveEase((t+.33)/.225);
      // Match angular velocity on both sides of contact. Never steer toward the falling toss.
      const arc=t<-.105 ? 1.32-1.06*lift+2.54*drop :
        t<0 ? 2.8*(1-((t+.105)/.105)**1.55) : -2.52*(1-(1-Math.min(1,t/.18))**2.95);
      const roll=-1.28+1.28*serveEase((t+.079)/.079)+1.17*serveEase(t/.095);
      const side=.65-.47*drop+.22*serveEase(t/.12);
      const shaft=new V3(sg*side,Math.cos(arc),sg*Math.sin(arc)).normalize();
      const normal=new V3(0,-sg*Math.sin(arc),Math.cos(arc)).multiplyScalar(sg);
      normal.applyAxisAngle(shaft,roll);
      const across=new V3().crossVectors(shaft,normal);
      const palm=across.clone().applyAxisAngle(shaft,.78);
      const fingers=new V3().crossVectors(shaft,palm);
      // Rotate the whole grip around the wrist, preserving the swing through frame 6.
      if(Math.abs(t)<.065){
        const point=tossing?tennisView.serveImpact(ball):p.hitPt;
        if(point){
          const base=new V3(sg*.18,1,0).normalize();
          const lateral=new V3().crossVectors(base,new V3(0,0,sg)).applyAxisAngle(base,.78);
          const center=base.clone().multiplyScalar(.48).addScaledVector(lateral,GRIP_Y*R.kW)
            .addScaledVector(new V3().crossVectors(base,lateral),GRIP_Z*R.kW);
          const aim=Mx(point.clone().sub(Hp)).normalize();
          const adjust=new THREE.Quaternion().setFromUnitVectors(center.normalize(),aim);
          const q=new THREE.Quaternion().slerp(adjust,serveEase(1-Math.abs(t)/.065));
          for(const axis of [shaft,palm,fingers,across,normal])axis.applyQuaternion(q);
        }
      }
      const basis=(x,y,z)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
      // Freeze the starting basis so a change of forearm angle cannot flip the
      // shortest rotation halfway through the toss.
      if(tossing && blend<1){
        if(!R.serveStart || tossT<R.serveStart.time)
          R.serveStart={time:tossT,axes:[xAx,yAx,zAx,gy,gz].map(v=>v.clone())};
        [xAx,yAx,zAx,gy,gz].forEach((v,i)=>v.copy(R.serveStart.axes[i]));
      }
      const turn=basis(across,shaft,normal).multiply(basis(xAx,yAx,zAx).invert());
      const q=new THREE.Quaternion().slerp(turn,blend);
      for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(q);
      const bevel=xAx.clone().applyAxisAngle(yAx,.78);
      const twist=Math.atan2(yAx.dot(gy.clone().cross(bevel)),gy.dot(bevel))*blend;
      gy.applyAxisAngle(yAx,twist);gz.applyAxisAngle(yAx,twist);
    }
    // Aim from the actual grip, including the offset of the fingers from the wrist.
    if(hold){
      const face=Mx(normal.clone()).projectOnPlane(yAx).normalize();
      const turn=hold*Math.atan2(face.dot(xAx),face.dot(zAx));
      for(const v of [xAx,zAx])v.applyAxisAngle(yAx,turn);
      // Local -Z of the mirrored hand is the thumb pad (+gz here).
      // Keep the wrist extended along the forearm, with the thumb on the incoming side.
      const across=THREE.MathUtils.clamp(-fdR.clone().projectOnPlane(yAx).normalize().dot(xAx),.38,.92);
      const palm=zAx.clone().multiplyScalar(Math.sqrt(1-across*across)).addScaledVector(xAx,-across);
      const roll=Math.atan2(palm.dot(gz),palm.dot(gy));
      gy.applyAxisAngle(yAx,roll*hold);
      gz.crossVectors(yAx,gy).normalize();
    }
    const alignTime=cp.rally&&!cp.rally.slice?cp.rally.time:null;
    if(fv || (alignTime!==null && Math.abs(alignTime)<.065)){
      const point=med?med.path:fv?fv.point.clone():cp.rally.point;
      if(fv){point.z+=fz*carry;point.y+=fv.time*(-.13+.41*fv.depth);}
      const at=through?point.clone().add(new V3(0,through.y,through.z)):point;
      if(point){
        const center=yAx.clone().multiplyScalar(.48).addScaledVector(gy,GRIP_Y*R.kW).addScaledVector(gz,GRIP_Z*R.kW);
        const aim=Mx(at.clone().sub(Hp)).normalize();
        const align=new THREE.Quaternion().setFromUnitVectors(center.normalize(),aim);
        const turn=new THREE.Quaternion().slerp(align,fv?fv.reach**3:serveEase(1-Math.abs(alignTime)/.065));
        for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
      }
    }
    for (const v of [yAx, gy, gz, xAx, zAx]) Mx(v); // 左利きはここで鏡写しに戻す
    if (p.lefty) xAx.negate(); // 鏡写しで裏返った座標軸を、回転として使えるように直す（ラケットは左右対称）
    // Limit wrist roll during recovery, rotating the fingers and shaft together.
    if(!serviceFeet && st0>.17 && /^(fs|bs|fv|bv)/.test(p.shot||'') && ft>=FALL_T && R.lastGrip && !p.akPlanned && !cp.rally?.stretch){
      const goal=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,zAx));
      const angle=R.lastGrip.angleTo(goal);
      // A previous shot must never slow down the next incoming swing.
      const rate=med?18:cp.rally?.time<=0?Infinity:5.6+16*(1-serveEase((st0-.17)/.21));
      if(angle>rate*motionDt){
        const correction=R.lastGrip.clone().slerp(goal,rate*motionDt/angle).normalize().multiply(goal.normalize().invert());
        for(const axis of [xAx,yAx,zAx,gy,gz])axis.applyQuaternion(correction);
      }
    }
    // 回転の誤差がたまらないよう、毎コマ直交する長さ1の軸にそろえる
    yAx.normalize();xAx.projectOnPlane(yAx).normalize();zAx.crossVectors(xAx,yAx);gy.projectOnPlane(yAx).normalize();
    {const turned=gz.dot(new V3().crossVectors(yAx,gy))<0?-1:1;gz.crossVectors(yAx,gy).multiplyScalar(turned);}
    // ラケットの向きは1コマで急に変えず、間の動きを補う。打点の前後とサーブは、ボールに合わせて正確に。
    if(R.gripQ&&!serviceFeet&&!EDITOR&&ft>=FALL_T&&motionDt>0){
      const goal=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,zAx));
      const exact=Math.max(strike?.reach||0,cp.rally?.reach||0,hold||0,1-serveEase((Math.abs(cp.rally?.time??1)-.04)/.07));
      const angle=R.gripQ.angleTo(goal);
      const follow=1-(1-serveEase(exact/.97)**2)*Math.exp(-motionDt*34);
      const most=exact>.97?Infinity:(19+80*exact*exact)*motionDt; // 1秒に回れる角度
      const q=R.gripQ.clone().slerp(goal,angle>.0001?Math.min(1,Math.min(angle*follow,most)/angle):1).normalize();
      const fix=q.clone().multiply(goal.invert());
      for(const axis of [xAx,yAx,zAx,gy,gz])axis.applyQuaternion(fix);
      R.gripQ=q;
    }else R.gripQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,zAx));
    // 手も柄のまわりで急に裏返らないよう、前のコマの向きから続けて回す。
    if(R.palm&&!serviceFeet&&!EDITOR&&ft>=FALL_T&&motionDt>0){
      const was=R.palm.gy.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(R.palm.y,yAx)).projectOnPlane(yAx).normalize();
      const off=Math.atan2(yAx.dot(gy.clone().cross(was)),gy.dot(was)),step=14*motionDt;
      const keep=Math.sign(off)*Math.max(Math.abs(off)*Math.exp(-motionDt*40),Math.abs(off)-step);
      gy.applyAxisAngle(yAx,keep);gz.applyAxisAngle(yAx,keep);
    }
    R.palm={y:yAx.clone(),gy:gy.clone()};
    R.racket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx));
    R.racket.quaternion.normalize();
    R.lastGrip=R.racket.quaternion.clone();
    R.fists[0].userData.basis = [yAx.clone(), gy.clone(), p.lefty ? gz.clone().negate() : gz.clone()]; // 親指の側にラケットの先が来る
    const loopC = handsW[0].clone().addScaledVector(gy,GRIP_Y*R.kW).addScaledVector(gz,GRIP_Z*R.kW); // 右手にするため手を鏡写しにしている（親指が柄の左側へ回る）
    Cp.copy(loopC).addScaledVector(yAx, 0.48); Hp.copy(loopC).addScaledVector(yAx, -0.04); } // 全長およそ68cm（グリップエンドは小指のすぐ下）
  if(followGrip)solveArm(-.24,lh,1,Cp.clone().addScaledVector(yAx,-.375));
  p.lhW=[handsW[1].x,handsW[1].z,handsW[1].y];
  R.racket.position.copy(Cp);
  { // 打点合わせ：打ってすぐの間、ラケットの中心とボールのずれを少しずつ手で埋める
    const stH = p.st ?? 9, w = !strike && p.hitPt ? Math.max(0, 1 - Math.abs(stH - 0.05) / 0.14) : 0; R.hitW = w;
    if (w > 0) { if (!R.hitOff) R.hitOff = new V3(); R.hitOff.addScaledVector(new V3().subVectors(p.hitPt, Cp), 0.6); if (R.hitOff.length() > 0.7) R.hitOff.setLength(0.7); }
    else if (R.hitOff) R.hitOff.set(0, 0, 0); }
  setLimb(R.handle, Hp, Cp.clone().addScaledVector(yAx, -0.29)); // 柄はスロートの付け根まで
  for (const [i, fs] of R.fists.entries()) { // 手の向き：前腕の先に、柄を横切るように握る
    if (i === 0 && fs.userData.basis) { const [bx, by, bz] = fs.userData.basis; fs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz)); fs.scale.set(R.kW,R.kW,(p.lefty?1:-1)*R.kW); continue; }
    if(fs.morphTargetInfluences){
      const release=serviceFeet?(tossing?serveEase((tossT-.19)/.16):svTime!==null?1:0):0;
      const spread=bsWeight>.5?0:pose.l==='grip'?0:serviceFeet?.35+.61*release:.42+.36*Math.min(1,(p.prep||0)+(cp.rally?.drive||0));
      fs.userData.spread=(fs.userData.spread??spread)+(spread-(fs.userData.spread??spread))*(1-Math.exp(-frameDt*24));
      openHand(fs,fs.userData.spread);
      fs.scale.z=hand*R.kW;
    }
    const fy = fs.userData.fd, ref = pose.l === 'grip' ? yAx : new V3(0, 1, 0); let fx = ref.clone().addScaledVector(fy, -ref.dot(fy)); /* 両手で持つ時だけラケットに合わせる。片手の時は右手首と連動しない */ if (fx.lengthSq() < 1e-4) fx = new V3(1, 0, 0); fx.normalize(); // 左手も親指の側をラケットの先へ向ける（逆手には持たない）
    if (i === 1 && pose.wl) fx.applyAxisAngle(fy, hand * pose.wl); // 左手首を回す（前腕を軸に一周できる）
    fs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fx, fy, new V3().crossVectors(fx, fy))); }
  if (p.throwT !== undefined && p.throwT > 0.12) { // 振り下ろした手からラケットが離れ、地面にたたきつけられて曲がる
    if (!R.thr) { const fwd = new V3(0, 0, -sideSign(p.team)); R.thr = { a: R.racket.position.clone(), q: R.racket.quaternion.clone(), b: new V3(p.x + sideSign(p.team) * (p.lefty ? 1.0 : -1.0), 0.09, p.y).addScaledVector(fwd, 1.9) }; }
    const k = Math.min(1, (p.throwT - 0.12) / 0.22), T = R.thr;
    R.racket.position.lerpVectors(T.a, T.b, k); R.racket.position.y += Math.sin(Math.PI * k) * 0.2;
    if (k < 1) R.racket.rotateX(k * 9); else { if (!T.hit) { T.hit = true; try { playHit(1.3); playBounce(); } catch (e) {} } R.racket.rotation.set(-Math.PI / 2 + 0.3, 0.6, 0.4); R.racket.scale.set(1.25, 1.1, 1.1); R.racket.children[0].rotation.z = 0.5; }
    R.handle.position.copy(R.racket.position).addScaledVector(new V3(0, 0, 1).applyQuaternion(R.racket.quaternion), 0); R.handle.visible = false;
  }
  // 脚
  const sprintK = cp.sprint || 0, stride = cp.sideStep ? 0 : Math.sin(ph) * 0.28 * mv * (1 + 0.45 * sprintK + 0.35 * (cp.hustle || 0)), lift = 0.1 * mv * (1 + 0.8 * sprintK + 0.6 * (cp.hustle || 0));
  let over=-1;
  [[-0.1, 1], [0.1, -1]].forEach(([la, k], i) => {
    // Let the hip sockets rotate with the pelvis while the planted shoe stays fixed.
    const pivot=kinetic?hand*hipTurn:-counter*.64;
    const hip=W(la*Math.cos(pivot),-la*Math.sin(pivot),.75);
    const ff = (gait?0:stride*k) + (i === 0 ? (pose.sl || 0) : (pose.sr || 0)), fu = Math.max(0, Math.sin(ph) * k) * lift + (i === 1 ? (pose.kr || 0) : (pose.kl || 0));
    const ssw = cp.sideStep && !gait ? 1.4 + 0.9 * Math.sin(ph) : 0; // サイドステップ：足を開いて閉じる
    const wide = (1.15 + (wideOK ? 3.2 : 2.2) * idle + 1.0 * rK)*(1-(wideOK?.42:.15)*waitK) + ssw; // 最初の構えと、コートの前半分（ボレーの位置）でスタンスを大きく広げる
    const lstep = lean && Math.sign(la) === Math.sign(lean) ? Math.abs(lean) * 0.45 : 0; // 傾けた側の足を大きく踏み出す
    // サーブの構え：前足（左）をネット側に、後ろ足（右）を左後ろに置く
    const foot = W(la * wide + Math.sign(la) * lstep, ff + lstep * 0.3, 0.05 + fu, true);
    if(airK){
      // Bring the lead knee through, trail the opposite heel, then land in sequence.
      const lead=i===0;
      const lift=serveEase(jt0/.23)*(1-serveEase((jt0-(lead?.39:.51))/(lead?.30:.34)));
      const stride=lead?.26:-.57;
      foot.lerp(W(la*1.35,stride,lead?.36:.29,true),lift);
    }
    if(serviceFeet){
      // Hold the platform stance in court space, then transfer weight onto the front foot.
      const t=svTime??-.5, release=serveEase((t+.12)/.24);
      const close=serveEase((t+.54)/.31);
      const a=i===0?-.08:.08, f=i===0?.21:-.26+.23*close;
      const planted=new V3(p.x+sg*hand*a*hsc,(.05+fu)*hsc+jumpH,p.y-sg*f*hsc);
      const delta=planted.sub(foot).multiplyScalar(1-release);
      foot.add(delta);
      // 前足は着地後に固定し、後ろ脚だけを振り戻す。
      if(i===0 && svTime!==null){
        const lock=serveEase((t-.06)/.14)*(1-serveEase((t-.38)/.26));
        foot.lerp(new V3(p.x-sg*hand*.12*hsc,.05*hsc+jumpH,p.y-sg*.39*hsc),lock);
      }
    }
    // Solve the leg from the planted ankle so crouching bends the knee
    // instead of shortening the shin. The knee follows the turned-out toes.
    // Anchor the shoe sole to the playing surface and the ankle to the heel cup.
    const side=Math.sign(la)*hand;
    let toe=heading(0)-side*(.09+.22*idle+.085*cp.sideStep);
    const tap=wait.feet[i];
    if(!gait&&waitK){const out=side*sg*tap.out*waitK*hsc;foot.x+=out;foot.y+=tap.y*waitK*hsc;}
    // 走っている途中でポイントが終わったら、片足ずつ踏み直して立ち姿へ戻る
    const last=R.lastFeet?.[i];
    if(!gait&&R.ran&&state==='dead'&&!cp.rally&&last&&Math.hypot(last.x-foot.x,last.z-foot.z)<1.1*hsc)
      (R.regroup??=[])[i]={x:last.x-foot.x,z:last.z-foot.z,y:Math.max(0,last.y-foot.y),t:-.13*i};
    const back=R.regroup?.[i];
    if(back&&!gait&&state==='dead'&&back.t<.27){
      back.t+=motionDt;
      const s=Math.max(0,Math.min(1,back.t/.27)),far=Math.min(1,Math.hypot(back.x,back.z)/.25);
      foot.x+=back.x*(1-serveEase(s));foot.z+=back.z*(1-serveEase(s));
      foot.y+=.085*hsc*far*Math.sin(Math.PI*s)+back.y*(1-serveEase((back.t+.13*i)/.1));
    }else if(back)R.regroup[i]=null;
    (R.lastFeet??=[])[i]=foot;
    if(gait)toe=placeStep(gait,i,foot,toe,hsc,side,p);
    else if(R.gait)R.gait.feet[i]={point:foot.clone(),toe};
    foot.y+=hop*hsc;
    if(plant&&i===0)foot.lerp(new V3(p.x+sg*hand*.06*hsc,.05*hsc,p.y-fz*.24*hsc),plant);
    if(plant&&i===1){
      foot.lerp(R.backAnchor,plant);
      foot.y+=.073*hsc*Math.sin(Math.PI*plant);
      const angle=(sg===1?0:Math.PI)+hand*.68;
      toe+=plant*Math.atan2(Math.sin(angle-toe),Math.cos(angle-toe));
    }
    // Set the lead shoe before contact. Keep running footfalls in court space.
    R.plants??=[];
    const planted=R.plants[i];
    if(med&&!gait){
      if(!R.drivePlant || cp.rally.time<R.drivePlant.time)R.drivePlant={x:p.x,z:p.y};
      const anchor=R.drivePlant;
      anchor.time=cp.rally.time;
      const weight=cp.rally.drive*(1-serveEase((Math.hypot(anchor.x-p.x,anchor.z-p.y)/hsc-.1)/.29));
      const lead=i===0;
      const lateral=lead?-.318+.093*med.step:.347-.109*med.pivot;
      const forward=lead?.035+.306*med.step:-.108+.164*med.pivot;
      const target=new V3(anchor.x+sg*hand*hsc*lateral,.05*hsc,anchor.z+fz*hsc*forward);
      target.y+=hsc*(lead?.073*Math.sin(Math.PI*med.step):.044*med.pivot);
      foot.lerp(target,weight);
      const angle=(sg===1?0:Math.PI)+hand*(lead?.19-.278*med.step:-.656+.76*med.pivot);
      toe+=weight*Math.atan2(Math.sin(angle-toe),Math.cos(angle-toe));
    }else R.drivePlant=null;
    if(blockStep){
      const base=R.volleyBase,t=base.time;
      const depth=cp.rally.depth;
      const enter=serveEase((t-base.begin)/(.205-.035*depth)),exit=serveEase((t-(i===0?.14:.30))/(i===0?.27:.16));
      const lock=(1-exit)*(1-serveEase((Math.hypot(p.x-base.x,p.y-base.y)/hsc-.12)/.25));
      const start=base.feet?.[i]||foot;
      const target=new V3(base.x+sg*hand*.035*hsc,.05*hsc,base.y+fz*(.38+.23*depth)*hsc);
      const step=i===0?start.clone().lerp(target,enter):start.clone();
      if(i===0)step.y+=.066*hsc*Math.sin(Math.PI*enter);
      else {
        const follow=serveEase((t-.015)/.15)*(1-serveEase((t-.165)/.18));
        step.y+=.129*hsc*follow*(1-depth);
        step.z-=fz*hsc*.08*follow*(1-depth);
      }
      foot.lerp(step,lock);
      foot.y+=(i===0?.045:.021)*hsc*Math.sin(Math.PI*exit);
      const angle=(sg===1?0:Math.PI)-hand*(i===0?.27:.48);
      toe+=lock*(i===0?enter:0)*Math.atan2(Math.sin(angle-toe),Math.cos(angle-toe));
    }
    if(!blockStep && !gait && !serviceFeet && !plant && jt0>.85 && ft>=FALL_T && lt>.8 &&
       cp.rally && !cp.rally.stretch && planted && planted.distanceTo(foot)<1.15*hsc){
      const lead=i===(p.prepType?.startsWith('b')?1:0);
      const hold=lead && Math.abs(cp.rally.time)<.06;
      const travel=(hold?.1:3.6)*motionDt*hsc;
      const length=planted.distanceTo(foot);
      if(length>travel)foot.lerpVectors(planted,foot,travel/length);
    }
    // A leg has a fixed length. Trail a raised foot closer, or shorten the step.
    const dy=foot.y+.03*hsc-hip.y,longest=.81*hsc;
    const flat=Math.hypot(foot.x-hip.x,foot.z-hip.z),span=Math.hypot(flat,dy);
    if(span>longest){
      const raised=THREE.MathUtils.smoothstep(foot.y,.08*hsc,.2*hsc);
      const k=(1-raised)*Math.sqrt(Math.max(.04,longest*longest-dy*dy))/Math.max(.01,flat)+raised*longest/span;
      if(k<1){foot.x=hip.x+(foot.x-hip.x)*k;foot.z=hip.z+(foot.z-hip.z)*k;foot.y+=raised*(1-longest/span)*-dy;}
    }
    R.plants[i]=foot.clone();
    const ahead=new V3(-Math.sin(toe),0,-Math.cos(toe));
    // Solve from the heel cup in the tilted shoe's local frame. The sole
    // bounds are measured from the heel, forefoot and toe of shoe.glb.
    const stepping=gait?.feet[i],shoe=R.shoes[i],size=R.kW;
    const heelTurn=med&&!gait&&i===1?med.pivot:0;
    const roll=(stepping?.roll||0)+(gait?0:tap.roll*waitK+.24*Math.max(0,-side*hand*lull))+.43*heelTurn+.36*rise*(i===1?1:.55)+weightShift(R,i,cp.rally,!gait&&!serviceFeet&&jt0>.85,!!med,foot.y/hsc-.05);
    const sn=Math.sin(roll),cs=Math.cos(roll);
    const clearance=Math.max(.054*cs+.043*sn,.047*cs+.114*sn,
      .043*cs+.128*sn,.027*cs+.158*sn,.048*cs-.059*sn);
    const ground=.03,flightHeight=Math.max(0,foot.y-.05*hsc);
    shoe.position.copy(foot).addScaledVector(ahead,size*(.032+.127*(1-cs)+.054*sn));
    shoe.position.y=ground+Math.max(size*clearance,flightHeight+.054*size);
    shoe.rotation.set(roll,toe+Math.PI,0,'YXZ');
    const ankle=shoe.position.clone().addScaledVector(ahead,size*(.037*sn-.032*cs));
    ankle.y+=size*(.037*cs+.032*sn);
    const axis=ankle.clone().sub(hip),length=Math.max(.001,axis.length());
    axis.divideScalar(length);
    const bendDir=ahead.clone().addScaledVector(axis,-ahead.dot(axis)).normalize();
    const thigh=.42*hsc,shin=.402*hsc;
    const along=THREE.MathUtils.clamp((length*length+thigh*thigh-shin*shin)/(2*length),.47*length,.55*length);
    // Avoid a hard knee lock at full extension.
    const squared=thigh*thigh-along*along;
    const flex=airStraight?0:gait?Math.sqrt(.5*(squared+Math.hypot(squared,.008))):Math.sqrt(Math.max(0,squared));
    const knee=hip.clone().addScaledVector(axis,along).addScaledVector(bendDir,flex);
    // Sink the hips when a planted leg would otherwise have to stretch.
    if(!stepping?.flight){
      const flat=Math.hypot(ankle.x-hip.x,ankle.z-hip.z),longest=.8*hsc;
      over=Math.max(over,hip.y-ankle.y-Math.sqrt(Math.max(.09*hsc*hsc,longest*longest-flat*flat)));
    }
    if (R.body) { const n = Math.sign(la) * hand > 0 ? 'R' : 'L'; R.bj['hip' + n] = hip; R.bj['kne' + n] = knee; R.bj['ank' + n] = ankle; R.bref['k' + n] = bendDir.clone(); }
    setLimb(R.th[i], hip, knee); setLimb(R.sh[i], knee, foot);
    R.knees[i].position.copy(knee);
    if(R.cuffs){
      const cuff=R.cuffs[i],bottom=ankle.clone().addScaledVector(ahead,-.043*sn*size),top=ankle.clone();
      bottom.y-=.043*cs*size;
      top.addScaledVector(knee.clone().sub(ankle).normalize(),.062*hsc);
      cuff.position.lerpVectors(bottom,top,.5);
      cuff.scale.set(R.kW,bottom.distanceTo(top),R.kW);
      cuff.quaternion.setFromUnitVectors(new V3(0,1,0),top.sub(bottom).normalize());
    }
    const contact=R.contacts[i];
    contact.position.copy(shoe.position).addScaledVector(ahead,(.034+.115*sn)*size);contact.position.y=.042;
    contact.rotation.z=toe;

    if(stepping?.landed && gait.speed>.9 && typeof leaveClayMark==='function')
      leaveClayMark(shoe,toe,gait.load);
    if(stepping?.landed && gait.speed>1.5 && typeof claySpray!=="undefined")
      claySpray.emit(shoe,gait.vx,gait.vz,gait.load);
    const gap=Math.max(0,shoe.position.y-ground-size*clearance);
    const spread=size*(1+Math.min(.55,gap*2));
    contact.scale.set(spread,spread*(1-.48*Math.abs(sn)),1);
    contact.material.opacity=.88*Math.exp(-17*gap);
  });

  R.ran=!!gait;
  {
    const was=R.sink||0,goal=THREE.MathUtils.clamp(over>-1?was+over/hsc:0,0,gait?.3-.2*serveEase((gait.speed-1)/2.4):.3);
    R.sink=was+(goal-was)*(1-Math.exp(-motionDt*(goal>was?55:9)));
  }

  if (R.body) {
    const J=R.bj,fw=R.bfw,ref=R.bref;
    Object.assign(ref,{hips:fw.hips,spine:fw.spine,chest:fw.chest,neck:fw.neck});
    ref.pR??=ref.f;ref.pL??=ref.f;
    // The wrist rolls with the thumb side of each hand.
    R.fists.forEach((fist,i)=>{
      const n=(i===0)!==!!p.lefty?'R':'L';
      ref['h'+n]=new V3(1,0,0).applyQuaternion(fist.quaternion);
    });
    driveBody(R,J,ref,hsc);
    swingCloth(R,J.pelvis,R.hips.rotation.y,motionDt);
  }
}

// 体ローカル座標 [a=右, f=ネット方向, u=高さ]。tw=上半身のひねり, cr=ひざの曲げ, sl/sr=左/右足の前後, kr=右足の蹴り上げ
// ネット前（ボレーの位置）の構え：ラケットを顔の前に立て、左手はラケットの首に添える
const READY_NET = { h:[.184,.435,.862],l:[.073,.45,1.063],yw:.095,tw:.065,bend:.55,cr:.157,wr:-.26,wf:-.07 };
const SERVE_DRIB = {"h":[0.497,-0.357,0.925],"l":[-0.06,0.445,0.71],"yw":1.1,"tw":-0.24,"bend":1.01,"cr":0.09,"sl":0.28,"sr":-0.31,"kl":0,"kr":0,"eu":0.39,"hy":-0.82,"hp":-0.25,"wr":-1.05,"er":0.16,"wf":-0.21}; // サーブ前にボールをつく（左手は一番下の位置）
const SERVE_READY = { h: [0.08, 0.36, 0.95], l: [-0.02, 0.56, 0.9], cr: 0.03, bend: 0.08 }; // ①構え：横向きで立ち、ラケットは体の前で前下へ、左手はボールを持ってラケットに添える
const SERVE_DOWN = {"h":[0.36,0.15,0.85],"l":[-0.26,0.25,1.18],"yw":-0.49,"bend":0.1,"cr":0.1}; // ②③両腕を一緒に下ろして開く：ラケットは腰の高さで後ろへ、左手は前で上がり始める
const SERVE_TROPHY = {h:[.57,-.32,1.34],l:[-.12,.16,2.19],tw:.49,bend:-.21,cr:.245,eu:.48,hp:.76,el:.9};
const SERVE_DROP = { h:[.38,-.34,1.56], l:[-.3,.44,1.68], cr:.075, bend:-.19, tw:.63, eu:.89, hp:.68 };
const SERVE_FINISH = { h:[-.42,.32,.72], l:[-.32,.27,1.09], tw:-.63, bend:.36, cr:.12, sl:.31, sr:-.31, kr:.21, wr:-1.42 };
function serveEase(x){
  const t=Math.max(0,Math.min(1,x)); return t*t*(3-2*t);
}
// Seconds relative to contact. The racket accelerates before the ball leaves.
// Normalized vertical motion from the side-view serve, sampled before contact.
// Frames 111,115,119,122,124,127,130. Retain the rig's reach and court coordinates.
const serveSamples=[
  [-.475,0,0],[-.425,.012,0],[-.375,.04,0],[-.325,.086,.036],
  [-.275,.16,.13],[-.2375,.234,.342],[-.20,.34,.60],[-.175,.455,.747],
  [-.15,.59,.86],[-.1125,.75,.958],[-.075,.88,1],[-.0375,.965,1],[0,1,1]
];
function serveTrace(t,column){
  const rows=serveSamples;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(t<=b[0]){
      const u=Math.max(0,(t-a[0])/(b[0]-a[0]));
      return a[column]+(b[column]-a[column])*u;
    }
  }
  return 1;
}
// Each serve has its own shape. Values are added to the shared poses, so edits
// to the trophy, drop and finish poses still reach all three.
// Flat: up and straight through. Slice: ball out to the hitting side, chest kept
// sideways, racket carved around to the far hip. Kick: ball over the head, deep
// knees and arched back, brushed up and out, finishing on the hitting side.
const SERVE_FORMS={
  flat:{trophy:{},contact:{},land:{},finish:{},exit:.24,yaw:0,open:0},
  slice:{
    trophy:{tw:.12,bend:.09,cr:-.05,sd:.02,l:[.15,.1,-.07]},
    contact:{tw:.34,bend:.04,sd:.1},
    land:{h:[-.2,-.16,-.1],tw:.13,sd:.05,bend:-.07,kr:-.1,l:[-.06,-.06,-.06]},
    finish:{h:[-.12,-.24,.1],tw:.05,yw:.1,bend:-.08,kr:-.1},
    exit:.5,yaw:.1,open:.05
  },
  kick:{
    trophy:{tw:.24,bend:-.15,cr:.085,sd:-.07,hp:.1,l:[-.09,-.13,-.02],h:[.02,-.04,-.05]},
    contact:{tw:.52,bend:-.15,sd:-.13,hp:.1},
    land:{h:[.47,-.07,.17],tw:.57,sd:-.05,bend:-.17,kr:.13,wr:.95,eu:-.1},
    finish:{h:[.83,-.08,.06],tw:.6,bend:-.13,kr:.05,wr:.75,l:[.03,.02,.06]},
    exit:.4,yaw:.2,open:.11
  }
};
function formPose(base,add){
  const o={...base};
  for(const k in add)o[k]=Array.isArray(add[k])?base[k].map((v,i)=>v+add[k][i]):(base[k]||0)+add[k];
  return o;
}
// 試合で構える時は、調整済みのポーズから腰とひざをさらに深く曲げ、前足に重さをかけて相手を見すえる。
function serveStance(){
  const D=SERVE_DRIB;
  return {...D,h:[D.h[0],D.h[1]-.02,D.h[2]-.08],l:[D.l[0],D.l[1]+.13,D.l[2]-.2],bend:D.bend+.4,cr:D.cr+.1};
}
function serveMotion(t,form=SERVE_FORMS.flat){
  const contact=formPose({...POSES.sm.hit,cr:0,tw:.13,er:.89,eu:.76},form.contact);
  const landing=formPose({...POSES.sm.mid,cr:.155,kr:.405,sl:.24,sr:-.56,bend:.49,l:[-.22,.22,1.16]},form.land);
  const trophy=formPose(SERVE_TROPHY,form.trophy);
  const drop=formPose(SERVE_DROP,{tw:form.trophy.tw||0,bend:form.trophy.bend||0,sd:form.trophy.sd||0});
  const finish=formPose(SERVE_FINISH,form.finish);
  if(t<0){
    const D=serveStance(),start={...D,l:[...D.l],bend:D.bend-.15};
    start.l[2]+=.18;
    if(tossT<.46){
      const lift=timedPose(start,trophy,tossT/.46,'toss');
      // 先にトス腕を上げ、ラケット側は遅れて引く。
      lift.l=lerp3(start.l,trophy.l,serveEase(tossT/.41));
      lift.h=lerp3(start.h,trophy.h,serveEase((tossT-.07)/.39));
      return lift;
    }
    // トス腕を残して沈み、脚の伸展に合わせてヘッドを背中側へ落とす。
    if(t<-.145){
      const load=timedPose(trophy,drop,(t+.37)/.225,'drop');
      load.cr=trophy.cr*(1-serveTrace(t,1));
      load.l=lerp3(trophy.l,contact.l,serveTrace(t,2));
      return load;
    }
    const extend=timedPose(drop,contact,((t+.145)/.145)**1.32,'rise',true);
    extend.cr=trophy.cr*(1-serveTrace(t,1));
    extend.l=lerp3(trophy.l,contact.l,serveTrace(t,2));
    return extend;
  }
  if(t<.23){
    const swing=timedPose(contact,landing,1-(1-t/.23)**1.55,'land',true);
    swing.h=lerp3(contact.h,landing.h,serveEase(t/.215));
    swing.h[0]+=form.exit*Math.sin(Math.PI*t/.23);
    swing.cr=.015+.14*serveEase((t-.135)/.095);
    return swing;
  }
  if(t<.46)return timedPose(landing,finish,(t-.23)/.23,'land');
  return timedPose(finish,READY,(t-.46)/.43,'reset');
}
function serveClock(p){
  if(state==='serve'&&p===servingPlayer())return tossing?Math.min(0,tossT-tossTc):null;
  return p.serveSwing && p.shot==='sm' && p.st<.89?p.st:null;
}
const READY = {"h":[0.29,0.4,0.85],"l":[0.175,0.35,1.065],"tw":0,"bend":0.28,"cr":0.12,"wr":0.03,"wl":0.64,"wf":-0.34}; // 基本の構え：右手は右腰の前で柄を握り、ラケットは左上へ斜めに立て、左手はスロートの下に添える
const RECEIVE_READY={...READY,h:[.25,.345,.93],l:[.13,.312,1.11],bend:.36,cr:.155};
const POSES = {
  // フォアハンド：ラケットを高く引く → 後ろで下に落とす（ループ）→ 前で打つ → 左肩の上に巻きつけて終わる
  fs: { back1: { tw: 1.29, h: [0.76, -0.11, 1.23], l: [0.32, 0.79, 1.45], bend: 0.27, cr: 0.12, sl: 0.45, sr: -0.04, kl: 0.13, kr: 0, eu: 0.86 }, // 教えてもらったテイクバック
        back2: { tw: 0.63, h: [0.7, -0.78, 0.9], l: [0.26, 0.48, 1.2], cr: 0.14, sl: 0.3 }, // 教えてもらったテイクバック（落とす）
        hit:   { tw: 0.1, h: [0.5, 0.4, 0.95], l: [-0.35, 0.25, 1.1], cr: 0.08, sl: 0.3 },
        mid:   {"h":[-0.01,0.65,1.4],"l":[-0.35,0.1,1.15],"yw":0.1,"tw":-0.55,"cr":0.04,"sl":0.3,"sr":0.2,"wr":-0.74},
        fol: {h:[-.34,.235,1.36],l:[-.31,.18,1.02],tw:-1.14,yw:.06,cr:.045,
          sl:.16,sr:-.06,eu:.55,wr:-1.84,wf:.27,er:-.08} }, // 肘を畳み、逆肩の外側に収める
  // バックハンド（両手打ち）：左肩の上に大きく引く → 低く落とす → 前で打つ → 両手で右肩の上へ振り抜く
  // Two-handed drive. bsAxis is the shaft direction (right, up, forward).
  bs: {
    back1:{tw:-.88,yw:-.33,h:[-.35,.24,.99],l:'grip',cr:.16,bend:.2,sr:.12,bsAxis:[-.84,.43,-.31]},
    back2:{tw:-1.12,yw:-.4,h:[-.43,.13,.84],l:'grip',cr:.21,bend:.23,sr:.26,bsAxis:[-.7,-.38,-.59]},
    hit:{tw:-.37,yw:-.16,h:[-.28,.46,.88],l:'grip',cr:.13,bend:.18,sr:.36,bsAxis:[-.96,-.08,.26]},
    mid:{tw:.46,yw:.08,h:[.3,.41,1.24],l:'grip',cr:.05,sr:.35,sl:.03,kl:.08,bsAxis:[.54,.81,.24]},
    fol:{tw:.95,yw:.23,h:[.32,.16,1.45],l:'grip',cr:.02,sr:.32,sl:.15,kl:.14,eu:.36,bsAxis:[-.47,.32,-.82]}
  },
  fv: { back1: { tw:.36,h:[.38,.36,1.16],l:[-.11,.45,1.12],bend:.39,cr:.14,eu:.22 },
        back2: { tw:.86,h:[.48,.34,1.12],l:[-.18,.43,1.15],bend:.34,cr:.16,eu:.24 },
        hit:   { tw:.59,h:[.51,.55,1.15],l:[-.32,.31,1.1],bend:.32,cr:.15,eu:.17 },
        mid:   { tw:.21,h:[.48,.63,1.12],l:[-.36,.24,1.06],bend:.32,cr:.16 },
        fol:   { tw:.17,h:[.44,.65,1.07],l:[-.34,.23,1.02],bend:.34,cr:.15 } },
  // バックボレー：体を斜め（横向き寄り）にして、ラケットを左肩の前に立て左手を添える → 右足を踏み込み、左手は後ろへ開いてバランスをとる。打ち終わりも体は正面を向かない
  bv: {
    back1:{tw:-.55,h:[-.21,.39,1.08],l:[-.29,.39,1.26],cr:.18,bend:.24,setBV:1},
    back2:{tw:-1.03,h:[-.39,.32,1.31],l:[-.47,.32,1.49],cr:.14,bend:.15,setBV:1,sr:.12},
    hit:{tw:-.85,h:[-.29,.49,1.05],l:[-.69,-.13,1.43],cr:.16,bend:.18,sr:.39},
    mid:{tw:-.74,h:[-.08,.63,.99],l:[-.72,-.23,1.38],cr:.15,bend:.2,sr:.41,finishBV:.65},
    fol:{tw:-.62,h:[.19,.61,.91],l:[-.74,-.29,1.29],cr:.13,bend:.22,sr:.4,finishBV:1}
  },
  // サーブ／スマッシュ：トロフィーポーズ → ラケットを背中に落とす → 伸び上がって打つ → 右足を後ろに蹴り上げ、体の左下へ振り抜く
  // エアK：跳び上がり、肩の高さで叩き、空中で脚を入れ替える（シザーズ）
  // フォアのエアK：左足で踏み切り左足で着地（右足は後ろに上げる）
  jk: {
    back1:{tw:1.08,h:[.61,-.31,1.12],l:[-.12,.54,1.27],cr:.11,bend:.22},
    back2:{tw:.91,h:[.67,-.18,1.04],l:[-.18,.58,1.38],cr:.045,bend:.13,wr:.61},
    hit:{tw:.04,h:[.62,.51,1.41],l:[-.46,.33,1.19],eu:.32,wr:.85},
    mid:{tw:-.83,h:[-.18,.53,1.41],l:[-.39,.15,1.03],eu:.54,wr:-1.13},
    fol:{tw:-1.04,h:[-.34,.26,1.29],l:[-.22,.32,.97],eu:.63,wr:-1.32,bend:.23,sl:.25,sr:-.21}
  },
  // バックのエアK（両手）：右足で踏み切り右足で着地（左足は後ろに上げる）
  bjk: {
    back1:{tw:-1.03,yw:-.31,h:[-.4,.22,1.17],l:'grip',cr:.11,bsAxis:[-.81,.54,-.26]},
    back2:{tw:-1.19,yw:-.27,h:[-.47,.1,1.26],l:'grip',cr:.06,kl:.3,sl:-.2,bsAxis:[-.82,.38,-.43]},
    hit:{tw:-.18,yw:-.1,h:[-.25,.5,1.4],l:'grip',sr:.05,sl:-.35,kl:.5,bsAxis:[-.92,.04,.37]},
    mid:{tw:.54,yw:.1,h:[.27,.46,1.44],l:'grip',sr:.2,kl:.36,bsAxis:[.43,.84,.34]},
    fol:{tw:1.12,yw:.16,h:[.39,.015,1.48],l:'grip',eu:.57,sr:.12,sl:-.1,bsAxis:[-.62,.3,-.76]}
  },
  // スライス：ラケットを高い位置に引き、面を少し上に向けたまま、上から下へ切るように振り下ろす
  fsl: { back1: { tw: 0.95, h: [0.6, -0.25, 1.45], l: [0.0, 0.5, 1.25], cr: 0.1, sl: 0.2 },
        back2: { tw: 1.0, h: [0.65, -0.3, 1.5], l: [0.05, 0.5, 1.25], cr: 0.12, sl: 0.3 },
        hit:   {"h":[0.5,0.45,1.05],"l":[-0.3,0.25,1.05],"yw":0.2,"tw":0.15,"cr":0.15,"sl":0.4,"wr":0.58,"wf":0},
        mid:   {"h":[0.3,0.68,0.88],"l":[-0.38,0.1,1.05],"yw":0.1,"tw":-0.05,"cr":0.14,"sl":0.42,"wr":0.85,"wf":0.58},
        fol:   {"h":[0.1,0.7,0.85],"l":[-0.42,0,1.05],"yw":0.05,"tw":-0.2,"cr":0.12,"sl":0.42,"eu":0.27,"wf":-0.34} },
  bsl: { back1: { tw: -1.05, h: [-0.5, -0.2, 1.45], l: [-0.32, -0.08, 1.38], cr: 0.1, sr: 0.2 }, // 片手：左手はラケットの首に添えて引く
        back2: { tw: -1.1, h: [-0.55, -0.25, 1.5], l: [-0.38, -0.12, 1.42], cr: 0.12, sr: 0.3 },
        hit:   { tw: -0.35, h: [-0.3, 0.45, 1.05], l: [-0.55, -0.35, 1.15], cr: 0.15, sr: 0.4 }, // 左手は後ろへ開いてバランス
        mid:   { tw: -0.25, h: [-0.05, 0.68, 0.9], l: [-0.6, -0.45, 1.15], cr: 0.14, sr: 0.42 },
        fol:   { wf: -0.8, /* フィニッシュはラケットを水平近くまで寝かせる */ tw: -0.2, h: [0.12, 0.68, 0.88], l: [-0.62, -0.48, 1.15], cr: 0.12, sr: 0.42 } },
  // ギリギリのボレー：横へ大きく踏み出し、腕を伸ばしきって何とか当てる
  fvs: { back1: {"h":[1,0,1],"l":[-0.35,0.2,1.1],"yw":0.3,"tw":0.6,"bend":0.21,"cr":0.14,"sl":0.1,"sr":0.5,"kr":0.67},
        back2: { tw: 0.6, h: [0.95, 0.0, 0.95], l: [-0.4, 0.15, 1.1], bend: 0.02, cr: 0.01, sr: 0.55 },
        hit:   {"h":[0.01,0.35,1.81],"l":[-0.55,-0.1,1.2],"yw":0.2,"tw":0.35,"bend":0.03,"cr":0.17,"sr":0.6},
        mid:   { tw: 0.3, h: [1.0, 0.4, 0.8], l: [-0.55, -0.15, 1.2], bend: 0.03, cr: 0.17, sr: 0.6 },
        fol:   { tw: 0.2, h: [0.9, 0.45, 0.85], l: [-0.5, -0.1, 1.15], bend: 0.02, cr: 0.01, sr: 0.55 } },
  bvs: { back1: { tw: -0.7, h: [-0.9, 0.0, 1.0], l: [-0.47, -0.07, 1.05], bend: 0.21, cr: 0.14, sr: 0.1, sl: 0.5 },
        back2: {"h":[-0.95,0,0.95],"l":[-0.39,0.05,1.1],"yw":-0.35,"tw":-0.7,"bend":0.02,"cr":0.01,"sl":0.55},
        hit:   {"h":[-1.05,0.35,0.8],"l":[-0.51,-0.15,1.2],"yw":-0.2,"tw":-0.45,"bend":0.03,"cr":0.17,"sl":0.6},
        mid:   {"h":[-1,0.4,0.8],"l":[-0.64,-0.2,1.2],"yw":-0.1,"tw":-0.4,"bend":0.03,"cr":0.17,"sl":0.6},
        fol:   {"h":[-0.9,0.45,0.85],"l":[-0.51,-0.15,1.15],"yw":-0.05,"tw":-0.3,"bend":0.02,"cr":0.01,"sl":0.55} },
  // 片手バックハンド（メデロなど）：左肩の上に高く引き、右足の前で打って、両腕を大きく開く
  bs1: { back1: { tw: -1.3, h: [-0.35, -0.15, 1.45], l: 'grip', cr: 0.08, sr: 0.3 },
        back2: { tw: -1.35, h: [-0.5, -0.4, 0.9], l: [-0.35, -0.25, 0.95], cr: 0.12, sr: 0.35 },
        hit:   { tw: -0.4, h: [0.05, 0.5, 0.95], l: [-0.45, -0.35, 1.0], cr: 0.08, sr: 0.35 },
        mid:   { tw: -0.1, h: [0.45, 0.4, 1.35], l: [-0.55, -0.4, 1.1], cr: 0.04, sr: 0.35 },
        fol:   {"h":[0.65,0.1,1.7],"l":[-0.65,-0.35,1.25],"yw":-0.05,"tw":0.1,"cr":0.02,"sl":0.4,"sr":0.25,"wr":0.9,"wf":0.38} },
  // 正面のバックボレー：体は正面のまま、ひじを横に張ってラケットを体の前（左寄り）に構え、前へ押し出す
  bvc: { back1: { tw: -0.35, h: [-0.05, 0.25, 1.15], l: [-0.25, 0.45, 1.3], cr: 0.15, eu: 0.6 },
        back2: { tw: -0.45, h: [-0.1, 0.2, 1.15], l: [-0.25, 0.45, 1.3], cr: 0.16, eu: 0.65 },
        hit:   { tw: -0.2, h: [0.0, 0.5, 1.12], l: [-0.35, 0.3, 1.25], cr: 0.16, eu: 0.5 },
        mid:   { tw: -0.15, h: [0.05, 0.55, 1.1], l: [-0.35, 0.28, 1.22], cr: 0.15, eu: 0.45 },
        fol:   { tw: -0.1, h: [0.08, 0.58, 1.08], l: [-0.35, 0.25, 1.2], cr: 0.14, eu: 0.4 } },
  sm: { back1: {tw:.52,h:[.56,.22,1.25],l:[-.26,.48,1.54],cr:.12,eu:.53},
        back2: {tw:.68,h:[.49,-.06,1.58],l:[-.2,.4,1.86],cr:.1,eu:.86},
        hit:   {"h":[0.2,0.3,2.3],"l":[-0.12,0.25,1.15],"tw":0.26,"bend":-0.04,"cr":-0.03,"sr":-0.27,"kl":0,"kr":0.14,"eu":0.6}, // 打点：腕を伸ばしきり、左手は胸にたたむ
        mid:   {"h":[0,0.6,1.01],"l":[-0.35,0.1,1],"tw":-0.75,"bend":0.25,"cr":0.05,"sl":0.3,"sr":-0.35,"kr":0.32,"eu":0.55,"wr":-1.84,"er":0.16,"wf":0.52},
        fol:   {"h":[-0.11,0.48,1.38],"l":[-0.67,0.12,1],"yw":0.2,"tw":-0.42,"bend":0.3,"cr":0.1,"sl":0.33,"sr":-0.24,"kl":0.1,"kr":0.17,"eu":0.38,"hy":0.06} },
};
const SHOT_NAME = { fvs: 'フォアボレー', bvs: 'バックボレー', fsl: 'フォアスライス', bsl: 'バックスライス', bs1: 'バックストローク（片手）', bvc: 'バックボレー（正面）', jk: 'エアK！', bjk: 'ジャンプバック！', fs: 'フォアストローク', bs: 'バックストローク', fv: 'フォアボレー', bv: 'バックボレー', sm: 'スマッシュ' };
function lerp3(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
// Each timed transition now has a third pose at its midpoint. Store only the
// offsets so character-specific endpoints, low shots and live edits still work.
// [forward grip, grip height, trunk lead, knee load, elbow, free arm forward]
const halfPose={
  turn:    [-.028,.037,.053,.014,.042,.022],
  drive:   [-.035,-.027,.056,.018,.068,.028],
  punch:   [.018,.017,.034,.009,.021,-.016],
  carry:   [.032,.006,.025,.006,.015,-.024],
  sweep:   [.049,.032,.052,-.009,.062,-.025],
  wrap:    [.023,.046,.031,0,.047,.019],
  reset:   [.045,-.042,.036,.017,-.032,.021],
  toss:    [0,0,.042,.018,.061,0],
  drop:    [-.045,-.041,.037,0,.054,0],
  rise:    [-.038,.047,.028,0,.055,0],
  land:    [.022,.015,.036,.014,.031,-.019],
  leap:    [-.024,.042,.038,.009,.052,.026]
};
function timedPose(A,B,t,stage,linear=false){
  const pose=lerpPose(A,B,t,linear);
  if(!(t>0&&t<1))return pose;
  // Two cubic halves meet with the original velocity at the middle key.
  const k=serveEase(2*Math.min(t,1-t)),m=halfPose[stage];
  pose.h[1]+=k*m[0];pose.h[2]+=k*m[1];
  pose.tw+=k*m[2]*Math.tanh(3*((B.tw||0)-(A.tw||0)));
  pose.cr=Math.max(0,pose.cr+k*m[3]);pose.eu+=k*m[4];
  if(Array.isArray(pose.l))pose.l[1]+=k*m[5];
  return pose;
}
function lerpPose(A, B, t, lin){
  t = Math.max(0, Math.min(1, t)); if (!lin) t = t * t * (3 - 2 * t);
  const gl = (P0) => P0.l === 'grip' ? [P0.h[0] - 0.02, P0.h[1] - 0.04, P0.h[2] - 0.1] : P0.l;
  const l = (A.l === 'grip' && B.l === 'grip') ? 'grip' : lerp3(gl(A), gl(B), t);
  const o = { h: lerp3(A.h, B.h, t), l };
  if(A.bsAxis||B.bsAxis)o.bsAxis=lerp3(A.bsAxis||[0,0,0],B.bsAxis||[0,0,0],t);
  for (const k of ['tw', 'cr', 'sl', 'sr', 'kr', 'kl', 'bend', 'eu', 'yw', 'hy', 'hp', 'wr', 'wl', 'er', 'el', 'wf', 'setBV', 'finishBV', 'sd']) o[k] = (A[k] || 0) + ((B[k] || 0) - (A[k] || 0)) * t;
  return o;
}
// 準備動作：構え → 高く引く(back1) → ラケットを落とす(back2)。打点の高さに合わせて引く高さも変える
function prepPose(p){
  return shapeByHeight(basePrepPose(p),p.prepType,'start',p.level||0,serveEase((p.prep||0)/.8));
}
function basePrepPose(p){
  const P0 = POSES[p.prepType], pr = p.prep || 0;
  if(p.prepType==='fv'){
    const upright={...P0.back1,tw:.16,h:[.21,.42,1.08]};
    return pr<.38?timedPose(READY_NET,upright,pr/.38,'turn'):timedPose(upright,P0.back2,(pr-.38)/.62,'turn');
  }
  if(p.prepType==='bv'||p.prepType==='bvs'){
    const q=POSES.bv;
    return pr<.52?timedPose(READY_NET,q.back1,pr/.52,'turn'):timedPose(q.back1,q.back2,(pr-.52)/.48,'turn');
  }
  if(P0 && p.prepType[1]==='v'){
    const block=lerpPose(READY_NET,P0.back1,.64);
    block.h[1]=Math.max(.23,block.h[1]);
    return lerpPose(READY_NET,block,pr);
  }
  if (!P0 || pr <= 0.03) return READY;
  return pr < 0.65 ? timedPose(READY, P0.back1, Math.min(1, pr / 0.65 * 1.0), 'turn', true) : timedPose(P0.back1, P0.back2, (pr - 0.65) / 0.35, 'turn', true);
}
