// ============================================================ F-22A airframe. Station numbers were solved from photographs (least-squares fit over seven views)
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; }, smin = (a, b, k) => -smax(-a, -b, k);
const F22 = (() => {
  // half-width of the upper surface edge: nose chine, then out along the inlet lip, then the body side
  const yF = table([0, .004], [.12, .07], [.4, .19], [.8, .32], [1.3, .455], [2, .60], [3, .765], [4, .885], [4.86, .955], [5.5, .97], [6.5, .93], [7.5, .84], [9, .70], [11, .60], [15.45, .5]);
  const yB = table([4.86, .955], [5.72, 1.95], [6.3, 2.0], [7.85, 2.11], [8.5, 2.14], [10, 2.14], [12, 2.12], [13.5, 2.06], [14.4, 1.97], [15, 1.76], [15.45, 1.42]);
  const ye = s => s <= 4.86 ? yF(s) : s < 5.72 ? lerp(.955, 1.95, (s - 4.86) / .86) : yB(s);
  const ze = table([0, -.12], [.4, -.10], [.8, -.07], [1.3, -.035], [2, .015], [3, .08], [4, .15], [4.86, .19], [5.72, .02], [6.6, .07], [7.85, .10], [10, .095], [13, .09], [15.45, .07]);
  const eF = s => s < 4.86 ? ze(s) : lerp(.19, .27, sat((s - 4.86) / 3));
  const zt0 = table([0, -.115], [.12, -.05], [.3, .01], [.8, .165], [1.4, .335], [2, .475], [2.4, .585], [3, .75], [4, .917], [5, 1.0], [5.4, 1.01], [6, .97], [6.64, .90], [7.5, .79], [8.5, .705], [9.7, .64], [11, .57], [12, .50], [13, .42], [14, .33], [15, .22], [15.45, .17]);
  const yF0 = yF, sill = table([2.3, .575], [2.42, .60], [2.6, .645], [2.93, .715], [3.56, .79], [4.2, .858], [5.08, .955], [5.5, .985]);
  const cw = table([2.42, .03], [2.5, .13], [2.65, .225], [2.9, .325], [3.3, .43], [3.8, .495], [4.4, .52], [5, .51], [5.45, .49], [6, .45], [6.64, .395], [7.4, .32], [8.2, .23], [8.9, .12]);
  const zt = s => { const z = zt0(s); if (s < 2.42 || s > 6.9) return z; const e = eF(s), q = (cw(s) + .012) / yF(s), f = e + (sill(Math.min(s, 5.45)) - .006 - e) / Math.pow(1 - q * q, .6); return s < 5.45 ? lerp(z, f, sstep(2.42, 2.6, s)) : lerp(f, z, sstep(5.45, 6.9, s)); };
  const zr = table([4.86, .33], [6, .46], [7, .55], [8, .60], [10, .56], [12, .42], [14, .24], [15.45, .12]);
  const nT = table([10.6, .22], [11.4, .40], [12.2, .515], [13, .57], [14, .56], [15, .49], [15.45, .44]);
  const NY = .77, NW = .66;
  const topZ = (s, y) => {
    y = Math.abs(y); const t = y / yF(s), f = t < 1 ? eF(s) + (zt(s) - eF(s)) * Math.pow(1 - t * t, .6) : eF(s) - (t - 1) * 6; if (s <= 4.86) return f;
    const Y = ye(s), r = ze(s) + (zr(s) - ze(s)) * (1 - Math.pow(Math.min(1, y / Y), 1.3)), k = .34 * sat((s - 4.86) / .5) * sat((Y - y) / .2); let z = k > .004 ? smax(f, r, k) : Math.max(f, r);
    if (s > 10.6) { const q = Math.abs(y - NY) / NW; if (q < 1) z = smax(z, nT(s) * Math.pow(1 - Math.pow(q, 2.3), .55), .1 * sat((s - 10.6) / .8) + .001); }
    return z;
  };
  const zb = table([0, -.125], [.12, -.185], [.4, -.25], [.8, -.34], [1.4, -.45], [2.1, -.56], [2.8, -.67], [3.4, -.75], [4.2, -.82], [5, -.865], [5.8, -.90], [6.4, -.95], [10.6, -.95], [12, -.945], [13, -.90], [14, -.80], [15, -.66], [15.45, -.585]);
  // lower surface: V-shaped forebody, then a flat weapon-bay belly with 45 degree sides, then two engine nacelles
  const yL = table([0, .004], [.12, .07], [.4, .19], [.8, .32], [1.3, .455], [2, .60], [3, .765], [4, .885], [4.86, .955], [5.5, .975], [6.0, 1.02], [6.6, 1.5], [7.2, 1.98], [7.85, 2.11], [8.5, 2.14], [10, 2.14], [12, 2.12], [13.5, 2.06], [14.4, 1.97], [15, 1.76], [15.45, 1.42]);
  const zeL = s => s < 4.86 ? ze(s) : s < 6 ? .19 : lerp(.19, ze(s), sat((s - 6) / 1.2));
  const mainB = s => sstep(5.9, 7.0, s), CORN = 1.10;
  const botZ = (s, y) => {
    y = Math.abs(y); const Y = yL(s), e = zeL(s), B = zb(s), m = mainB(s), t = Math.min(1, y / Y), f = e + (B - e) * Math.pow(1 - Math.pow(t, 1.5), .8); if (m <= 0) return f;
    const g = e + (B - e) * -smax(-1, -sat((Y - y) / Math.max(.05, Y - CORN)), .16), a = sstep(10.3, 12.8, s); let z = lerp(f, g, m);
    if (a > 0) { const q = Math.abs(y - NY) / NW, n = -.08 + (B + .08) * (q < 1 ? Math.pow(1 - Math.pow(q, 2.6), .5) : 0), sh = lerp(e, lerp(lerp(-.90, -.36, sstep(11.2, 14.6, s)), -.33, sstep(NY, NY + .5, y)), sstep(0, .34, Y - y)); z = lerp(z, smin(n, sh, .12), a); }
    return z;
  };
  // canopy
  const cz = table([2.42, .612], [2.5, .69], [2.65, .81], [2.84, .94], [3.2, 1.125], [3.55, 1.24], [3.95, 1.295], [4.4, 1.29], [5, 1.215], [5.45, 1.13], [6, 1.035], [6.64, .935], [7.4, .835], [8.2, .76], [8.9, .69]);
  const GL0 = 2.42, GL1 = 5.42, HOLE0 = 2.80, HOLE1 = 5.32;
  // wing planform
  const wing = { LE: y => y < 2.16 ? lerp(7.1, 8.53, sat((y - 2.0) / .16)) : 8.53 + (y - 2.16) * .888, TE: y => y <= 6 ? 14.53 + (6 - y) * .3057 : 14.53 - (y - 6) * .975, Z: y => .10 - Math.max(0, y - 2.1) * .046, TH: y => lerp(.36, .07, sat((y - 2) / 4.8)) };
  const wc = y => wing.TE(y) - wing.LE(y);
  const stab = { LE: y => 17.11 - (4.42 - y) * .9, TE: y => y < 2.8 ? 18.9 - (2.8 - y) * .955 : 18.9 - (y - 2.8) * .315, Z: () => -.02, TH: y => lerp(.135, .03, (y - 1.95) / 2.47) };
  const finA = 27.5 * DEG, FB = [1.55, .26], FH = 3.2;
  const fin = { LE: h => 12.90 + .4224 * h, TE: h => 16.95 - .4224 * h, TH: h => lerp(.185, .055, h / 3.2) };
  const rud = h => 1 - .93 / (fin.TE(h) - fin.LE(h));

  function parts() {
    const P = {};
    const tooth = (y, n = 1, a = .15) => { const f = ((y - NY + .625) / 1.25 * n) % 1; return a * (1 - 2 * Math.abs(f - .5)); };
    // ---- core body
    { const b = new Builder(), st = [0, .02, .05, .09, .14, .2, .28, .36, .46, .58, .72, .88, ...range(1.06, HOLE0, 14), ...range(HOLE0, 4.86, 14).slice(1), ...range(4.86, HOLE1, 5).slice(1), ...range(HOLE1, 5.72, 4).slice(1), ...range(5.72, 15.45, 74).slice(1)];
      const inner = s => Math.min(cw(s) - .03, ye(s) * .62), up = [], dn = [];
      for (const s of st) { const Y = ye(s), w = Math.max(.001, s < 2.6 ? Y * .3 : lerp(Y * .3, inner(s), sat((s - 2.6) / .15))), r = [], q = [], end = s > 15.44, sx = y => end ? s + tooth(y) : s;
        for (let i = 0; i <= 5; i++) { const y = w * i / 5; r.push([sx(y), y, topZ(s, y)]); }
        for (let i = 1; i <= 26; i++) { const yc = Math.max(w, Math.min(Math.max(w + .01, yF(s)), w + (Y - w) * .985)), y = i <= 16 ? w + (yc - w) * (.4 * i / 16 + .6 * Math.sin(i / 16 * Math.PI / 2)) : lerp(yc, Y, (i - 16) / 10); r.push([sx(y), y, i === 26 ? ze(s) : topZ(s, y)]); }
        const YL = yL(s), m = mainB(s), c = lerp(YL * .34, CORN + .02, m);
        for (let i = 0; i <= 12; i++) { const y = lerp(YL, c, s < 5 ? Math.pow(i / 12, 1.5) : i / 12); q.push([sx(y), y, i === 0 ? zeL(s) : botZ(s, y)]); } for (let i = 1; i <= 14; i++) { const y = c * (1 - i / 14); q.push([sx(y), y, botZ(s, y)]); }
        up.push(r); dn.push(q); }
      b.both(() => { b.grid(up, uvBody, () => [0, .02, 1], (i, j) => j < 5 && st[i] >= HOLE0 - .001 && st[i + 1] <= HOLE1 + .001); b.grid(dn, uvBody, () => [0, .02, -1]); });
      P.core = b; }
    // ---- cockpit tub walls
    { const b = new Builder(), ss = range(HOLE0, HOLE1, 22), w = s => Math.min(cw(s) - .03, ye(s) * .62); b.both(() => {
      b.grid(ss.map(s => [[s, w(s), topZ(s, w(s))], [s, w(s) * .94, .30], [s, w(s) * .8, -.2], [s, 0, -.24]]), uvSw(SW.dark), m => [0, -m[1], .2]);
      for (const [s, d] of [[HOLE0, 1], [HOLE1, -1]]) b.grid([range(0, 1, 4).map(k => [s, w(s) * k, topZ(s, w(s) * k)]), range(0, 1, 4).map(k => [s, w(s) * k * .85, -.24])], uvSw(SW.dark), () => [d, 0, 0]); }); P.tub = b; }
    // ---- canopy glass, sill frame, and the spine fairing behind it
    { const g = new Builder(), f = new Builder(), base = s => s <= 5.3 ? sill(s) : lerp(sill(5.3), topZ(s, cw(s)) - .012, sstep(5.3, 6.2, s)), arc = (s, k0, k1, n, gr = 0) => range(k0, k1, n).map(k => { const t = k * Math.PI / 2, w = cw(s) + gr, b = base(s); return [s, w * Math.pow(Math.cos(t), .94), b + (cz(s) + gr - b) * Math.pow(Math.sin(t), 1.62)]; }), o = m => [m[0] < 3 ? -.5 : 0, m[1], m[2] - .3];
      const gs = [2.42, 2.45, 2.5, 2.57, 2.65, 2.75, 2.88, ...range(3.02, GL1, 24)];
      g.both(() => g.grid(gs.map(s => arc(s, .0, 1, 20)), uvSw(SW.white), o));
      f.both(() => { f.grid(gs.map(s => { const w = cw(s); return [[s, w + .034, topZ(s, w + .034) + .002], [s, w + .028, topZ(s, w + .028) + .007], [s, w + .004, sill(s) + .010], [s, w - .03, sill(s) + .010]]; }), uvSw(SW.frame), m => [0, m[1] < cw(m[0]) - .012 ? -.2 : 1, .8]); 
        f.grid([GL1 - .07, GL1 - .035, GL1].map(s => arc(s, 0, 1, 20, .006)), uvSw(SW.frame), o); f.grid(range(GL1, 8.9, 30).map(s => arc(s, 0, 1, 20, 0)), uvBody, o);
        f.grid([arc(GL1 - .02, 0, 1, 14, -.01), arc(GL1 - .02, 0, 1, 14, -.01).map(p => [p[0], p[1] * .02, .5])], uvSw(SW.dark), () => [-1, 0, 0]); });
      P.glass = g; P.frame = f; }
    // ---- inlets: caret lip, outer trunk, diverter gap and duct
    { const b = new Builder(), d = new Builder();
      const lip = [[4.93, 1.055, .150], [5.72, 1.95, .018], [5.78, 1.20, -.80], [5.13, .50, -.72]], end = [[7.85, 1.0, .30], [7.85, 2.11, .10], [7.85, CORN - .02, -.945], [7.85, .40, -.955]];
      const mixc = (a, c, t) => a.map((p, k) => p.map((v, i) => lerp(v, c[k][i], t))), cen = c => [0, 1, 2].map(a => (c[0][a] + c[1][a] + c[2][a] + c[3][a]) / 4);
      const loop = (c, R) => { const r = []; for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4], pr = c[(k + 3) % 4], sub = (A, B) => { const l = Math.hypot(...sub3(B, A)); return [0, 1, 2].map(i => A[i] + (B[i] - A[i]) / l * R); }, a = sub(p, pr), e = sub(p, q); for (let i = 0; i <= 4; i++) { const t = i / 4; r.push([0, 1, 2].map(j => (1 - t) * (1 - t) * a[j] + 2 * t * (1 - t) * p[j] + t * t * e[j])); } const s1 = sub(q, p); for (let i = 1; i < 6; i++) r.push([0, 1, 2].map(j => lerp(e[j], s1[j], i / 6))); } r.push(r[0]); return r; };
      const inset = (c, m, ds = 0) => { const q = cen(c); return c.map(p => { const v = [0, q[1] - p[1], q[2] - p[2]], l = Math.hypot(...v); return [p[0] + ds, p[1] + v[1] / l * m, p[2] + v[2] / l * m]; }); };
      const O = m => { const c = cen(mixc(lip, end, sat((m[0] - 5.4) / 2.4))); return [0, m[1] - c[1], m[2] - c[2]]; }, e1 = inset(lip, .022, -.004), e2 = inset(lip, .06, .07), e3 = inset(lip, .085, .42), deep = [[8.4, .70, .30], [8.4, 1.42, .22], [8.4, 1.22, -.60], [8.4, .58, -.62]];
      b.both(() => { b.grid(range(0, 1, 16).map(t => loop(mixc(lip, end, t), lerp(.06, .03, t))), uvBody, O, (i, j) => j > 1 && j < 9 && i > 0); b.grid([loop(lip, .06), loop(e1, .055)], uvSw(SW.lite), () => [-1, 0, 0]); b.grid(range(0, 1, 8).map(t => { const s = lerp(4.86, 5.74, t), Y = ye(s); return [[s, Y, ze(s)], [s, Math.min(Y, lerp(.95, 1.05, t)), lerp(.185, .16, t)]]; }), uvSw(SW.duct), () => [0, 0, -1]); });
      d.both(() => { d.grid([loop(e1, .055), loop(e2, .05), loop(e3, .05)], uvSw(SW.duct), m => { const v = O(m); return [0, -v[1], -v[2]]; }); d.grid(range(0, 1, 8).map(t => loop(mixc(e3, deep, t * t * .4 + t * .6), lerp(.05, .12, t))), uvSw(SW.dark), m => { const c = cen(mixc(e3, deep, sat((m[0] - 5.8) / 2.6))); return [0, c[1] - m[1], c[2] - m[2]]; }); d.grid([loop(deep, .12), loop(deep, .12).map(() => [8.4, 1, -.2])], uvSw(SW.dark), () => [-1, 0, 0]); });
      P.inlet = b; P.duct = d; }
    // ---- wings: fixed box plus separate moving surfaces
    const YS = 4.60;
    { const b = new Builder(), Z0 = () => 0, O1 = () => 1, lw = y => lerp(.46, .31, sat((y - 2.62) / 3.9)) / wc(y), fw = y => 1 - lerp(1.02, .60, sat((y - 2.3) / 3.7)) / wc(y);
      b.both(() => { slab(b, wing, 1.90, 2.28, 5, Z0, O1, 2, uvLift, 26); slab(b, wing, 2.28, 2.62, 2, Z0, fw, 0, uvLift, 20); slab(b, wing, 2.62, YS - .02, 7, lw, fw, 0, uvLift, 16); slab(b, wing, YS - .02, YS + .02, 1, lw, O1, 3, uvLift, 16); slab(b, wing, YS + .02, 5.95, 6, lw, fw, 0, uvLift, 16); slab(b, wing, 5.95, 6.47, 4, lw, O1, 1, uvLift, 16); slab(b, wing, 6.47, 6.8, 3, Z0, O1, 3, uvLift, 16);
        for (const [y, s0, s1, w, dp] of [[5.13, 12.85, 14.62, .155, .125], [2.56, 13.75, 15.45, .175, .115]]) b.grid(range(0, 1, 18).map(u => range(0, 1, 10).map(k => { const s = lerp(s0, s1, u), a = k * Math.PI, e = Math.pow(Math.sin(Math.PI * Math.pow(u, .85)), 1.15), yy = y - w * Math.cos(a) * Math.pow(e, .6); return [s, yy, wing.Z(yy) - wing.TH(yy) * .5 * foil(clamp((s - wing.LE(yy)) / wc(yy), 0, 1)) + .006 - dp * e * Math.sin(a)]; })), uvBot, () => [0, 0, -1]); });
      // light-tight core behind every hinge line
      b.both(() => { for (const [y0, y1, f, t] of [[2.29, 5.94, fw, .06], [2.63, 6.46, lw, .045]]) b.grid(range(y0, y1, 8).map(y => { const s = wing.LE(y) + wc(y) * f(y), h = wing.TH(y) * .5 * foil(f(y)) * .84, z = wing.Z(y); return [[s - t, y, z + h], [s + t, y, z + h * .8], [s + t, y, z - h * .8], [s - t, y, z - h], [s - t, y, z + h]]; }), uvSw(SW.dark), m => [0, 0, m[2] - wing.Z(m[1])]); });
      P.wing = b; const g = .0006;
      const mk = (y0, y1, a, c, n) => { const q = new Builder(); slab(q, wing, y0 + .003, y1 - .003, n, a, c, 3, uvLift, 10, uvSw(SW.dark)); return q; };
      P.flap = mk(2.28, YS - .02, y => fw(y) + g, O1, 5); P.ail = mk(YS + .02, 5.95, y => fw(y) + g, O1, 5); P.lef = mk(2.62, 6.47, Z0, y => lw(y) - g, 8);
      P.hinge = { flap: [hp(2.28, fw), hp(YS - .02, fw)], ail: [hp(YS + .02, fw), hp(5.95, fw)], lef: [hp(2.62, lw), hp(6.47, lw)] };
      function hp(y, f) { return [wing.LE(y) + wc(y) * f(y), y, wing.Z(y)]; } }
    { const b = new Builder(); slab(b, stab, 1.95, 2.8, 4, () => 0, () => 1, 1, uvLift, 16); slab(b, stab, 2.8, 4.42, 6, () => 0, () => 1, 2, uvLift, 16); P.stab = b; }
    // ---- fins
    { const Z0 = () => 0, O1 = () => 1, W = { ...fin, Z: () => 0 }, cant = b => { for (let i = 0; i < b.p.length; i += 3) { const h = b.p[i], n = b.p[i + 1]; b.p[i] = FB[0] + h * Math.sin(finA) + n * Math.cos(finA); b.p[i + 1] = FB[1] + h * Math.cos(finA) - n * Math.sin(finA); } return b; };
      // built flat with span = height, then canted outward
      const b = new Builder(); slab(b, W, -.25, .30, 2, Z0, O1, 0, uvFin, 16); slab(b, W, .30, FH, 10, Z0, rud, 2, uvFin, 14); P.fin = cant(b);
      const r = new Builder(); slab(r, W, .315, FH, 8, h => rud(h) + .004, O1, 3, uvFin, 8); P.rud = cant(r);
      const hp = h => { const s = fin.LE(h) + (fin.TE(h) - fin.LE(h)) * rud(h); return [s, FB[0] + h * Math.sin(finA), FB[1] + h * Math.cos(finA)]; }; P.hinge.rud = [hp(.30), hp(FH)]; }
    // ---- tail booms, cut off along the 42 degree line
    { const b = new Builder(), T = table([12.6, .02], [13.4, .10], [14.4, .165], [15.4, .165], [16.4, .115], [17.2, .06], [18.1, .015]), B = table([12.6, -.10], [13.4, -.27], [14.4, -.345], [15.4, -.33], [16.4, -.24], [17.2, -.13], [18.1, -.055]), yi = 1.33, yo = 1.925, se = y => 17.30 + (y - yi) * 1.16;
      b.both(() => { const rows = range(0, 1, 26).map(u => { const r = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), y = (yi + yo) / 2 + (yo - yi) / 2 * Math.sign(C) * Math.pow(Math.abs(C), .38), s = lerp(12.6, se(y), u), t = T(s), q = B(s), z = (t + q) / 2 + (t - q) / 2 * Math.sign(S) * Math.pow(Math.abs(S), .55); r.push([s, y, z]); } return r; }); b.grid(rows, uvBody, m => [0, m[1] - (yi + yo) / 2, m[2] - (T(m[0]) + B(m[0])) / 2]); const L = rows[rows.length - 1]; b.grid([L, L.map(p => [se((yi + yo) / 2), (yi + yo) / 2, -.02])], uvSw(SW.metal), () => [1, 0, 0]); }); P.boom = b; }
    // ---- 2-D nozzles
    { const y0 = .16, y1 = 1.38, yc = (y0 + y1) / 2, F0 = 15.32, tip = y => 16.83 - Math.abs(y - yc) / (yc - y0) * .46, uB = p => uvPx(1900 + clamp((p[0] - 15.3) / 1.55, 0, 1) * 560, 3520 + clamp((p[1] - .1) / 1.35, 0, 1) * 270);
      const flap = (zf, zr, zi, zir, up) => { const b = new Builder(), ys = range(y0, y1, 12), ss = range(0, 1, 10), S = (y, t) => F0 + (tip(y) - F0) * t, zo = t => lerp(zf, zr, Math.pow(t, 1.3)), zn = t => lerp(zi, zir, t), ed = y => { const e = Math.min(y - y0, y1 - y); return e < .1 ? -.05 * (1 - e / .1) * (1 - e / .1) : 0; };
        b.grid(ys.map(y => ss.map(t => [S(y, t), y, zo(t) + up * ed(y) * (1 - t)])), uB, () => [0, 0, up]); b.grid(ys.map(y => ss.map(t => [S(y, t), y, zn(t)])), uB, () => [0, 0, -up]);
        b.grid(ys.map(y => [[S(y, 1), y, zo(1)], [S(y, 1), y, zn(1)]]), uB, () => [1, 0, 0]); for (const [y, d] of [[y0, -1], [y1, 1]]) b.grid(ss.map(t => [[S(y, t), y, zo(t) + up * ed(y) * (1 - t)], [S(y, t), y, zn(t)]]), uB, () => [0, d, 0]); return b; };
      P.nzU = flap(.425, .13, .27, .09, 1); P.nzL = flap(-.565, -.25, -.41, -.21, -1); P.hinge.nz = [[F0 + .04, .77, .34], [F0 + .04, .77, -.48]];
      const w = new Builder(), h = new Builder(); w.both(() => { for (const [ya, yb] of [[y0 - .02, y0 + .035], [y1 - .035, y1 + .015]]) { const c = [15.8, (ya + yb) / 2, -.07], o = m => sub3(m, c), q = y => [[15.25, y, .40], [16.42, y, .15], [16.42, y, -.26], [15.25, y, -.55]], A = q(ya), B = q(yb); w.quad(...A, uB, () => [0, -1, 0]); w.quad(...B, uB, () => [0, 1, 0]); for (let i = 0; i < 4; i++) w.quad(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i], uB, o); }
        // spike between the engines
        { const W2 = table([13.6, .02], [14.2, .115], [15, .135], [16.6, .13], [17.15, .115], [17.5, .05]), T2 = table([13.6, .30], [14.4, .27], [15.4, .20], [16.6, .08], [17.5, -.06]), B2 = table([13.6, -.40], [14.4, -.47], [15.4, -.42], [16.6, -.30], [17.5, -.16]); w.grid(range(13.6, 17.5, 22).map(s => { const W3 = W2(s), t = T2(s), q = B2(s), m = (t + q) / 2; return [[s, 0, t], [s, W3 * .55, t - .012], [s, W3, lerp(t, m, .55)], [s, W3, lerp(q, m, .55)], [s, W3 * .55, q + .012], [s, 0, q]]; }), uvSw(SW.burn), m => [0, m[1], m[2] - (T2(m[0]) + B2(m[0])) / 2]); w.quad([17.5, 0, -.06], [17.5, .05, -.08], [17.5, .05, -.14], [17.5, 0, -.16], uvSw(SW.burn), () => [1, 0, 0]); } });
        const sec = (s, k) => { const r = []; for (let i = 0; i <= 24; i++) { const u = i / 24 * Math.PI * 2, C = Math.cos(u), S2 = Math.sin(u), e = lerp(.28, 1, k); r.push([s, yc + lerp(.575, .45, k) * Math.sign(C) * Math.pow(Math.abs(C), e), -.07 + lerp(.35, .45, k) * Math.sign(S2) * Math.pow(Math.abs(S2), e)]); } return r; };
        h.both(() => { h.grid([[15.40, 0], [14.9, .25], [14.4, .7], [13.9, 1]].map(q => sec(...q)), uvSw(SW.burn), m => [0, yc - m[1], -.07 - m[2]]); h.grid([sec(13.9, 1), sec(13.9, 1).map(() => [13.9, yc, -.07])], uvSw(SW.dark), () => [1, 0, 0]); });
      P.nzW = w; P.hot = h; }
    // ---- small stuff
    { const b = new Builder(), blade = (s, y, z, l, h, up) => { const A = [s, y, z], B = [s + l, y, z], C = [s + l * .95, y, z + h * up], D = [s + l * .5, y, z + h * up]; for (const d of [-.012, .012]) b.quad(...[A, B, C, D].map(p => [p[0], p[1] + d, p[2]]), uvSw(SW.lite), () => [0, d, 0]); };
      blade(12.0, 0, -.95, .26, .13, -1);
      b.both(() => { b.box(.98, 1.20, .355, .366, -.13, -.108, uvSw(SW.metal)); b.box(1.5, 1.72, .455, .466, .02, .04, uvSw(SW.metal)); });
      P.misc = b; }
    // ---- weapon bay doors
    { const d = (a, c) => { const b = new Builder(); b.box(BAY[0], BAY[1], a, c, -.968, -.956, { pick: (p, q, r) => (p[2] + q[2] + r[2]) / 3 < -.9675 ? uvBot : uvSw(SW.dark) }); return b; }; P.doorI = d(.012, .434); P.doorO = d(.436, .85); const b = new Builder(); b.both(() => b.quad([BAY[0], .02, -.9545], [BAY[1], .02, -.9545], [BAY[1], .85, -.9545], [BAY[0], .85, -.9545], uvSw(SW.dark), () => [0, 0, -1])); P.bay = b; }
    return P;
  }
  const BAY = [6.55, 10.35];
  return { parts, topZ, botZ, cw, cz, sill, ye, ze, zb, zt, wing, wc, stab, fin, rud, finA, FB, FH, GL0, GL1, BAY };
})();
