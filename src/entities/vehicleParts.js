import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M4 } from '../world/geo.js';
import { SKIN, wordAspect } from './vehicleSkin.js';

// ---------------------------------------------------------------- chất liệu
const S = SKIN;
export const paint = (livery = 0) => ({ color: 0xffffff, paint: 1, metal: 0.45, rough: 0.36, skin: S.paint, det: livery });
export const tone = (color, livery = 0) => ({ color, metal: 0.4, rough: 0.34, skin: S.paint, det: livery });
export const CARBON = { color: 0x191c24, metal: 0.35, rough: 0.34, skin: S.carbon }, METAL = { color: 0xa9b4c6, metal: 0.95, rough: 0.26, skin: S.brushed }, STEEL = { color: 0x4a5262, metal: 0.92, rough: 0.34, skin: S.brushed }, RUBBER = { color: 0x0c0e13, metal: 0.1, rough: 0.72 }, BLACK = { color: 0x04050a, metal: 0.2, rough: 0.85 }, GLASS = { color: 0x0a1420, metal: 0, rough: 0.05, skin: S.glass };
export const SEAT = { color: 0x232836, metal: 0, rough: 0.85, skin: S.fabric }, TRIM = { color: 0xd6e6f6, metal: 0, rough: 0.7, skin: S.fabric };
export const hex = (n = 12, color = 0x232833) => ({ color, metal: 0.8, rough: 0.4, skin: S.hex, uv: [n, n] }), slat = (n = 7, color = 0x20242e, m = 1) => ({ color, metal: 0.75, rough: 0.42, skin: S.slat, uv: [m, n] });
export const glow = (color, k = 2) => ({ color, glow: k, metal: 0, rough: 0.6 }), led = (color, k = 3, n = 4, m = 1) => ({ color, glow: k, metal: 0, rough: 0.3, skin: S.led, uv: [n, m] }), plasma = (color, k = 2, n = 5) => ({ color, glow: k, metal: 0, rough: 0.6, skin: S.plasma, det: n });
export const CY = 0x2ad8ff, WH = 0xe8f6ff, RD = 0xff2438, AM = 0xffa030;

// ---------------------------------------------------------------- khối cơ bản
/** Chất lượng đang dựng: 1 = cận cảnh, 0.45 = tầm trung. */
export const Q = { k: 1 };
const memo = {}, G = (key, f) => (memo[key] ??= f());
export const box = new THREE.BoxGeometry(1, 1, 1);
/** Hộp vát cạnh – bắt sáng ở mép, nhìn như đồ thật chứ không phải khối vuông. */
export const rbox = (w, h, d, r = Math.min(w, h, d) * 0.28) => (Q.k < 0.7 ? G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)) : G(`r${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r)));
export const cyl = (a, b, h, n = 20) => { n = Math.max(8, Math.round(n * Math.sqrt(Q.k))); return G(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n)); };
export const torus = (R, r, n = 32, m = 8) => { n = Math.max(12, Math.round(n * Math.sqrt(Q.k))); m = Q.k < 0.7 ? 4 : m; return G(`t${R},${r},${n},${m}`, () => new THREE.TorusGeometry(R, r, m, n)); };
export const lathe = (pts, n = 24) => { n = Math.max(10, Math.round(n * Math.sqrt(Q.k))); return G(`l${pts.flat()},${n}`, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n)); };
/** Đĩa có toạ độ cực (u = góc, v = bán kính) cho plasma và tua-bin. */
export const disc = (n = 28) => { n = Math.max(12, Math.round(n * Math.sqrt(Q.k))); return G('d' + n, () => { const P = [], U = [], N = [], I = []; for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2; for (const r of [0, 1]) { P.push(Math.cos(a) * r, 0, Math.sin(a) * r); U.push(k / n, r); N.push(0, 1, 0); } if (k < n) { const i = k * 2; I.push(i, i + 3, i + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }); };
const HALF_PI = Math.PI / 2;
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M4(x, y, z, s, s, s, rx, ry, rz);
export const sym = (f) => [f(1), f(-1)].flat();
/** Thanh nối hai điểm. */
export function rod(a, b, r, mat = STEEL, n = 10) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(); return { geo: cyl(1, 1, 1, n), m: new THREE.Matrix4().compose(A.clone().addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(r, L, r)), ...mat }; }

/** Nội suy đơn điệu qua các mặt cắt để thân xe cong mượt mà không phình ngoài ý. */
function pchip(X, Y) { const n = X.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]); return (x) => { let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = Math.min(1, Math.max(0, (x - X[i]) / h)), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1]; }; }
/** Đổi vị trí → số thứ tự mối ghép: đúng số nguyên tại mỗi mối. */
const seamU = (S0, a, b) => (x) => { if (!S0.length) return 0.5; if (x < S0[0]) return 1 - 0.5 * Math.min(1, (S0[0] - x) / Math.max(1e-6, S0[0] - a)); for (let i = 0; i < S0.length - 1; i++) if (x < S0[i + 1]) return i + 1 + (x - S0[i]) / (S0[i + 1] - S0[i]); return S0.length + 0.5 * Math.min(1, (x - S0.at(-1)) / Math.max(1e-6, b - S0.at(-1))); };

/**
 * Vỏ cong dọc trục z. secs = [z, nửa rộng, đáy, đỉnh, độ vuông, lệch x].
 * seams: các z có mối ghép ngang; rails: các góc (0..1, 0 = hông phải, .25 = nóc) có mối ghép dọc; mod(p,f,z): nắn thêm gân, hốc.
 */
export function hull(secs, o = {}) {
  const k = Q.k, seg = Math.max(8, Math.round((o.seg ?? 36) * (k < 0.7 ? 0.42 : 1))), rows = Math.max(secs.length, Math.round((o.rows ?? 30) * (k < 0.7 ? 0.34 : 1))), a = secs[0][0], b = secs.at(-1)[0], X = secs.map((s) => s[0]), f = [1, 2, 3, 4, 5].map((i) => pchip(X, secs.map((s) => s[i] ?? (i === 4 ? 2.6 : 0))));
  const det = k >= 0.7, seams = det ? o.seams ?? [] : [], rails = det ? o.rails ?? [] : []; const uniq = (l) => [...new Set(l.map((v) => +v.toFixed(5)))].sort((p, q) => p - q);
  const Z = uniq([...Array.from({ length: rows }, (_, i) => a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * i / (rows - 1))) * 0.5 + (b - a) * i / (rows - 1) * 0.5), ...seams]), F = uniq([...Array.from({ length: seg + 1 }, (_, i) => i / seg), ...rails]), fu = seamU(seams, a, b);
  const fv = (x) => { const n = rails.length; if (!n) return 0.5; if (x < rails[0]) return 1 - (rails[0] - x) / (rails[0] + 1 - rails[n - 1]); for (let i = 0; i < n - 1; i++) if (x < rails[i + 1]) return i + 1 + (x - rails[i]) / (rails[i + 1] - rails[i]); return n + (x - rails[n - 1]) / (rails[0] + 1 - rails[n - 1]); };
  const P = [], U = [], I = [], R = F.length, p = [0, 0, 0]; for (const z of Z) { const w = f[0](z), y0 = f[1](z), y1 = f[2](z), e = f[3](z), sh = f[4](z), cy = (y0 + y1) / 2, h = (y1 - y0) / 2, q = 2 / e; for (const t of F) { const g = t * Math.PI * 2, c = Math.cos(g), s = Math.sin(g); p[0] = Math.sign(c) * Math.abs(c) ** q * w + sh; p[1] = cy + Math.sign(s) * Math.abs(s) ** q * h; p[2] = z; o.mod?.(p, t, z, w, sh); P.push(...p); U.push(fu(z), fv(t)); } }
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < R - 1; j++) { const A = i * R + j, B = A + 1, C = A + R, D = C + 1; I.push(A, B, D, A, D, C); }
  const g = new THREE.BufferGeometry(); if (o.caps !== false) for (const [i, s] of [[0, 1], [Z.length - 1, 0]]) { const c = P.length / 3; let mx = 0, my = 0; for (let j = 0; j < R; j++) { const q = (i * R + j) * 3; mx += P[q]; my += P[q + 1]; } P.push(mx / R, my / R, P[i * R * 3 + 2]); U.push(0.5, 0.5); for (let j = 0; j < R; j++) { const q = (i * R + j) * 3; P.push(P[q], P[q + 1], P[q + 2]); U.push(0.5, 0.5); } for (let j = 0; j < R - 1; j++) s ? I.push(c, c + j + 2, c + j + 1) : I.push(c, c + j + 1, c + j + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < Z.length; i++) { const A = i * R, B = A + R - 1, x = N.getX(A) + N.getX(B), y = N.getY(A) + N.getY(B), z = N.getZ(A) + N.getZ(B), l = Math.hypot(x, y, z) || 1; N.setXYZ(A, x / l, y / l, z / l); N.setXYZ(B, x / l, y / l, z / l); } return g;
}
/** Hông xe nở quanh cụm nâng và khoét vòm phía dưới. L = [[z, độ nở, bán kính vòm]…] */
export const haunch = (L, w0, yc) => (p, t, z) => { for (const [zw, amp, r] of L) { const k = Math.exp(-(((z - zw) / (r * 1.25)) ** 2)), a = Math.abs(p[0]) / w0; if (p[1] > yc) { p[0] *= 1 + amp * k * Math.exp(-(((p[1] - yc - 0.24) / 0.24) ** 2)); if (a > 0.5) p[1] += 0.045 * k * Math.min(1, (a - 0.5) * 4) * (p[1] > yc + 0.25 ? 1 : 0.3); } const q = Math.max(0, 1 - ((z - zw) / (r * 1.12)) ** 2); if (q > 0 && a > 0.45 && p[1] < yc) { const top = yc - 0.02; p[1] += (top - p[1]) * Math.sqrt(q) * Math.min(1, (a - 0.45) * 5) * 0.92; } } };
/** Cánh khí động: st = [x, y, z mép trước, dây cung, độ dày]. */
export function foil(st, o = {}) {
  const n = Q.k < 0.7 ? 5 : 9, P = [], U = [], I = [], prof = []; for (let i = 0; i <= n; i++) { const t = i / n; prof.push([t, 0.5 * Math.sqrt(Math.max(0, t)) * (1 - t) * 2.2 + 0.02 * (1 - t)]); } const ring = [...prof.map(([t, h]) => [t, h]), ...prof.slice(1, -1).reverse().map(([t, h]) => [t, -h * 0.6])], R = ring.length + 1, X = o.seams ?? [];
  st.forEach(([x, y, z, c, th], i) => { for (let j = 0; j < R; j++) { const [t, h] = ring[j % ring.length]; P.push(x, y + h * th, z - t * c); U.push(X.length ? i : 0.5, j <= n ? 0.45 + t * (o.flap ?? 0.5) / 0.72 * 0.55 : 0.5); } });
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < R - 1; j++) { const A = i * R + j, B = A + 1, C = A + R, D = C + 1; st[1][0] > st[0][0] ? I.push(A, C, D, A, D, B) : I.push(A, D, C, A, B, D); }
  for (const [i, s] of [[0, 0], [st.length - 1, 1]]) { const c = P.length / 3, [x, y, z, l] = st[i]; P.push(x, y, z - l * 0.4); U.push(0.5, 0.5); for (let j = 0; j < R - 1; j++) (st[1][0] > st[0][0]) === !!s ? I.push(c, i * R + j, i * R + j + 1) : I.push(c, i * R + j + 1, i * R + j); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); return smoothN(g, 0.75);
}
/** Làm mượt pháp tuyến trong góc cho phép, giữ cạnh sắc. */
function smoothN(g, cos) { const P = g.attributes.position, N = g.attributes.normal, map = new Map(); for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; (map.get(k) || map.set(k, []).get(k)).push(i); } const out = new Float32Array(N.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), s = new THREE.Vector3(); for (const l of map.values()) for (const i of l) { a.fromBufferAttribute(N, i); s.set(0, 0, 0); for (const j of l) { b.fromBufferAttribute(N, j); if (a.dot(b) > cos) s.add(b); } s.normalize().toArray(out, i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g; }

// ---------------------------------------------------------------- cụm linh kiện
const hi = () => Q.k >= 0.7;
/** Bánh lực nâng: vỏ carbon, vành kim loại, cuộn từ, nan, lõi plasma xoáy cả hai mặt. */
export function hover(x, y, z, r, c = CY) {
  const L = [{ geo: lathe([[r * 0.80, -r * 0.20], [r * 1.02, -r * 0.24], [r * 1.16, -r * 0.08], [r * 1.18, r * 0.10], [r * 1.05, r * 0.24], [r * 0.86, r * 0.22], [r * 0.78, r * 0.06], [r * 0.80, -r * 0.20]], 34), m: at(x, y, z), ...CARBON }, { geo: disc(30), m: M4(x, y - r * 0.10, z, r * 0.8, 1, r * 0.8, Math.PI), ...plasma(c, 1.9, 5) }, { geo: disc(30), m: M4(x, y + r * 0.02, z, r * 0.8, 1, r * 0.8), ...plasma(c, 1.0, 5) }];
  if (!hi()) return L;
  L.push({ geo: torus(r * 0.93, r * 0.035, 36, 6), m: at(x, y - r * 0.235, z, HALF_PI), ...glow(c, 2.6) }, { geo: torus(r * 1.175, r * 0.022, 36, 5), m: at(x, y + 0.01, z, HALF_PI), ...METAL }, { geo: cyl(r * 0.16, r * 0.20, r * 0.34, 14), m: at(x, y, z), ...METAL });
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; L.push({ geo: rbox(r * 0.70, r * 0.10, r * 0.10), m: at(x + Math.cos(a) * r * 0.48, y + r * 0.08, z + Math.sin(a) * r * 0.48, 0, -a), ...STEEL }); }
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; L.push({ geo: rbox(r * 0.13, r * 0.17, r * 0.24), m: at(x + Math.cos(a) * r * 1.13, y + r * 0.02, z + Math.sin(a) * r * 1.13, 0, -a), ...(k % 2 ? STEEL : METAL) }); } return L;
}
/** Ống phụt: vỏ thon, cánh chỉnh hướng, tua-bin, lõi lửa. dir = -1 phụt ra sau. */
export function thruster(x, y, z, r, L, c = CY, o = {}) {
  const m = at(x, y, z, -HALF_PI), out = [{ geo: lathe([[r * 0.62, -L * 0.5], [r * 0.90, -L * 0.42], [r * 1.05, -L * 0.05], [r * 1.0, L * 0.28], [r * 0.86, L * 0.5], [r * 0.76, L * 0.5], [r * 0.70, L * 0.24], [r * 0.60, L * 0.10]], 28), m, ...(o.mat || STEEL) }, { geo: disc(26), m: M4(x, y, z - L * 0.3, r * 0.76, 1, r * 0.76, -HALF_PI), ...plasma(c, 3.6, 7) }, { geo: torus(r * 0.82, r * 0.05, 28, 6), m: at(x, y, z - L * 0.5), ...glow(c, 2.4) }];
  if (!hi()) return out;
  const n = o.petals ?? 10; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; out.push({ geo: rbox(r * 0.42, r * 0.07, L * 0.32), m: new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(M4(0, r * 0.95, -L * 0.42, 1, 1, 1, -0.16)), ...(k % 2 ? METAL : STEEL) }); }
  for (const q of [-0.08, 0.16]) out.push({ geo: torus(r * 1.04, r * 0.035, 28, 5), m: at(x, y, z - L * q), ...METAL }); out.push({ geo: lathe([[0, L * 0.3], [r * 0.2, L * 0.3], [r * 0.12, L * 0.42], [0, L * 0.52]], 12), m, ...STEEL }); return out;
}
/** Cửa hút gió có cánh quạt. */
export function intake(x, y, z, r, c = CY) { const L = [{ geo: lathe([[r * 0.80, -r * 0.5], [r * 0.86, r * 0.25], [r * 0.98, r * 0.40], [r * 1.08, r * 0.30], [r * 1.12, -r * 0.1], [r * 1.02, -r * 0.6]], 26), m: at(x, y, z, HALF_PI), ...METAL }, { geo: disc(24), m: M4(x, y, z - r * 0.18, r * 0.84, 1, r * 0.84, HALF_PI), color: 0x05070c, metal: 0.6, rough: 0.5 }]; if (hi()) { for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; L.push({ geo: box, m: new THREE.Matrix4().makeTranslation(x, y, z - r * 0.08).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(M4(0, r * 0.48, 0, r * 0.16, r * 0.66, r * 0.03, 0, 0.7)), ...STEEL }); } L.push({ geo: lathe([[0, r * 0.45], [r * 0.12, r * 0.22], [r * 0.2, -r * 0.1]], 14), m: at(x, y, z, HALF_PI), ...METAL }, { geo: torus(r * 0.99, r * 0.03, 26, 5), m: at(x, y, z + r * 0.38), ...glow(c, 1.8) }); } return L; }
/** Cụm đèn: hốc đen, mắt LED chia ô, viền chạy. */
export function lamp(x, y, z, w, h, c = WH, k = 3.4, n = 3, ry = 0, rx = 0, rz = 0) { const L = [{ geo: rbox(w, h, 0.07), m: at(x, y, z, rx, ry, rz), ...led(c, k, n, 1) }]; if (hi()) L.push({ geo: rbox(w + 0.06, h + 0.05, 0.10), m: new THREE.Matrix4().multiplyMatrices(at(x, y, z, rx, ry, rz), at(0, 0, k > 0 && c === RD ? 0.03 : -0.03)), ...BLACK }); return L; }
/** Gương camera. */
export const mirrors = (x, y, z) => (hi() ? sym((s) => [rod([s * (x - 0.16), y - 0.06, z], [s * (x + 0.08), y, z + 0.02], 0.018, CARBON, 8), { geo: rbox(0.10, 0.07, 0.17, 0.03), m: at(s * (x + 0.12), y + 0.01, z + 0.02), ...paint() }, { geo: rbox(0.07, 0.04, 0.02), m: at(s * (x + 0.12), y + 0.01, z - 0.07), ...glow(CY, 1.2) }]) : []);
/** Ghế ôm + tựa đầu. */
export const chair = (x, y, z, c = SEAT) => [{ geo: rbox(0.46, 0.14, 0.48, 0.05), m: at(x, y, z + 0.06), ...c }, { geo: rbox(0.44, 0.58, 0.13, 0.05), m: at(x, y + 0.30, z - 0.22, -0.20), ...c }, { geo: rbox(0.25, 0.16, 0.10, 0.04), m: at(x, y + 0.64, z - 0.30, -0.15), ...c }, { geo: rbox(0.04, 0.44, 0.03), m: at(x, y + 0.30, z - 0.145, -0.2), ...glow(CY, 0.55) }];
/** Bảng điều khiển: mặt táp-lô, màn hình, cần lái. */
export const dash = (w, y, z, dx = 0.3) => [{ geo: rbox(w, 0.16, 0.34, 0.06), m: at(0, y, z), ...SEAT }, { geo: rbox(w * 0.78, 0.11, 0.02), m: at(0, y + 0.10, z - 0.15, 0.5), color: 0x35c8ff, glow: 0.9, metal: 0, rough: 0.5, skin: S.led, uv: [7, 2] }, { geo: torus(0.13, 0.018, 20, 6), m: M4(dx, y + 0.02, z - 0.30, 1, 0.72, 1, -0.35), ...RUBBER }, rod([dx, y, z - 0.12], [dx, y + 0.02, z - 0.29], 0.018, STEEL, 8)];
/** Cánh khuếch tán gầm sau. */
export const diffuser = (y, z, w, n = 5) => (hi() ? [{ geo: rbox(w * 2, 0.05, 0.46), m: at(0, y, z, 0.32), ...CARBON }, ...Array.from({ length: n }, (_, i) => ({ geo: rbox(0.025, 0.17, 0.44), m: at((i / (n - 1) - 0.5) * w * 1.7, y - 0.02, z - 0.04, 0.32), ...CARBON }))] : []);
export const fin = (x, y, z, h, c) => ({ geo: foil([[0, 0, 0, c, 0.10], [h, 0, -c * 0.55, c * 0.35, 0.06]]), m: at(x, y, z, 0, 0, HALF_PI) });

/** Ống thon dần theo đường cong: sừng, râu, ống dẫn, dây cáp. */
export function tube(pts, r0, r1 = r0, seg = 14, sides = 8, sq = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(5, Math.round(seg * Math.sqrt(Q.k))), m = Q.k < 0.7 ? 5 : sides, F = c.computeFrenetFrames(n, false), P = [], N = [], U = [], I = [], a = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t; c.getPointAt(t, a); for (let k = 0; k <= m; k++) { const g = (k / m) * Math.PI * 2; d.copy(F.normals[i]).multiplyScalar(Math.cos(g)).addScaledVector(F.binormals[i], Math.sin(g) * sq).normalize(); P.push(a.x + d.x * r, a.y + d.y * r, a.z + d.z * r); N.push(d.x, d.y, d.z); U.push(0.5, 0.5); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const A = i * (m + 1) + k, B = A + 1, C = A + m + 1, D = C + 1; I.push(A, B, D, A, D, C); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Tấm phẳng hướng +z, toạ độ mặt tính theo chiều cao tấm (gốc ở giữa) – dùng cho chữ và màn hình. */
export const panel = (w, h) => G(`p${w},${h}`, () => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - 0.5) * w / h, u.getY(i) - 0.5); return g; });
/** Biển chữ tự co cho vừa tấm. */
export const sign = (w, h, word, color, k = 2, screen = false) => { const f = Math.max(1, wordAspect(word) * (screen ? 0.56 : 1.02) / (w / h)); return { geo: panel(w, h), color, glow: k, metal: 0, rough: 0.4, skin: screen ? S.screen : S.word, det: word, uv: screen ? [1, 1] : [f, f] }; };
export const arch = (x, y, z, r, t = 0.035, mat = CARBON) => ({ geo: G(`a${r},${t},${Q.k < 0.7}`, () => new THREE.TorusGeometry(r, t, Q.k < 0.7 ? 4 : 7, Q.k < 0.7 ? 10 : 26, Math.PI)), m: M4(x, y, z, 1, 0.82, 1, 0, HALF_PI), ...mat });
export const cone = (r, h, n = 10) => G(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
export const ball = (r, n = 18) => { n = Math.max(8, Math.round(n * Math.sqrt(Q.k))); return G(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.65))); };

/** Gộp các mảng thành 1 geometry kèm dữ liệu bề mặt. */
export function weld(parts) {
  parts = parts.flat(Infinity).filter(Boolean); let nv = 0, ni = 0; for (const p of parts) { nv += p.geo.attributes.position.count; ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), A = new Float32Array(nv * 4), D = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0; const c = new THREE.Color(), q = new THREE.Vector3(), nm = new THREE.Matrix3(), id = new THREE.Matrix4();
  for (const p of parts) {
    const g = p.geo, m = p.m || id, a = g.attributes.position, b = g.attributes.normal, t = g.attributes.uv, uv = p.uv || [1, 1], flip = m.determinant() < 0, n = a.count; nm.getNormalMatrix(m); c.set(p.color ?? 0xffffff);
    for (let k = 0; k < n; k++) { const o = v + k; q.fromBufferAttribute(a, k).applyMatrix4(m).toArray(P, o * 3); q.fromBufferAttribute(b, k).applyMatrix3(nm).normalize().toArray(N, o * 3); c.toArray(C, o * 3); A[o * 4] = p.paint || 0; A[o * 4 + 1] = p.glow || 0; A[o * 4 + 2] = p.metal ?? 0.3; A[o * 4 + 3] = p.rough ?? 0.5; D[o * 4] = t ? t.getX(k) * uv[0] : 0.5; D[o * 4 + 1] = t ? t.getY(k) * uv[1] : 0.5; D[o * 4 + 2] = p.skin || 0; D[o * 4 + 3] = p.det || 0; }
    const x = g.index, cnt = x ? x.count : n; for (let k = 0; k < cnt; k += 3) { const e = (j) => v + (x ? x.getX(j) : j); I[i++] = e(k); I[i++] = e(flip ? k + 2 : k + 1); I[i++] = e(flip ? k + 1 : k + 2); } v += n;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(A, 4)); g.setAttribute('aDet', new THREE.BufferAttribute(D, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
