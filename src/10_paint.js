// ============================================================ painted skin: colour map plus a packed height / roughness / metal map
function paintF22(size) {
  const S = size, k = S / 4096, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.scale(k, k); x.lineCap = 'round'; x.lineJoin = 'round'; return x; };
  const C = mk(), P = mk(), R = rng(11), pk = (h, r, m) => `rgb(${h},${r},${m})`;
  const BASE = '#868b8e', DARK = '#5a5f66', EDGE = '#90969a';
  C.fillStyle = BASE; C.fillRect(0, 0, 4096, 4096); P.fillStyle = pk(150, 134, 86); P.fillRect(0, 0, 4096, 4096);
  // aircraft coordinates to atlas pixels: top, belly, side, fin
  const T = (s, y) => [40 + s * 200, ATLAS.top + y * 200], B = (s, y) => [40 + s * 200, ATLAS.bot + y * 200], D = (s, z) => [40 + s * 200, ATLAS.side + (1.7 - z) * 200], F = FINPX;
  const W = F22.wing, St = F22.stab, fi = F22.fin, wp = (v, y) => [W.LE(y) + F22.wc(y) * v, y], sp = (v, y) => [St.LE(y) + (St.TE(y) - St.LE(y)) * v, y], fp = (v, h) => [fi.LE(h) + (fi.TE(h) - fi.LE(h)) * v, h];
  const line = (x, V, pts, close) => { x.beginPath(); pts.forEach((p, i) => { const q = V(...p); i ? x.lineTo(...q) : x.moveTo(...q); }); if (close) x.closePath(); };
  const curve = (x, V, pts) => { const q = pts.map(p => V(...p)), n = q.length; x.beginPath(); x.moveTo(...q[0]); for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n]; x.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } x.closePath(); };
  const clipTo = (V, a, b, c, d, fn) => { const [x0, y0] = V(a, c), [x1, y1] = V(b, d); for (const x of [C, P]) { x.save(); x.beginPath(); x.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); x.clip(); } fn(); C.restore(); P.restore(); };
  // sprayed patch: closed curve with a feathered edge about 8 cm wide
  const camo = (V, pts, col = '95,100,105', pack = '150,142,82', soft = 17, a = 1) => { for (const [x, c] of [[C, col], [P, pack]]) { curve(x, V, pts); x.lineJoin = 'round'; for (let i = 6; i > 0; i--) { x.lineWidth = soft * i / 5; x.strokeStyle = `rgba(${c},${.2 * a})`; x.stroke(); } x.fillStyle = `rgba(${c},${a})`; x.fill(); } };
  const band = (V, pts, w, col = EDGE, pack = pk(152, 138, 84)) => { for (const [x, c] of [[C, col], [P, pack]]) { line(x, V, pts); x.lineJoin = 'miter'; x.lineCap = 'butt'; x.lineWidth = w * 400; x.strokeStyle = c; x.stroke(); x.lineJoin = x.lineCap = 'round'; } };

  // ---- two-tone scheme, top side
  clipTo(T, -.2, 19.4, -.04, 6.95, () => {
    // spine and shoulders: one long irregular cloud, not separate spots
    camo(T, [[5.75, -.7], [5.6, .3], [5.95, .66], [6.6, .5], [7.1, .82], [7.7, 1.3], [8.5, 1.62], [9.2, 1.45], [9.6, 1.02], [10.3, .82], [11.0, .98], [11.7, .7], [12.3, .3], [12.6, -.7]]);
    camo(T, [[9.9, 1.62], [10.7, 1.4], [11.7, 1.55], [12.6, 1.2], [13.4, 1.3], [13.9, 1.75], [13.3, 2.3], [12.2, 2.5], [11.0, 2.42], [10.0, 2.3], [9.5, 2.0]], '96,102,107');
    camo(T, [[13.7, .5], [14.5, .75], [15.6, .55], [15.6, 1.1], [14.8, 1.3], [13.9, 1.05]], '112,117,121', '150,112,124', 24, .8);
    camo(T, [wp(.2, 2.95), wp(.13, 3.6), wp(.15, 4.6), wp(.19, 5.5), wp(.34, 6.14), wp(.58, 6.08), wp(.69, 5.6), wp(.66, 4.9), wp(.73, 4.3), wp(.63, 3.7), wp(.71, 3.05), wp(.58, 2.5), wp(.42, 2.66), wp(.3, 2.62)]);
    camo(T, [sp(.24, 2.35), sp(.2, 3.1), sp(.24, 3.85), sp(.46, 4.12), sp(.74, 4.05), sp(.83, 3.4), sp(.8, 2.8), sp(.6, 2.6), sp(.42, 2.2)]);
    for (const [a, b] of [[2.36, 4.5], [4.7, 5.88]]) { const h = y => 1 - lerp(1.02, .60, sat((y - 2.3) / 3.7)) / F22.wc(y); for (const [x, c] of [[C, 'rgba(98,104,109,.85)'], [P, 'rgba(150,112,120,.8)']]) { line(x, T, [wp(h(a) + .03, a), wp(h(b) + .04, b), wp(.93, b), wp(.95, a)], 1); x.fillStyle = c; x.fill(); } }
  });
  // belly stays mostly one tone
  clipTo(B, -.2, 19.4, -.04, 6.95, () => { camo(B, [[10.8, -.5], [11, .7], [12.2, 1.1], [13.6, .8], [14.6, 1.2], [15.4, .7], [15.4, -.5]], '112,117,120', '150,112,124', 26, .7); camo(B, [[5.5, 1.25], [7, 1.4], [8.6, 1.2], [9.2, 1.7], [7.6, 2.0], [6, 1.85]], '122,127,131', '150,110,126', 26, .6); });
  // fins: dark centre inside a light border, with a darker core
  clipTo(F, 12.5, 17.1, -.32, 3.25, () => { for (const [x, c] of [[C, '#6b7076'], [P, pk(150, 114, 120)]]) { line(x, F, [fp(.09, -.3), fp(.1, 1.2), fp(.16, 2.86), fp(.78, 2.86), fp(.92, 1.2), fp(.945, -.3)], 1); x.fillStyle = c; x.fill(); } camo(F, [fp(.26, .16), fp(.2, .75), fp(.3, 1.3), fp(.36, 1.95), fp(.52, 2.15), fp(.62, 1.6), fp(.68, .95), fp(.66, .3), fp(.46, .12)], '82,87,94', '150,120,112', 14); });

  // ---- weathering: broad tonal noise, brown stains, fore-aft streaks
  { const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), L = []; for (const f of [6, 13, 29, 61, 127]) { const g = new Float32Array(f * f * 4).map(() => R()); L.push([f, g]); }
    const at = (f, g, u, v, W2) => { const X = u * f * W2, Y = v * f * 2, xi = Math.floor(X), yi = Math.floor(Y), a = X - xi, b = Y - yi, s = q => q * q * (3 - 2 * q), G = (i, j) => g[((j % (f * 2)) * f * 2 + (i % (f * 2))) % g.length]; return lerp(lerp(G(xi, yi), G(xi + 1, yi), s(a)), lerp(G(xi, yi + 1), G(xi + 1, yi + 1), s(a)), s(b)); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0, w = 0, a = 1; for (const [f, g] of L) { v += a * at(f, g, i / n, j / n, 1); w += a; a *= .72; } v = v / w - .5; const q = clamp(128 + v * 330, 0, 255); im.data.set([q + 7, q + 1, q - 8, 255], (j * n + i) * 4); } x.putImageData(im, 0, 0);
    C.save(); C.globalCompositeOperation = 'overlay'; C.globalAlpha = .42; C.imageSmoothingEnabled = true; C.drawImage(c, 0, 0, 4096, 4096); C.globalAlpha = .22; C.drawImage(c, 0, 0, 200, 512, 0, 0, 4096, 4096); C.restore();
    P.save(); P.globalCompositeOperation = 'overlay'; P.globalAlpha = .22; P.drawImage(c, 60, 0, 420, 512, 0, 0, 4096, 4096); P.restore(); }
  for (let i = 0; i < 1500; i++) { const X = R() * 3900, Y = R() * 3460, l = 40 + R() * 320, w = 1 + R() * 4, d = R() < .6, g = C.createLinearGradient(X, 0, X + l, 0), c = d ? '52,52,52' : '176,178,176', a = .03 + R() * .06; g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); C.fillStyle = g; C.fillRect(X, Y, l, w); }

  // ---- light edge treatments
  for (const V of [T, B]) {
    const c = V === T ? EDGE : '#8f9496', y0 = V === T ? -.04 : -.04; clipTo(V, 6.9, 19.3, y0 + 1.9, 6.95, () => {
      band(V, [[8.35, 1.96], [8.53, 2.16], [12.65, 6.80], [13.75, 6.80], [14.53, 6], [15.85, 1.7]], V === T ? .27 : .22, c);
      band(V, [[14.84, 1.90], [17.11, 4.42], [18.39, 4.42], [18.9, 2.8], [18.0, 1.86]], V === T ? .23 : .17, c); });
  }
  clipTo(F, 12.5, 17.1, -.32, 3.25, () => band(F, [fp(0, -.3), fp(0, 3.2), fp(1, 3.2), fp(1, -.3)], .21));
  for (const [x, c] of [[C, '#979c9e'], [P, pk(154, 124, 100)]]) { x.save(); line(x, T, [[4.86, .84], [5.84, 1.93], [7.8, 2.0], [7.8, 2.3], [5.6, 2.2], [4.8, 1.1]], 1); x.fillStyle = c; x.fill(); x.restore(); }

  // ---- panel work. Seams are filled and sanded on this jet, so they read as faint strips with a hairline
  const ink = (V, pts, w, col, pack, close) => { for (const [x, c] of [[C, col], [P, pack]]) { if (!c) continue; line(x, V, pts, close); x.lineWidth = w; x.strokeStyle = c; x.stroke(); } };
  const seam = (V, pts, close, q = 1) => { ink(V, pts, 11, `rgba(178,182,184,${.10 * q})`, null, close); ink(V, pts, 1.7, `rgba(36,39,43,${.52 * q})`, `rgba(96,140,110,${.8 * q})`, close); };
  const saw = (a, b, amp, per) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / per)), nx = -(b[1] - a[1]) / L * amp, ny = (b[0] - a[0]) / L * amp, o = [a]; for (let i = 0; i < n; i++) o.push([lerp(a[0], b[0], (i + .5) / n) + nx, lerp(a[1], b[1], (i + .5) / n) + ny], [lerp(a[0], b[0], (i + 1) / n), lerp(a[1], b[1], (i + 1) / n)]); return o; };
  const doorPts = (s0, s1, y0, y1, amp, per) => [...saw([s0, y0], [s0, y1], amp, per), ...saw([s1, y1], [s1, y0], amp, per)];
  const door = (V, s0, s1, y0, y1, amp = .07, per = .3, tone = 0) => { const p = doorPts(s0, s1, y0, y1, amp, per); if (tone) { line(C, V, p, 1); C.fillStyle = tone > 0 ? `rgba(172,175,174,${tone})` : `rgba(50,52,54,${-tone})`; C.fill(); line(P, V, p, 1); P.fillStyle = tone > 0 ? 'rgba(152,120,120,.5)' : 'rgba(152,92,140,.5)'; P.fill(); } seam(V, p, 1); };
  const shape = (V, pts, col, pack = pk(110, 150, 40)) => { for (const [x, c] of [[C, col], [P, pack]]) { line(x, V, pts, 1); x.fillStyle = c; x.fill(); } };
  const VENT = '#24272a', gap = (V, pts) => ink(V, pts, 4.5, 'rgba(20,22,25,.92)', pk(30, 200, 30));
  // repaired and re-coated patches
  for (const [V, s0, s1, y0, y1, t] of [[T, 5.95, 7.05, .72, 1.5, .10], [T, 7.0, 8.9, .1, .95, .09], [T, 8.95, 9.75, .5, 1.25, -.08], [T, 10.2, 11.3, .3, 1.1, .08], [T, 12.0, 13.2, 1.1, 1.9, -.07], [T, 13.0, 14.6, .1, .55, .07], [T, 2.2, 3.3, .3, .62, .06], [T, 3.4, 5.2, .56, .9, -.06], [T, 10.8, 12.2, 3.2, 4.4, .06], [T, 12.4, 13.3, 4.6, 5.6, -.06], [B, 2.4, 4.2, .02, .5, .07], [B, 11.0, 12.4, 1.25, 2.2, .07], [B, 12.7, 14.4, .3, 1.1, -.08], [B, 10.6, 12, 3, 4.3, .05]]) door(V, s0, s1, y0, y1, .05, .16, t);

  for (const V of [T, B]) {
    const w = (v, a, b) => range(a, b, 6).map(y => wp(v, y)), hw = y => lerp(1.02, .60, sat((y - 2.3) / 3.7)), lw = y => lerp(.46, .31, sat((y - 2.62) / 3.9));
    seam(V, w(.3, 2.3, 6.1), 0, .5); seam(V, w(.5, 2.3, 6.0), 0, .4); seam(V, [wp(.12, 2.9), wp(.66, 2.95)], 0, .5); seam(V, [wp(.1, 4.7), wp(.82, 4.72)], 0, .5); seam(V, saw(wp(.2, 2.55), wp(.2, 3.5), .06, .19)); seam(V, saw(wp(.44, 5), wp(.44, 5.9), .06, .22));
    gap(V, range(2.28, 5.97, 8).map(y => [W.TE(y) - hw(y), y])); gap(V, range(2.62, 6.47, 8).map(y => [W.LE(y) + lw(y), y])); gap(V, [wp(.87, 4.6), wp(1, 4.6)]); gap(V, [wp(.88, 5.96), wp(1, 5.96)]); gap(V, [wp(0, 6.48), wp(.18, 6.48)]);
    seam(V, saw([16.0, 2.05], [17.3, 3.5], .05, .26)); seam(V, [sp(.5, 2.1), sp(.5, 4.1)], 0, .5); seam(V, [sp(.1, 3.3), sp(.94, 3.3)], 0, .45);
    shape(V, [[12.92, 6.45], [13.06, 6.58], [13.2, 6.45], [13.06, 6.32]], '#c9ccc9', pk(150, 60, 160)); // formation light
  }
  // top: radome, canopy surround, vents, refuelling door, bleed grille
  { const rad = saw([2.14, .72], [2.14, -.1], .07, .18); shape(T, [[-.1, -.1], [-.1, .8], ...rad], 'rgba(116,121,124,.62)', 'rgba(150,132,70,.7)'); seam(T, rad); ink(T, [[1.95, 0], [2.42, .16], [2.62, .32], [3.3, .52], [4.4, .62], [5.3, .60], [5.62, .42], [5.72, 0]], 3, 'rgba(30,33,36,.6)', pk(70, 150, 90)); }
  shape(T, [[8.02, 0], [8.02, .24], [8.95, .16], [8.95, 0]], '#8f9698'); shape(T, [[8.08, .165], [8.08, .22], [8.90, .148], [8.90, .10]], VENT); for (const a of [8.24, 8.48, 8.72]) shape(T, [[a, .02], [a, .11], [a + .055, .11], [a + .055, .02]], VENT); ink(T, [[8.02, 0], [8.02, .24], [8.95, .16], [8.95, 0]], 4, 'rgba(196,199,199,.75)', null);
  seam(T, [[8.98, 0], [8.98, .10], [9.16, .27], [9.62, .27], [9.80, .10], [9.80, 0]]); ink(T, [[9.05, 0], [9.05, .08], [9.2, .21], [9.58, .21], [9.72, .08], [9.72, 0]], 2, 'rgba(190,193,193,.4)', null);
  for (const a of [9.02, 9.22, 9.42]) seam(T, saw([a, .42], [a, 1.12], .06, .12));
  shape(T, [[6.12, .40], [6.14, .74], [6.58, .72], [6.56, .38]], '#33373a'); for (let i = 0; i < 6; i++) ink(T, [[6.17 + i * .07, .41], [6.19 + i * .07, .72]], 5, 'rgba(120,116,104,.65)', pk(170, 130, 60)); // cooling exhaust
  shape(T, [[5.62, 1.32], [5.70, 1.24], [6.06, 1.62], [5.98, 1.70]], VENT);
  shape(T, [[10.4, 1.12], [10.56, 1.0], [10.92, 1.02], [11.0, 1.16], [10.84, 1.3], [10.5, 1.28]], '#54595d'); shape(T, [[11.35, 0], [11.35, .13], [11.72, .13], [11.86, 0]], VENT); shape(T, [[9.98, 1.42], [10.14, 1.26], [10.3, 1.42], [10.14, 1.58]], '#2b2e31'); ink(T, [[9.9, 1.42], [10.14, 1.18], [10.38, 1.42], [10.14, 1.66]], 4, 'rgba(170,174,175,.6)', null, 1);
  shape(T, [[8.95, 2.24], [9.32, 2.2], [9.62, 2.62], [9.28, 2.7]], '#a5aaab', pk(156, 120, 110)); seam(T, [[8.95, 2.24], [9.32, 2.2], [9.62, 2.62], [9.28, 2.7]], 1); // light panel at the wing root
  for (const s of [6.72, 9.9, 11.2, 12.7, 14.2]) seam(T, [[s, .1], [s + .03, 2.05]], 0, .55); seam(T, [[6.9, 1.18], [11, 1.24], [15.3, 1.42]], 0, .6); seam(T, [[7.6, 1.78], [12.9, 1.76]], 0, .6); door(T, 13.3, 14.4, .5, 1.05, .06, .18); door(T, 14.6, 15.2, .3, 1.2, .06, .15); door(T, 11.95, 12.8, .3, .62, .05, .16); door(T, 7.4, 7.9, 1.3, 1.62, .05, .16);
  shape(T, [[1.42, .05], [1.6, .05], [1.6, .12], [1.42, .12]], 'rgba(70,74,78,.8)');
  // belly: bay doors with toothed ends, side bays, gear doors, exhaust diamonds
  const bay = F22.BAY; door(B, bay[0], bay[1], .02, .435, .11, .2); door(B, bay[0], bay[1], .435, .87, .11, .2); door(B, 7.05, 10.2, 1.24, 1.92, .09, .22); seam(B, [[7.1, 1.58], [10.15, 1.58]]); door(B, 4.0, 6.05, 0, .3, .09, .15);
  seam(B, [[11.05, 1.3], [11.35, 1.12], [12.1, 1.12], [12.35, 1.4], [12.35, 2.05], [12.05, 2.35], [11.35, 2.35], [11.05, 2.1]], 1); seam(B, saw([11.05, 1.42], [11.05, 2.02], .06, .15)); seam(B, [[11.05, 1.3], [12.35, 1.7]], 0, .7);
  for (const [s, y, r] of [[11.2, .5, .13], [11.75, .56, .1], [12.3, .6, .085], [6.2, .72, .1], [1.75, .3, .08]]) shape(B, [[s - r, y], [s, y - r], [s + r, y], [s, y + r]], '#34383b'); shape(B, [[11.0, 0], [11.0, .05], [11.55, .05], [11.55, 0]], '#2a2d2f'); shape(B, [[9.55, 2.05], [9.6, 2.0], [9.86, 2.0], [9.86, 2.07], [9.6, 2.1]], VENT);
  for (const s of [3.3, 6.5, 10.6, 12.7, 14.2]) seam(B, [[s, 0], [s, 2.0]], 0, .6); seam(B, [[12.6, .3], [15.2, .3]], 0, .5); door(B, 12.9, 13.8, .5, 1.05, .05, .18); door(B, 14.1, 14.8, .5, 1.05, .05, .18); seam(B, saw([2.14, 0], [2.14, .66], .07, .18));
  for (let i = 0; i < 110; i++) { const s = 11 + R() * 4.2, y = R() * 1.5, [X, Y] = B(s, y), l = 60 + R() * 300, g = C.createLinearGradient(X, 0, X + l, 0); g.addColorStop(0, `rgba(44,38,32,${.08 + R() * .16})`); g.addColorStop(1, 'rgba(44,38,32,0)'); C.fillStyle = g; C.fillRect(X, Y, l, 1 + R() * 5); }
  for (let i = 0; i < 46; i++) { const s = 13.4 + R() * 1.7, y = .1 + R() * 1.35, [X, Y] = T(s, y), l = 40 + R() * 200, g = C.createLinearGradient(X, 0, X + l, 0); g.addColorStop(0, 'rgba(46,42,38,0)'); g.addColorStop(1, `rgba(46,42,38,${.06 + R() * .12})`); C.fillStyle = g; C.fillRect(X, Y, l, 2 + R() * 6); }
  // sides
  seam(D, saw([2.14, -.55], [2.14, .45], .07, .18)); shape(D, [[-.1, -.7], [-.1, .7], ...saw([2.14, .6], [2.14, -.7], .07, .18)], 'rgba(116,121,124,.5)', 'rgba(150,132,70,.6)'); for (const s of [3.3, 5.9, 8.2, 9.6, 12.4, 13.8]) seam(D, [[s, -.95], [s, .9]], 0, .6); door(D, 3.5, 4.4, -.5, -.2, .05, .16); door(D, 2.5, 3.0, .1, .38, .04, .12); shape(D, [[1.7, -.28], [1.8, -.38], [1.9, -.28], [1.8, -.18]], '#34383b');
  // fins
  gap(F, range(.3, 3.2, 6).map(h => fp(F22.rud(h), h))); gap(F, [fp(F22.rud(.3), .3), fp(1, .3)]); seam(F, saw(fp(.05, .3), fp(.74, .3), .05, .25)); seam(F, [fp(.1, 1.45), fp(.62, 1.45)], 0, .5); seam(F, [fp(.4, .3), fp(.36, 2.9)], 0, .5); seam(F, [fp(.12, 2.6), fp(.4, 2.6)], 0, .6);
  { const a = fp(.115, 1.55), b = fp(.15, 2.45); ink(F, [a, b], 13, '#c3c6b4', pk(170, 90, 30)); ink(F, [a, b], 2, 'rgba(60,60,50,.6)', null); }
  // stencils, too small to read but the eye expects them
  C.fillStyle = 'rgba(52,57,62,.6)'; for (let i = 0; i < 70; i++) { const V = R() < .6 ? T : B, [X, Y] = V(6.5 + R() * 9, .2 + R() * 5); C.font = `600 ${6 + R() * 4}px sans-serif`; C.fillText(['NO STEP', 'LIFT HERE', 'HOIST', 'VENT', 'JACK POINT', 'FUEL', 'GROUND'][i % 7], X, Y); }
  // swatches: frame, metal, dark, duct, white, burnt, light
  [['#7c8285', 130, 122, 110], ['#8b8d8f', 130, 80, 215], ['#0d0f10', 130, 225, 0], ['#7d8285', 130, 130, 90], ['#ffffff', 130, 20, 0], ['#3a3532', 130, 120, 170], ['#8d9294', 130, 122, 100]].forEach(([c, ...p], i) => { C.fillStyle = c; C.fillRect(1090 + i * 100, 3510, 90, 100); P.fillStyle = pk(...p); P.fillRect(1090 + i * 100, 3510, 90, 100); });
  // nozzle flaps: dark heat-treated tiles with toothed joints
  { const X = 1880, Y = 3506, g = C.createLinearGradient(X, 0, X + 600, 0); g.addColorStop(0, '#6d7072'); g.addColorStop(.2, '#5a5856'); g.addColorStop(.5, '#4b4541'); g.addColorStop(.78, '#3a3634'); g.addColorStop(1, '#4a4644'); C.fillStyle = g; C.fillRect(X, Y, 620, 300); P.fillStyle = pk(150, 128, 150); P.fillRect(X, Y, 620, 300);
    for (const u of [70, 230, 400]) for (const [x, c, w] of [[C, 'rgba(14,13,12,.85)', 5], [P, pk(120, 180, 90), 5]]) { x.beginPath(); for (let j = 0; j <= 12; j++) x[j ? 'lineTo' : 'moveTo'](X + u + (j % 2 ? 26 : 0), Y + j * 25); x.lineWidth = w; x.strokeStyle = c; x.stroke(); }
    for (let i = 0; i < 7; i++) { C.fillStyle = 'rgba(16,14,13,.55)'; C.fillRect(X, Y + 20 + i * 43, 620, 2.4); P.fillStyle = pk(125, 170, 100); P.fillRect(X, Y + 20 + i * 43, 620, 2.4); }
    for (let i = 0; i < 260; i++) { const x0 = X + R() * 600, y0 = Y + R() * 290, r = 10 + R() * 50, q = C.createRadialGradient(x0, y0, 0, x0, y0, r), c = R() < .5 ? '24,20,18' : '140,122,104'; q.addColorStop(0, `rgba(${c},${.05 + R() * .1})`); q.addColorStop(1, `rgba(${c},0)`); C.fillStyle = q; C.fillRect(x0 - r, y0 - r, 2 * r, 2 * r); } }
  const tex = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso); return t; };
  return { map: tex(C, true), pack: tex(P, false) };
}
// Transparent decals: light insignia for the top, dark for the belly, tail code
function paintDecals() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  const star = (X, Y, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .382 : r; x.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); } x.closePath(); };
  const badge = (Y, ink) => { x.strokeStyle = x.fillStyle = ink; x.lineWidth = 8; x.beginPath(); x.arc(256, Y, 84, 0, 7); x.stroke(); star(256, Y, 80); x.fill(); x.strokeRect(20, Y - 36, 148, 72); x.strokeRect(344, Y - 36, 148, 72); x.fillRect(20, Y - 10, 148, 20); x.fillRect(344, Y - 10, 148, 20); };
  badge(128, 'rgba(150,156,160,.9)'); badge(384, 'rgba(70,75,80,.85)');
  x.fillStyle = 'rgba(160,166,169,.92)'; x.font = '700 236px "Arial Narrow","Helvetica Neue Condensed",Arial,sans-serif'; x.textAlign = 'center'; x.fillText('FF', 768, 190); x.font = '700 58px "Arial Narrow",Arial,sans-serif'; x.fillText('AF', 668, 252); x.fillText('08', 668, 304); x.font = '700 116px "Arial Narrow",Arial,sans-serif'; x.fillText('047', 814, 304);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); return t;
}
