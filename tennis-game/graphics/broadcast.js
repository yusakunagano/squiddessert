// 中継で見る会場：LEDの看板、試合時計、照明。dressVenue(kind) が会場ごとに切り替え、
// flashBoards(文字) が得点の演出、updateBroadcast() が毎フレームの動きを受け持つ。
const LED_LOOK={
  hard:{base:'#121e44',band:'#1f407f',ink:'#f4f8ff',mark:'#d1e451',power:0.86,kid:'#d0662e'},
  clay:{base:'#1a306a',band:'#27488c',ink:'#eef2ff',mark:'#f0f4ff',power:.8,kid:'#3e82aa'},
  grass:{base:'#0c3529',band:'#124636',ink:'#efe9d2',mark:'#e1c58a',power:.78,kid:'#4b3a7a'}
};
const LAMP_Z=17.25; // 屋根の内側のふち
const boards={kind:'hard',idle:{},side:{},calls:{},flash:0,at:0};
function drawTennisBall(g,x,y,r,fill,seam){
  g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();g.clip();
  g.strokeStyle=seam;g.lineWidth=r*.17;
  for(const s of [-1,1]){g.beginPath();g.arc(x+s*r*1.25,y,r*.86,0,Math.PI*2);g.stroke();}
  g.restore();
}
function boardTexture(paint){
  const c=document.createElement('canvas');c.width=2048;c.height=208;
  paint(c.getContext('2d'),2048,208);
  const map=new THREE.CanvasTexture(c);
  map.wrapS=THREE.RepeatWrapping;map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return map;
}
function idleBoard(kind){
  return boards.idle[kind]??=boardTexture((g,W,H)=>{
    const look=LED_LOOK[kind];
    g.fillStyle=look.base;g.fillRect(0,0,W,H);
    // 流れるような帯
    g.fillStyle=look.band;
    for(let i=0;i<4;i++){
      const x=i*512;g.beginPath();g.moveTo(x+300,0);g.bezierCurveTo(x+380,80,x+420,120,x+560,H);
      g.lineTo(x+500,H);g.bezierCurveTo(x+380,150,x+330,70,x+262,0);g.fill();
    }
    g.textBaseline='middle';g.textAlign='center';
    const word=(text,x,y,size,color=look.ink,style='italic 900')=>{g.fillStyle=color;g.font=`${style} ${size}px Arial,sans-serif`;g.fillText(text,x,y);};
    word('ACE OPEN',265,92,92);word('CENTRE COURT',265,168,30,look.mark,'bold');
    drawTennisBall(g,640,104,40,look.mark,look.base);
    word('TENNIS',905,104,96,look.ink,'900');
    word('ACE OPEN',1330,80,66);word('TOUR  2026',1330,150,38,look.mark,'bold');
    drawTennisBall(g,1600,104,40,look.mark,look.base);
    word('CENTRE',1835,72,60,look.ink,'900');word('COURT',1835,142,60,look.ink,'900');
  });
}
function callBoard(text){
  return boards.calls[text]??=boardTexture((g,W,H)=>{
    const ramp=g.createLinearGradient(0,0,W,0);
    for(let i=0;i<=4;i++)ramp.addColorStop(i/4,i%2?'#e4b43b':'#d45e28');
    g.fillStyle=ramp;g.fillRect(0,0,W,H);
    g.fillStyle='rgba(255,240,150,.35)';
    for(let i=0;i<32;i++){g.beginPath();g.moveTo(i*64,H);g.lineTo(i*64+30,H);g.lineTo(i*64+90,0);g.lineTo(i*64+60,0);g.fill();}
    g.textBaseline='middle';g.textAlign='center';g.font='italic 900 142px Arial,sans-serif';
    for(const x of [512,1536]){
      g.lineWidth=16;g.strokeStyle='#92320f';g.strokeText(text,x,110,820);
      g.fillStyle='#fffdf0';g.fillText(text,x,110,820);
      drawTennisBall(g,x-486,104,42,'#deee62','#fff');
    }
  });
}
const venueKit=(()=>{
  const venue=new THREE.Group(),group=venue;scene.add(group);
  const face=new THREE.MeshBasicMaterial({fog:false});
  const sideFace=new THREE.MeshBasicMaterial({fog:false});
  const casing=M('#0b1020',{roughness:.5});
  const END=HL+3.84,TOP=1.62;
  const glowMap=(()=>{
    const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d');
    const r=g.createRadialGradient(64,64,0,64,64,64);
    r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.1,'rgba(255,255,255,.62)');
    r.addColorStop(.35,'rgba(255,255,255,.13)');r.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);
  })();
  const spillMap=(()=>{
    const c=document.createElement('canvas');c.width=8;c.height=128;const g=c.getContext('2d');
    const r=g.createLinearGradient(0,0,0,128);r.addColorStop(0,'rgba(255,255,255,.55)');r.addColorStop(.3,'rgba(255,255,255,.16)');r.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=r;g.fillRect(0,0,8,128);return new THREE.CanvasTexture(c);
  })();
  const spill=new THREE.MeshBasicMaterial({map:spillMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:'#121d48',fog:false});
  const lights=new THREE.Group();group.add(lights);
  const ends=[];
  for(const end of [-1,1]){
    const group=new THREE.Group();ends.push(group);venue.add(group);
    const wall=new THREE.Mesh(new THREE.PlaneGeometry(16.2,TOP-.06),face);
    wall.position.set(0,.06+(TOP-.06)/2,end*END);if(end>0)wall.rotation.y=Math.PI;group.add(wall);
    const back=new THREE.Mesh(new THREE.BoxGeometry(16.4,TOP+.05,.14),casing);
    back.position.set(0,(TOP+.05)/2,end*(END+.08));group.add(back);
    const glow=new THREE.Mesh(new THREE.PlaneGeometry(16.2,2.6),spill);
    glow.rotation.x=-Math.PI/2;if(end>0)glow.rotation.z=Math.PI;
    glow.position.set(0,.045,end*(END-1.32));glow.renderOrder=2;group.add(glow);glow.userData.spill=true;
  }
  for(const side of [-1,1]){
    const low=new THREE.Mesh(new THREE.PlaneGeometry(31,.82),sideFace);
    low.position.set(side*7.8,.55,0);low.rotation.y=-side*Math.PI/2;group.add(low);
  }
  // 試合時計
  const face2d=document.createElement('canvas');face2d.width=256;face2d.height=144;
  const pen=face2d.getContext('2d'),clockMap=new THREE.CanvasTexture(face2d);
  const clockMat=new THREE.MeshBasicMaterial({map:clockMap,fog:false});
  for(const end of [-1,1]){
    const box=new THREE.Mesh(new THREE.BoxGeometry(1.2,.76,.34),casing);
    box.position.set(end*4.05*-1,.38,end*(END-.42));box.castShadow=true;
    const dial=new THREE.Mesh(new THREE.PlaneGeometry(1.12,.63),clockMat);
    dial.position.z=.175;if(end>0)box.rotation.y=Math.PI;box.add(dial);ends[end<0?0:1].add(box);
  }
  // 屋根のふちに並ぶ照明
  const lamps=[],lampGeo=new THREE.BoxGeometry(.52,.34,.12);
  const flare=new THREE.SpriteMaterial({map:glowMap,color:'#cfe0ff',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false});
  const tmp=new THREE.Object3D();
  for(const end of [-1,1])for(let b=-3;b<=3;b++){
    const x=b*5.2;
    for(let i=0;i<8;i++){
      tmp.position.set(x+(i%4-1.5)*.62,11.75+Math.floor(i/4)*.42,end*LAMP_Z);
      tmp.rotation.set(end*-.5,0,0);tmp.updateMatrix();lamps.push(tmp.matrix.clone());
    }
    const star=new THREE.Sprite(flare);star.position.set(x,11.95,end*(LAMP_Z-.4));star.scale.set(6.6,5,1);lights.add(star);
  }
  const lampMesh=new THREE.InstancedMesh(lampGeo,new THREE.MeshBasicMaterial({color:'#fffdf4',fog:false}),lamps.length);
  lamps.forEach((m,i)=>lampMesh.setMatrixAt(i,m));lampMesh.frustumCulled=false;lights.add(lampMesh);
  return {END,ends,face,sideFace,spill,lights,flare,pen,clockMap,clock:''};
})();
function dressVenue(kind){
  const look=LED_LOOK[kind],kit=venueKit;
  boards.kind=kind;boards.flash=0;boards.start=gtime;
  kit.face.map=idleBoard(kind);kit.face.color.setScalar(look.power);kit.face.needsUpdate=true;
  kit.sideFace.map=boards.side[kind]??=(()=>{
    const map=kit.face.map.clone();map.needsUpdate=true;map.repeat.set(1,.5);map.offset.set(0,.22);return map;
  })();
  kit.sideFace.color.setScalar(look.power*.8);kit.sideFace.needsUpdate=true;
  kit.lights.visible=kind==='hard';
  kit.ends.forEach(end=>end.traverse(m=>{if(m.userData.spill)m.visible=kind==='hard';}));
  for(const person of STAFF.people)if(person.crew)person.dress(look.kid);
}
function flashBoards(text){boards.flash=2.6;boards.at=0;boards.text=text;}
function updateBroadcast(){
  const kit=venueKit,look=LED_LOOK[boards.kind];
  // カメラの手前になる側の看板は、選手を隠さないよう消す
  kit.ends.forEach((end,i)=>{end.visible=(i?1:-1)*camera.position.z<kit.END+.2;});
  if(!VIEWER)for(const {g} of STAFF.people)g.visible=!!replay||Math.abs(g.position.z)<HL+1||g.position.z*camera.position.z<0;
  const live=boards.flash>0,map=live?callBoard(boards.text):idleBoard(boards.kind);
  if(kit.face.map!==map)kit.face.map=map;
  if(live){
    boards.flash-=frameDt;boards.at+=frameDt;
    map.offset.x=-boards.at*.09;
    kit.face.color.setScalar(look.power*(boards.at<.5&&Math.floor(boards.at*12)%2?.55:1));
    kit.spill.color.set('#573012');
    if(boards.flash<=0){kit.face.color.setScalar(look.power);kit.spill.color.set('#121d48');}
  }
  // 試合時計：1秒ごとにだけ描き直す
  const s=Math.max(0,Math.floor(gtime-(boards.start||0))),text=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  if(text!==kit.clock){
    kit.clock=text;const g=kit.pen;
    g.fillStyle='#07120d';g.fillRect(0,0,256,144);
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#e8efe9';g.font='bold 26px Arial,sans-serif';g.fillText('MATCH TIME',128,34);
    g.fillStyle='#ffb52e';g.font='bold 74px "Courier New",monospace';g.fillText(text,128,96,236);
    kit.clockMap.needsUpdate=true;
  }
}
