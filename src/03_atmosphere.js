// ============================================================ physically based sky (Hillaire 2020)
const atmosphere = (() => {
  const trans = makeRT(256, 64), ms = makeRT(32, 32), sky = makeRT(192, 144), ap = makeRT(1024, 32, { count: 2 });
  const pTrans = new Pass(GLSL_ATMO + /* glsl */`
in vec2 vUv;out vec4 o;
void main(){
  vec2 x=clamp((vUv-vec2(.5/256.,.5/64.))/vec2(255./256.,63./64.),0.,1.);
  float H=sqrt(ATM*(2.*Rg+ATM)),rho=H*x.y,r=sqrt(rho*rho+Rg*Rg),h=rho*rho/(r+Rg);
  float a=Rt-r,b=rho+H,d=a+x.x*(b-a);
  float mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  vec3 od=vec3(0.);float dt=d/48.;
  for(int i=0;i<48;i++){vec3 sR,e;float sM;medium(max(altAt(h,mu,(float(i)+.5)*dt),0.),sR,sM,e);od+=e*dt;}
  o=vec4(exp(-od),1.);
}`, { uHaze: U.uHaze, tTrans: val(null) });
  const pMS = new Pass(GLSL_ATMO + /* glsl */`
in vec2 vUv;out vec4 o;
void main(){
  vec2 x=clamp((vUv-.5/32.)*32./31.,0.,1.);float muS=x.x*2.-1.,h=max(x.y*ATM,.01);
  vec3 sun=vec3(sqrt(1.-muS*muS),muS,0.);vec3 L2=vec3(0.),F=vec3(0.);
  for(int i=0;i<8;i++)for(int j=0;j<8;j++){
    float ph=2.*PI*(float(i)+.5)/8.,ct=1.-2.*(float(j)+.5)/8.,st=sqrt(1.-ct*ct);
    vec3 d=vec3(cos(ph)*st,ct,sin(ph)*st);float mu=d.y,nu=dot(d,sun);
    float tg=hitGround(h,mu),tm=tg>0.?tg:hitTop(h,mu);vec3 T=vec3(1.),l=vec3(0.),f=vec3(0.);float dt=tm/20.;
    for(int k=0;k<20;k++){
      float t=(float(k)+.5)*dt,hh=max(altAt(h,mu,t),0.);vec3 sR,e;float sM;medium(hh,sR,sM,e);
      vec3 sc=sR+sM,st2=exp(-e*dt),inv=(1.-st2)/max(e,1e-7);
      l+=T*sc*inv*sunTrans(hh,((Rg+h)*muS+t*nu)/(Rg+hh))*.0795775;f+=T*sc*inv;T*=st2;
    }
    if(tg>0.)l+=T*sunTrans(0.,muS)*max(muS,0.)*.06/PI;
    L2+=l/64.;F+=f/64.;
  }
  o=vec4(L2/(1.-F),1.);
}`, pickU('uHaze', 'tTrans'));
  const pSky = new Pass(GLSL_ATMO + GLSL_SCATTER + /* glsl */`
uniform float uCamH;uniform vec3 uSunDir;in vec2 vUv;out vec4 o;
void main(){
  float h=max(uCamH,.002),r=Rg+h,beta=acos(clamp(sqrt(h*(2.*Rg+h))/r,0.,1.)),zha=PI-beta,a;
  float u=clamp((vUv.x-.5/192.)*192./191.,0.,1.);
  if(vUv.y<.5){float c=1.-2.*vUv.y;a=zha*(1.-c*c);}else{float c=2.*vUv.y-1.;a=zha+beta*c*c;}
  float mu=cos(a),st=sin(a),ca=1.-2.*u*u,muS=uSunDir.y;
  float nu=clamp(st*sqrt(1.-muS*muS)*ca+mu*muS,-1.,1.);
  float tg=vUv.y>.5?hitGround(h,min(mu,-1e-5)):-1.;
  vec3 L,T;scatter(h,mu,muS,nu,tg>=0.?tg:hitTop(h,mu),32,L,T);o=vec4(L,1.);
}`, pickU('uHaze', 'tTrans', 'tMS', 'uCamH', 'uSunDir'));
  const pAP = new Pass(GLSL_ATMO + GLSL_SCATTER + /* glsl */`
uniform float uCamH;uniform vec3 uSunDir,uCamR,uCamU,uCamF;in vec2 vUv;
layout(location=0)out vec4 oL;layout(location=1)out vec4 oT;
void main(){
  vec2 p=gl_FragCoord.xy;float s=floor(p.x/32.);vec2 q=vec2(p.x-s*32.,p.y)/32.*2.-1.;q*=32./31.;
  vec3 d=normalize(uCamF+uCamR*q.x+uCamU*q.y);float h=max(uCamH,.002);
  float k=(s+.5)/32.,dist=200.*k*k;float tg=hitGround(h,d.y);if(tg>0.)dist=min(dist,tg*1.02+.05);
  vec3 L,T;scatter(h,d.y,uSunDir.y,dot(d,uSunDir),dist,6+int(s)/3,L,T);oL=vec4(L,1.);oT=vec4(T,1.);
}`, pickU('uHaze', 'tTrans', 'tMS', 'uCamH', 'uSunDir', 'uCamR', 'uCamU', 'uCamF'));
  return {
    sky,
    initLUTs() { U.tTrans.value = null; pTrans.render(trans); U.tTrans.value = trans.texture; pMS.render(ms); U.tMS.value = ms.texture; },
    update() { pSky.render(sky); U.tSky.value = sky.texture; pAP.render(ap); U.tAPL.value = ap.textures[0]; U.tAPT.value = ap.textures[1]; },
    // same transmittance integral on the CPU, used to colour the direct light on aircraft
    sunColor(hKm, mu) {
      const r = 6360 + hKm, top = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + 6460 * 6460)), od = [0, 0, 0], n = 48; let t0 = 0;
      const muH = -Math.sqrt(hKm * (12720 + hKm)) / r; const vis = sstep(-0.0047, 0.0047, mu - muH);
      for (let i = 0; i < n; i++) {
        const a = (i + 1) / n, t1 = top * a * a, dt = t1 - t0, t = t0 + dt / 2; t0 = t1;
        const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - 6360), dR = Math.exp(-h / 8), dM = Math.exp(-h / 1.2) * U.uHaze.value + Math.exp(-h / 5) * .06, o3 = Math.max(0, 1 - Math.abs(h - 25) / 15);
        od[0] += (0.005802 * dR + 0.00444 * dM + 0.00065 * o3) * dt; od[1] += (0.013558 * dR + 0.00444 * dM + 0.001881 * o3) * dt; od[2] += (0.0331 * dR + 0.00444 * dM + 0.000085 * o3) * dt;
      }
      return od.map(x => Math.exp(-x) * vis);
    },
  };
})();
