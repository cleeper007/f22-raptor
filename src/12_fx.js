// ============================================================ effects
const fx = (() => {
  const root = new THREE.Group();
  const SOFT = /* glsl */`uniform sampler2D tDepthW;uniform vec2 uNF;
  float seaFade(float m,float soft){float z=textureLod(tDepthW,gl_FragCoord.xy/uRes,0.).r*2.-1.;float d=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));return clamp((d-m)/soft,0.,1.);}`;
  const fxU = { ...pickU('tCloud', 'tCloudD', 'tFogC', 'uRes', 'uSunE', 'tAPL', 'tAPT', 'uTime', 'uSunDir', 'tCloudShadow', 'uShadowOrg', 'uCB', 'uCT'), tNoise: val(null), tDetail: U.tDetail, tBase: U.tBase, tDepthW: val(null), uNF: val(new V2()), uSunC: val(new V3(1, 1, 1)), uAmb: val(new V3(.2, .3, .5)) };

  // ---- afterburner: a small raymarched volume behind each nozzle, with shock cells
  const plumeU = { ...fxU, uAB: jetFx.uAB, uMil: jetFx.uMil, uEye: val(new V3()), uLen: val(8), uGain: val(1), uDay: val(1) };
  const plumeMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: plumeU, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: `precision highp float;in vec3 position;uniform mat4 modelViewMatrix,projectionMatrix;out vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: FRAG_HEAD + /* glsl */`uniform vec3 uEye;uniform float uAB,uMil,uTime,uLen,uGain,uDay;uniform sampler3D tDetail;in vec3 vP;out vec4 o;const vec3 B=vec3(.95,.75,5.);
    void main(){vec3 ro=uEye,rd=normalize(vP-uEye);vec3 iv=1./rd,a=(-B-ro)*iv,b=(B-ro)*iv,mn=min(a,b),mx=max(a,b);float t0=max(max(max(mn.x,mn.y),mn.z),0.),t1=min(min(mx.x,mx.y),mx.z);if(t1<=t0)discard;
      vec3 s=vec3(0.);const int N=22;float dt=(t1-t0)/float(N),j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
      for(int i=0;i<N;i++){vec3 p=ro+rd*(t0+(float(i)+j)*dt);float z=p.z+5.;float L=uLen;float t=z/L;if(t>1.)continue;
        float n=textureLod(tDetail,vec3(p.x*.7,p.y*.7+uTime*1.3,z*.32-uTime*9.),0.).r;
        float wx=mix(.60,.26,pow(t,.7)),wy=mix(.17,.25,smoothstep(0.,.35,t))*(1.-.45*t);
        vec2 q=abs(p.xy)/vec2(wx,wy);float e=mix(5.,2.,smoothstep(0.,.18,t));float r=pow(pow(q.x,e)+pow(q.y,e),1./e);r*=1.+(n-.5)*.7*t;
        float cell=1.05-.35*t,ph=abs(fract(z/cell+.18)-.5)*2.;
        float body=exp(-r*r*2.1)*pow(1.-t,2.6)*(.55+.45*exp(-t*7.));
        float dia=exp(-pow(r/(.18+.62*ph),2.)*2.4)*pow(1.-ph,2.2)*exp(-t*5.2)*2.6;
        float rim=exp(-pow((r-.92)*3.6,2.))*exp(-t*5.)*.55;
        s+=(mix(vec3(1.,.40,.13),vec3(1.,.36,.24),uDay)*body*(.55+.9*n)*mix(1.,.20,uDay)+mix(vec3(1.,.62,.30),vec3(1.,.50,.36),uDay)*dia*mix(1.7,.85,uDay)+vec3(.60,.36,.42)*(rim*.35+body*.10*exp(-t*3.))*mix(1.,.10,uDay))*uAB*dt;
        s+=vec3(.55,.33,.2)*exp(-r*r*3.)*exp(-t*9.)*uMil*.10*dt;}
      o=vec4(s*10.*uGain,1.);}` });
  const plumeGeo = new THREE.BoxGeometry(1.9, 1.5, 10);
  function makePlumes(jet) { return [1, -1].map(s => { const m = new THREE.Mesh(plumeGeo, plumeMat); m.position.set(.77 * s, -.06, 16.45 - CG + 5); m.renderOrder = 8; m.frustumCulled = false; const inv = new M4(); m.onBeforeRender = (r, sc, cam) => { plumeU.uEye.value.copy(cam.position).applyMatrix4(inv.copy(m.matrixWorld).invert()); plumeMat.uniformsNeedUpdate = true; }; jet.group.add(m); return m; }); }

  // ---- condensation: suction-side vapour, leading-edge vortices, transonic cone
  const vapU = { ...fxU, uEye: val(new V3()), uVap: val(0), uCone: val(0), uL: val(new V3()), uSpd: val(250) };
  const vapMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: vapU, transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: plumeMat.vertexShader,
    fragmentShader: FRAG_HEAD + /* glsl */`uniform vec3 uEye,uL,uSunC,uAmb;uniform float uVap,uCone,uTime,uSpd;uniform sampler3D tDetail,tBase;in vec3 vP;out vec4 o;const vec3 B=vec3(8.,6.5,7.);
    float seg(vec3 p,vec3 a,vec3 b,out float t){vec3 d=b-a;t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t);}
    float den(vec3 p){vec3 q=vec3(abs(p.x),p.y,p.z);float f=uTime*uSpd*.09;float n=textureLod(tDetail,vec3(p.xy*.21,p.z*.13-f),0.).r,n2=textureLod(tDetail,vec3(p.xy*.62+.3,p.z*.34-f*1.7),0.).g;float d=0.,c0=0.;
      if(uVap>.01){float t;float r=seg(q,vec3(1.75,.28,-3.4),vec3(2.5,1.05,6.5),t);float w=mix(.16,.85,t);d+=exp(-r*r/(w*w))*smoothstep(0.,.1,t)*(1.-t*.7)*2.6*smoothstep(-.05,.2,q.y);
        float le=-3.99+.888*q.x,te=5.76-.306*q.x;float c=(p.z-le)/(te-le);float top=q.y-(.2-.05*(q.x-2.));if(q.x>1.8&&q.x<6.8&&c>0.&&c<1.6){float h=.12+.85*sin(clamp(c,0.,1.)*2.6)*uVap;d+=smoothstep(h,0.,top)*smoothstep(-.10,.10,top)*smoothstep(0.,.12,c)*smoothstep(1.6,.7,c)*smoothstep(6.6,2.6,q.x)*1.7;}
        d*=uVap*1.3;}
      if(uCone>.01){float z=p.z+.6,r=length(vec2(p.x,p.y*1.12));float R=1.55+z*.98-z*z*.045;float w=.24+.11*max(z,0.);float e=(r-R)/w;c0=(exp(-e*e)*1.0+smoothstep(R,R-1.6,r)*.20*smoothstep(1.2,4.2,z))*smoothstep(-.1,1.3,z)*smoothstep(5.1,2.6,z+(n-.5)*1.2)*uCone*(.45+.9*n);}
      return max(0.,d*(.25+1.25*n)-(1.-n2)*.62*step(.001,d))+c0*.62;}
    void main(){vec3 rd=normalize(vP-uEye),iv=1./rd,a=(-B-uEye)*iv,b=(B-uEye)*iv,mn=min(a,b),mx=max(a,b);float t0=max(max(max(mn.x,mn.y),mn.z),0.),t1=min(min(mx.x,mx.y),mx.z);
      // stop the ray where it meets the jet: wing plane, fuselage, fins
      {float t=(.08-uEye.y)/rd.y;vec3 h=uEye+rd*t;for(int i=0;i<3;i++){t=(.17-.046*clamp(abs(h.x)-2.,0.,5.)-uEye.y)/rd.y;h=uEye+rd*t;}float x=abs(h.x);bool on=x<2.1?(h.z>-4.7&&h.z<5.):(x<6.8&&h.z>-3.99+.888*x&&h.z<min(5.76-.306*x,9.8-.97*x));if(x>1.9&&x<4.4&&h.z>2.54+.9*x&&h.z<8.3)on=true;if(t>0.&&on)t1=min(t1,t);
       vec3 R=vec3(1.25,.92,8.6),e=(uEye-vec3(0.,.05,-1.6))/R,k=rd/R;float A2=dot(k,k),B2=dot(e,k),D=B2*B2-A2*(dot(e,e)-1.);if(D>0.){float s=(-B2-sqrt(D))/A2;if(s>0.)t1=min(t1,s);}
       for(int i=0;i<2;i++){float s=i==0?1.:-1.;vec3 N2=vec3(.887*s,-.4617,0.),P0=vec3(1.55*s,.26,0.);float q=dot(P0-uEye,N2)/dot(rd,N2);vec3 f=uEye+rd*q;float hh=(f.y-.26)/.887;if(q>0.&&hh>0.&&hh<3.2&&f.z>2.3+.4224*hh&&f.z<6.35-.4224*hh)t1=min(t1,q);}}
      if(t1<=t0)discard;
      const int N=52;float dt=(t1-t0)/float(N),j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))+uTime*7.)),T=1.;vec3 C=vec3(0.);float g=dot(rd,uL);float ph=.6+1.8*pow(max(g,0.),6.);
      for(int i=0;i<N;i++){vec3 p=uEye+rd*(t0+(float(i)+j)*dt);float d=den(p);if(d>.004){float sh=exp(-den(p+uL*.5)*1.6);float k=1.-exp(-d*dt*1.25);C+=T*k*(uSunC*sh*ph*.24+uAmb*.30);T*=1.-k;}}
      if(T>.995)discard;o=vec4(C,1.-T);}` });
  function makeVapor(jet) { const m = new THREE.Mesh(new THREE.BoxGeometry(16, 13, 14), vapMat); m.renderOrder = 7; m.frustumCulled = false; const inv = new M4(); m.onBeforeRender = (r, s, cam) => { inv.copy(m.matrixWorld).invert(); vapU.uEye.value.copy(cam.position).applyMatrix4(inv); vapU.uL.value.copy(U.uSunDir.value).transformDirection(inv); vapMat.uniformsNeedUpdate = true; }; jet.group.add(m); return m; }

  // ---- sprite particles: smoke, fire, sparks, spray
  const MAX = 2600, pool = [], quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const A0 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), A1 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), A2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);[A0, A1, A2].forEach((a, i) => { a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('i' + i, a); }); quad.instanceCount = 0; quad.boundingSphere = new THREE.Sphere(new V3(), 1e9);
  const partMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: fxU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `precision highp float;precision highp sampler2D;in vec3 position;in vec4 i0,i1,i2;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 uSunDir;${GLSL_CSHADOW}out vec2 vQ;out vec4 vC;out vec3 vT;out float vM,vS;out vec3 vL;
    void main(){vec4 c=viewMatrix*vec4(i0.xyz,1.);float a=i2.x,s=sin(a),k=cos(a);vQ=position.xy;vec2 q=mat2(k,s,-s,k)*position.xy;vC=i1;vT=vec3(i2.y,i2.z,a);c.xy+=q*i0.w*vec2(1.,i2.w);vM=length(c.xyz);vS=cloudSun(i0.xyz,uSunDir);
    vec3 L=(viewMatrix*vec4(uSunDir,0.)).xyz;vL=vec3(mat2(k,-s,s,k)*L.xy,L.z);gl_Position=projectionMatrix*c;}`,
    fragmentShader: FRAG_HEAD + `uniform float uTime;` + GLSL_ACTOR + SOFT + /* glsl */`uniform sampler2D tNoise;uniform vec3 uSunC,uAmb;in vec2 vQ;in vec4 vC;in vec3 vT;in float vM,vS;in vec3 vL;out vec4 o;
    void main(){float r=length(vQ);if(r>1.)discard;float ty=vT.x,sd=vT.y;vec2 n1=texture(tNoise,vQ*.23+vec2(sd*7.1,sd*3.7)).rg,n2=texture(tNoise,vQ*.61+vec2(sd*2.3,sd*9.1)).rg;
      if(ty<.5||ty>2.5){float n=n1.g*.65+n2.r*.45;float d=smoothstep(1.,.15,r+(n-.5)*.85);float al=vC.a*d;if(ty>2.5)al*=smoothstep(.25,.75,n2.r*.7+n1.r*.5+.12);al*=seaFade(vM,ty>2.5?3.:6.);if(al<.003)discard;
        vec3 N=normalize(vec3(vQ+(n1-.5)*.9,sqrt(max(1.-r*r,.05))));float l=.38+.62*clamp(dot(N,vL)*.6+.45,0.,1.);float back=pow(clamp(-vL.z,0.,1.),3.)*(1.-d)*1.2;vec3 c=vC.rgb*(uSunC*vS*(l+back)*.30+uAmb*.33);if(ty>2.5)c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*1.25,.6);c=actorAir(c,vM);o=vec4(c*al,al);}
      else if(ty<1.5){float n=n1.r*.6+n2.g*.7;float d=smoothstep(1.,.1,r+(n-.55)*1.1);float heat=d*vC.a;vec3 c=mix(vec3(.95,.17,.0),vec3(1.,.50,.13),smoothstep(.12,.8,heat))*heat*heat*vC.r;float sf=seaFade(vM,4.);o=vec4(c*sf,min(heat*2.2,.97)*sf);}
      else{float d=exp(-r*r*5.)*(1.-r);o=vec4(vC.rgb*d*vC.a,0.);}}` });
  const pm = new THREE.Mesh(quad, partMat); pm.frustumCulled = false; pm.renderOrder = 10; root.add(pm);
  function emit(o) { if (pool.length >= MAX) pool.shift(); pool.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 4, life: 1, t: 0, r: 1, g: 1, b: 1, a: 1, type: 0, rot: Math.random() * 6.28, seed: Math.random(), drag: 1, grav: 0, asp: 1, fade: 1 }, o)); }

  // ---- ribbons: missile smoke, contrails, wingtip vortices
  const ribbonMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...fxU, uTint: val(new V3(1, 1, 1)) }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `precision highp float;precision highp sampler2D;in vec3 position,tan;in vec4 aux;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 uSunDir;${GLSL_CSHADOW}out vec3 vA;out float vM,vS,vK;out vec2 vL;
    void main(){vec4 c=viewMatrix*vec4(position,1.);vec3 t=(viewMatrix*vec4(tan,0.)).xyz;vec3 v=normalize(c.xyz);vec3 s=cross(t,v);float sl=length(s);s=sl>1e-4?s/sl:vec3(1.,0.,0.);c.xyz+=s*aux.x*aux.y;vA=vec3(aux.x,aux.z,aux.w);vK=sl;vM=length(c.xyz);vS=cloudSun(position,uSunDir);vec3 L=(viewMatrix*vec4(uSunDir,0.)).xyz;vL=vec2(dot(L,s),dot(L,-v));gl_Position=projectionMatrix*c;}`,
    fragmentShader: FRAG_HEAD + GLSL_ACTOR + SOFT + /* glsl */`uniform sampler2D tNoise;uniform vec3 uSunC,uAmb;in vec3 vA;in float vM,vS,vK;in vec2 vL;out vec4 o;
    void main(){float x=vA.x;float n=texture(tNoise,vec2(vA.z*.021,x*.16+vA.z*.004)).g,n2=texture(tNoise,vec2(vA.z*.093,x*.4)).r;float e=1.-abs(x);float d=smoothstep(0.,.75,e+(n*.6+n2*.4-.5)*.75*step(.0,1.));float al=vA.y*d*mix(.5,1.,smoothstep(0.,.35,vK));al*=smoothstep(3.,28.,vM);if(al<.003)discard;
      float l=.4+.6*clamp(x*vL.x*.7+sqrt(max(0.,1.-x*x))*vL.y*.6+.4,0.,1.);float bk=pow(clamp(-vL.y,0.,1.),4.)*1.3;vec3 c=uSunC*vS*(l+bk)*.29+uAmb*.33;c=actorAir(c,vM);o=vec4(c*al,al);}` });
  class Ribbon {
    constructor(o) { Object.assign(this, { n: 260, w0: .3, w1: 3, life: 10, alpha: .8, step: 6, grow: 1 }, o); const n = this.n; this.pts = []; this.dist = 0; const g = this.geo = new THREE.BufferGeometry(); this.P = new Float32Array(n * 6); this.T = new Float32Array(n * 6); this.X = new Float32Array(n * 8);
      for (const [k, a, s] of [['position', this.P, 3], ['tan', this.T, 3], ['aux', this.X, 4]]) { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new V3(), 1e9);
      this.mesh = new THREE.Mesh(g, ribbonMat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; root.add(this.mesh); this.on = true; }
    push(p, k = 1) { const L = this.pts[0], q = { x: p.x, y: p.y, z: p.z, t: 0, k, d: this.dist }; if (this.head) { const h = this.head; if (L) { const d = Math.hypot(p.x - L.x, p.y - L.y, p.z - L.z); if (d < this.step) { Object.assign(h, { x: p.x, y: p.y, z: p.z, k, d: L.d + d }); return; } this.dist = L.d + d; q.d = this.dist; } this.pts.unshift(q); if (this.pts.length > this.n - 1) this.pts.pop(); } else { this.pts.unshift(q); } this.head = { ...q }; }
    update(dt) { const P = this.pts; for (const p of P) p.t += dt; while (P.length && P[P.length - 1].t > this.life) P.pop(); const list = this.head && this.on ? [this.head, ...P] : P, n = Math.min(list.length, this.n);
      for (let i = 0; i < n; i++) { const p = list[i], a = list[Math.max(0, i - 1)], b = list[Math.min(n - 1, i + 1)]; let tx = a.x - b.x, ty = a.y - b.y, tz = a.z - b.z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const u = p.t / this.life, w = lerp(this.w0, this.w1, Math.pow(u, .55)), al = this.alpha * p.k * Math.pow(1 - u, 1.4) * (i === n - 1 ? 0 : 1);
        for (const s of [0, 1]) { const j = (i * 2 + s) * 3, k = (i * 2 + s) * 4; this.P[j] = p.x; this.P[j + 1] = p.y; this.P[j + 2] = p.z; this.T[j] = tx; this.T[j + 1] = ty; this.T[j + 2] = tz; this.X[k] = s ? 1 : -1; this.X[k + 1] = w; this.X[k + 2] = al; this.X[k + 3] = p.d % 47000; } }
      this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6)); for (const k of ['position', 'tan', 'aux']) this.geo.attributes[k].needsUpdate = true; return P.length > 0; }
    clear() { this.pts = []; this.head = null; this.geo.setDrawRange(0, 0); }
    dispose() { root.remove(this.mesh); this.geo.dispose(); }
  }
  const dying = [];
  const release = r => { r.on = false; dying.push(r); };

  // ---- tracers
  const TM = 160, tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]); const T0 = new THREE.InstancedBufferAttribute(new Float32Array(TM * 3), 3), T1 = new THREE.InstancedBufferAttribute(new Float32Array(TM * 3), 3); T0.setUsage(THREE.DynamicDrawUsage); T1.setUsage(THREE.DynamicDrawUsage); tg.setAttribute('a', T0); tg.setAttribute('b', T1); tg.instanceCount = 0; tg.boundingSphere = new THREE.Sphere(new V3(), 1e9);
  const tm = new THREE.Mesh(tg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `precision highp float;in vec3 position,a,b;uniform mat4 viewMatrix,projectionMatrix;out vec2 q;void main(){vec4 A=viewMatrix*vec4(a,1.),B=viewMatrix*vec4(b,1.);vec4 c=mix(A,B,position.y);vec3 s=normalize(cross(B.xyz-A.xyz,c.xyz));c.xyz+=s*position.x*max(.05,-c.z*.0011);q=position.xy;gl_Position=projectionMatrix*c;}`, fragmentShader: `precision highp float;in vec2 q;out vec4 o;void main(){float d=exp(-q.x*q.x*5.);o=vec4(vec3(1.,.55,.18)*d*q.y*q.y*26.,1.);}` })); tm.frustumCulled = false; tm.renderOrder = 9; root.add(tm);

  const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
  const tmp = new V3();
  const api = {
    root, fxU, plumeU, vapU, ribbonMat, makePlumes, makeVapor, emit, Ribbon, release, pool,
    init() { fxU.tNoise.value = noise.foam.texture; },
    tracers(list) { const n = Math.min(TM, list.length); for (let i = 0; i < n; i++) { const b = list[i]; T0.setXYZ(i, b.p.x, b.p.y, b.p.z); tmp.copy(b.v).multiplyScalar(-.022).add(b.p); T1.setXYZ(i, b.p.x * 2 - tmp.x, b.p.y * 2 - tmp.y, b.p.z * 2 - tmp.z); } tg.instanceCount = n; T0.needsUpdate = T1.needsUpdate = true; },
    update(dt, cam) {
      for (let i = pool.length - 1; i >= 0; i--) { const p = pool[i]; p.t += dt; if (p.t >= p.life) { pool.splice(i, 1); continue; } const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z; p.dd = dx * dx + dy * dy + dz * dz; }
      pool.sort((a, b) => b.dd - a.dd); let n = 0;
      for (const p of pool) { const u = p.t / p.life; if (p.type === 2 && p.t < 0) continue; A0.setXYZW(n, p.x, p.y, p.z, lerp(p.s0, p.s1, Math.pow(u, .6))); const a = p.a * (p.type === 1 ? Math.pow(1 - u, 1.1) : Math.min(1, u * 14) * Math.pow(1 - u, p.fade)); A1.setXYZW(n, p.r, p.g, p.b, a); A2.setXYZW(n, p.rot + u * (p.seed - .5) * 1.5 * (p.asp === 1 ? 1 : 0), p.type, p.seed, p.asp); n++; }
      quad.instanceCount = n; A0.needsUpdate = A1.needsUpdate = A2.needsUpdate = true;
      for (let i = dying.length - 1; i >= 0; i--) if (!dying[i].update(dt)) { dying[i].dispose(); dying.splice(i, 1); }
    },
    explode(p, v, big = 1) {
      emit({ ...at(p), type: 2, s0: 60 * big, s1: 90 * big, life: .16, r: 60, g: 42, b: 24, drag: 0 });
      for (let i = 0; i < 54 * big; i++) { const d = dir(), s = 8 + 78 * Math.random() ** 1.6; emit({ ...at(p, d, 3), vx: v.x * .55 + d.x * s, vy: v.y * .55 + d.y * s, vz: v.z * .55 + d.z * s, type: 1, s0: 1.5 + Math.random() * 3, s1: 5 + 11 * Math.random() ** 2, life: .35 + Math.random() * .95, r: 9 + Math.random() * 12, drag: 1.5, a: 1 }); }
      for (let i = 0; i < 60 * big; i++) { const d = dir(), s = 6 + 50 * Math.random() ** 1.5, g = .05 + Math.random() * .20; emit({ ...at(p, d, 4), vx: v.x * .5 + d.x * s, vy: v.y * .5 + d.y * s + 3, vz: v.z * .5 + d.z * s, type: 0, s0: 2 + Math.random() * 4, s1: 12 + 24 * Math.random() ** 1.7, life: 4 + Math.random() * 6, r: g, g: g * .96, b: g * .92, a: .75, drag: 1.1, grav: -1.2 }); }
      for (let i = 0; i < 12 * big; i++) { const d = dir(), s = 4 + Math.random() * 14; emit({ ...at(p, d, 2), vx: v.x * .55 + d.x * s, vy: v.y * .55 + d.y * s, vz: v.z * .55 + d.z * s, type: 1, s0: 4 + Math.random() * 3, s1: 12 + Math.random() * 9, life: .5 + Math.random() * .6, r: 34, drag: 1.6 }); }
      // burning pieces that fall away on smoky arcs
      for (let i = 0; i < 9 * big; i++) { const d = dir(), s = 40 + Math.random() * 70, g0 = 10 + Math.random() * 10; for (let k = 0; k < 11; k++) { const t = k * .085, q = (1 - Math.exp(-.6 * t)) / .6; emit({ x: p.x + d.x * s * q, y: p.y + d.y * s * q - .5 * g0 * t * t, z: p.z + d.z * s * q, vx: v.x * .55 + d.x * s * .12, vy: v.y * .55 + d.y * s * .12, vz: v.z * .55 + d.z * s * .12, type: k > 8 ? 1 : 0, s0: k > 8 ? 1.2 : .7, s1: k > 8 ? 2.4 : 3.5 + (11 - k) * .5, life: k > 8 ? .9 : 2 + Math.random() * 1.6, r: k > 8 ? 14 : .12, g: .115, b: .11, a: .6, drag: .5, grav: 2 }); } }
      for (let i = 0; i < 40; i++) { const d = dir(), s = 60 + Math.random() * 150; emit({ ...at(p), vx: v.x * .7 + d.x * s, vy: v.y * .7 + d.y * s, vz: v.z * .7 + d.z * s, type: 2, s0: .8, s1: .2, life: .7 + Math.random() * 1.6, r: 30, g: 14, b: 4, drag: .7, grav: 12 }); }
    },
    splash(p, big = 1) {
      for (let i = 0; i < 40 * big; i++) { const a = Math.random() * 6.28, o = Math.random() * 3 * big, u = (14 + Math.random() * 34) * Math.sqrt(big); emit({ x: p.x + Math.cos(a) * o, y: Math.max(.5, 0), z: p.z + Math.sin(a) * o, vx: Math.cos(a) * u * .22, vy: u, vz: Math.sin(a) * u * .22, type: 3, s0: 1.2 * big, s1: 9 * big, life: 2.2 + Math.random() * 2.4, r: 1, g: 1, b: 1, a: .8, drag: .7, grav: 11, asp: 1.5 }); }
    },
    puff(p) { emit({ ...at(p), vx: rnd(3), vy: 14, vz: rnd(3), type: 3, s0: .5, s1: 2.6, life: .8, a: .7, drag: .8, grav: 14, asp: 1.8 }); },
    spray(p, f, k) { for (const s of [-1, 1]) emit({ x: p.x + rnd(3) - f.z * s * 3, y: .8, z: p.z + rnd(3) + f.x * s * 3, vx: f.x * 34 - f.z * s * (9 + rnd(4)), vy: 9 + Math.random() * 12 * k, vz: f.z * 34 + f.x * s * (9 + rnd(4)), type: 3, s0: 2, s1: 10 + 10 * k, life: 1.4 + Math.random() * 1.1, a: .42 * k, drag: 1.1, grav: 7 }); },
    clear() { pool.length = 0; dying.splice(0).forEach(r => r.dispose()); },
  };
  function at(p, d, k = 0) { return { x: p.x + (d ? d.x * k : 0), y: p.y + (d ? d.y * k : 0), z: p.z + (d ? d.z * k : 0) }; }
  function dir() { const y = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - y * y); return { x: Math.cos(a) * r, y, z: Math.sin(a) * r }; }
  return api;
})();
