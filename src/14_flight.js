// ============================================================ flight model
const atmo = h => { h = Math.max(0, h); const T = h < 11000 ? 288.15 - .0065 * h : 216.65, p = h < 11000 ? 101325 * Math.pow(T / 288.15, 5.2559) : 22632 * Math.exp(-(h - 11000) / 6341.6); return { rho: p / (287.05 * T), a: Math.sqrt(1.4 * 287.05 * T) }; };
class Flight {
  constructor() { this.p = new V3(); this.v = new V3(); this.q = new Quat(); this.w = new V3(); this.reset(); }
  reset(p = new V3(0, 600, 0), hdg = 0, spd = 230) {
    this.p.copy(p); this.q.setFromAxisAngle(new V3(0, 1, 0), hdg); this.v.set(0, 0, -spd).applyQuaternion(this.q); this.w.set(0, 0, 0);
    Object.assign(this, { thr: .72, ab: 0, alpha: .03, beta: 0, nz: 1, mach: .7, ias: 230, tas: spd, brake: 0, gcas: 0, fuel: 1, hurt: 0, stallK: 0, time: 0, sp: 0, sr: 0, sy: 0, vapor: 0, gLoad: 0, thrust: 9e4, engine: 1 });
  }
  get fwd() { return F3.set(0, 0, -1).applyQuaternion(this.q); }
  step(dt, c, opt = {}) {
    const { p, v, q, w } = this; this.time += dt;
    const R = fr.set(1, 0, 0).applyQuaternion(q), Up = fu.set(0, 1, 0).applyQuaternion(q), Fw = ff.set(0, 0, -1).applyQuaternion(q);
    const at = atmo(p.y), V = Math.max(20, v.length()), qb = .5 * at.rho * V * V, S = 78, m = 25800, W = m * 9.81;
    const u = v.dot(Fw), sv = v.dot(R), uv = v.dot(Up), al = Math.atan2(-uv, Math.max(u, 1)), be = Math.atan2(sv, Math.max(u, 1)), M = V / at.a;
    // stick shaping; the jet is fly-by-wire so the stick asks for g and roll rate
    this.sp = damp(this.sp, c.pitch, 9, dt); this.sr = damp(this.sr, c.roll, 11, dt); this.sy = damp(this.sy, c.yaw, 6, dt);
    let sp = this.sp, sr = this.sr;
    // automatic ground-collision avoidance: roll level, then pull
    if (opt.gcas) {
      const sink = -v.y, g = Math.asin(clamp(sink / V, -1, 1)), need = g > 0 ? V * V * (1 - Math.cos(g)) / (9.81 * 5.6) + sink * (.35 + Math.abs(Math.acos(clamp(Up.y, -1, 1))) * .42) : 0;
      if (!this.gcas && sink > 8 && p.y - need < 28 + V * .03) this.gcas = 1; if (this.gcas && (v.y > 4 || p.y > need + 420)) this.gcas = 0;
      if (this.gcas) { const roll = Math.atan2(-R.y, Up.y); sr = clamp(-roll * 2.2, -1, 1); sp = Up.y > .35 ? 1 : 0; }
    } else this.gcas = 0;
    const cla = 3.9 * (M < .9 ? 1 : M < 1.2 ? 1.12 : 1.12 / (1 + (M - 1.2) * .55)), tvc = this.thr * (V < 170 ? 1 : 170 / V), slow = V < 165 && this.thr > .6 && sp > .85;
    const aMax = (slow ? 52 : 29) * DEG, n0 = Up.y, ct = Math.sqrt(Math.max(.02, 1 - Fw.y * Fw.y)), cb = Up.y / ct, gam = Math.asin(clamp(v.y / V, -1, 1)), keep = sstep(.22, .45, cb),
      nH = lerp(n0, ct / Math.max(cb, .3), keep) - (Math.abs(sp) < .04 && cb > .6 && Math.abs(gam) < .09 ? gam * V * .035 : 0), nD = sp >= 0 ? lerp(nH, Math.max(9, nH), sp * sp * .55 + sp * .45) : lerp(nH, -3, -sp);
    const aD = clamp((nD * W - (this.thrust || 0) * Math.sin(al)) / (qb * S * cla), -11 * DEG, aMax);
    const liftC = a => { const x = Math.abs(a), s = Math.sign(a), l = cla * x, st = 28 * DEG; return s * (x < st ? l - .55 * l * (x / st) ** 3 * .35 : lerp(cla * st * .81, 1.15 * Math.sin(2 * x), sstep(st, 45 * DEG, x))); };
    const CL = liftC(al), L = CL * qb * S; this.nz = L / W * Math.cos(al);
    const cd0 = M < .85 ? .0165 : M < 1.1 ? lerp(.0165, .043, sstep(.85, 1.1, M)) : lerp(.043, .031, sstep(1.1, 2, M)), sa = Math.sin(al), CD = cd0 + .155 * CL * CL * (Math.abs(al) < 28 * DEG ? 1 : .4) + 1.5 * sa * sa * sstep(20 * DEG, 50 * DEG, Math.abs(al)) + this.brake * .055 + .4 * Math.sin(be) ** 2;
    // engines
    const abT = c.thr > .9 ? sat((c.thr - .9) / .1) : 0; this.thr = damp(this.thr, c.thr, c.thr > this.thr ? 1.5 : 2.2, dt); this.ab = damp(this.ab, abT > 0 ? .35 + .65 * abT : 0, 3.2, dt); this.brake = damp(this.brake, c.brake ? 1 : 0, 4, dt);
    const sg = at.rho / 1.225, ram = (1 + .13 * Math.min(M, 2.2) ** 2) * (1 - .55 * sstep(2.1, 2.7, M)), T = (lerp(9e3, 216e3, Math.pow(sat(this.thr / .9), 1.25)) + this.ab * 102e3) * Math.pow(sg, .72) * ram * (1 - this.hurt * .45) * this.engine; this.thrust = T;
    // forces
    const vh = a1.copy(v).multiplyScalar(1 / V), lift = a2.crossVectors(R, vh).normalize(), acc = a3.set(0, -9.81, 0).addScaledVector(lift, L / m).addScaledVector(vh, -CD * qb * S / m).addScaledVector(Fw, T / m).addScaledVector(R, -clamp(be, -.5, .5) * qb * S * .9 / m);
    v.addScaledVector(acc, dt); p.addScaledVector(v, dt);
    // attitude: track the commanded angle of attack and hold the flight path with the stick centred
    const nAch = (L + T * sa) / W, auth = clamp(qb / 9000, .12, 1) + tvc * .55, qmax = clamp(lerp(70, 28, sat((M - .5) / 1.5)), 20, 70) * DEG * Math.min(1, auth + .1);
    let qc = 9.81 * (nAch - n0) / V + (aD - al) * (3.4 * Math.min(1, auth + .15)); qc = clamp(qc, -qmax * .8, qmax);
    const pmax = clamp(lerp(70, 235, sat(qb / 19000)), 60, 235) * DEG * (1 - .62 * sat(Math.abs(al) / (30 * DEG))), pc = sr * pmax;
    const slip = -this.sy * 7 * DEG * sat(12000 / qb + .25); let rc = (be - slip) * clamp(qb / 7000, .5, 2.6) + pc * Math.tan(clamp(al, -.4, .6)) + 9.81 * -R.y / V;
    if (slow) rc += this.sy * 26 * DEG;
    const tb = opt.turb || 0, t = this.time; if (tb) { qc += tb * (Math.sin(t * 7.1) * Math.sin(t * 2.3) + Math.sin(t * 13.7) * .5) * .012; rc += tb * Math.sin(t * 5.3 + 1) * Math.sin(t * 1.9) * .006; }
    w.x = damp(w.x, qc, 9, dt); w.y = damp(w.y, -rc, 6, dt); w.z = damp(w.z, -(pc + tb * Math.sin(t * 6.1) * Math.sin(t * 2.7) * .03), 10, dt);
    const an = w.length(); if (an > 1e-6) q.multiply(dq.setFromAxisAngle(a1.copy(w).multiplyScalar(1 / an), an * dt)).normalize();
    this.alpha = al; this.beta = be; this.mach = M; this.tas = V; this.ias = V * Math.sqrt(sg); this.qb = qb;
    this.gLoad = damp(this.gLoad, Math.max(0, this.nz - 6.2) / 2.8, this.nz > 6.4 ? .28 : 1.1, dt);
    const hum = sstep(6500, 900, p.y); this.vapor = damp(this.vapor, hum * sat((this.nz - 3.4) / 3.4) * sat(al / (8 * DEG)), 5, dt); this.cone = hum * Math.exp(-(((M - .985) / .035) ** 2));
  }
}
const F3 = new V3(), fr = new V3(), fu = new V3(), ff = new V3(), a1 = new V3(), a2 = new V3(), a3 = new V3(), dq = new Quat();
