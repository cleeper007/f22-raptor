// ============================================================ volumetric clouds
const GLSL_CLOUD = /* glsl */`
uniform sampler3D tBase,tDetail;uniform sampler2D tWeather;uniform float uCov,uCB,uCT,uCirrus;uniform vec2 uCloudWind;
const float WS=46000.;
float rm(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
float cloudCoarse(vec3 p,float h,out float hn,out vec2 w){
  hn=(h-uCB)/(uCT-uCB);w=vec2(0.);if(hn<=0.||hn>=1.)return 0.;
  w=textureLod(tWeather,(p.xz+uCloudWind)/WS,0.).rg;
  float cov=clamp(w.r+uCov-.5,0.,1.);cov=rm(cov,.34,.9);
  float top=mix(.22,1.,w.g*sqrt(cov+.02));
  float g=smoothstep(0.,.045,hn)*(1.-smoothstep(top*.45,top,hn));
  return cov*g;
}
float cloudDensity(vec3 p,float h,bool fine){
  float hn;vec2 w;float c=cloudCoarse(p,h,hn,w);if(c<=.005)return 0.;
  vec3 q=vec3(p.x+uCloudWind.x,h,p.z+uCloudWind.y);
  vec4 n=textureLod(tBase,q/vec3(6100.,4700.,6100.),0.);
  float d=rm(n.r,1.-c*1.02,1.)*sqrt(c);
  float bl=n.g*.6+n.b*.3+n.a*.1;d=rm(d,(1.-bl)*.32,1.);
  if(fine&&d>0.){
    vec3 e=textureLod(tDetail,q/690.+vec3(0.,-hn*.6,0.),0.).rgb;float ef=e.r*.6+e.g*.28+e.b*.12;
    vec3 e2=textureLod(tDetail,q/171.,0.).rgb;ef=ef*.68+e2.r*.32;
    ef=mix(1.-ef,ef,clamp(hn*7.,0.,1.));d=rm(d,ef*.50*(1.-d*.5),1.);
  }
  return clamp(d*3.4,0.,1.)*mix(.55,1.,hn);
}
const float SIG=.046;
// curved-earth altitude along a view ray
float altM(vec3 o,vec3 d,float t){return o.y+d.y*t+t*t*(1.-d.y*d.y)*7.862e-8;}
bool root2(float H,float oy,float mu,float c,out vec2 r){float C=oy-H,D=mu*mu-4.*c*C;if(D<0.)return false;D=sqrt(D);r=vec2(-mu-D,-mu+D)/(2.*c);return true;}
bool cloudSeg(vec3 o,vec3 d,out float a,out float b){
  float mu=d.y,c=max((1.-mu*mu)*7.862e-8,1e-12);vec2 rb,rt,rg;
  bool hb=root2(uCB,o.y,mu,c,rb),ht=root2(uCT,o.y,mu,c,rt),hg=root2(0.,o.y,mu,c,rg);
  float gnd=(hg&&rg.x>0.)?rg.x:1e9;
  if(o.y<uCB){a=rb.y;b=rt.y;if(a>gnd)return false;}
  else if(o.y<uCT){a=0.;b=(hb&&rb.x>0.)?rb.x:rt.y;}
  else{if(!ht||rt.x<0.)return false;a=rt.x;b=(hb&&rb.x>0.)?rb.x:rt.y;}
  return b>a;
}
float hg(float c,float g){float g2=g*g;return .0795775*(1.-g2)/pow(max(1.+g2-2.*g*c,1e-4),1.5);}
float cloudPhase(float c,float k){return mix(hg(c,-.22*k),hg(c,.78*k),.62)+.06*hg(c,.96*k)*k;}
float sunOD(vec3 p,float h,vec3 L,int n,float j){
  float od=0.,t=0.,dt=38.;for(int i=0;i<n;i++){float m=t+dt*(.35+.5*j);vec3 q=p+L*m;float hh=h+L.y*m;if(hh>uCT)break;od+=cloudDensity(q,hh,i<2)*dt;t+=dt;dt*=1.95;}
  return od*SIG;
}
vec3 cloudLight(float od,float cosT,vec3 sun,vec3 aT,vec3 aB,float hn,float d){
  float s=0.,a=1.,b=1.,k=1.;for(int i=0;i<4;i++){s+=b*cloudPhase(cosT,k)*exp(-od*a);a*=.34;b*=.62;k*=.55;}
  float pw=mix(1.,1.-exp(-d*9.),.45*(1.-.5*max(cosT,0.)));
  return sun*s*pw*1.55+mix(aB,aT,pow(clamp(hn,0.,1.),.55))*(.32+.68*exp(-d*1.4))*.30;
}
`;
const clouds = (() => {
  const shadow = makeRT(512, 512), fog = makeRT(1, 1);
  const uShadowSrc = { uOrg: val(new V3()) };
  const pShadow = new Pass(GLSL_CLOUD + /* glsl */`
uniform vec3 uOrg,uSunDir;in vec2 vUv;out vec4 o;void main(){
  vec2 q=uOrg.xy+(vUv-.5)*uOrg.z;vec3 L=vec3(uSunDir.x,max(uSunDir.y,.03),uSunDir.z);float od=0.;const int N=14;
  for(int i=0;i<N;i++){float h=uCB+(uCT-uCB)*(float(i)+.5)/float(N);vec3 p=vec3(q+L.xz/L.y*h,0.).xzy;p.y=h;od+=cloudDensity(p,h,false);}
  od*=(uCT-uCB)/float(N)/max(L.y,.35)*SIG*.55;o=vec4(mix(exp(-od),1.,.68*smoothstep(.45,.14,uSunDir.y)),0.,0.,1.);}`, { ...pickU('tBase', 'tDetail', 'tWeather', 'uCov', 'uCB', 'uCT', 'uCirrus', 'uCloudWind', 'uSunDir'), ...uShadowSrc });
  const AMB = /* glsl */`
void ambient(out vec3 aT,out vec3 aB){vec3 sh=normalize(vec3(uSunDir.x,0.,uSunDir.z));
  vec3 up=skyLum(vec3(0.,1.,0.)),sd=skyLum(normalize(sh+vec3(0.,.45,0.))),bk=skyLum(normalize(-sh+vec3(0.,.45,0.)));
  aT=(up*.4+sd*.2+bk*.4)*PI;aB=aT*.42+uSunE*sunTrans(.5,uSunDir.y)*max(uSunDir.y,0.)*vec3(.02,.035,.05);}`;
  const envU = pickU('tBase', 'tDetail', 'tWeather', 'uCov', 'uCB', 'uCT', 'uCirrus', 'uCloudWind', 'uSunDir', 'uSunE', 'uHaze', 'tTrans', 'tSky', 'uCamH', 'uCamPos', 'uCamR', 'uCamU', 'uCamF', 'tAPL', 'tAPT', 'uTime', 'uFrame', 'uRes');
  const mu = { ...envU, uSteps: val(80), uZoom: val(1), uLight: val(6), tHist: val(null), tHistD: val(null), uPrevVP: val(new M4()), uPrevPos: val(new V3()), uHasHist: val(0), uTexel: val(new V2()) };
  const pMarch = new Pass(GLSL_ATMO + GLSL_SKY + GLSL_AP + GLSL_CLOUD + AMB + /* glsl */`
uniform vec3 uCamPos,uCamR,uCamU,uCamF;uniform float uFrame,uZoom;uniform int uSteps,uLight;
in vec2 vUv;layout(location=0)out vec4 oC;layout(location=1)out vec4 oD;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec2 n=vUv*2.-1.;vec3 d=normalize(uCamF+uCamR*n.x+uCamU*n.y),o=uCamPos;
  float cosT=dot(d,uSunDir);vec3 aT,aB;ambient(aT,aB);
  vec3 C=vec3(0.);float T=1.,ds=0.,dw=0.;
  // cirrus sheet
  vec3 ciC=vec3(0.);float ciA=0.,ciT=0.;const float CH=9800.;
  {float c=max((1.-d.y*d.y)*7.862e-8,1e-12);vec2 r,g;if(root2(CH,o.y,d.y,c,r)){float t=o.y<CH?r.y:r.x;bool gh=root2(0.,o.y,d.y,c,g)&&g.x>0.&&g.x<t;
    if(t>0.&&t<350000.&&!gh){vec2 p=o.xz+d.xz*t+uCloudWind*.6;float a=textureLod(tWeather,p/vec2(118000.,64000.),0.).a,b=textureLod(tWeather,p.yx/vec2(21000.,33000.)+.3,0.).a;
      vec2 fp=vec2(p.x*.92+p.y*.39,p.y*.92-p.x*.39)+(b-.5)*vec2(1500.,520.);float f1=textureLod(tWeather,fp/vec2(23000.,8200.),0.).a,f2=textureLod(tWeather,fp.xy/vec2(10500.,4300.)+.41,0.).a;
      float fade=smoothstep(120000.,30000.,t),fib=mix(.5,f1*.6+f2*.4,fade);float x=rm(a*.72+b*.34,.62-.32*uCirrus,1.25-.2*uCirrus);x*=clamp(.25+1.55*fib,.1,1.6);x=max(0.,x-(.5-fib)*.22)*uCirrus*.95*x;ciT=t;ciA=1.-exp(-x*1.9/max(abs(d.y),.16));ciA*=smoothstep(350000.,160000.,t);
      vec3 s=uSunE*sunTrans(9.8,uSunDir.y);ciC=s*(cloudPhase(cosT,.9)*1.5+.05)+aT*.13;vec3 L,TT;airAt(vUv,t*.001,L,TT);ciC=ciC*TT+L*uSunE;}}}
  if(o.y>CH&&ciA>0.){C+=ciC*ciA;T*=1.-ciA;ds+=ciT*ciA;dw+=ciA;}
  float a,b;
  if(cloudSeg(o,d,a,b)&&a<90000.){
    b=min(b,min(a+45000.,110000.));
    float j=fract(ign(gl_FragCoord.xy)+uFrame*.61803399),seg=b-a;
    float base=max(38.*uZoom,seg/float(uSteps)*.55*uZoom);float t=a+base*j;vec3 sunC=uSunE*sunTrans(2.2,uSunDir.y);int miss=0;
    for(int i=0;i<uSteps*2;i++){
      if(t>=b||T<.012)break;
      float st=max(base,t*(2.1/float(uSteps))*uZoom);vec3 p=o+d*t;float h=altM(o,d,t),hn;vec2 w;
      if(miss>1){float c=cloudCoarse(p,h,hn,w);if(c<=.005){t+=st*2.;continue;}miss=0;t-=st*.9;t=max(t,a);continue;}
      float den=cloudDensity(p,h,t<42000.);
      if(den>0.){miss=0;hn=(h-uCB)/(uCT-uCB);float od=sunOD(p,h,uSunDir,uLight,j);
        vec3 L=cloudLight(od,cosT,sunC,aT,aB,hn,den);float e=den*SIG,k=exp(-e*st),dT=T*(1.-k);
        dT*=smoothstep(110000.,60000.,t);C+=L*dT;ds+=t*dT;dw+=dT;T-=dT;}
      else miss++;
      t+=st;
    }
    if(T<.012)T=0.;
    if(dw>1e-4){float m=ds/dw;vec3 L,TT;airAt(vUv,m*.001,L,TT);float al=1.-T;C=C*TT+L*uSunE*al;}
  }
  if(o.y<=CH&&ciA>0.){C+=ciC*ciA*T;ds+=ciT*ciA*T;dw+=ciA*T;T*=1.-ciA;}
  oC=vec4(C,T);oD=vec4(dw>1e-4?ds/dw*.001:400.,0.,0.,1.);
}`, mu);
  // temporal accumulation
  const tu = { tCur: val(null), tCurD: val(null), ...mu };
  const pTAA = new Pass(/* glsl */`
uniform sampler2D tCur,tCurD,tHist;uniform mat4 uPrevVP;uniform vec3 uCamPos,uCamR,uCamU,uCamF;uniform float uHasHist;uniform vec2 uTexel;
in vec2 vUv;layout(location=0)out vec4 oC;layout(location=1)out vec4 oD;
void main(){
  vec4 c=texture(tCur,vUv),mn=c,mx=c,av=c;float dep=texture(tCurD,vUv).r;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){if(x==0&&y==0)continue;vec2 q=vUv+vec2(x,y)*uTexel;vec4 s=texture(tCur,q);mn=min(mn,s);mx=max(mx,s);av+=s;dep=min(dep,texture(tCurD,q).r);}
  av/=9.;vec2 n=vUv*2.-1.;vec3 d=normalize(uCamF+uCamR*n.x+uCamU*n.y);
  vec4 pc=uPrevVP*vec4(uCamPos+d*dep*1000.,1.);vec2 pu=pc.xy/pc.w*.5+.5;
  bool ok=uHasHist>.5&&pc.w>0.&&all(greaterThan(pu,vec2(0.)))&&all(lessThan(pu,vec2(1.)));
  vec4 pad=(mx-mn)*.18;vec4 h=clamp(texture(tHist,pu),mn-pad,mx+pad);
  float hw=min(uHasHist/(uHasHist+1.),.94);oC=ok?mix(mix(c,av,mix(.55,.14,smoothstep(1.5,9.,dep))),h,hw):mix(c,av,.7);oD=vec4(dep,0.,0.,1.);
}`, tu);
  // how much cloud sits between the camera and the jet, for flying through the soup
  const fu = { ...envU, uJetD: val(24) };
  const pFog = new Pass(GLSL_ATMO + GLSL_SKY + GLSL_CLOUD + AMB + /* glsl */`
uniform vec3 uCamPos,uCamF;out vec4 o;uniform float uJetD;void main(){
  float d=0.;for(int i=0;i<4;i++){vec3 p=uCamPos+normalize(uCamF)*uJetD*(float(i)+.5)/4.;d+=cloudDensity(p,p.y,true)*.25;}
  vec3 aT,aB;ambient(aT,aB);float hn=clamp((uCamPos.y-uCB)/(uCT-uCB),0.,1.);float od=d>0.?sunOD(uCamPos,uCamPos.y,uSunDir,6,.5):0.;
  vec3 L=cloudLight(od,dot(normalize(uCamF),uSunDir),uSunE*sunTrans(2.2,uSunDir.y),aT,aB,hn,d);
  float T=exp(-d*SIG*uJetD*.55);o=vec4(L*(1.-T),T);}`, fu);
  let cur, hist = [], hi = 0, w = 0, h = 0;
  return {
    shadow, fog, AMB, march: mu, fogU: fu,
    resize(W, H) {
      w = Math.max(64, Math.round(W * Q.cloud)); h = Math.max(36, Math.round(H * Q.cloud));
      [cur, ...hist].forEach(r => r && r.dispose()); cur = makeRT(w, h, { count: 2 }); hist = [0, 1].map(() => makeRT(w, h, { count: 2 })); mu.uHasHist.value = 0; mu.uTexel.value.set(1 / w, 1 / h);
      for (const r of [cur, ...hist]) r.textures[1].minFilter = r.textures[1].magFilter = THREE.LinearFilter;
    },
    updateShadow() {
      const s = 72000, g = s / 512, L = U.uSunDir.value, k = U.uCamPos.value;
      const ox = Math.round(k.x / g) * g, oz = Math.round(k.z / g) * g; void L;
      uShadowSrc.uOrg.value.set(ox, oz, s); pShadow.render(shadow); U.uShadowOrg.value.set(ox, oz, s); U.tCloudShadow.value = shadow.texture;
    },
    update(camVP) {
      mu.uSteps.value = Q.steps; mu.uZoom.value = clamp(U.uCamU.value.length() / .55, .4, 1); mu.uLight.value = Q.light; pMarch.render(cur);
      tu.tCur.value = cur.textures[0]; tu.tCurD.value = cur.textures[1]; mu.tHist.value = hist[hi].textures[0];
      const n = hist[hi ^ 1]; pTAA.render(n); hi ^= 1; mu.uHasHist.value = Math.min(mu.uHasHist.value + 1, 60); mu.uPrevVP.value.copy(camVP);
      U.tCloud.value = n.textures[0]; U.tCloudD.value = n.textures[1];
      pFog.render(fog); U.tFogC.value = fog.texture;
    },
    cut() { mu.uHasHist.value = 0; },
  };
})();

// Sky + sea reflected in the jet's skin and in the water
const environment = (() => {
  const rt = makeRT(512, 256, { wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  const u = { ...pickU('tBase', 'tDetail', 'tWeather', 'uCov', 'uCB', 'uCT', 'uCirrus', 'uCloudWind', 'uSunDir', 'uSunE', 'uHaze', 'tTrans', 'tSky', 'uCamH', 'uCamPos') };
  const p = new Pass(GLSL_ATMO + GLSL_SKY + GLSL_CLOUD + clouds.AMB + /* glsl */`
uniform vec3 uCamPos;in vec2 vUv;out vec4 o;
vec3 above(vec3 d,int steps){
  vec3 s=skyLum(d);float cosT=dot(d,uSunDir);vec3 aT,aB;ambient(aT,aB);vec3 C=vec3(0.);float T=1.,m=0.,dw=0.,a,b;
  if(cloudSeg(uCamPos,d,a,b)&&a<60000.){b=min(b,a+26000.);float st=(b-a)/float(steps),t=a+st*.5;vec3 sc=uSunE*sunTrans(2.2,uSunDir.y);
    for(int i=0;i<steps;i++){vec3 q=uCamPos+d*t;float h=altM(uCamPos,d,t),den=cloudDensity(q,h,false);if(den>0.){float od=sunOD(q,h,uSunDir,4,.5);float dT=T*(1.-exp(-den*SIG*st*.6));C+=dT*cloudLight(od,cosT,sc,aT,aB,(h-uCB)/(uCT-uCB),den);T-=dT;m+=t*dT;dw+=dT;}t+=st;if(T<.02)break;}
    if(dw>1e-4){float f=exp(-m/dw/38000.);C=mix(s*(1.-T),C,f);}}
  return s*T+C;
}
void main(){
  float ph=(vUv.x-.5)*2.*PI,th=(vUv.y-.5)*PI;vec3 d=vec3(cos(ph)*cos(th),sin(th),sin(ph)*cos(th));
  float hz=-sqrt(max(uCamH,.001)*2./Rg);
  if(d.y>hz)o=vec4(above(d,22),1.);
  else{
    vec3 aT,aB;ambient(aT,aB);float mu=-d.y;vec3 r=normalize(vec3(d.x,mu+.12,d.z));float F=.02+.98*pow(1.-mu,5.)*.42;
    vec3 sun=uSunE*sunTrans(.01,uSunDir.y);vec3 w=(sun*uSunDir.y+aT)*vec3(.0022,.0125,.026)/PI;
    vec3 c=w+F*skyLum(r);vec3 H=normalize(uSunDir-d);float t2=(1.-H.y*H.y)/(H.y*H.y);c+=sun*exp(-t2/.055)/(4.*PI*.055*pow(H.y,4.)*max(mu,.12))*.025;
    float dist=min(uCamH/max(mu,.004),120.);vec3 T=exp(-dist*vec3(.012,.02,.038));c=c*T+skyLum(d);
    o=vec4(c,1.);
  }
}`, u);
  const pmrem = new THREE.PMREMGenerator(renderer); let prt = null;
  return {
    rt, update(scene) {
      p.render(rt); U.tEnv.value = rt.texture;
      prt = pmrem.fromEquirectangular(rt.texture, prt); if (scene) scene.environment = prt.texture;
    },
  };
})();
