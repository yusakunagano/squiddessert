// Decode static meshes once. Urban scenery is built from dimensions in metres.
Flight.loadAssets=async function(url,ready,progress,fail){
 try{
  const res=await fetch(url);
  if(!res.ok)throw Error('Asset HTTP '+res.status);
  const data=await res.arrayBuffer(),view=new DataView(data),bytes=view.getUint32(0,true);
  const [materials,nodes]=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,bytes)));
  const scene=new Flight.Group();
  const surfaces=materials.map(m=>{
   const {baseColorFactor,roughnessFactor,metallicFactor}=m.pbrMetallicRoughness||{};
   return new Flight.MeshStandardMaterial({name:m.name,color:new Flight.Color().setRGB(...(baseColorFactor||[1,1,1])),
    emissive:new Flight.Color().setRGB(...(m.emissiveFactor||[0,0,0])),metalness:metallicFactor??1,roughness:roughnessFactor??1,side:2})
  });
  for(const [name,parts,offset,scale] of nodes){
   const group=new Flight.Group();group.name=name;scene.add(group);
   if(offset)group.position.set(...offset);
   if(scale)group.scale.set(...scale);
   for(const [id,start,count,length,lo,span] of parts){
    let at=4+bytes+start;
    const g=new Flight.BufferGeometry(),p=new Float32Array(count*3),n=new Float32Array(count*3);
    for(let i=0;i<count;i++,at+=10)for(let j=0;j<3;j++){
     p[i*3+j]=lo[j]+span[j]*view.getUint16(at+j*2,true)/65535;
     n[i*3+j]=view.getInt8(at+6+j)/127
    }
    g.setAttribute('position',new Flight.BufferAttribute(p,3));
    g.setAttribute('normal',new Flight.BufferAttribute(n,3));
    g.setIndex(new Uint16Array(data,at,length));
    group.add(new Flight.Mesh(g,surfaces[id]))
   }
   progress({loaded:parts.at(-1)[1],total:data.byteLength})
  }
  const surface=(name,color)=>new Flight.MeshStandardMaterial({name,color,roughness:.72});
  const roof=surface('roof',0x666771);
  for(const [i,color] of [0x9099ad,0xc1b49b,0x50657e,0xa3a6ad].entries()){
   const b=new Flight.Group();b.name='bld_'+'abcd'[i];
   b.add(new Flight.Mesh(new Flight.BoxGeometry().translate(0,.5,0),surface(b.name+'_wall',color)),
    new Flight.Mesh(new Flight.BufferGeometry(),roof));scene.add(b)
  }
  for(const name of ['house_a','house_b']){
   const house=new Flight.Group();house.name=name;
   const g=new Flight.BufferGeometry();
   g.setAttribute('position',new Flight.Float32BufferAttribute([-.6,.7,-.7,.6,.7,-.7,0,1.15,-.7,-.6,.7,.7,.6,.7,.7,0,1.15,.7],3));
   g.setIndex([0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4]);g.computeVertexNormals();
   house.add(new Flight.Mesh(new Flight.BoxGeometry(1,.7,1.2).translate(0,.35,0),surface(name+'_wall',0xe6dccb)),
    new Flight.Mesh(g,surface(name+'_roof',name==='house_a'?0xa94832:0x4d5b73)));scene.add(house)
  }
  const tree=new Flight.Group();tree.name='tree';
  tree.add(new Flight.Mesh(new Flight.CylinderGeometry(.04,.085,.62,6).translate(0,.31,0),surface('trunk',0x513c29)));
  const crown=new Flight.SphereGeometry(.47,14,10),a=crown.attributes.position.array;
  for(let i=0;i<a.length;i+=3){
   const k=1+.13*Math.sin(32*a[i]+19*a[i+1])*Math.cos(27*a[i+2]);
   a[i]*=k;a[i+1]=a[i+1]*k*1.2+.84;a[i+2]*=k
  }
  crown.computeVertexNormals();tree.add(new Flight.Mesh(crown,surface('leaf',0x48632a)));scene.add(tree);
  ready({scene})
 }catch(e){console.error(e);fail(e)}
};
