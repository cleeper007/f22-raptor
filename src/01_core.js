// ============================================================ core helpers
import * as THREE from 'three';
const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4, Quat = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sat = x => clamp(x, 0, 1);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const DEG = Math.PI / 180;
const mod = (a, n) => ((a % n) + n) % n;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Quality presets. "scale" is the internal render scale; the auto-tuner moves it while you fly.
const QUALITY = {
  low:    { scale: 0.65, cloud: 0.34, steps: 40, light: 4, fft: 128, grid: 96,  msaa: 0, tex: 2048, blur: 0 },
  medium: { scale: 0.85, cloud: 0.42, steps: 56, light: 5, fft: 256, grid: 128, msaa: 2, tex: 4096, blur: 4 },
  high:   { scale: 1.0,  cloud: 0.5,  steps: 80, light: 6, fft: 256, grid: 128, msaa: 4, tex: 4096, blur: 7 },
  ultra:  { scale: 1.4,  cloud: 0.6,  steps: 120, light: 7, fft: 256, grid: 160, msaa: 4, tex: 4096, blur: 9 },
};
const store = {
  get(k, d) { try { const v = localStorage.getItem('f22.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('f22.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const isTouch = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches;
let qName = store.get('quality', isTouch ? 'low' : 'high');
if (!QUALITY[qName]) qName = 'high';
let Q = QUALITY[qName];

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass does its own encoding
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const gl = renderer.getContext();
const hasFloatRT = !!gl.getExtension('EXT_color_buffer_float');
gl.getExtension('EXT_color_buffer_half_float');
gl.getExtension('OES_texture_float_linear');
const maxAniso = renderer.capabilities.getMaxAnisotropy();

// Full-screen pass
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const FS_VERT = `precision highp float;in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const FRAG_HEAD = `precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;\n`;
class Pass {
  constructor(frag, uniforms = {}, opt = {}) {
    this.u = uniforms;
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: opt.vert || FS_VERT, fragmentShader: FRAG_HEAD + frag, uniforms, defines: opt.defines || {}, depthTest: false, depthWrite: false, blending: opt.blending ?? THREE.NoBlending, transparent: !!opt.blending });
    this.mesh = new THREE.Mesh(fsGeo, this.mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  render(target, layer = 0) { renderer.setRenderTarget(target, layer); renderer.render(this.scene, fsCam); }
}
function makeRT(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o));
}
const val = v => ({ value: v });

// Uniforms shared by reference between every shader in the scene.
const U = {
  uTime: val(0), uFrame: val(0), uHaze: val(1.0),
  uSunDir: val(new V3(0, 1, 0)), uSunE: val(new V3(1, 1, 1)),
  uCamPos: val(new V3()), uCamH: val(1),            // metres / km
  uCamR: val(new V3()), uCamU: val(new V3()), uCamF: val(new V3()), // scaled by tan(fov)
  uRes: val(new V2(1, 1)),
  tTrans: val(null), tMS: val(null), tSky: val(null), tAPL: val(null), tAPT: val(null), tEnv: val(null),
  tBase: val(null), tDetail: val(null), tWeather: val(null), tCloudShadow: val(null), uShadowOrg: val(new V3(0, 0, 60000)),
  uCov: val(0.45), uCloudWind: val(new V2()), uCB: val(1150), uCT: val(3700), uCirrus: val(0.5),
  tCloud: val(null), tCloudD: val(null), tFogC: val(null),
};
const pickU = (...n) => Object.fromEntries(n.map(k => [k, U[k]]));
