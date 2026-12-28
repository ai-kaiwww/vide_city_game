import * as THREE from 'three';
import { TAU } from '../core/util.js';
import { AK, archMaterial } from '../gfx/arch.js';
import { vehicleMaterial, vehicleGlass } from '../entities/vehicleSkin.js';
import { Q, weld, at, rbox, cyl, torus, tube, rod, glow, CY, box } from '../entities/vehicleParts.js';

// ---------------------------------------------------------------- hình khối cho công trình lớn
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
/** Tạo hình rồi xoay từng tam giác cho mặt ngoài cùng hướng pháp tuyến. */
export function geo(P, N, U, I) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else { g.computeVertexNormals(); return g; }
  const p = g.attributes.position, n = g.attributes.normal, x = g.index.array; for (let i = 0; i < x.length; i += 3) { _a.fromBufferAttribute(p, x[i]); _b.fromBufferAttribute(p, x[i + 1]).sub(_a); _c.fromBufferAttribute(p, x[i + 2]).sub(_a); _b.cross(_c); _n.fromBufferAttribute(n, x[i]).add(_a.fromBufferAttribute(n, x[i + 1])).add(_a.fromBufferAttribute(n, x[i + 2])); if (_b.dot(_n) < 0) { const t = x[i + 1]; x[i + 1] = x[i + 2]; x[i + 2] = t; } } return g;
}
const seg = (n, lo = 0.4) => Math.max(8, Math.round(n * (Q.k < 0.7 ? lo : 1)));
/** Khối tròn xoay quanh trục y; hồ sơ [r, y] đi từ dưới lên. u = 0..1 theo vòng, v = mét dọc theo hồ sơ. */
export function rev(prof, n = 48, a0 = 0, a1 = TAU) {
  n = seg(n); const P = [], N = [], U = [], I = [], m = prof.length, nr = []; for (let i = 0; i < m - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; nr.push([dy / l, -dr / l, l]); }
  let v = 0; for (let i = 0; i < m - 1; i++) { const c = nr[i], join = (q) => (q && q[0] * c[0] + q[1] * c[1] > 0.82 ? [q[0] + c[0], q[1] + c[1]] : c), e = [join(nr[i - 1]), join(nr[i + 1])], b = P.length / 3; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, ca = Math.cos(a), sa = Math.sin(a); for (const j of [0, 1]) { const [r, y] = prof[i + j], q = e[j], l = Math.hypot(q[0], q[1]) || 1; P.push(ca * r, y, sa * r); N.push(ca * q[0] / l, q[1] / l, sa * q[0] / l); U.push(k / n, v + j * c[2]); } if (k < n) { const o = b + k * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } v += c[2]; } return geo(P, N, U, I);
}
export const band = (r, y0, y1, n = 96) => rev([[r, y0], [r, y1]], n);
/** Mặt tròn nằm ngang, uv = toạ độ mét. */
export function disk(R, n = 48, m = 1, up = 1) { n = seg(n); const P = [0, 0, 0], N = [0, up, 0], U = [0, 0], I = []; for (let q = 1; q <= m; q++) for (let k = 0; k < n; k++) { const a = k / n * TAU, r = R * q / m; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); N.push(0, up, 0); U.push(Math.cos(a) * r, Math.sin(a) * r); const i = 1 + (q - 1) * n + k, j = 1 + (q - 1) * n + (k + 1) % n; q === 1 ? I.push(0, i, j) : I.push(i - n, i, j, i - n, j, j - n); } return geo(P, N, U, I); }
/** Vành khăn đứng trong mặt phẳng xy (quay mặt về z = s). */
export function face(r0, r1, n, s = 1) { n = seg(n); const P = [], N = [], U = [], I = []; for (let k = 0; k <= n; k++) { const a = k / n * TAU; for (const [j, r] of [[0, r0], [1, r1]]) { P.push(Math.cos(a) * r, Math.sin(a) * r, 0); N.push(0, 0, s); U.push(k / n, j); } if (k < n) { const o = k * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } return geo(P, N, U, I); }
/** Khối đùn từ đa giác lồi P (xz): thành + nóc + đáy, mỗi phần một chất liệu. */
export function block(P, y0, y1, wall, top, under, smooth = false) {
  const n = P.length, out = []; let cx = 0, cz = 0, L = 0; for (const p of P) { cx += p[0] / n; cz += p[1] / n; } const len = P.map((p, k) => { const q = P[(k + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }); for (const l of len) L += l;
  if (wall) { const nn = P.map((p, k) => { const q = P[(k + 1) % n]; let x = q[1] - p[1], z = -(q[0] - p[0]); if (x * ((p[0] + q[0]) / 2 - cx) + z * ((p[1] + q[1]) / 2 - cz) < 0) { x = -x; z = -z; } const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }), V = [], N = [], U = [], I = []; let s = 0; for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n], c = nn[k], mix = (q) => { if (!smooth || q[0] * c[0] + q[1] * c[1] < 0.6) return c; const x = q[0] + c[0], z = q[1] + c[1], l = Math.hypot(x, z); return [x / l, z / l]; }, na = mix(nn[(k + n - 1) % n]), nb = mix(nn[(k + 1) % n]), o = V.length / 3; for (const [p, q, u] of [[a, na, s / L], [b, nb, (s + len[k]) / L]]) for (const y of [y0, y1]) { V.push(p[0], y, p[1]); N.push(q[0], 0, q[1]); U.push(u, y - y0); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); s += len[k]; } out.push({ geo: geo(V, N, U, I), ...wall }); }
  for (const [m, y, u] of [[top, y1, 1], [under, y0, -1]]) if (m) { const V = [cx, y, cz], N = [0, u, 0], U = [cx, cz], I = []; P.forEach((p, k) => { V.push(p[0], y, p[1]); N.push(0, u, 0); U.push(p[0], p[1]); I.push(0, 1 + k, 1 + (k + 1) % n); }); out.push({ geo: geo(V, N, U, I), ...m }); } return out;
}
/** Tường cong từ góc a0 tới a1. */
export function arcWall(r0, r1, y0, y1, a0, a1, n, mat) { n = seg(n); const V = [], N = [], U = [], I = []; const add = (f, nf) => { const o = V.length / 3; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; for (const j of [0, 1]) { const [r, y] = f(j); V.push(Math.cos(a) * r, y, Math.sin(a) * r); const q = nf(a); N.push(...q); U.push(k / n, j ? y1 - y0 : 0); } if (k < n) { const i = o + k * 2; I.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); } } }; add((j) => [r1, j ? y1 : y0], (a) => [Math.cos(a), 0, Math.sin(a)]); add((j) => [r0, j ? y1 : y0], (a) => [-Math.cos(a), 0, -Math.sin(a)]); add((j) => [j ? r1 : r0, y1], () => [0, 1, 0]); add((j) => [j ? r1 : r0, y0], () => [0, -1, 0]); for (const [a, s] of [[a0, -1], [a1, 1]]) { const o = V.length / 3, ca = Math.cos(a), sa = Math.sin(a); for (const [r, y] of [[r0, y0], [r0, y1], [r1, y0], [r1, y1]]) { V.push(ca * r, y, sa * r); N.push(-sa * s, 0, ca * s); U.push(0, 0); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } return { geo: geo(V, N, U, I), ...mat }; }
/** Dầm vuông thon dần từ a tới b; u = 0..1 quanh thân, v = mét dọc thân. */
export function beam(a, b, w0, d0, w1 = w0, d1 = d0, mat = CER, side = [0, 0, 1]) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(); D.normalize(); const X = new THREE.Vector3(...side).cross(D).normalize(), Z = D.clone().cross(X), V = [], N = [], U = [], I = []; const c = 0.24, ring = [[1, -1 + c], [1, 1 - c], [1 - c, 1], [-1 + c, 1], [-1, 1 - c], [-1, -1 + c], [-1 + c, -1], [1 - c, -1]]; for (let k = 0; k < 8; k++) { const p = ring[k], q = ring[(k + 1) % 8], nx = p[0] + q[0], nz = p[1] + q[1], l = Math.hypot(nx, nz), o = V.length / 3; for (const [e, u] of [[p, k / 8], [q, (k + 1) / 8]]) for (const [t, w, d] of [[0, w0, d0], [L, w1, d1]]) { const v = A.clone().addScaledVector(D, t).addScaledVector(X, e[0] * w / 2).addScaledVector(Z, e[1] * d / 2); V.push(v.x, v.y, v.z); N.push(X.x * nx / l + Z.x * nz / l, X.y * nx / l + Z.y * nz / l, X.z * nx / l + Z.z * nz / l); U.push(u, t); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } return { geo: geo(V, N, U, I), ...mat }; }
/** Dải đèn hai mặt đi từ a tới b, bề rộng theo hướng w; u chạy dọc theo chiều dài (mét). */
export function ribbon(a, b, w, mat) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A), L = D.length(), W = new THREE.Vector3(...w), nn = D.cross(W).normalize(), V = [], N = [], U = [], I = []; for (const s of [1, -1]) { const o = V.length / 3; for (const [p, u] of [[A, 0], [B, L]]) for (const j of [0, 1]) { V.push(p.x + W.x * (j - 0.5) + nn.x * s * 0.01, p.y + W.y * (j - 0.5) + nn.y * s * 0.01, p.z + W.z * (j - 0.5) + nn.z * s * 0.01); N.push(nn.x * s, nn.y * s, nn.z * s); U.push(u, j); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } return { geo: geo(V, N, U, I), ...mat }; }
/** Dời cả cụm chi tiết. */
export const put = (parts, M) => parts.flat(Infinity).filter(Boolean).map((p) => ({ ...p, m: p.m ? M.clone().multiply(p.m) : M }));
/** Đánh dấu cụm chi tiết dùng chất liệu xe (chữ, plasma, tổ ong, carbon). */
export const veh = (...parts) => parts.flat(Infinity).filter(Boolean).map((p) => ({ ...p, V: 1 }));
export const glass = (g, uv, o = {}) => ({ geo: g, T: 1, color: 0xffffff, metal: 0, rough: 0.05, skin: 3, uv, det: 1, ...o });

// ---------------------------------------------------------------- chất liệu
export const CER = { color: 0xf0f5fb, metal: 0.05, rough: 0.34 }, GOLD = { color: 0xe8b85a, metal: 0.9, rough: 0.28 }, DARK = { color: 0x2a3444, metal: 0.55, rough: 0.42 }, CONC = { color: 0xc4ccd6, metal: 0, rough: 0.8 };
export const plate = (u = 1, v = 0.4, color = 0xf0f5fb, det = 0) => ({ color, metal: 0.05, rough: 0.36, skin: AK.plate, uv: [u, v], det }), win = (u = 1, v = 1, det = 0) => ({ color: 0xffffff, metal: 0, rough: 0.1, skin: AK.window, uv: [u, v], det }), rock = { color: 0xffffff, metal: 0, rough: 0.9, skin: AK.rock }, wood = (u = 4, v = 1, det = 0) => ({ color: 0xffffff, metal: 0, rough: 0.6, skin: AK.deck, uv: [u, v], det }), tiles = (u, v, color = 0x20242c) => ({ color, metal: 0.1, rough: 0.6, skin: AK.tile, uv: [u, v] }), chase = (u, v = 1, color = CY, k = 2.2, det = 1) => ({ color, glow: k, metal: 0, rough: 0.3, skin: AK.chase, uv: [u, v], det }), solar = (u, v) => ({ color: 0xffffff, metal: 0.3, rough: 0.1, skin: AK.solar, uv: [u, v] }), steel = (u = 0.5, v = 0.5, color = 0x9aa8ba) => ({ color, metal: 0.85, rough: 0.34, skin: AK.metal, uv: [u, v] }), pave = (det = 0, color = 0xc8d0da) => ({ color, metal: 0, rough: 0.8, skin: AK.pave, det }), WATER = { color: 0xffffff, metal: 0, rough: 0.05, skin: AK.water };

/** Dàn khung thép tháp vuông: 4 cột, thanh ngang, giằng chéo. */
export function lattice(w, d, y0, y1, step, r = 0.16, mat = CER) {
  const L = [], X = w / 2, Z = d / 2, C = [[X, Z], [-X, Z], [-X, -Z], [X, -Z]], hi = Q.k >= 0.7; for (const [x, z] of C) L.push({ geo: rbox(r * 3.2, y1 - y0, r * 3.2, r), m: at(x, (y0 + y1) / 2, z), ...mat }); const n = Math.round((y1 - y0) / step), s = (y1 - y0) / n; for (let k = 0; k <= n; k++) { const y = y0 + k * s; for (let e = 0; e < 4; e++) { const [ax, az] = C[e], [bx, bz] = C[(e + 1) % 4]; if (hi || k % 2 === 0) L.push(rod([ax, y, az], [bx, y, bz], r, mat, 6)); if (k < n) { L.push(rod([ax, y, az], [bx, y + s, bz], r * 0.75, mat, 5)); if (hi) L.push(rod([bx, y, bz], [ax, y + s, az], r * 0.75, mat, 5)); } } } return L;
}
/** Lan can kính có tay vịn theo đường gấp khúc. */
export function railing(pts, h = 1.05, closed = false) { const L = [], n = closed ? pts.length : pts.length - 1; for (let k = 0; k < n; k++) { const [ax, ay, az] = pts[k], [bx, by, bz] = pts[(k + 1) % pts.length]; L.push(rod([ax, ay + h, az], [bx, by + h, bz], 0.045, CER, 6)); if (Q.k < 0.7) continue; L.push(rod([ax, ay, az], [ax, ay + h, az], 0.035, CER, 6)); const l = Math.hypot(bx - ax, by - ay, bz - az), V = [], N = [], U = [], I = [], nx = (bz - az) / l, nz = -(bx - ax) / l; for (const s of [1, -1]) { const o = V.length / 3; for (const [x, y, z, u] of [[ax, ay, az, 0.5], [bx, by, bz, 0.5]]) for (const j of [0.08, h - 0.06]) { V.push(x, y + j, z); N.push(nx * s, 0, nz * s); U.push(u, 0.5); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } L.push(glass(geo(V, N, U, I), [1, 1])); } return L; }
/** Hoa nón đèn nhỏ dọc lối đi. */
export const bollard = (x, z, y = 0, h = 0.85) => [{ geo: cyl(0.07, 0.10, h, 10), m: at(x, y + h / 2, z), ...CER }, { geo: cyl(0.12, 0.10, 0.10, 10), m: at(x, y + h + 0.03, z), ...CER }, { geo: cyl(0.085, 0.085, 0.12, 10), m: at(x, y + h - 0.09, z), ...glow(0xbfeaff, 2.2) }];

/** Dựng nhóm: chi tiết chia ba lưới theo chất liệu (công trình, chữ & máy móc, kính trong). */
export function assemble(parts, o = {}) {
  const f = parts.flat(Infinity).filter(Boolean), g = new THREE.Group(), add = (l, m, cast, refl) => { if (!l.length) return null; const q = new THREE.Mesh(weld(l), m); q.castShadow = cast && o.cast !== false; q.receiveShadow = cast; if (refl) q.layers.enable(1); if (m === vehicleGlass()) q.renderOrder = 6; g.add(q); return q; };
  g.arch = add(f.filter((p) => !p.V && !p.T), archMaterial(), true, true); g.veh = add(f.filter((p) => p.V && !p.T), vehicleMaterial(), true, o.refl !== false); g.glass = add(f.filter((p) => p.T), vehicleGlass(), false, false); return g;
}
const _up = new THREE.Vector3(0, 1, 0);
/** Một công trình với hai mức chi tiết (khoảng cách đổi mức tính từ mặt ngoài khối cầu bao); mức thấp dựng lại bằng chính hàm đó với Q.k nhỏ. */
export class Model {
  constructor(make, dist = 260, o = {}) { const k = Q.k; Q.k = 1; this.hi = assemble(make(), o); Q.k = 0.3; this.lo = assemble(make(), { ...o, cast: o.castLo ?? false }); Q.k = k; this.dist = dist; this.list = []; }
  /** Đặt một bản sao vào cảnh. */
  place(scene, x, y, z, ry = 0, s = 1) { const g = new THREE.Group(), hi = this.hi.clone(), lo = this.lo.clone(); g.add(hi, lo); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); scene.add(g); const b = this.hi.arch.geometry.boundingSphere, q = { g, hi, lo, d: this.dist * s, c: b.center.clone().multiplyScalar(s).applyAxisAngle(_up, ry).add(g.position), r: b.radius * s }; hi.visible = false; this.list.push(q); return q; }
  update(cam, zoom = 1) { for (const q of this.list) { const near = Math.max(q.c.distanceTo(cam) - q.r, 0) * zoom < q.d * (q.hi.visible ? 1.06 : 1); if (q.hi.visible !== near) { q.hi.visible = near; q.lo.visible = !near; } } }
}
export { box, torus, tube };
