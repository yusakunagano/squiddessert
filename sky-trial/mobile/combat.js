// Bounded transient lighting, blast refraction and projected combat cues.
// Rendering only: all timing and positions come from the flight simulation.
Flight.Combat=class {
 constructor(high){
  this.high=high;
  this.lights=new Float32Array(12);
  this.wave=new Float32Array(4);
  this.sun=new Float32Array(3);
  this.vp=glMatrix.mat4.create();
  this.ndc=new Float32Array(3);
  this.flashes=Array.from({length:high?3:1},()=>({pos:new Flight.Vector3()}));
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.damage=document.getElementById('damageEdge');
  this.warning=document.getElementById('inbound');
  this.pips=document.getElementById('phases');
  this.echo=document.getElementById('echo');
  this.marks=Array.from({length:4},()=>{
   const node=document.createElement('div');node.className='confirm';node.hidden=true;
   document.body.append(node);return {node,pos:new Flight.Vector3()}
  });
  this.reset()
 }
 reset(){
  for(const f of this.flashes)f.left=0;
  for(const m of this.marks){m.left=0;m.node.hidden=true}
  this.warning.hidden=true;this.damage.style.opacity='0';
  this.lights.fill(0);this.wave.fill(0);
  this.hurt=this.cool=this.cursor=this.time=this.transmission=0;this.previous=null;
  this.blast=null
 }
 pulse(pos,radius,life=.24,cold=false,vz=0){
  // Keep the strongest flashes during salvos, coalescing overlapping hits.
  let best=this.flashes[0],weight=Infinity;
  for(const f of this.flashes){
   const w=f.left>0?f.radius*f.left/f.life:0;
   if(w>0&&f.pos.distanceTo(pos)<Math.min(radius,f.radius)*.22){best=f;weight=w;break}
   if(w<weight){best=f;weight=w}
  }
  if(weight>radius)return;
  best.pos.copy(pos);Object.assign(best,{radius,left:life,life,cold,vz})
 }
 burst(pos,size,vz=0){
  this.pulse(pos,Math.min(175,14+size*9),.32+Math.min(size,9)*.026,false,vz);
  if(!this.high||this.reduced||size<1.25)return;
  if(this.blast&&this.blast.size*(1-this.blast.t)>.95*size)return;
  this.blast={pos:pos.clone(),size,vz,t:0}
 }
 hit(pos,kill=false,cold=false){
  if(!kill&&this.cool>0)return;
  this.cool=.072;
  const m=this.marks[this.cursor++%this.marks.length];
  m.pos.copy(pos);m.left=m.life=kill?.39:.2;
  m.node.className='confirm'+(kill?' kill':cold?' ion':'')
 }
 tick(dt){
  this.time+=dt;this.cool-=dt;
  this.hurt=Math.max(0,this.hurt-dt*2.4);
  this.damage.style.opacity=String(this.hurt*this.hurt);
  for(const m of this.marks)if(m.left>0){
   m.left-=dt;if(m.left<=0)m.node.hidden=true
  }
  for(const f of this.flashes)if(f.left>0){
   f.left-=dt;f.pos.z+=dt*f.vz
  }
  const b=this.blast;
  if(b){b.pos.z+=dt*b.vz;b.t+=dt/(.39+Math.min(.26,b.size*.014));if(b.t>=1)this.blast=null}
 }
 // Called after camera.updateView so cues follow the same bank and FOV as the jet.
 project(camera,light){
  const {vec3,mat4}=glMatrix,point=this.ndc;
  mat4.multiply(this.vp,camera.projection,camera.view);
  this.lights.fill(0);
  for(let i=0;i<this.flashes.length;i++){
   const f=this.flashes[i];if(f.left<=0)continue;
   this.lights.set(f.pos,i*4);
   this.lights[i*4+3]=(f.cold?-1:1)*f.radius*Math.sqrt(f.left/f.life)
  }
  this.wave[3]=0;
  if(this.blast){
   const b=this.blast;
   vec3.transformMat4(point,b.pos,camera.view);
   const depth=-point[2];
   if(depth>5){
    vec3.transformMat4(point,point,camera.projection);
    const r=(.15+Math.sqrt(b.t))*Math.min(155,7*b.size)*camera.projection[5]/depth;
    this.wave.set([.5+.5*point[0],.5+.5*point[1],.5*r,(1-b.t)**2])
   }
  }
  vec3.scaleAndAdd(point,camera.position,light,600);
  vec3.transformMat4(point,point,this.vp);
  this.sun.set([.5+.5*point[0],.5+.5*point[1],this.daylight||0]);
  const w=innerWidth,h=innerHeight;
  for(const m of this.marks)if(m.left>0){
   vec3.transformMat4(point,m.pos,this.vp);
   m.node.hidden=point[2]>1||point[2]<-1||Math.abs(point[0])>1||Math.abs(point[1])>1;
   const t=m.left/m.life;
   m.node.style.opacity=String(Math.min(1,t*2));
   m.node.style.transform='translate('+(.5*w*(1+point[0]))+'px,'+(.5*h*(1-point[1]))+'px) rotate(45deg) scale('+(this.reduced?1:.74+.55*t)+')'
  }
  const threat=this.threat;
  if(!threat){this.warning.hidden=true;return}
  vec3.transformMat4(point,threat.m.position,this.vp);
  const x=.5*w*(1+point[0]),y=.5*h*(1-point[1]);
  const dx=Math.max(44,Math.min(w-44,x)),dy=Math.max(h<460?76:136,Math.min(h-110,y));
  this.warning.hidden=false;
  this.warning.style.transform='translate('+dx+'px,'+dy+'px)';
  this.warning.classList.toggle('urgent',this.range<105);
  this.warning.classList.toggle('off',dx!==x||dy!==y);
  this.warning.style.setProperty('--dir',Math.atan2(y-dy,x-dx)+'rad');
  this.warning.firstElementChild.textContent=Math.ceil(this.range)+' m'
 }
 status(boss,missiles,p,active,zone,dt){
  this.daylight=([0,2,3,4,5,6,14].includes(zone)||zone<0)?1:0;
  this.transmission=this.high?(zone===13?-1:[7,8,9,15].includes(zone)?0:1):0;
  this.range=Infinity;this.threat=null;
  if(!active){
   for(const m of this.marks){m.node.hidden=true;m.left=0}
   return
  }
  for(const m of missiles){
   const d=m.m.position.distanceTo(p);
   if(d<this.range&&m.m.position.z<p.z){this.range=d;this.threat=m}
  }
  if(!boss){this.previous=null;return}
  const ratio=Math.max(0,boss.php/boss.pmax);
  if(this.previous!==boss||this.area!==boss.area){
   this.previous=boss;this.area=boss.area;this.lag=1;
   this.pips.replaceChildren();
   if(boss.def.multi)boss.def.parts.forEach((_,i)=>{
    const bar=document.createElement('span');
    bar.className=i<boss.area?'lost':i===boss.area?'active':'';
    this.pips.append(bar)
   })
  }
  this.lag=Math.max(ratio,this.lag-dt*.26);
  this.echo.style.width=(this.lag*100)+'%';
  this.pips.classList.toggle('broken',boss.dying>0);
  // bm is the existing heavy missile launch timer. No separate attack schedule.
  const arming=!boss.dying&&boss.bm>0&&boss.bm<1.15;
  document.getElementById('boss').classList.toggle('arming',arming)
 }
};
