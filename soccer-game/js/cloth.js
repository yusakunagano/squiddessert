// Tailoring: the shirt in the data ends like a leotard and clings to the body. Here it is cut below the chest and a loose skirt of cloth is
// sewn to the edge, down over the shorts; what is left of shirt and shorts is ironed so that no muscle shows through.
const cl=(x,a,b)=>x<a?a:x>b?b:x,sst=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const LEG=y=>.86*sst(1.08,HEM,y);
export const HEM=.875,CUT=1.15;
/** ref: Float32 positions of the pattern; pt: part of every vertex; I: index lists of the levels of detail; si, sw: skinning; B: bone names -> index */
export function tailor(ref,pt,I,si,sw,B){const n=pt.length/2,part=i=>pt[i*2],torso=i=>part(i)===2&&Math.abs(ref[i*3])<.245&&ref[i*3+1]<CUT;
  const cols=[],rows=[9,5,2],out=[];let m=n;
  I.forEach((ix,L)=>{const keep=[],E=new Map();for(let i=0;i<ix.length;i+=3){const t=[ix[i],ix[i+1],ix[i+2]];if(part(t[0])===2&&t.some(torso)){for(const[a,b]of[[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]])E.set(a+'_'+b,1);continue}keep.push(...t)}
    // edges of what is kept that touched the part cut away
    const next=new Map();for(let i=0;i<keep.length;i+=3)if(part(keep[i])===2)for(const[a,b]of[[keep[i],keep[i+1]],[keep[i+1],keep[i+2]],[keep[i+2],keep[i]]])if(E.has(b+'_'+a))next.set(a,b);
    let best=[];const seen=new Set();for(const s of next.keys()){if(seen.has(s))continue;const c=[];let v=s;while(v!==undefined&&!seen.has(v)){seen.add(v);c.push(v);v=next.get(v)}if(c.length>best.length)best=c}
    const R=rows[L],C=best.length,base=m;for(let r=0;r<R;r++)for(let c=0;c<C;c++)cols.push([best[c],(r+1)/R]);m+=R*C;const at=(r,c)=>r===0?best[c%C]:base+(r-1)*C+c%C;
    for(let r=0;r<R;r++)for(let c=0;c<C;c++){const a=at(r,c),b=at(r,c+1),d=at(r+1,c),e=at(r+1,c+1);keep.push(b,a,d,b,d,e)}out.push(new Uint32Array(keep))});
  const N=m,grow=(a,k,T)=>{const o=new T(N*k);o.set(a);return o};const pt2=grow(pt,2,Uint8Array),si2=grow(si,4,Uint8Array),sw2=grow(sw,4,Uint8Array);
  const col0=cols.map(([v,t])=>[v,t]);
  col0.forEach(([v,t],j)=>{const i=n+j;pt2[i*2]=2;pt2[i*2+1]=pt[v*2+1];const w={};for(let k=0;k<4;k++)w[si[v*4+k]]=(w[si[v*4+k]]||0)+sw[v*4+k]/255*(1-t);const y=ref[v*3+1]+(HEM-ref[v*3+1])*t,q=LEG(y),l=sst(-.09,.09,ref[v*3]*(1+.4*t));w[B.root]=(w[B.root]||0)+t*(1-q);w[B['upperleg01.L']]=(w[B['upperleg01.L']]||0)+t*q*l;w[B['upperleg01.R']]=(w[B['upperleg01.R']]||0)+t*q*(1-l);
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
  const fit=(p0,k=1,normal)=>{const p=new Float32Array(N*3);p.set(p0.subarray?p0.subarray(0,n*3):p0);const iron=(sel,times,amt)=>{const V=[];for(let i=0;i<n;i++)if(NB[i]&&!edge[i]&&sel(i))V.push(i);const o=new Float32Array(V.length*3);for(let q=0;q<times;q++){V.forEach((i,j)=>{let x=0,y=0,z=0,c=0;for(const b of NB[i])if(b<n){x+=p[b*3];y+=p[b*3+1];z+=p[b*3+2];c++}o[j*3]=x/c;o[j*3+1]=y/c;o[j*3+2]=z/c});V.forEach((i,j)=>{if(!normal)return;let s=0;for(let d=0;d<3;d++)s+=(o[j*3+d]-p[i*3+d])*normal[i*3+d]/127;for(let d=0;d<3;d++)p[i*3+d]+=s*normal[i*3+d]/127*amt})}};
    iron(i=>part(i)===3,10,.55);iron(i=>part(i)===2&&ref[i*3+1]<1.50&&Math.abs(ref[i*3])<.23,9,.5);
    // shorts: narrow at the waist, falling straight
    let sx=0,z0=9,z1=-9;for(let i=0;i<n;i++)if(part(i)===3){const y=ref[i*3+1],f=.96-.13*sst(.72,.88,y);p[i*3]*=f;if(y>HEM-.02&&y<HEM+.05){sx=Math.max(sx,Math.abs(p[i*3]));z0=Math.min(z0,p[i*3+2]);z1=Math.max(z1,p[i*3+2])}}
    const zc=(z0+z1)/2,rx=sx+.013,rz=(z1-z0)/2+.016;const hem=HEM*k;
    for(let i=0;i<n;i++)if(part(i)===3){const w=sst(HEM-.10,HEM-.02,ref[i*3+1]);if(!w)continue;const r=Math.hypot(p[i*3]/rx,(p[i*3+2]-zc)/rz),q=r>.85?1+(.85/r-1)*w:1;p[i*3]*=q;p[i*3+2]=zc+(p[i*3+2]-zc)*q}
    col0.forEach(([v,t],j)=>{const i=n+j,x=p[v*3],y=p[v*3+1],z=p[v*3+2];const a=Math.atan2(x/rx,(z-zc)/rz),e=t<.001?0:sst(-.25,1.05,t),w=1+.030*Math.sin(a*6+1.3)*t*t+.018*Math.sin(a*11+.4)*t*t;const hx=Math.sin(a)*rx*w,hz=zc+Math.cos(a)*rz*w;p[i*3]=x+(hx-x)*e;p[i*3+1]=y+(hem+.012*Math.sin(a*2+.6)-y)*t;p[i*3+2]=z+(hz-z)*e});
    if(!normal)return{p};const nn=new Float32Array(N*3);const M=new Float32Array(N*3);out.forEach((ix,L)=>{for(let i=0;i<ix.length;i+=3){const a=ix[i],b=ix[i+1],c=ix[i+2],q=pt2[a*2];if(q!==2&&q!==3||L&&a<n&&b<n&&c<n)continue;const ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2];const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const v of[a,b,c]){if(L&&v<n)continue;M[v*3]+=x;M[v*3+1]+=y;M[v*3+2]+=z}}});
    const o=new Int8Array(N*3);o.set(normal);for(let i=0;i<N;i++){const q=pt2[i*2];if(q!==2&&q!==3)continue;const l=Math.hypot(M[i*3],M[i*3+1],M[i*3+2]);if(l<1e-9)continue;for(let d=0;d<3;d++)o[i*3+d]=Math.round(M[i*3+d]/l*127)}return{p,n:o}};
  return{N,pt:pt2,si:si2,sw:sw2,I:out,cols:col0,fit}}
