// ============================================================ tiling noise, generated on the GPU once
const GLSL_HASH = /* glsl */`
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h33(ivec3 p){return vec3(pcg(uvec3(p+4096)))/4294967295.;}
int imod(int a,int n){return ((a%n)+n)%n;}
ivec3 im3(ivec3 p,int n){return ivec3(imod(p.x,n),imod(p.y,n),imod(p.z,n));}
float worley(vec3 p,int n){p*=float(n);ivec3 c=ivec3(floor(p));vec3 f=fract(p);float d=1e9;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 o=ivec3(x,y,z);vec3 q=vec3(o)+h33(im3(c+o,n))-f;d=min(d,dot(q,q));}
  return 1.-clamp(sqrt(d),0.,1.);}
vec2 worley2(vec3 p,int n){p*=float(n);ivec3 c=ivec3(floor(p));vec3 f=fract(p);float d=9.,e=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 o=ivec3(x,y,z);vec3 q=vec3(o)+h33(im3(c+o,n))-f;float r=length(q);if(r<d){e=d;d=r;}else e=min(e,r);}
  return vec2(d,e);}
float perlin(vec3 p,int n){p*=float(n);ivec3 c=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r[8];
  for(int i=0;i<8;i++){ivec3 o=ivec3(i&1,(i>>1)&1,i>>2);vec3 g=h33(im3(c+o,n)+77)*2.-1.;r[i]=dot(normalize(g),f-vec3(o));}
  return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);}
float pfbm(vec3 p,int n,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*perlin(p+float(i)*.37,n);n*=2;a*=.5;}return s;}
float remap(float x,float a,float b,float c,float d){return c+(x-a)*(d-c)/(b-a);}
`;
const noise = (() => {
  const vol = n => { const t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping; return t; };
  const base = vol(128), detail = vol(32);
  const rep = { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
  const weather = makeRT(512, 512, rep), foam = makeRT(1024, 1024, Object.assign({ anisotropy: Math.min(8, maxAniso) }, rep));
  const uz = { uZ: val(0) };
  const pB = new Pass(GLSL_HASH + /* glsl */`uniform float uZ;in vec2 vUv;out vec4 o;void main(){vec3 p=vec3(vUv,uZ);
  float pf=clamp(pfbm(p,4,5)*1.5+.5,0.,1.);pf=mix(1.,pf,.5);pf=abs(pf*2.-1.);
  float w1=worley(p,4)*.625+worley(p,8)*.25+worley(p,16)*.125,w2=worley(p,8)*.625+worley(p,16)*.25+worley(p,32)*.125,w3=worley(p,16)*.75+worley(p,32)*.25;
  o=vec4(clamp(remap(pf,0.,1.,w1,1.),0.,1.),w1,w2,w3);}`, uz);
  const pD = new Pass(GLSL_HASH + /* glsl */`uniform float uZ;in vec2 vUv;out vec4 o;void main(){vec3 p=vec3(vUv,uZ);
  float a=worley(p,2),b=worley(p,4),c=worley(p,8),d=worley(p,16);o=vec4(a*.625+b*.25+c*.125,b*.625+c*.25+d*.125,c*.75+d*.25,1.);}`, uz);
  // weather map: r coverage, g cloud height, b wind gusts, a cirrus streaks
  const pW = new Pass(GLSL_HASH + /* glsl */`in vec2 vUv;out vec4 o;void main(){
  vec3 p=vec3(vUv,.31);float big=pfbm(p,3,4)*1.6+.5;
  vec2 wq=vUv+.02*vec2(pfbm(p,8,3),pfbm(p+.5,8,3));
  float cell=worley(vec3(wq,.13),9)*.6+worley(vec3(wq,.77),19)*.4;
  float cov=clamp(cell*.8+big*.62-.32,0.,1.);
  float top=clamp(pfbm(p+.4,10,3)*1.8+.5+(cov-.5)*.7,0.,1.);
  float gust=clamp(pfbm(p+.7,6,6)*1.7+.5,0.,1.);
  vec2 q=vUv+.05*vec2(pfbm(p,4,4),pfbm(p+.2,4,4));
  float ci=0.,am=.5;for(int i=0;i<5;i++){int n=3<<i;float v=0.;for(int k=0;k<4;k++)v+=perlin(vec3(q.x+float(k)*.006,q.y*1.+float(k)*.0015,.2+float(i)*.17),n)*.25;ci+=am*v;am*=.62;}
  o=vec4(cov,top,gust,clamp(ci*2.1+.42,0.,1.));}`);
  // foam: r connected lace (cell walls), g soft clumps, b fine churned bubbles
  const pF = new Pass(GLSL_HASH + /* glsl */`in vec2 vUv;out vec4 o;void main(){
  vec3 p=vec3(vUv,.5);vec2 w=vUv+.030*vec2(pfbm(p,5,5),pfbm(p+.3,5,5)),w2=vUv+.012*vec2(pfbm(p+.1,12,4),pfbm(p+.7,12,4));
  vec2 a=worley2(vec3(w,.21),9),b=worley2(vec3(w2,.61),22),c=worley2(vec3(w2,.9),50);
  float A=1.-smoothstep(.0,.26,a.y-a.x),B=1.-smoothstep(.0,.30,b.y-b.x),C=1.-smoothstep(.0,.36,c.y-c.x);float br=clamp(pfbm(p+.45,7,5)*2.2+.55,0.,1.);
  float lace=clamp(max(A*.95*br,B*.75*(.35+br*.65))+C*.30*br,0.,1.);
  float soft=clamp(pfbm(p+.6,6,6)*1.55+.5,0.,1.);float fine=clamp(pfbm(p+.2,24,5)*1.35+.5+(C-.35)*.28,0.,1.);
  o=vec4(lace,soft,fine,1.);}`);
  return {
    build() {
      for (let i = 0; i < 128; i++) { uz.uZ.value = (i + .5) / 128; pB.render(base, i); }
      for (let i = 0; i < 32; i++) { uz.uZ.value = (i + .5) / 32; pD.render(detail, i); }
      pW.render(weather); pF.render(foam); renderer.setRenderTarget(null);
      U.tBase.value = base.texture; U.tDetail.value = detail.texture; U.tWeather.value = weather.texture;
    }, foam, weather,
  };
})();
