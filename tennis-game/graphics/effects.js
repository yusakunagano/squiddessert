// 臨場感の演出：ボールが弾む瞬間（つぶれ・土ぼこり・ボール跡・ラインの粉）、速い球の残像、
// 滑って止まる足元、テレビカメラのわずかな揺れ。見た目だけで、試合の計算には関わらない。
const ballFx=(()=>{
  const now=new V3(),was=new V3(),speed=new V3(),old=new V3(),land=new V3();
  const stretch=new THREE.Matrix4(),dir=new V3(),toCam=new V3(),side=new V3();
  let seen=null,squash=0,fresh=true,struck=0;const blow=new V3();
  // --- streak behind a fast ball
  const HISTORY=9,path=Array.from({length:HISTORY},()=>new V3()),age=new Float32Array(HISTORY).fill(9);
  const geo=new THREE.BufferGeometry(),pos=new Float32Array(HISTORY*6),col=new Float32Array(HISTORY*8),ids=[];
  for(let i=0;i<HISTORY-1;i++)ids.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  geo.setIndex(ids);geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(col,4));
  const streak=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  streak.frustumCulled=false;streak.visible=false;scene.add(streak);
  // --- soft puffs
  const cloud=(()=>{
    const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
    for(let i=0;i<26;i++){
      const a=i*2.4,d=17*Math.sqrt(i/26),x=32+Math.cos(a)*d,y=32+Math.sin(a)*d,r=8+(i*7%9);
      const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'rgba(255,255,255,.2)');q.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=q;g.fillRect(0,0,64,64);
    }
    return new THREE.CanvasTexture(c);
  })();
  const puffs=Array.from({length:14},()=>{
    const m=new THREE.Sprite(new THREE.SpriteMaterial({map:cloud,transparent:true,depthWrite:false,opacity:0}));
    m.visible=false;scene.add(m);return {m,t:9,life:1,size:1,rise:0,v:new V3(),power:0};
  });
  // --- the instant of a hard hit: a flash off the strings, a ring of shaken air, felt dust
  const glare=(()=>{
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
    const q=g.createRadialGradient(64,64,0,64,64,62);
    for(const [t,a] of [[0,1],[.12,.75],[.32,.24],[.65,.05],[1,0]])q.addColorStop(t,`rgba(255,252,232,${a})`);
    g.fillStyle=q;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);
  })(),halo=(()=>{
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
    const q=g.createRadialGradient(64,64,34,64,64,62);
    for(const [t,a] of [[0,0],[.55,.12],[.8,.75],[.9,.25],[1,0]])q.addColorStop(t,`rgba(255,255,255,${a})`);
    g.fillStyle=q;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);
  })();
  const burst=[glare,halo].map(map=>{
    const m=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,opacity:0,blending:THREE.AdditiveBlending}));
    m.visible=false;scene.add(m);return m;
  });
  let bang={t:9,power:0};
  let nextPuff=0;
  function puff(x,y,z,{colour,size=.3,life=.6,power=.4,vx=0,vz=0,rise=.35}){
    const p=puffs[nextPuff++%puffs.length];
    Object.assign(p,{t:0,life,size,power,rise});p.v.set(vx,0,vz);p.m.position.set(x,y,z);
    p.m.material.color.set(colour);p.m.material.rotation=nextPuff*1.7;p.m.visible=true;
  }
  // --- ball marks left in the clay
  const markMap=(()=>{
    const c=document.createElement('canvas');c.width=48;c.height=96;const g=c.getContext('2d');
    for(let i=0;i<420;i++){
      const a=i*2.4,r=Math.sqrt(i/420),x=24+Math.cos(a)*r*21,y=48+Math.sin(a)*r*44;
      const rim=r>.72;g.globalAlpha=(rim?.5:.42)*(1.05-r*.55);g.fillStyle=rim?'#ffd9b4':'#5e2413';
      g.fillRect(x-1.5,y-2,3,4+(i%4));
    }
    return new THREE.CanvasTexture(c);
  })();
  const marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:markMap,transparent:true,opacity:.8,depthWrite:false}),48);
  marks.count=0;marks.frustumCulled=false;scene.add(marks);
  const stamp=new THREE.Object3D();let nextMark=0;
  function mark(x,z,vx,vz,down){
    if(!marks.count)nextMark=0;
    const flat=Math.hypot(vx,vz)/Math.max(2,down);
    stamp.rotation.set(-Math.PI/2,Math.atan2(vx,vz),0,'YXZ');
    stamp.scale.set(.105,.12+.045*Math.min(4,flat),1);stamp.position.set(x,.034,z);
    stamp.updateMatrix();marks.setMatrixAt(nextMark,stamp.matrix);marks.instanceMatrix.needsUpdate=true;
    nextMark=(nextMark+1)%48;marks.count=Math.min(48,marks.count+1);
  }
  const onLine=(x,z)=>{
    const ax=Math.abs(x),az=Math.abs(z),near=(a,b)=>Math.abs(a-b)<.075;
    return az<HL+.08&&(near(ax,SW)||near(ax,DW))||ax<DW+.05&&near(az,HL)||ax<SW&&near(az,SL)||az<SL&&ax<.075;
  };
  function touchdown(x,z,v){
    const down=-v.y,flat=Math.hypot(v.x,v.z),hard=Math.min(1,Math.hypot(down,flat*.5)/14);
    squash=Math.min(1,down/8);
    if(down<1.6)return;
    const way={vx:v.x*.05,vz:v.z*.05};
    if(surf==='clay'){
      mark(x,z,v.x,v.z,down);
      puff(x,.07,z,{colour:'#f0b993',size:.22+.36*hard,life:.55+.4*hard,power:.72*hard,...way});
      claySpray.emit(land.set(x,0,z),v.x,v.z,.35+.6*hard);
    }else puff(x,.05,z,{colour:surf==='grass'?'#dfe6c4':'#dfe8f4',size:.14+.16*hard,life:.3,power:.2*hard,...way,rise:.2});
    if(onLine(x,z))puff(x,.06,z,{colour:'#ffffff',size:.2+.3*hard,life:.7,power:(surf==='hard'?.3:.75)*hard,...way,rise:.45});
    if(net.role==='guest'&&online)playBounce(Math.hypot(down,flat*.4),{x,y:z});
  }
  return {
    puff,
    // power 0..1. Soft shots only flatten the ball.
    impact(at,power,vx=0,vz=0){
      struck=1;blow.set(vx,0,vz);
      if(power<.45)return;
      bang={t:0,power};for(const m of burst)m.position.copy(at);
      puff(at.x,at.y,at.z,{colour:'#f1ffb8',size:.22+.2*power,life:.32,power:.30*power,vx:vx*.02,vz:vz*.02,rise:.1});
    },
    clear(){marks.count=0;fresh=true;},
    tick(dt){
      if(marks.count&&surf!=='clay')marks.count=0;
      for(const p of puffs){
        if(p.t>=p.life){p.m.visible=false;continue;}
        p.t+=dt;const u=Math.min(1,p.t/p.life);
        p.m.position.addScaledVector(p.v,dt*(1-u));p.m.position.y+=p.rise*dt*(1-u);
        p.m.scale.setScalar(p.size*(.45+1.25*Math.sqrt(u)));p.m.material.opacity=p.power*(1-u)*(1-u)*Math.min(1,u*9);
      }
      const slowed=replay&&replay.wait<=0?replay.motionScale||1:1;
      if(bang.t<.3){
        bang.t+=dt*slowed;const u=bang.t,k=bang.power;
        burst[0].visible=u<.075;burst[0].scale.setScalar((.30+.36*k)*(1+u*4));burst[0].material.opacity=.6*k*Math.max(0,1-u/.075);
        burst[1].visible=u<.17;burst[1].scale.setScalar((.25+.95*k*Math.sqrt(Math.min(1,u/.17))));burst[1].material.opacity=.32*k*Math.max(0,1-u/.17);
      }
      if(!ball){streak.visible=false;return;}
      const slow=replay&&replay.wait<=0?replay.motionScale||1:1,step=Math.max(.001,dt*slow);
      now.copy(ballMesh.position);
      const jump=now.distanceTo(was);
      if(seen!==ball||jump>2.5||fresh){seen=ball;fresh=false;was.copy(now);speed.set(0,0,0);age.fill(9);path.forEach(p=>p.copy(now));squash=0;}
      old.copy(speed);speed.subVectors(now,was).divideScalar(step);
      // The ball was falling and has turned: it met the ground between the two frames.
      if(old.y<-1.2&&speed.y>old.y*.55&&now.y<.75&&state!=='serve'){
        const t=Math.max(0,Math.min(step,(was.y-.055)/-old.y));
        touchdown(was.x+old.x*t,was.z+old.z*t,old);
      }
      was.copy(now);
      squash=Math.max(0,squash-step/.05);
      struck=Math.max(0,struck-step/.045);
      // Flatten against the court, and stretch a little along a fast flight.
      ballMesh.updateMatrix();
      const pace=speed.length();
      if(squash>.02&&now.y<.4){
        const q=squash*.42,m=ballMesh.matrix.elements,at=[m[12],m[13],m[14]];
        ballMesh.matrix.premultiply(stretch.makeScale(1+q*.45,1-q,1+q*.45));
        ballMesh.matrix.setPosition(at[0],at[1]-.05*q,at[2]);
      }
      // On the strings the ball is pressed almost flat along the shot.
      if(struck>.02&&blow.lengthSq()>1){
        const m=ballMesh.matrix.elements,at=[m[12],m[13],m[14]],l=blow.length(),x=blow.x/l,z=blow.z/l,q=-.44*struck,w=.16*struck;
        stretch.set(1+w+(q-w)*x*x,0,(q-w)*x*z,0, 0,1+w,0,0, (q-w)*x*z,0,1+w+(q-w)*z*z,0, 0,0,0,1);
        ballMesh.matrix.premultiply(stretch);ballMesh.matrix.setPosition(at[0],at[1],at[2]);
      }
      // Streak: only for as long as a camera shutter would smear it.
      for(let i=HISTORY-1;i>0;i--){path[i].copy(path[i-1]);age[i]=age[i-1]+step;}
      path[0].copy(now);age[0]=0;
      streak.visible=pace>15&&!VIEWER&&state==='rally';
      if(streak.visible){
        const heavy=Math.min(1,Math.max(0,(pace-24)/14)),shutter=.045+.022*heavy,wide=(.034+.012*heavy)*Math.min(1,(pace-15)/9+.35),tint=surf==='hard'?[.95,1,.62]:[.96,1,.66];
        for(let i=0;i<HISTORY;i++){
          const p=path[i],q=path[Math.min(HISTORY-1,i+1)],r=path[Math.max(0,i-1)];
          dir.subVectors(r,q);toCam.subVectors(camera.position,p);side.crossVectors(dir,toCam);
          const l=side.length();side.multiplyScalar(l>1e-6?1/l:0);
          const u=Math.min(1,age[i]/shutter),w=wide*(1-u*.75),k=i*6;
          pos[k]=p.x+side.x*w;pos[k+1]=p.y+side.y*w;pos[k+2]=p.z+side.z*w;
          pos[k+3]=p.x-side.x*w;pos[k+4]=p.y-side.y*w;pos[k+5]=p.z-side.z*w;
          const a=(age[i]>5?0:(.42+.2*heavy)*(1-u))*Math.min(1,(pace-15)/8);
          for(const o of [i*8,i*8+4]){col[o]=tint[0];col[o+1]=tint[1];col[o+2]=tint[2];col[o+3]=a;}
        }
        geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;
      }
    }
  };
})();
ballMesh.matrixAutoUpdate=false;

// 急ブレーキ：シューズの音と土ぼこり。汗はスタミナに合わせて増える。
function playerEffects(R,dt){
  const p=R.p,vx=p.vxs||0,vy=p.vys||0,f=R.fx??={vx,vy,wait:0};
  const pace=Math.hypot(f.vx,f.vy),brake=pace>.1?((f.vx-vx)*f.vx+(f.vy-vy)*f.vy)/pace/Math.max(.004,dt):0;
  f.brake=(f.brake||0)+(brake-(f.brake||0))*(1-Math.exp(-dt*30));f.wait-=dt;
  if(!replay&&state!=='menu'&&f.wait<0&&f.brake>8&&pace>1.7){
    f.wait=.42;const v=Math.min(1,pace/4.5);
    playSkid(v*(p===human?1:.6),p);
    if(surf==='clay')ballFx.puff(p.x+f.vx*.09,.08,p.y+f.vy*.09,{colour:'#dd9a72',size:.35+.3*v,life:.8,power:.34*v,vx:f.vx*.22,vz:f.vy*.22,rise:.22});
  }
  f.vx=vx;f.vy=vy;
  hitEffects(R,f);braceEffects(R,f,dt);
  if(R.sweat){const goal=.25+.75*(1-(p.stam??1));R.sweat.value+=(goal-R.sweat.value)*Math.min(1,dt*.5);}
}

// 1球の重さ 0〜1：球の速さと、強打・スマッシュ・踏ん張り・サーブで決まる。
function hitWeight(p){
  const pace=ball?Math.hypot(ball.vx||0,ball.vy||0):0,tag=p.tag;
  return Math.min(1,Math.max((pace-15)/27,p.shot==='sm'?(p.serveSwing?.62:1):0,p.shot==='jk'||p.shot==='bjk'?.85:0,tag==='強打！'?.95:0,tag==='踏ん張り！'?.72:0));
}
// ラケットに当たった瞬間：光、空気の輪、ボールのつぶれ、カメラの衝撃。
function hitEffects(R,f){
  const p=R.p,st=p.st??9,was=f.st??9;f.st=st;
  if(!(st<.09&&(was>.12||was<0)&&st>=0)||state==='menu'||!p.hitPt||/^reach/.test(p.shot||'')||p.tag==='フレーム')return;
  const k=hitWeight(p),s=-sideSign(p.team),v=replay||!ball?[0,s*20]:[ball.vx||0,ball.vy||s*20];
  if(VIEWER){v[0]=0;v[1]=s*26;}
  ballFx.impact(p.hitPt,k,v[0],v[1]);
  if(VIEWER)return;
  const near=p===human?1:p.team===human?.team?.6:.34;
  cameraFx.kick=Math.max(cameraFx.kick,k*near);
  if(p===human&&!replay)cameraFx.punch=Math.max(cameraFx.punch,Math.max(0,k-.35)/.65);
  if(!replay&&!online&&k>.7&&(p===human||p.shot==='sm'&&!p.serveSwing))cameraFx.freeze=.05+.03*k;
}
// 端で踏ん張る足元：踏み込みの音、滑る跡と砂ぼこり。
function braceEffects(R,f,dt){
  const p=R.p,g=R.gait,c=g?.cut,foot=c&&g.feet[c.i];
  if(foot?.landed&&(c.brace||c.s>3)){
    const k=foot.stomp||.5,q=foot.point;
    if(!replay){playStomp(k*(p===human?1:.6),p);if(c.brace)playSkid(.35+.3*k,p);}
    if(p===human&&c.brace&&!VIEWER)cameraFx.kick=Math.max(cameraFx.kick,.30*k);
    const dust=surf==='clay'?'#dd9a72':surf==='grass'?'#c9cfa0':'#d5dfee',power=surf==='clay'?.62:surf==='grass'?.26:.16;
    for(const n of [-1,1])ballFx.puff(q.x+c.ux*.08,.07,q.z+n*.07,{colour:dust,size:.3+.34*k,life:.75,power:power*k,vx:c.ux*(.9+.8*k),vz:n*.35,rise:.3});
  }
  if(foot?.slide&&surf==='clay'){
    f.trail=(f.trail||0)-dt;
    if(f.trail<0){f.trail=.028;const s=R.shoes[c.i];leaveClayMark(s.position,foot.toe,.55);
      ballFx.puff(foot.point.x+c.ux*.12,.06,foot.point.z,{colour:'#dd9a72',size:.34,life:.6,power:.34,vx:c.ux*1.1,vz:0,rise:.24});}
  }
}
// カメラマンが持つカメラの、ごくわずかな揺れ。強打の瞬間だけ少し強くなる。
// kick＝衝撃の揺れ、punch＝強打での寄り、dig＝端で踏ん張る選手への寄り、freeze＝打点の一瞬のため。
const cameraFx={t:0,kick:0,punch:0,dig:0,freeze:0};
// 強打の当たった瞬間だけ、ほんの一瞬（0.05〜0.08秒）時間をためる。オンラインでは使わない。
function impactTime(dt){
  if(!(cameraFx.freeze>0)||online||replay)return dt;
  const held=Math.min(dt,cameraFx.freeze);cameraFx.freeze-=held;
  return dt-held*.72;
}
function cameraLife(dt){
  if(VIEWER||state==='menu')return;
  const c=cameraFx;c.t+=dt;c.kick*=Math.exp(-dt*9);c.punch*=Math.exp(-dt*5.5);
  const digging=human&&!replay?braceForm(human):0;
  c.dig+=(digging-c.dig)*(1-Math.exp(-dt*(digging>c.dig?7:3)));
  if(!replay){
    // Lean in on the player for a braced or heavy hit, then ease back out.
    const near=.045*c.punch+.055*c.dig,fov=camBase.fov*(1-near);
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.position.y-=.30*c.dig+.10*c.punch;
  }
  const t=c.t,k=c.kick,sway=replay?1.6:1;
  camera.position.x+=sway*.012*(Math.sin(t*.83)+.5*Math.sin(t*1.91+1));
  camera.position.y+=sway*.009*(Math.sin(t*1.07+2)+.5*Math.sin(t*2.3))-.045*k;
  camera.rotateX(.0011*sway*Math.sin(t*.71+1)-.0072*k*Math.cos(t*47));
  camera.rotateZ(.0009*sway*Math.sin(t*.53)+.0044*k*Math.sin(t*39));
}
