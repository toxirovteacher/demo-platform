/* ================= SHEET VISION CORE (no DOM) =================
   Reads the A4 answer sheet: 4 corner squares + an orientation bar, a 5-digit ID grid (10 rows),
   35 A–D question rows in 3 columns, and 10 write-in boxes (36–45) that the teacher marks by eye.
   Layout comes from geo.json (mm, sheet coordinates, y downwards). One sheet per photo. */
const GEO={"W":210.0,"H":297.0,"S":6,"r":2.4,"sq":8.0,"corner":[[14,14],[196,14],[196,283],[14,283]],"bar":[24.0,11.5,66.0,16.5],"blocks":[{"key":"id","X":[28.0,35.2,42.4,49.6,56.8],"Y":[62.0,68.4,74.8,81.2,87.6,94.0,100.4,106.8,113.2,119.6],"group":"col","labels":"0123456789"},{"key":"q1","X":[36.0,43.0,50.0,57.0],"Y":[140.0,147.2,154.4,161.6,168.8,176.0,183.2,190.4,197.6,204.8,212.0,219.2],"group":"row","labels":"ABCD","first":1},{"key":"q2","X":[93.0,100.0,107.0,114.0],"Y":[140.0,147.2,154.4,161.6,168.8,176.0,183.2,190.4,197.6,204.8,212.0,219.2],"group":"row","labels":"ABCD","first":13},{"key":"q3","X":[150.0,157.0,164.0,171.0],"Y":[140.0,147.2,154.4,161.6,168.8,176.0,183.2,190.4,197.6,204.8,212.0],"group":"row","labels":"ABCD","first":25}],"idBox":[24.6,46.0,60.2,54.5],"nameBox":[37.0,24.0,140.0,33.5],"groupBox":[157.0,24.0,188.0,33.5],"open":[[30.0,235.0,100.0,243.0],[30.0,244.4,100.0,252.4],[30.0,253.8,100.0,261.8],[30.0,263.2,100.0,271.2],[30.0,272.6,100.0,280.6],[116.0,235.0,186.0,243.0],[116.0,244.4,186.0,252.4],[116.0,253.8,186.0,261.8],[116.0,263.2,186.0,271.2],[116.0,272.6,186.0,280.6]],"nQ":35,"nOpen":10};
const OMR=(function(){
'use strict';
const G=GEO,S=G.S,PW=Math.round(G.W*S),PH=Math.round(G.H*S),R=G.r;
const BLOCKS=G.blocks.map(b=>({key:b.key,X:b.X,Y:b.Y,group:b.group,labels:b.labels,first:b.first||0,
  px:b.X[1]-b.X[0],py:b.Y[1]-b.Y[0]}));
const UNITS=[],UB=[];      // a unit = one row of bubbles inside one block; they move together when fitting
BLOCKS.forEach((B,b)=>{UB.push(UNITS.length);B.Y.forEach((y,i)=>UNITS.push({b,i,p:B.X.map(x=>[x,y]),cx:(B.X[0]+B.X[B.X.length-1])/2}));});
const NQ=G.nQ;
const R_IN=R*.58,PAPER=[R+.3,R+.72],OUT=R+.55;
const ANG=[0,30,60,120,150,180,210,240,300,330].map(a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)]);

/* ---------- generic image tools ---------- */
function adaptive(g,w,h,win,ratio){
  const W=w+1,I=new Uint32Array(W*(h+1));              // sums stay below 2^32 for photos under 16 megapixels (the app downsizes first)
  for(let y=0;y<h;y++){let r=0;const o=y*w,a=(y+1)*W,b=y*W;for(let x=0;x<w;x++){r+=g[o+x];I[a+x+1]=I[b+x+1]+r;}}
  const m=new Uint8Array(w*h),r=win>>1;
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
    for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
      const s=I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0];
      if(g[y*w+x]*(x1-x0)*(y1-y0)<s*ratio)m[y*w+x]=1;}}
  return m;
}
function components(mask,w,h,minA,maxA){
  const seen=new Uint8Array(w*h),st=new Int32Array(w*h),out=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i0=y*w+x;if(!mask[i0]||seen[i0])continue;
    let sp=0;st[sp++]=i0;seen[i0]=1;let a=0,sx=0,sy=0,x0=x,x1=x,y0=y,y1=y;
    while(sp){const p=st[--sp],px=p%w,py=(p-px)/w;a++;sx+=px;sy+=py;
      if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py;
      if(px>0&&mask[p-1]&&!seen[p-1]){seen[p-1]=1;st[sp++]=p-1;}
      if(px<w-1&&mask[p+1]&&!seen[p+1]){seen[p+1]=1;st[sp++]=p+1;}
      if(py>0&&mask[p-w]&&!seen[p-w]){seen[p-w]=1;st[sp++]=p-w;}
      if(py<h-1&&mask[p+w]&&!seen[p+w]){seen[p+w]=1;st[sp++]=p+w;}}
    if(a>=minA&&a<=maxA){const bw=x1-x0+1,bh=y1-y0+1;out.push({x0,x1,y0,y1,a,cx:sx/a,cy:sy/a,f:a/(bw*bh),asp:bw/bh});}
  }
  return out;
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function homography(s,d){
  const A=[];
  for(let i=0;i<4;i++){const[x,y]=s[i],[u,v]=d[i];A.push([x,y,1,0,0,0,-u*x,-u*y,u]);A.push([0,0,0,x,y,1,-v*x,-v*y,v]);}
  for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];
    if(Math.abs(A[c][c])<1e-12)return null;
    for(let r=0;r<8;r++){if(r===c)continue;const f=A[r][c]/A[c][c];for(let k=c;k<9;k++)A[r][k]-=f*A[c][k];}}
  const h=[];for(let i=0;i<8;i++)h.push(A[i][8]/A[i][i]);h.push(1);return h;
}
function applyH(H,x,y){const w=H[6]*x+H[7]*y+1;return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w];}
function bil(g,w,h,u,v){if(u<0||v<0||u>=w-1||v>=h-1)return 255;const x=u|0,y=v|0,fx=u-x,fy=v-y,p=y*w+x,a=g[p],b=g[p+1],c=g[p+w],d=g[p+w+1];return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy;}

/* ---------- the corner squares ---------- */
function blobs(g,w,h){
  const win=Math.max(25,(Math.min(w,h)/8)|0)|1;
  const mask=adaptive(g,w,h,win,.68);
  return components(mask,w,h,Math.max(12,w*h*.00003),w*h*.03).filter(c=>c.asp>.6&&c.asp<1.67&&c.f>.48);
}
function quadOrder(p){
  const cx=(p[0][0]+p[1][0]+p[2][0]+p[3][0])/4,cy=(p[0][1]+p[1][1]+p[2][1]+p[3][1])/4;
  const o=p.map((q,i)=>[q,i]).sort((a,b)=>Math.atan2(a[0][1]-cy,a[0][0]-cx)-Math.atan2(b[0][1]-cy,b[0][0]-cx));
  let k=0,m=1e9;o.forEach((q,i)=>{const s=q[0][0]+q[0][1];if(s<m){m=s;k=i;}});
  return [o[k],o[(k+1)%4],o[(k+2)%4],o[(k+3)%4]];
}
const FW=G.corner[1][0]-G.corner[0][0],FH=G.corner[3][1]-G.corner[0][1];
const FRAME=FW*FH/(G.sq*G.sq);
const A0=Math.max(FW,FH)/Math.min(FW,FH),ASP=[Math.max(1,A0*.72),A0*1.38];
function quadScore(bl,w,h){
  const qi=quadOrder(bl.map(x=>[x.cx,x.cy])),q=qi.map(x=>x[0]);
  let sg=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4];const cr=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(cr===0)return null;const s=cr>0?1:-1;if(sg&&s!==sg)return null;sg=s;}
  const t=dist(q[0],q[1]),r=dist(q[1],q[2]),b=dist(q[2],q[3]),l=dist(q[3],q[0]);
  if(t/b<.6||t/b>1.67||l/r<.6||l/r>1.67)return null;
  const A=(t+b)/2,B=(l+r)/2,asp=Math.max(A,B)/Math.min(A,B);
  if(asp<ASP[0]||asp>ASP[1])return null;
  let area=0;for(let i=0;i<4;i++){const a=q[i],c=q[(i+1)%4];area+=a[0]*c[1]-c[0]*a[1];}area=Math.abs(area)/2;
  if(area<w*h*.04)return null;
  const ma=(bl[0].a+bl[1].a+bl[2].a+bl[3].a)/4,k=area/ma/FRAME;
  if(k<.62||k>1.5)return null;
  return {q,idx:qi.map(x=>x[1]),area,k};
}
function candQuads(cs,w,h){
  cs=cs.slice().sort((a,b)=>b.a-a.a).slice(0,64);
  const seen=new Set(),groups=new Set(),out=[];
  for(const ref of cs.slice(0,20)){
    const grp=cs.filter(c=>c.a>ref.a*.45&&c.a<ref.a*2.2).slice(0,26);
    if(grp.length<4)continue;
    const gk=grp.map(x=>cs.indexOf(x)).join(',');if(groups.has(gk))continue;if(groups.size>=6)break;groups.add(gk);
    const n=grp.length,ix=grp.map(x=>cs.indexOf(x));
    for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)for(let c=b+1;c<n;c++)for(let d=c+1;d<n;d++){
      const key=ix[a]*262144+ix[b]*4096+ix[c]*64+ix[d];if(seen.has(key))continue;seen.add(key);
      const bl=[grp[a],grp[b],grp[c],grp[d]],r=quadScore(bl,w,h);if(!r)continue;
      r.bl=bl;out.push(r);
    }
  }
  return out.sort((a,b)=>Math.abs(Math.log(a.k))-Math.abs(Math.log(b.k)));
}
/* ---------- which way up? the black bar sits on the top edge, right of the top-left square ---------- */
function barMean(g,w,h,H){
  const b=G.bar;let s=0,n=0;
  for(let i=0;i<15;i++)for(let j=0;j<3;j++){const[u,v]=applyH(H,b[0]+1.5+i*(b[2]-b[0]-3)/14,b[1]+1+j*(b[3]-b[1]-2)/2);s+=bil(g,w,h,u,v);n++;}
  return s/n;
}
function cornersSolid(g,w,h,H){
  for(const c of G.corner){
    const e=G.sq*.28;let d=0;for(const a of [-e,0,e])for(const b of [-e,0,e]){const[u,v]=applyH(H,c[0]+a,c[1]+b);d+=bil(g,w,h,u,v);}d/=9;
    let l=0;for(let k=0;k<8;k++){const rr=k%2?G.sq*.886:G.sq*.757,[u,v]=applyH(H,c[0]+rr*Math.cos(k*Math.PI/4),c[1]+rr*Math.sin(k*Math.PI/4));l+=bil(g,w,h,u,v);}l/=8;
    if(l-d<.35*l)return false;
  }
  return true;
}
function orient(g,w,h,q){
  const Hs=[],bs=[];
  for(let k=0;k<4;k++){const dst=[q[k],q[(k+1)%4],q[(k+2)%4],q[(k+3)%4]],H=homography(G.corner,dst);if(!H)return null;Hs.push([H,dst]);bs.push(barMean(g,w,h,H));}
  let k=0;for(let i=1;i<4;i++)if(bs[i]<bs[k])k=i;
  const oth=(bs[0]+bs[1]+bs[2]+bs[3]-bs[k])/3,con=(oth-bs[k])/Math.max(40,oth);
  if(con<.5)return null;
  const q2=Hs[k][1],lw=dist(q2[0],q2[1])+dist(q2[3],q2[2]),lh=dist(q2[0],q2[3])+dist(q2[1],q2[2]);
  if((FW>FH)!==(lw>lh)&&A0>1.2)return null;                       // the long side of the frame must be the long side of the sheet
  if(!cornersSolid(g,w,h,Hs[k][0]))return null;
  return {H:Hs[k][0],q:Hs[k][1],con};
}
/* ---------- do the printed bubble outlines sit where the layout says? ---------- */
function ring(smp,x,y){let o=0,pp=0;
  for(const[ca,sa]of ANG){let m=255;for(const r of [R-.15,R,R+.15]){const v=smp(x+r*ca,y+r*sa);if(v<m)m=v;}o+=m;pp+=smp(x+OUT*ca,y+OUT*sa);}
  return (pp-o)/Math.max(30,pp);}
function blockScore(smp,B,dx,dy,sub){let t=0,n=0;
  for(let i=0;i<B.Y.length;i+=sub)for(let k=0;k<B.X.length;k++){if(sub>1&&(i+k)%2)continue;t+=ring(smp,B.X[k]+dx,B.Y[i]+dy);n++;}
  return t/n;}
function blockFit(smp,B,cx,cy,tol,step,sub){
  let best={dx:cx,dy:cy,s:-1};
  for(let dy=-tol;dy<=tol+1e-9;dy+=step)for(let dx=-tol;dx<=tol+1e-9;dx+=step){
    const s=blockScore(smp,B,cx+dx,cy+dy,sub)-.004*Math.hypot(cx+dx,cy+dy);if(s>best.s)best={dx:cx+dx,dy:cy+dy,s};}
  return best;}
function unitScore(smp,u,dx,dy,sx){let t=0;for(const p of u.p)t+=ring(smp,u.cx+(p[0]-u.cx)*sx+dx,p[1]+dy);return t/u.p.length;}
function unitFit(smp,u,cx,cy,tol,step,scales,ox,oy){
  let best=null;
  for(const sx of scales)for(let dy=-tol;dy<=tol+1e-9;dy+=step)for(let dx=-tol;dx<=tol+1e-9;dx+=step){
    const s=unitScore(smp,u,cx+dx,cy+dy,sx)-.02*Math.hypot(cx+dx-ox,cy+dy-oy)-(sx!==1?.006:0);
    if(!best||s>best.s)best={dx:cx+dx,dy:cy+dy,sx,s};}
  best.s=unitScore(smp,u,best.dx,best.dy,best.sx);return best;
}
/* mode: 'quick' (live preview), 'check' (is this a real sheet?), 'full' (reading).
   Each block is first fitted as a whole; then its rows are fitted one by one, starting from the clearest row and
   walking outwards, each row searching near its neighbour, so a gently bent sheet is followed row by row. */
function fitAll(smp,mode){
  const P={quick:{bt:3,bs:1,sub:2,fine:0,ut:.6,us:.6,tt:.6,ts:.6,sc:[1]},
           check:{bt:4,bs:1,sub:1,fine:0,ut:1.2,us:.4,tt:1.2,ts:.4,sc:[1]},
           full:{bt:4.5,bs:.5,sub:1,fine:1,ut:1.5,us:.3,tt:1.2,ts:.3,sc:[.96,1,1.04]}}[mode];
  const blk=BLOCKS.map(B=>{let f=blockFit(smp,B,0,0,P.bt,P.bs,P.sub);if(P.fine)f=blockFit(smp,B,f.dx,f.dy,.5,.25,1);return f;});
  const fit=new Array(UNITS.length);
  BLOCKS.forEach((B,b)=>{
    const n=B.Y.length,u0=UB[b],b0=blk[b],first=[];
    for(let i=0;i<n;i++)first.push(unitFit(smp,UNITS[u0+i],b0.dx,b0.dy,P.ut,P.us,[1],b0.dx,b0.dy));
    let a=0;for(let i=1;i<n;i++)if(first[i].s>first[a].s)a=i;
    fit[u0+a]=P.sc.length>1?unitFit(smp,UNITS[u0+a],first[a].dx,first[a].dy,.3,.3,P.sc,first[a].dx,first[a].dy):first[a];
    for(let i=a-1;i>=0;i--){const q=fit[u0+i+1];fit[u0+i]=unitFit(smp,UNITS[u0+i],q.dx,q.dy,P.tt,P.ts,P.sc,q.dx,q.dy);}
    for(let i=a+1;i<n;i++){const q=fit[u0+i-1];fit[u0+i]=unitFit(smp,UNITS[u0+i],q.dx,q.dy,P.tt,P.ts,P.sc,q.dx,q.dy);}
  });
  return {blk,fit};
}
const upos=(u,f,k)=>[u.cx+(u.p[k][0]-u.cx)*f.sx+f.dx,u.p[k][1]+f.dy];
/* The grid repeats every row and every column, so a grid that is off by exactly one step still looks aligned.
   Pin it down: the first and last row and column of every block must be there, and one step past the last row
   and past the last column there must be nothing printed. */
function edgesOk(smp,F,med){
  const lo=.45*med,hi=.6*med,mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  for(let b=0;b<BLOCKS.length;b++){const B=BLOCKS[b],n=B.Y.length,nx=B.X.length,f=i=>F.fit[UB[b]+i],U=i=>UNITS[UB[b]+i];
    if(f(0).s<lo||f(n-1).s<lo)return false;
    for(const k of [0,nx-1])if(mean(B.Y.map((y,i)=>ring(smp,...upos(U(i),f(i),k))))<lo)return false;
    const L=f(n-1);if(mean(B.X.map((x,k)=>{const p=upos(U(n-1),L,k);return ring(smp,p[0],p[1]+B.py);}))>hi)return false;
    if(mean(B.Y.map((y,i)=>{const p=upos(U(i),f(i),nx-1);return ring(smp,p[0]+B.px*f(i).sx,p[1]);}))>hi)return false;
  }
  return true;
}
const GRID_MIN=.095,PPM_MIN=3.0;
function gridCheck(g,w,h,H,mode){
  const smp=(x,y)=>{const[u,v]=applyH(H,x,y);return bil(g,w,h,u,v);};
  const F=fitAll(smp,mode),f=F.fit.map(r=>r.s).sort((a,b)=>a-b),gs=f[f.length>>1];
  return {gs,ok:gs>=GRID_MIN&&edgesOk(smp,F,gs)};
}
/* the best sheet in the picture, or null */
function findSheet(g,w,h,quick){
  const cs=blobs(g,w,h);if(cs.length<4)return null;
  const qs=candQuads(cs,w,h);let best=null;
  for(const c of qs.slice(0,60)){
    const o=orient(g,w,h,c.q);if(!o)continue;
    const gc=gridCheck(g,w,h,o.H,quick?'quick':'check');if(!gc.ok)continue;
    const ppm=Math.sqrt(c.area/(FW*FH));
    if(!best||gc.gs>best.gs)best={q:o.q,H:o.H,gs:gc.gs,con:o.con,area:c.area,ppm};
    if(best.gs>.25)break;                                            // clearly a sheet: stop searching
  }
  return best;
}
function rectify(g,w,h,H){
  const o=new Uint8Array(PW*PH);
  for(let j=0;j<PH;j++){const ym=j/S;for(let i=0;i<PW;i++){const xm=i/S,dn=H[6]*xm+H[7]*ym+1;
    o[j*PW+i]=bil(g,w,h,(H[0]*xm+H[1]*ym+H[2])/dn,(H[3]*xm+H[4]*ym+H[5])/dn);}}
  return o;
}
/* ---------- reading the flattened sheet ---------- */
function diskMean(r,cx,cy,rad){const X=cx*S,Y=cy*S,Rr=rad*S,R2=Rr*Rr;let n=0,s=0;
  for(let y=Math.floor(Y-Rr);y<=Math.ceil(Y+Rr);y++){if(y<0||y>=PH)continue;for(let x=Math.floor(X-Rr);x<=Math.ceil(X+Rr);x++){if(x<0||x>=PW)continue;const dx=x-X,dy=y-Y;if(dx*dx+dy*dy>R2)continue;n++;s+=r[y*PW+x];}}
  return n?s/n:255;}
function ringPct(r,cx,cy,r0,r1,p){const X=cx*S,Y=cy*S,A=r0*S*r0*S,B=r1*S*r1*S,Rr=r1*S,v=[];
  for(let y=Math.floor(Y-Rr);y<=Math.ceil(Y+Rr);y++){if(y<0||y>=PH)continue;for(let x=Math.floor(X-Rr);x<=Math.ceil(X+Rr);x++){if(x<0||x>=PW)continue;const dx=x-X,dy=y-Y,d=dx*dx+dy*dy;if(d<A||d>B)continue;v.push(r[y*PW+x]);}}
  if(!v.length)return 255;v.sort((a,b)=>a-b);return v[Math.min(v.length-1,Math.floor(v.length*p))];}
/* a printed box: find its border near where the layout says (paper may bend a little) */
function boxFit(smp,bx,tol){
  const [x0,y0,x1,y1]=bx,edge=(pts,nx,ny)=>{let t=0;for(const[x,y]of pts){let m=255;for(const d of [-.3,-.15,0,.15,.3]){const v=smp(x+nx*d,y+ny*d);if(v<m)m=v;}
      const o=(smp(x+nx*1.1,y+ny*1.1)+smp(x-nx*1.1,y-ny*1.1))/2;t+=(o-m)/Math.max(30,o);}return t/pts.length;};
  const hx=[];for(let x=x0+2;x<=x1-2;x+=1.5)hx.push(x);const vy=[];for(let y=y0+1.5;y<=y1-1.5;y+=.8)vy.push(y);
  let by={d:0,s:-1};for(let d=-tol;d<=tol+1e-9;d+=.2){const s=edge(hx.map(x=>[x,y0+d]),0,1)+edge(hx.map(x=>[x,y1+d]),0,1)-.01*Math.abs(d);if(s>by.s)by={d,s};}
  let bxx={d:0,s:-1};for(let d=-tol;d<=tol+1e-9;d+=.2){const s=edge(vy.map(y=>[x0+d,y+by.d]),1,0)+edge(vy.map(y=>[x1+d,y+by.d]),1,0)-.01*Math.abs(d);if(s>bxx.s)bxx={d,s};}
  return {r:[x0+bxx.d,y0+by.d,x1+bxx.d,y1+by.d],s:(by.s+bxx.s)/4};
}
/* share of the box that is pen ink. The top and bottom borders are found as a pair of straight lines (a bent sheet
   tilts the long boxes a little; the pair cannot lock onto the neighbouring box, which is 1.4 mm away but has only
   one line there). A pixel between the borders is ink when it is much darker than the brightest paper within ~1.2 mm,
   so a shadow across the box does not count as writing. */
function inkIn(smp,rect,bx,m){
  const [x0,y0,x1,y1]=bx,xc=(x0+x1)/2,L=x1-x0,xs=[];for(let x=x0+1.5;x<=x1-1.5;x+=.8)xs.push(x);
  const dark=(x,y)=>{let mn=255;for(const d of [-.3,-.15,0,.15,.3]){const v=smp(x,y+d);if(v<mn)mn=v;}const o=(smp(x,y+1.1)+smp(x,y-1.1))/2;return (o-mn)/Math.max(30,o);};
  let best=null;
  for(let a=-1.2;a<=1.2+1e-9;a+=.2)for(let t=-2;t<=2+1e-9;t+=.25){const b=t/L;let s=0;
    for(const x of xs){const dy=a+b*(x-xc);s+=dark(x,y0+dy)+dark(x,y1+dy);}
    s=s/xs.length-.02*Math.abs(a)-.01*Math.abs(t);if(!best||s>best.s)best={a,b,s};}
  let bb={d:0,s:-1};for(let d=-.4;d<=.4+1e-9;d+=.2){let s=0;for(const x of xs)s+=dark(x,y1+best.a+best.b*(x-xc)+d);if(s>bb.s)bb={d,s};}
  const top=x=>y0+best.a+best.b*(x-xc)+m,bot=x=>y1+best.a+best.b*(x-xc)+bb.d-m;
  const rad=Math.round(1.2*S),X0=Math.max(0,Math.round((x0+m)*S)),X1=Math.min(PW,Math.round((x1-m)*S));
  const Y0=Math.max(0,Math.round((Math.min(top(x0),top(x1))-1.2)*S)-rad),Y1=Math.min(PH,Math.round((Math.max(bot(x0),bot(x1))+1.2)*S)+rad);
  const w=X1-X0+2*rad,h=Y1-Y0;if(w<4||h<4)return 0;
  const v=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=X0-rad+x,Y=Y0+y;v[y*w+x]=(X<0||X>=PW)?0:rect[Y*PW+X];}
  const tmp=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let k=Math.max(0,x-rad);k<=Math.min(w-1,x+rad);k++)if(v[y*w+k]>a)a=v[y*w+k];tmp[y*w+x]=a;}
  let ink=0,area=0;
  for(let x=rad;x<w-rad;x++){const xm=(X0-rad+x)/S,ya=Math.round(top(xm)*S)-Y0,yb=Math.round(bot(xm)*S)-Y0;
    for(let y=Math.max(0,ya);y<=Math.min(h-1,yb);y++){let a=0;for(let k=Math.max(0,y-rad);k<=Math.min(h-1,y+rad);k++)if(tmp[k*w+x]>a)a=tmp[k*w+x];
      if(v[y*w+x]<a-Math.max(32,a*.27))ink++;area++;}}
  return area?ink/area:0;
}
const ON=.45,BLANK_INK=.0025;
function decode(rect){
  const smp=(x,y)=>{const X=Math.round(x*S),Y=Math.round(y*S);return (X<0||Y<0||X>=PW||Y>=PH)?255:rect[Y*PW+X];};
  const F=fitAll(smp,'full');
  /* smooth each row's offset with its neighbours in the same block (paper bends smoothly) */
  F.fit=F.fit.map((f,i)=>{const u=UNITS[i],b0=UB[u.b],n=BLOCKS[u.b].Y.length,ns=[];
    for(let j=Math.max(b0,i-2);j<=Math.min(b0+n-1,i+2);j++)ns.push(F.fit[j]);
    const mx=ns.map(n=>n.dx).sort((a,b)=>a-b)[ns.length>>1],my=ns.map(n=>n.dy).sort((a,b)=>a-b)[ns.length>>1];
    return Math.hypot(f.dx-mx,f.dy-my)<.6?f:{dx:mx,dy:my,sx:f.sx,s:f.s};});
  const fill=(x,y)=>{const pp=Math.max(50,ringPct(rect,x,y,PAPER[0],PAPER[1],.85));return Math.max(0,1-diskMean(rect,x,y,R_IN)/pp);};
  const FB=BLOCKS.map((B,b)=>B.Y.map((y,i)=>{const f=F.fit[UB[b]+i],u=UNITS[UB[b]+i];return B.X.map((x,k)=>fill(...upos(u,f,k)));}));   // FB[b][row][col]
  const all=[];FB.forEach(b=>b.forEach(r=>r.forEach(v=>all.push(v))));all.sort((a,b)=>a-b);
  const base=all[Math.floor(all.length*.35)]||0;
  /* groups: the ID is read down each column, the questions across each row */
  const groups=[];
  BLOCKS.forEach((B,b)=>{
    if(B.group==='col')B.X.forEach((x,k)=>groups.push({b,kind:'id',vals:B.Y.map((y,i)=>FB[b][i][k]),labels:B.labels}));
    else B.Y.forEach((y,i)=>groups.push({b,kind:'q',n:B.first+i,vals:FB[b][i],labels:B.labels}));
  });
  const tops=[];groups.forEach(g=>{const t=Math.max(...g.vals);if(t>base+.15)tops.push(t);});tops.sort((a,b)=>a-b);
  const ink=tops.length?tops[tops.length>>1]:base+.45,span=Math.max(.15,ink-base);
  const read=g=>{
    const v=g.vals.map(f=>(f-base)/span),idx=v.map((x,d)=>[x,d]).sort((a,z)=>z[0]-a[0]),top=idx[0],sec=idx[1];let a='',fl='';
    if(top[0]>=ON){
      if(sec[0]>=ON&&sec[0]>=top[0]*.55){a='*';fl='multi';}
      else{a=g.labels[top[1]];if(top[0]<.6||sec[0]>.3)fl='faint';}
    }else fl=top[0]>.25?'faint':'blank';
    return {a,fl,conf:top[0]-Math.max(0,sec[0]),v};
  };
  const idG=groups.filter(g=>g.kind==='id').map(read),qG=groups.filter(g=>g.kind==='q').sort((a,b)=>a.n-b.n);
  const qs=qG.map(read);
  const sc=F.fit.map(f=>f.s).sort((a,b)=>a-b),outline=sc[sc.length>>1],aligned=outline>.12&&edgesOk(smp,F,outline);
  /* write-in boxes: the open answers are shown to the teacher; an empty box is marked wrong automatically */
  const boxes={};
  for(const k of ['nameBox','groupBox','idBox'])boxes[k]=boxFit(smp,G[k],3).r;
  const open=G.open.map(bx=>{const f=boxFit(smp,bx,3.5),ik=inkIn(smp,rect,f.r,1.1);return {r:f.r,fit:f.s,ink:ik,blank:ik<BLANK_INK};});
  return {id:idG.map(r=>r.a).join(''),idDigits:idG.map(r=>r.a),idFlags:idG.map(r=>r.fl),
    answers:qs.map(r=>r.a),flags:qs.map(r=>r.fl),conf:qs.map(r=>r.conf),
    open,boxes,outline,aligned,base,span,inkCount:tops.length,blk:F.blk};
}
function analyze(g,w,h){
  const f=findSheet(g,w,h,false);if(!f)return null;
  const rect=rectify(g,w,h,f.H);
  return {q:f.q,gs:f.gs,con:f.con,ppm:f.ppm,far:f.ppm<PPM_MIN,rect,dec:decode(rect)};
}
return {G,S,PW,PH,BLOCKS,NQ,PPM_MIN,findSheet,rectify,decode,analyze,homography,applyH,blobs,candQuads,orient,gridCheck};
})();
if(typeof module!=='undefined')module.exports={OMR};
