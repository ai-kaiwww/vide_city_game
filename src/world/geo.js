import * as THREE from 'three';

/** Bộ dựng hình học gộp: mảng tự giãn, xuất ra 1 BufferGeometry cho cả cụm nhà. */
class Arr {
  constructor(T, n) { this.a = new T(n); this.n = 0; }
  push(...v) { if (this.n + v.length > this.a.length) { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; } for (let i = 0; i < v.length; i++) this.a[this.n++] = v[i]; }
  out() { return this.a.slice(0, this.n); }
}
export class SolidBuilder {
  constructor() { this.p = new Arr(Float32Array, 12288); this.nn = new Arr(Int8Array, 16384); this.f = new Arr(Float32Array, 16384); this.c = new Arr(Uint8Array, 16384); this.i = new Arr(Uint32Array, 16384); this.count = 0; this.col = [200, 200, 200]; this.seed = 0; this.style = 0; this.H = 0; }
  /** màu tuyến tính 0..1 */
  color(hex) { const c = _c.setHex(hex); this.col = [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]; return this; }
  set(style, seed) { this.style = style; if (seed !== undefined) this.seed = seed; return this; }
  v(x, y, z, nx, ny, nz, u = 0, w = 0) { this.p.push(x, y, z); this.nn.push(nx * 127, ny * 127, nz * 127, 0); this.f.push(u, w, this.seed, this.style + Math.min(0.98, this.H / 1024)); this.c.push(this.col[0], this.col[1], this.col[2], 255); return this.count++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Thân lăng trụ từ đa giác đáy → đa giác đỉnh. Cửa sổ tính theo số ô nguyên trên mỗi cạnh. */
  wall(P0, P1, y0, y1, { smooth = false, cell = 3.3, floor = 3.6, v0 = 0, uTot = 0, close = true } = {}) {
    const n = P0.length, vH = (y1 - y0) / floor; let s = 0; const per = [];
    if (smooth) { let L = 0; for (let k = 0; k < n; k++) L += dist(P0[k], P0[(k + 1) % n]); const cells = uTot || Math.max(1, Math.round(L / cell)); for (let k = 0; k <= n; k++) { per.push((s / L) * cells); s += dist(P0[k % n], P0[(k + 1) % n]); } }
    for (let k = 0; k < (close ? n : n - 1); k++) {
      const a = P0[k], b = P0[(k + 1) % n], a1 = P1[k], b1 = P1[(k + 1) % n];
      let ex = b[0] - a[0], ez = b[1] - a[1]; const L = Math.hypot(ex, ez); if (L < 1e-3) continue; ex /= L; ez /= L;
      let na, nb; const slope = ((Math.hypot(a[0], a[1]) - Math.hypot(a1[0], a1[1])) / Math.max(y1 - y0, 0.01)) * 0; // giữ pháp tuyến ngang để cửa sổ đều
      if (smooth) { const pr = P0[(k + n - 1) % n], nx = P0[(k + 2) % n]; na = norm2(b[1] - pr[1], -(b[0] - pr[0])); nb = norm2(nx[1] - a[1], -(nx[0] - a[0])); } else na = nb = [ez, -ex];
      const cells = Math.max(1, Math.round(L / cell)); const ua = smooth ? -per[k] : cells, ub = smooth ? -per[k + 1] : 0;
      const i0 = this.v(b[0], y0, b[1], nb[0], slope, nb[1], ub, v0), i1 = this.v(a[0], y0, a[1], na[0], slope, na[1], ua, v0), i2 = this.v(a1[0], y1, a1[1], na[0], slope, na[1], ua, v0 + vH), i3 = this.v(b1[0], y1, b1[1], nb[0], slope, nb[1], ub, v0 + vH);
      this.quad(i0, i1, i2, i3);
    }
    return v0 + vH;
  }
  cap(P, y, up = 1) {
    let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
    const st = this.style, R = Math.hypot(P[0][0] - cx, P[0][1] - cz); this.style = up > 0 && st > 0 ? 8 : 0;
    if (this.style && R > 6) { // gờ mái nổi quanh mép
      const k = 1 - 1.1 / R, q = scale2(P, cx, cz, k), n = P.length, h = 1.1; this.style = 0; this.wall(P, P, y, y + h); this.wall([...q].reverse(), [...q].reverse(), y, y + h);
      const b = this.count; for (let i = 0; i < n; i++) { this.v(P[i][0], y + h, P[i][1], 0, 1, 0); this.v(q[i][0], y + h, q[i][1], 0, 1, 0); } for (let i = 0; i < n; i++) { const a = b + i * 2, c = b + ((i + 1) % n) * 2; this.quad(a, a + 1, c + 1, c); } this.style = 8;
    } const c = this.v(cx, y, cz, 0, up, 0); const k0 = this.count; for (const p of P) this.v(p[0], y, p[1], 0, up, 0);
    for (let k = 0; k < P.length; k++) { const a = k0 + k, b = k0 + ((k + 1) % P.length); up > 0 ? this.i.push(c, b, a) : this.i.push(c, a, b); } this.style = st;
  }
  /** Mặt vành khăn nằm ngang giữa đa giác ngoài P và trong Q (cùng số đỉnh). */
  annulus(P, Q, y, up = 1, style = 0) { const st = this.style; this.style = style; const b = this.count, n = P.length; for (let i = 0; i < n; i++) { this.v(P[i][0], y, P[i][1], 0, up, 0); this.v(Q[i][0], y, Q[i][1], 0, up, 0); } for (let i = 0; i < n; i++) { const a = b + i * 2, c = b + ((i + 1) % n) * 2; up > 0 ? this.quad(a, a + 1, c + 1, c) : this.quad(a, c, c + 1, a + 1); } this.style = st; }
  prism(P, y0, y1, o = {}) { const T = o.top || P; const v = this.wall(P, T, y0, y1, o); if (o.cap !== false) this.cap(T, y1); if (o.under) this.cap(P, y0, -1); return v; }
  box(x, y, z, w, h, d, o = {}) { return this.prism(rect(x, z, w, d), y, y + h, o); }
  geometry() {
    const g = new THREE.BufferGeometry(); if (!this.count) return null;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.out(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn.out(), 4, true)); g.setAttribute('aFac', new THREE.BufferAttribute(this.f.out(), 4)); g.setAttribute('color', new THREE.BufferAttribute(this.c.out(), 4, true)); g.setIndex(new THREE.BufferAttribute(this.i.out(), 1)); g.computeBoundingSphere(); return g;
  }
}
export class NeonBuilder {
  constructor() { this.p = new Arr(Float32Array, 6144); this.c = new Arr(Float32Array, 8192); this.i = new Arr(Uint32Array, 8192); this.count = 0; }
  bar(a, b, t, hex, mode = 0) {
    const c = _c.setHex(hex), r = c.r, g = c.g, bl = c.b; _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); _s.set(0, 1, 0); if (Math.abs(_d.y) > 0.9) _s.set(1, 0, 0); _s.cross(_d).normalize().multiplyScalar(t / 2); _u.crossVectors(_d, _s).normalize().multiplyScalar(t / 2);
    const o = this.count; for (const q of [a, b]) for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { this.p.push(q[0] + _s.x * i + _u.x * j, q[1] + _s.y * i + _u.y * j, q[2] + _s.z * i + _u.z * j); this.c.push(r, g, bl, mode); }
    this.count += 8; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; this.i.push(o + k, o + n, o + 4 + n, o + k, o + 4 + n, o + 4 + k); } this.i.push(o, o + 2, o + 1, o, o + 3, o + 2, o + 4, o + 5, o + 6, o + 4, o + 6, o + 7);
  }
  loop(P, y, t, hex, mode) { for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; this.bar([a[0], y, a[1]], [b[0], y, b[1]], t, hex, mode); } }
  geometry() { if (!this.count) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p.out(), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.c.out(), 4)); g.setIndex(new THREE.BufferAttribute(this.i.out(), 1)); g.computeBoundingSphere(); return g; }
}
export class SignBuilder {
  constructor() { this.p = []; this.u = []; this.s = []; this.i = []; this.n = 0; }
  /** Biển phẳng tâm (x,y,z), quay mặt theo pháp tuyến ngang (nx,nz). */
  quad(x, y, z, nx, nz, w, h, uv, seed = 0) {
    const tx = nz, tz = -nx; const a = this.n; const X = [[-1, -1, uv[0], uv[1]], [1, -1, uv[2], uv[1]], [1, 1, uv[2], uv[3]], [-1, 1, uv[0], uv[3]]];
    for (const [i, j, u, v] of X) { this.p.push(x + tx * i * w / 2, y + j * h / 2, z + tz * i * w / 2); this.u.push(u, v); this.s.push(seed); } this.i.push(a, a + 1, a + 2, a, a + 2, a + 3); this.n += 4;
  }
  geometry() { if (!this.n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const _c = new THREE.Color(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3();
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); const norm2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
export const rect = (x, z, w, d) => [[x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
export const chamfer = (x, z, w, d, c) => [[x + w / 2 - c, z - d / 2], [x + w / 2, z - d / 2 + c], [x + w / 2, z + d / 2 - c], [x + w / 2 - c, z + d / 2], [x - w / 2 + c, z + d / 2], [x - w / 2, z + d / 2 - c], [x - w / 2, z - d / 2 + c], [x - w / 2 + c, z - d / 2]];
export const ngon = (x, z, r, n, rot = 0) => Array.from({ length: n }, (_, k) => { const a = rot + (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
export const rot2 = (P, x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return P.map(([px, pz]) => [x + (px - x) * c - (pz - z) * s, z + (px - x) * s + (pz - z) * c]); };
export const scale2 = (P, x, z, k, kz = k) => P.map(([px, pz]) => [x + (px - x) * k, z + (pz - z) * kz]);
export const roundRect = (x, z, w, d, r, seg = 4) => { const o = []; for (const [sx, sz, a0] of [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]]) for (let k = 0; k <= seg; k++) { const a = a0 + (k / seg) * Math.PI / 2; o.push([x + sx * (w / 2 - r) + Math.cos(a) * r, z + sz * (d / 2 - r) + Math.sin(a) * r]); } return o; };

/** Gộp nhiều BufferGeometry (đã áp ma trận) kèm màu đỉnh + thuộc tính vật liệu cho props/xe. */
export function mergeParts(parts) {
  let nv = 0, ni = 0; const gs = parts.map((p) => { let g = p.geo; if (!g.index) { g = g.clone(); g.setIndex([...Array(g.attributes.position.count).keys()]); } nv += g.attributes.position.count; ni += g.index.count; return g; });
  const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 4), I = new Uint32Array(ni); let vo = 0, io = 0; const c = new THREE.Color(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), id = new THREE.Matrix4();
  parts.forEach((pt, k) => {
    const g = gs[k], m = pt.m || id, pos = g.attributes.position, nor = g.attributes.normal; nm.getNormalMatrix(m); c.set(pt.color ?? 0xffffff); const flip = m.determinant() < 0;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); v.toArray(P, (vo + i) * 3); v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); v.toArray(Nn, (vo + i) * 3); c.toArray(C, (vo + i) * 3); M.set([pt.paint || 0, pt.glow || 0, pt.metal ?? 0.3, pt.rough ?? 0.5], (vo + i) * 4); }
    for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), d = g.index.getX(i + 2); I[io + i] = vo + a; I[io + i + 1] = vo + (flip ? d : b); I[io + i + 2] = vo + (flip ? b : d); }
    vo += pos.count; io += g.index.count;
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export const M4 = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
