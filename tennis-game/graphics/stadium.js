// Blenderで作った小物（観客・線審・ボールパーソン・看板・ネット・ボール・髪型）
const STAFF = { ads: [], people: [], crowd: null, adMat: null }; let PROPS = null;

// The head instances already rotate with the spectators. Colour the hairline,
// ears and shaded sockets in head space and keep a single draw for the stand.
function spectatorHeads(){
  const mat=M('#ffffff',{roughness:.94});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec4 spectator;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      spectator=vec4(position*10.,fract(dot(instanceMatrix[3].xz,vec2(1.416,3.19))));
    `);
    shader.fragmentShader='varying vec4 spectator;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=spectator.xyz;
      float seed=spectator.w;
      float brow=.13-.35*p.z-.28*abs(p.x)+.14*seed;
      float crown=smoothstep(brow-.1,brow+.04,p.y);
      vec3 hair=mix(vec3(.035,.026,.023),vec3(.26,.136,.06),seed*seed);
      if(seed>.75)hair=vec3(.32,.30,.29);
      if(seed>.86)hair=seed>.929?vec3(.74,.72,.69):vec3(.064,.107,.157);
      float shadow=.26*(1.-smoothstep(.0,.25,abs(p.y-.08)))*smoothstep(.33,.76,-p.z);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.97-shadow),hair,crown);
    `);
  };
  return mat;
}

function applyProps(){
  const o = n => PROPS.getObjectByName(n), geoOf = n => { let g = null; o(n).traverse(m => { if (m.isMesh && !g) g = m.geometry; }); return g; };
  if (STAFF.crowd) { STAFF.crowd[0].geometry = geoOf('SpecBody'); STAFF.crowd[1].geometry = geoOf('SpecHead'); }
  for (const b of STAFF.ads) { const g = new THREE.Group(); g.position.set(b.position.x, 0, b.position.z); const fr = o('AdBoard').clone(), fc = o('AdFace').clone(); fc.material = STAFF.adMat.clone(); fc.material.map = STAFF.adMat.map.clone(); fc.material.map.wrapT = THREE.RepeatWrapping; fc.material.map.repeat.y = -1; fc.material.map.needsUpdate = true;
    fr.traverse(m => { if (m.isMesh) { m.material = M('#1b2a4a', { roughness: 0.6 }); m.castShadow = true; } }); g.add(fr, fc); scene.add(g); b.visible = false; }
  for (const P of STAFF.people) { const src = o(P.kind === 'judge' ? 'Judge' : 'Kid').clone(); src.traverse(m => { if (!m.isMesh) return; m.castShadow = true;
      m.material = { Top: P.top, Low: P.low, Skin: P.sk, Cap: P.kind === 'judge' ? M('#e8e2d0') : P.top, Chair: M('#3a3f45'), Shoe: M('#f2f2f2') }[m.material.name] || m.material; });
    while (P.g.children.length) P.g.remove(P.g.children[0]); P.g.add(src); }
  { const nt = o('Net').clone(); nt.material = new THREE.MeshStandardMaterial({ map: NET_TEX, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05, color: '#222' }); nt.castShadow = true;
    const nf = o('NetFrame').clone(); nf.traverse(m => { if (m.isMesh) { m.castShadow = true; m.material = m.material.name === 'Tape' ? M('#ffffff') : M('#2f4f3a', { metalness: 0.4, roughness: 0.4 }); } });
    scene.remove(netOld); scene.add(nt, nf); }
  ballMesh.geometry = geoOf('Ball'); { const sm = o('BallSeam').clone(); sm.material = M('#f4f4f4', { roughness: 0.8 }); ballMesh.add(sm); }
  for (const R of rigs) applyHair(R); }
// スタジアム（壁・観客席・看板・審判台）
{
  const oldSt = new THREE.Group(); scene.add(oldSt); // Blenderの会場が読めたら消す（読めない時の予備）
  const wallMat = M('#1c3a2a');
  const backZ = -HL - 4.2, sideX = DW + 2.6;
  const wall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.3), wallMat); m.position.set(x, 0.55, z); m.rotation.y = ry; m.receiveShadow = true; oldSt.add(m); };
  wall(sideX * 2 + 0.3, 0, backZ, 0); wall(HL * 2 + 8.4, -sideX, 0, Math.PI / 2); wall(HL * 2 + 8.4, sideX, 0, Math.PI / 2);
  // 看板
  const ac = document.createElement('canvas'); ac.width = 256; ac.height = 64;
  const ag = ac.getContext('2d'); ag.fillStyle = '#1b2a4a'; ag.fillRect(0, 0, 256, 64);
  ag.fillStyle = '#ffffff'; ag.font = 'bold italic 34px sans-serif'; ag.textAlign = 'center'; ag.textBaseline = 'middle'; ag.fillText('ACE OPEN', 128, 34);
  const adMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(ac), roughness: 0.6 });
  for (let i = -3; i <= 3; i += 2) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.15), adMat); b.position.set(i * 2.2, 0.45, backZ + 0.6); b.castShadow = true; scene.add(b); STAFF.ads.push(b); }
  STAFF.adMat = adMat;
  // 観客席：コートを四方から囲むすり鉢状のスタジアム（濃い緑の段に、ぎっしりの観客）
  const standMat = M('#5f7068'), standMat2 = M('#516159'); // グレーと濃い緑の間
  const AISLE_X = [-13, -6, 6, 13], AISLE_Z = [-12, -5, 5, 12], rows = 16, RH = 0.55, RD = 0.78, bodies = [], heads = [];
  const addStand = (cx, cz, len, ry, nr = rows) => {
    for (let r = 0; r < nr; r++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(len + r * RD * 2, RH, RD), r % 2 ? standMat : standMat2); // 上の段ほど長く（角がつながる）
      const off = RD * r + 0.6, y = 1.1 + r * RH;
      const dx = Math.sin(ry) * off, dz = Math.cos(ry) * off;
      st.position.set(cx - dx, y - 0.24, cz - dz); st.rotation.y = ry; st.receiveShadow = true; oldSt.add(st);
      const L = len + r * RD * 2;
      for (let k = 0; k < L / 0.48; k++) {
        if (Math.random() < 0.06) continue;
        const t = -L / 2 + 0.24 + k * 0.48 + (Math.random() - .5) * 0.08;
        const px = cx - dx + Math.cos(ry) * t, pz = cz - dz - Math.sin(ry) * t;
        if (Math.abs(Math.sin(ry)) < 0.5 ? AISLE_X.some(a => Math.abs(px - a) < 0.6) : AISLE_Z.some(a => Math.abs(pz - a) < 0.6)) continue; // 通路の階段には座らせない
        const seatY=y+(Math.random()-.5)*.12, turn=ry+Math.PI+(Math.random()-.5)*.55; bodies.push([px,seatY+.2,pz,turn]);heads.push([px,seatY+.5,pz,turn]);
      }
    }
  };
  const SX = sideX + 8.8, BZ = HL + 6.2; // 左右の観客席はコートから大きく離す // 左右は少し離して、前後は壁のすぐ外
  addStand(0, -BZ, SX * 2, 0); addStand(0, BZ, SX * 2, Math.PI);
  for (const sx of [-1, 1]) addStand(sx * SX, 0, BZ * 2, -sx * Math.PI / 2);
  // 左右の通路の床
  for (const sx of [-1, 1]) { const fl = new THREE.Mesh(new THREE.BoxGeometry(SX - sideX, 0.05, BZ * 2), M('#203a2b')); fl.position.set(sx * (sideX + SX) / 2, 0.02, 0); oldSt.add(fl); }
  // 前後の大きなスタンドの屋根と柱（黒い鉄骨）
  for (const sz of [-1, 1]) { const top = 1.1 + rows * RH + 2.2, zr = sz * (BZ + rows * RD * 0.5 + 0.6), steel = M('#3a3f45', { metalness: 0.5, roughness: 0.5 }), W3 = SX * 2 + 4;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W3, 0.25, rows * RD + 2.5), steel); roof.position.set(0, top, zr); oldSt.add(roof);
    for (let i = -4; i <= 4; i++) { const x = i * W3 / 9; const col = new THREE.Mesh(new THREE.BoxGeometry(0.25, top, 0.25), steel); col.position.set(x, top / 2, sz * (BZ + rows * RD + 0.3)); oldSt.add(col);
      const tr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, rows * RD + 2.5), steel); tr.position.set(x, top - 0.4, zr); oldSt.add(tr); } }
  // Railings follow the actual pitch of the stepped aisles.
  const rails=[],pads=[];
  const bar=(a,b,r=.021)=>{
    const v=b.clone().sub(a);
    rails.push(new THREE.Matrix4().compose(a.clone().lerp(b,.5),
      new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),v.clone().normalize()),new V3(r,v.length(),r)));
  };
  for(const side of [false,true])for(const sign of [-1,1]){
    const local=(x,y,d)=>side?new V3(sign*(SX+d),y,x):new V3(x,y,sign*(BZ+d));
    const span=side?BZ:SX;
    for(const x of side?AISLE_Z:AISLE_X){
      const pt=(n,h)=>local(x,1.1+RH*n+h,.6+n*RD);
      for(let i=0;i<=15;i+=3)bar(pt(i,0),pt(i,.92),.029);
      bar(pt(0,.92),pt(15,.92),.036);
    }
    for(const h of [1.5,1.92])bar(local(-span,h,0),local(span,h,0),.032);
    for(let x=-span;x<span;x+=1.55)bar(local(x,1,0),local(x,1.92,0));
    if(side){
      for(let i=-8;i<=8;i++)pads.push([sign*7.9,.53,i*1.88]);
      for(const h of [.12,1.09])bar(new V3(sign*7.84,h,-16),new V3(sign*7.84,h,16),.024);
    }
  }
  const steelwork=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,6),M('#9bafbe',{metalness:.32,roughness:.46}),rails.length);
  rails.forEach((m,i)=>steelwork.setMatrixAt(i,m));scene.add(steelwork);
  const padding=new THREE.InstancedMesh(new THREE.BoxGeometry(.085,1.05,1.865),M('#163651'),pads.length);
  pads.forEach(([x,y,z],i)=>padding.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y,z)));
  padding.receiveShadow=true;scene.add(padding);
  // Backrests remain in place while spectators cheer.
  const seats=new THREE.InstancedMesh(new THREE.BoxGeometry(.423,.51,.09),M('#ffffff'),bodies.length);
  bodies.forEach(([x,y,z,a],i)=>{
    const m=new THREE.Matrix4().makeRotationY(a);
    m.setPosition(x+.18*Math.sin(a),y-.045,z+.18*Math.cos(a));
    seats.setMatrixAt(i,m);seats.setColorAt(i,new THREE.Color(i%5?'#244361':'#315577'));
  });
  scene.add(seats);
  const bodyIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.42, 0.26), M('#ffffff'), bodies.length);
  const headIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), spectatorHeads(), heads.length);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  const shirtCols = ['#ffffff', '#f4f1ea', '#dfe7f0', '#c9dcf2', '#2f3b52', '#e9d8a6', '#9fb8d6', '#ac5357', '#6396be', '#dacc87', '#479883', '#81688b', '#f3e3d8', '#7ea5a7', '#e4acac', '#34495e']; // 白っぽい服と、色とりどりの服をまぜる
  const skinCols = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  const qy = new THREE.Quaternion(), one = new V3(1, 1, 1);
  bodies.forEach((b, i) => { mtx.compose(new V3(b[0], b[1], b[2]), qy.setFromAxisAngle(new V3(0, 1, 0), b[3]), one); bodyIM.setMatrixAt(i, mtx); bodyIM.setColorAt(i, col.set(shirtCols[(Math.random() * shirtCols.length) | 0]).lerp(new THREE.Color('#394861'),.42).multiplyScalar(.71)); });
  heads.forEach((b, i) => { mtx.compose(new V3(b[0], b[1], b[2]), qy.setFromAxisAngle(new V3(0, 1, 0), b[3]), one); headIM.setMatrixAt(i, mtx); headIM.setColorAt(i, col.set(skinCols[(Math.random() * skinCols.length) | 0]).multiplyScalar(.76)); });
  scene.add(bodyIM, headIM);
  STAFF.crowd=[bodyIM,headIM,seats];
  STAFF.crowdBase={bodies,heads,ph:bodies.map(()=>Math.random()*6.28),amp:bodies.map(()=>.4+Math.random()*.6)};
  STAFF.frameCrowd=frameSpectators(STAFF.crowd,STAFF.crowdBase);
  // コートのまわりの人：線審（いすに座る）とボールパーソン（しゃがむ）
  { const skinC = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
    const person = (x, z, kind) => { const g = new THREE.Group(), sk = M(skinC[(Math.random() * 5) | 0]);
      const judge = kind === 'judge', top = M(judge ? '#26355a' : '#4b3a7a'), low = M(judge ? '#e8e2d0' : '#2b2b33');
      if (judge) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), M('#3a3f45')); ch.position.y = 0.22; g.add(ch); }
      const hy = judge ? 0.45 : 0.0; // 座る／しゃがむ
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.42), low); legs.position.set(0, hy + 0.08 + (judge ? 0 : 0.18), -0.12); g.add(legs);
      if (judge) { const shin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.14), low); shin.position.set(0, 0.22, -0.32); g.add(shin); }
      else { const shin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.14), low); shin.position.set(0, 0.15, -0.28); g.add(shin); }
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.24), top); body.position.set(0, hy + 0.42 + (judge ? 0 : 0.12), judge ? 0 : -0.06); body.rotation.x = judge ? 0 : -0.35; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sk); head.position.set(0, hy + 0.8 + (judge ? 0 : 0.08), judge ? 0 : -0.16); g.add(head);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), judge ? M('#e8e2d0') : top); cap.position.copy(head.position).add(new V3(0, 0.02, 0)); g.add(cap);
      g.traverse(m => { if (m.isMesh) m.castShadow = true; });
      g.position.set(x, 0, z); g.lookAt(x === 0 ? 0 : x * 0.2, 0, z === 0 ? 0 : z * 0.2); g.rotateY(Math.PI); scene.add(g); STAFF.people.push({ g, kind, top, low, sk }); };
    const sxp = sideX - 0.55, bzp = -backZ - 0.9;
    for (const sz of [-1, 1]) {
      person(-sxp, sz * (HL - 0.5), 'judge'); person(-sxp, sz * SL, 'judge'); person(sxp, sz * (HL - 0.5), 'judge'); // 横の線審（右側は審判台があるのでネット寄りは置かない）
      person(sz * 2.6, sz * bzp, 'judge'); person(-sz * 4.6, sz * bzp, 'judge'); // 後ろの線審
      person(sz * 6.2, sz * (bzp + 0.2), 'kid'); person(-sz * 6.2, sz * (bzp + 0.2), 'kid'); // 後ろの角のボールパーソン
    }
    person(-(DW + 0.9), 0.0, 'kid'); person(DW + 0.9, -0.9, 'kid'); // ネットぎわのボールパーソン
  }
  // 審判台
  const chair = new THREE.Group();
  const cm = M('#e9eef2'), cb = M('#3aa3c9');
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), cb); leg.position.y = 0.9; chair.add(leg);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), cm); seat.position.y = 1.86; chair.add(seat);
  const backr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.9), cm); backr.position.set(0.42, 2.3, 0); chair.add(backr);
  chair.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  chair.position.set(DW + 1.3, 0, 0); oldSt.add(chair);
  try { if (THREE.GLTFLoader && window.STADIUM_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.STADIUM_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { // Blenderで作った会場
    const sbc = document.createElement('canvas'); sbc.width = 512; sbc.height = 184; const sg = sbc.getContext('2d'); sg.fillStyle = '#0d1a2e'; sg.fillRect(0, 0, 512, 184);
    sg.fillStyle = '#ffffff'; sg.font = 'bold italic 64px sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('ACE OPEN', 256, 78); sg.fillStyle = '#dfff3a'; sg.font = 'bold 30px sans-serif'; sg.fillText('CENTRE COURT', 256, 140);
    const finishes=new Map();
    gl.scene.traverse(m => { if (!m.isMesh) return; m.receiveShadow = true; m.material.side = THREE.DoubleSide; if (m.material.name === 'RoofTop' || m.material.name === 'Steel' || m.material.name === 'Concrete') m.castShadow = true; // 屋根と鉄骨の影を落とす
      if (m.material.name === 'ChairW' || m.material.name === 'ChairB') m.castShadow = true;
      const finish={Floor:'#20473e',Wall:'#163651',Steel:'#526075',StepA:'#304354',StepB:'#34495a',Concrete:'#687582',Aisle:'#85919d'}[m.material.name];
      if(finish){finishes.set(m.material,finish);m.material.color.set(finish);m.material.emissive.set(finish).multiplyScalar(.16);}
      if (m.material.name === 'Screen') m.visible = false; });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sbc) })); scr.position.set(0, 8.385, -(HL + 6.2 + 3.2) + 0.06); gl.scene.add(scr);
    // Draw the pavilion fascia once, on the existing centre-court display.
    const panel=document.createElement('canvas'); panel.width=1024;panel.height=372;
    const ctx=panel.getContext('2d');
    ctx.fillStyle='#103c31';ctx.fillRect(0,0,1024,372);
    for(let x=0;x<1024;x+=16){
      ctx.fillStyle='#174639';ctx.fillRect(x,0,2,372);
    }
    ctx.fillStyle='#e1c58a';
    for(const y of [16,350])ctx.fillRect(16,y,992,4);
    ctx.textAlign='center';ctx.fillStyle='#fff6dd';ctx.font='bold 67px Georgia,serif';
    ctx.fillText('ACE',180,196);ctx.fillText('OPEN',838,196);
    ctx.font='25px sans-serif';ctx.fillText('C E N T R E    C O U R T',512,316);
    ctx.save();ctx.translate(512,153);
    ctx.fillStyle='#fff9e8';ctx.strokeStyle='#cdab64';ctx.lineWidth=9;
    ctx.beginPath();ctx.arc(0,0,108,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#173831';
    for(let i=0;i<60;i++){ctx.rotate(Math.PI/30);ctx.fillRect(-2,-97,4,i%5?6:15);}
    for(const [angle,length] of [[-1,59],[1.05,83]]){
      ctx.save();ctx.rotate(angle);ctx.fillRect(-5,-length,10,length+9);ctx.restore();
    }
    ctx.restore();
    const lawnMap=new THREE.CanvasTexture(panel),original=scr.material.map;
    // Share the screen material between both ends. Upload only on score changes.
    const display=scr.clone();display.rotation.y=Math.PI;gl.scene.add(display);
    const board=document.createElement('canvas');board.width=768;board.height=278;
    const boardMap=new THREE.CanvasTexture(board),pen=board.getContext('2d');
    let lastScore='';
    STAFF.updateBoard=()=>{
      display.position.copy(scr.position);display.position.z*=-1;display.scale.copy(scr.scale);
      if(VIEWER||!score||!human||state==='menu'){
        scr.material.map=surf==='grass'?lawnMap:original;
        return;
      }
      scr.material.map=boardMap;
      const id=[surf,server,...score.pts,...score.games,...(score.sets||[])].join('/');
      if(lastScore===id)return;
      lastScore=id;
      pen.fillStyle=surf==='grass'?'#082d22':'#08192a';pen.fillRect(0,0,768,278);
      pen.fillStyle='#91b1bd';pen.textBaseline='middle';pen.textAlign='left';pen.font='bold 29px sans-serif';
      pen.fillText('CENTRE COURT',35,31);
      pen.textAlign='center';
      ['SET','GAME','PTS'].forEach((s,i)=>pen.fillText(s,453+119*i,31));
      const deuce=Math.min(...score.pts)>=3;
      for(let i=0;i<2;i++){
        const y=111+i*107;
        pen.fillStyle=i?'#183449':'#122a3f';pen.fillRect(0,y-51,768,102);
        pen.fillStyle='#d4f563';if(server===i){pen.beginPath();pen.arc(30,y,12,0,Math.PI*2);pen.fill();}
        pen.fillStyle='white';pen.font='bold 52px sans-serif';pen.textAlign='left';
        pen.fillText(teamName(i),61,y,315);
        pen.textAlign='center';pen.font='bold 70px sans-serif';
        pen.fillText(score.sets?.[i]||0,453,y);pen.fillText(score.games[i],572,y);
        pen.fillStyle='#d4f563';
        const lead=score.pts[i]-score.pts[1-i];
        pen.fillText(deuce?(lead>0?'AD':lead<0?'–':'40'):[0,15,30,40][score.pts[i]],691,y);
      }
      boardMap.needsUpdate=true;
    };
    const colors={Floor:'#305638',Wall:'#124534',Steel:'#396250',StepA:'#193e32',StepB:'#23493b',Concrete:'#bbc2aa',Aisle:'#879587'};
    // Grass pavilion: group repeated architectural details into two draws.
    const pavilion=new THREE.Group(), boxes=[], foliage=[];
    const block=(...args)=>boxes.push(args);
    const ivory='#e2d9ba', pine='#114435', copper='#357661';
    block(0,7.1,-24,39,3.6,1,pine);
    block(0,7.6,-23.43,38,2.15,.14,'#142d2a');
    for(let i=-12;i<=12;i++){
      const x=i*1.55;
      block(x,7.61,-23.21,.105,2.35,.3,ivory);
      block(x,8.57,-23.19,.29,.19,.32,ivory);
      block(x+.76,7.95,-23.32,1.4,1.03,.07,i%3?'#396362':'#294849');
      for(let j=1;j<6;j++)block(x+j*.255,6.99,-22.97,.042,.78,.06,ivory);
    }
    for(const y of [6.54,7.34,8.69])block(0,y,-22.98,39,.095,.13,ivory);
    block(0,9.39,-24.6,40,.23,5,copper,.32);
    for(let i=-38;i<=38;i++)block(i*.52,9.52,-24.6,.035,.06,5,'#598d79',.32);
    for(const x of [-12,0,12]){
      const w=x?3.1:4.65;
      for(let j=0;j<32;j++)block(x,8.72+j*w/53,-22.85,2*w*(1-j/32),w/51,1.85,pine);
      for(const dir of [-1,1]){
        block(x+dir*w/2,8.8+w*.30,-22.8,w*1.22,.17,2.2,ivory,0,-dir*.545);
      }
      if(x)for(let j=0;j<4;j++)block(x,9+j*.24,-21.9,2.5-j*.43,.09,.12,ivory);
    }
    // Planting outside the stands and at the base of the back wall.
    for(const side of [-1,1]){
      block(side*3.6,.21,-15.05,2.9,.42,.46,pine);
      for(let i=0;i<39;i++){
        const x=side*(2.28+i*.069);
        foliage.push([x,.44,-15.04,.18,.16,.24,'#356632'],
          [x,.52+.05*Math.sin(i*13),-14.91,.075,.086,.08,i%3?ivory:'#8564ae']);
      }
    }
    for(const [parts,geometry] of [[boxes,new THREE.BoxGeometry()],[foliage,new THREE.IcosahedronGeometry(1,1)]]){
      const mesh=new THREE.InstancedMesh(geometry,M('#ffffff'),parts.length);
      const tmp=new THREE.Object3D();
      parts.forEach(([x,y,z,w,h,d,color,pitch=0,roll=0],i)=>{
        tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(pitch,0,roll);
        tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,new THREE.Color(color));
      });
      mesh.frustumCulled=false;pavilion.add(mesh);
    }
    gl.scene.add(pavilion);
    const canopy=gl.scene.children.filter(m=>['RoofTop','Steel'].includes(m.material?.name));
    let grove,gallery;
    styleVenue=kind=>{
      lastScore='';
      const lawn=kind==='grass',clay=kind==='clay';
      padding.material.color.set(clay?'#14372f':lawn?'#164536':'#163651');
      if(clay&&!gallery){gallery=clayGallery();gl.scene.add(gallery);}
      if(gallery)gallery.visible=clay;
      const clayColors={Floor:'#813e30',Wall:'#10362d',Steel:'#45494a',StepA:'#4b4947',StepB:'#424340',Concrete:'#aa9c8c',Aisle:'#938577'};
      for(const [mat,regular] of finishes){
        const tint=lawn?colors[mat.name]:clay?clayColors[mat.name]:regular;
        mat.color.set(tint);mat.emissive.set(tint).multiplyScalar(.16);
      }
      if(lawn&&!grove){grove=grassGrove();pavilion.add(grove);}
      pavilion.visible=lawn;
      for(const part of canopy)part.visible=!lawn;
      seats.material.color.set(lawn?'#64b76d':clay?'#ccae91':'#ffffff');
      scr.position.set(0,lawn?9.47:8.385,lawn?-21.78:-(HL+9.4)+.06);
      scr.scale.setScalar(lawn?.62:clay?.77:1);
      scr.material.map=lawn?lawnMap:original;
    };
    styleVenue(surf);
    scene.remove(oldSt); scene.add(gl.scene); }); } catch (e) {}
}

// InstancedMesh in r128 sends all four stands to the GPU even in portrait
// view. Test short sections of each row and pack only those in shot, keeping
// one draw each for bodies, heads and seats. Bounds include the cheer motion.
function frameSpectators(meshes,base){
  const {bodies}=base,groups=[],point=new V3();
  base.visible=new Uint16Array(bodies.length);
  for(let start=0;start<bodies.length;){
    const box=new THREE.Box3();
    let end=start;
    while(end<bodies.length && end-start<12){
      const [x,y,z]=bodies[end];
      if(end>start && Math.abs(y-bodies[start][1])>.25)break;
      box.expandByPoint(point.set(x,y,z));
      end++;
    }
    groups.push({start,end,box:box.expandByScalar(.78)});
    start=end;
  }
  const matrices=meshes.map(m=>m.instanceMatrix.array.slice());
  const colors=meshes.map(m=>m.instanceColor.array.slice());
  const frustum=new THREE.Frustum(),vp=new THREE.Matrix4();
  return camera=>{
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let changed=false;
    for(const row of groups){
      const shown=frustum.intersectsBox(row.box);
      if(row.shown!==shown){row.shown=shown;changed=true;}
    }
    if(!changed)return;
    let offset=0;
    for(const {start,end,shown} of groups){
      if(!shown)continue;
      for(let j=0;j<meshes.length;j++){
        meshes[j].instanceMatrix.array.set(matrices[j].subarray(start*16,end*16),offset*16);
        meshes[j].instanceColor.array.set(colors[j].subarray(start*3,end*3),offset*3);
      }
      for(let i=start;i<end;i++)base.visible[offset++]=i;
    }
    for(const mesh of meshes){
      mesh.count=offset;
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
    }
    if(STAFF.cheerT!=null)crowdCheer();
  };
}

// 点が入った時の観客：1.6秒ほど、ひとりひとり少しずつずれて体を上下・左右に揺らす
const cheerTilt=new THREE.Quaternion(),cheerAxis=new V3(0,0,1);
let _cm, _cq, _cv, _c1, _cy;
function crowdCheer(){
  if (!_cm) { _cm = new THREE.Matrix4(); _cq = new THREE.Quaternion(); _cv = new THREE.Vector3(); _c1 = new THREE.Vector3(1, 1, 1); _cy = new THREE.Vector3(0, 1, 0); }
  const C = STAFF.crowd, B = STAFF.crowdBase; if (!C || !B || STAFF.cheerT == null) return;
  const t = gtime - STAFF.cheerT, D = 1.6, done = t > D, f = done ? 0 : Math.sin(Math.PI * Math.min(1, t / D)) ;
  for(let slot=0;slot<C[0].count;slot++){
    const i=B.visible[slot],b=B.bodies[i];
    const a = B.amp[i] * f, up = Math.max(0, Math.sin(t * 11 + B.ph[i])) * 0.13 * a, sw = Math.sin(t * 7 + B.ph[i]) * 0.12 * a;
    _cq.setFromAxisAngle(_cy,b[3]).multiply(cheerTilt.setFromAxisAngle(cheerAxis,sw));
    C[0].setMatrixAt(slot, _cm.compose(_cv.set(b[0], b[1] + up, b[2]), _cq, _c1));
    const h = B.heads[i]; C[1].setMatrixAt(slot, _cm.compose(_cv.set(h[0] + Math.cos(b[3]) * sw * 0.25, h[1] + up, h[2] - Math.sin(b[3]) * sw * 0.25), _cq, _c1));
  }
  C[0].instanceMatrix.needsUpdate = C[1].instanceMatrix.needsUpdate = true;
  if (done) STAFF.cheerT = null; // 元の位置に戻したら止める
}

// Distant trees: bake four branching silhouettes into a single cutout atlas.
// Keep separate rows in world space for parallax when the camera moves.
function grassGrove(){
  let seed=2819;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const atlas=document.createElement('canvas');
  atlas.width=atlas.height=1024;
  const g=atlas.getContext('2d');
  g.lineCap='round';
  for(let k=0;k<4;k++){
    g.save();g.translate((k%2)*512,Math.floor(k/2)*512);
    const lean=rand()*48-24, clusters=[];
    const branch=(x,y,X,Y,w)=>{
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(X-x)*.64,y+(Y-y)*.28,X,Y);
      g.lineWidth=w;g.strokeStyle='#382f23';g.stroke();
      g.lineWidth=w*.23;g.strokeStyle='#856c48';g.stroke();
    };
    let x=256,y=500;
    for(let j=0;j<10;j++){
      const u=j/10,tx=256+lean*u+rand()*12-6,ty=455-j*40;
      branch(x,y,tx,ty,17-1.5*j);x=tx;y=ty;
      if(j===0)continue;
      for(const sign of [-1,1]){
        const span=(k===2?145:180)*Math.sin((.16+.8*u)*Math.PI)*(.72+.28*rand());
        const bx=x+sign*span*.56,by=y-32-rand()*28;
        branch(x,y,bx,by,8-6*u);
        for(let n=0;n<6;n++){
          const cx=bx+sign*span*(rand()-.42),cy=Math.max(65,by-65*rand()+22);
          branch(bx,by,cx,cy,1.6);
          clusters.push([cx,cy,25+rand()*27,rand()*.3]);
        }
      }
    }
    clusters.sort((a,b)=>b[1]-a[1]);
    for(const [cx,cy,r,shade] of clusters){
      const light=.32+.38*(1-cy/450)+shade;
      for(let j=0;j<100;j++){
        const angle=rand()*Math.PI*2,d=Math.sqrt(rand()),dx=Math.cos(angle)*d,dy=Math.sin(angle)*d;
        const value=Math.max(.04,light-.31*dy-.12*dx+rand()*.33-.38);
        const size=(1.35-d)*9+rand()*4;
        g.fillStyle='rgb('+Math.round(18+94*value)+','+Math.round(46+122*value)+','+Math.round(27+32*value+k*3)+')';
        g.beginPath();g.ellipse(cx+dx*r,cy+dy*r*.8,size,size*.65,angle,0,Math.PI*2);g.fill();
      }
    }
    g.restore();
  }
  const pos=[],uv=[],indices=[],colors=[];
  for(const side of [-1,1])for(let row=0;row<2;row++)for(let i=0;i<10;i++){
    const x=side*(6.6+i*3.3+rand()*1.7), z=-33-row*6+rand()*1.7;
    const top=12.4+Math.min(i,4)*.86+rand()*3+row*1.4;
    const half=3.6+rand()*2.3, base=top-half*2.35;
    const k=Math.floor(rand()*4),u=(k%2)*.5,v=Math.floor(k/2)*.5;
    const start=pos.length/3, brightness=.82+rand()*.25;
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(x+(a*2-1)*half,b?top:base,z+side*(a*2-1)*half*.39);
      uv.push(u+.002+a*.496,v+.002+b*.496);
      colors.push(brightness,brightness,brightness+row*.16);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
    geo.setAttribute(name,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(indices);
  const tex=new THREE.CanvasTexture(atlas);
  return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,vertexColors:true,alphaTest:.36,side:THREE.DoubleSide}));
}

// A recessed glazed gallery between the upper and lower seating decks.
function clayGallery(){
  const group=new THREE.Group(),parts=[];
  const add=(x,y,z,w,h,d,color,angle=0)=>parts.push([x,y,z,w,h,d,color,angle]);
  const stone='#c4b7a6',shade='#263134',trim='#d8cbbb',green='#123e34';
  for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI]){
    const sin=Math.sin(angle),cos=Math.cos(angle),side=Math.abs(sin)>.5;
    const depth=side?21.2:22.4;
    const bay=(x,y,z,w,h,d,c)=>add(x*cos+(z-depth)*sin,y,-x*sin+(z-depth)*cos,w,h,d,c,angle);
    bay(0,5.06,-.6,44,1.96,1.25,shade);
    bay(0,4.14,.32,44,.37,1.05,stone);
    bay(0,4.36,.74,44,.08,.15,trim);
    bay(0,6.16,-.45,44,.29,2.5,stone);
    bay(0,5.96,.34,44,.12,.88,shade);
    for(let j=-14;j<14;j++){
      const x=(j+.5)*1.56;
      bay(x,5.16,.06,1.5,1.54,.05,['#385059','#293e45','#364b51','#47616a'][Math.abs(j*7)%4]);
      bay(x,5.65,.1,1.49,.22,.04,'#526871');
      bay(x-.78,5.16,.13,.055,1.58,.13,shade);
      if(j%4===0)bay(x-.78,5.14,.37,.19,1.72,.68,trim);
      bay(x,4.58,.72,1.56,.045,.05,shade);
      bay(x,4.45,.72,.038,.29,.04,shade);
    }
  }
  // Low banks of benches and access tunnels beyond the baseline.
  for(const sign of [-1,1]){
    const x=sign*7.05;
    for(const z of [-3.35,3.35]){
      add(x,.4,z,.69,.12,3.45,'#926448');
      add(x+sign*.28,.69,z,.12,.56,3.45,'#734632');
      for(const dz of [-1.36,1.36])add(x,.21,z+dz,.58,.42,.095,green);
    }
    add(sign*6.55,1.28,-17.56,2.35,2.56,.3,'#101c20');
    for(const dx of [-1.24,1.24])add(sign*6.55+dx,1.29,-17.26,.18,2.58,.95,green);
    add(sign*6.55,2.61,-17.24,2.68,.2,1.01,green);
    add(sign*6.55,2.42,-17.31,.84,.048,.13,'#ede2c4');
  }
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),M('#ffffff'),parts.length);
  const tmp=new THREE.Object3D();
  parts.forEach(([x,y,z,w,h,d,color,angle],i)=>{
    tmp.position.set(x,y,z);tmp.rotation.y=angle;tmp.scale.set(w,h,d);tmp.updateMatrix();
    mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,new THREE.Color(color));
  });
  mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);
  return group;
}
