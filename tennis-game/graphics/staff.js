// 線審・主審・ボールパーソン。形は models/staff.js（選手と同じ人体データを座る・ひざをつく・立つ姿勢で固めたもの）。
const STAFF={people:[]};
const STAFF_SKIN=['#dba67c','#cf9468','#b87a50','#85533a','#e3b48f'],STAFF_HAIR=['#2a211b','#4a3324','#7a5a3a','#1c1a1a'];
const staffShape=name=>{
  const src=window.STAFF_MESH?.[name];
  if(!src)return null;
  if(src.geometry)return src;
  const n=src.n,bytes=Uint8Array.from(atob(src.data),c=>c.charCodeAt(0)).buffer;
  const q=new Uint16Array(bytes,0,n*3),m=new Int8Array(bytes,n*6,n*3),extra=new Uint8Array(bytes,n*9,n*2);
  const p=new Float32Array(n*3),normal=new Float32Array(n*3),lo=[-1,-.8,-1];
  for(let i=0;i<n;i++)for(let c=0;c<3;c++){p[i*3+c]=lo[c]+q[c*n+i]/65535*2.8;normal[i*3+c]=m[c*n+i]/127;}
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normal,3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes,n*11+n%2,src.t*3),1));
  geometry.computeBoundingSphere();
  return Object.assign(src,{geometry,shade:extra.subarray(0,n),part:extra.subarray(n)});
};
const staffCloth=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:0});
// colours: top, skin, trousers, shoes, cap, hair, glasses, lips
function staffFigure(name,colours){
  const shape=staffShape(name),geometry=new THREE.BufferGeometry();
  const mesh=new THREE.Mesh(geometry,staffCloth);
  mesh.castShadow=true;
  if(!shape)return {mesh,dress(){}};
  geometry.setAttribute('position',shape.geometry.attributes.position);
  geometry.setAttribute('normal',shape.geometry.attributes.normal);
  geometry.setIndex(shape.geometry.index);
  geometry.boundingSphere=shape.geometry.boundingSphere;
  const tint=new THREE.BufferAttribute(new Float32Array(shape.n*3),3);
  geometry.setAttribute('color',tint);
  const dress=top=>{
    if(top)colours[0]=top;
    const rgb=colours.map(c=>new THREE.Color(c));
    for(let i=0;i<shape.n;i++){
      const c=rgb[shape.part[i]],s=shape.shade[i]/255;
      tint.setXYZ(i,c.r*s,c.g*s,c.b*s);
    }
    tint.needsUpdate=true;
  };
  dress();
  return {mesh,dress};
}
const staffPick=list=>list[Math.random()*list.length|0];
const staffChair=(()=>{
  let parts;
  return ()=>{
    const m=M('#2f343b',{roughness:.6}),g=new THREE.Group();
    parts??=[[.46,.04,.44,0,.385,.02],[.46,.36,.03,0,.66,.255],[.03,.385,.03,-.2,.19,-.17],[.03,.385,.03,.2,.19,-.17],[.03,.5,.03,-.2,.25,.25],[.03,.5,.03,.2,.25,.25]]
      .map(([w,h,d,x,y,z])=>new THREE.BoxGeometry(w,h,d).translate(x,y,z));
    for(const part of parts){const b=new THREE.Mesh(part,m);b.castShadow=b.receiveShadow=true;g.add(b);}
    return g;
  };
})();
// kind: judge sits on a chair, kid kneels by the net, runner stands at the back.
function staffPerson(kind){
  const g=new THREE.Group(),crew=kind!=='judge',skin=staffPick(STAFF_SKIN),hair=staffPick(STAFF_HAIR);
  const figure=staffFigure(crew?kind==='kid'?'kneel':'stand':'judge',crew
    ?['#4b3a7a',skin,'#23262d','#eeeeee','#f2f2f2',hair,'#15161a','#a8685a']
    :['#24345c',skin,'#e6e0cf','#e9e9e9','#ece6d6',hair,'#15161a','#a8685a']);
  if(crew)figure.mesh.scale.setScalar(kind==='kid'?.93:.95);
  else g.add(staffChair());
  g.add(figure.mesh);
  STAFF.people.push({g,kind,crew,dress:figure.dress});
  return g;
}
// 主審：審判台にコートの方を向いて座る
(function seatUmpire(){
  const u=staffFigure('umpire',['#24345c','#dba67c','#d9d2c0','#2a2522','#f2efe6','#3a2a1e','#15161a','#a8685a']).mesh;
  u.position.set(DW+1.3,1.925,0);u.rotation.y=Math.PI/2;scene.add(u);
  const card=new THREE.Mesh(new THREE.BoxGeometry(.16,.012,.22),M('#20242b',{roughness:.4}));
  card.position.set(-.015,.215,-.36);card.rotation.x=.55;u.add(card);
})();
