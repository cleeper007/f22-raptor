// ============================================================ FFT ocean (Tessendorf, 3 cascades, GPU)
const ocean = (() => {
  const L = [2203, 229, 23.3], G = 9.81, LAMBDA = 1.12;
  let N = Q.fft, spec, ping = [], out = [[], []], flip = 0; const sigD = [1, 1, 1], sigH = [1, 1, 1];
  const ftype = hasFloatRT ? THREE.FloatType : THREE.HalfFloatType;
  const u = { tH0: val(null), uN: val(N), uL: val(new V3(...L)), uTime: val(0) };
  const pSpec = new Pass(/* glsl */`
uniform sampler2D tH0;uniform int uN;uniform vec3 uL;uniform float uTime;layout(location=0)out vec4 a;layout(location=1)out vec4 b;
vec2 cm(vec2 x,vec2 y){return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=p.x/uN;ivec2 n=ivec2(p.x-c*uN,p.y);
  vec2 k=6.28318531/uL[c]*vec2(n.x<uN/2?n.x:n.x-uN,n.y<uN/2?n.y:n.y-uN);float kl=length(k);
  if(kl<1e-6){a=b=vec4(0.);return;}
  float w=sqrt(9.81*kl*(1.+kl*kl/136900.));float ph=w*uTime;vec2 e=vec2(cos(ph),sin(ph));vec4 h0=texelFetch(tH0,p,0);
  vec2 h=cm(h0.xy,e)+cm(h0.zw,vec2(e.x,-e.y));vec2 ih=vec2(-h.y,h.x);vec2 u=k/kl;
  vec2 Dx=ih*u.x,Dz=ih*u.y,Dy=h,Dxz=-h*k.x*u.y,Sx=ih*k.x,Sz=ih*k.y,Dxx=-h*k.x*u.x,Dzz=-h*k.y*u.y;
  #define PK(A,B) (A+vec2(-B.y,B.x))
  a=vec4(PK(Dx,Dz),PK(Dy,Dxz));b=vec4(PK(Sx,Sz),PK(Dxx,Dzz));}`, u);
  // radix-4 Stockham: four passes per axis for N=256
  const fu = { tA: val(null), tB: val(null), uN: u.uN, uM: val(4), uR: val(4), uV: val(0) };
  const pFFT = new Pass(/* glsl */`
uniform sampler2D tA,tB;uniform int uN,uM,uR,uV;layout(location=0)out vec4 a;layout(location=1)out vec4 b;
vec4 tw(vec4 v,vec2 w){return vec4(v.x*w.x-v.y*w.y,v.x*w.y+v.y*w.x,v.z*w.x-v.w*w.y,v.z*w.y+v.w*w.x);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=p.x/uN,ox=c*uN;int i=uV==1?p.y:p.x-ox;int q=uM/uR,s=uN/uR;
  int base=(i/uM)*q+i%q;a=b=vec4(0.);
  for(int j=0;j<uR;j++){int k=base+j*s;ivec2 t=uV==1?ivec2(p.x,k):ivec2(ox+k,p.y);float an=6.28318531*float((j*i)%uM)/float(uM);vec2 w=vec2(cos(an),sin(an));
    a+=tw(texelFetch(tA,t,0),w);b+=tw(texelFetch(tB,t,0),w);}}`, fu);
  const mu = { tA: val(null), tB: val(null), tPrev: val(null), uN: u.uN, uC: val(0), uDt: val(.016), uLam: val(LAMBDA), uFoam: val(new V3()) };
  const pMerge = new Pass(/* glsl */`
uniform sampler2D tA,tB,tPrev;uniform int uN,uC;uniform float uDt,uLam;uniform vec3 uFoam;layout(location=0)out vec4 d;layout(location=1)out vec4 s;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(tA,ivec2(p.x+uC*uN,p.y),0),b=texelFetch(tB,ivec2(p.x+uC*uN,p.y),0);
  float jx=1.+uLam*b.z,jz=1.+uLam*b.w,J=jx*jz-uLam*uLam*a.w*a.w;
  float f=texelFetch(tPrev,p,0).a;f=f*exp(-uDt/uFoam.z);f=max(f,clamp((uFoam.x-J)*uFoam.y,0.,1.));
  d=vec4(uLam*a.x,a.z,uLam*a.y,f);vec2 g=clamp(b.xy/max(vec2(jx,jz),.35),-3.,3.);s=vec4(g,g*g);}`, mu);

  function jonswap(w, U10, F) { const wp = 22 * Math.cbrt(G * G / (U10 * F)), al = 0.076 * Math.pow(U10 * U10 / (F * G), .22), s = w <= wp ? .07 : .09; const r = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp)); return al * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r); }
  const qTail = table([4, .3], [6, .376], [9, .489], [12, .559], [17, .634], [25, .7]);
  function buildSpectrum(U10, windDir, swellH, swellT, swellDir) {
    const data = new Float32Array(3 * N * N * 4), F = 260e3, wp = 22 * Math.cbrt(G * G / (U10 * F)), R = rng(7);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - R() * .999999)) * Math.cos(6.2831853 * R());
    const cut = [0, 2 * Math.PI / L[1] * 6, 2 * Math.PI / L[2] * 6, 1e9], ws = 2 * Math.PI / swellT, sw = .055 * ws;
    for (let c = 0; c < 3; c++) {
      const dk = 2 * Math.PI / L[c], h = new Float32Array(N * N * 2); let vD = 0, vH = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const kx = dk * (x < N / 2 ? x : x - N), kz = dk * (y < N / 2 ? y : y - N), k = Math.hypot(kx, kz), i = (y * N + x) * 2, g1 = gauss(), g2 = gauss();
        if (k < cut[c] || k >= cut[c + 1] || k < 1e-6 || x === N / 2 || y === N / 2) continue;
        const w = Math.sqrt(G * k), dw = G / (2 * w), th = Math.atan2(kz, kx);
        const s = w < wp ? 6.97 * Math.pow(w / wp, 4.06) : 9.77 * Math.pow(w / wp, -1.7), ss = Math.max(s, 2.1);
        const nrm = Math.pow(2, 2 * ss - 1) / Math.PI * Math.exp(2 * lg(ss + 1) - lg(2 * ss + 1));
        const D = nrm * Math.pow(Math.abs(Math.cos((th - windDir) / 2)), 2 * ss);
        let S = jonswap(w, U10, F) * Math.pow(Math.max(1, w / (1.8 * wp)), qTail(U10 / .94)) * D * dw / k * Math.exp(-((k * .035) ** 2)); // tail lifted so total slope matches Cox-Munk
        const sd = Math.cos(th - swellDir); if (sd > 0) S += (swellH * swellH / 16) * Math.exp(-((w - ws) ** 2) / (2 * sw * sw)) / (sw * 2.5066) * Math.pow(sd, 24) * 1.42 * dw / k;
        const A = Math.sqrt(S / 2) * dk * .70711; h[i] = g1 * A; h[i + 1] = g2 * A; vD += 2 * k * k * (h[i] ** 2 + h[i + 1] ** 2); vH += 2 * (h[i] ** 2 + h[i + 1] ** 2);
      }
      sigD[c] = LAMBDA * Math.sqrt(vD); sigH[c] = Math.sqrt(vH);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 2, j = (((N - y) % N) * N + (N - x) % N) * 2, o = (y * 3 * N + c * N + x) * 4;
        data[o] = h[i]; data[o + 1] = h[i + 1]; data[o + 2] = h[j]; data[o + 3] = -h[j + 1];
      }
    }
    if (spec) spec.dispose(); spec = new THREE.DataTexture(data, 3 * N, N, THREE.RGBAFormat, THREE.FloatType); spec.needsUpdate = true; u.tH0.value = spec;
  }
  function lg(z) { const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; z -= 1; let x = .99999999999980993; for (let i = 0; i < 8; i++) x += c[i] / (z + i + 1); const t = z + 7.5; return .5 * Math.log(2 * Math.PI) + (z + .5) * Math.log(t) - t + Math.log(x); }
  function alloc() {
    N = Q.fft; u.uN.value = N; [...ping, ...out[0], ...out[1]].forEach(r => r.dispose());
    ping = [0, 1].map(() => makeRT(3 * N, N, { type: ftype, count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    out = [0, 1].map(() => L.map(() => makeRT(N, N, { count: 2, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: Math.min(8, maxAniso) })));
  }

  // ---------------------------------------------------------- surface mesh: camera-centred rings, each twice as coarse as the last
  const geoRing = new THREE.InstancedBufferGeometry(), geoFull = new THREE.InstancedBufferGeometry();
  const MAXL = 16, aL = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4), aI = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4);
  const bL = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), bI = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, -1, 0]), 4);
  [aL, aI, bL, bI].forEach(a => a.setUsage(THREE.DynamicDrawUsage));
  let NG = 0;
  function buildGrid() {
    NG = Q.grid; const n = NG, h = n / 2, pos = new Float32Array((n + 1) * (n + 1) * 3), full = [], ring = []; let q = 0;
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { pos[q++] = x - h; pos[q++] = y - h; pos[q++] = 0; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const a = y * (n + 1) + x, t = (x + y) & 1 ? [a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2] : [a, a + n + 1, a + n + 2, a, a + n + 2, a + 1];
      full.push(...t); const cx = Math.abs(x + .5 - h), cy = Math.abs(y + .5 - h); if (Math.max(cx, cy) > h / 2 - 2) ring.push(...t);
    }
    for (const [g, ix, l, i] of [[geoFull, full, bL, bI], [geoRing, ring, aL, aI]]) { g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); g.setAttribute('iL', l); g.setAttribute('iI', i); g.boundingSphere = new THREE.Sphere(new V3(), 1e9); }
    geoFull.instanceCount = 1;
  }
  const su = {
    ...pickU('uTime', 'uHaze', 'tTrans', 'tSky', 'uCamH', 'uSunDir', 'uSunE', 'tAPL', 'tAPT', 'tEnv', 'tWeather', 'tCloudShadow', 'uShadowOrg', 'uCB', 'uCT', 'uCamPos', 'uRes'),
    tD0: val(null), tD1: val(null), tD2: val(null), tS0: val(null), tS1: val(null), tS2: val(null), tFoam: val(null),
    uL: u.uL, uM0: val(new V2()), uM1: val(new V2()), uM2: val(new V2()), uMG: val(new V2()), uMW: val(new V2()), uCap: val(.2), uTexel: val(new V3()), uCell: val(new V2()), uMicro: val(.004), uHs: val(1), uChop: val(1),
    uJetM: val(new M4()), tJet: val(null), uJetB: val(0), uShips: val(Array.from({ length: 5 }, () => new V4(0, 0, 0, 0))), uShipS: val(Array.from({ length: 5 }, () => new V4(100, 10, 0, 0))), uShipN: val(0),
    uWash: val(new V4(0, 0, 0, 0)), uWashD: val(new V2(0, 1)),
  };
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: su, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
precision highp float;precision highp sampler2D;in vec3 position;in vec4 iL,iI;uniform mat4 projectionMatrix,viewMatrix;
uniform sampler2D tD0,tD1,tD2;uniform vec3 uL,uTexel;uniform vec2 uM0,uM1,uM2,uCell;uniform vec3 uCamPos;
out vec3 vRel;out vec2 vXZ;out float vH;flat out vec3 vIn;
void main(){
  vec2 g=position.xy;vec2 p=g*iL.x+iL.yz;float m=max(abs(p.x),abs(p.y))/(iL.w);
  float k=clamp((m-.62)/.22,0.,1.);g-=fract(g*.5)*2.*k;p=g*iL.x+iL.yz;vXZ=p;vIn=iI.xyz;
  float r=length(p),cell=max(uCell.x,r*uCell.y);vec3 l=log2(max(vec3(1.),cell/uTexel));
  vec3 d=textureLod(tD0,(p+uM0)/uL.x,l.x).xyz+textureLod(tD1,(p+uM1)/uL.y,l.y).xyz+textureLod(tD2,(p+uM2)/uL.z,l.z).xyz;
  float fade=1.-smoothstep(20000.,40000.,r);d*=fade;vH=d.y;
  vec3 w=vec3(p.x+d.x,d.y-uCamPos.y-r*r*7.862e-8,p.y+d.z);vRel=w;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*w,1.);
}`,
    fragmentShader: FRAG_HEAD + GLSL_ATMO + GLSL_SKY + GLSL_AP + GLSL_ENV + GLSL_CSHADOW + /* glsl */`
uniform sampler2D tD0,tD1,tD2,tS0,tS1,tS2,tFoam,tWeather,tJet;uniform vec3 uL,uCamPos;uniform vec2 uM0,uM1,uM2,uMG,uMW,uRes;uniform float uTime,uCap,uMicro,uJetB,uChop,uHs;
uniform mat4 uJetM;uniform vec4 uShips[5],uShipS[5];uniform int uShipN;uniform vec4 uWash;uniform vec2 uWashD;
in vec3 vRel;in vec2 vXZ;in float vH;flat in vec3 vIn;out vec4 o;
vec4 hash42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float lam(float c,float s2){float a=c/sqrt(max((1.-c*c)*s2*2.,1e-7));return a<1.6?(1.-1.259*a+.396*a*a)/(3.535*a+2.181*a*a):0.;}
void main(){
  if(vIn.z>0.&&max(abs(vXZ.x-vIn.x),abs(vXZ.y-vIn.y))<vIn.z*.988)discard;
  float dist=length(vRel);vec3 V=-vRel/dist;vec3 wp=vRel+uCamPos;vec2 sc=gl_FragCoord.xy/uRes;
  vec2 q0=(vXZ+uM0)/uL.x,q1=(vXZ+uM1)/uL.y,q2=(vXZ+uM2)/uL.z;
  vec4 s0=texture(tS0,q0),s1=texture(tS1,q1),s2=texture(tS2,q2);
  float f0=texture(tD0,q0).a,f1=texture(tD1,q1).a,f2=texture(tD2,q2).a;
  // wind gusts roughen patches of water and leave slicks between them
  vec2 gq=(vXZ+uMG);float g1=textureLod(tWeather,gq/9200.,1.).b,g2=textureLod(tWeather,gq.yx/2300.+.37,1.).b;
  float gust=clamp(.42+1.15*(g1*.62+g2*.38),.45,1.5)*uChop,g15=mix(1.,gust,.6);
  vec2 sl=s0.xy+s1.xy*g15+s2.xy*gust;
  vec2 var=max(s0.zw-s0.xy*s0.xy,0.)+max(s1.zw-s1.xy*s1.xy,0.)*g15*g15+max(s2.zw-s2.xy*s2.xy,0.)*gust*gust+uMicro*gust;
  float sg2=.5*(var.x+var.y),sg=sqrt(sg2);
  vec3 N=normalize(vec3(-sl.x,1.,-sl.y));
  float nv=dot(N,V);if(nv<.02){N=normalize(N+V*(.02-nv)*1.05);nv=max(dot(N,V),.004);}
  // sunlight arriving here
  float cs=cloudSun(vec3(wp.x,0.,wp.z),uSunDir);
  if(uJetB>0.){vec4 jp=uJetM*vec4(wp,1.);vec2 ju=jp.xy*.5+.5;if(all(greaterThan(ju,vec2(0.)))&&all(lessThan(ju,vec2(1.)))){float lod=log2(max(1.,uJetB));cs*=1.-textureLod(tJet,ju,lod).r*.92;}}
  vec3 sun=uSunE*sunTrans(.005,uSunDir.y)*cs;
  vec3 Esky=envLod(vec3(0.,1.,0.),6.5)*PI*.92;
  // reflected sky: visible facets lean toward the viewer at grazing angles
  float graze=pow(1.-clamp(V.y,0.,1.),3.);vec3 Nr=normalize(N+vec3(V.x,0.,V.z)*sg*1.15*graze);
  float nr=max(dot(Nr,V),.0);float F=.02+.98*pow(1.-nr,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
  vec3 R=reflect(-V,Nr);R.y=abs(R.y)+sg*.35;R=normalize(R);
  vec3 col=envLod(R,clamp(log2(sg*150.),0.,6.))*F;
  col*=mix(1.,.80+.2*cs,.6);
  // sun glitter from the unresolved slopes
  vec3 H=normalize(uSunDir+V);vec2 z=-H.xz/max(H.y,.02)-sl;
  float p=exp(-.5*(z.x*z.x/var.x+z.y*z.y/var.y))/(6.2831853*sqrt(var.x*var.y));
  float zv=max(nv,.02),zl=max(dot(uSunDir,N),.02);float fr=.02+.98*pow(1.-max(dot(V,H),0.),5.);float hy=max(H.y,.05);
  col+=sun*min(fr*p/((1.+lam(zv,sg2)+lam(zl,sg2))*zv*4.*hy*hy*hy*hy),160.);
  // light scattered back out of the water
  float mu=max(uSunDir.y,0.);vec3 body=(sun*mu*.95*vec3(.0036,.0300,.0540)+Esky*vec3(.0030,.0500,.0680))/PI;
  float crest=clamp(vH*.22+.12-dot(sl,uSunDir.xz)*1.7,0.,1.4);
  float back=pow(max(dot(-V,normalize(vec3(uSunDir.x,.05,uSunDir.z))),0.),3.);
  vec3 sss=sun*vec3(.003,.030,.034)*crest*(back*.55+.10)*(1.-.6*V.y)*smoothstep(9000.,300.,dist);
  col+=(body+sss)*(1.-F);
  // foam
  // Whitecaps. Each one is an event: a front breaks, runs downwind for a second or two, leaves churned water, then lace that thins out.
  vec2 fw=vec2(-.825*vXZ.x-.565*vXZ.y,.565*vXZ.x-.825*vXZ.y)+uMW; // x runs downwind
  float fp=max(length(dFdx(fw)),length(dFdy(fw))),g2w=mix(.55,1.45,g2),hi=smoothstep(-.7*uHs,1.3*uHs,vH);
  vec3 t1=texture(tFoam,fw/vec2(16.,20.)).rgb,t2=texture(tFoam,fw.yx/6.4).rgb,t3=texture(tFoam,fw/vec2(20.,12.)+.37).rgb,t4=texture(tFoam,fw/60.+.11).rgb;
  vec2 wq=fw+vec2((t1.g-.5)*2.6+(t2.b-.5)*.9,(t4.g-.5)*3.);float fresh=0.,old=0.;
  if(fp<9.)for(int L=0;L<2;L++){vec2 cs2=L==0?vec2(30.,48.):vec2(15.,20.);vec2 c0=floor(wq/cs2-.5);
    for(int j=0;j<4;j++){vec2 c=c0+vec2(j&1,j>>1);vec2 id=mod(c,3840./cs2);vec4 h=hash42(id+float(L)*131.);
      float T=L==0?9.:5.5,ph=uTime/T+h.x,n=floor(ph),t=(ph-n)*T;vec4 r=hash42(id+n*17.31+float(L)*57.);n=mod(n,512.);
      float pw=smoothstep(0.,.22,uCap*g2w*(L==0?1.:1.15)-r.x);if(pw<=0.)continue;
      vec2 q=wq-(c+.5+(r.yz-.5)*vec2(.55,.45))*cs2;float sz=(L==0?1.:.42)*(.65+.75*r.w)*(.85+.25*min(uCap,1.4)),W=13.5*sz,sp=L==0?3.9:2.8,ta=(1.1+r.y)*(L==0?1.:.7);
      float v=q.y/W;if(abs(v)>1.)continue;float tp=1.-v*v;tp*=tp;q.x+=v*v*2.4*sz+v*(h.y-.5)*2.;
      float xf=sp*min(t,ta),in0=smoothstep(-1.4*sz,.5*sz,q.x)*smoothstep(xf+.35,xf-.25,q.x);if(in0<=0.)continue;
      float ag=t-clamp(q.x,0.,xf)/sp,on=smoothstep(0.,.35,t)*pw*in0;
      fresh=max(fresh,on*pow(tp,.6)*exp(-ag*ag/(.32*sz+.16)));old=max(old,on*tp*exp(-ag/(L==0?2.6:1.5))*smoothstep(T,T*.7,t));}}
  float lift=mix(.45,1.15,hi)+.16*min(uCap,1.);fresh*=lift;old*=lift;
  float A=smoothstep(.24,.80,fresh+(t2.b-.5)*.95*smoothstep(0.,.25,fresh)+(t1.g-.5)*.35)*(.55+.45*smoothstep(.3,.75,t2.b));
  float lc=clamp(t3.r*.75+t4.r*.35+(t2.b-.5)*.5,0.,1.);float B=smoothstep(.62-old*.62,1.05-old*.45,lc)*smoothstep(.02,.35,old)*(.40+.60*old);
  float foam=clamp(max(A,B),0.,1.),mean=uCap*min(uCap,1.)*.075*g2w*lift;foam=mix(foam,mean,smoothstep(2.5,9.,fp));
  // ship wakes
  for(int i=0;i<uShipN;i++){vec2 d=wp.xz-uShips[i].xy;vec2 h=uShips[i].zw;float Ls=uShipS[i].x,B=uShipS[i].y;
    if(dot(d,d)>3.2e7)continue;float al=dot(d,h),la=dot(d,vec2(-h.y,h.x)),aft=-al-Ls*.46;float n=textureLod(tFoam,vec2(al,la)/61.,0.).g,n2=textureLod(tFoam,vec2(al,la)/23.,0.).b;
    if(aft>-Ls*1.02){float x=max(aft,0.);float w=B*.55+pow(x,.62)*.42;float st=textureLod(tFoam,vec2(al/210.,la/19.),0.).g;float core=smoothstep(w*1.1,w*.3,abs(la)+(n*.5+st*.5)*w*.55)*smoothstep(-6.,8.,aft);
      float wk=core*(.95*exp(-x/260.)+.46*exp(-x/1300.)*st*1.3);
      float bx=Ls*.5-al;float arm=abs(la)-(B*.32*smoothstep(0.,Ls*.16,bx)+bx*.165);float aw=2.2+bx*.016;float bow=exp(-arm*arm/(aw*aw))*smoothstep(-2.,10.,bx)*exp(-bx/330.)*(.60+.75*n);
      float side=smoothstep(B*.5+5.+n*7.,B*.5,abs(la))*step(aft,4.)*smoothstep(-2.,12.,bx)*(.62+.40*exp(-bx/60.))*(.45+1.0*n);
      float v=max(max(wk,bow*.85),side);foam=max(foam,smoothstep(.72-v*.95,1.32-v*.75,n2*.65+n*.45)*min(v*1.6,1.));col=mix(col,col*.8+(sun*mu+Esky)*vec3(.0070,.0240,.0260),core*exp(-x/1800.)*.70);}}
  // surface scoured by a low, fast pass
  if(uWash.w>0.){vec2 d=wp.xz-uWash.xy;float al=dot(d,-uWashD),la=dot(d,vec2(-uWashD.y,uWashD.x));if(al>-6.&&al<700.){float w=2.5+al*.055;float v=exp(-la*la/(w*w))*smoothstep(-6.,14.,al)*exp(-al/260.)*uWash.w;foam=max(foam,smoothstep(1.-v,1.7-v,t2.b+t1.g*.5)*v*1.2);}}
  foam=clamp(foam,0.,1.);
  vec3 fc=(sun*max(dot(N,uSunDir),.15*mu+.02)+Esky)*(.50+.22*t2.b)/PI;col=mix(col,fc,foam*.9);
  vec3 aL,aT;airAt(sc,dist*.001,aL,aT);col=col*aT+aL*uSunE;
  o=vec4(min(col,vec3(3000.)),1.);
}`,
  });
  const mRing = new THREE.Mesh(geoRing, mat), mFull = new THREE.Mesh(geoFull, mat);
  mRing.frustumCulled = mFull.frustumCulled = false; const group = new THREE.Group(); group.add(mFull, mRing);
  let time = 0; const foamZ = table([4, 3.0], [6, 2.6], [9, 2.1], [12, 1.7], [17, 1.3], [25, 1.1]), capP = table([4, .02], [6, .10], [9, .38], [12, .80], [17, 1.9], [25, 2.3]);
  const api = {
    group, su, mat, wind: 9, sigD, sigH, _N: () => N, _out: i => out[flip][i],
    build() { alloc(); buildGrid(); su.tFoam.value = noise.foam.texture; api.setSea(api.wind); for (const o of out) for (const r of o) { renderer.setRenderTarget(r); renderer.clear(); } },
    setSea(U10) { api.wind = U10; buildSpectrum(U10 * .94, 0.6, .3 + U10 * .08, 10.5, 2.1); mu.uFoam.value.set(.62, 3.2, 3.2); su.uMicro.value = .002 + .0007 * U10; su.uHs.value = Math.hypot(...sigH); su.uCap.value = capP(U10); },
    update(dt) {
      time += dt; u.uTime.value = time; let a = 0; pSpec.render(ping[0]);
      const rad = []; for (let n = N; n > 1;) { const r = n % 4 === 0 ? 4 : 2; rad.push(r); n /= r; }
      for (let v = 0; v < 2; v++) { let m = 1; for (const r of rad) { m *= r; fu.uM.value = m; fu.uR.value = r; fu.uV.value = v; fu.tA.value = ping[a].textures[0]; fu.tB.value = ping[a].textures[1]; pFFT.render(ping[a ^ 1]); a ^= 1; } }
      const prev = out[flip]; flip ^= 1; const cur = out[flip]; mu.tA.value = ping[a].textures[0]; mu.tB.value = ping[a].textures[1]; mu.uDt.value = Math.max(dt, .001);
      for (let i = 0; i < 3; i++) { mu.uC.value = i; { const z = foamZ(api.wind) + [0, 0, .5][i]; mu.uFoam.value.x = 1 - z * sigD[i]; mu.uFoam.value.y = 1 / (.55 * sigD[i]); } mu.uFoam.value.z = [5, 3.2, 1.1][i]; mu.tPrev.value = prev[i].textures[0]; pMerge.render(cur[i]); su['tD' + i].value = cur[i].textures[0]; su['tS' + i].value = cur[i].textures[1]; }
    },
    place(cam) {
      const h = Math.max(cam.y, 2), s0 = .3 * Math.pow(2, Math.floor(Math.log2(Math.max(1, h / 45)))), half = NG / 2;
      const far = Math.max(50000, 1.25 * Math.sqrt(2 * 6.36e6 * h) + 8000); let n = 0, s = s0, pcx = 0, pcz = 0, ph = 0;
      for (let l = 0; l < MAXL; l++) {
        const g = 2 * s, cx = Math.round(cam.x / g) * g - cam.x, cz = Math.round(cam.z / g) * g - cam.z, H = half * s;
        if (l === 0) bL.setXYZW(0, s, cx, cz, H); else { aL.setXYZW(n, s, cx, cz, H); aI.setXYZW(n, pcx, pcz, ph, 0); n++; }
        pcx = cx; pcz = cz; ph = H; s *= 2; if (H > far) break;
      }
      geoRing.instanceCount = n; [aL, aI, bL].forEach(a => { a.needsUpdate = true; });
      su.uCell.value.set(s0, 1 / (half * .62)); su.uTexel.value.set(L[0] / N, L[1] / N, L[2] / N);
      su.uM0.value.set(mod(cam.x, L[0]), mod(cam.z, L[0])); su.uM1.value.set(mod(cam.x, L[1]), mod(cam.z, L[1])); su.uM2.value.set(mod(cam.x, L[2]), mod(cam.z, L[2]));
      const gp = 9200 * 5; su.uMG.value.set(mod(cam.x, gp), mod(cam.z, gp)); su.uMW.value.set(mod(-.825 * cam.x - .565 * cam.z, 3840), mod(.565 * cam.x - .825 * cam.z, 3840));
    },
  };
  return api;
})();
