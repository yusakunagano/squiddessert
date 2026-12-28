// 地面とコート
function plane(w, h, mat, x, z, y = 0){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}
plane(160, 160, M('#244a2e'), 0, 0);
// コート：落ち着いた濃い青のハードコート
const courtOut = plane(DW * 2 + 4.4, HL * 2 + 7.6, M('#3f7cc4'), 0, 0, 0.02);
// Share the surround's material when switching between surfaces.
const lowApron = plane(48, 64, courtOut.material, 0, 0, -4.5);
lowApron.visible = lowApron.receiveShadow = false;
const courtIn = plane(DW * 2, HL * 2, M('#2f66ad'), 0, 0, 0.028);
function surfTex(kind){ // 表面の模様：クレーは細かい粒、芝は刈り込みのしま
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  if (kind === 'grass') { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.17)' : 'rgba(255,255,255,0)'; g.fillRect(i * 32, 0, 32, 256); } for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,${Math.random() < 0.5 ? 40 : 0},0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 3); } }
  else if (kind === 'clay') { for (let i = 0; i < 6000; i++) { const v = Math.random() < 0.5 ? 255 : 60; g.fillStyle = `rgba(${v},${v * 0.8},${v * 0.6},${Math.random() * 0.14})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } }
  else { for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(9,27,42,${Math.random() * 0.15})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } }
  // ムラ：大きくぼんやりした濃淡をつなぎ目なく散らす（使い込んだ表面の質感）
  for (let i = 0; i < 26; i++) { const x = Math.random() * 256, y = Math.random() * 256, rr = 20 + Math.random() * 60, dark = Math.random() < 0.55, a = kind === 'grass' ? 0.035 : kind === 'clay' ? 0.045 : 0.03;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr); gr.addColorStop(0, dark ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2); } }
  if(kind==='hard'||kind==='clay'){
    const pixels=g.getImageData(0,0,256,256),d=pixels.data;
    for(let i=0;i<d.length;i+=4){
      const grain=(kind==='clay'?29:17)*(Math.random()+Math.random())-3;
      for(let k=0;k<3;k++)d[i+k]-=grain;
    }
    g.putImageData(pixels,0,0);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const surfTexs = {};
let styleVenue=null, grassWear=null, clayMarks=null;
function applySurface(){
  if(clayMarks){clayMarks.visible=surf==='clay';clayMarks.count=0;}
  if(grassWear)grassWear.visible=surf==='grass';
  if(styleVenue)styleVenue(surf);
  const S = SURF[surf], t = surfTexs[surf] || (surfTexs[surf] = surfTex(surf));
  for (const [m, col, rep] of [[courtOut, S.out, [4, 6]], [courtIn, S.inn, [3, 7]]]) { m.material.color.set(col);
    if(m.material.map)m.material.map.dispose();
    m.material.map = t.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(...rep);
    if(surf==='clay'){
      const {width,height}=m.geometry.parameters;
      m.material.color.set(m===courtIn?'#924630':'#813e2c');
      m.material.map.repeat.set(width/2.7,height/2.7);
      m.material.map.offset.set(-width/5.4,-height/5.4);
    }
    if(surf==='grass'){
      const {width,height}=m.geometry.parameters;
      const repeat=width/(DW*2);
      m.material.color.set(m===courtIn?'#577c3b':'#405e2f');
      m.material.map.repeat.set(repeat,height/5);
      m.material.map.offset.x=(1-repeat)/2;
    }
    if(surf==='hard')m.material.map.repeat.set(m.geometry.parameters.width/1.85,m.geometry.parameters.height/1.85);
    m.material.bumpMap=m.material.map;
    m.material.bumpScale=surf==='hard'?.002:surf==='grass'?.007:.005; m.material.roughness = surf === 'grass' ? 0.95 : surf === 'clay' ? 0.98 : 0.7; m.material.needsUpdate = true; }
}
applySurface();
{ // 屋根の影：奥のベースライン側にうっすら、手前の端にも少しだけ
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,10,30,.32)'); gr.addColorStop(0.55, 'rgba(0,10,30,.26)'); gr.addColorStop(1, 'rgba(0,10,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  const far = new THREE.Mesh(new THREE.PlaneGeometry(DW * 2 + 6, 9), mat); far.rotation.x = -Math.PI / 2; far.position.set(0, 0.04, -HL - 3.8 + 4.5); far.renderOrder = 2; scene.add(far);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(HL * 2 + 8, 3.2), mat); side.rotation.x = -Math.PI / 2; side.rotation.z = Math.PI / 2; side.position.set(-DW - 2.2 + 1.6, 0.04, 0); side.renderOrder = 2; scene.add(side);
}
// Scuffs cluster around the two baseline recovery positions.
const wear=document.createElement('canvas');wear.width=1024;wear.height=256;
const ink=wear.getContext('2d');
for(let i=0;i<480;i++){
  const x=80+Math.random()*864,y=116+38*(Math.random()+Math.random()+Math.random()-1.5);
  ink.save();ink.translate(x,y);ink.rotate((Math.random()-.5)*1.7);
  ink.strokeStyle=i%3?'rgba(9,24,39,.09)':'rgba(255,248,219,.12)';
  for(let j=0;j<4;j++){
    ink.beginPath();ink.moveTo(-9,j);ink.quadraticCurveTo(0,j+2,Math.random()*18,j-1);ink.stroke();
  }
  ink.restore();
}
const marks=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(wear),transparent:true,depthWrite:false});
for(const sign of [-1,1])plane(11.6,2.9,marks,0,sign*(HL+.32),.031).rotation.z=sign<0?Math.PI:0;
// Worn grass follows the players' recovery path on both baselines.
const turfWear=document.createElement('canvas');
turfWear.width=1024;turfWear.height=256;
const turfInk=turfWear.getContext('2d');
for(let i=0;i<8500;i++){
  const x=512+(Math.random()+Math.random()-1)*475;
  const y=115+(Math.random()+Math.random()+Math.random()-1.5)*70;
  turfInk.fillStyle=i%4?'rgba(150,100,57,.13)':'rgba(203,172,106,.17)';
  turfInk.fillRect(x,y,2+Math.random()*11,1+Math.random()*5);
}
grassWear=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(turfWear),transparent:true,
  depthWrite:false,visible:surf==='grass'});
for(const sign of [-1,1])plane(10,2.55,grassWear,0,sign*(HL+.33),.032);
const lineMat = M('#f3f5ef', { roughness: .84 });
const LW = 0.05;
function cline(x1, z1, x2, z2){
  const len = Math.hypot(x2 - x1, z2 - z1), m = plane(x1 === x2 ? LW : len + LW, x1 === x2 ? len + LW : Math.abs(z1)===HL && len>10 ? .095 : LW, lineMat, (x1 + x2) / 2, (z1 + z2) / 2, 0.035);
  return m;
}
cline(-DW, -HL, DW, -HL); cline(-DW, HL, DW, HL); cline(-DW, -HL, -DW, HL); cline(DW, -HL, DW, HL);
cline(-SW, -HL, -SW, HL); cline(SW, -HL, SW, HL);
cline(-SW, -SL, SW, -SL); cline(-SW, SL, SW, SL); cline(0, -SL, 0, SL);
cline(0, -HL, 0, -HL + 0.2); cline(0, HL, 0, HL - 0.2);

// ネット
const netOld = new THREE.Group(); scene.add(netOld); let NET_TEX = null;
{
  const L = DW + 0.9, H = 1.07;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.strokeStyle = 'rgba(20,20,20,.85)'; g.lineWidth = 3;
  g.strokeRect(0, 0, 64, 64);
  const tex = NET_TEX = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(L * 2 / 0.08, H / 0.08);
  const geo = new THREE.PlaneGeometry(L * 2, H, 40, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (y > 0) pos.setY(i, -H / 2 + (H - (H - NET_H) * (1 - Math.abs(x) / L)));
  }
  geo.translate(0, H / 2, 0);
  const net = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05, color: '#222' }));
  net.castShadow = true; netOld.add(net);
  const tapeMat = M('#ffffff');
  for (const s of [-1, 1]) {
    const len = Math.hypot(L, H - NET_H);
    const t = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.03), tapeMat);
    t.position.set(s * L / 2, (H + NET_H) / 2 - 0.02, 0); t.rotation.z = s * Math.atan2(H - NET_H, L); t.castShadow = true; netOld.add(t);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, H + 0.05, 12), M('#2f4f3a', { metalness: 0.4, roughness: 0.4 }));
    post.position.set(s * L, (H + 0.05) / 2, 0); post.castShadow = true; netOld.add(post);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, NET_H, 0.02), tapeMat); band.position.set(0, NET_H / 2, 0); netOld.add(band);
}

// ボール
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), M('#dfff3a', { emissive: '#4a5a00', roughness: 0.6 }));
ballMesh.castShadow = true; ballMesh.scale.setScalar(0.73); scene.add(ballMesh); // 見やすさ優先で実物より大きいが、少し小さめに
const contactMap=(()=>{
  const c=document.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'rgba(4,12,23,.85)');r.addColorStop(.5,'rgba(4,12,23,.32)');r.addColorStop(1,'rgba(4,12,23,0)');
  g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);
})();
const ballBlob = new THREE.Mesh(new THREE.PlaneGeometry(.26,.26), new THREE.MeshBasicMaterial({ map: contactMap, color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false }));
ballBlob.rotation.x = -Math.PI / 2; scene.add(ballBlob);

// Pool the last 64 clay impressions. Only write a mark when the sole lands.
const leaveClayMark=(()=>{
  const tile=document.createElement('canvas');tile.width=64;tile.height=160;
  const ctx=tile.getContext('2d');
  for(let i=0;i<180;i++){
    const x=32+(Math.random()-.5)*57,z=Math.random()*145;
    ctx.fillStyle=i%5?'#612b1e':'#fac198';
    ctx.globalAlpha=(.15+Math.random()*.6)*Math.sin(Math.PI*z/145);
    ctx.fillRect(x,z,1+Math.random()*2,2+12*Math.random());
  }
  const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(tile),transparent:true,opacity:.45,depthWrite:false});
  clayMarks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.18,.45),material,64);
  clayMarks.count=0;clayMarks.visible=surf==='clay';clayMarks.frustumCulled=false;
  scene.add(clayMarks);
  const stamp=new THREE.Object3D();let next=0;
  return (shoe,angle,load)=>{
    if(!clayMarks.visible||Math.abs(shoe.y)>.15||Math.abs(shoe.z)>HL+3.5)return;
    if(!clayMarks.count)next=0;
    stamp.rotation.set(-Math.PI/2,angle,0,'YXZ');
    stamp.scale.set(1,.65+load,1);stamp.position.set(shoe.x,.033,shoe.z);
    stamp.updateMatrix();clayMarks.setMatrixAt(next,stamp.matrix);
    next=(next+1)%64;clayMarks.count=Math.min(64,clayMarks.count+1);
    clayMarks.instanceMatrix.needsUpdate=true;
  };
})();

// Visual spin follows travel distance, including slow motion and viewer playback.
const trackBall=(()=>{
  const prev=new V3(),axis=new V3(),delta=new V3();
  let tracked=null,spin=1,sideSpin=0;
  return b=>{
    const pos=ballMesh.position;
    delta.subVectors(pos,prev);prev.copy(pos);
    const length=Math.hypot(delta.x,delta.z);
    if(tracked!==b||length>3.5){tracked=b;spin=1;sideSpin=0;return;}
    if(length<.0001)return;
    if(!replay && !VIEWER){
      spin=b.spin==='slice'?-1:b.spin==='kick'?1.55:b.smash?.35:.84;
      sideSpin=THREE.MathUtils.clamp((b.curve||0)*.12,-.85,.85);
    }
    axis.set(delta.z*spin,sideSpin*length,-delta.x*spin).normalize();
    ballMesh.rotateOnWorldAxis(axis,length*2.8*Math.hypot(spin,sideSpin));
  };
})();

// A single transparent draw for shallow bursts of loose clay. No game RNG.
const claySpray=(()=>{
  const count=72,points=new Float32Array(count*3),life=new Float32Array(count);
  const geo=new THREE.BufferGeometry(),attr=new THREE.BufferAttribute(points,3);
  geo.setAttribute('position',attr);
  const grains=new THREE.Points(geo,new THREE.PointsMaterial({size:.026,color:'#ffbe87',transparent:true,opacity:.65,depthWrite:false}));
  grains.frustumCulled=false;grains.visible=false;scene.add(grains);
  let cursor=0;
  const data=Array.from({length:count},()=>new V3());
  return {
    emit(pos,vx,vz,load){
      if(surf!=='clay'||replay||load<.25)return;
      const speed=Math.max(.1,Math.hypot(vx,vz));
      for(let j=0;j<6+load*9;j++){
        const i=cursor++%count,angle=2.4*i,k=(i*31%71)/71;
        attr.setXYZ(i,pos.x,.045,pos.z);life[i]=.3;
        data[i].set(.5*Math.sin(angle)+vx/speed*k,.38+.92*k*load,.5*Math.cos(angle)+vz/speed*k);
      }
    },
    tick(dt){
      let active=false;
      for(let i=0;i<count;i++){
        if(life[i]<=0)continue;
        const v=data[i];v.y-=9.8*dt;life[i]-=dt;
        const y=attr.getY(i)+v.y*dt;
        if(y<.03||life[i]<=0||surf!=='clay'||replay){life[i]=0;attr.setXYZ(i,0,-2,0);continue;}
        attr.setXYZ(i,attr.getX(i)+v.x*dt,y,attr.getZ(i)+v.z*dt);active=true;
      }
      grains.visible=active;if(active)attr.needsUpdate=true;
    }
  };
})();
