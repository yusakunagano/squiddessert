// 観客：人体データから焼いた絵（models/crowd.js）を1人2枚の板で並べる。体の向き、ボールを追う顔、
// 拍手、立ち上がりはすべてシェーダーで動かすので、5千人でも軽い。crowdReact(強さ) で沸かせる。
const crowd={parts:[],clap:0,stand:0,wild:0,energy:0,uniforms:null,flashes:null};
function crowdImage(name){
  const image=new Image(),map=new THREE.Texture(image);
  image.onload=()=>{map.needsUpdate=true;crowd.ready=(crowd.ready||0)+1;};
  image.src='data:image/png;base64,'+CROWD[name];
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  return map;
}
function crowdMaterial(){
  const u=crowd.uniforms={body:{value:crowdImage('body')},head:{value:crowdImage('head')},
    time:{value:0},clap:{value:0},stand:{value:0},wild:{value:0},ball:{value:new V3()},
    light:{value:new THREE.Color(1,1,1)},shade:{value:.6},shadeY:{value:6},
    fogColor:{value:scene.fog.color},fogNear:{value:1},fogFar:{value:2}};
  const pose=CROWD.poses.map(p=>`vec3(${p.map(n=>n.toFixed(3)).join()})`);
  return new THREE.ShaderMaterial({uniforms:u,alphaToCoverage:true,side:THREE.DoubleSide,
    vertexShader:`
      attribute vec4 seat,seed;
      attribute vec3 top,skin,low,hair;
      uniform float time,clap,stand,wild;
      uniform vec3 ball;
      varying vec2 cell;varying float part,depth,high;
      varying vec3 tintR,tintG,tintB;
      // middle of the picture, then height and forward offset of the neck
      vec3 poseOf(float i){${pose.map((p,i)=>i<7?`if(i<${i}.5)return ${p};`:`return ${p};`).join('')}}
      void main(){
        part=position.z;
        vec3 at=seat.xyz;
        // Everyone reacts in their own time.
        float rise=clamp((stand-seed.x*.92)*5.,0.,1.);
        float clapping=step(seed.y*.94+.03,clap);
        float beat=step(.5,fract(time*(3.4+1.9*seed.z)+seed.w));
        float up=step(.5,rise);
        float pose=up>.5?(seed.z<wild*.42?7.:5.+beat*clapping)
          :clapping>.5?2.+beat:seed.z>.86?4.:step(.5,seed.z);
        vec3 p=poseOf(pose);
        at.y+=up>.5?-.34*(1.-rise)+(pose>6.5?.05*abs(sin(time*7.+seed.w*6.3)):0.):.5*rise;
        vec2 facing=vec2(sin(seat.w),cos(seat.w));
        vec2 eye=normalize(cameraPosition.xz-at.xz);
        vec2 side=vec2(eye.y,-eye.x);
        // idle shifting in the seat
        at.xz+=side*.012*sin(time*(.5+seed.x)+seed.w*40.);
        float row=pose,column,wide=${CROWD.wide.toFixed(3)};
        vec2 look=facing;
        if(part>.5){
          wide=${CROWD.headWide.toFixed(3)};
          vec2 to=normalize(ball.xz-at.xz+vec2(seed.z-.5,seed.w-.5)*2.5);
          float turn=clamp(atan(facing.x*to.y-facing.y*to.x,dot(facing,to)),-1.15,1.15)*(seed.x>.95?.1:.9);
          float c=cos(turn),s=sin(turn);
          look=vec2(facing.x*c-facing.y*s,facing.x*s+facing.y*c);
          at.xz+=facing*p.z;at.y+=p.y+${CROWD.headMid.toFixed(3)}+.008*sin(time*9.+seed.w*6.)*clapping;
        }else at.y+=p.x;
        // Choose the picture nearest to the direction we see this person from.
        float yaw=atan(look.x*eye.y-look.y*eye.x,dot(look,eye));
        float step_=part>.5?25.:30.,most=part>.5?4.:3.;
        float view=min(most,floor(abs(yaw)*57.29578/step_+.5));
        float flip=yaw<0.?-1.:1.;
        vec2 corner=vec2(position.x*flip,position.y);
        if(part>.5)cell=(vec2(floor(seed.w*7.999),7.-view)+.5+corner*.985)/8.;
        else cell=(vec2(view+4.*step(.52,fract(seed.w*7.999)),7.-row)+.5+corner*.985)/8.;
        at.xz+=side*position.x*wide+eye*(part*.02+(seed.y-.5)*.05);
        at.y+=position.y*wide;
        high=seat.y;tintR=top;tintG=skin;tintB=low;
        if(part>.5){tintR=mix(vec3(.80,.72,.55),top,step(.5,seed.y));tintB=hair;}
        vec4 view4=viewMatrix*vec4(at,1.);
        depth=-view4.z;gl_Position=projectionMatrix*view4;
      }`,
    fragmentShader:`
      uniform sampler2D body,head;uniform vec3 light,fogColor;uniform float shade,shadeY,fogNear,fogFar;
      varying vec2 cell;varying float part,depth,high;
      varying vec3 tintR,tintG,tintB;
      void main(){
        vec4 t=part>.5?texture2D(head,cell):texture2D(body,cell);
        float cover=(t.a-.42)/max(fwidth(t.a),.0001)+.5;
        if(cover<.02)discard;
        vec3 k=pow(t.rgb/max(t.a,.05),vec3(2.2));
        vec3 c=(k.r*tintR+k.g*tintG+k.b*tintB)*light*mix(1.,shade,smoothstep(shadeY-.5,shadeY+.5,high));
        c*=.92;
        c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
        c=pow(mix(vec3(dot(c,vec3(.25,.65,.1))),c,.88),vec3(1./2.2));
        gl_FragColor=vec4(mix(c,fogColor,smoothstep(fogNear,fogFar,depth)),clamp(cover,0.,1.));
      }`,extensions:{derivatives:true}});
}
const CROWD_WEAR=['#f6f6f4','#ffffff','#ece8df','#dfe5ec','#f3f1ea','#1f2227','#2b303a','#23304d','#3b4a66','#4f78b4','#8fb0d2','#b9c3cc','#8b8f94','#c9b897','#e3d6b8','#a8433f','#d7b24a','#5d7a5c','#c98d96','#7a5c86','#e9a27a','#7fb2a8'];
const CROWD_SKIN=['#f0c6a0','#e2ab80','#d29a6e','#b87c52','#8d5a38','#5f3b26','#f3cfae'];
const CROWD_LOW=['#23283a','#1d1f24','#3a4760','#c9bda2','#6d6a63','#e6e3dc','#4a5a78'];
const CROWD_HAIR=['#1a1412','#251a14','#3a2618','#6b4526','#a87c48','#8d8a86','#cfccc6','#120f10'];
// seats: [x, y of the seat, z, angle]. One draw per stand, so stands out of view cost nothing.
function buildCrowd(stands){
  const material=crowdMaterial(),quad=[],index=[];
  for(const part of [0,1]){
    for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]])quad.push(x,y,part);
    index.push(...[0,1,2,0,2,3].map(i=>i+part*4));
  }
  const colour=new THREE.Color(),pick=(list,to)=>{colour.set(list[Math.random()*list.length|0]).convertGammaToLinear(2.2);
    const grey=colour.r*.25+colour.g*.65+colour.b*.1,k=.62+Math.random()*.2; // cloth that has been worn and washed
    for(const v of [colour.r,colour.g,colour.b])to.push(255*(grey+(v-grey)*k)*(.8+.2*k));};
  for(const seats of stands){
    if(!seats.length)continue;
    const geo=new THREE.InstancedBufferGeometry(),box=new THREE.Box3();
    const seat=[],seed=[],tint={top:[],skin:[],low:[],hair:[]};
    for(const [x,y,z,a] of seats){
      seat.push(x,y,z,a);box.expandByPoint(new V3(x,y,z));
      for(let i=0;i<4;i++)seed.push(Math.random());
      pick(CROWD_WEAR,tint.top);pick(CROWD_SKIN,tint.skin);pick(CROWD_LOW,tint.low);pick(CROWD_HAIR,tint.hair);
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(quad,3));geo.setIndex(index);
    geo.setAttribute('seat',new THREE.InstancedBufferAttribute(new Float32Array(seat),4));
    geo.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seed),4));
    for(const name in tint)geo.setAttribute(name,new THREE.InstancedBufferAttribute(new Uint8Array(tint[name]),3,true));
    geo.instanceCount=seats.length;
    geo.boundingSphere=box.expandByScalar(1).getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geo,material);scene.add(mesh);crowd.parts.push(mesh);
  }
  // Phone flashes that go off around the stands at the big moments.
  const all=stands.flat(),spots=[],when=[];
  for(let i=0;i<70;i++){const [x,y,z]=all[Math.random()*all.length|0];spots.push(x*.985,y+.75,z*.985);when.push(Math.random());}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(spots,3));geo.setAttribute('when',new THREE.Float32BufferAttribute(when,1));
  const flash=new THREE.ShaderMaterial({uniforms:{time:{value:0},power:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float when;uniform float time,power;varying float lit;
      void main(){float t=fract(time*(.32+.3*when)+when*7.);lit=power*exp(-t*26.);
      vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=lit<.02?0.:projectionMatrix[1][1]*620./-p.z*(.5+.5*lit);}`,
    fragmentShader:`varying float lit;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;
      float star=.06/(abs(p.x)+.07)+.06/(abs(p.y)+.07);gl_FragColor=vec4(vec3(.86,.93,1.)*lit*(1.-r)*(exp(-r*9.)*2.2+star*.55),1.);}`});
  crowd.flashes=new THREE.Points(geo,flash);crowd.flashes.frustumCulled=false;scene.add(crowd.flashes);
}
// power 0..1: polite applause up to a standing ovation
function crowdReact(power,time=gtime){
  crowd.from=time;crowd.power=Math.max(.15,Math.min(1,power));crowd.length=1.8+2.6*crowd.power;
}
// Follow the ball, applaud and settle. Called once a frame.
function crowdCheer(){
  const u=crowd.uniforms;if(!u)return;
  const dt=Math.min(.05,frameDt),mood=MOODS[surf];
  u.time.value=(u.time.value+dt)%1000;
  const t=crowd.from===undefined?99:gtime-crowd.from,k=crowd.power||0;
  const swell=t<0||t>crowd.length?0:THREE.MathUtils.smoothstep(t,0,.45)*(1-THREE.MathUtils.smoothstep(t,crowd.length*.55,crowd.length));
  crowd.energy=swell*k;
  const ease=(key,goal,rate)=>{crowd[key]+=(goal-crowd[key])*(1-Math.exp(-dt*rate));u[key].value=crowd[key];};
  ease('clap',swell*(.42+.56*k),6);
  ease('stand',swell*Math.max(0,k-.45)*1.75,3.2);
  ease('wild',swell*Math.max(0,k-.55)*2,4);
  if(ball&&state!=='menu')u.ball.value.lerp(tmpCrowd.set(ball.x,0,ball.y),1-Math.exp(-dt*9));
  const [colour,power,shade,line]=mood.crowd;
  u.light.value.set(colour).convertGammaToLinear(2.2).multiplyScalar(power);
  u.shade.value=shade;u.shadeY.value=line;
  u.fogColor.value.copy(scene.fog.color);u.fogNear.value=scene.fog.near;u.fogFar.value=scene.fog.far;
  const f=crowd.flashes.material.uniforms;
  f.time.value=u.time.value;
  const moment=state==='serve'?.5:0;
  crowd.spark=(crowd.spark||0)+((Math.max(moment,Math.min(1,swell*k*1.6)))*(mood.flash||0)-(crowd.spark||0))*(1-Math.exp(-dt*3));
  f.power.value=crowd.spark;crowd.flashes.visible=crowd.spark>.02;
}
const tmpCrowd=new V3();
