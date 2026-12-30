// ============================================================ frame graph: world -> clouds -> actors -> bloom -> grade
const post = (() => {
  let W = 1, H = 1, world, full, bl = [], ldr;
  const cu = { ...pickU('tSky', 'uCamH', 'uSunDir', 'uSunE', 'uHaze', 'tTrans', 'tCloud', 'tCloudD', 'uCamPos', 'uCamR', 'uCamU', 'uCamF', 'uTime'), tWorld: val(null), tDepth: val(null), uNF: val(new V2()), uPrevVP: val(new M4()), uBlur: val(0), uBlurN: val(6), uStars: val(0) };
  const pSkyBG = new Pass(GLSL_ATMO + GLSL_SKY + /* glsl */`
uniform vec3 uCamR,uCamU,uCamF;uniform float uStars;in vec2 vUv;out vec4 o;
float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){vec2 n=vUv*2.-1.;vec3 d=normalize(uCamF+uCamR*n.x+uCamU*n.y);vec3 c=skyLum(d);
  float a=acos(clamp(dot(d,uSunDir),-1.,1.));float r=a/.00468;
  if(r<1.35){float l=pow(max(1.-r*r,0.),.3);vec3 lim=mix(vec3(.75,.55,.4),vec3(1.),l);c+=uSunE*sunTrans(max(uCamH,.002),d.y)*lim*smoothstep(1.06,.96,r)*620.;}
  if(uStars>0.){vec3 q=floor(d*420.);float s=hs(q);if(s>.9975)c+=uStars*pow(fract(s*937.),6.)*.05;}
  o=vec4(c,1.);}`, cu);
  const pComp = new Pass(/* glsl */`
uniform sampler2D tWorld,tDepth,tCloud,tCloudD;uniform vec2 uNF;uniform mat4 uPrevVP;uniform vec3 uCamPos,uCamR,uCamU,uCamF;uniform float uBlur;uniform int uBlurN;
in vec2 vUv;out vec4 o;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  float z=texture(tDepth,vUv).r*2.-1.;float vz=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));vec2 n=vUv*2.-1.;vec3 r=uCamF+uCamR*n.x+uCamU*n.y;
  float dist=vz*length(r);bool sky=z>.9999999;if(sky)dist=1e7;
  vec3 c=texture(tWorld,vUv).rgb;
  if(uBlur>0.&&!sky){vec4 p=uPrevVP*vec4(uCamPos+r*vz,1.);vec2 pv=p.xy/p.w*.5+.5;vec2 v=(vUv-pv)*uBlur;float l=length(v);if(l>.035)v*=.035/l;
    if(l>.0006){float j=ign(gl_FragCoord.xy)-.5;vec3 s=vec3(0.);for(int i=0;i<uBlurN;i++){float t=(float(i)+.5+j)/float(uBlurN)-.5;s+=min(textureLod(tWorld,vUv+v*t,0.).rgb,vec3(60.));}c=s/float(uBlurN);}}
  vec4 cl=texture(tCloud,vUv);float cd=texture(tCloudD,vUv).r*1000.;
  float w=sky?1.:smoothstep(cd*.7,cd*1.05+10.,dist);
  o=vec4(c*mix(1.,cl.a,w)+cl.rgb*w,1.);
}`, cu);
  const bu = { tA: val(null), uPx: val(new V2()), uFirst: val(0) };
  const pDown = new Pass(/* glsl */`uniform sampler2D tA;uniform vec2 uPx;uniform float uFirst;in vec2 vUv;out vec4 o;
vec3 S(float x,float y){vec3 c=min(texture(tA,vUv+vec2(x,y)*uPx).rgb,vec3(400.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.02):c;}
void main(){vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.);
o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`, bu);
  const uu = { tA: val(null), uPx: val(new V2()), uK: val(1) };
  const pUp = new Pass(/* glsl */`uniform sampler2D tA;uniform vec2 uPx;uniform float uK;in vec2 vUv;out vec4 o;void main(){vec3 s=vec3(0.);
for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)s+=texture(tA,vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(s/16.*uK,1.);}`, uu, { blending: THREE.AdditiveBlending });
  const fu = { tA: val(null), tB: val(null), tCloud: U.tCloud, uExp: val(1), uAsp: val(1), uTime: U.uTime, uSun: val(new V3()), uSunC: val(new V3()), uHeat: val([new V4(), new V4()]), uHeatK: val(0), uVig: val(1), uG: val(0), uFade: val(0), uPx: val(new V2()), uSat: val(1.04), uWB: val(new V3(1, 1, 1)) };
  const pFinal = new Pass(/* glsl */`
uniform sampler2D tA,tB,tCloud;uniform float uExp,uAsp,uTime,uHeatK,uVig,uG,uFade,uSat;uniform vec3 uSun,uSunC,uWB;uniform vec4 uHeat[2];uniform vec2 uPx;in vec2 vUv;out vec4 o;
vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
vec3 film(vec3 x){x=mat3(.88,.06,.06,.08,.86,.06,.04,.08,.88)*x;const float a=1.04,m=.24,l=.36,c=1.18,b=.0;const float l0=(1.-m)*l/a,S0=m+l0,S1=m+a*l0,C2=a/(1.-S1);
  vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(m+l0),x),w1=1.-w0-w2;vec3 T=m*pow(max(x,1e-6)/m,vec3(c))+b,S=1.-(1.-S1)*exp(-C2*(x-S0)),Ln=m+a*(x-m);vec3 r=T*w0+Ln*w1+S*w2;return clamp(mat3(1.1463,-0.0732,-0.0732,-0.1037,1.1768,-0.0732,-0.0427,-0.1037,1.1463)*r,0.,1.);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 uv=vUv;
  // heat shimmer behind the nozzles
  for(int i=0;i<2;i++){vec2 a=uHeat[i].xy,b=uHeat[i].zw;vec2 s=vec2(uAsp,1.);vec2 ab=(b-a)*s,ap=(uv-a)*s;float L=max(dot(ab,ab),1e-6);float t=clamp(dot(ap,ab)/L,0.,1.);float d=length(ap-ab*t);float w=mix(.012,.045,t);
    float k=uHeatK*smoothstep(w,0.,d)*smoothstep(.02,.2,t)*(1.-t*.8);if(k>0.){vec2 q=uv*vec2(uAsp,1.)*95.;uv+=k*.0034*(vec2(vn(q+vec2(0.,uTime*31.)),vn(q.yx+vec2(uTime*27.,9.)))-.5);}}
  vec2 cc=uv-.5;float ca=dot(cc,cc)*.0016;
  vec3 c=vec3(texture(tA,uv-cc*ca*2.).r,texture(tA,uv).g,texture(tA,uv+cc*ca*2.).b);
  vec3 b=texture(tB,uv).rgb;c=mix(c,b,.055)+b*.012;
  // lens flare, dimmed by whatever covers the sun
  if(uSun.z>0.){float vis=0.;for(int i=0;i<8;i++){float a=float(i)*.785;vis+=clamp(textureLod(tA,uSun.xy+vec2(cos(a)/uAsp,sin(a))*.004,0.).g*.02,0.,1.)/8.;}
    if(vis>.01){vec2 s=(uv-uSun.xy)*vec2(uAsp,1.);float r=length(s),an=atan(s.y,s.x);float rays=pow(.5+.5*sin(an*7.+1.3),12.)+pow(.5+.5*sin(an*11.+.4),18.)*.6;
      vec3 fl=vec3(1.,.93,.82)*(.020/(r*9.+.05)+rays*.010*exp(-r*7.));vec2 dv=(.5-uSun.xy);
      for(int i=0;i<4;i++){float k=.55+float(i)*.42;vec2 g=uSun.xy+dv*k*1.4;float R=.018+.022*float((i*7)%4);float dd=length((uv-g)*vec2(uAsp,1.));fl+=mix(vec3(.5,.8,1.),vec3(1.,.6,.4),float(i)/3.)*smoothstep(R,R*.8,dd)*.0022;}
      c+=fl*vis*uSunC*uSun.z;}
    // shafts through the gaps in the cloud
    vec2 sd=uSun.xy-uv;float sj=h2(gl_FragCoord.xy+fract(uTime)*91.);vec3 sh=vec3(0.);for(int i=0;i<12;i++){float t=(float(i)+sj)/12.;vec3 q=textureLod(tB,clamp(uv+sd*t*.85,0.,1.),0.).rgb;sh+=max(q-.55/uExp,0.)/(1.+q*uExp*.12)*(1.-t*.55);}
    c+=min(sh/12.*uExp,vec3(1.6))/uExp*.085*exp(-length(sd*vec2(uAsp,1.))*1.1)*uSun.z;}
  c*=uExp*uWB;float vg=dot(cc*vec2(1.,.85),cc*vec2(1.,.85));c*=mix(1.,1.-vg*.55,uVig);
  // grey-out under sustained g
  float gk=smoothstep(.15,.75,sqrt(vg)*1.5+uG*.9-.35)*uG;c*=1.-gk*.92;float lu=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lu),c,uSat*(1.-uG*.75));
  c=film(c);c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(h2(gl_FragCoord.xy+fract(uTime)*417.)-.5)*.018;c*=1.-uFade;o=vec4(c,1.);
}`, fu);
  const pFXAA = new Pass(/* glsl */`uniform sampler2D tA;uniform vec2 uPx;in vec2 vUv;out vec4 o;float l(vec2 p){return dot(texture(tA,vUv+p*uPx).rgb,vec3(.299,.587,.114));}
void main(){vec3 m=texture(tA,vUv).rgb;float a=l(vec2(-1,-1)),b=l(vec2(1,-1)),c=l(vec2(-1,1)),d=l(vec2(1,1)),e=dot(m,vec3(.299,.587,.114));float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));
if(mx-mn<max(.04,mx*.1)){o=vec4(m,1.);return;}vec2 v=vec2(-((a+b)-(c+d)),((a+c)-(b+d)));float r=max((a+b+c+d)*.03125,.0078);float q=1./(min(abs(v.x),abs(v.y))+r);v=clamp(v*q,-8.,8.)*uPx;
vec3 A=.5*(texture(tA,vUv+v*(1./3.-.5)).rgb+texture(tA,vUv+v*(2./3.-.5)).rgb),B=A*.5+.25*(texture(tA,vUv-v*.5).rgb+texture(tA,vUv+v*.5).rgb);float L=dot(B,vec3(.299,.587,.114));o=vec4(L<mn||L>mx?A:B,1.);}`, { tA: val(null), uPx: val(new V2()) });
  const api = {
    cu, fu, get size() { return [W, H]; }, get worldDepth() { return world.depthTexture; },
    resize(w, h) {
      W = Math.max(64, w | 0); H = Math.max(64, h | 0);[world, full, ldr, ...bl].forEach(r => r && r.dispose());
      const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
      world = makeRT(W, H, { depthBuffer: true, depthTexture: dt, samples: Q.msaa ? 2 : 0 });
      full = makeRT(W, H, { depthBuffer: true, samples: Q.msaa }); ldr = makeRT(W, H, { type: THREE.UnsignedByteType });
      bl = []; let bw = W, bh = H; for (let i = 0; i < 7; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bl.push(makeRT(bw, bh, { type: THREE.HalfFloatType })); if (bh < 8) break; }
      U.uRes.value.set(W, H); clouds.resize(W, H); cu.uBlur.value = 0;
    },
    renderWorld(scene, cam) {
      renderer.setRenderTarget(world); renderer.clear(true, true, false); pSkyBG.render(world); renderer.render(scene, cam);
      cu.tWorld.value = world.texture; cu.tDepth.value = world.depthTexture; cu.uNF.value.set(cam.near, cam.far); cu.uBlurN.value = Math.max(2, Q.blur);
    },
    renderActors(scene, cam) { renderer.setRenderTarget(full); renderer.clear(true, true, false); pComp.render(full); renderer.render(scene, cam); },
    finish() {
      bu.tA.value = full.texture; let pw = W, ph = H; bu.uFirst.value = 1;
      for (const b of bl) { bu.uPx.value.set(1 / pw, 1 / ph); pDown.render(b); bu.tA.value = b.texture; pw = b.width; ph = b.height; bu.uFirst.value = 0; }
      for (let i = bl.length - 1; i > 0; i--) { uu.tA.value = bl[i].texture; uu.uPx.value.set(1 / bl[i].width, 1 / bl[i].height); uu.uK.value = .82; pUp.render(bl[i - 1]); }
      fu.tA.value = full.texture; fu.tB.value = bl[0].texture; fu.uAsp.value = W / H; fu.uPx.value.set(1 / W, 1 / H);
      pFinal.render(ldr); pFXAA.u.tA.value = ldr.texture; pFXAA.u.uPx.value.set(1 / W, 1 / H); pFXAA.render(null);
    },
  };
  return api;
})();
