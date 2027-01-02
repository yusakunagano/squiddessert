// Minimal scene graph for SKY STRIKE. Distances are in world units, forward is -Z.
const Flight = (() => {
const {mat4,quat,vec3}=glMatrix;
const tau=Math.PI*2;
class Vector3 extends Float32Array {
 constructor(x=0,y=0,z=0){super(3);this.set(x,y,z)}
 get x(){return this[0]} set x(v){this[0]=v}
 get y(){return this[1]} set y(v){this[1]=v}
 get z(){return this[2]} set z(v){this[2]=v}
 set(x,y,z){this[0]=x;this[1]=y;this[2]=z;return this}
 setScalar(v){return this.set(v,v,v)}
 setY(y){this.y=y;return this}
 clone(){return new Vector3(...this)}
 copy(v){return vec3.copy(this,v)}
 add(v){return vec3.add(this,this,v)}
 sub(v){return vec3.subtract(this,this,v)}
 addScaledVector(v,s){return vec3.scaleAndAdd(this,this,v,s)}
 multiplyScalar(s){return vec3.scale(this,this,s)}
 subVectors(a,b){return vec3.subtract(this,a,b)}
 crossVectors(a,b){return vec3.cross(this,a,b)}
 distanceTo(a){return vec3.distance(this,a)}
 normalize(){return vec3.normalize(this,this)}
 lerp(v,t){return vec3.lerp(this,this,v,t)}
 applyAxisAngle(a,t){return vec3.transformQuat(this,this,quat.setAxisAngle(quat.create(),a,t))}
}
class Color extends Vector3 {
 constructor(v=0xffffff){super();this.set(v)}
 set(v){return typeof v==='number'?this.setRGB((v>>16&255)/255,(v>>8&255)/255,(v&255)/255):this.copy(v)}
 setRGB(r,g,b){return super.set(r,g,b)}
 getHexString(){return Array.from(this,x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')}
 clone(){return new Color(this)}
}
class Quaternion extends Float32Array {
 constructor(){super(4);this[3]=1}
 setFromAxisAngle(v,a){return quat.setAxisAngle(this,v,a)}
 setFromUnitVectors(a,b){return quat.rotationTo(this,a,b)}
}
class Matrix4 extends Float32Array {
 constructor(){super(16);mat4.identity(this)}
 compose(p,q,s){return mat4.fromRotationTranslationScale(this,q,p,s)}
 copy(m){return mat4.copy(this,m)}
 invert(){return mat4.invert(this,this)}
 multiplyMatrices(a,b){return mat4.multiply(this,a,b)}
 makeScale(x,y,z){return mat4.fromScaling(this,[x,y,z])}
}
const temp=quat.create(),up=[0,1,0],inverse=mat4.create();
class Group {
 constructor(){
  this.position=new Vector3();this.scale=new Vector3(1,1,1);this.rotation=new Vector3();this.quaternion=new Quaternion();
  this.visible=true;this.renderOrder=0;this.userData={};this.children=[];this.matrixWorld=new Matrix4();
 }
 add(...nodes){for(const o of nodes){if(o.parent)o.parent.remove(o);o.parent=this;this.children.push(o)}return this}
 remove(o){const i=this.children.indexOf(o);if(i!==-1){this.children.splice(i,1);o.parent=null}}
 traverse(fn){fn(this);for(const o of this.children)o.traverse(fn)}
 clone(){
  const o=this.isMesh?new Mesh(this.geometry,this.material):new Group();
  o.position.copy(this.position);o.rotation.copy(this.rotation);o.quaternion.set(this.quaternion);
  o.scale.copy(this.scale);o.name=this.name;o.visible=this.visible;o.renderOrder=this.renderOrder;
  for(const child of this.children)o.add(child.clone());return o
 }
 lookAt(x,y,z){
  const target=typeof x==='number'?[x,y,z]:x;
  if(this.isCamera){this.target.set(...target);return}
  this.quaternion.setFromUnitVectors([0,0,1],new Vector3(...target).sub(this.position).normalize());
 }
 rotateX(a){quat.rotateX(this.quaternion,this.quaternion,a)}
 updateMatrixWorld(){this.updateSelf();for(const o of this.children)o.updateMatrixWorld()}
 syncSelf(){if(this.parent)this.parent.syncSelf();this.updateSelf()}
 updateSelf(){
  const m=this.matrixWorld,r=this.rotation;
  quat.rotateX(temp,this.quaternion,r.x);quat.rotateY(temp,temp,r.y);quat.rotateZ(temp,temp,r.z);
  m.compose(this.position,temp,this.scale);
  if(this.parent)mat4.multiply(m,this.parent.matrixWorld,m)
 }
 localToWorld(v){this.syncSelf();return vec3.transformMat4(v,v,this.matrixWorld)}
 worldToLocal(v){this.syncSelf();return vec3.transformMat4(v,v,mat4.invert(inverse,this.matrixWorld))}
}
class PerspectiveCamera extends Group {
 constructor(fov,aspect,near,far){super();Object.assign(this,{fov,aspect,near,far,isCamera:true});this.target=new Vector3(0,0,-1);this.projection=new Matrix4();this.view=new Matrix4()}
 updateProjectionMatrix(){mat4.perspective(this.projection,this.fov*Math.PI/180,this.aspect,this.near,this.far)}
 updateView(){mat4.lookAt(this.view,this.position,this.target,up);if(this.bank){
  const c=Math.cos(this.bank),s=Math.sin(this.bank),v=this.view;
  for(let i=0;i<16;i+=4){const x=v[i],y=v[i+1];v[i]=x*c-y*s;v[i+1]=x*s+y*c}
 }}
}
class Fog {constructor(c,near,far){this.color=new Color(c);this.near=near;this.far=far}}
class HemisphereLight extends Group {constructor(color,ground,intensity){super();this.color=new Color(color);this.ground=new Color(ground);this.intensity=intensity}}
class DirectionalLight extends Group {constructor(color,intensity){super();this.target=new Group();this.color=new Color(color);this.intensity=intensity;this.shadow={matrix:new Matrix4()}}}
class Box3 {
 setFromObject(o){
  this.lo=[Infinity,Infinity,Infinity];this.hi=[-Infinity,-Infinity,-Infinity];
  const p=vec3.create();
  o.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position.array;
   for(let i=0;i<a.length;i+=3){
    vec3.set(p,a[i],a[i+1],a[i+2]);vec3.transformMat4(p,p,m.matrixWorld);
    vec3.min(this.lo,this.lo,p);vec3.max(this.hi,this.hi,p)
   }
  });return this
 }
 expandByScalar(k){for(let i=0;i<3;i++){this.lo[i]-=k;this.hi[i]+=k}return this}
 containsPoint(p){return this.lo.every((v,i)=>p[i]>=v&&p[i]<=this.hi[i])}
}
class BufferAttribute {
 constructor(array,size){this.array=array;this.size=size;this.count=array.length/size}
 getX(i){return this.array[i*this.size]}getY(i){return this.array[i*this.size+1]}getZ(i){return this.array[i*this.size+2]}
}
class Float32BufferAttribute extends BufferAttribute {constructor(a,s){super(new Float32Array(a),s)}}
class BufferGeometry {
 constructor(){this.attributes={};this.groups=[]}
 setAttribute(k,a){this.attributes[k]=a;return this}
 setIndex(a){this.index=new BufferAttribute(a instanceof Uint16Array?a:new Uint16Array(a),1);return this}
 addGroup(start,count,index){this.groups.push({start,count,index})}
 translate(x,y,z){const a=this.attributes.position.array;for(let i=0;i<a.length;i+=3){a[i]+=x;a[i+1]+=y;a[i+2]+=z}return this}
 rotateX(t){
  for(const k of ['position','normal']){const a=this.attributes[k]?.array;if(!a)continue;
   for(let i=1;i<a.length;i+=3){const y=a[i],z=a[i+1];a[i]=y*Math.cos(t)-z*Math.sin(t);a[i+1]=y*Math.sin(t)+z*Math.cos(t)}}
  return this
 }
 computeVertexNormals(){
  const p=this.attributes.position.array,n=new Float32Array(p.length),idx=this.index.array;
  const u=vec3.create(),v=vec3.create();
  for(let k=0;k<idx.length;k+=3){
   const a=idx[k]*3,b=idx[k+1]*3,c=idx[k+2]*3;
   for(let j=0;j<3;j++){u[j]=p[b+j]-p[a+j];v[j]=p[c+j]-p[a+j]}
   vec3.cross(u,u,v);for(let j=0;j<3;j++){n[a+j]+=u[j];n[b+j]+=u[j];n[c+j]+=u[j]}
  }
  for(let i=0;i<n.length;i+=3){const f=1/(Math.hypot(n[i],n[i+1],n[i+2])||1);for(let j=0;j<3;j++)n[i+j]*=f}
  this.setAttribute('normal',new BufferAttribute(n,3));return this
 }
 dispose(){this.release?.()}
}
class Surface extends BufferGeometry {
 constructor(){super();this.p=[];this.n=[];this.uv=[];this.ids=[]}
 patch(w,h,fn){
  const base=this.p.length/3;
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
   const u=i/w,v=j/h,[x,y,z,nx,ny,nz]=fn(u,v);
   this.p.push(x,y,z);this.n.push(nx,ny,nz);this.uv.push(u,v);
   if(i<w&&j<h){const k=base+j*(w+1)+i;this.ids.push(k,k+1,k+w+1,k+w+1,k+1,k+w+2)}
  }
 }
 finish(){for(const [k,a,s] of [['position',this.p,3],['normal',this.n,3],['uv',this.uv,2]])this.setAttribute(k,new Float32BufferAttribute(a,s));
  this.setIndex(this.ids);this.p=this.n=this.uv=this.ids=null}
}
class BoxGeometry extends Surface {
 constructor(x=1,y=1,z=1){super();for(const s of [-1,1]){
  this.patch(1,1,(u,v)=>[(u-.5)*x*s,(v-.5)*y,s*z/2,0,0,s]);
  this.patch(1,1,(u,v)=>[s*x/2,(v-.5)*y,(.5-u)*z*s,s,0,0]);
  this.patch(1,1,(u,v)=>[(u-.5)*x,s*y/2,(.5-v)*z*s,0,s,0])
 }this.finish()}
}
class PlaneGeometry extends Surface {constructor(w=1,h=1,a=1,b=1){super();this.patch(a,b,(u,v)=>[(u-.5)*w,(v-.5)*h,0,0,0,1]);this.finish()}}
class SphereGeometry extends Surface {
 constructor(r=1,w=24,h=12,start=0,len=tau,top=0,arc=Math.PI){super();
  this.patch(w,h,(u,v)=>{const a=start+len*u,b=top+arc*v,x=Math.sin(b)*Math.cos(a),y=Math.cos(b),z=Math.sin(b)*Math.sin(a);return [r*x,r*y,r*z,x,y,z]});this.finish()}
}
class CylinderGeometry extends Surface {
 constructor(a,b,h,w=12,rows=1,open=false){super();
  this.patch(w,rows,(u,v)=>{const r=b+v*(a-b),x=Math.cos(u*tau),z=-Math.sin(u*tau);return [r*x,h*(v-.5),r*z,x,(b-a)/h,z]});
  if(!open)for(const s of [-1,1])this.patch(w,1,(u,v)=>{const r=(s>0?a:b)*v;return [r*Math.cos(u*tau),h*s/2,r*s*Math.sin(u*tau),0,s,0]});
  this.finish()}
}
class ConeGeometry extends CylinderGeometry {constructor(r,h,n){super(0,r,h,n)}}
class RingGeometry extends Surface {constructor(a,b,n=32,h=1){super();this.patch(n,h,(u,v)=>{const r=a+(b-a)*v;return [r*Math.cos(u*tau),r*Math.sin(u*tau),0,0,0,1]});this.finish()}}
class TorusGeometry extends Surface {constructor(r,t,h,w){super();this.patch(w,h,(u,v)=>{const x=Math.cos(u*tau),y=Math.sin(u*tau),z=Math.sin(v*tau),c=Math.cos(v*tau);return [(r+t*c)*x,(r+t*c)*y,t*z,x*c,y*c,z]});this.finish()}}
class CatmullRomCurve3 {
 constructor(p,loop){this.p=p;this.loop=loop}
 getPoint(t){
  const n=this.p.length,f=t*(this.loop?n:n-1),i=Math.floor(f),s=f-i;
  const at=k=>this.p[this.loop?(k+n)%n:Math.min(n-1,Math.max(0,k))];
  return new Vector3().addScaledVector(at(i-1),-s*(1-s)**2/2).addScaledVector(at(i),1-2.5*s*s+1.5*s**3)
   .addScaledVector(at(i+1),s/2+2*s*s-1.5*s**3).addScaledVector(at(i+2),(s-1)*s*s/2)
 }
 getTangent(t){return this.getPoint(Math.min(1,t+.0001)).sub(this.getPoint(Math.max(0,t-.0001))).normalize()}
}
class Material {
 constructor(opts={}){
  Object.assign(this,{visible:true,opacity:1,metalness:0,roughness:.85,depthWrite:true,depthTest:true,rotation:0,userData:{},uniforms:{}},opts);
  this.color=new Color(opts.color);this.emissive=new Color(opts.emissive??0)
 }
 clone(){const o=new this.constructor(this);o.cache=null;o.uniforms=Object.fromEntries(Object.entries(this.uniforms).map(([k,v])=>[k,{value:v.value}]));return o}
 dispose(){}
}
class MeshStandardMaterial extends Material {isMeshStandardMaterial=true}
class MeshBasicMaterial extends Material {isMeshBasicMaterial=true}
class ShaderMaterial extends Material {isShaderMaterial=true}
class CanvasTexture {constructor(canvas){this.canvas=canvas}}
class Mesh extends Group {
 constructor(geometry,material){super();this.geometry=geometry;this.material=material;this.isMesh=true}
}
class InstancedMesh extends Mesh {
 constructor(g,m,count){super(g,m);this.isInstancedMesh=true;this.count=count;this.instanceMatrix=new BufferAttribute(new Float32Array(16*count),16)}
 setMatrixAt(k,m){this.instanceMatrix.array.set(m,k*16);this.instanceMatrix.needsUpdate=true}
 dispose(){this.instanceMatrix.release?.()}
}
const quad=new PlaneGeometry();
class Sprite extends Mesh {constructor(m){super(quad,m);this.isSprite=true}}
class Points extends Mesh {mode=0}
class LineSegments extends Mesh {mode=1}
return {Vector3,Color,Quaternion,Matrix4,Group,Scene:Group,PerspectiveCamera,Fog,HemisphereLight,DirectionalLight,Box3,BufferAttribute,Float32BufferAttribute,BufferGeometry,BoxGeometry,PlaneGeometry,SphereGeometry,CylinderGeometry,ConeGeometry,RingGeometry,TorusGeometry,CatmullRomCurve3,MeshStandardMaterial,MeshLambertMaterial:Material,MeshBasicMaterial,LineBasicMaterial:MeshBasicMaterial,PointsMaterial:MeshBasicMaterial,ShaderMaterial,CanvasTexture,Mesh,InstancedMesh,Sprite,SpriteMaterial:MeshBasicMaterial,Points,LineSegments,DoubleSide:2,BackSide:1,AdditiveBlending:1,NormalBlending:0};
})();
