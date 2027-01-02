// Tailoring: the shirt in the data ends like a leotard and clings to the body. Here it is cut below the chest and a loose skirt of cloth is
// sewn to the edge, down over the shorts; the sleeves get a loose end of their own with an even hem; what is left of shirt and shorts is ironed so that no muscle shows through.
const cl=(x,a,b)=>x<a?a:x>b?b:x,sst=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const LEG=y=>.70*sst(1.08,HEM,y);
export const HEM=.875,CUT=1.15,SLEEVE=.80,SCUT=.44; // sleeves: end and seam as parts of the way from shoulder to elbow
/** the arm of a body as a frame: s side, A its left shoulder and elbow */
const frame=A=>{const u=A[1].map((x,i)=>x-A[0][i]),len=Math.hypot(...u);u.forEach((x,i)=>u[i]=x/len);const e=[u[1],-u[0],0],l=Math.hypot(...e);e.forEach((x,i)=>e[i]=x/l);const f=[u[1]*e[2]-u[2]*e[1],u[2]*e[0]-u[0]*e[2],u[0]*e[1]-u[1]*e[0]];return{o:A[0],u,e,f,len}};
const polar=(F,x,y,z)=>{const d=[x-F.o[0],y-F.o[1],z-F.o[2]],a=d[0]*F.u[0]+d[1]*F.u[1]+d[2]*F.u[2],p=d[0]*F.e[0]+d[1]*F.e[1]+d[2]*F.e[2],q=d[0]*F.f[0]+d[1]*F.f[1]+d[2]*F.f[2];return[a/F.len,Math.hypot(p,q),Math.atan2(q,p)]};
/** ref: Float32 positions of the pattern; pt: part of every vertex; I: index lists of the levels of detail; si, sw: skinning; B: bone names -> index */
export function tailor(ref,pt,I,si,sw,B,RA){const n=pt.length/2,part=i=>pt[i*2],torso=i=>part(i)===2&&Math.abs(ref[i*3])<.245&&ref[i*3+1]<CUT,RFr=frame(RA),onArm=(i,s)=>{if(part(i)!==2||ref[i*3]*s<.19)return false;const[a,r]=polar(RFr,ref[i*3]*s,ref[i*3+1],ref[i*3+2]);return r<.1&&a>SCUT&&a<1.2};
  const cols=[],rows=[9,5,2],srow=[6,3,1],out=[];let m=n;
  I.forEach((ix,L)=>{const keep=[],Es=[new Map(),new Map(),new Map()];for(let i=0;i<ix.length;i+=3){const t=[ix[i],ix[i+1],ix[i+2]],k=part(t[0])!==2?-1:t.some(torso)?0:t.some(v=>onArm(v,1))?1:t.some(v=>onArm(v,-1))?2:-1;if(k>=0){for(const[a,b]of[[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]])Es[k].set(a+'_'+b,1);continue}keep.push(...t)}
   const K0=keep.length;Es.forEach((E,kind)=>{
    // edges of what is kept that touched the part cut away
    const next=new Map();for(let i=0;i<K0;i+=3)if(part(keep[i])===2)for(const[a,b]of[[keep[i],keep[i+1]],[keep[i+1],keep[i+2]],[keep[i+2],keep[i]]])if(E.has(b+'_'+a))next.set(a,b);
    let best=[];const seen=new Set();for(const s of next.keys()){if(seen.has(s))continue;const c=[];let v=s;while(v!==undefined&&!seen.has(v)){seen.add(v);c.push(v);v=next.get(v)}if(c.length>best.length)best=c}
    const R=kind?srow[L]:rows[L],C=best.length,base=m;for(let r=0;r<R;r++)for(let c=0;c<C;c++)cols.push([best[c],(r+1)/R,kind?3-2*kind:0]);m+=R*C;const at=(r,c)=>r===0?best[c%C]:base+(r-1)*C+c%C;
    for(let r=0;r<R;r++)for(let c=0;c<C;c++){const a=at(r,c),b=at(r,c+1),d=at(r+1,c),e=at(r+1,c+1);keep.push(b,a,d,b,d,e)}});out.push(new Uint32Array(keep))});
  const N=m,grow=(a,k,T)=>{const o=new T(N*k);o.set(a);return o};const pt2=grow(pt,2,Uint8Array),si2=grow(si,4,Uint8Array),sw2=grow(sw,4,Uint8Array);
  const col0=cols.map(c=>[...c]);
  col0.forEach(([v,t,s],j)=>{const i=n+j;pt2[i*2]=2;pt2[i*2+1]=pt[v*2+1];const w={};for(let k=0;k<4;k++)w[si[v*4+k]]=(w[si[v*4+k]]||0)+sw[v*4+k]/255*(1-t);if(s){const b=B['upperarm02.'+(s>0?'L':'R')];w[b]=(w[b]||0)+t;pack(w,i);return}const y=ref[v*3+1]+(HEM-ref[v*3+1])*t,q=LEG(y),l=sst(-.09,.09,ref[v*3]*(1+.4*t));w[B.root]=(w[B.root]||0)+t*(1-q);w[B['upperleg01.L']]=(w[B['upperleg01.L']]||0)+t*q*l;w[B['upperleg01.R']]=(w[B['upperleg01.R']]||0)+t*q*(1-l);
    pack(w,i)});
  function pack(w,i){const e=Object.entries(w).sort((a,b)=>b[1]-a[1]).slice(0,4),S=e.reduce((a,x)=>a+x[1],0);let left=255;e.forEach(([b,x],k)=>{const u=k===e.length-1?left:Math.min(left,Math.round(x/S*255));left-=u;si2[i*4+k]=+b;sw2[i*4+k]=u});for(let k=e.length;k<4;k++)si2[i*4+k]=sw2[i*4+k]=0}
  // the top of the shorts hangs on the same bones as the shirt over it, so the one never comes through the other
  for(let i=0;i<n;i++)if(part(i)===3){const y=ref[i*3+1],k=sst(HEM-.10,HEM-.03,y);if(k<=0)continue;const w={},q=LEG(y),l=sst(-.09,.09,ref[i*3]);for(let j=0;j<4;j++)w[si[i*4+j]]=(w[si[i*4+j]]||0)+sw[i*4+j]/255*(1-k);
    for(const[b,x]of[[B.root,1-q],[B['upperleg01.L'],q*l],[B['upperleg01.R'],q*(1-l)]])w[b]=(w[b]||0)+x*k;pack(w,i)}
  // neighbours, to iron with
  const nb=Array.from({length:N},()=>null),I0=out[0];for(let i=0;i<I0.length;i+=3)for(let k=0;k<3;k++){const a=I0[i+k],b=I0[i+(k+1)%3];if(pt2[a*2]!==2&&pt2[a*2]!==3)continue;(nb[a]??=new Set()).add(b);(nb[b]??=new Set()).add(a)}
  const cnt=new Map();for(let i=0;i<I0.length;i+=3)for(let k=0;k<3;k++){const a=I0[i+k],b=I0[i+(k+1)%3],q=a<b?a+'_'+b:b+'_'+a;cnt.set(q,(cnt.get(q)||0)+1)}const edge=new Uint8Array(N);for(const[q,c]of cnt)if(c===1)for(const v of q.split('_'))edge[+v]=1;
  const NB=nb.map(s=>s&&[...s]);
  /** dresses one body: p positions, hip the height of its hip joint against the pattern's */
  const fit=(p0,k=1,normal,A=RA)=>{const Fr=frame(A);const p=new Float32Array(N*3);p.set(p0.subarray?p0.subarray(0,n*3):p0);const iron=(sel,times,amt)=>{const V=[];for(let i=0;i<n;i++)if(NB[i]&&!edge[i]&&sel(i))V.push(i);const o=new Float32Array(V.length*3);for(let q=0;q<times;q++){V.forEach((i,j)=>{let x=0,y=0,z=0,c=0;for(const b of NB[i])if(b<n){x+=p[b*3];y+=p[b*3+1];z+=p[b*3+2];c++}o[j*3]=x/c;o[j*3+1]=y/c;o[j*3+2]=z/c});V.forEach((i,j)=>{if(!normal)return;let s=0;for(let d=0;d<3;d++)s+=(o[j*3+d]-p[i*3+d])*normal[i*3+d]/127;for(let d=0;d<3;d++)p[i*3+d]+=s*normal[i*3+d]/127*amt})}};
    iron(i=>part(i)===3,10,.55);iron(i=>part(i)===2&&ref[i*3+1]<1.50&&Math.abs(ref[i*3])<.23,9,.5);
    if(normal)for(let i=0;i<n;i++)if(part(i)===2&&Math.abs(ref[i*3])<.24&&ref[i*3+1]<1.46){const y=ref[i*3+1],d=.019*sst(1.45,1.17,y)+.004*sst(1.46,1.38,y);p[i*3]+=normal[i*3]/127*d;p[i*3+2]+=normal[i*3+2]/127*d}
    // shorts: narrow at the waist, falling straight
    let sx=0,z0=9,z1=-9;for(let i=0;i<n;i++)if(part(i)===3){const y=ref[i*3+1],f=.96-.13*sst(.72,.88,y);p[i*3]*=f;if(y>HEM-.02&&y<HEM+.05){sx=Math.max(sx,Math.abs(p[i*3]));z0=Math.min(z0,p[i*3+2]);z1=Math.max(z1,p[i*3+2])}}
    // the legs fall straight from the hip, a little wider at the hem than at the seat: what the data flares like a skirt is taken in
    {const B=24,y0=.62,dy=.34/B,O=new Float32Array(B+1);let W=0;for(let i=0;i<n;i++)if(part(i)===3){const y=ref[i*3+1],b=Math.round((y-y0)/dy),x=Math.abs(p[i*3]);if(b>=0&&b<=B)O[b]=Math.max(O[b],x);if(y>.86&&y<.90)W=Math.max(W,x)}
     const at=y=>{const q=cl((y-y0)/dy,0,B-.001),b=q|0;let a=O[b]||O[b+1],c=O[b+1]||a;return a+(c-a)*(q-b)};
     for(let i=0;i<n;i++)if(part(i)===3){const y=ref[i*3+1],k=sst(HEM+.01,HEM-.05,y);if(!k)continue;const cx=W*.60,x=Math.abs(p[i*3]),T=W*(1.07+.09*sst(.88,.70,y)),f=cl((T-cx)/Math.max(.03,at(y)-cx),.4,1.5);if(x>cx)p[i*3]=Math.sign(p[i*3])*(cx+(x-cx)*(1+(f-1)*k));const zm=.026;p[i*3+2]=zm+(p[i*3+2]-zm)*(1-.11*k)}}
    const zc=(z0+z1)/2,rx=sx+.007,rz=(z1-z0)/2+.013;const hem=HEM*k;
    for(let i=0;i<n;i++)if(part(i)===3){const w=sst(HEM-.10,HEM-.02,ref[i*3+1]);if(!w)continue;const r=Math.hypot(p[i*3]/rx,(p[i*3+2]-zc)/rz),q=r>.85?1+(.85/r-1)*w:1;p[i*3]*=q;p[i*3+2]=zc+(p[i*3+2]-zc)*q}
    col0.forEach(([v,t,s],j)=>{const i=n+j,x=p[v*3],y=p[v*3+1],z=p[v*3+2];
      if(s){const[a,r,h]=polar(Fr,x*s,y,z),a1=a+(SLEEVE-a)*t,R=r+(.0665+.0045*Math.sin(h*2+1)+.0028*Math.sin(h*5+s)-r)*sst(-.1,.9,t)+.0022*Math.sin(h*3+t*5)*Math.sin(t*3.14),c=Math.cos(h)*R,d=Math.sin(h)*R,L=a1*Fr.len;p[i*3]=s*(Fr.o[0]+Fr.u[0]*L+Fr.e[0]*c+Fr.f[0]*d);p[i*3+1]=Fr.o[1]+Fr.u[1]*L+Fr.e[1]*c+Fr.f[1]*d;p[i*3+2]=Fr.o[2]+Fr.u[2]*L+Fr.e[2]*c+Fr.f[2]*d;return}
      const a=Math.atan2(x/rx,(z-zc)/rz),e=t<.001?0:sst(-.25,1.05,t),w=1+.030*Math.sin(a*6+1.3)*t*t+.018*Math.sin(a*11+.4)*t*t;const hx=Math.sin(a)*rx*w,hz=zc+Math.cos(a)*rz*w;p[i*3]=x+(hx-x)*e;p[i*3+1]=y+(hem+.012*Math.sin(a*2+.6)-y)*t;p[i*3+2]=z+(hz-z)*e});
    if(!normal)return{p};const nn=new Float32Array(N*3);const M=new Float32Array(N*3);out.forEach((ix,L)=>{for(let i=0;i<ix.length;i+=3){const a=ix[i],b=ix[i+1],c=ix[i+2],q=pt2[a*2];if(q!==2&&q!==3||L&&a<n&&b<n&&c<n)continue;const ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2];const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const v of[a,b,c]){if(L&&v<n)continue;M[v*3]+=x;M[v*3+1]+=y;M[v*3+2]+=z}}});
    const o=new Int8Array(N*3);o.set(normal);for(let i=0;i<N;i++){const q=pt2[i*2];if(q!==2&&q!==3)continue;const l=Math.hypot(M[i*3],M[i*3+1],M[i*3+2]);if(l<1e-9)continue;for(let d=0;d<3;d++)o[i*3+d]=Math.round(M[i*3+d]/l*127)}return{p,n:o}};
  return{N,pt:pt2,si:si2,sw:sw2,I:out,cols:col0,fit}}
