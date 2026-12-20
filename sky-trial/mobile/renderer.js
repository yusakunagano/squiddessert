// WebGL 2 forward renderer. Keep draw state local to each pass and reuse GPU buffers.
Flight.Renderer=class {
 constructor(high,shadowSize){
  this.high=high;this.shadowSize=shadowSize;
  const canvas=this.domElement=document.createElement('canvas');
  const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl){document.getElementById('ldtx').textContent='WebGL 2 対応のブラウザで開いてください';throw Error('WebGL2 unavailable')}
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;touch-action:none';
  canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  this.programs=new Map();this.buffers=new WeakMap();this.vaos=new WeakMap();this.maps=new WeakMap();
  this.batches=new Map();this.particles=gl.createBuffer();this.billboard=new Flight.PlaneGeometry();
  this.mv=glMatrix.mat4.create();this.norm=glMatrix.mat3.create();this.lightVP=glMatrix.mat4.create();
  this.bias=new Float32Array([.5,0,0,0,0,.5,0,0,0,0,.5,0,.5,.5,.5,1]);
  this.projection=glMatrix.mat4.create();glMatrix.mat4.ortho(this.projection,-155,155,-155,155,1,850);
  this.info={render:{calls:0}};this.scale=1;this.samples=0;this.accum=0;this.fast=0;
  this.reefs=new Float32Array(24*3);this.nozzles=new Float32Array(8);this.viewport=new Float32Array(2);
  if(high)this.depth=this.target(shadowSize,shadowSize,true);
  gl.depthFunc(gl.LEQUAL);
  this.weather=this.noiseTile();
  if(high){
   this.crag=this.surfaceTile('crag');
   this.groundMap=this.surfaceTile('ground')
  }
 }
 // A neutral texel keeps the procedural materials visible while photos stream in.
 surfaceTile(name){
  const gl=this.gl,tile=gl.createTexture(),image=new Image();
  gl.bindTexture(gl.TEXTURE_2D,tile);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  image.onload=()=>{
   const prev=gl.getParameter(gl.TEXTURE_BINDING_2D);
   const flipped=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
   gl.bindTexture(gl.TEXTURE_2D,tile);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
   gl.generateMipmap(gl.TEXTURE_2D);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flipped);
   gl.bindTexture(gl.TEXTURE_2D,prev)
  };
  image.src='mobile/'+name+'.jpg';
  return tile
 }
 // Periodic noise with hardware filtering. Uses a separate seed from the game simulation.
 noiseTile(){
  const gl=this.gl,n=256,pixels=new Uint8Array(n*n*2);
  let state=7147;
  for(let i=0;i<pixels.length;i++){
   state=(Math.imul(1664525,state)+1013904223)>>>0;
   pixels[i]=state>>>24
  }
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,n,n,0,gl.RG,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return texture
 }
 target(w,h,depthOnly=false){
  const gl=this.gl,fb=gl.createFramebuffer(),texture=gl.createTexture();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,depthOnly?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h);
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,depthOnly?gl.NEAREST:gl.LINEAR);
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,depthOnly?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  let z=null;
  if(depthOnly){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
  else{
   z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z)
  }
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {fb,texture,w,h,dispose(){gl.deleteFramebuffer(fb);gl.deleteTexture(texture);if(z)gl.deleteRenderbuffer(z)}}
 }
 setSize(width,height){
  const maxPixels=this.high?2100000:860000;
  const ratio=Math.min(devicePixelRatio,this.high?2.5:1.5,Math.sqrt(maxPixels/(width*height)))*this.scale;
  const w=Math.max(4,Math.round(width*ratio)),h=Math.max(4,Math.round(height*ratio));
  this.domElement.width=w;this.domElement.height=h;this.viewport.set([w,h]);
  if(this.high){
   this.sceneBuffer?.dispose();this.glow?.dispose();this.mirror?.dispose();
   this.sceneBuffer=this.target(w,h);this.glow=this.target(w>>2,h>>2);this.mirror=this.target(w>>2,h>>2)
  }
 }
 // Short spikes during shader compilation or a tab switch must not cause oscillation.
 adapt(now){
  const ms=now-this.last;this.last=now;
  if(!(ms>0&&ms<160)||document.hidden)return;
  this.accum+=ms;if(++this.samples<60)return;
  const mean=this.accum/this.samples;this.accum=this.samples=0;
  const old=this.scale;
  this.fast=mean<19?this.fast+1:0;
  if(mean>29)this.scale=Math.max(.58,old-.12);
  if(this.fast>=3){this.fast=0;this.scale=Math.min(1,old+.06)}
  if(this.scale!==old)this.setSize(innerWidth,innerHeight)
 }
 program(vs,fs,defines=''){
  const gl=this.gl,lib=Flight.shading,key=defines+'|'+vs+'|'+fs;
  if(this.programs.has(key))return this.programs.get(key);
  const p=gl.createProgram();
  for(const [type,body] of [[gl.VERTEX_SHADER,lib.vertexHeader+vs],[gl.FRAGMENT_SHADER,lib.fragmentHeader+fs]]){
   const shader=gl.createShader(type);
   const src='#version 300 es\n'+defines+body.replace(/#include <\w+>/g,'');
   gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    const log=gl.getShaderInfoLog(shader),line=Number(log.match(/0:(\d+)/)?.[1]);
    throw Error(log+'\n'+src.split('\n').slice(line-3,line+3).join('\n'))
   }
   gl.attachShader(p,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const k=gl.getActiveUniform(p,i).name;u[k]=gl.getUniformLocation(p,k)
  }
  const result={p,u};this.programs.set(key,result);return result
 }
 variant(m,instanced,pass){
  const key=pass+(instanced?'I':'S');
  if(m.cache?.[key])return m.cache[key];
  const lib=Flight.shading;
  let flags=instanced?'#define USE_INSTANCING\n':'';
  const sh={vertexShader:lib.vertex,fragmentShader:lib.fragment,uniforms:{}};
  if(pass==='depth'){sh.vertexShader=lib.depthVertex;sh.fragmentShader='void main(){}'}
  else if(pass==='mirror'){sh.vertexShader=lib.mirrorVertex;sh.fragmentShader=lib.mirrorFragment}
  else if(m.isShaderMaterial){sh.vertexShader=m.vertexShader;sh.fragmentShader=m.fragmentShader;sh.uniforms=m.uniforms}
  else{
   if(this.high)flags+='#define SHADOWS\n';
   if(this.high&&m.relief)flags+='#define '+m.relief+'\n';
   if(m.isMeshBasicMaterial)flags+='#define UNLIT\n';
   if(m.vertexColors)flags+='#define VERTEX_TINT\n';
   for(const name in m.defines)flags+='#define '+name+'\n';
   m.onBeforeCompile?.(sh)
  }
  const program=this.program(sh.vertexShader,sh.fragmentShader,flags);
  m.cache??={};return m.cache[key]={program,custom:sh.uniforms}
 }
 bind(a,target){
  const gl=this.gl;
  let b=this.buffers.get(a);
  if(!b){
   b=gl.createBuffer();this.buffers.set(a,b);gl.bindBuffer(target,b);
   gl.bufferData(target,a.array,a.needsUpdate?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);a.needsUpdate=false;
   a.release=()=>{gl.deleteBuffer(b);this.buffers.delete(a)}
  }else{gl.bindBuffer(target,b);if(a.needsUpdate){gl.bufferSubData(target,0,a.array);a.needsUpdate=false}}
 }
 geometry(g,o){
  const gl=this.gl,inst=o?.instanceMatrix,key=inst||g;
  let vao=this.vaos.get(key);
  if(vao){
   gl.bindVertexArray(vao);
   if(inst?.needsUpdate)this.bind(inst,gl.ARRAY_BUFFER);
   if(g.attributes.position.needsUpdate)this.bind(g.attributes.position,gl.ARRAY_BUFFER);
   return
  }
  vao=gl.createVertexArray();this.vaos.set(key,vao);gl.bindVertexArray(vao);
  for(const [i,k] of ['position','normal','uv','color'].entries()){
   const a=g.attributes[k];if(!a)continue;
   this.bind(a,gl.ARRAY_BUFFER);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,a.size,gl.FLOAT,false,0,0)
  }
  if(g.index)this.bind(g.index,gl.ELEMENT_ARRAY_BUFFER);
  if(inst){
   this.bind(inst,gl.ARRAY_BUFFER);
   for(let i=4;i<8;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,64,(i-4)*16);gl.vertexAttribDivisor(i,1)}
  }
  const release=key.release;
  key.release=()=>{gl.deleteVertexArray(vao);this.vaos.delete(key);release?.()}
 }
 use(program){
  const gl=this.gl,{p,u}=program;
  if(this.current===p)return u;
  this.current=p;gl.useProgram(p);
  const c=this.camera;
  if(u.projectionMatrix)gl.uniformMatrix4fv(u.projectionMatrix,false,c.projection);
  if(u.viewMatrix)gl.uniformMatrix4fv(u.viewMatrix,false,c.view);
  if(u.cameraPosition)gl.uniform3fv(u.cameraPosition,c.position);
  if(u.lightVP)gl.uniformMatrix4fv(u.lightVP,false,this.lightVP);
  if(u.cragTile)this.sampler(u.cragTile,5,this.crag);
  if(u.groundTile)this.sampler(u.groundTile,6,this.groundMap);
  if(u.lightNoise)this.sampler(u.lightNoise,3,this.weather);
  if(u.climate)gl.uniform2f(u.climate,this.combat.transmission,this.combat.time);
  if(u['bursts[0]'])gl.uniform4fv(u['bursts[0]'],this.combat.lights);
  if(u.lightDir)gl.uniform3fv(u.lightDir,this.lightDir);
  if(u.shadowProjection)gl.uniformMatrix4fv(u.shadowProjection,false,this.sun.shadow.matrix);
  if(u.shadowDepth)this.sampler(u.shadowDepth,0,this.depth.texture);
  if(u.reflectionMap)this.sampler(u.reflectionMap,1,this.mirror.texture);
  if(u.renderSize)gl.uniform2fv(u.renderSize,this.viewport);
  if(u.weatherTile)this.sampler(u.weatherTile,3,this.weather);
  if(u.haze)gl.uniform3fv(u.haze,this.fog.color);
  if(u.keyLight){gl.uniform3fv(u.keyLight,this.sunlight);gl.uniform3fv(u.skyLight,this.ambient);gl.uniform3fv(u.groundLight,this.ground)}
  return u
 }
 sampler(location,unit,texture){
  const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(location,unit)
 }
 draw(item,pass){
  const {o,m,group}=item,g=o.geometry,gl=this.gl;
  const {program,custom}=this.variant(m,o.isInstancedMesh,pass);
  const u=this.use(program);
  if(u['reefs[0]'])gl.uniform3fv(u['reefs[0]'],this.reefs);
  if(u.modelMatrix)gl.uniformMatrix4fv(u.modelMatrix,false,o.matrixWorld);
  if(u.modelViewMatrix||u.normalMatrix){
   glMatrix.mat4.multiply(this.mv,this.camera.view,o.matrixWorld);
   if(u.modelViewMatrix)gl.uniformMatrix4fv(u.modelViewMatrix,false,this.mv);
   if(u.normalMatrix)gl.uniformMatrix3fv(u.normalMatrix,false,glMatrix.mat3.normalFromMat4(this.norm,this.mv)||this.norm)
  }
  if(u.paintMap){
   let map=this.maps.get(m.paintMap);
   if(!map){
    map=gl.createTexture();this.maps.set(m.paintMap,map);this.sampler(u.paintMap,4,map);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,m.paintMap);
    gl.generateMipmap(gl.TEXTURE_2D)
   }
   this.sampler(u.paintMap,4,map)
  }
  if(u.baseColor)gl.uniform3fv(u.baseColor,m.color);
  if(pass==='main'){
   if(m.transparent){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,m.blending?gl.ONE:gl.ONE_MINUS_SRC_ALPHA)}else gl.disable(gl.BLEND);
   gl.depthMask(m.depthWrite);gl.depthFunc(m.depthTest?gl.LEQUAL:gl.ALWAYS);
   if(u.emission){
    gl.uniform3fv(u.emission,m.emissive);gl.uniform1f(u.metal,m.metalness);
    gl.uniform1f(u.rough,m.roughness);gl.uniform1f(u.environment,m.envMapIntensity??.27)
   }
   if(u.opacity)gl.uniform1f(u.opacity,m.opacity);
   if(u.pointScale)gl.uniform1f(u.pointScale,(m.size||1)*this.viewport[1]*.5);
   if(u.fogRange)gl.uniform2f(u.fogRange,m.fog===false?1e7:this.fog.near,m.fog===false?2e7:this.fog.far);
   for(const k in custom){
    const loc=u[k];if(!loc)continue;
    const v=custom[k].value;
    if(typeof v==='number')gl.uniform1f(loc,v);
    else if(v?.length===16)gl.uniformMatrix4fv(loc,false,v);
    else if(v?.length===3)gl.uniform3fv(loc,v);
    else if(v?.length===2)gl.uniform2fv(loc,v);
    else if(v)this.sampler(loc,0,v)
   }
  }
  this.geometry(g,o);
  const mode=o.mode??gl.TRIANGLES;
  if(g.index)gl.drawElementsInstanced(mode,group?.count??g.index.count,gl.UNSIGNED_SHORT,(group?.start??0)*2,o.count??1);
  else gl.drawArrays(mode,0,g.attributes.position.count);
  this.info.render.calls++
 }
 batch(o){
  const m=o.material;if(!m.map)return;
  let batch=this.batches.get(m.map);
  if(!batch){batch={data:new Float32Array(12*128),count:0,add:m.blending};this.batches.set(m.map,batch)}
  const i=batch.count++*12;
  if(i===batch.data.length){const next=new Float32Array(i*2);next.set(batch.data);batch.data=next}
  const a=batch.data,w=o.matrixWorld;
  a[i]=w[12];a[i+1]=w[13];a[i+2]=w[14];a[i+3]=o.scale.x;
  a.set(m.color,i+4);a[i+7]=m.opacity;a[i+8]=m.rotation;a[i+9]=o.scale.y
 }
 sprites(){
  const gl=this.gl,lib=Flight.shading;
  this.spriteProgram??=this.program(lib.spriteVertex,lib.spriteFragment);
  const u=this.use(this.spriteProgram);
  this.geometry(this.billboard);gl.bindBuffer(gl.ARRAY_BUFFER,this.particles);
  for(let i=0;i<3;i++){
   gl.enableVertexAttribArray(8+i);gl.vertexAttribPointer(8+i,i===2?2:4,gl.FLOAT,false,48,i*16);gl.vertexAttribDivisor(8+i,1)
  }
  gl.enable(gl.BLEND);gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
  for(const [map,b] of this.batches){
   if(!b.count)continue;
   let tex=this.maps.get(map);
   if(!tex){
    tex=gl.createTexture();this.maps.set(map,tex);this.sampler(u.imageMap,2,tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,map.canvas);
    gl.generateMipmap(gl.TEXTURE_2D)
   }
   this.sampler(u.imageMap,2,tex);gl.blendFunc(gl.SRC_ALPHA,b.add?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
   gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.STREAM_DRAW,0,b.count*12);
   gl.drawElementsInstanced(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0,b.count);this.info.render.calls++;b.count=0
  }
 }
 begin(target){
  const gl=this.gl;this.current=null;gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target?.fb||null);gl.viewport(0,0,target?.w||this.viewport[0],target?.h||this.viewport[1]);
  gl.disable(gl.BLEND);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 }
 post(){
  const gl=this.gl,lib=Flight.shading;
  this.bloom??=this.program(lib.screenVertex,lib.screenFragment,'#define BLOOM\n');
  this.grade??=this.program(lib.screenVertex,lib.screenFragment);
  for(const glow of [true,false]){
   this.begin(glow?this.glow:null);gl.disable(gl.DEPTH_TEST);
   const u=this.use(glow?this.bloom:this.grade);
   this.sampler(u.sceneColor,0,this.sceneBuffer.texture);
   if(!glow){this.sampler(u.glowMap,1,this.glow.texture);gl.uniform1f(u.exposure,1.08)}
   if(!glow){
    // Project both hot jet axes into the post-process pass, even when banked.
    if(this.jet){
     const {mat4,vec3}=glMatrix,point=this.norm.subarray(0,3);
     mat4.multiply(this.mv,this.camera.projection,this.camera.view);
     mat4.multiply(this.mv,this.mv,this.jet.matrixWorld);
     for(let i=0;i<4;i++){
      vec3.set(point,i<2?-.52:.52,.05,i%2?5.6:2.8);
      vec3.transformMat4(point,point,this.mv);
      this.nozzles[i*2]=point[0]*.5+.5;this.nozzles[i*2+1]=point[1]*.5+.5;
     }
    }
    gl.uniform4fv(u.shock,this.combat.wave);
    gl.uniform3fv(u.sunScreen,this.combat.sun);
    gl.uniform4fv(u['jets[0]'],this.nozzles);
    gl.uniform1f(u.airflow,this.jet?this.airflow:0);
    gl.uniform1f(u.clock,performance.now()*.001)
   }
   const scale=glow?1.65:1;gl.uniform2f(u.texel,scale/this.viewport[0],scale/this.viewport[1]);
   gl.drawArrays(gl.TRIANGLES,0,3)
  }
 }
 render(scene,camera,sun,hemi){
  this.info.render.calls=0;this.camera=camera;this.sun=sun;this.fog=scene.fog;
  camera.updateView();scene.updateMatrixWorld();
  this.lightDir=sun.position.clone().sub(sun.target.position).normalize();
  this.combat.project(camera,this.lightDir);
  this.sunlight=sun.color.clone().multiplyScalar(sun.intensity);
  this.ambient=hemi.color.clone().multiplyScalar(hemi.intensity);
  this.ground=hemi.ground.clone().multiplyScalar(hemi.intensity);
  const solid=[],alpha=[],casters=[],mirrored=[];
  let water=false;
  const visit=o=>{
   if(!o.visible)return;
   // Segment matrices already contain world offsets. Skip distant sections behind the haze.
   if(o.userData.sectionEnd!==undefined&&camera.position[2]-o.userData.sectionEnd>this.fog.far+330)return;
   if(o.isSprite){this.batch(o);return}
   if(o.isMesh){
    const insert=(m,group)=>{
     if(!m?.visible||m.opacity<=0)return;
     const entry={o,m,group};
     (m.transparent?alpha:solid).push(entry);
     if(o.castShadow)casters.push(entry);
     if(m.uniforms.seaShadow&&Math.abs(o.position.z-camera.position.z)<500)water=true;
     if(o.castShadow&&o.isInstancedMesh&&!m.isShaderMaterial)mirrored.push(entry)
    };
    if(Array.isArray(o.material)){for(const part of o.geometry.groups)insert(o.material[part.index],part)}
    else insert(o.material)
   }
   for(const child of o.children)visit(child)
  };
  visit(scene);
  if(this.high){
   const {mat4}=glMatrix;
   mat4.lookAt(this.mv,sun.position,sun.target.position,[0,1,0]);
   mat4.multiply(this.lightVP,this.projection,this.mv);
   mat4.multiply(sun.shadow.matrix,this.bias,this.lightVP);
   sun.shadow.map=this.depth;
   this.begin(this.depth);
   for(const item of casters)this.draw(item,'depth');
   if(water){this.begin(this.mirror);for(const item of mirrored)this.draw(item,'mirror')}
  }
  this.begin(this.sceneBuffer);
  solid.sort((a,b)=>a.o.renderOrder-b.o.renderOrder);
  alpha.sort((a,b)=>a.o.renderOrder-b.o.renderOrder||a.o.matrixWorld[14]-b.o.matrixWorld[14]);
  for(const item of solid)this.draw(item,'main');
  for(const item of alpha)this.draw(item,'main');
  this.sprites();
  if(this.high)this.post()
 }
};
