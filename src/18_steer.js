// ============================================================ mouse steering: the jet flies toward the cursor
// The cursor is read as an offset from a level "aim frame" that trails the nose, so right always means turn right,
// whatever the bank angle. Works with a captured mouse and also when the browser will not capture it.
const steer = {
  on: false, x: 0, y: 0, live: false, locked: false, q: new Quat(), nx: 0, ny: 0, idleT: 0,
  reset(F) { this.q.copy(F.q); this.x = this.y = 0; this.live = this.locked; this.idleT = 0; },
  // screen position that means "straight ahead" in each view, in pixels
  centre() { return [innerWidth / 2, innerHeight * (game.view === 'cockpit' ? .404 : .46)]; },
  radius() { return Math.min(innerWidth, innerHeight) * .43; },
  // cursor moved: captured mice report steps, free ones a position
  move(e) {
    const r = this.radius(); if (this.locked) { this.x += e.movementX / r; this.y += e.movementY / r; } else { const c = this.centre(); this.x = (e.clientX - c[0]) / r; this.y = (e.clientY - c[1]) / r; }
    const l = Math.hypot(this.x, this.y); if (!this.live && l < .4) { this.live = true; game.cursor(); } if (l > 1) { this.x /= l; this.y /= l; }
  },
  away() { if (!this.locked) { this.x = this.y = 0; this.live = false; game.cursor(); } },
  track(F, dt) { // the aim frame follows the nose, then settles back to a level horizon
    const f = sv1.set(0, 0, -1).applyQuaternion(this.q), n = sv2.copy(F.fwd); this.q.premultiply(sq1.setFromUnitVectors(f, n).slerp(sq2.identity(), Math.exp(-4.6 * dt)));
    const r = sv1.set(1, 0, 0).applyQuaternion(this.q), u = sv2.set(0, 1, 0).applyQuaternion(this.q), flat = 1 - F.fwd.y ** 2, roll = Math.atan2(-r.y, u.y), hold = u.y < .15 ? Math.max(0, 1 - Math.abs(this.y) * 2.5) : 1; // pulling through a loop: stay with the jet until it is upright
    this.q.multiply(sq1.setFromAxisAngle(sv1.set(0, 0, 1), roll * (1 - Math.exp(-2.4 * dt * flat * flat * hold)))).normalize();
  },
  command(F, out) {
    const l = Math.hypot(this.x, this.y), k = this.live && l > .05 ? (l - .05) / .95 / l : 0, ax = this.x * k * .62, ay = -this.y * k * .62; // radians off the nose
    const inv = sq1.copy(this.q).invert(), n = sv1.copy(F.fwd).applyQuaternion(inv), r = sv2.set(1, 0, 0).applyQuaternion(F.q).applyQuaternion(inv), u = sv3.set(0, 1, 0).applyQuaternion(F.q).applyQuaternion(inv);
    const ex = k ? ax - Math.atan2(n.x, -n.z) : 0, // a purely sideways cursor asks for a level turn, so trade away any climb that builds up
      lev = -Math.asin(clamp(F.fwd.y, -1, 1)) * sat(Math.abs(ax) * 6) * (1 - sat(Math.abs(ay) * 7)) * (sv4.set(0, 1, 0).applyQuaternion(this.q).y > .2 ? 1 : 0), ey = k ? ay - Math.asin(clamp(n.y, -1, 1)) + lev * .35 : 0, bank = Math.atan2(-r.y, u.y);
    const want = Math.atan2(ex, Math.max(-.06, .15 + (lev ? lev * .9 : Math.max(0, ey) * .8 + Math.max(0, -ey) * .5))); let be = want - bank; if (be > Math.PI) be -= 2 * Math.PI; if (be < -Math.PI) be += 2 * Math.PI;
    out.roll = clamp(be * 1.15 + F.w.z * .10, -1, 1);
    const up = ex * Math.sin(bank) + ey * Math.cos(bank), ready = .25 + .75 * Math.max(0, Math.cos(be)); out.pitch = up > 0 ? Math.min(1, up * 4.2 * ready) : Math.max(-.6, up * 2.6 * ready);
  },
};
const sv1 = new V3(), sv2 = new V3(), sv3 = new V3(), sv4 = new V3(), sq1 = new Quat(), sq2 = new Quat();
