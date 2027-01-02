// ラベル（HTML）
const labelLayer = document.createElement('div');
labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
document.getElementById('wrap').appendChild(labelLayer);
function labelFor(R){
  if (!R.label) {
    R.label = document.createElement('div');
    R.label.style.cssText = 'position:absolute;transform:translate(-50%,-100%);font:bold 15px sans-serif;text-shadow:0 0 3px #000,0 1px 3px #000;white-space:nowrap;text-align:center';
    labelLayer.appendChild(R.label);
  }
  return R.label;
}
const tmpV = new V3();
let lastPadServe = null, frameDt = 1 / 60;
// 選手カードの絵：試合と同じ3Dの選手を、ライトを当てて正面ななめから撮る
async function makePortraits(){
  await Promise.all(CHARS.filter(c=>portraitFit[c.id]).map(c=>portraitMap(c,{color:new THREE.Color(c.skin||SKIN)})));
  try {
    const W0 = 512, rd = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); rd.setSize(W0, W0); rd.setPixelRatio(1);
    const st = new THREE.Scene();
    st.add(new THREE.HemisphereLight('#ffffff', '#55606c', 0.55));
    const key = new THREE.DirectionalLight('#fff4e0', 0.85); key.position.set(2, 3, -3); st.add(key);
    const rim = new THREE.DirectionalLight('#bfe0ff', 0.6); rim.position.set(-2.5, 2, 2); st.add(rim);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const keepDt = frameDt; frameDt = 1;
    document.querySelectorAll('#charGrid [data-ch]').forEach(b => {
      const c = CHARS[+b.dataset.ch], p = applyChar(mkPlayer(0, 'back', false, c.shirt), c);
      const R = buildRig(p); scene.remove(R.g); st.add(R.g);
      for (let i = 0; i < 30; i++) updateRig(R);
      const hy = (c.h || 1.8) / 1.8;
      cam.position.set(0.75, 1.6 * hy, -2.3); cam.lookAt(0, 1.3 * hy, 0);
      rd.render(st, cam); st.remove(R.g);
      const img = new Image(); img.className = 'p3'; img.src = rd.domElement.toDataURL();
      const svg = b.querySelector('.pv'); if (svg) svg.replaceWith(img);
    });
    frameDt = keepDt; rd.dispose();
  } catch (e) { console.warn('portrait', e); }
}
function render3d(){
  // 選手リグの同期
  for (let i = rigs.length - 1; i >= 0; i--) if (!players.includes(rigs[i].p)) { scene.remove(rigs[i].g); rigs[i].label && rigs[i].label.remove(); rigs.splice(i, 1); }
  for (const p of players) if (!rigs.find(r => r.p === p)) rigs.push(buildRig(p));
  if(!VIEWER){placeCamera(human ? human.x * .45 * viewSign() : 0); replayCamera();cameraLife(frameDt);camera.updateMatrixWorld();}
  const viewWidth=cv.clientWidth,viewHeight=cv.clientHeight;
  for (const R of rigs) {
    if (state === 'over' && R.p.throwT !== undefined) { R.p.throwT += frameDt; R.p.st += frameDt; } // 試合後の投げつけは、試合の計算が止まっても動かす
    if(!VIEWER||!vw.frozen)updateRig(R);
    playerEffects(R,Math.max(.001,frameDt));
    if (!replay && (R.p.mv || 0) > .35 && R.gait?.active && R.gait.feet.some(f=>f.landed))
      playStep(Math.min(1, R.p.mv), R.p);
    if(VIEWER)continue;
    const p = R.p, el = labelFor(R);
    tmpV.copy(R.head.position);tmpV.y+=.36;tmpV.project(camera);
    const sx = (tmpV.x + 1) / 2 * viewWidth, sy = (1 - tmpV.y) / 2 * viewHeight;
    let html = '';
    if (p.label > 0) {
      const col = p.tag === '詰まった！' ? '#ff6b6b' : p.tag === '正面…' ? '#c9c9c9' : p.tag ? '#ff9f1c' : (p.shot === 'jk' || p.shot === 'bjk') ? '#ff3b3b' : p.shot === 'sm' ? '#ff5fd2' : p.shot && p.shot[0] === 'b' ? '#5fd0ff' : '#ffd23f';
      html += `<div style="color:${col};opacity:${Math.min(1, p.label * 2)};transform:translate(${Math.round(Math.max(Math.min(105,viewWidth/2),Math.min(viewWidth-Math.min(105,viewWidth/2),sx))-sx)}px,${-(0.9 - p.label) * 20}px)">${p.serveSwing && (p.st ?? 9) < 1.2 ? p.tag : (SHOT_NAME[p.shot] || '').replace('ボレー', (p.volleyAt || '') + 'ボレー') + (p.tag ? ' ' + p.tag : '')}</div>`;
    }
    if (p === human) html += '<svg class="chev pMark" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
    else if (online && p.isHuman) html += `<div style="color:#fff;font-size:12px;opacity:.85">P${p.seat + 1}</div>`;
    else if (!online && p.char) html += `<div style="color:#fff;font-size:11px;opacity:.8">${p.char.name}</div>`;
    if(R.lastLabel!==html){el.innerHTML=html;R.lastLabel=html;}
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
  }
  if (ball) {
    ballMesh.position.set(ball.x, Math.max(0, ball.z) + 0.055, ball.y);
    trackBall(ball);
    ballBlob.position.set(ball.x, 0.05, ball.y);
    ballBlob.material.opacity = .68/(1+ball.z*1.3); ballBlob.scale.setScalar(1+ball.z*.42);
  }

  ballFx.tick(Math.min(.05,frameDt));
  if(VIEWER)placeCamera(0);
  for(const rig of rigs)playerDetail(rig,camera);
  claySpray.tick(Math.min(.05,frameDt));
  STAFF.updateBoard?.();
  guardFrameRate();
  updateBroadcast();
  aimSecondShadow(human||players[0]);
  drawCourt();
  updateMatchUI();
}

// A close lens for the motion viewer. Sample depth in metres so the ball,
// strings and hands stay crisp, even with a stand directly behind them.
// Match play keeps the original single render and native multisampling.
let closeLens;
function drawCourt(){
  const replayFocus=!VIEWER&&replay?.live&&!(replay.wait>0)&&replay.cameraRig?.focus;
  if(!(VIEWER&&vw.dist<7||replayFocus) || EDITOR || !renderer.capabilities.isWebGL2 || !rigs.length){
    renderer.render(scene,camera);
    return;
  }
  if(!closeLens){
    const depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
    const target=new THREE.WebGLRenderTarget(1,1,{depthTexture,stencilBuffer:false});
    const uniforms={
      colorTex:{value:target.texture},zTex:{value:depthTexture},
      lens:{value:new THREE.Vector4()},size:{value:new THREE.Vector2()}
    };
    const material=new THREE.ShaderMaterial({
      uniforms,depthWrite:false,depthTest:false,
      vertexShader:`
        varying vec2 coord;
        void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        uniform sampler2D colorTex,zTex;
        uniform vec4 lens;
        uniform vec2 size;
        varying vec2 coord;
        float blur(vec2 uv){
          float z=texture2D(zTex,uv).x;
          float invDist=mix(lens.x,lens.y,z);
          return smoothstep(.0,.84,1.-lens.z*invDist);
        }
        void main(){
          vec3 color=texture2D(colorTex,coord).rgb;
          float amount=blur(coord)*lens.w;
          if(amount>.02){
            vec3 sum=color*1.35;
            float weight=1.35;
            // Rotate by the golden angle. Reject nearby silhouettes to
            // avoid pulling skin and racket colours into the seats.
            vec2 dir=vec2(1.,0.);
            for(int i=0;i<16;i++){
              vec2 uv=coord+dir*size*amount*sqrt((float(i)+.5)/16.);
              float w=smoothstep(.02,.3,blur(uv));
              sum+=texture2D(colorTex,uv).rgb*w;
              weight+=w;
              dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
            }
            color=mix(color,sum/weight,smoothstep(.02,.31,amount));
          }
          gl_FragColor=vec4(color,1.);
        }
      `
    });
    const screen=new THREE.Scene();
    screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material));
    closeLens={target,uniforms,screen,cam:new THREE.Camera()};
  }
  const {target,uniforms,screen,cam}=closeLens;
  const px=Math.min(renderer.getPixelRatio()*1.5,2,Math.sqrt(1080000/Math.max(1,cv.clientWidth*cv.clientHeight)));
  const w=Math.max(1,Math.round(cv.clientWidth*px)),h=Math.max(1,Math.round(cv.clientHeight*px));
  target.setSize(w,h);
  const focus=replayFocus||vw.dist+((vw.portrait||vw.hands) ? .32 : 1.32);
  const aperture=replayFocus?.8:1-THREE.MathUtils.smoothstep(vw.dist,4.5,7);
  uniforms.lens.value.set(1/camera.near,1/camera.far,focus,aperture);
  const radius=replayFocus?.0062:Math.min(.009,.014/(vw.dist+.46));
  uniforms.size.value.set(radius*h/w,radius);
  renderer.setRenderTarget(target);
  renderer.render(scene,camera);
  renderer.setRenderTarget(null);
  renderer.render(screen,cam);
}
