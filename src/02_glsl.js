// ============================================================ shared GLSL
const GLSL_ATMO = /* glsl */`
#define PI 3.14159265359
const float Rg=6360.,ATM=100.,Rt=6460.;
const vec3 kRay=vec3(.005802,.013558,.0331),kOz=vec3(.00065,.001881,.000085);
uniform float uHaze;uniform sampler2D tTrans;
vec2 transUV(float h,float mu){
  float r=Rg+h,H=sqrt(ATM*(2.*Rg+ATM)),rho=sqrt(max(h*(2.*Rg+h),0.));
  float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+Rt*Rt,0.)));
  float a=Rt-r,b=rho+H;
  vec2 x=vec2((d-a)/(b-a),rho/H);
  return x*vec2(255./256.,63./64.)+vec2(.5/256.,.5/64.);
}
vec3 sunTrans(float h,float mu){
  h=max(h,.001);
  float muH=-sqrt(h*(2.*Rg+h))/(Rg+h);
  return textureLod(tTrans,transUV(h,mu),0.).rgb*smoothstep(-.0047,.0047,mu-muH);
}
void medium(float h,out vec3 sR,out float sM,out vec3 ext){
  float dR=exp(-h/8.),dM=exp(-h/1.2)*uHaze+exp(-h/5.)*.06;
  sR=kRay*dR;sM=.003996*dM;ext=sR+.00444*dM+kOz*max(0.,1.-abs(h-25.)/15.);
}
float altAt(float h,float mu,float t){float r=Rg+h;float q=t*(t+2.*r*mu);return h+q/(sqrt(max(r*r+q,0.))+r);}
float phR(float c){return .0596831*(1.+c*c);}
float phM(float c){float g=.8,g2=.64;return .1193662*((1.-g2)*(1.+c*c))/((2.+g2)*pow(max(1.+g2-2.*g*c,1e-4),1.5));}
float hitGround(float h,float mu){float r=Rg+h;float d=r*r*(mu*mu-1.)+Rg*Rg;if(d<0.||mu>0.)return -1.;return max(0.,-r*mu-sqrt(d));}
float hitTop(float h,float mu){float r=Rg+h;return -r*mu+sqrt(max(r*r*(mu*mu-1.)+Rt*Rt,0.));}
`;
const GLSL_SCATTER = /* glsl */`
uniform sampler2D tMS;
vec3 msAt(float h,float mu){return textureLod(tMS,vec2(mu*.5+.5,clamp(h/ATM,0.,1.))*(31./32.)+.5/32.,0.).rgb;}
// in-scattered light and transmittance along a ray; sunlight normalised to 1
void scatter(float h,float mu,float muS,float nu,float tMax,int steps,out vec3 L,out vec3 T){
  L=vec3(0.);T=vec3(1.);float t0=0.,pr=phR(nu),pm=phM(nu);
  for(int i=0;i<steps;i++){
    float a=(float(i)+1.)/float(steps);float t1=tMax*a*a;float dt=t1-t0;float t=t0+dt*.5;
    float hh=max(altAt(h,mu,t),0.);float r=Rg+hh;
    float ms=((Rg+h)*muS+t*nu)/r;
    vec3 sR,ext;float sM;medium(hh,sR,sM,ext);
    vec3 S=sunTrans(hh,ms)*(sR*pr+sM*pm)+msAt(hh,ms)*(sR+sM);
    vec3 st=exp(-ext*dt);L+=T*(S-S*st)/max(ext,1e-7);T*=st;t0=t1;
  }
}
`;
const GLSL_SKY = /* glsl */`
uniform sampler2D tSky;uniform float uCamH;uniform vec3 uSunDir,uSunE;
vec2 skyUV(vec3 d){
  float h=max(uCamH,.002),r=Rg+h;float beta=acos(clamp(sqrt(h*(2.*Rg+h))/r,0.,1.));float zha=PI-beta;
  float a=acos(clamp(d.y,-1.,1.)),v;
  if(a<zha){v=.5*(1.-sqrt(max(0.,1.-a/zha)));v=min(v,.5-.5/144.);}
  else{v=.5+.5*sqrt(clamp((a-zha)/beta,0.,1.));v=max(v,.5+.5/144.);}
  vec2 A=normalize(d.xz+vec2(1e-5,0.)),B=normalize(uSunDir.xz+vec2(1e-6,0.));
  float u=sqrt(max(0.,.5-.5*dot(A,B)));
  return vec2(u*(191./192.)+.5/192.,v);
}
vec3 skyLum(vec3 d){return textureLod(tSky,skyUV(d),0.).rgb*uSunE;}
`;
const GLSL_AP = /* glsl */`
uniform sampler2D tAPL,tAPT;
const float AP_MAX=200.;
void airAt(vec2 suv,float km,out vec3 L,out vec3 T){
  float s=sqrt(clamp(km/AP_MAX,0.,1.))*32.-.5,w=1.;
  if(s<0.){w=km/(AP_MAX*(.5/32.)*(.5/32.));s=0.;}
  s=min(s,30.999);float s0=floor(s),f=s-s0;
  vec2 p=clamp(suv*32.,.5,31.5);
  vec2 a=vec2((s0*32.+p.x)/1024.,p.y/32.),b=a+vec2(1./32.,0.);
  L=mix(textureLod(tAPL,a,0.).rgb,textureLod(tAPL,b,0.).rgb,f)*w;
  T=mix(vec3(1.),mix(textureLod(tAPT,a,0.).rgb,textureLod(tAPT,b,0.).rgb,f),w);
}
`;
const GLSL_ENV = /* glsl */`
uniform sampler2D tEnv;
vec3 envLod(vec3 d,float l){return textureLod(tEnv,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),l).rgb;}
`;
const GLSL_CSHADOW = /* glsl */`
uniform sampler2D tCloudShadow;uniform vec3 uShadowOrg;uniform float uCB,uCT;
// fraction of direct sun reaching a world position
float cloudSun(vec3 wp,vec3 sun){
  if(wp.y>uCT)return 1.;
  vec2 q=wp.xz-sun.xz/max(sun.y,.03)*wp.y;
  vec2 uv=(q-uShadowOrg.xy)/uShadowOrg.z+.5;
  float s=textureLod(tCloudShadow,uv,0.).r;
  vec2 e=smoothstep(.5,.42,abs(uv-.5));s=mix(.72,s,e.x*e.y);
  return mix(s,1.,smoothstep(uCB,uCT,wp.y));
}
`;
// Applied to every aircraft, missile, ship and particle: haze plus any cloud in front of it.
const GLSL_ACTOR = /* glsl */`
uniform sampler2D tCloud,tCloudD,tFogC;uniform vec2 uRes;uniform vec3 uSunE;
${GLSL_AP}
vec3 actorAir(vec3 c,float m){
  vec2 s=gl_FragCoord.xy/uRes;vec3 L,T;airAt(s,m*.001,L,T);
  c=c*T+L*uSunE;
  float cd=textureLod(tCloudD,s,0.).r*1000.;vec4 cl=textureLod(tCloud,s,0.);
  float w=smoothstep(cd*.75,cd*1.15+20.,m)*step(120.,m);
  c=mix(c,c*cl.a+cl.rgb,w);
  vec4 f=textureLod(tFogC,vec2(.5),0.);
  float k=clamp(m/40.,0.,1.);
  return mix(c,c*f.a+f.rgb,k*(1.-w));
}
`;
