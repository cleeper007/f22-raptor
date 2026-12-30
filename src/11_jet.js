// ============================================================ materials and assembly
const sunLight = new THREE.DirectionalLight(0xffffff, 1);
function actorMaterial(m, o = {}) { // haze, clouds in front, cloud shade, baked AO
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, pickU('tCloud', 'tCloudD', 'tFogC', 'uRes', 'uSunE', 'tAPL', 'tAPT', 'tCloudShadow', 'uShadowOrg', 'uCB', 'uCT', 'uSunDir'), o.uniforms || {});
    sh.vertexShader = (o.ao ? 'attribute float ao;\n' : '') + `varying float vAM,vCS,vAO,vBn;varying vec3 vOP;uniform vec3 uSunDir;${GLSL_CSHADOW}\n` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vAM=length(mvPosition.xyz);vCS=cloudSun((modelMatrix*vec4(transformed,1.)).xyz,uSunDir);vAO=${o.ao ? 'ao' : '1.'};vOP=position;vBn=vCS*max(dot(normalize(modelMatrix[1].xyz),uSunDir),0.);`);
    let f = sh.fragmentShader;
    f = `varying float vAM,vCS,vAO,vBn;varying vec3 vOP;${o.head || ''}${GLSL_ACTOR}\n` + f;
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );directLight.color*=vCS;'));
    f = f.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vAO*vAO*mix(.9,1.,vCS);reflectedLight.indirectSpecular*=mix(vAO*vAO,vAO,.4);' + (o.ao ? 'vec3 bE=directionalLights[0].color*(vBn*.34*(1.-vAO)*vAO)*vec3(1.,.97,.92);reflectedLight.indirectDiffuse+=bE*material.diffuseColor*RECIPROCAL_PI;reflectedLight.indirectSpecular+=bE*material.specularColor*RECIPROCAL_PI;' : ''));
    if (o.emissive) f = f.replace('#include <emissivemap_fragment>', o.emissive);
    f = f.replace('#include <opaque_fragment>', `${o.pre || ''}\n#include <opaque_fragment>\n${o.world ? 'vec3 wL,wT;airAt(gl_FragCoord.xy/uRes,vAM*.001,wL,wT);gl_FragColor.rgb=gl_FragColor.rgb*wT+wL*uSunE;' : 'gl_FragColor.rgb=actorAir(gl_FragColor.rgb,vAM);'}`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'actor' + JSON.stringify([!!o.ao, o.head, o.emissive, o.pre, !!o.world]);
  return m;
}
function mirrorGeo(g) { const h = g.clone(), p = h.attributes.position, n = h.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (const k of Object.keys(h.attributes)) { const a = h.attributes[k], s = a.itemSize, r = a.array; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const q = r[(i + 1) * s + c]; r[(i + 1) * s + c] = r[(i + 2) * s + c]; r[(i + 2) * s + c] = q; } } return h; }
const P3 = p => new V3(p[1], p[2], p[0] - CG);

const jetMats = {}, COCK = new V3(0, .13, -.84); // cockpit furniture offset

function buildJetMaterials() {
  const { map, pack } = paintF22(Q.tex), n = jetMats;
  n.skin = actorMaterial(new THREE.MeshStandardMaterial({ map, roughnessMap: pack, metalnessMap: pack, bumpMap: pack, bumpScale: 1.6, roughness: 1, metalness: 1, envMapIntensity: 1.1 }), { ao: true });
  n.hot = actorMaterial(new THREE.MeshStandardMaterial({ map, roughnessMap: pack, metalnessMap: pack, roughness: 1, metalness: 1 }), { ao: true, uniforms: { uAB: jetFx.uAB, uMil: jetFx.uMil }, head: 'uniform float uAB,uMil;', emissive: 'float dq=smoothstep(4.7,3.4,vOP.z);totalEmissiveRadiance+=vec3(1.,.36,.10)*(uAB*(2.+11.*dq*dq)+uMil*.9*dq*dq);' });
  n.glass = actorMaterial(new THREE.MeshPhysicalMaterial({ color: 0x0d0a05, metalness: 0, roughness: .025, transparent: true, opacity: .36, specularIntensity: 1, ior: 2.25, envMapIntensity: 1.3, side: THREE.FrontSide, depthWrite: false }), { pre: 'float fz=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.);vec3 gold=vec3(1.25,1.0,.60);outgoingLight*=mix(gold,vec3(1.),fz);diffuseColor.a=clamp(.50+fz*.46+dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular,vec3(.05)),0.,.97);' });
  n.dark = actorMaterial(new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .85 }));
  n.decal = actorMaterial(new THREE.MeshStandardMaterial({ map: paintDecals(), transparent: true, roughness: .55, metalness: .25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
const jetFx = { uAB: val(0), uMil: val(0) };
let f22Geo = null;
function f22Geometry() {
  if (f22Geo) return f22Geo; const P = F22.parts(), G = {}, H = P.hinge;
  for (const k of ['core', 'tub', 'glass', 'frame', 'inlet', 'duct', 'wing', 'boom', 'nzW', 'hot', 'misc', 'bay']) G[k] = P[k].build(k === 'glass' ? 80 : 36);
  G.fin = P.fin.build(); G.flap = P.flap.build(36, H.flap[0]); G.ail = P.ail.build(36, H.ail[0]); G.lef = P.lef.build(36, H.lef[0]); G.rud = P.rud.build(36, H.rud[0]); G.stab = P.stab.build(36, [17.0, 1.95, -.02]);
  G.nzU = P.nzU.build(36, H.nz[0]); G.nzL = P.nzL.build(36, H.nz[1]); G.doorI = P.doorI.build(36, [F22.BAY[0], .025, -.96]); G.doorO = P.doorO.build(36, [F22.BAY[0], .845, -.96]); G.H = H; return f22Geo = G;
}
class Jet {
  constructor() {
    const G = f22Geometry(), H = G.H, g = this.group = new THREE.Group(), M = jetMats; this.ctl = {}; const ao = [];
    const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || g).add(m); if (o.ao !== false) ao.push(m); return m; };
    this.body = ['core', 'frame', 'inlet', 'wing', 'boom', 'misc'].map(k => add(G[k], M.skin)); this.frame = this.body[1];
    add(G.duct, M.skin, { cast: false }); this.tub = add(G.tub, M.skin, { cast: false }); add(G.bay, M.skin, { cast: false }); add(G.nzW, M.skin); add(G.hot, M.hot, { cast: false });
    this.glass = add(G.glass, M.glass, { ao: false, cast: false }); this.glass.renderOrder = 5; this.glass.userData.noOcclude = true;
    const pair = (n, geo, pv, ax) => { const o = this.ctl[n] = []; for (const s of [1, -1]) { const h = new THREE.Group(); h.position.set(pv.x * s, pv.y, pv.z); g.add(h); add(s > 0 ? geo : (geo.userData.mir ||= mirrorGeo(geo)), M.skin, { parent: h }); h.userData.ax = new V3(ax.x, ax.y * s, ax.z * s); o.push(h); } };
    const hinge = (n, q) => { const a = P3(q[0]), b = P3(q[1]); pair(n, G[n], a, b.sub(a).normalize()); };
    hinge('flap', H.flap); hinge('ail', H.ail); hinge('lef', H.lef); hinge('rud', H.rud); pair('stab', G.stab, P3([17.0, 1.95, -.02]), new V3(1, 0, 0)); pair('nzU', G.nzU, P3(H.nz[0]), new V3(1, 0, 0)); pair('nzL', G.nzL, P3(H.nz[1]), new V3(1, 0, 0));
    pair('doorI', G.doorI, P3([F22.BAY[0], .025, -.96]), new V3(0, 0, -1)); pair('doorO', G.doorO, P3([F22.BAY[0], .845, -.96]), new V3(0, 0, 1));
    add(G.fin, M.skin); add(G.fin.userData.mir ||= mirrorGeo(G.fin), M.skin);
    this.decals(add); this.pilot(add); this.lights();
    if (!G.baked) { this.group.updateMatrixWorld(true); bakeAO(ao); G.baked = true; for (const k of ['flap', 'ail', 'lef', 'rud', 'stab', 'nzU', 'nzL', 'doorI', 'doorO', 'fin']) { /* mirrored copies were baked as their own meshes */ } }
    this.set({});
  }
  decals(add) {
    const patch = (fn, u0, v0, u1, v1, out) => { const n = 8, p = [], t = [], ix = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = fn(i / n, j / n); p.push(q[0], q[1], q[2]); t.push(lerp(u0, u1, i / n), 1 - lerp(v0, v1, j / n)); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal; if (N.getX(0) * out[0] + N.getY(0) * out[1] + N.getZ(0) * out[2] < 0) { ix.reverse(); g.setIndex(ix); g.computeVertexNormals(); } add(g, jetMats.decal, { ao: false, cast: false }).renderOrder = 2; };
    const W = F22.wing, wz = (s, y, k) => { const v = (s - W.LE(y)) / F22.wc(y); return W.Z(y) + k * (W.TH(y) * .5 * foil(v) + .006); };
    const roundel = (sd, k) => (a, b) => { const u = (a - .5) * 1.12, v = (b - .5) * .56, s = 12.95 + u * .664 + v * .748, y = 5.1 + u * .748 - v * .664; return [sd * y, wz(s, y, k), s - CG]; }; patch(roundel(-1, 1), 0, 0, .5, .5, [0, 1, 0]);
    patch(roundel(1, -1), 0, .5, .5, 1, [0, -1, 0]);
    for (const sd of [1, -1]) { const c = Math.cos(F22.finA), sn = Math.sin(F22.finA), f = F22.fin; patch((a, b) => { const h = 1.75 - b * 1.05, s = sd < 0 ? 13.72 + a * 1.72 : 15.44 - a * 1.72, v = (s - f.LE(h)) / (f.TE(h) - f.LE(h)), n = f.TH(h) * .5 * foil(v) + .006; return [sd * (F22.FB[0] + h * sn + n * c), F22.FB[1] + h * c - n * sn, s - CG]; }, .53, .02, .97, .62, [sd, 0, 0]); }
  }
  pilot(add) {
    const M = actorMaterial(new THREE.MeshStandardMaterial({ color: 0x3f4238, roughness: .9 })), H = actorMaterial(new THREE.MeshStandardMaterial({ color: 0x565a5c, roughness: .45 })), Vz = actorMaterial(new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: .08, metalness: .6 })), K = jetMats.dark, grp = this.crew = new THREE.Group(); grp.position.set(0, COCK.y, COCK.z); this.group.add(grp); const o = { ao: false, parent: grp, cast: false }, put = (g, m, s, y, z, rx = 0, sc) => { const q = add(g, m, o); q.position.set(y, z, s - CG); q.rotation.x = rx; if (sc) q.scale.set(...sc); return q; };
    const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12), sph = (r, ...q) => new THREE.SphereGeometry(r, 26, 18, ...q), mt = (c, r, m = 0) => actorMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
    const Gs = mt(0x2a2d28, .9), Bk = mt(0x101112, .7), Sk = mt(0x2f3336, .55, .3), Tan = mt(0x6b6350, .9), Gl = mt(0x55584a, .8);
    // seat: rails, back, bucket sides, headbox with side pads and yellow-black handles
    put(box(.40, .98, .09), Sk, 5.42, 0, .36, -.25); put(box(.34, .62, .07), Tan, 5.335, 0, .33, -.25); for (const x of [-1, 1]) { put(box(.05, 1.06, .13), Bk, 5.47, .215 * x, .40, -.25); put(box(.05, .24, .46), Sk, 5.10, .225 * x, .08); put(box(.055, .19, .15), Bk, 5.50, .135 * x, .93, -.22); }
    put(box(.25, .24, .15), Sk, 5.56, 0, .915, -.22); put(box(.19, .17, .06), Tan, 5.475, 0, .90, -.22); put(box(.36, .10, .46), Tan, 5.08, 0, .0, .08);
    // pilot
    put(cap(.145, .26), M, 5.20, 0, .40, -.22, [1.18, 1, .86]); put(cap(.105, .30), Gs, 5.13, 0, .40, -.22, [1.35, 1, 1.05]); const sh = put(cap(.082, .29), M, 5.20, 0, .625); sh.rotation.z = Math.PI / 2; put(cap(.055, .05), M, 5.16, 0, .74);
    put(sph(.142), H, 5.095, 0, .895, -.05, [.98, 1.03, 1.14]); put(sph(.134, 0, 6.3, .55, .95), Vz, 5.062, 0, .905, -1.05, [1.0, 1.06, 1.1]); put(sph(.062), Bk, 4.965, 0, .808, .35, [1, 1.12, .95]); const hs = put(new THREE.TorusGeometry(.13, .018, 8, 18, 2.2), Bk, 5.03, .07, .70, .2); hs.rotation.set(.3, 1.2, -.9);
    for (const x of [-1, 1]) { const a = put(cap(.055, .22), M, 5.09, .235 * x, .50, .55); a.rotation.z = .16 * x; const b = put(cap(.045, .24), M, 4.90, .285 * x, .335, 1.25); b.rotation.z = -.10 * x; put(sph(.05), Gl, 4.75, .30 * x, .30, 0, [.9, .8, 1.3]); const h = put(box(.045, .52, .02), Gs, 5.095, .085 * x, .47, -.24); h.rotation.z = .1 * x; }
    // glareshield cowl, consoles, HUD, shelf behind the seat
    put(new THREE.CylinderGeometry(.40, .40, .62, 28, 1, false, 0, Math.PI), Bk, 4.05, 0, .47, Math.PI / 2 + .05, [1, 1, .36]).rotation.set(-Math.PI / 2 - .05, -Math.PI / 2, 0); put(box(.70, .30, .06), Bk, 4.38, 0, .36, -.18); for (const x of [-1, 1]) put(box(.15, .12, 1.15), Bk, 4.86, .36 * x, .30);
    const gm = actorMaterial(new THREE.MeshStandardMaterial({ color: 0x3a5a48, transparent: true, opacity: .14, roughness: .04, side: THREE.DoubleSide, depthWrite: false })), hud = put(new THREE.PlaneGeometry(.29, .24), gm, 4.40, 0, .74, -.5); hud.renderOrder = 3; for (const x of [-1, 1]) put(box(.012, .27, .02), Bk, 4.40, .15 * x, .735, -.5);
    put(box(.56, .05, .74), Bk, 5.95, 0, .60, -.05); put(box(.30, .14, .34), Sk, 5.86, 0, .69, -.05); put(box(.1, .2, .3), Bk, 5.95, .2, .66); put(box(.1, .2, .3), Bk, 5.95, -.2, .66);
  }
  lights() {
    const mk = (c, p, r = .035) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.copy(P3(p)); this.group.add(m); return m; };
    this.nav = [mk(0xff0000, [12.75, -6.81, -.12]), mk(0x00ff30, [12.75, 6.81, -.12]), mk(0xffffff, [15.72, 2.96, 2.98], .025), mk(0xffffff, [15.72, -2.96, 2.98], .025)]; this.navC = [new THREE.Color(9, .15, .1), new THREE.Color(.1, 8, .8), new THREE.Color(9, 9, 9), new THREE.Color(9, 9, 9)];
  }
  // surfaces in degrees; positive = trailing edge down
  set({ pitch = 0, roll = 0, yaw = 0, flap = 0, lef = 0, brake = 0, tvc = 0, door = 0, t = 0 }) {
    const c = this.ctl, r = (n, i, d) => c[n][i].quaternion.setFromAxisAngle(c[n][i].userData.ax, d * DEG);
    for (const [i, s] of [[0, 1], [1, -1]]) {
      r('stab', i, -pitch * 22 - s * roll * 8); r('flap', i, flap - s * roll * 14 + brake * 30); r('ail', i, -s * roll * 24 - brake * 32); r('lef', i, lef); r('rud', i, s * yaw * 26 + brake * -24 );
      const q = -tvc * 18; r('nzU', i, q); r('nzL', i, q); r('doorI', i, -door * 95); r('doorO', i, -door * 95);
    }
    const st = (t % 1.3) < .06 || ((t + .16) % 1.3) < .05; this.nav.forEach((m, i) => { const k = i < 2 ? 1 : st ? 4 : .02; m.material.color.copy(this.navC[i]).multiplyScalar(k); });
  }
}
