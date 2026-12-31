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
function medDrive(time,point,p,wide){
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
  // Shorten the loop for a running pickup. The free hand stays out
  // for balance and the strings travel longer in the direction of the shot.
  const pickup=wide*window(-.32,-.125,.067,.43);
  const reach=window(-.129-.043*wide,-.016,.014,.114+.042*wide);
  // Move the target through the contact, even while correcting for reach.
  // The ball and collision remain controlled by the match simulation.
  const t=THREE.MathUtils.clamp(time,-.116,.116),side=sideSign(p.team);
  const path=point.clone();
  path.z-=side*(12.4-4.1*pickup)*t/(1+41*t*t);
  path.y+=t*(5.32+13*t)*(1-.49*pickup);
  path.x-=side*(p.lefty?-1:1)*t*(1.4+44*t)*(1-.56*pickup);
  
  const push=window(-.218,-.02,.112,.495);
  const depth=THREE.MathUtils.clamp(1.02-point.y*1.8/p.char.h,-.37,.49)*window(-.45,-.09,.07,.42);
  const pose={tw:sample(2),cr:sample(3)+.31*depth,bend:sample(4)+.22*depth,
    h:[sample(7),sample(8),sample(9)-.54*depth],l:[sample(10),sample(11),sample(12)],
    hy:-.31*sample(2),hp:-.092*push,eu:.43*window(-.66,-.38,-.28,-.11)+.48*window(.035,.145,.34,.564),
    wr:-1.61*window(-.046,.213,.358,.663),wf:-.34*(1-load),wl:.64*(1-load)};
  const axis=new V3(sample(13),sample(14),sample(15)).normalize();
  if(pickup){
    pose.tw*=1-.41*pickup;
    pose.bend+=.23*pickup;
    pose.l=lerp3(pose.l,[-.56,.05,1.19],pickup);
    pose.h=lerp3(pose.h,[.62,.38+2.8*t,.91-.34*depth],.66*pickup);
    const lift=serveEase((time-.045)/.228);
    axis.lerp(new V3(.95-.82*lift,-.19+1.12*lift,2.8*t),.86*pickup).normalize();
  }
  return {pose,time,drive:load,point,reach,forehand:true,med:{
    path,hip:sample(1),x:sample(5),f:sample(6),axis,
    guide:window(-.74,-.438,.438,.75),coil:window(-.74,-.367,-.153,.012),
    extend:window(-.091,.07,.222,.542),step:window(-.373,-.128,.381,.656),
    pivot:window(-.075,.184,.309,.583),swing:window(-.47,-.22,.322,.704)
  }};
}
// All times are relative to the collision, including the negative wind-up.
// The free arm locates the lob first. The racket drops outside the hitting
// shoulder while the legs extend, then travels up through the ball.
function overheadMotion(p,time,point){
  const q=POSES.sm, ready=Math.abs(p.y)<7?READY_NET:READY;
  const turn={...q.back1,yw:.27,sl:.1,sr:-.08,hp:.32};
  const load={...q.back2,yw:.54,tw:.56,l:[-.19,.43,1.98],hp:.61,
    bend:-.14,cr:.204,sl:.21,sr:-.21,el:.65};
  const drop={...load,h:[.5,-.09,1.57],l:[-.23,.41,1.64],cr:.06,
    tw:.46,yw:.34,el:.16,eu:.91};
  const hit={...q.hit,tw:.06,yw:0,cr:-.025,sl:.21,hp:.42};
  const carry={...q.mid,h:[.43,.67,1.54],tw:-.48,cr:0,wr:-.86,kr:.28};
  const land={...q.mid,h:[-.29,.53,.93],sl:.39,cr:.17,kr:.19,bend:.44};
  const t=time;
  let pose;
  if(t<-.47)pose=timedPose(ready,turn,(t+.73)/.26,'turn');
  else if(t<-.265)pose=timedPose(turn,load,(t+.47)/.205,'turn');
  else if(t<-.125)pose=timedPose(load,drop,(t+.265)/.14,'drop');
  else if(t<0)pose=timedPose(drop,hit,(t+.125)/.125,'rise');
  else if(t<.105)pose=timedPose(hit,carry,t/.105,'sweep');
  else if(t<.29)pose=timedPose(carry,land,(t-.105)/.185,'land');
  else pose=timedPose(land,ready,(t-.29)/.4,'reset');
  const drive=serveEase((t+.55)/.42)*(1-serveEase((t-.17)/.52));
  const reach=serveEase((t+.105)/.105)*(1-serveEase(t/.105));
  const arc=t<-.125 ? -2.45*serveEase((t+.34)/.215)
    : t<0 ? -2.45*(1-((t+.125)/.125)**1.65) : 2.62*(1-(1-Math.min(1,t/.19))**2.3);
  const guide=serveEase((t+.62)/.31)*(1-serveEase((t-.135)/.245));
  const scale=(p.char?.h||1.8)/1.8;
  const lift=THREE.MathUtils.clamp(point.y-2.5*scale,.22,.66);
  const jump=Math.max(0,lift-4.9*(t+.008)**2);
  return {pose,drive,reach,time,point,overhead:true,arc,guide,jump};
}

// A low bounce calls for a shorter swing and a longer step towards the net.
// Keep the depth relative to the player's shoulder height, including on replay.
function groundForm(m,p){
  const {pose,time,point}=m;
  const low=serveEase((.83-point.y*1.8/(p.char?.h||1.8))/.51);
  const scoop=low*serveEase((time+(m.oneHand?.32:.235))/(m.oneHand?.264:.179))*(1-serveEase((time-.064)/.37));
  m.depth=low;
  m.pickup=scoop;
  if(scoop){
    // Keep the hips behind the front knee, hinge forward from the pelvis.
    pose.cr+=(.294-pose.cr)*scoop;
    pose.bend+=(.81-pose.bend)*scoop;
    pose.tw*=1-.30*scoop;
    const carry=serveEase((time+.12)/.31);
    pose.h=lerp3(pose.h,[m.forehand?.52:-.36,.34+.29*carry,.67+.32*carry],.78*scoop);
    if(Array.isArray(pose.l)&&!m.twoHands)pose.l=lerp3(pose.l,[-.58,-.19,1.21],.73*scoop);
  }
  if(m.oneHand){
    // Carry the sweet spot up and through the bounce. A static aim point
    // makes the wrist stall and then flip on the first frames after impact.
    const t=THREE.MathUtils.clamp(time,-.115,.16),side=sideSign(p.team);
    const travel=t/(1+38*t*t);
    m.path=point.clone();
    m.path.z-=side*travel*(8.9-3.6*low);
    m.path.y=Math.max(.165,point.y+travel*(4.35-1.92*low+10*t));
    m.path.x+=side*(p.lefty?-1:1)*travel*(2.8+28*t)*(1-.61*low);
    m.reach=serveEase((time+.137)/.128)*(1-serveEase((time-.025)/(.122+.077*low)));
  }
  return m;
}

function rallyMotion(p,R){
  if(state==='serve'||p.serveSwing&&p.st<.89&&!p.netPrep&&!p.strokePrep)return null;
  if((p.shot==='reachF'||p.shot==='reachB')&&p.st<.56){
    const fore=p.shot==='reachF',time=p.st;
    const drive=serveEase((time+.18)/.18)*(1-serveEase((time-.105)/.455));
    const block={...(fore?POSES.fvs.mid:POSES.bvs.mid),cr:.21,bend:.29,er:0};
    const pose=lerpPose(READY_NET,block,drive,true);
    const point=p.hitPt||new V3(p.x+sideSign(p.team)*p.lungeDir*1.55,1,p.y);
    return {pose,drive,point,reach:drive,volley:true,time,stretch:true};
  }
  if(p.akPlanned)return null; // jumpContact guides the airborne pose.
  const preview=VIEWER&&p.previewContact;
  const plan=p.netPrep;
  // Compress the preparation for late reads without moving the impact.
  const prepWindow=plan?.key==='sm'?.73:.48;
  const available=plan ? Math.min(prepWindow,plan.elapsed+plan.until) : 0;
  const prepTime=available>0 ? -prepWindow*(plan.until/available) : 0;
  const stroke=p.strokePrep;
  const awaiting=preview ? p.previewTime<0 : !!(plan||stroke);
  const shot=awaiting?(plan?.key||p.prepType):p.shot;
  // Wide volleys share the same preparation and impact. Reach and foot
  // placement already adapt to the contact point, even for a late stretch.
  const key=shot==='fvs'?'fv':shot==='bvs'?'bv':shot;
  if(key==='sm' && (!p.serveSwing || plan)){
    const t=plan ? prepTime : awaiting && preview ? p.previewTime : p.st;
    const point=plan ? new V3(p.x+plan.x,plan.z+.055,p.y+plan.y) : awaiting?preview:p.hitPt;
    return point && t>=-.73 && t<.69 ? overheadMotion(p,t,point) : null;
  }
  if(!/^(fs|bs|bs1|fsl|bsl|fv|bv|bvc|fvs|bvs)$/.test(key))return null;
  const volley=key[1]==='v',slice=key.endsWith('sl');
  const compact=volley||(!awaiting?p.compact:isServe&&!preview);
  const medero=p.char?.id==='mederer' && !p.classic && key==='fs' && !compact &&
    (p.jumpT??9)>.84;
  const oneHand=key==='bs1';
  const wind=medero?.8:volley?.48:compact?.17:oneHand?.34:.235,finish=volley?.18:compact?.29:.39;
  const recovery=volley?.28:compact?.32:.41;
  let time=p.st,point=p.hitPt;
  if(awaiting){
    if(plan){
      time=prepTime;
      point=new V3(p.x+plan.x,plan.z+.055,p.y+plan.y);
    }else if(preview){time=p.previewTime;point=p.previewContact;}
    else{
      time=-stroke.until;
      if(time < -(medero?.39:wind))return null;
      point=new V3(p.x+stroke.x,stroke.z+.055,p.y+stroke.y);
    }
  }
  if(!point||time< -wind||time>=finish+recovery)return null;
  if(medero){
    // Cache lateral reach at impact. Returning to centre must not turn
    // a regular forehand into a stretch halfway through the follow-through.
    if(awaiting || R.driveWidth==null || R.driveTime<0 || time<R.driveTime)
      R.driveWidth=serveEase((Math.abs(point.x-p.x)*1.8/p.char.h-.99)/.31);
    R.driveTime=time;
    const sequence=medDrive(time,point,p,R.driveWidth);
    // A live rally can acquire a landing prediction later than a scripted drill.
    if(!preview && time<-.22){
      const amount=serveEase((time+.39)/.17);
      sequence.pose=lerpPose(prepPose(p),sequence.pose,amount,true);
      sequence.drive*=amount;
      for(const key of ['guide','hip','coil','x','f'])sequence.med[key]*=amount;
    }
    return groundForm(sequence,p);
  }
  const backVolley=key==='bv';
  const q=backVolley?POSES.bv:POSES[key],ready=volley&&Math.abs(p.y)<7?READY_NET:READY;
  const start=volley?q.back2:awaiting?prepPose(p):q.back2;
  const punch=backVolley?.19:.23;
  const low=key==='fv'?0:Math.min(.18,Math.max(0,(1-point.y)*.31));
  // Blend by contact height relative to the player's stature.
  const depth=key==='fv'?serveEase((1.1-point.y*1.8/(p.char?.h||1.8))/.68):0;
  const hit={...q.hit,cr:(q.hit.cr||0)+low,bend:(q.hit.bend||0)+low*.75};
  const mid=compact&&!volley?lerpPose(hit,q.mid,.68):q.mid;
  const end=backVolley?{...q.fol,h:shot==='bvs'?[-.09,.67,.9]:q.fol.h}:compact?lerpPose(hit,q.fol,volley?.86:.54):q.fol;
  const set=volley ? serveEase((time+wind)/(wind-punch)) : 0;
  const drive=serveEase((time+wind)/wind)*(1-serveEase((time-finish*.4)/(finish*.6+recovery)));
  let pose;
  if(volley && time< -punch){
    // From a centred, upright racket to a unit turn, before the short push.
    const u=(time+wind)/(wind-punch);
    pose=u<.48 ? timedPose(ready,q.back1,u/.48,'turn')
      : timedPose(q.back1,start,(u-.48)/.52,'turn');
  }else if(oneHand && !compact && time<0){
    // Turn the shoulders with the racket still up. Drop the head only as
    // the front heel settles, then accelerate from below the incoming ball.
    const set={...q.back1,cr:.13,bend:.22};
    const slot={...q.back2,cr:.155+low,bend:.27+low*.75};
    pose=time<-.205?timedPose(start,set,(time+wind)/(wind-.205),'turn')
      :time<-.092?timedPose(set,slot,(time+.205)/.113,'drive')
      :timedPose(slot,hit,((time+.092)/.092)**1.65,'drive',true);
  }else if(time<0){
    const u=1+time/(volley?punch:wind);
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
    const load=serveEase((time+.31)/.31)*(1-serveEase((time-.11)/.35));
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
  if(!volley&&!slice&&!oneHand){
    const load=serveEase((time+wind)/(.54*wind))*(1-serveEase((time+.46*wind)/(.46*wind)));
    const unwind=serveEase((time+.12)/.12)*(1-serveEase(time/.17));
    pose.cr=(pose.cr||0)+.062*load;
    pose.bend=(pose.bend||0)+.055*load;
    pose.tw=(pose.tw||0)+(key==='fs'?1:-1)*.12*load;
    pose.h[2]-=.09*load;
    pose.er=(pose.er||0)+.08*unwind;
  }
  // Plant the opposite foot before contact and keep it loaded through the finish.
  const lead=key[0]==='f'?'sl':'sr';
  if(!oneHand)pose[lead]=Math.max(pose[lead]||0,(volley?.36:.235)*drive);
  const reach=serveEase(1-Math.abs(time)/(time<0?(volley?punch*.95:oneHand?.125:wind*.72):key==='fv'?.15+.12*depth:volley?.15:.14));
  // Stay behind the ball through the push, then ease out into recovery.
  const push=key==='fv'?serveEase((time+punch)/.21)*(1-serveEase((time-.105)/.22)):0;
  const motion={pose,drive,point,reach:key==='fv'?push:reach,volley,slice,time,depth,set,foreVolley:key==="fv",forehand:key==='fs'||key==='fsl',backVolley,oneHand,twoHands:key==='bs'};
  return volley ? motion : groundForm(motion,p);
}

function airForehand(p){
  return p.jumpT<1 && (p.shot==='jk'&&p.st<.85 ||
    p.akPlanned&&p.akSide==='f' || VIEWER&&vw.act==='jk');
}

// Time the airborne swing to the incoming ball. Jump time controls the legs,
// but the forward swing must finish at contact, even on a fast pass.
function jumpContact(p,pose){
  const plan=p.akPlanned && p.strokePrep;
  const back=plan?p.akSide==='b':p.shot==='bjk';
  if(!plan && (p.akPlanned || (!back && p.shot!=='jk') || !p.hitPt || p.st>=.36))return null;
  const time=plan?-plan.until:p.st;
  const point=plan?new V3(p.x+plan.x,plan.z+.055,p.y+plan.y):p.hitPt;
  const reach=serveEase(1-Math.abs(time)/(time<0?.145:.125));
  const drive=serveEase((time+.23)/.23)*(1-serveEase((time-.04)/.32));
  if(plan)pose=timedPose(pose,(back?POSES.bjk:POSES.jk).hit,reach,'leap',true);
  return {pose,point,time,reach,drive,air:true,twoHands:back,forehand:!back};
}

function computePose(R,onCourt){
  const p=R.p;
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
  // First cross back at speed, then face the net and shorten the last steps.
  const squareUp=recovery*serveEase(((p.st??9)-.29)/.26);
  const chase=serveEase((spd-1.48-.57*close)/1.78)*(1-.69*squareUp)*(1-.16*close);
  const shuffle=onCourt?cross*(1-chase):0;
  const sideStep=shuffle>.48;
  // Keep the chest partly open to the net even on a full lateral chase.
  const open=sprint*(1-shuffle)*(1-.22*cross);
  let yaw=runYaw*open+.097*latV*(1-open);
  const handY = p.lefty ? -1 : 1;
  if (state === 'serve' && p === servingPlayer()) yaw = 0.9 * handY;
  else if (p.prepType === 'sm' && (p.prep || 0) > 0.03 && (p.st ?? 9) > 0.7) yaw = 0.9 * p.prep * handY; // スマッシュの構えも横向き
  else if (p.shot === 'sm' && (p.st ?? 9) < 0.5) { const st = p.st ?? 9; yaw = handY * (0.9 * Math.max(0, 1 - st / 0.3) - 0.25 * Math.min(1, st / 0.3) * Math.max(0, 1 - (st - 0.3) / 0.2)); }
  let pose;
  const isStroke = /^(f|b)s/.test(p.shot || ''), svSw = p.shot === 'sm' && p.fromPose === SERVE_DROP, cpt = isStroke && p.compact, D = cpt ? 0.5 : isStroke ? 0.66 : svSw ? 0.8 : 0.5, BACK = isStroke ? 0.42 : svSw ? 0.45 : 0.35, st = p.st ?? 9;
  const serveTime=serveClock(p);
  const rally=rallyMotion(p,R);
  const tracked=p.hitPt && !p.serveSwing && /^(fs|bs|fv|bv)/.test(p.shot||'');
  if(rally){
    if(recovery && !rally.stretch && !rally.overhead){
      const run=serveEase((spd-.3)/2.2)*recovery;
      const ready=rally.volley?READY_NET:READY;
      rally.pose=lerpPose(rally.pose,ready,.62*run*serveEase((rally.time-.14)/.29),true);
      rally.drive*=1-.68*run;
    }
    return {pose:rally.pose,yaw:rally.overhead?0:yaw*(1-rally.drive),ph,mv,sprint,sideStep,shuffle,hustle,rally};
  }
  const jumpBack=(p.akPlanned&&p.akSide==='b')||(VIEWER&&vw.act==='bjk');
  if(jumpBack&&st>.85&&p.jumpT>1){
    pose=lerpPose(READY,POSES.bjk.back1,p.prep||0);
    pose.h[1]+=.2*Math.sin(Math.PI*(p.prep||0));
  }else if(jumpBack&&st>.5&&p.jumpT<.7){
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
  }else if(airForehand(p)&&p.st>.5&&p.jumpT<.65){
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
    yaw=handY*(.9*(1-serveEase((serveTime+.25)/.28))-.34* Math.sin(Math.PI*Math.min(1,Math.max(0,serveTime/.72))));
    pose=serveMotion(serveTime);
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
    const D=SERVE_DRIB;
    // The ball hand leads. Absorb each bounce with a small shift of the
    // shoulders, keeping the racket hand relaxed above the trailing hip.
    const dip=1-q;
    pose={...D,h:[D.h[0],D.h[1]+.016*dip,D.h[2]-.024*dip],
      l:[D.l[0],D.l[1],D.l[2]+.18*q],bend:D.bend-(pz?.15:.09*q),
      tw:D.tw-.026*dip,cr:D.cr+.009*dip};
  } else if ((p.prep || 0) > 0.03 && POSES[p.prepType]) {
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
  const air=jumpContact(p,pose);
  if(air)return {pose:air.pose,yaw:yaw*(1-air.drive),ph,mv,sprint,sideStep,shuffle,hustle,rally:air};
  return { pose, yaw, ph, mv, sprint, sideStep, shuffle, hustle };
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
// Schedule takeoffs in seconds, retaining the fractional step at each frame.
// In a run the trailing foot can leave the ground just before the other lands.
// On a shuffle it stays planted until the outside shoe can take the weight.
function courtSteps(R,enabled,h,sg,hand,shuffle,dt){
  const p=R.p;
  let g=R.gait;
  if(!enabled||!g||Math.hypot(p.x-g.x,p.y-g.z)>.65){
    R.gait=enabled?{x:p.x,z:p.y,vx:0,vz:0,ax:0,az:0,load:0,feet:[],active:false,shuffle:0,
      vxLag:0,vzLag:0,dx:0,dz:0,run:0}:null;
    return null;
  }
  const dx=p.x-g.x,dz=p.y-g.z;
  g.x=p.x;g.z=p.y;
  if(dt<=0)return g.active?g:null;
  const speed=Math.hypot(dx,dz)/dt;
  const k=1-Math.exp(-dt*28),oldX=g.vx,oldZ=g.vz;
  g.vx+=(dx/dt-g.vx)*k;
  g.vz+=(dz/dt-g.vz)*k;
  // The hips keep travelling over the braking foot as the legs decelerate.
  const trail=1-Math.exp(-dt*10);
  g.vxLag+=(g.vx-g.vxLag)*trail;
  g.vzLag+=(g.vz-g.vzLag)*trail;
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
  if(!g.active)return null;

  const moving=serveEase((v-.09)/1.12);
  const stride=serveEase((v/h-1.12)/2.04)*(1-g.shuffle);
  const run=g.run+(stride-g.run)*(1-Math.exp(-dt*23));
  const settling=v<.24 && speed<.2;
  if(!settling)g.settled=0;
  // Short, quick adjustment steps on approach. Lengthen a full chase stride.
  const adjust=serveEase((p.prep||0)/.75)*(1-run);
  const period=(.161+.046*moving+.031*run-.033*adjust-.019*g.load)*Math.min(1,3.21*h/Math.max(1,v));
  let beat=g.swing;
  if(!beat||beat.u>=1){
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
  if(!trailing.flight && closing>.245 && span>.35 && beat.u>.34 && beat.u<1 && v>.6){
    liftShoe(trailing,beat.index+1,moving,run,g.load,false,1-beat.u);
  }
  beat.u+=dt*(1+.44*hurry*(1-.86*run))/duration;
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
  const sink=1-Math.exp(-dt*23);
  const shift=(a,v,lag)=>.058*a*(1-g.load)+.009*v+.036*(lag-v)*g.load;
  g.dx+=(h*(shift(g.ax,g.vx,g.vxLag)+transfer*(1-.75*run))-g.dx)*sink;
  g.dz+=(h*(shift(g.az,g.vz,g.vzLag)+transfer*run*limit(sg*g.vx/2.5))-g.dz)*sink;
  g.down=.077*g.load+moving*(.017+g.arc*(.017+.018*run));
  return g;
}
function placeStep(g,i,foot,toe,h,side,p){
  const f=g.feet[i],flight=f.flight;
  f.landed=false;f.roll=0;
  if(flight){
    // Before the next takeoff an early swing has negative phase. The
    // previous shoe can still be finishing its flight at phase > 1.
    const phase=g.swing.u+g.swing.index-flight.beat;
    const u=Math.min(1,(phase+flight.early)/(flight.span+flight.early));
    // Stay over the toes during push-off, then bring the shoe through
    // underneath the pelvis. Zero travel speed on both ends of the arc.
    // Lift the heel before the shoe travels. Finish the horizontal swing
    // before settling onto the court, especially on long crossover steps.
    const stride=serveEase((g.speed/h-.85)/2.45);
    const pass=THREE.MathUtils.clamp((u-.04)/(.92-.035*stride),0,1);
    const t=serveEase(pass)+3.8*stride*(.5-pass)*(pass*(1-pass))**2;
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
    const track=1-serveEase((u-.65)/.22);
    if(!flight.target)flight.target=goal;
    else {
      const delta=goal.sub(flight.target).clampLength(0,g.dt*(3.85+.77*g.speed));
      flight.target.addScaledVector(delta,track);
    }
    f.point.lerpVectors(flight.from,flight.target,t);
    const span=flight.from.distanceTo(flight.target)/h;
    const passing=serveEase((span-.31)/.86);
    const clearance=Math.max(flight.height,.037+.094*passing);
    f.point.y+=h*clearance*arc*(.38+.62*arc)*(1+.19*Math.cos(Math.PI*u));
    // Curve the passing shoe around the support ankle during a crossover.
    // Leave the planted foot alone, including on a sudden reversal.
    const gap=f.point.distanceTo(other)/h;
    if(flight.pass){
      f.point.x+=flight.pass.x;
      f.point.z+=flight.pass.z;
    }else if(gap<.38){
      const lane=Math.atan2(g.vx,Math.max(.32,-sideSign(p.team)*g.vz))
        *sideSign(p.team)*serveEase((Math.abs(g.vx)-.8)/1.72);
      const nx=outer*Math.cos(lane),nz=outer*Math.sin(lane);
      const space=nx*(f.point.x-other.x)+nz*(f.point.z-other.z);
      const bend=serveEase(u/.24)*serveEase((.38-gap)/.33)*Math.min(.17*h,Math.max(0,.229*h-space));
      f.point.x+=nx*bend;f.point.z+=nz*bend;
      // Preserve the lane chosen before touchdown even if the other
      // ankle has already started its next stride.
      if(u>=.78)flight.pass={x:nx*bend,z:nz*bend};
    }
    if(u>=.78 && !flight.pass)flight.pass={x:0,z:0};
    const turn=toe-f.toe;
    // Reorient in flight. Planted toes stay fixed, even when movement reverses.
    const rotate=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-g.dt*24));
    const cap=g.dt*(9+4*g.run);
    f.toe+=THREE.MathUtils.clamp(rotate,-cap,cap)*track;
    f.roll=flight.roll*arc*arc*(.38+1.28*Math.cos(Math.PI*u));
    if(u>=1){f.flight=null;f.landed=true;}
  }
  // A planted shoe is fixed in court coordinates. Limit only the swing.
  const dx=f.point.x-p.x,dz=f.point.z-p.y,d=Math.hypot(dx,dz)/h;
  const reach=.378+.035*g.shuffle;
  if(flight && d>reach){
    const extra=d-reach;
    // Don't pull the planted shoe along with the hips on its takeoff frame.
    const lift=serveEase((f.point.y/h-.05)/.048);
    const ratio=1-lift*(extra-.112*Math.tanh(extra/.112))/d;
    f.point.x=p.x+dx*ratio;
    f.point.z=p.y+dz*ratio;
  }
  foot.copy(f.point);
  return f.toe;
}

// A wide return starts in the last running stride. Remember the outside
// shoe in court space through contact, then let the first recovery step take
// over. Only the pose changes here, never the collision radius or p.x/p.y.
function outsidePlant(R,rally,enabled,h,sg,dt){
  if(!enabled){R.outside=null;return null;}
  const p=R.p;
  const lunging=(p.lungeT??9)<.8;
  // A change in the ball prediction can cancel preparation mid-stride.
  // Let the load decay on its own clock rather than snapping to p.st.
  const time=rally?.time??(lunging?p.st:(R.outside?.time??9)+dt);
  const dx=rally?.point?rally.point.x-p.x:sg*(p.lungeDir||1)*1.4*h;
  const amount=serveEase((Math.abs(dx)/h-.97)/.39);
  const approaching=rally && time>=-.21 && time<0;
  let step=R.outside;
  if(step && (time<step.time-.08 || time>.72 || Math.hypot(step.x-p.x,step.z-p.y)>1.2*h))step=null;
  if((approaching || time>=0 && time<.075 && (lunging||rally)) && (amount>0||lunging)){
    if(!step)step={x:p.x,z:p.y,side:Math.sign(dx)||sg,weight:0,load:0,low:0};
    if(!step.planted){
      step.x=p.x;step.z=p.y;
      step.load=Math.max(amount,lunging?.46:0);
      step.low=serveEase((1.18-(rally?.point.y??1)/h)/.85);
      step.planted=time>=0;
    }
  }
  R.outside=step;
  if(!step)return null;
  step.time=time;
  const away=Math.hypot(step.x-p.x,step.z-p.y)/h;
  const push=serveEase((time+.21)/.208)*(1-serveEase((time-.11)/.43));
  const target=(step.planted||approaching?step.load:0)*push*(1-serveEase((away-.13)/.46));
  const change=(target-step.weight)*(1-Math.exp(-dt*30));
  step.weight+=THREE.MathUtils.clamp(change,-dt*7,dt*7);
  return step;
}
// On a lateral chase the last stride brakes the body. Keep that shoe in
// court space through impact, and let the inside leg move back first.
// A neutral backhand still steps across unless the ball is very wide.
function lateralStep(R,m,gait,h,sg,hand,dt){
  const p=R.p;
  let step=R.brakeStep;
  const stroke=m && (m.forehand||m.oneHand||m.twoHands) && !m.volley;
  if(!stroke || m.time<-.285 || m.time>.58){
    // A late change of direction can invalidate a predicted contact.
    // Blend back to the running feet if the ball goes beyond reach.
    if(!step || Math.hypot(step.x-p.x,step.z-p.y)>1.1*h)return null;
    step.load=Math.max(0,step.load-8*dt);
    step.follow=Math.max(0,step.follow-8*dt);
    step.push=Math.min(step.load,step.push);
    step.from=null;
    return step.load||step.follow?step:null;
  }
  const t=m.time, side=sg*hand*(m.forehand?1:-1);
  if(step && (side!==step.side || t<step.time-.08 ||
    Math.hypot(step.x-p.x,step.z-p.y)>1.1*h))step=null;
  const width=(m.point.x-p.x)*side/h;
  const speed=side*(gait?.vx??p.vxs??0)/h;
  if(!step){
    if(t>=0 || speed<.84 || speed<.86*Math.abs(gait?.vz||0)/h ||
        width<(m.forehand?.54:1.17))return null;
    const outer=m.forehand?1:0;
    step={side,outer,from:R.plants?.[outer],load:0,inward:0,release:0};
  }
  step.time=t;
  if(!step.fixed){
    // Predict only as far as touchdown. Shorten the step as speed falls.
    const lead=Math.max(0,-t-.052)*(1-.72*(gait?.load||0));
    step.x=p.x+side*h*THREE.MathUtils.clamp(speed*lead,0,.65);
    step.z=p.y+THREE.MathUtils.clamp((gait?.vz||0)*lead,-.2*h,.2*h);
    step.wide=serveEase((width-.9)/.46);
    step.forward=serveEase(((p.y-m.point.z)*sg/h-.74)/.42);
    step.fixed=t>=-.052;
  }
  const away=Math.hypot(p.x-step.x,p.y-step.z)/h;
  // Shorten the hold on a running pass or an early change of direction.
  // Once the player has pushed away, never pull a foot back to an old mark.
  const off=step.fixed?serveEase((away-.27)/.32):0;
  const delay=.083*step.wide;
  step.inward=Math.max(step.inward,off,serveEase((t-.111-delay)/.193));
  step.release=Math.max(step.release,off,serveEase((t-.178-delay)/.204));
  const target=serveEase((t+.275)/.219)*(1-step.release);
  step.load+=THREE.MathUtils.clamp(target-step.load,-dt*8,dt*9);
  step.follow=serveEase((t+.108)/.156)*(1-step.inward);
  step.push=serveEase((t-.104-delay)/.104)*step.load;
  return step;
}

// Step through the shot with the opposite leg. The heel lands first, then
// the rear heel releases and the free leg comes through for recovery.
function groundStep(R,m,h,sg,hand,brace,dt){
  const p=R.p;
  let step=R.ground;
  const active=m && (m.oneHand || m.twoHands || m.pickup>0) && m.time>=-.32 && m.time<.57;
  if(!active && !step)return null;
  const t=active?m.time:step.time+dt;
  if(active && (!step || step.fore!==m.forehand || t<step.time-.09)){
    step={fore:m.forehand,two:m.twoHands,weight:0,heel:0,planted:false};
  }
  const right=sg*hand*(step.fore?1:-1);
  const depth=active?m.pickup:0;
  if(!step.planted && active){
    // Track the last approach stride up to touchdown, then lock in court space.
    const lead=Math.max(0,-t-.092);
    const travel=v=>THREE.MathUtils.clamp((v||0)*lead,-.29*h,.29*h);
    step.x=p.x+travel(p.vxs);
    step.z=p.y+travel(p.vys);
    step.depth=m.depth;
    step.planted=t>=-.092;
  }
  const away=Math.hypot(step.x-p.x,step.z-p.y)/h;
  const stepIn=step.two?serveEase((t+.235)/.162):serveEase((t+.32)/.228);
  const release=serveEase((t-.185)/.36);
  const load=active?(m.oneHand||m.twoHands?stepIn*(1-release):depth)*(1-brace)*(1-serveEase((away-.22)/.37)):0;
  step.weight+=THREE.MathUtils.clamp(load-step.weight,-dt*7,dt*10);
  if(!active && step.weight<=0)return R.ground=null;
  step.time=t;
  step.side=right;
  step.heel=serveEase((t+.092)/.148)*(1-serveEase((t-.19)/.32));
  step.roll=-.28*serveEase((t+.29)/.11)*(1-serveEase((t+.12)/.066));
  step.transfer=serveEase((t+.23)/.27)*step.weight;
  return R.ground=step;
}
// A stroke overrides the running feet for part of the stride. Resume from
// those actual footprints, with the unloaded shoe leaving first, instead of
// catching up to a stride that has continued invisibly beneath the pose.
function resumeStride(R,step){
  if(!step || step.released || !R.gait || !R.plants || R.gait.feet.length!==2)return;
  const lateral=step.outer!=null;
  const start=lateral?.111+.083*step.wide:.103;
  if(step.time<start || step.time>start+.075 || (lateral?step.load:step.weight)<.94)return;
  const g=R.gait;
  if(!lateral && !g.active)return;
  const loaded=lateral?step.outer:step.fore?0:1;
  for(let i=0;i<2;i++){
    const f=g.feet[i];
    f.point.copy(R.plants[i]);
    f.toe=R.shoes[i].rotation.y-Math.PI;
    f.flight=null;
    f.roll=0;
  }
  step.released=step.time;
  g.active=true;
  g.settled=0;
  g.next=1-loaded;
  g.swing=null;
}
// Read the opponent's preparation. On returns the toss is our clock. During
// a rally either doubles partner can be first to reach the next ball.
function opponentStrike(p){
  if(VIEWER)return p.previewContact && p.previewSplit!=null?vw.t-p.previewSplit:9;
  if(state==='serve')return p.team!==server && tossing?tossT-tossTc:9;
  if(state!=='rally')return 9;
  let until=.32,since=9;
  for(const other of players){
    if(other.team===p.team)continue;
    const plan=other.netPrep||other.strokePrep;
    if(plan)until=Math.min(until,plan.until);
    else if(other.st<.45 && !other.shot?.startsWith('reach'))since=Math.min(since,other.st);
  }
  return until<.32?-until:since;
}

// Compress before takeoff. The feet are already apart when the player
// absorbs the landing and pushes off towards the return.
function splitStep(time,speed,drive){
  const weight=(1-serveEase((speed-.55)/2.55))*(1-drive);
  const preload=serveEase((time+.255)/.114)*(1-serveEase((time+.141)/.091));
  const air=THREE.MathUtils.clamp((time+.068)/.162,0,1);
  const hop=4*air*(1-air);
  const sink=serveEase((time-.058)/.075)*(1-serveEase((time-.133)/.162));
  const ready=serveEase((time+.26)/.21)*(1-serveEase((time-.108)/.241));
  return {hop:.032*hop*weight,flex:(.043*preload+.076*sink)*weight,
    spread:serveEase(air)*weight,ready:ready*weight};
}

function updateRig(R){
  // During the slow replay the scoreboard is between points. Run the
  // legs and arms on the recorded clock, without changing match state.
  const playback=typeof replay!=='undefined' && replay?.live;
  const onCourt=state==='rally'||!!playback;
  const p = R.p, cp = computePose(R,onCourt), { ph, mv } = cp;
  if(!cp.rally?.med)R.driveWidth=null;
  // ポーズを毎フレームなめらかに追いかける（急な切り替わりでカクつかないように）
  const tgt = cp.pose, inSwing = (p.st ?? 9) < 0.5;
  const svTime=serveClock(p);
  const svFast=svTime!==null && svTime>=-.21 && svTime<.24;
  const motionDt=Math.min(.05,frameDt*(VIEWER?(vw.speed??1):playback?replay.motionScale:1));
  const lock=serveEase(((cp.rally?.reach||0)-.04)/.89);
  const follow=cp.rally?1-serveEase((cp.rally.time-.11)/.4):0;
  const med=cp.rally?.med;
  const smash=cp.rally?.overhead ? cp.rally : null;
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
  const guideWeight=cp.rally?.oneHand ? bsWeight*(1-serveEase((cp.rally.time+.135)/.101)) : bsWeight;
  const shaft=new V3(sideSign(p.team)*bx,by,-sideSign(p.team)*bf).normalize();
  ap(sm.l, tl || [sm.h[0] - 0.02, sm.h[1] - 0.04, sm.h[2] - 0.1]);
  for (const k of ['tw', 'cr', 'sl', 'sr', 'kr', 'kl', 'bend', 'eu', 'yw', 'hy', 'hp', 'wr', 'wl', 'er', 'el', 'wf', 'setBV', 'finishBV']) sm[k] += ((tgt[k] || 0) - sm[k]) * kk;
  // Damped yaw retains angular velocity through a change of direction.
  if(svTime!==null || !motionDt){sm.yaw=cp.yaw;sm.turnRate=0;}
  else {
    const k=17+23*lock, decay=Math.exp(-k*motionDt);
    const delta=sm.yaw-cp.yaw, v=sm.turnRate||0, slope=v+k*delta;
    sm.yaw=cp.yaw+(delta+slope*motionDt)*decay;
    sm.turnRate=(v-k*slope*motionDt)*decay;
  }
  const pose = { h: sm.h, l: tl ? sm.l : 'grip', tw: sm.tw, cr: sm.cr, sl: sm.sl, sr: sm.sr, kr: sm.kr, kl: sm.kl, bend: sm.bend, eu: sm.eu, yw: sm.yw, hy: sm.hy, hp: sm.hp, wr: sm.wr, wl: sm.wl, er: sm.er, el: sm.el, wf: sm.wf, setBV:sm.setBV, finishBV:sm.finishBV };
  if (!tl) sm.l = [sm.h[0] - 0.02, sm.h[1] - 0.04, sm.h[2] - 0.1];
  const hand = p.lefty ? -1 : 1, hsc = (p.char ? p.char.h : 1.8) / 1.8; // 左利きは左右反転、身長で大きさを変える
  let yaw = sm.yaw + hand * (pose.yw || 0); // 体全体（足ごと）の向き：フォアは右向き、バックは左向き
  // The unit turn and the direction of travel can both point sideways.
  // Limit their sum after damping, leaving the swing itself intact.
  if(onCourt && svTime===null && !cp.rally?.overhead && !cp.rally?.air){
    const coil=Math.sign(yaw)*hand*pose.tw*.85;
    const room=Math.max(.16,1.55-coil);
    const excess=Math.abs(yaw)-room*.7;
    if(excess>0 && coil>0){
      yaw-=Math.sign(yaw)*serveEase(coil/.4)*(excess-.3*room*Math.tanh(excess/(.3*room)));
    }
  }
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
  const height=p.jumpAmp??.5;
  const jumping=p.akPlanned || (p.shot==='jk'||p.shot==='bjk') && st0<1;
  // Preserve the timing of the knee lift relative to landing on a smaller hop.
  const flight=jumping?Math.sqrt(8*height/9.8):.7;
  const jt0 = (p.jumpT??9)*.7/Math.max(.01,flight), bigJump = jumping || height>=.45;
  const airK=airForehand(p);
  const landK = bigJump && jt0 >= 0.63 && jt0 < 1.0 ? Math.sin(Math.PI * (jt0 - 0.63) / 0.37) * Math.min(.3,height*.55) : 0;
  const swayT = gtime * 3.1 + p.x * 0.5 + p.team, sway = Math.sin(swayT) * 0.14 * idle * rK + Math.sin(gtime * 5.2 + p.team * 1.7) * 0.07 * idle * (p.ftK || 0); // レシーブの構え：左右にゆっくり体重を移す
  const finishStep=state==='dead' && R.gait?.active;
  const gait=courtSteps(R,!serviceFeet && !EDITOR && (onCourt||finishStep) && jt0>.71 &&
    (p.fallT??9)>=FALL_T,hsc,sg,hand,cp.shuffle||0,motionDt);
  const outside=outsidePlant(R,cp.rally,!smash && !serviceFeet && !EDITOR && jt0>.85 &&
    (p.fallT??9)>=FALL_T,hsc,sg,motionDt);
  const brace=outside?.weight||0, lowBrace=brace*(outside?.low||0);
  const cut=R.brakeStep=onCourt && !serviceFeet && !EDITOR && !cp.rally?.air && jt0>.85 && (p.fallT??9)>=FALL_T
    ? lateralStep(R,cp.rally,gait,hsc,sg,hand,motionDt) : null;
  const braking=cut?.load||0;
  // Drive the pelvis and shoulders from opposite phases of the actual swing foot.
  const swing=cp.rally?serveEase((cp.rally.time+.57)/.33)*(1-serveEase((cp.rally.time-.16)/.48)):1-serveEase((st0-.34)/.34);
  const freeRun=gait && !serviceFeet && !cp.rally?.stretch;
  const effort=freeRun?serveEase((gait.speed-.4)/2.93)*(1-(p.prep||0))*(1-.66*gait.load)*(1-swing):0;
  const cycle=gait?.cycle||0;
  const torsion=freeRun?cycle*effort*(.154-.109*gait.shuffle):0;
  R.counter=(R.counter||0)+(torsion-(R.counter||0))*(1-Math.exp(-motionDt*32));
  const counter=R.counter*(1-(cp.rally?.drive||0));
  pose.tw+=counter;
  const breathing=idle*(1-(p.prep||0))*(serviceFeet||cp.rally?0:1)*Math.sin(gtime*3.8+1.7*p.team);
  // Lean into the first push. On recovery keep the weight low through
  // the change of direction, then lift as the outside foot unloads.
  const push=gait ? Math.max(0,(gait.ax*gait.vx+gait.az*gait.vz)/Math.max(1,gait.speed)):0;
  pose.bend+=.026*breathing+effort*(.065+.13*push);
  // A small rise between footfalls, fading under braking and before contact.
  const rebound=gait ? .027*(1-gait.arc)*gait.run*effort:0;
  const canSplit=st0>.48 && jt0>.85 && (p.lungeT??9)>.8 && (p.fallT??9)>=FALL_T && !serviceFeet && !EDITOR;
  const incoming=canSplit?opponentStrike(p):9;
  const split=splitStep(incoming,gait?.speed||0,cp.rally?.drive||0);
  // A late read can still bend the knees. Never teleport up into a hop.
  const read=1-Math.exp(-motionDt*27);
  R.readStep=(R.readStep||0)+(split.ready-(R.readStep||0))*read;
  const hop=split.hop*R.readStep,cushion=split.flex;
  if(gait)R.splitWidth=0; // courtSteps now owns the two foot positions.
  else if(incoming<.1 && incoming>-.068)R.splitWidth=split.spread*R.readStep;
  else if(!canSplit || incoming<-.068)R.splitWidth=(R.splitWidth||0)*Math.exp(-motionDt*11);
  const alert=R.readStep*(1-(p.prep||0))*(1-lock);
  pose.bend+=.105*alert;
  if(alert>.001){
    const raise=v=>[v[0],v[1]+.066*alert,v[2]+.063*alert];
    pose.h=raise(pose.h);
    if(Array.isArray(pose.l))pose.l=raise(pose.l);
  }
  const strideY=gait?rebound-gait.down:Math.abs(Math.sin(ph))*.04*mv;
  R.strideY=(R.strideY??strideY)+(strideY-(R.strideY??strideY))*(1-Math.exp(-motionDt*32));
  // A low swing already bends the knees. Do not stack a full sprint stop
  // and a second lunge on top of it while loading the outside foot.
  const stop=braking*(.063*brace+.093*lowBrace-.66*R.strideY-.041)+.044*(cut?.push||0);
  const bob = hop-cushion-landK + (serviceFeet?strideY:R.strideY) - (1 - Math.abs(Math.sin(swayT))) * 0.025 * idle * rK - crouch - (wideOK ? 0.06 : 0) * idle - (pose.cr || 0) - 0.07 * rK
    - .059*brace-.104*lowBrace+stop;
  const spineLength=p.char?.id==='mederer'&&!p.classic ? .046 : 0;
  // Keep the peak shoulder height matched to the toss as trunk length varies.
  const jt = p.jumpT ?? 9, jumpH = smash ? smash.jump : svTime!==null ? Math.max(0,.184-spineLength*hsc-4.9*(svTime-.01)**2)
    : jumping ? Math.max(0,4.9*jt*(flight-jt)) : jt < .7 ? Math.sin(Math.PI*jt/.7)*height : 0;
  // 体勢を崩したとき：ボールの方へ上半身を大きく傾け、腰を落とす
  const lt = p.lungeT ?? 9;
  const lean=(outside?.side||0)*sg*hand*(.29*brace+.23*lowBrace);
  const bendV = (pose.bend || 0)+.115*lowBrace;
  const LEG = 0.12; // 脚を長くした分だけ上半身を持ち上げる
  // 転んだとき：体ごと横に倒れて、しばらくして起き上がる
  const ft = p.fallT ?? 9, fallK = serveEase(ft/.47)*(1-serveEase((ft-.72)/.68)), fallDir = p.lungeDir || 1;
  // 前足への荷重と着地。両足が浮く前に腰から回り、肩が遅れて返る。
  const drive=svTime===null?(cp.rally?.drive||0):serveEase((svTime+.31)/.43)*(1-serveEase((svTime-.26)/.6));
  const shoulderLift=smash?.reach ? .135*smash.reach : svTime===null?0:serveEase(tossT/.45)*(-.085+.218*serveEase((svTime+.24)/.24)-.03*(1-serveEase((svTime+.38)/.2)))*(1-serveEase(svTime/.24));
  // Transfer weight toward wide backhands without moving the planted shoes.
  const widePoint=!cp.rally?.air && (cp.rally?.stretch||cp.rally?.twoHands||cp.rally?.oneHand)?cp.rally.point:null;
  let stepX=0,stepZ=0;
  if(widePoint){
    const dx=widePoint.x-p.x,dz=widePoint.z-p.y,d=Math.hypot(dx,dz);
    const load=drive*Math.min(cp.rally.stretch?.46:.29,Math.max(0,d-(cp.rally.twoHands?.39+.62*hsc:.46+.61*hsc)))/Math.max(.01,d);
    stepX=dx*load*(1-.72*brace);stepZ=dz*load;
  }
  // Load the outside hip, unload through contact, and settle over the lead shoe.
  // The shoulder and grip IK keep the contact point in court coordinates.
  if(med){
    stepX+=sg*hand*hsc*med.x;
    stepZ+=fz*hsc*med.f;
    // On a deep contact lean through the front knee. Keep the leading
    // shoe planted and leave the length of the arm and racket unchanged.
    const depth=fz*(cp.rally.point.z-p.y)/hsc;
    stepZ+=fz*hsc*med.extend*Math.min(.17,Math.max(0,depth-1.01));
  }else if(cp.rally && !cp.rally.air && (cp.rally.forehand||cp.rally.twoHands) && ft>=FALL_T && jt0>.85){
    const t=cp.rally.time;
    const load=serveEase((t+.17)/.091)*(1-serveEase((t+.079)/.079));
    const settle=serveEase(t/.16)*(1-serveEase((t-.16)/.42));
    const side=sg*hand*(cp.rally.forehand?1:-1);
    stepX+=side*hsc*(.086*load-.067*settle);
    stepZ+=fz*hsc*(.049*settle-.048*load);
  }
  // Keep the support shoe down as the opposite foot steps into the volley.
  const blockStep=cp.rally?.foreVolley && cp.rally.time>=-.21 && !gait && !serviceFeet && ft>=FALL_T && jt0>.85;
  if(!blockStep) R.volleyBase=null;
  else {
    const t=cp.rally.time;
    if(!R.volleyBase || t<R.volleyBase.time-.05)
      R.volleyBase={x:p.x,y:p.y,begin:Math.max(-.19,t),feet:R.plants?.map(v=>v.clone())};
    R.volleyBase.time=t;
    stepZ+=fz*.127*cp.rally.depth*hsc*drive;
    stepX+=sg*hand*.085*hsc*drive;
  }
  // Cover the last stride with the body rather than stretching the wrist.
  // Keep the approach vector after contact as the ball flies away.
  const netShot=smash || (cp.rally?.air || cp.rally?.volley && !cp.rally.stretch ? cp.rally : null);
  let netX=0,netZ=0;
  if(netShot){
    const t=netShot.time;
    if(!R.netStep || t<0 || t<R.netStep.time){
      const dx=netShot.point.x-p.x-sg*hand*(smash?.21:netShot.air?.17:.06)*hsc;
      const dz=netShot.point.z-p.y-fz*.16*hsc;
      const d=Math.hypot(dx,dz);
      const travel=Math.min(smash?.9:netShot.air?.69:.54,Math.max(0,d-(smash?.34:netShot.air?.96:1.01)*hsc));
      R.netStep={x:dx*travel/Math.max(.01,d),z:dz*travel/Math.max(.01,d),time:t};
    }
    R.netStep.time=t;
    const transfer=netShot.air?netShot.drive:smash?serveEase((t+.39)/.4)*(1-serveEase((t-.13)/.53))
      :serveEase((t+.265)/.26)*(1-serveEase((t-.065)/.38));
    netX=R.netStep.x*transfer*(1-.66*brace);
    netZ=R.netStep.z*transfer;
  }else R.netStep=null;
  if(ft<FALL_T||serviceFeet||jt0<.85||EDITOR||cut||cp.rally?.air)R.ground=null;
  else groundStep(R,cp.rally,hsc,sg,hand,brace,motionDt);
  const support=R.ground,plant=support?.weight||0;
  if(plant){
    stepX+=support.side*(support.two?.071:.158)*hsc*support.transfer;
    stepZ+=fz*((support.two?.064:.119)+.087*support.depth)*hsc*support.transfer;
  }
  if(outside)stepX+=outside.side*hsc*(.157*brace+.095*lowBrace);
  if(cut){
    stepX+=cut.side*hsc*(.064*braking-.138*cut.push);
    stepZ+=fz*hsc*.128*braking*cut.forward;
  }
  // Carry the loaded hip into the first part of the jump. Dropping the
  // forehand shift in one frame makes the head snap sideways on takeoff.
  if(!jumping){
    R.takeoffX=med?stepX:0;
    R.takeoffZ=med?stepZ:0;
  }else if(jt<.13){
    const carry=1-serveEase(jt/.13);
    stepX+=carry*(R.takeoffX||0);
    stepZ+=carry*(R.takeoffZ||0);
  }
  // Slightly lengthen the rib cage between hip and clavicle in Medero's
  // skeleton. The contact constraints still use court coordinates.
  const W0 = (a, f, u, noBob) => { a *= hand; if (!noBob) { u += LEG+(.008*breathing+spineLength)*THREE.MathUtils.smoothstep(u,.78,1.18); a += sway * hand * Math.min(1, u / 1.2); } if (!noBob && bendV) { const hgt = Math.max(0, u - 0.66 - LEG); f += bendV * 0.55 * hgt; u -= Math.abs(bendV) * 0.25 * hgt * Math.abs(bendV); } if (!noBob && lean) { a += lean * 0.32 * Math.max(0, u - 0.3); u -= Math.abs(lean) * 0.14 * Math.min(1, u); } const a2 = a * yc + f * ys, f2 = -a * ys + f * yc; const shift=gait&&!noBob?Math.min(1.35,Math.max(0,u-.2))*(1-(cp.rally?.reach||0)):0;
    const weight=noBob?0:THREE.MathUtils.smoothstep(u,0,1.25);
    return new V3(p.x+netX+stepX*weight+rx*a2*hsc+(shift?shift*gait.dx:0),(u+(noBob?0:bob))*hsc+jumpH,p.y+netZ+stepZ*weight+fz*(f2+(med?0:.16*drive))*hsc+(shift?shift*gait.dz:0)); };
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
  const kinetic=cp.rally&&!cp.rally.volley&&!cp.rally.slice&&!smash;
  const phaseT=kinetic?cp.rally.time:0;
  const releaseHip=kinetic?hand*(cp.rally.forehand?-1:1)*.21*
    serveEase((phaseT+.19)/.14)*(1-serveEase((phaseT+.05)/.24)):0;
  const hipTurn=med?hand*med.hip:twist*.3+releaseHip-hand*counter*.94;
  const spineTurn=med?hipTurn*.54+twist*.46:twist*.45+releaseHip*.55;
  if (!R.body && (BODY_GLB || (typeof MEDERER_GLB!=='undefined' && MEDERER_GLB))) setBody(R);
  if(R.tension)R.tension.value.set(twist-hipTurn,pose.bend+(gait?.load||0)*.42);
  if (!R.blendHair && R.g) applyHair(R);
  if (R.body) { const fwd = T => { const h = heading(T); return new V3(-Math.sin(h), 0, -Math.cos(h)); };
    R.bj = { pelvis: W(0, 0, 0.75), belly: W(0, 0, 0.87), chest: W(0, 0, 1.06), neck0: W(0, 0, 1.22), neck1: W(0, .019, 1.364), clav: W(0, 0, 1.18) };
    R.bref = { f: fwd(twist * 0.6) }; R.bfw = { hips: fwd(hipTurn), spine: fwd(spineTurn), chest: fwd(twist * 0.85), neck: fwd(twist * 0.5), legs: fwd(0) }; }
  // 胴体・腰・頭
  const tilt = Math.atan(0.55 * bendV); // ＋で前かがみ、−で背中を反らす
  R.belly.position.copy(W(0, 0, 0.81)); R.belly.rotation.set(-tilt * 0.35, heading(spineTurn), 0, 'YXZ');
  R.torso.position.copy(W(0, 0, 1.06)); R.torso.rotation.set(-tilt, heading(twist * 0.85), 0, 'YXZ');
  R.chest.position.copy(W(0, 0, 1.21)); R.chest.rotation.set(-tilt, heading(twist * 0.85), 0, 'YXZ');
  R.hips.position.copy(W(0, 0, 0.7)); R.hips.rotation.set(0, heading(hipTurn), 0);
  setLimb(R.neck, W(0, 0, 1.22), W(0, 0, 1.36));
  R.head.position.copy(W(0, .022, 1.387)); R.head.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ');
  R.hair.position.copy(W(0, .007, 1.412)); R.hair.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ'); R.hair.scale.y = 1.1 * R.kW;
  R.hair.rotateX(-0.35 * (1)); // 後頭部側を厚く
  if (R.hairB) { R.hairB.position.copy(W(0, 0, 1.435)); R.hairB.rotation.set(headP, heading(twist * 0.5 + headY), 0, 'YXZ'); }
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
  const armLag=1-Math.exp(-motionDt*27);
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
  const L1 = .365 * hsc, L2 = .325 * hsc;
  const handsW = [];
  const fv=cp.rally?.foreVolley?cp.rally:null;
  const setting=!cp.rally && p.prepType==='fv' && !serviceFeet && ft>=FALL_T && p.prep>.03;
  const hold=fv?fv.set*(1-serveEase((fv.time-.105)/.22)):setting?serveEase(p.prep/.33):0;
  // Face the incoming line. Keep that line after impact, when ball velocity reverses.
  if(setting || fv?.time<0){
    R.volleyLine=VIEWER?.093:THREE.MathUtils.clamp(-(ball?.vx||0)/Math.max(1,Math.abs(ball?.vy||0)),-.45,.45);
  }
  const setProgress=fv?serveEase((fv.time+.23)/.18):0;
  const normal=(fv||hold) && new V3(R.volleyLine||0,.06+.22*(fv?.depth||0)*setProgress,fz).normalize();
  const angle=.12+setProgress*(.41+1.32*(fv?.depth||0));
  const blockAxis=(fv||hold) && new V3(rx*(p.lefty?-1:1)*Math.sin(angle),Math.cos(angle),0).projectOnPlane(normal).normalize();
  const carry=fv?Math.min(.15,fv.time*1.34):0;

  const solveArm=(sa,hand,i,upperGrip)=>{
    // Let the collarbone lift as the arm reaches above shoulder level.
    const raise=THREE.MathUtils.smoothstep(hand[2],1.19,1.82);
    const span=sa*(.94-.07*raise);
    const s = [span*twc, -span*tws+.024*raise, 1.17+.055*raise+(i===0?1:-1)*shoulderLift];
    if(R.body?.medero){
      // Protract the leading shoulder and let the opposite scapula slide back.
      const glide=med?(i===0?.056*med.extend-.024*med.coil:.038*med.coil-.02*med.extend):0;
      s[0]+=glide*tws;
      s[1]+=glide*twc;
      s[2]+=(i===0?1:-1)*(med?.032*(med.extend-med.coil):0);
    }
    const S0 = W(...s), Ht = W(...hand); if (!cp.rally && svTime===null && i === 0 && R.hitOff && R.hitW > 0) Ht.addScaledVector(R.hitOff, R.hitW); // 打った瞬間はラケット面がボールに来るよう手を寄せる
    if(ft<FALL_T&&(i===0?1:-1)*(p.lefty?-1:1)===fallDir){
      const brace=serveEase((ft-.16)/.32)*(1-serveEase((ft-1.02)/.37));
      Ht.lerp(new V3(p.x+rx*fallDir*1.12*hsc,.085*hsc,p.y+fz*.37*hsc),brace);
    }
    if(upperGrip)Ht.lerp(upperGrip,guideWeight);
    if(cp.rally?.reach && (i===0||pose.l==='grip'&&!bsWeight)){
      const {reach,volley,slice}=cp.rally;
      const point=med?med.path:cp.rally.path||cp.rally.point;
      const time=cp.rally.stretch||cp.rally.path?0:cp.rally.time;
      const axis=point.clone().sub(S0);
      if(med||cp.rally.air){
        // The wrist leads the racket. A wide ball can straighten the arm, but
        // never displace the player or lengthen the racket to fake a return.
        const delta=axis.clone(),length=Math.hypot(.48,.067*R.kW,.012*R.kW);
        if(med)axis.set(rx*(p.lefty?-1:1)*med.axis.x,med.axis.y,fz*med.axis.z);
        else axis.set(rx*(p.lefty?-1:1)*(cp.rally.forehand?1:-1),.08+time*2.8,fz*.04).normalize();
        const residual=delta.clone().addScaledVector(axis,-length);
        if(residual.length()>.68*hsc){
          const towards=delta.normalize();
          const angle=axis.angleTo(towards),d=point.distanceTo(S0);
          const maxAngle=Math.acos(THREE.MathUtils.clamp((d*d+length*length-(.68*hsc)**2)/(2*Math.max(.001,d)*length),-1,1));
          if(angle>maxAngle)axis.applyQuaternion(new THREE.Quaternion().slerp(
            new THREE.Quaternion().setFromUnitVectors(axis,towards),1-maxAngle/angle));
        }
      }else if(cp.rally.oneHand){
        // Find a grip which reaches the ball with a long hitting arm. A
        // shaft pointing straight out of the shoulder folds the elbow back
        // into the ribs when the player steps into the ball.
        const length=Math.hypot(.48,.067*R.kW,.012*R.kW);
        const arm=L1+L2-.012*hsc;
        const d=Math.max(.001,axis.length());
        const cosine=THREE.MathUtils.clamp((d*d+length*length-arm*arm)/(2*d*length),-.55,1);
        const outward=new V3(-rx*(p.lefty?-1:1),.08-.58*cp.rally.pickup,-fz*.31);
        axis.normalize();
        outward.projectOnPlane(axis).normalize();
        axis.multiplyScalar(cosine).addScaledVector(outward,Math.sqrt(1-cosine*cosine));
      }else if(cp.rally.foreVolley){
        // Set the grip below the head for a chest-high block, flatten for a low pickup.
        axis.copy(blockAxis);
        // Allow extra shaft reach for balls beyond the arm span.
        const delta=point.clone().sub(S0);
        delta.z+=fz*carry;
        const far=serveEase((delta.clone().addScaledVector(axis,-.48).length()-.64*hsc)/.37);
        axis.lerp(delta.normalize(),far);
      }else if(volley)axis.y+=.32;
      axis.normalize();
      const grip=point.clone().addScaledVector(axis,kinetic||smash?-Math.hypot(.48,.067*R.kW,.012*R.kW):-.48);
      if(fv){
        const span=Math.hypot(.48,.067*R.kW,.012*R.kW);
        grip.sub(point).addScaledVector(normal,-.064*R.kW).setLength(span).add(point);
      }
      grip.z+=med?0:fv?fz*carry:fz*time*(volley?1.15:cp.rally.twoHands&&time>0?1.2:3.1);
      grip.y+=time*(med?0:fv?-.13+.41*fv.depth:slice?-1.7:volley?-.35:2.45);
      if(i===1)grip.copy(handsW[0]).addScaledVector(point.clone().sub(handsW[0]).normalize(),.09);
      Ht.lerp(grip,reach);
      if(i===0&&cp.rally.twoHands&&time>0)Ht.z-=fz*.115*Math.sin(Math.PI*Math.min(1,time/.14))**2;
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
        const length=Math.hypot(.48,.067*R.kW,.012*R.kW);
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
  const followGrip=guideWeight>0&&!(pose.setBV>.001||pose.finishBV>.001);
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
    // At the change of direction the forearm crosses the court axis. Pass
    // through the forearm projection instead of flipping the palm by 180°.
    const gy = new V3().crossVectors(yAx0, hint0).normalize();
    const gp = f0.clone().addScaledVector(yAx0, -f0.dot(yAx0)).normalize();
    const alignPalm=gy.dot(f0);
    const gripSide=serviceFeet?Math.sign(alignPalm)||1:Math.tanh(alignPalm*2.8);
    gy.multiplyScalar(.75*gripSide).addScaledVector(gp,1-.75*Math.abs(gripSide)).normalize();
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
    if(R.runBlend>.001 && !bsWeight && !hold && !serviceFeet){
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
    }else if(smash){
      // Rotate the palm and strings together, with the head outside the
      // shoulder on the drop and in front of the chest on the way down.
      const a=smash.arc;
      const shaft=new V3(sg*(.29+.34*Math.sin(a)**2),Math.cos(a),fz*Math.sin(a)).normalize();
      const face=new V3(0,-Math.sin(a),fz*Math.cos(a));
      const across=new V3().crossVectors(shaft,face);
      const basis=(x,y,z)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
      const turn=basis(across,shaft,face).multiply(basis(xAx,yAx,zAx).invert());
      const align=new THREE.Quaternion().slerp(turn,smash.guide);
      for(const v of [xAx,yAx,zAx,gy,gz])v.applyQuaternion(align);
    }else if(cp.rally?.reach && !fv){
      const {point,reach,volley,slice}=cp.rally;
      const time=cp.rally.stretch?0:cp.rally.time;
      const path=(cp.rally.path||point).clone().sub(Hp);
      if(!cp.rally.path){
        path.z+=fz*time*(volley?1.6:4.2);
        path.y+=time*(slice?-2:volley?-.45:3);
      }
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
    if((cp.rally?.oneHand || cp.rally?.air) && cp.rally.reach){
      // Square the strings before contact even when the forearm changes
      // planes on a low ball. Keep the thumb on the same side of the grip.
      const face=new V3(0,cp.rally.air?-.07:.06+.26*cp.rally.pickup,fz).projectOnPlane(yAx).normalize();
      if(cp.rally.air && face.dot(zAx)<0)face.negate();
      const roll=Math.atan2(face.dot(xAx),face.dot(zAx))*cp.rally.reach;
      for(const v of [xAx,zAx])v.applyAxisAngle(yAx,roll);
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
          const center=base.clone().multiplyScalar(.48).addScaledVector(lateral,.067*R.kW)
            .addScaledVector(new V3().crossVectors(base,lateral),.012*R.kW);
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
      const point=med?med.path:fv?fv.point.clone():cp.rally.path||cp.rally.point;
      if(fv){point.z+=fz*carry;point.y+=fv.time*(-.13+.41*fv.depth);}
      if(point){
        const center=yAx.clone().multiplyScalar(.48).addScaledVector(gy,.067*R.kW).addScaledVector(gz,.012*R.kW);
        const destination=point.clone();
        if(smash){
          destination.z+=fz*alignTime*16;
          destination.y-=alignTime*alignTime*84;
        }
        const aim=Mx(destination.sub(Hp)).normalize();
        const align=new THREE.Quaternion().setFromUnitVectors(center.normalize(),aim);
        const turn=new THREE.Quaternion().slerp(align,fv?fv.reach**3:serveEase(1-Math.abs(alignTime)/.065));
        for(const axis of [yAx,gy,gz,xAx,zAx])axis.applyQuaternion(turn);
      }
    }
    for (const v of [yAx, gy, gz, xAx, zAx]) Mx(v); // 左利きはここで鏡写しに戻す
    if (p.lefty) xAx.negate(); // 鏡写しで裏返った座標軸を、回転として使えるように直す（ラケットは左右対称）
    // Limit wrist roll during recovery, rotating the fingers and shaft together.
    const returning=smash && (smash.time>.13 || smash.time<-.16);
    const blocking=cp.rally?.volley && !cp.rally.stretch && Math.abs(cp.rally.time)>.06;
    const backhand=cp.rally?.oneHand || (!cp.rally && p.prepType==='bs1' && p.prep>.03);
    let rate=returning?18:blocking?14:backhand?14:Infinity;
    if(jumping){
      // Let the forearm turn faster as the strings approach the ball.
      const until=cp.rally?.air?Math.abs(cp.rally.time):1;
      if(until>.027)rate=19+14*serveEase((.13-until)/.06);
    }
    if(med && cp.rally.time>.018)rate=21-5*cp.rally.pickup;
    if(cp.rally?.oneHand){
      // Settle into the takeback and let the wrist turn freely into contact.
      const t=cp.rally.time;
      if(t>=-.11&&t<=.024)rate=Infinity;
      else if(t>.024)rate=17-5*cp.rally.pickup;
    }
    // A previous shot must never slow down the next incoming swing.
    if(!serviceFeet && st0>.17 && /^(fs|bs|fv|bv)/.test(p.shot||'') && ft>=FALL_T &&
       !p.akPlanned && !cp.rally?.stretch && !(cp.rally?.time<=0)){
      rate=Math.min(rate,med?18:5.6+16*(1-serveEase((st0-.17)/.21)));
    }
    if(R.lastGrip && Number.isFinite(rate)){
      const goal=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,zAx));
      const angle=R.lastGrip.angleTo(goal);
      if(angle>rate*motionDt){
        const correction=R.lastGrip.clone().slerp(goal,rate*motionDt/angle).multiply(goal.invert());
        for(const axis of [xAx,yAx,zAx,gy,gz])axis.applyQuaternion(correction);
      }
    }
    R.racket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx));
    R.lastGrip=R.racket.quaternion.clone();
    R.fists[0].userData.basis = [yAx.clone(), gy.clone(), p.lefty ? gz.clone().negate() : gz.clone()]; // 親指の側にラケットの先が来る
    const loopC = handsW[0].clone().addScaledVector(gy,.067*R.kW).addScaledVector(gz,.012*R.kW); // 右手にするため手を鏡写しにしている（親指が柄の左側へ回る）
    Cp.copy(loopC).addScaledVector(yAx, 0.48); Hp.copy(loopC).addScaledVector(yAx, -0.04); } // 全長およそ68cm（グリップエンドは小指のすぐ下）
  if(followGrip){
    const throat=cp.rally?.oneHand||(!cp.rally&&p.prepType==='bs1');
    solveArm(-.24,lh,1,Cp.clone().addScaledVector(yAx,throat?-.257:-.375));
  }
  p.lhW=[handsW[1].x,handsW[1].z,handsW[1].y];
  R.racket.position.copy(Cp);
  { // 打点合わせ：打ってすぐの間、ラケットの中心とボールのずれを少しずつ手で埋める
    const stH = p.st ?? 9, w = !cp.rally && p.hitPt ? Math.max(0, 1 - Math.abs(stH - 0.05) / 0.14) : 0; R.hitW = w;
    if (w > 0) { if (!R.hitOff) R.hitOff = new V3(); R.hitOff.addScaledVector(new V3().subVectors(p.hitPt, Cp), 0.6); if (R.hitOff.length() > 0.7) R.hitOff.setLength(0.7); }
    else if (R.hitOff) R.hitOff.set(0, 0, 0); }
  setLimb(R.handle, Hp, Cp.clone().addScaledVector(yAx, -0.29)); // 柄はスロートの付け根まで
  for (const [i, fs] of R.fists.entries()) { // 手の向き：前腕の先に、柄を横切るように握る
    if (i === 0 && fs.userData.basis) { const [bx, by, bz] = fs.userData.basis; fs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz)); fs.scale.set(R.kW,R.kW,(p.lefty?1:-1)*R.kW); continue; }
    if(fs.morphTargetInfluences){
      const release=serviceFeet?(tossing?serveEase((tossT-.19)/.16):svTime!==null?1:0):0;
      const spread=bsWeight>.5?0:pose.l==='grip'?0:serviceFeet?.35+.61*release:.12+.58*Math.min(1,(p.prep||0)+(cp.rally?.drive||0));
      fs.morphTargetInfluences[0]+=(spread-fs.morphTargetInfluences[0])*(1-Math.exp(-frameDt*24));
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
  [[-0.1, 1], [0.1, -1]].forEach(([la, k], i) => {
    // Let the hip sockets rotate with the pelvis while the planted shoe stays fixed.
    const pivot=kinetic?hand*hipTurn:-counter*.64;
    const hip=W(la*Math.cos(pivot),-la*Math.sin(pivot),.75);
    const ff = (gait?0:stride*k) + (i === 0 ? (pose.sl || 0) : (pose.sr || 0)), fu = Math.max(0, Math.sin(ph) * k) * lift + (i === 1 ? (pose.kr || 0) : (pose.kl || 0));
    const ssw = cp.sideStep && !gait ? 1.4 + 0.9 * Math.sin(ph) : 0; // サイドステップ：足を開いて閉じる
    const wide = 1.15 + (wideOK ? 3.2 : 2.2) * idle + 1.0 * rK + ssw; // 最初の構えと、コートの前半分（ボレーの位置）でスタンスを大きく広げる
    // サーブの構え：前足（左）をネット側に、後ろ足（右）を左後ろに置く
    const foot = W(la * wide, ff, 0.05 + fu, true);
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
    let toe=heading(0)-side*(.09+.22*idle+.085*(cp.shuffle||0));
    if(gait && !smash?.jump)toe=placeStep(gait,i,foot,toe,hsc,side,p);
    else if(R.gait){
      foot.x+=side*sg*hsc*.063*(R.splitWidth||0);
      R.gait.feet[i]={point:foot.clone(),toe};
    }
    foot.y+=hop*hsc;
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
    let plantRoll=0;
    let ankleWeight=plant;
    if(plant){
      const front=i===(support.fore?0:1);
      const {x,z,side,heel,depth}=support;
      if(support.released){
        const elapsed=support.time-support.released;
        ankleWeight*=1-serveEase((elapsed-(front?.077:0))/.088);
      }
      const lateral=front?(support.two?-.072:.176)-.114*depth:.282;
      const forward=front?(support.two?.39:.468)+.19*depth:-.19+.13*heel;
      foot.lerp(new V3(x+side*lateral*hsc,.05*hsc,z+fz*forward*hsc),ankleWeight);
      const angle=(sg===1?0:Math.PI)-sg*side*(front?.53:.96);
      toe+=ankleWeight*Math.atan2(Math.sin(angle-toe),Math.cos(angle-toe));
      if(!support.released)foot.y+=hsc*(front?.083:.029)*Math.sin(Math.PI*plant);
      plantRoll=front?support.roll:.61*heel;
    }
    if(blockStep){
      const base=R.volleyBase,t=base.time;
      const depth=cp.rally.depth;
      const enter=serveEase((t-base.begin)/(.205-.035*depth)),exit=serveEase((t-(i===0?.14:.30))/(i===0?.27:.16));
      const lock=(1-exit)*(1-serveEase((Math.hypot(p.x-base.x,p.y-base.y)/hsc-.12)/.25));
      const start=base.feet?.[i]||foot;
      const target=new V3(base.x+netX+sg*hand*.035*hsc,.05*hsc,base.y+netZ+fz*(.38+.23*depth)*hsc);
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
    if(!blockStep && !smash && !gait && !serviceFeet && !plant && jt0>.85 && ft>=FALL_T && lt>.8 &&
       cp.rally && !cp.rally.stretch && planted && planted.distanceTo(foot)<1.15*hsc){
      const lead=i===(p.prepType?.startsWith('b')?1:0);
      const hold=lead && Math.abs(cp.rally.time)<.06;
      const travel=(hold?.1:3.6)*motionDt*hsc;
      const length=planted.distanceTo(foot);
      if(length>travel)foot.lerpVectors(planted,foot,travel/length);
    }
    if(brace&&!cut){
      const lead=side*sg===outside.side;
      const amount=lead?brace:brace*.78;
      const lateral=lead?.59+.112*outside.low:-.411;
      const forward=lead?.175:-.135;
      const anchor=new V3(outside.x+outside.side*lateral*hsc,.05*hsc,outside.z+fz*forward*hsc);
      foot.lerp(anchor,amount);
      const turn=(sg>0?0:Math.PI)-side*(lead?.68:.18);
      toe+=amount*Math.atan2(Math.sin(turn-toe),Math.cos(turn-toe));
    }
    let cutWeight=0;
    if(cut){
      const outer=i===cut.outer;
      cutWeight=outer?braking:cut.follow;
      if(cut.released)cutWeight*=1-serveEase((cut.time-cut.released-(outer?.062:0))/.076);
      const spread=outer?.398+.166*cut.wide:-.282-.094*cut.wide;
      const ahead=outer?-.036+.156*cut.wide:.231-.275*cut.wide;
      const mark=new V3(cut.x+cut.side*hsc*spread,.05*hsc,cut.z+fz*hsc*ahead);
      if(outer && cut.from && !cut.fixed)foot.copy(cut.from);
      foot.lerp(mark,cutWeight);
      if(!cut.released)foot.y+=hsc*(outer?.103:.054)*Math.sin(Math.PI*cutWeight);
      const angle=(sg>0?0:Math.PI)-sg*cut.side*(outer?.82:-.18);
      toe+=cutWeight*Math.atan2(Math.sin(angle-toe),Math.cos(angle-toe));
      // Carry the measured landing into the next walking cycle when idle.
      if(!gait && R.gait)R.gait.feet[i]={point:foot.clone(),toe};
    }
    // Carry the last running stride into takeoff instead of resetting both
    // feet to a standing stance on the first frame of the jump.
    if(jumping && planted && jt<flight+.15 && planted.distanceTo(foot)<1.3*hsc){
      const travel=6.8*hsc*motionDt;
      const distance=planted.distanceTo(foot);
      if(distance>travel)foot.lerpVectors(planted,foot,travel/distance);
    }
    R.plants[i]=foot.clone();
    const ahead=new V3(-Math.sin(toe),0,-Math.cos(toe));
    // Solve from the heel cup in the tilted shoe's local frame. The sole
    // bounds are measured from the heel, forefoot and toe of shoe.glb.
    const stepping=gait?.feet[i],shoe=R.shoes[i],size=R.kW;
    const heelTurn=med&&!gait&&i===1?med.pivot:0;
    let roll=(((stepping?.roll||0)+.43*heelTurn)*(1-ankleWeight)+plantRoll*ankleWeight)*(1-brace);
    if(cut)roll=roll*(1-cutWeight)+(i===cut.outer?.41*cut.push*cutWeight:0);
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
    const thigh=.413*hsc,shin=.397*hsc;
    const along=THREE.MathUtils.clamp((length*length+thigh*thigh-shin*shin)/(2*length),.47*length,.55*length);
    // Avoid a hard knee lock at full extension.
    const squared=thigh*thigh-along*along;
    const flex=gait||jumping?Math.sqrt(.5*(squared+Math.hypot(squared,.008))):Math.sqrt(Math.max(0,squared));
    const knee=hip.clone().addScaledVector(axis,along).addScaledVector(bendDir,flex);
    if (R.body) { const n = Math.sign(la) * hand > 0 ? 'R' : 'L'; R.bj['hip' + n] = hip; R.bj['kne' + n] = knee; R.bj['ank' + n] = ankle; }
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
  resumeStride(R,cut||support);

  if (R.body) { const rf = R.bref, fw = R.bfw, refs = { f: rf.f, pR: rf.pR || rf.f, pL: rf.pL || rf.f };
    // 胴・首・脚はそれぞれのひねりの向きを使う
    const J=R.bj;
    if(R.body.medero){
      for(const side of ['R','L']){
        const sign=side==='R'?1:-1;
        const rotation=hand*twist*.85;
        const slide=med?(sign*hand>0?med.extend:med.coil):0;
        const x=hand*sign*(.061+.029*slide),z=-.068+.01*slide;
        J['scap'+side]=W(x*Math.cos(rotation)+z*Math.sin(rotation),
          z*Math.cos(rotation)-x*Math.sin(rotation),1.135);
      }
    }
    driveBody(R,J,refs,hsc);
    for (const [n, f] of [['hips', fw.hips], ['spine', fw.spine], ['chest', fw.chest], ['neck', fw.neck], ['thighR', fw.legs], ['thighL', fw.legs], ['shinR', fw.legs], ['shinL', fw.legs], ['clavR', fw.chest], ['clavL', fw.chest]]) driveBody1(R, n, J, f, hsc);
    if(R.body.medero)transportArms(R.body.bones,J);
  }
}
// Carry the arm's cross section from the collarbone to the wrist with minimum
// twist. The elbow pole controls the joint's position, not sleeve rotation.
function transportArms(bones,J){
  for(const n of ['R','L']){
    const collar=bones['clav'+n];
    const rotation=collar.b.quaternion.clone().multiply(collar.q0.clone().invert());
    for(const name of ['uarm'+n,'farm'+n]){
      const [base,tip]=BODY_REST.B[name];
      const from=BODY_REST.v(tip).sub(BODY_REST.v(base)).normalize().applyQuaternion(rotation);
      const to=J[tip].clone().sub(J[base]).normalize();
      rotation.premultiply(new THREE.Quaternion().setFromUnitVectors(from,to));
      const bone=bones[name];
      bone.b.quaternion.copy(rotation).multiply(bone.q0);
    }
  }
}
function driveBody1(R, n, J, f, hsc){ const [a, c] = BODY_REST.B[n], B = R.body.bones[n]; if (!B || !J[a] || !J[c]) return;
  frameM(_m1, new V3().subVectors(J[c], J[a]), f).multiply(B.inv0); _q.setFromRotationMatrix(_m1); B.b.quaternion.copy(_q).multiply(B.q0); }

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
function serveMotion(t){
  const contact={...POSES.sm.hit,cr:0,tw:.13,er:.89,eu:.76};
  const landing={...POSES.sm.mid,cr:.155,kr:.405,sl:.24,sr:-.56,bend:.49,l:[-.22,.22,1.16]};
  if(t<0){
    const start={...SERVE_DRIB,l:[...SERVE_DRIB.l],bend:SERVE_DRIB.bend-.15};
    start.l[2]+=.18;
    if(tossT<.46){
      const lift=timedPose(start,SERVE_TROPHY,tossT/.46,'toss');
      // 先にトス腕を上げ、ラケット側は遅れて引く。
      lift.l=lerp3(start.l,SERVE_TROPHY.l,serveEase(tossT/.41));
      lift.h=lerp3(start.h,SERVE_TROPHY.h,serveEase((tossT-.07)/.39));
      return lift;
    }
    // トス腕を残して沈み、脚の伸展に合わせてヘッドを背中側へ落とす。
    if(t<-.145){
      const load=timedPose(SERVE_TROPHY,SERVE_DROP,(t+.37)/.225,'drop');
      load.cr=SERVE_TROPHY.cr*(1-serveTrace(t,1));
      load.l=lerp3(SERVE_TROPHY.l,contact.l,serveTrace(t,2));
      return load;
    }
    const extend=timedPose(SERVE_DROP,contact,((t+.145)/.145)**1.32,'rise',true);
    extend.cr=SERVE_TROPHY.cr*(1-serveTrace(t,1));
    extend.l=lerp3(SERVE_TROPHY.l,contact.l,serveTrace(t,2));
    return extend;
  }
  if(t<.23){
    const swing=timedPose(contact,landing,1-(1-t/.23)**1.55,'land',true);
    swing.h=lerp3(contact.h,landing.h,serveEase(t/.215));
    swing.h[0]+=.24*Math.sin(Math.PI*t/.23);
    swing.cr=.015+.14*serveEase((t-.135)/.095);
    return swing;
  }
  if(t<.46)return timedPose(landing,SERVE_FINISH,(t-.23)/.23,'land');
  return timedPose(SERVE_FINISH,READY,(t-.46)/.43,'reset');
}
function serveClock(p){
  if(state==='serve'&&p===servingPlayer())return tossing?Math.min(0,tossT-tossTc):null;
  return p.serveSwing && !p.netPrep && p.shot==='sm' && p.st<.89?p.st:null;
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
  bs1: { back1: { tw:-1.21,h:[-.42,.04,1.15],l:[-.52,-.07,1.32],bsAxis:[-.36,.86,-.37],cr:.11,bend:.24 },
        back2: { tw:-1.29,h:[-.41,.06,.84],l:[-.57,-.16,.93],bsAxis:[-.48,.04,-.49],cr:.14,bend:.27 },
        hit:   { tw:-.78,h:[-.31,.57,.9],l:[-.49,-.29,.87],cr:.125,bend:.23 },
        mid:   { tw:-.26,h:[.39,.55,1.25],l:[-.61,-.36,.97],cr:.069,bend:.16,er:.92 },
        fol:   { tw:.04,h:[.65,.24,1.55],l:[-.69,-.36,1.13],cr:.04,bend:.11,wr:.68,wf:.17,er:.85 } },
  // 正面のバックボレー：体は正面のまま、ひじを横に張ってラケットを体の前（左寄り）に構え、前へ押し出す
  bvc: { back1: { tw:-.28,h:[.08,.41,1.08],l:[-.12,.45,1.25],cr:.15,eu:.21,setBV:.7 },
        back2: { tw:-.38,h:[.08,.41,1.12],l:[-.14,.44,1.31],cr:.16,eu:.22,setBV:1 },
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
  for (const k of ['tw', 'cr', 'sl', 'sr', 'kr', 'kl', 'bend', 'eu', 'yw', 'hy', 'hp', 'wr', 'wl', 'er', 'el', 'wf', 'setBV', 'finishBV']) o[k] = (A[k] || 0) + ((B[k] || 0) - (A[k] || 0)) * t;
  return o;
}
// 準備動作：構え → 高く引く(back1) → ラケットを落とす(back2)
function prepPose(p){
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
  if(p.prepType==='bs1')return timedPose(READY,P0.back1,Math.min(1,pr/.78),'turn');
  return pr < 0.65 ? timedPose(READY, P0.back1, Math.min(1, pr / 0.65 * 1.0), 'turn', true) : timedPose(P0.back1, P0.back2, (pr - 0.65) / 0.35, 'turn', true);
}
