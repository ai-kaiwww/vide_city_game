import * as THREE from 'three';
import { mulberry, TAU } from '../core/util.js';
import { SolidBuilder, NeonBuilder, SignBuilder, rect, chamfer, ngon, rot2, scale2, roundRect } from './geo.js';
import { signUV, makeSignAtlas } from '../gfx/textures.js';
import { buildingMaterial, groundMaterial, neonMaterial, signMaterial, oceanMaterial } from '../gfx/materials.js';
import { N, HALF, PITCH, ROAD, BLOCK, WALK, SIDE_Y, WATER_Y, BEACH_Z, cellCenter, cellType, roadPos } from './layout.js';

// Bảng màu "băng & mây": trắng gốm, xanh dương nhạt, điểm chút vàng nắng.
const NC = { pink: 0x6fc4ff, cyan: 0x19d4ff, violet: 0x4a8dff, amber: 0xffd890, mint: 0x5cf0e0, red: 0xff5a4a, white: 0xe8f6ff };
const NCS = [NC.cyan, NC.white, NC.pink, NC.cyan, NC.white, NC.violet, NC.mint, NC.white, NC.amber];
const PAL = {
  downtown: [0xf4f8fc, 0xe6f0fa, 0xf8fafc, 0xdcebf8, 0xeef4fa], mid: [0xf2f6fa, 0xd6e8f8, 0xe8f0f8, 0xc2def6, 0xfafcfe],
  deco: [0xcfe8fb, 0xf7fbff, 0xb4dcf8, 0xe4f0fb, 0xffffff, 0xd8f0f4], old: [0xe8f0f6, 0xc4dcf0, 0xf6f2ea, 0xa8d0ee, 0xdce8f2, 0xf0f6fa], garden: [0xffffff, 0xeef6fb, 0xd8ecfa, 0xf8fbfd], industrial: [0xd2deea, 0xbccfe2, 0xe4ecf4, 0xa9c4de],
};

class GroundBuilder {
  constructor() { this.p = []; this.k = []; this.i = []; this.n = 0; }
  quad(x0, z0, x1, z1, y, kind, y2 = y) { const a = this.n; this.p.push(x0, y, z0, x0, y2, z1, x1, y2, z1, x1, y, z0); this.k.push(kind, kind, kind, kind); this.i.push(a, a + 1, a + 2, a, a + 2, a + 3); this.n += 4; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}

/** Sinh toàn bộ thành phố thành các cụm 2×2 ô đã gộp hình học. */
export class City {
  constructor(scene, col) {
    this.scene = scene; this.col = col; this.trees = []; this.lamps = []; this.beacons = []; this.pads = []; this.emitters = []; this.props = []; this.lanterns = []; this.posters = []; this.bridgeable = {}; this.parking = []; this.footprints = []; this.colliderDebug = false;
    this.mats = { solid: buildingMaterial(), ground: groundMaterial(), neon: neonMaterial(), ocean: oceanMaterial(), sign: signMaterial(makeSignAtlas()) };
    this.group = new THREE.Group(); scene.add(this.group);
  }

  *build() {
    const CH = 2;
    for (let ci = 0; ci < N; ci += CH) for (let cj = 0; cj < N; cj += CH) {
      this.S = new SolidBuilder(); this.E = new NeonBuilder(); this.B = new SignBuilder(); this.Gd = new GroundBuilder();
      for (let i = ci; i < ci + CH; i++) for (let j = cj; j < cj + CH; j++) this.cell(i, j);
      this.flush(); yield (ci * N + cj * CH) / (N * N);
    }
    this.S = new SolidBuilder(); this.E = new NeonBuilder(); this.B = new SignBuilder(); this.Gd = null; this.S.H = 0; this.skybridges(); this.monorail(); this.flush();
    this.S = new SolidBuilder(); this.E = new NeonBuilder(); this.B = new SignBuilder(); this.elevator(); this.islands(); this.pier(); this.flush();
    const oc = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-Math.PI / 2), this.mats.ocean); oc.position.y = WATER_Y; oc.frustumCulled = false; this.scene.add(oc); this.ocean = oc;
    yield 1;
  }
  flush() {
    const add = (g, m, o = {}) => { if (!g) return; const k = new THREE.Mesh(g, m); k.matrixAutoUpdate = false; k.castShadow = !!o.cast; k.receiveShadow = !!o.recv; if (o.refl !== false) k.layers.enable(1); this.group.add(k); };
    add(this.S.geometry(), this.mats.solid, { cast: true, recv: true }); add(this.E.geometry(), this.mats.neon); add(this.B.geometry(), this.mats.sign);
    if (this.Gd) add(this.Gd.geometry(), this.mats.ground, { recv: true, refl: false });
  }

  // ------------------------------------------------------------------ từng ô
  cell(i, j) {
    this.S.H = 0; const type = cellType(i, j), cx = cellCenter(i), cz = cellCenter(j), h = BLOCK / 2, r = (this.r = mulberry(i * 7919 + j * 104729 + 13)), g = this.Gd; this.seedBase = i * 31 + j * 17;
    const beach = type === 'beach', R2 = ROAD / 2;
    // đường: cạnh trái + cạnh trên của ô (và mép phải/dưới ở biên)
    const x0 = roadPos(i), z0 = roadPos(j);
    if (!beach) {
      g.quad(x0 - R2, z0 + R2, x0 + R2, z0 + PITCH - R2, 0, 0); g.quad(x0 + R2, z0 - R2, x0 + PITCH - R2, z0 + R2, 0, 0); g.quad(x0 - R2, z0 - R2, x0 + R2, z0 + R2, 0, 0);
      if (i === N - 1) { g.quad(x0 + PITCH - R2, z0 + R2, x0 + PITCH + R2, z0 + PITCH - R2, 0, 0); g.quad(x0 + PITCH - R2, z0 - R2, x0 + PITCH + R2, z0 + R2, 0, 0); }
    } else {
      g.quad(x0 - R2, z0 - R2, x0 + R2, z0 + R2, 0, 0); g.quad(x0 + R2, z0 - R2, x0 + PITCH - R2, z0 + R2, 0, 0); if (i === N - 1) g.quad(x0 + PITCH - R2, z0 - R2, x0 + PITCH + R2, z0 + R2, 0, 0);
      const xe = i === N - 1 ? HALF + R2 : x0 + PITCH - R2; g.quad(x0 - R2, BEACH_Z, xe, 868, SIDE_Y, 3); g.quad(x0 - R2, 868, xe, 900, SIDE_Y, 2); g.quad(x0 - R2, 900, xe, 1070, SIDE_Y, 2, SIDE_Y - 170 * 0.029);
      this.beachCell(i, cx, r); this.lampsFor(i, j, true); return;
    }
    // kè biển
    const S = this.S; S.set(0, 0).color(0xd4e2ee);
    if (i === 0) S.box(-HALF - R2 - 0.5, -9, cz, 1, 9.9, PITCH + 2); if (i === N - 1) S.box(HALF + R2 + 0.5, -9, cz, 1, 9.9, PITCH + 2); if (j === 0) S.box(cx, -9, -HALF - R2 - 0.5, PITCH + 30, 9.9, 1);
    if (i === 0) this.E.bar([-HALF - R2 - 0.5, 1, cz - 60], [-HALF - R2 - 0.5, 1, cz + 60], 0.12, NC.cyan); if (i === N - 1) this.E.bar([HALF + R2 + 0.5, 1, cz - 60], [HALF + R2 + 0.5, 1, cz + 60], 0.12, NC.pink);
    this.lampsFor(i, j);
    if (type === 'lagoon') {
      const w = WALK, q = h - w; g.quad(cx - h, cz - h, cx + h, cz - q, SIDE_Y, 3); g.quad(cx - h, cz + q, cx + h, cz + h, SIDE_Y, 3); g.quad(cx - h, cz - q, cx - q, cz + q, SIDE_Y, 3); g.quad(cx + q, cz - q, cx + h, cz + q, SIDE_Y, 3);
      S.color(0xdce8f4); for (const [x, z, a, b] of [[cx, cz - q + 0.2, 2 * q, 0.6], [cx, cz + q - 0.2, 2 * q, 0.6], [cx - q + 0.2, cz, 0.6, 2 * q], [cx + q - 0.2, cz, 0.6, 2 * q]]) S.box(x, -6, z, a, 6.7, b); this.E.loop(rect(cx, cz, 2 * q, 2 * q), 0.75, 0.1, NC.cyan);
      for (let k = 0; k < 8; k++) r(); // hàng cây ven kênh do street.js trồng; giữ nguyên chuỗi số ngẫu nhiên
      this.pod(cx + r.range(-14, 14), WATER_Y, cz + r.range(-14, 14), r.range(9, 13), r.range(16, 34), r); return;
    }
    const kind = type === 'park' ? 1 : type === 'plaza' || type === 'spire' ? 4 : 3;
    if (kind === 1) { g.quad(cx - h, cz - h, cx + h, cz - h + WALK, SIDE_Y, 3); g.quad(cx - h, cz + h - WALK, cx + h, cz + h, SIDE_Y, 3); g.quad(cx - h, cz - h + WALK, cx - h + WALK, cz + h - WALK, SIDE_Y, 3); g.quad(cx + h - WALK, cz - h + WALK, cx + h, cz + h - WALK, SIDE_Y, 3); g.quad(cx - h + WALK, cz - h + WALK, cx + h - WALK, cz + h - WALK, SIDE_Y, 1); }
    else g.quad(cx - h, cz - h, cx + h, cz + h, SIDE_Y, kind);
    this[type + 'Cell']?.(cx, cz, r, i, j);
    // chỗ đậu xe ven đường
    if (r.chance(0.75)) this.parking.push([cx + r.range(-30, 30), cz + h + 2.2, r.chance(0.5) ? Math.PI / 2 : -Math.PI / 2]);
    if (r.chance(0.55)) this.parking.push([cx + h + 2.2, cz + r.range(-30, 30), r.chance(0.5) ? 0 : Math.PI]);
  }
  lampsFor(i, j, beach) {
    const x0 = roadPos(i), z0 = roadPos(j);
    for (const o of [20, 60, 100]) { for (const s of [-1, 1]) { if (!beach) this.lamps.push([x0 + s * 14.7, z0 + o, s > 0 ? Math.PI : 0]); this.lamps.push([x0 + o, z0 + s * 14.7, s > 0 ? Math.PI / 2 : -Math.PI / 2]); } }
  }
  neon() { return this.r.pick(NCS); }
  foot(x, z, w, d, h, c) { this.footprints.push([x, z, w, d, h, c]); }

  /** Sảnh + cửa hàng tầng trệt với biển hiệu. */
  shopBase(P, x, z, w, d, seed, signs = true) {
    const S = this.S, r = this.r; S.set(7, seed); const y = SIDE_Y; S.wall(P, P, y, y + 4.4, { cell: 4.2, floor: 4.4 }); S.set(0).color(0xe8f0f8); const Q = scale2(P, x, z, 1 + 2.4 / w, 1 + 2.4 / d); S.prism(Q, y + 4.4, y + 5, { under: true }); this.E.loop(Q, y + 4.42, 0.12, this.neon()); this.lobby(P, Q, x, z, w, d, y, signs);
    if (signs) for (const [nx, nz, L, off] of [[0, 1, w, d / 2], [0, -1, w, d / 2], [1, 0, d, w / 2], [-1, 0, d, w / 2]]) { let t = -L / 2 + 5; while (t < L / 2 - 4) { if (r.chance(0.62)) { const sw = r.range(6, 9), sx = x + nx * (off + 0.95) + nz * t, sz = z + nz * (off + 0.95) + nx * t; this.B.quad(sx, y + 5.95, sz, nx, nz, sw, sw / 4, signUV.h(r.int(0, 31)), r()); } t += r.range(9, 14); } }
    return y + 5;
  }
  /** Hàng cột mảnh đỡ mái, đèn hắt dưới mái và hai cửa sảnh nhô ra vỉa hè. */
  lobby(P, Q, x, z, w, d, y, signs) {
    const S = this.S, n = P.length; let s = 4.2; S.set(0).color(0xf6f9fc);
    for (let k = 0; k < n; k++) { const a = Q[k], b = Q[(k + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; s < L; s += 8.4) { const t = s / L, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, l = Math.hypot(px - x, pz - z) || 1, X = px - (px - x) / l * 0.42, Z = pz - (pz - z) / l * 0.42; S.wall(ngon(X, Z, 0.2, 6), ngon(X, Z, 0.2, 6), y, y + 4.4, { smooth: true, uTot: 6 }); } s -= L; }
    this.E.loop(scale2(P, x, z, 1 + 0.5 / w, 1 + 0.5 / d), y + 4.3, 0.14, NC.white);
    if (!signs || w < 20) return; const X = w > d;
    for (const q of [-1, 1]) { const nx = X ? 0 : q, nz = X ? q : 0, o = (X ? d : w) / 2 + 1.5, px = x + nx * o, pz = z + nz * o, W = 7.4, D = 3; S.set(0).color(0xfafcfe); S.prism(rect(px, pz, X ? W : D, X ? D : W), y + 3.75, y + 4.1, { under: true }); const R = rect(px, pz, X ? W : D, X ? D : W); this.E.loop(R, y + 3.92, 0.1, NC.white);
      for (const t of [-1, 1]) { const cx = px + nx * 1.2 + (X ? t * 3.3 : 0), cz = pz + nz * 1.2 + (X ? 0 : t * 3.3); S.wall(ngon(cx, cz, 0.16, 8), ngon(cx, cz, 0.16, 8), y, y + 3.75, { smooth: true, uTot: 8 }); this.E.bar([cx - nx * 2.3, y, cz - nz * 2.3], [cx - nx * 2.3, y + 3.7, cz - nz * 2.3], 0.12, NC.cyan); } }
  }
  roof(x, z, w, d, y, r) {
    const S = this.S; S.set(0).color(0xc6d4e2); for (let k = 0; k < r.int(2, 5); k++) { const a = r.range(2, 5), hh = r.range(1.2, 3.4); S.box(x + r.range(-w, w) * 0.32, y, z + r.range(-d, d) * 0.32, a, hh, a * r.range(0.6, 1.4)); }
    if (w > 18 && r.chance(0.45)) { const R = Math.min(w, d) * r.range(0.16, 0.26), X = x + r.range(-w, w) * 0.16, Z = z + r.range(-d, d) * 0.16; let a = ngon(X, Z, R, 16), yy = y; S.set(1, r() * 97).color(0xb8e6fc); for (let k = 1; k <= 4; k++) { const q = k / 4 * Math.PI / 2, b = ngon(X, Z, R * Math.cos(q) + 0.05, 16), y1 = y + R * 0.75 * Math.sin(q); S.wall(a, b, yy, y1, { smooth: true, uTot: 16 }); a = b; yy = y1; } this.E.loop(ngon(X, Z, R + 0.2, 16), y + 0.4, 0.22, NC.white); S.set(0); }
    if (r.chance(0.6)) { const ax = x + r.range(-w, w) * 0.2, az = z + r.range(-d, d) * 0.2, hh = r.range(8, 22); S.prism(ngon(ax, az, 0.35, 5), y, y + hh, { top: ngon(ax, az, 0.08, 5) }); this.beacons.push([ax, y + hh + 0.4, az]); }
  }
  balustrade(P, y, hex) { this.E.loop(P, y + 1.05, 0.09, hex); }

  // ------------------------------------------------------------------ kiểu tháp
  setback(x, z, w, d, H, r, pal, style) {
    this.S.H = H; const S = this.S, seed = r() * 97, n = r.int(3, 5), col = r.pick(pal), nc = this.neon(), nc2 = this.neon(); S.color(col); let y = this.shopBase(chamfer(x, z, w, d, w * 0.12), x, z, w, d, seed), v = 2; const tops = [];
    for (let k = 0; k < n; k++) { const f = 1 - k * r.range(0.13, 0.2), y1 = k === n - 1 ? H : y + (H - y) * r.range(0.3, 0.5); const P = chamfer(x, z, w * f, d * f, w * f * 0.12); S.set(style, seed).color(col); v = S.prism(P, y, y1, { v0: v }); this.E.loop(P, y1, 0.42, k % 2 ? nc2 : nc); this.col.box(x, z, w * f, d * f, y - 0.1, y1); tops.push([f, y, y1]);
      if (f * w > 24 && k < n - 1) for (let q = 0; q < 6; q++) { const a = q * TAU / 6 + 0.4; this.trees.push([x + Math.cos(a) * w * f * 0.45, y1, z + Math.sin(a) * d * f * 0.45, r.range(0.5, 0.8), r.chance(0.5) ? 1 : 2]); } y = y1; }
    this.col.box(x, z, w, d, 0, SIDE_Y + 5); const f = tops.at(-1)[0];
    if (r.chance(0.7)) { const sh = H * r.range(0.12, 0.26); S.set(5, seed).color(0xdce8f4); S.prism(ngon(x, z, w * f * 0.22, 6), H, H + sh, { top: ngon(x, z, 0.5, 6) }); this.E.bar([x, H + sh, z], [x, H + sh + 16, z], 0.5, nc); this.beacons.push([x, H + sh + 17, z]); this.col.cyl(x, z, w * f * 0.14, H, H + sh); } else this.helipad(x, z, H, Math.min(w, d) * f * 0.36, nc2);
    this.bill(x, z, w * tops[1][0], d * tops[1][0], tops[1][1], tops[1][2], r); return tops;
  }
  /** Vành đai trên không: sàn vườn hình khuyên có tường kính, đèn viền và nan nối vào thân tháp. */
  halo(x, z, R, w, y, h, hex, spokes = 6, r0 = 0) {
    const S = this.S, n = 56, O = ngon(x, z, R + w / 2, n), I = ngon(x, z, R - w / 2, n), Od = ngon(x, z, R + w * 0.2, n), Id = ngon(x, z, R - w * 0.2, n); S.set(1, y * 0.01).color(0xf4f9fd); S.wall(O, O, y, y + h, { smooth: true }); const Ir = [...I].reverse(); S.wall(Ir, Ir, y, y + h, { smooth: true }); S.annulus(O, I, y + h, 1, 8);
    S.set(0).color(0xe8f2fa); S.wall(Od, O, y - 3, y, { smooth: true }); S.wall([...Id].reverse(), Ir, y - 3, y, { smooth: true }); S.annulus(Od, Id, y - 3, -1); for (const [P, yy, t] of [[O, y + h, 0.6], [O, y, 0.5], [Od, y - 3, 0.5], [I, y + h, 0.4]]) this.E.loop(P, yy, t, hex);
    for (let k = 0; k < n; k += 2) this.col.cyl(x + Math.cos(k / n * TAU) * R, z + Math.sin(k / n * TAU) * R, w / 2 + 0.6, y - 3, y + h); S.set(0).color(0xf4f9fd);
    for (let k = 0; k < spokes; k++) { const a = k * TAU / spokes, m = (R + r0) / 2, P = rot2(rect(x + m, z, R - r0, 3), x, z, a); S.prism(P, y - 1, y + 1.6, { under: true }); this.E.bar([x + Math.cos(a) * r0, y - 1.2, z + Math.sin(a) * r0], [x + Math.cos(a) * R, y - 1.2, z + Math.sin(a) * R], 0.4, hex); }
    for (let k = 0; k < 22; k++) { const a = k * TAU / 22 + 0.1; this.trees.push([x + Math.cos(a) * R, y + h, z + Math.sin(a) * R, 0.7 + (k % 3) * 0.12, 1 + (k % 2)]); }
  }
  /** Siêu tháp ba cánh xoắn dần lên trời, có sàn mây và vương miện. */
  mega(x, z, R, H, r, tw = 1.1) {
    this.S.H = H; const S = this.S, seed = r() * 97, n = 42, segs = 26, pr = (t) => 0.36 + 0.64 * Math.pow(1 - t, 1.5), Pt = (t, k = 1) => Array.from({ length: n }, (_, q) => { const a = q / n * TAU, rr = R * pr(t) * k * (1 + 0.15 * Math.cos(3 * (a - tw * t))); return [x + Math.cos(a) * rr, z + Math.sin(a) * rr]; }); let y = this.shopBase(Pt(0), x, z, R * 2, R * 2, seed, false), v = 2, prev = Pt(0); const st = r.pick([1, 2, 3]);
    for (let k = 1; k <= segs; k++) { const t = k / segs, Q = Pt(t), y1 = 5 + (H - 5) * t; S.set(st, seed).color(0xf8fbfe); v = S.wall(prev, Q, y, y1, { smooth: true, v0: v, uTot: 72 }); for (let q = 0; q < 3; q++) { const a0 = tw * (k - 1) / segs + q * TAU / 3, a1 = tw * t + q * TAU / 3, r0 = R * pr((k - 1) / segs) * 1.155, r1 = R * pr(t) * 1.155; this.E.bar([x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1], 0.55, q ? NC.white : NC.cyan); } this.col.cyl(x, z, R * pr((k - 1) / segs) * 1.08, y - 0.1, y1);
      if (k === 8 || k === 14 || k === 20) { const L = Pt(t, 1.22), D = Pt(t, 1); S.set(1, seed + k).color(0xffffff); S.wall(L, L, y1 - 7, y1, { smooth: true }); S.set(0).color(0xf0f6fb); S.wall(D, L, y1 - 10, y1 - 7, { smooth: true }); S.annulus(L, Pt(t, 0.9), y1, 1, 8); this.E.loop(L, y1, 0.5, NC.white); this.E.loop(L, y1 - 7, 0.5, NC.cyan); this.col.cyl(x, z, R * pr(t) * 1.3, y1 - 8, y1); for (let q = 0; q < 9; q++) { const a = q * TAU / 9; this.trees.push([x + Math.cos(a) * R * pr(t) * 1.1, y1, z + Math.sin(a) * R * pr(t) * 1.1, 0.7, 1 + (q % 2)]); } }
      prev = Q; y = y1; }
    S.set(st, seed); S.cap(prev, H); const top = R * pr(1); for (let q = 0; q < 3; q++) { const a = tw + q * TAU / 3, ax = x + Math.cos(a) * top * 0.9, az = z + Math.sin(a) * top * 0.9; S.set(0).color(0xffffff); S.prism(ngon(ax, az, 2.6, 6), H, H + 34, { top: ngon(x + Math.cos(a) * 3, z + Math.sin(a) * 3, 0.6, 6) }); this.E.bar([ax, H, az], [x + Math.cos(a) * 3, H + 34, z + Math.sin(a) * 3], 0.7, NC.cyan); } this.E.bar([x, H, z], [x, H + 62, z], 0.8, NC.white); this.beacons.push([x, H + 63, z]); this.col.cyl(x, z, top * 0.6, H, H + 34);
  }
  /** Tháp cánh buồm: một cạnh thẳng đứng, một cạnh cong vút. */
  sail(x, z, H, r, rot = 0) {
    this.S.H = H; const S = this.S, seed = r() * 97, n = 30, segs = 20, xm = 37, wid = (t) => 6 + 66 * Math.pow(1 - Math.pow(t, 2.1), 0.62), dep = (t) => 6 + 13 * (1 - t), Pt = (t) => { const w = wid(t), c = xm - w / 2, d = dep(t); return rot2(Array.from({ length: n }, (_, q) => { const a = q / n * TAU; return [x + c + Math.cos(a) * w / 2, z + Math.sin(a) * d]; }), x, z, rot); }; let prev = Pt(0), y = this.shopBase(prev, x, z, 74, 38, seed, false), v = 2; const cs = Math.cos(rot), sn = Math.sin(rot), W = (a, b) => [x + a * cs - b * sn, z + a * sn + b * cs];
    for (let k = 1; k <= segs; k++) { const t = k / segs, Q = Pt(t), y1 = 5 + (H - 5) * t, t0 = (k - 1) / segs; S.set(2, seed).color(0xfafcfe); v = S.wall(prev, Q, y, y1, { smooth: true, v0: v, uTot: 56 }); const e0 = W(xm - wid(t0), 0), e1 = W(xm - wid(t), 0); this.E.bar([e0[0], y, e0[1]], [e1[0], y1, e1[1]], 0.9, NC.cyan); if (k % 5 === 0 && k < segs) this.E.loop(Q, y1, 0.4, NC.white); const w = wid(t0), c = W(xm - w / 2, 0), d = dep(t0) * 1.7; this.col.box(c[0], c[1], Math.abs(cs) * w + Math.abs(sn) * d, Math.abs(sn) * w + Math.abs(cs) * d, y - 0.1, y1); prev = Q; y = y1; }
    S.set(2, seed); S.cap(prev, H); const [mx, mz] = W(xm - 1, 0); S.set(3, seed).color(0xffffff); S.prism(ngon(mx, mz, 4.2, 12), SIDE_Y, H + 24, { smooth: true, top: ngon(mx, mz, 2.2, 12) }); this.E.bar([mx, H + 24, mz], [mx, H + 66, mz], 0.7, NC.white); this.beacons.push([mx, H + 67, mz]); this.col.cyl(mx, mz, 4, 0, H + 24);
  }
  /** Nhà vòng: chiếc nhẫn khổng lồ dựng đứng. */
  ringTower(x, z, R, w, d, r, alongX) {
    const S = this.S, seed = r() * 97, n = 60, cy = R + w * 0.5 + 2; S.H = cy + R + w; S.set(1, seed).color(0xf8fbfe); const O = R + w / 2, I = R - w / 2, P = (a, rr, s) => { const h = Math.cos(a) * rr, y = cy + Math.sin(a) * rr; return alongX ? [x + h, y, z + s * d / 2] : [x + s * d / 2, y, z + h]; }, A = alongX ? 1 : 0;
    const vt = (p, nx, ny, nz) => S.v(p[0], p[1], p[2], nx, ny, nz, (alongX ? p[0] : p[2]) / 3.3, p[1] / 3.6), qd = (a, b, c, e, N) => { const i = [a, b, c, e].map((p) => vt(p, ...N)); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]; const dt = (uy * vz - uz * vy) * N[0] + (uz * vx - ux * vz) * N[1] + (ux * vy - uy * vx) * N[2]; dt > 0 ? S.quad(i[0], i[1], i[2], i[3]) : S.quad(i[3], i[2], i[1], i[0]); };
    for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, m = (a + b) / 2, cx = Math.cos(m), sy = Math.sin(m); for (const s of [-1, 1]) { S.style = 1; qd(P(a, I, s), P(a, O, s), P(b, O, s), P(b, I, s), A ? [0, 0, s] : [s, 0, 0]); this.E.bar(P(a, O, s), P(b, O, s), 0.5, NC.cyan); this.E.bar(P(a, I, s), P(b, I, s), 0.5, NC.white); } S.style = sy > 0.6 ? 8 : 2; qd(P(a, O, -1), P(a, O, 1), P(b, O, 1), P(b, O, -1), A ? [cx, sy, 0] : [0, sy, cx]); S.style = 0; qd(P(a, I, -1), P(a, I, 1), P(b, I, 1), P(b, I, -1), A ? [-cx, -sy, 0] : [0, -sy, -cx]); if (k % 3 === 0) { const h = Math.cos(m) * R, y = cy + Math.sin(m) * R, q = w * 0.62; A ? this.col.box(x + h, z, w * 0.9, d, Math.max(0, y - q), y + q) : this.col.box(x, z + h, d, w * 0.9, Math.max(0, y - q), y + q); } }
    S.set(7, seed).color(0xf4f9fd); S.prism(alongX ? rect(x, z, R * 1.1, d + 6) : rect(x, z, d + 6, R * 1.1), SIDE_Y, 7, { cell: 4.2, floor: 4.4 }); this.col.box(x, z, alongX ? R * 1.1 : d + 6, alongX ? d + 6 : R * 1.1, 0, 7); this.beacons.push([x, cy + O + 1, z]);
  }
  helipad(x, z, y, R, hex) { const S = this.S; S.set(0).color(0xc8dcf0); S.prism(ngon(x, z, R, 20), y, y + 1.2); this.col.cyl(x, z, R, y, y + 1.2); this.E.loop(ngon(x, z, R, 20), y + 1.2, 0.3, hex, 1); this.E.loop(ngon(x, z, R * 0.55, 20), y + 1.24, 0.2, 0xdfeeff); this.pads.push([x, y + 1.2, z, R]); }
  /** Áp-phích lớn trên thân tháp. */
  bill(x, z, w, d, y0, y1, r) {
    if (y1 - y0 < 26) return; const s = Math.min(w * 0.72, 30, (y1 - y0) * 0.7); const sides = [[0, 1, d / 2], [0, -1, d / 2], [1, 0, w / 2], [-1, 0, w / 2]]; const [nx, nz, o] = r.pick(sides); const y = y0 + (y1 - y0) * 0.55;
    this.B.quad(x + nx * (o + 0.6), y, z + nz * (o + 0.6), nx, nz, s, s, signUV.p(r.int(0, 3)), r() * 0.8); this.S.set(0).color(0xe6f0fa); const P = nx ? rect(x + nx * (o + 0.25), z, 0.6, s + 1) : rect(x, z + nz * (o + 0.25), s + 1, 0.6); this.S.prism(P, y - s / 2 - 0.5, y + s / 2 + 0.5, { under: true }); this.E.loop(P, y + s / 2 + 0.6, 0.25, NC.white);
    this.emitters.push([x + nx * (o + 8), y, z + nz * (o + 8), 0x9adcff, 2]);
  }
  round(x, z, R, H, r, pal, style) {
    this.S.H = H; const S = this.S, seed = r() * 97, col = r.pick(pal), nc = this.neon(), P = ngon(x, z, R, 28); let y = this.shopBase(P, x, z, R * 2, R * 2, seed, false), v = 2; const waist = r.range(0.68, 1), segs = 6; S.set(style, seed).color(col);
    let prev = P; for (let k = 0; k < segs; k++) { const t = (k + 1) / segs, f = 1 - (1 - waist) * Math.sin(t * Math.PI) - t * 0.18, Q = ngon(x, z, R * f, 28), y1 = 5 + (H - 5) * t; S.set(style, seed).color(col); v = S.wall(prev, Q, y, y1, { smooth: true, v0: v, uTot: Math.round(TAU * R / 3.3) }); const L = ngon(x, z, R * f + 1.8, 28); S.set(0).color(0xdce8f4); S.prism(L, y1 - 0.5, y1 + 0.3, { under: true }); this.E.loop(L, y1 - 0.1, 0.35, nc); this.col.cyl(x, z, R * Math.max(f, t < 0.5 ? 1 : f) , y - 0.1, y1); prev = Q; y = y1; }
    S.cap(prev, H); const rr = Math.hypot(prev[0][0] - x, prev[0][1] - z); S.set(1, seed).color(0xa8dcfa); let a = ngon(x, z, rr * 0.9, 20), yy = H; for (let k = 1; k <= 4; k++) { const q = k / 4 * Math.PI / 2, b = ngon(x, z, rr * 0.9 * Math.cos(q) + 0.1, 20), y1 = H + rr * 0.8 * Math.sin(q); S.wall(a, b, yy, y1, { smooth: true, uTot: 20 }); a = b; yy = y1; } this.E.bar([x, yy, z], [x, yy + 14, z], 0.4, nc); this.beacons.push([x, yy + 14.5, z]); this.col.cyl(x, z, rr * 0.7, H, H + rr * 0.7);
  }
  twist(x, z, w, H, r, pal, style) {
    this.S.H = H; const S = this.S, seed = r() * 97, col = r.pick(pal), segs = 26, tw = r.range(1.1, 2.4) * (r.chance(0.5) ? 1 : -1), nc = this.neon(), base = roundRect(x, z, w, w, w * 0.2, 2); let y = this.shopBase(base, x, z, w, w, seed, false), v = 2, prev = base; S.set(style, seed).color(col);
    for (let k = 1; k <= segs; k++) { const t = k / segs, f = 1 - 0.34 * t * t, Q = rot2(roundRect(x, z, w * f, w * f, w * f * 0.2, 2), x, z, tw * t), y1 = 5 + (H - 5) * t; v = S.wall(prev, Q, y, y1, { v0: v }); for (const c of [1, 4, 7, 10]) this.E.bar([prev[c][0], y, prev[c][1]], [Q[c][0], y1, Q[c][1]], 0.36, nc); prev = Q; y = y1; }
    S.cap(prev, H); this.E.loop(prev, H, 0.5, nc); for (let k = 0; k < 5; k++) { const t = k / 5; this.col.cyl(x, z, w * 0.56 * (1 - 0.34 * t * t), 5 + (H - 5) * t - 0.1, 5 + (H - 5) * (k + 1) / 5); } this.col.box(x, z, w, w, 0, 5.2); this.helipad(x, z, H, w * 0.26, this.neon());
  }
  /** Tháp đĩa: thân trụ + các đĩa vườn treo lơ lửng. */
  disks(x, z, R, H, r, pal) {
    this.S.H = H; const S = this.S, seed = r() * 97, nc = this.neon(), col = r.pick(pal); S.set(5, seed).color(0xe2ecf6); S.prism(ngon(x, z, R * 0.3, 14), SIDE_Y, H, { smooth: true }); this.col.cyl(x, z, R * 0.3, 0, H); const n = r.int(4, 7); let y = r.range(16, 24);
    for (let k = 0; k < n && y < H - 14; k++) { const RR = R * r.range(0.6, 1) * (1 - k / n * 0.35), th = r.range(9, 17), ox = r.range(-3, 3), oz = r.range(-3, 3), X = x + ox, Z = z + oz; S.set(0).color(col); S.wall(ngon(X, Z, RR * 0.45, 26), ngon(X, Z, RR, 26), y - 4.5, y, { smooth: true }); S.set(1, seed + k).color(col); S.wall(ngon(X, Z, RR, 26), ngon(X, Z, RR * 0.97, 26), y, y + th, { smooth: true, v0: k * 5 }); S.cap(ngon(X, Z, RR * 0.97, 26), y + th); this.E.loop(ngon(X, Z, RR + 0.1, 26), y, 0.4, nc); this.E.loop(ngon(X, Z, RR, 26), y + th, 0.25, NC.white); this.col.cyl(X, Z, RR, y - 3, y + th);
      for (let q = 0; q < 9; q++) { const a = q * TAU / 9 + k; if (r.chance(0.8)) this.trees.push([X + Math.cos(a) * RR * 0.78, y + th, Z + Math.sin(a) * RR * 0.78, r.range(0.55, 1), r.int(1, 2)]); } y += th + r.range(14, 34); }
    S.set(1, seed).color(0xa8dcfa); S.prism(ngon(x, z, R * 0.42, 16), H, H + 7, { smooth: true, top: ngon(x, z, R * 0.3, 16) }); this.beacons.push([x, H + 8, z]); this.shopBase(ngon(x, z, R * 0.42, 14), x, z, R * 0.8, R * 0.8, seed, false);
  }
  arch(x, z, w, d, H, r, pal, style) {
    this.S.H = H; const S = this.S, seed = r() * 97, col = r.pick(pal), nc = this.neon(), lw = w * 0.27; for (const s of [-1, 1]) { const X = x + s * (w / 2 - lw / 2), P = chamfer(X, z, lw, d, 2); let y = this.shopBase(P, X, z, lw, d, seed); S.set(style, seed).color(col); S.prism(P, y, H, { v0: 2 }); this.col.box(X, z, lw, d, 0, H); for (const c of [0, 3, 4, 7]) this.E.bar([P[c][0], 6, P[c][1]], [P[c][0], H, P[c][1]], 0.3, nc); }
    for (const [a, th] of [[0.62, 14], [1, 26]]) { const y1 = H * a, P = chamfer(x, z, w - (a < 1 ? lw : 0), d * 0.9, 2); S.set(2, seed + 1).color(col); S.prism(P, y1 - th, y1, { under: true, v0: 4 }); this.E.loop(P, y1 - th, 0.35, nc); this.E.loop(P, y1, 0.35, nc); this.col.box(x, z, w, d * 0.9, y1 - th, y1); } this.helipad(x, z, H, d * 0.34, this.neon());
  }
  slab(x, z, w, d, H, r, pal, style, signs = true) {
    this.S.H = H; const S = this.S, seed = r() * 97, col = r.pick(pal), P = chamfer(x, z, w, d, r.range(0.6, 3)); const y = this.shopBase(P, x, z, w, d, seed, signs); S.set(style, seed).color(col); S.prism(P, y, H, { v0: 2 }); this.col.box(x, z, w, d, 0, H); this.E.loop(P, H + 0.1, 0.28, this.neon()); this.roof(x, z, w, d, H, r); if (r.chance(0.35)) this.bill(x, z, w, d, y, H, r);
    if (r.chance(0.4)) for (let k = 0; k < 5; k++) this.trees.push([x + r.range(-0.38, 0.38) * w, H, z + r.range(-0.38, 0.38) * d, r.range(0.5, 0.8), r.int(1, 2)]);
  }
  /** Vòm kính sinh học / nhà nổi. */
  pod(x, y, z, R, H, r) { this.S.H = 0; const S = this.S, seed = r() * 97; S.set(5, seed).color(0xd0e0f0); S.prism(ngon(x, z, R * 0.5, 14), y - 5, y + 3, { smooth: true, top: ngon(x, z, R * 1.05, 14) }); let a = ngon(x, z, R, 22), yy = y + 3; S.set(1, seed).color(0xb0e4fa); for (let k = 1; k <= 6; k++) { const q = k / 6 * Math.PI / 2, b = ngon(x, z, R * Math.cos(q) + 0.05, 22), y1 = y + 3 + H * Math.sin(q); S.wall(a, b, yy, y1, { smooth: true, uTot: 24, v0: k * 2 }); if (k < 5) this.E.loop(b, y1, 0.16, k % 2 ? NC.cyan : NC.white); a = b; yy = y1; } this.E.loop(ngon(x, z, R * 1.06, 22), y + 3, 0.35, NC.pink); this.col.cyl(x, z, R, y - 5, y + 3 + H * 0.7); this.col.cyl(x, z, R * 0.6, y, y + 3 + H * 0.92); }

  // ------------------------------------------------------------------ quận
  downtownCell(x, z, r, i, j) {
    const big = { '6,6': 1, '8,6': 2, '6,8': 3, '9,8': 4, '5,5': 5, '10,5': 6 }[i + ',' + j]; if (big) { if (big === 1) this.mega(x, z, 36, 590, r, 1.5); else if (big === 2) this.sail(x, z, 540, r, 0); else if (big === 3) this.sail(x, z, 500, r, Math.PI); else if (big === 4) this.mega(x, z, 35, 520, r, -1.2); else if (big === 5) this.mega(x, z, 34, 440, r, 0.9); else this.sail(x, z, 430, r, Math.PI / 2); this.corners(x, z, r); return; }
    const dc = Math.hypot(i - 7.5, j - 6.5), H = r.range(230, 390) * (1.15 - dc * 0.1), k = r.int(0, 5), st = r.pick([1, 1, 3, 2, 5]);
    if (k === 0) { this.setback(x, z, 66, 66, H * 1.15, r, PAL.downtown, st); this.bridgeable[i + ',' + j] = 29; }
    else if (k === 1) { this.twist(x, z, 50, H * 1.2, r, PAL.downtown, 1); this.corners(x, z, r); }
    else if (k === 2) this.arch(x, z, 78, 40, H * 0.85, r, PAL.downtown, st);
    else if (k === 3) { this.round(x, z, 31, H, r, PAL.downtown, r.pick([1, 3])); }
    else if (k === 4) { this.disks(x, z, 38, H * 0.8, r, PAL.garden); this.corners(x, z, r); }
    else { this.setback(x - 21, z - 19, 38, 40, H, r, PAL.downtown, st); this.setback(x + 21, z + 19, 38, 38, H * 0.72, r, PAL.downtown, 1); this.round(x + 22, z - 22, 15, H * 0.45, r, PAL.downtown, 1); this.slab(x - 22, z + 24, 34, 30, r.range(34, 60), r, PAL.mid, 2); }
  }
  corners(x, z, r) { for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) if (r.chance(0.7)) this.trees.push([x + a * 36, SIDE_Y, z + b * 36, r.range(0.9, 1.3), 2]); }
  midCell(x, z, r, i, j) {
    const k = r(); if (r.chance(0.09)) { this.ringTower(x, z, 34, 15, 24, r, r.chance(0.5)); this.corners(x, z, r); return; } if (k < 0.2) { this.setback(x, z, 58, 58, r.range(110, 230), r, PAL.mid, r.pick([1, 2, 3])); return; } if (k < 0.32) { this.arch(x, z, 74, 34, r.range(70, 130), r, PAL.mid, 2); this.corners(x, z, r); return; } if (k < 0.44) { this.round(x, z, 27, r.range(80, 160), r, PAL.mid, r.pick([1, 2])); this.corners(x, z, r); return; }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = r.range(28, 37), d = r.range(28, 37), H = r.range(24, 92); const X = x + a * (41 - w / 2), Z = z + b * (41 - d / 2); if (r.chance(0.14)) this.round(X, Z, 15, H * 1.5, r, PAL.mid, 1); else if (r.chance(0.14)) this.twist(X, Z, 26, H * 1.8, r, PAL.mid, 1); else this.slab(X, Z, w, d, H, r, PAL.mid, r.pick([1, 2, 3, 4, 4])); }
  }
  gardenCell(x, z, r) {
    const k = r(); if (k < 0.35) { this.disks(x, z, 40, r.range(110, 210), r, PAL.garden); this.corners(x, z, r); return; }
    if (k < 0.6) { let y = SIDE_Y, w = 78, seed = r() * 97; const n = r.int(4, 7); for (let q = 0; q < n; q++) { const P = roundRect(x, z, w, w, 7, 3), hh = q ? 10.8 : 11; this.S.set(q ? 2 : 7, seed).color(r.pick(PAL.garden)); if (!q) { this.S.wall(P, P, y, y + 4.4, { cell: 4.2, floor: 4.4 }); this.S.set(2, seed); this.S.prism(P, y + 4.4, y + hh, {}); } else this.S.prism(P, y, y + hh, { v0: q * 3 }); this.E.loop(P, y + hh, 0.22, NC.mint); this.col.box(x, z, w, w, y - 0.2, y + hh); y += hh; for (let t = 0; t < 14; t++) { const a = t / 14 * TAU + q; const m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); this.trees.push([x + Math.cos(a) / m * (w / 2 - 2.6), y, z + Math.sin(a) / m * (w / 2 - 2.6), r.range(0.45, 0.85), r.int(1, 2)]); } w -= 12; } this.pod(x, y - 1, z, 9, 9, r); return; }
    for (const [a, b] of [[-1, -1], [1, 1]]) this.round(x + a * 22, z + b * 22, 16, r.range(50, 120), r, PAL.garden, r.pick([1, 2])); this.pod(x + 22, SIDE_Y - 1, z - 22, 15, 14, r); for (let t = 0; t < 10; t++) this.trees.push([x - 22 + r.range(-15, 15), SIDE_Y, z + 22 + r.range(-15, 15), r.range(0.8, 1.3), r.int(1, 2)]);
  }
  decoCell(x, z, r, i, j) {
    const front = j === 14; for (const a of [-1, 1]) { const w = r.range(34, 39), d = 58, X = x + a * 21.5, Z = z + 6, H = r.range(front ? 24 : 40, front ? 56 : 100), seed = r() * 97, col = r.pick(PAL.deco), P = roundRect(X, Z, w, d, 9, 5), nc = r.pick([NC.pink, NC.cyan, NC.white, NC.mint]); this.S.H = H + 11; let y = this.shopBase(P, X, Z, w, d, seed); this.S.set(6, seed).color(col); let v = this.S.prism(P, y, H, { v0: 2 }); this.col.box(X, Z, w, d, 0, H); for (let q = y + 7.2; q < H; q += 7.2) this.E.loop(scale2(P, X, Z, 1.012), q, 0.16, nc); const Q = roundRect(X, Z, w * 0.66, d * 0.7, 6, 4); this.S.set(6, seed).color(col); this.S.prism(Q, H, H + 11, { v0: v }); this.col.box(X, Z, w * 0.66, d * 0.7, H, H + 11); this.E.loop(Q, H + 11, 0.3, nc); const fz = Z + d / 2 + 0.6; this.S.color(col).set(0); this.S.prism(rect(X, fz - 1, 1.6, 4), y, H + 17, {}); this.B.quad(X + 0.95, H - 4, fz + 0.4, 1, 0, 3.6, 14.4, signUV.v(r.int(0, 15)), r() * 0.9); this.B.quad(X - 0.95, H - 4, fz + 0.4, -1, 0, 3.6, 14.4, signUV.v(r.int(0, 15)), r() * 0.9); this.B.quad(X, H + 5.5, Z + d * 0.35 + 0.4, 0, 1, 16, 4, signUV.h(r.pick([9, 1, 26, 27])), 0.2); this.emitters.push([X, 8, fz + 4, nc, 2]); }
    for (let k = -4; k <= 4; k++) { const s = r.range(0.9, 1.25); if (k % 4) this.trees.push([x + k * 10, SIDE_Y, z + 44.8, s, 0]); }
  }
  oldCell(x, z, r) {
    // nhà ống hai dãy quay lưng, hẻm chợ ở giữa
    for (const s of [-1, 1]) { let t = -41; while (t < 38) { const w = Math.min(r.range(6.5, 11.5), 41 - t); if (w < 5) break; const X = x + t + w / 2, d = r.range(24, 31), Z = z + s * (41 - d / 2), fl = r.int(3, 11), H = 5 + fl * 3.6, seed = r() * 97, col = r.pick(PAL.old), P = rect(X, Z, w - 0.25, d); const S = this.S; S.H = H; S.set(7, seed).color(col); S.wall(P, P, SIDE_Y, 4.6, { cell: 4.2, floor: 4.4 }); S.set(r.pick([4, 4, 2, 6]), seed).color(col); S.prism(P, 4.6, H, { v0: 2, cell: 2.8 }); this.col.box(X, Z, w, d, 0, H);
      S.set(0).color(r.pick([0x4a9cf0, 0x8accf4, 0xf6f8fa, 0xe8d4a4])); S.prism(rect(X, Z + s * (d / 2 + 0.9), w - 0.6, 1.8), 4.1, 4.35, { under: true }); for (let q = 1; q < fl; q++) if (r.chance(0.5)) { S.color(0xdce8f2); S.prism(rect(X, Z + s * (d / 2 + 0.5), w * 0.7, 1), 4.6 + q * 3.6, 5.5 + q * 3.6, { under: true }); }
      this.B.quad(X, 5.6, Z + s * (d / 2 + 0.35), 0, s, Math.min(w - 0.8, 7.6), Math.min(w - 0.8, 7.6) / 4, signUV.h(r.int(0, 31)), r()); if (r.chance(0.66)) { const sy = r.range(9, Math.max(10, H - 5)), k = r.int(0, 15), sx = X + (r.chance(0.5) ? 1 : -1) * w * 0.4; for (const q of [-1, 1]) this.B.quad(sx + q * 0.12, sy, Z + s * (d / 2 + 1.35), q, 0, 1.9, 7.6, signUV.v(k), r()); }
      if (r.chance(0.5)) this.E.bar([X - w / 2 + 0.2, 5, Z + s * (d / 2 + 0.1)], [X - w / 2 + 0.2, H, Z + s * (d / 2 + 0.1)], 0.16, this.neon()); if (r.chance(0.7)) this.roof(X, Z, w, d, H, r); t += w; } }
    for (let k = -3; k <= 3; k++) { const zz = z + k * 1.2; this.lanterns.push([x + k * 11.5, 7.5, zz, r.pick([0, 1, 2])]); } for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) this.string(x + k * 18, z + s * 60, r); for (let k = 0; k < 6; k++) this.props.push(['stall', x - 34 + k * 13, SIDE_Y, z + (k % 2 ? 2.5 : -2.5), k % 2 ? 0 : Math.PI]);
  }
  string(x, z, r) { for (let k = 0; k <= 8; k++) { const t = k / 8 * 2 - 1; this.lanterns.push([x, 11.5 - (1 - t * t) * 2.6, z + t * 14.5, (k + Math.floor(x)) % 3 & 3]); } }
  industrialCell(x, z, r) {
    const k = r(); if (k < 0.5) { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (r.chance(0.85)) { const R = r.range(11, 17), H = r.range(18, 40), X = x + a * 21, Z = z + b * 21, seed = r() * 97; if (r.chance(0.5)) { this.S.set(5, seed).color(r.pick(PAL.industrial)); this.S.prism(ngon(X, Z, R, 22), SIDE_Y, H, { smooth: true }); this.E.loop(ngon(X, Z, R + 0.1, 22), H, 0.3, NC.amber); this.E.loop(ngon(X, Z, R + 0.1, 22), H * 0.5, 0.2, NC.amber); this.col.cyl(X, Z, R, 0, H); } else { this.S.set(5, seed).color(r.pick(PAL.industrial)); this.S.prism(chamfer(X, Z, R * 2, R * 1.9, 3), SIDE_Y, H); this.col.box(X, Z, R * 2, R * 1.9, 0, H); this.roof(X, Z, R * 2, R * 2, H, r); } } const P = ngon(x, z, 4.5, 14); this.S.set(5, 3).color(0xe8f0f6); this.S.prism(P, SIDE_Y, 85, { smooth: true, top: ngon(x, z, 3, 14) }); for (let q = 20; q < 85; q += 16) this.E.loop(ngon(x, z, 4.4, 14), q, 0.35, NC.red, 1); this.col.cyl(x, z, 4.4, 0, 85); this.beacons.push([x, 86, z]); return; }
    this.S.set(5, r() * 97).color(r.pick(PAL.industrial)); this.S.prism(chamfer(x, z, 80, 60, 4), SIDE_Y, 22); this.col.box(x, z, 80, 60, 0, 22); this.E.loop(chamfer(x, z, 80.4, 60.4, 4), 14, 0.3, NC.amber); for (const a of [-1, 0, 1]) { const P = ngon(x + a * 24, z, 9, 18); this.S.set(5, 9).color(0xe8f0f6); this.S.prism(P, 22, 48, { smooth: true, top: ngon(x + a * 24, z, 6.5, 18) }); this.E.loop(ngon(x + a * 24, z, 6.6, 18), 48, 0.5, NC.red); this.col.cyl(x + a * 24, z, 8, 22, 48); }
  }
  parkCell(x, z, r) { for (let k = 0; k < 34; k++) { const a = r() * TAU, R = Math.sqrt(r()) * 38; if (R < 14) continue; this.trees.push([x + Math.cos(a) * R, SIDE_Y, z + Math.sin(a) * R, r.range(0.8, 1.7), r.chance(0.5) ? 2 : 1]); } this.pod(x, SIDE_Y - 2, z, 11, 15, r); for (let k = 0; k < 8; k++) this.props.push(['bench', x + Math.cos(k * TAU / 8) * 17, SIDE_Y, z + Math.sin(k * TAU / 8) * 17, -k * TAU / 8 + Math.PI / 2]); }
  plazaCell(x, z, r) { const S = this.S; for (const [q, R, h] of [[0, 15, 0.5], [1, 11, 1], [2, 7.5, 1.6]]) { S.set(0).color(0xe4eef8); S.prism(ngon(x, z, R, 32), SIDE_Y, SIDE_Y + h); this.E.loop(ngon(x, z, R, 32), SIDE_Y + h, 0.14, q % 2 ? NC.cyan : NC.pink); this.col.cyl(x, z, R, 0, SIDE_Y + h); } for (let k = 0; k < 12; k++) { const a = k * TAU / 12; this.trees.push([x + Math.cos(a) * 36, SIDE_Y, z + Math.sin(a) * 36, 1.15, 2]); this.props.push(['bench', x + Math.cos(a + 0.26) * 28, SIDE_Y, z + Math.sin(a + 0.26) * 28, -a - 0.26 + Math.PI / 2]); } this.hologramAt = [x, 1.8, z]; }
  spireCell(x, z, r) {
    // Tháp Long Vân: biểu tượng cao 880 m, ba vành đai vườn treo
    const S = this.S, H = 760; S.H = H; this.shopBase(ngon(x, z, 38, 24), x, z, 76, 76, 5, false); S.set(3, 5).color(0xf2f7fc); let prev = ngon(x, z, 38, 24), y = 5.2, v = 2; const n = 14; for (let k = 1; k <= n; k++) { const t = k / n, R = 38 * (0.30 + 0.70 * Math.pow(1 - t, 1.55)), Q = ngon(x, z, R, 24), y1 = 5 + (H - 5) * t; S.set(k % 4 === 0 ? 1 : 3, 5).color(0xf2f7fc); v = S.wall(prev, Q, y, y1, { smooth: true, v0: v, uTot: 72 }); this.col.cyl(x, z, Math.hypot(prev[0][0] - x, prev[0][1] - z) * 0.97, y - 0.1, y1); prev = Q; y = y1; if (k % 3 === 0) { const L = ngon(x, z, R + 7, 32); S.set(1, 8).color(0xc4e4fa); S.prism(L, y1 - 3, y1 + 1.4, { under: true, smooth: true }); this.E.loop(L, y1 + 1.4, 0.6, NC.cyan); this.E.loop(L, y1 - 3, 0.6, NC.pink); this.col.cyl(x, z, R + 7, y1 - 3, y1 + 1.4); } }
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; let p = null; for (let q = 0; q <= n; q++) { const t = q / n, R = 38 * (0.30 + 0.70 * Math.pow(1 - t, 1.55)) + 0.5, c = [x + Math.cos(a) * R, 5 + (H - 5) * t, z + Math.sin(a) * R]; if (p) this.E.bar(p, c, 0.6, k % 2 ? NC.cyan : NC.violet); p = c; } }
    S.cap(prev, H); S.set(5, 4).color(0xe4eef8); S.prism(ngon(x, z, 9, 8), H, 850, { top: ngon(x, z, 0.7, 8) }); this.col.cyl(x, z, 6, H, 850); this.E.bar([x, 850, z], [x, 900, z], 1.2, NC.white); this.beacons.push([x, 902, z]); for (const [R, w, y, h] of [[74, 13, 330, 8], [60, 11, 470, 7], [46, 9, 610, 6]]) this.halo(x, z, R, w, y, h, NC.cyan, 6, 38 * (0.3 + 0.7 * Math.pow(1 - y / H, 1.55))); this.spire = [x, z, H];
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + 0.39; this.trees.push([x + Math.cos(a) * 44 * 0.98, SIDE_Y, z + Math.sin(a) * 44 * 0.98, 1, 2]); }
  }
  portCell(x, z, r, i) {
    const S = this.S; this.helipad(x, z, SIDE_Y - 0.9, 34, NC.cyan); this.E.loop(ngon(x, z, 40, 28), SIDE_Y + 0.1, 0.3, NC.amber, 1); S.set(5, 12).color(0xd8e4f0); S.prism(ngon(x - 38, z - 38, 5, 8), SIDE_Y, 46); this.col.cyl(x - 38, z - 38, 5, 0, 46); S.set(1, 13).color(0xc4e4fa); S.prism(ngon(x - 38, z - 38, 7, 12), 46, 53, { top: ngon(x - 38, z - 38, 9, 12), under: true }); this.E.loop(ngon(x - 38, z - 38, 9, 12), 53, 0.3, NC.cyan); this.col.cyl(x - 38, z - 38, 8, 46, 53); this.beacons.push([x - 38, 60, z - 38]);
    if (i === 2) this.rocket(x, z); else this.portPad = [x, SIDE_Y + 0.3, z];
  }
  rocket(x, z) { const S = this.S; let prev = ngon(x, z, 7, 22), y = 9; S.set(5, 31).color(0xfafcfe); for (const [yy, R] of [[14, 9.5], [40, 10], [62, 8.6], [78, 5.4], [88, 0.3]]) { const Q = ngon(x, z, R, 22); S.set(yy === 40 ? 0 : 5, 31); S.wall(prev, Q, y, yy, { smooth: true }); this.E.loop(ngon(x, z, R + 0.1, 22), yy, 0.35, yy === 40 ? NC.pink : NC.cyan); prev = Q; y = yy; } for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.78, X = x + Math.cos(a) * 11, Z = z + Math.sin(a) * 11; S.set(5, 32).color(0x4a9cf0); S.prism(ngon(X, Z, 2.6, 10), 4, 34, { smooth: true, top: ngon(X, Z, 1, 10) }); S.color(0x9ab0c6); S.prism(ngon(X, Z, 1.6, 10), 1.3, 4, { top: ngon(X, Z, 2.8, 10) }); } this.col.cyl(x, z, 11, 0, 78); S.set(5, 33).color(0xc4d8ec); for (const s of [-1, 1]) { S.prism(rect(x + s * 19, z, 4, 4), 1, 74); this.col.box(x + s * 19, z, 4, 4, 0, 74); for (const h of [24, 46, 66]) S.prism(rect(x + s * 14, z, 9, 1.6), h, h + 1.5, { under: true }); this.E.bar([x + s * 19, 74, z], [x + s * 19, 82, z], 0.4, NC.red, 1); } }
  beachCell(i, x, r) {
    for (let k = -5; k <= 5; k++) { if (Math.abs(x + k * 11) < 22) continue; /* chừa lối ra cầu cảng */ this.trees.push([x + k * 11, SIDE_Y, 866 + (k % 2 ? 0 : -6), r.range(0.95, 1.4), 0]); } for (let k = 0; k < 10; k++) { const X = x + r.range(-55, 55), Z = r.range(882, 948); this.props.push(['umbrella', X, SIDE_Y - Math.max(0, (Z - 900) * 0.029), Z, r() * TAU]); }
    if (i % 3 === 1) { this.S.set(6, i).color(PAL.deco[i % 6]); const Z = 912; this.S.prism(chamfer(x, Z, 5, 5, 0.8), 2.4, 5.6, { under: true }); this.S.set(0).color(0xf6f1ee); this.S.prism(chamfer(x, Z, 7, 7, 1), 5.6, 6, { under: true }); for (const [a, b] of [[-2, -2], [2, 2], [-2, 2], [2, -2]]) this.S.box(x + a, -1, Z + b, 0.4, 3.6, 0.4); this.E.loop(chamfer(x, Z, 7.1, 7.1, 1), 6, 0.14, NC.pink); this.col.box(x, Z, 5, 5, -1, 6); }
    this.B.quad(x, 3.4, 857, 0, -1, 8, 2, signUV.h([1, 14, 15, 26, 27, 5][i % 6]), 0.3); this.S.set(0).color(0xdce8f4); this.S.box(x, SIDE_Y, 857.2, 0.3, 2.4, 0.3);
  }

  // ------------------------------------------------------------------ liên kết & công trình lớn
  skybridges() {
    const br = (ax, az, bx, bz, y) => { const S = this.S, hz = ax === bx, L = hz ? bz - az : bx - ax, x = (ax + bx) / 2, z = (az + bz) / 2, w = 8, P = hz ? rect(x, z, w, L) : rect(x, z, L, w); S.set(1, y).color(0xdcecfa); S.prism(P, y, y + 5.4, { under: true }); const c = NC.cyan; this.E.loop(P, y, 0.3, c); this.E.loop(P, y + 5.4, 0.3, NC.pink); hz ? this.col.box(x, z, w, L, y, y + 5.4) : this.col.box(x, z, L, w, y, y + 5.4); };
    for (const k in this.bridgeable) { const [i, j] = k.split(',').map(Number), a = this.bridgeable[k]; for (const [di, dj] of [[1, 0], [0, 1]]) { const b = this.bridgeable[(i + di) + ',' + (j + dj)]; if (!b) continue; const x = cellCenter(i), z = cellCenter(j); if (di) br(x + a, z, x + PITCH - b, z, 76); else br(x, z + a, x, z + PITCH - b, 84); } }
    // Cầu ống kính ở tầng mây: bắn tia từ giữa đường sang hai bên để tìm đúng mặt tường
    const S = this.S, r = mulberry(777); for (let i = 4; i <= 11; i++) for (let j = 3; j <= 10; j++) for (const [di, dj] of [[1, 0], [0, 1]]) for (const y of [186, 268, 344]) {
      if (r.chance(y > 300 ? 0.15 : 0.3)) continue; const mx = cellCenter(i) + di * 60, mz = cellCenter(j) + dj * 60, off = r.range(-8, 8), ox = mx + dj * off, oz = mz + di * off, A = this.col.ray(ox, y, oz, -di, 0, -dj, 58), B = this.col.ray(ox, y, oz, di, 0, dj, 58); if (!A || !B) continue; const L0 = A.t + 2.5, L1 = B.t + 2.5, x0 = ox - di * L0, z0 = oz - dj * L0, x1 = ox + di * L1, z1 = oz + dj * L1, R = 3.4, n = 12; if (L0 + L1 > 100) continue;
      S.H = 0; S.set(1, i * 7 + j * 3 + y).color(0xf4f9fd); const Lg = L0 + L1, ring = (a) => [Math.cos(a) * R, Math.sin(a) * R], b0 = S.count; for (let q = 0; q <= n; q++) { const [h, v] = ring(q / n * TAU), nx = Math.cos(q / n * TAU), ny = Math.sin(q / n * TAU); S.v(x0 + dj * h, y + v, z0 + di * h, dj * nx, ny, di * nx, 0, q); S.v(x1 + dj * h, y + v, z1 + di * h, dj * nx, ny, di * nx, Lg / 3.3, q); } for (let q = 0; q < n; q++) { const a = b0 + q * 2; dj ? S.quad(a, a + 2, a + 3, a + 1) : S.quad(a, a + 1, a + 3, a + 2); }
      for (let q = 6; q < Lg - 3; q += 9) for (let k = 0; k < 10; k++) { const [h, v] = ring(k / 10 * TAU), [h2, v2] = ring((k + 1) / 10 * TAU), X = x0 + di * q, Z = z0 + dj * q, e = 1.06; this.E.bar([X + dj * h * e, y + v * e, Z + di * h * e], [X + dj * h2 * e, y + v2 * e, Z + di * h2 * e], 0.32, NC.white); } this.E.bar([x0, y - R - 0.1, z0], [x1, y - R - 0.1, z1], 0.4, NC.cyan); this.col.box((x0 + x1) / 2, (z0 + z1) / 2, di ? Lg : 6.8, di ? 6.8 : Lg, y - R, y + R);
    }
  }
  monorail() {
    // vòng tàu đệm từ quanh trung tâm, ray nằm trên dải phân cách
    const x0 = roadPos(4), x1 = roadPos(12), z0 = roadPos(3), z1 = roadPos(13), R = 13, y = 15, pts = []; const arc = (cx, cz, a0) => { for (let k = 0; k <= 8; k++) { const a = a0 + k / 8 * Math.PI / 2; pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); } };
    arc(x1 - R, z0 + R, -Math.PI / 2); arc(x1 - R, z1 - R, 0); arc(x0 + R, z1 - R, Math.PI / 2); arc(x0 + R, z0 + R, Math.PI); const S = this.S; S.set(5, 77).color(0xe4edf6);
    for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = dz / L * 1.3, nz = -dx / L * 1.3; const P = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]; S.set(0).color(0xe4edf6); S.prism(P, y - 1.4, y, { under: true }); for (const s of [1, -1]) this.E.bar([a[0] + nx * s, y - 0.7, a[1] + nz * s], [b[0] + nx * s, y - 0.7, b[1] + nz * s], 0.22, s > 0 ? NC.cyan : NC.pink);
      if (L > 50) { this.col.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(dx) + 2.6, Math.abs(dz) + 2.6, y - 1.4, y); for (let t = 27; t < L - 10; t += 40) { const X = a[0] + dx * t / L, Z = a[1] + dz * t / L; const q = (Math.abs(dx) > 1 ? X : Z) + HALF; if (Math.abs(((q % PITCH) + PITCH) % PITCH - PITCH / 2) > PITCH / 2 - 17) continue; S.color(0xccdae8); S.prism(ngon(X, Z, 0.8, 8), 0, y - 3.4, {}); S.prism(ngon(X, Z, 0.8, 8), y - 3.4, y - 1.4, { top: ngon(X, Z, 1.7, 8) }); this.E.loop(ngon(X, Z, 0.84, 8), 2.4, 0.12, NC.amber); this.col.cyl(X, Z, 0.9, 0, y - 1.4); } } }
    this.rail = { pts, y };
  }
  elevator() {
    // Thang máy vũ trụ ngoài khơi phía tây
    const S = this.S, x = -1650, z = 250; this.elevatorAt = [x, z]; S.set(5, 51).color(0xdce8f4); S.prism(ngon(x, z, 120, 40), -10, 6, { smooth: true }); this.col.cyl(x, z, 120, -10, 6); this.E.loop(ngon(x, z, 120, 40), 6, 0.8, NC.cyan); this.E.loop(ngon(x, z, 86, 40), 6.1, 0.6, NC.pink); let y = 6, prev = ngon(x, z, 62, 30), v = 0; for (const [yy, R] of [[60, 44], [160, 28], [420, 17], [1200, 10], [5200, 6]]) { const Q = ngon(x, z, R, 30); S.set(yy < 500 ? 3 : 5, 51).color(0xeef5fb); v = S.wall(prev, Q, y, yy, { smooth: true, v0: v, uTot: 80, floor: yy > 500 ? 12 : 3.6 }); this.col.cyl(x, z, R + 4, y, Math.min(yy, 900)); prev = Q; y = yy; if (yy < 1300) { const L = ngon(x, z, R + 14, 36); S.set(1, 9).color(0xc4e4fa); S.prism(L, yy - 4, yy + 4, { under: true, smooth: true }); this.E.loop(L, yy + 4, 1.2, NC.cyan); this.E.loop(L, yy - 4, 1.2, NC.violet); this.col.cyl(x, z, R + 14, yy - 4, yy + 4); } }
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3; this.E.bar([x + Math.cos(a) * 11, 400, z + Math.sin(a) * 11], [x + Math.cos(a) * 8, 5200, z + Math.sin(a) * 8], 1.6, [NC.cyan, NC.pink, NC.white][k]); } this.helipad(x + 88, z, 6, 22, NC.amber); this.helipad(x - 60, z + 74, 6, 18, NC.mint);
  }
  islands() {
    // Đảo bay trên vịnh
    const r = (this.r = mulberry(4242)); this.falls = []; for (const [x, y, z, R] of [[-420, 130, 1290, 58], [180, 190, 1480, 74], [640, 115, 1260, 46], [-900, 210, 1500, 62], [1000, 170, 1050, 52], [1330, 120, 300, 60]]) { const S = this.S; S.H = 0; const seed = R * 0.37; for (const [y0, y1, f0, f1, st] of [[-4, 0.9, 0.97, 1, 0], [-15, -5.2, 0.8, 0.95, 1], [-27, -16.5, 0.56, 0.74, 2], [-41, -28.5, 0.3, 0.5, 1], [-70, -43, 0.02, 0.24, 5]]) { S.set(st, seed).color(0xf4f9fd); S.wall(ngon(x, z, R * f0, 40), ngon(x, z, R * f1, 40), y + y0, y + y1, { smooth: true }); S.cap(ngon(x, z, R * f0, 40), y + y0, -1); this.E.loop(ngon(x, z, R * f1 + 0.3, 40), y + y1, 0.55, st ? NC.cyan : NC.white); } S.set(0).color(0xf4f9fd); S.annulus(ngon(x, z, R, 40), ngon(x, z, R * 0.93, 40), y + 0.9, 1); S.set(0).color(0x5a9a4a); S.cap(ngon(x, z, R, 40), y); this.col.cyl(x, z, R, y - 14, y); this.col.cyl(x, z, R * 0.6, y - 40, y - 14);
      for (let k = 0; k < 26; k++) { const a = r() * TAU, q = R * Math.sqrt(r.range(0.12, 0.85)); this.trees.push([x + Math.cos(a) * q, y, z + Math.sin(a) * q, r.range(0.8, 1.6), r.int(0, 2)]); } this.pod(x, y - 2, z, R * 0.26, R * 0.32, r); const a = r() * TAU; this.falls.push([x + Math.cos(a) * R, y, z + Math.sin(a) * R, -a + Math.PI / 2]); this.pads.push([x + R * 0.6, y, z, 8]); }
  }
  pier() {
    // Cầu cảng + vòng quay khổng lồ
    const S = this.S, x = 0, z0 = 868, z1 = 1130; S.set(0).color(0xdce4ec); S.prism(rect(x, (z0 + z1) / 2, 18, z1 - z0), 0.6, 1.3, { under: true }); this.col.box(x, (z0 + z1) / 2, 18, z1 - z0, 0.4, 1.3); S.prism(ngon(x, 1140, 38, 28), 0.5, 1.3, { under: true }); this.col.cyl(x, 1140, 38, 0.3, 1.3); this.E.loop(ngon(x, 1140, 38, 28), 1.4, 0.2, NC.pink); for (const s of [-1, 1]) this.E.bar([x + s * 9, 1.4, z0], [x + s * 9, 1.4, 1106], 0.16, NC.cyan); for (let z = 890; z < 1170; z += 22) for (const s of [-1, 1]) { S.color(0xb8c8d8); S.prism(ngon(x + s * 7, z, 0.6, 7), -12, 0.6); } this.wheelAt = [x, 1.3, 1140];
    for (const [a, b] of [[-26, 1122], [26, 1122], [-24, 1160], [24, 1160]]) { this.S.set(7, a + b).color(0xf4f9fd); const P = ngon(a, b, 4.5, 8); this.S.prism(P, 1.3, 5.4, { cell: 3.4, floor: 4.4 }); this.S.set(0).color(0x6cb8f8); this.S.prism(ngon(a, b, 6, 8), 5.4, 8.6, { top: ngon(a, b, 0.3, 8), under: true }); this.E.loop(ngon(a, b, 6, 8), 5.5, 0.16, NC.amber); this.col.cyl(a, b, 4.5, 1, 7); } this.E.bar([-9, 7, 870], [9, 7, 870], 0.3, NC.pink); this.B.quad(0, 9.2, 870, 0, -1, 16, 4, signUV.h(27), 0.1); this.B.quad(0, 9.2, 870.1, 0, 1, 16, 4, signUV.h(27), 0.1); for (const s of [-1, 1]) S.box(s * 9, 0.3, 870, 0.8, 11, 0.8);
  }
}
