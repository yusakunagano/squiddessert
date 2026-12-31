// The flight of the ball. The match, the look-ahead of the players and the aiming of every kick all use these same few lines,
// so a kick that is meant for a height arrives at that height.
export const PX=52.5,PZ=34,GW=3.66,GH=2.44,GD=2.1,BR=.11,G=9.81;
const hy=Math.hypot,cl=(x,a,b)=>x<a?a:x>b?b:x;
export const PD=.05;                                        // seconds between two points of a predicted path
/** air: drag, spin (Magnus) and gravity for dt seconds, velocity only */
export function air(b,dt){const s=hy(b.vx,b.vy,b.vz),kd=.0105*s,kw=.0042;const ax=kw*(b.wy*b.vz-b.wz*b.vy),ay=kw*(b.wz*b.vx-b.wx*b.vz),az=kw*(b.wx*b.vy-b.wy*b.vx);b.vx+=(-kd*b.vx+ax)*dt;b.vz+=(-kd*b.vz+az)*dt;b.vy+=(-kd*b.vy+ay-G)*dt;b.wy*=1-.25*dt}
/** grass: rolling friction */
export function roll(b,mu,dt){const s=hy(b.vx,b.vz);if(s>0){const n=Math.max(0,s-mu*G*dt-s*.10*dt);b.vx*=n/s;b.vz*=n/s}b.vy=0}
/** the ball meets the ground */
export function bounceY(b,wet){b.y=BR;if(b.vy<-.5){const v=-b.vy;b.vy*=-(wet?.50:.58);const h=hy(b.vx,b.vz)||1,f=Math.min(1.6,h*.14);b.vx*=1-f/h;b.vz*=1-f/h;if(b.vy<.55)b.vy=0;return v}b.vy=0;return 0}
const spin=(o,v,curl,back)=>{const s=hy(v[0],v[2])||1;o.wy=curl;o.wx=v[2]/s*back;o.wz=-v[0]/s*back};
/** launch velocity that carries the ball through (x,y,z): either at speed o.v (flat) or at launch angle o.ang (speed is found) */
export function flyTo(b,x,y,z,o){const dx=x-b.x,dz=z-b.z,d=hy(dx,dz)||.01,h=y-b.y,az0=Math.atan2(dx,dz),curl=o.curl||0,back=o.back||0;let v=o.v||20,e=o.ang,az=az0,t=0,best=null;const free=o.ang==null;
  if(free){const k=v*v,q=k*k-G*(G*d*d+2*h*k);e=q<0?.7:Math.atan((k-Math.sqrt(q))/(G*d))}else v=Math.sqrt(G*d*d/Math.max(.05,2*Math.cos(e)**2*(d*Math.tan(e)-h)));
  const S={};for(let i=0;i<9;i++){const V=[Math.sin(az)*Math.cos(e)*v,Math.sin(e)*v,Math.cos(az)*Math.cos(e)*v];Object.assign(S,{x:b.x,y:b.y,z:b.z,vx:V[0],vy:V[1],vz:V[2]});spin(S,V,curl,back);const ux=dx/d,uz=dz/d;let p=0,dt=.0085;t=0;let px=0,py=0,pl=0,l=0;
    while(p<d&&t<5){px=p;py=S.y;pl=l;air(S,dt);S.x+=S.vx*dt;S.y+=S.vy*dt;S.z+=S.vz*dt;t+=dt;p=(S.x-b.x)*ux+(S.z-b.z)*uz;l=(S.x-b.x)*uz-(S.z-b.z)*ux}
    const k=p>px?(d-px)/(p-px):1,ey=py+(S.y-py)*k-y,el=pl+(l-pl)*k;const m=Math.abs(ey)+Math.abs(el);if(!best||m<best.m)best={V,t:t-dt*(1-k),m};if(m<.006)break;
    az-=Math.atan2(el,d);if(free)e=cl(e-ey*Math.cos(e)**2/d,-1,.95);else v=cl(v-ey/Math.max(.3,G*d*d/(v**3*Math.cos(e)**2)),4,46)}
  return best}
/** speed along the ground so that the ball still has speed va after d metres, and the time that takes */
export function rollSpeed(d,va,mu){let v=va;const n=Math.max(1,Math.ceil(d/.2)),h=d/n;for(let i=0;i<n;i++){const a=(mu*G+.1*v)/Math.max(v,.5),w=v+a*h*.5;v+=(mu*G+.1*w)/Math.max(w,.5)*h}return v}
export function rollTime(v,d,mu){let t=0,p=0;while(p<d&&t<8){v-=(mu*G+.1*v)*.02;if(v<=.1)return 8;p+=v*.02;t+=.02}return t}
/** where a free ball will be, every PD seconds */
export function path(b,mu,wet,n=68){const S={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,wx:b.wx,wy:b.wy,wz:b.wz},L=[],h=PD/3;for(let i=0;i<n;i++){L.push([S.x,S.y,S.z]);for(let j=0;j<3;j++){if(S.y>BR+.004||Math.abs(S.vy)>.35)air(S,h);else roll(S,mu,h);S.x+=S.vx*h;S.y+=S.vy*h;S.z+=S.vz*h;if(S.y<BR)bounceY(S,wet)}}return L}
