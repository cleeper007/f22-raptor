// ============================================================ geometry toolkit. Aircraft space: s = metres aft of the nose, y = out along the wing, z = up
const CG = 10.6;
function table(...rows) { // monotone cubic through (x, y) pairs
  const x = rows.map(r => r[0]), y = rows.map(r => r[1]), n = x.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return t => { if (t <= x[0]) return y[0]; if (t >= x[n - 1]) return y[n - 1]; let i = 0; while (t > x[i + 1]) i++; const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u; return y[i] * (2 * u3 - 3 * u2 + 1) + m[i] * h * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + m[i + 1] * h * (u3 - u2); };
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const ATLAS = { S: 4096, k: 200, top: 8, bot: 1420, side: 2840, fin: 3500, sw: 3500 };
const uvPx = (px, py) => [px / ATLAS.S, 1 - py / ATLAS.S];
const uvTop = p => uvPx(40 + p[0] * 200, ATLAS.top + Math.abs(p[1]) * 200);
const uvBot = p => uvPx(40 + p[0] * 200, ATLAS.bot + Math.abs(p[1]) * 200);
const uvSide = p => uvPx(40 + p[0] * 200, ATLAS.side + (1.7 - p[2]) * 200);
const FINPX = (a, h) => [40 + (a - 12.6) * 200, 3500 + (3.25 - h) * 168], uvFin = p => uvPx(...FINPX(p[0], p[1]));
const SW = { frame: 0, metal: 1, dark: 2, duct: 3, white: 4, burn: 5, lite: 6 };
const uvSw = i => { const u = uvPx(1130 + i * 100, 3560); return () => u; };
const uvAuto = (a, b, c) => { // choose a projection from the facet direction
  const n = cross3(sub3(b, a), sub3(c, a)), l = Math.hypot(...n) || 1; return Math.abs(n[2] / l) < .5 ? uvSide : null;
};
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Builder {
  constructor() { this.p = []; this.t = []; }
  tri(a, b, c, uv, out) { // out: a point inside the body, or a direction function
    let n = cross3(sub3(b, a), sub3(c, a)); if (Math.hypot(...n) < 1e-9) return;
    const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], o = out(m);
    if (dot3(n, o) < 0) { const q = b; b = c; c = q; }
    const f = typeof uv === 'function' ? uv : uv.pick(a, b, c);
    for (const v of [a, b, c]) { this.p.push(v[1], v[2], v[0] - CG); this.t.push(...f(v)); }
  }
  quad(a, b, c, d, uv, out) { this.tri(a, b, c, uv, out); this.tri(a, c, d, uv, out); }
  grid(P, uv, out, skip) { for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[0].length - 1; j++) { if (skip && skip(i, j)) continue; this.quad(P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1], uv, out); } return this; }
  both(fn) { const n0 = this.p.length, m0 = this.t.length; fn(); const n1 = this.p.length, t1 = this.t.length; // mirror to the left side
    for (let i = n0; i < n1; i += 9) for (const k of [0, 6, 3]) this.p.push(-this.p[i + k], this.p[i + k + 1], this.p[i + k + 2]);
    for (let i = m0; i < t1; i += 6) for (const k of [0, 4, 2]) this.t.push(this.t[i + k], this.t[i + k + 1]); return this; }
  box(s0, s1, y0, y1, z0, z1, uv) { const c = [(s0 + s1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], o = m => sub3(m, c), v = (a, b, d) => [a ? s1 : s0, b ? y1 : y0, d ? z1 : z0];
    for (const f of [[[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]]) this.quad(...f.map(q => v(...q)), uv, o); return this; }
  build(crease = 36, pivot) { // pivot [s,y,z] re-centres a moving part
    const n = this.p.length / 3, pos = new Float32Array(this.p), nor = new Float32Array(n * 3), map = new Map(), fn = new Float32Array(n), cc = Math.cos(crease * DEG);
    const F = []; for (let i = 0; i < n; i += 3) { const a = i * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; F.push([nx / l, ny / l, nz / l, l]); }
    const key = i => Math.round(pos[i * 3] * 2000) + ',' + Math.round(pos[i * 3 + 1] * 2000) + ',' + Math.round(pos[i * 3 + 2] * 2000);
    for (let i = 0; i < n; i++) { const k = key(i); let l = map.get(k); if (!l) map.set(k, l = []); l.push((i / 3) | 0); }
    for (let i = 0; i < n; i++) { const f = F[(i / 3) | 0]; let x = 0, y = 0, z = 0; for (const j of map.get(key(i))) { const g = F[j]; if (f[0] * g[0] + f[1] * g[1] + f[2] * g[2] >= cc) { x += g[0] * g[3]; y += g[1] * g[3]; z += g[2] * g[3]; } } const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
    void fn; if (pivot) { const P = [pivot[1], pivot[2], pivot[0] - CG]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= P[k]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); g.computeBoundingSphere(); return g;
  }
}
const uvBody = { pick(a, b, c) { const n = cross3(sub3(b, a), sub3(c, a)), l = Math.hypot(...n) || 1, u = n[2] / l; return Math.abs(u) < .42 ? uvSide : u > 0 ? uvTop : uvBot; } };
const uvLift = { pick(a, b, c) { const n = cross3(sub3(b, a), sub3(c, a)); return n[2] >= 0 ? uvTop : uvBot; } };
const foil = v => Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), .8));
// Lifting-surface segment between two span stations and two chord fractions. W: {LE,TE,Z,TH}
function slab(b, W, y0, y1, ny, v0, v1, caps = 3, uv = uvLift, nv = 12, capUv = null) {
  const ys = range(y0, y1, ny), V = y => { const a = v0(y), c = v1(y); return range(0, 1, nv).map(t => a + (c - a) * (a < .01 ? t * t * .6 + t * .4 : t)); };
  const pt = (y, v, k) => { const L = W.LE(y), T = W.TE(y); return [L + (T - L) * v, y, W.Z(y) + k * W.TH(y) * .5 * foil(v)]; };
  for (const k of [1, -1]) b.grid(ys.map(y => V(y).map(v => pt(y, v, k))), uv, () => [0, 0, k]);
  for (const [f, d] of [[v0, -1], [v1, 1]]) if (f(y0) > .001 && f(y0) < .999) b.grid(ys.map(y => [pt(y, f(y), 1), pt(y, f(y), -1)]), uvSw(SW.dark), () => [d, 0, 0]);
  for (const [y, bit, d] of [[y0, 1, -1], [y1, 2, 1]]) if (caps & bit) b.grid(V(y).map(v => [pt(y, v, 1), pt(y, v, -1)]), capUv || uv, () => [0, d, 0]);
}
// Per-vertex ambient occlusion from many shadow-depth directions, rasterised on the CPU once at load
function bakeAO(meshes, dirs = 44, R = 200, strength = 1) {
  const tris = [], verts = []; let bs = 0; const v = new V3(), nn = new V3(), nm = new THREE.Matrix3();
  for (const m of meshes) { m.updateWorldMatrix(true, false); const g = m.geometry, p = g.attributes.position, n = g.attributes.normal; nm.getNormalMatrix(m.matrixWorld); const o = verts.length / 6;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); nn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); verts.push(v.x, v.y, v.z, nn.x, nn.y, nn.z); bs = Math.max(bs, v.length()); }
    if (!m.userData.noOcclude) for (let i = 0; i < p.count; i++) tris.push(o + i); m.userData.aoStart = o; }
  const n = verts.length / 6, acc = new Float32Array(n), wt = new Float32Array(n), X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), zb = new Float32Array(R * R), sc = R / (2 * bs), ga = Math.PI * (3 - Math.sqrt(5));
  for (let d = 0; d < dirs; d++) {
    const y = 1 - 2 * (d + .5) / dirs, r = Math.sqrt(1 - y * y), a = d * ga, dx = Math.cos(a) * r, dy = y, dz = Math.sin(a) * r;
    const ux = Math.abs(dy) > .9 ? 1 : 0, uy = Math.abs(dy) > .9 ? 0 : 1; let ax = uy * dz, ay = -ux * dz, az = ux * dy - uy * dx; const al = Math.hypot(ax, ay, az); ax /= al; ay /= al; az /= al; const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
    for (let i = 0, k = 0; i < n; i++, k += 6) { const x = verts[k], yy = verts[k + 1], z = verts[k + 2]; X[i] = (x * ax + yy * ay + z * az) * sc + R / 2; Y[i] = (x * bx + yy * by + z * bz) * sc + R / 2; Z[i] = x * dx + yy * dy + z * dz; }
    zb.fill(-1e9);
    for (let t = 0; t < tris.length; t += 3) { const i = tris[t], j = tris[t + 1], k = tris[t + 2], x0 = X[i], y0 = Y[i], x1 = X[j], y1 = Y[j], x2 = X[k], y2 = Y[k], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-6) continue;
      const mnx = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .5)), mxx = Math.min(R - 1, Math.floor(Math.max(x0, x1, x2) - .5)), mny = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - .5)), mxy = Math.min(R - 1, Math.floor(Math.max(y0, y1, y2) - .5));
      for (let py = mny; py <= mxy; py++) for (let px = mnx; px <= mxx; px++) { const qx = px + .5, qy = py + .5, w1 = ((qx - x0) * (y2 - y0) - (x2 - x0) * (qy - y0)) / A, w2 = ((x1 - x0) * (qy - y0) - (qx - x0) * (y1 - y0)) / A; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue; const z = Z[i] + w1 * (Z[j] - Z[i]) + w2 * (Z[k] - Z[i]), o = py * R + px; if (z > zb[o]) zb[o] = z; } }
    for (let i = 0, k = 0; i < n; i++, k += 6) { const c = verts[k + 3] * dx + verts[k + 4] * dy + verts[k + 5] * dz; if (c <= .02) continue; wt[i] += c; const o = (Math.min(R - 1, Math.max(0, Y[i] | 0))) * R + Math.min(R - 1, Math.max(0, X[i] | 0)); const df = zb[o] - Z[i]; if (df < .12 + .10 / Math.max(c, .15)) acc[i] += c; else acc[i] += c * sstep(3.5, 9, df) * .8; }
  }
  // smooth over coincident vertices that share a normal
  const map = new Map(); for (let i = 0, k = 0; i < n; i++, k += 6) { const key = Math.round(verts[k] * 500) + ',' + Math.round(verts[k + 1] * 500) + ',' + Math.round(verts[k + 2] * 500) + ',' + Math.round(verts[k + 3] * 4) + ',' + Math.round(verts[k + 4] * 4); let e = map.get(key); if (!e) map.set(key, e = [0, 0]); e[0] += acc[i]; e[1] += wt[i]; X[i] = 0; }
  for (const m of meshes) { const g = m.geometry, o = m.userData.aoStart, a = g.attributes.ao; for (let i = 0; i < a.count; i++) { const k = (o + i) * 6, e = map.get(Math.round(verts[k] * 500) + ',' + Math.round(verts[k + 1] * 500) + ',' + Math.round(verts[k + 2] * 500) + ',' + Math.round(verts[k + 3] * 4) + ',' + Math.round(verts[k + 4] * 4)); const q = e[1] > 0 ? e[0] / e[1] : 1; a.setX(i, lerp(1, Math.min(1, q * 1.04), strength)); } a.needsUpdate = true; }
}
