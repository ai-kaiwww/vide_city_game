import * as THREE from 'three';
import { mergeParts, M4 } from '../world/geo.js';
import { propMaterial, unitBox as B, cyl } from '../world/props.js';
import { G } from '../gfx/globals.js';

/** Thân xe "loft": nối các mặt cắt superellipse dọc trục z → bề mặt cong mượt. */
export function loft(secs, seg = 18, caps = true) {
  const P = [], I = [], n = secs.length;
  for (const [z, w, y0, y1, e = 2.6, shift = 0] of secs) { const cy = (y0 + y1) / 2, h = (y1 - y0) / 2; for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 2 / e; P.push(Math.sign(c) * Math.pow(Math.abs(c), q) * w + shift, cy + Math.sign(s) * Math.pow(Math.abs(s), q) * h, z); } }
  const R = seg + 1; for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * R + k, b = a + 1, c = a + R, d = c + 1; I.push(a, b, d, a, d, c); }
  if (caps) for (const [i, f] of [[0, 1], [n - 1, 0]]) { const s = secs[i], c = P.length / 3; P.push(s[5] || 0, (s[2] + s[3]) / 2, s[0]); for (let k = 0; k < seg; k++) f ? I.push(c, i * R + k + 1, i * R + k) : I.push(c, i * R + k, i * R + k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  // hàn mép nối k=0 / k=seg
  const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * R, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const PAINT = { color: 0xffffff, paint: 1, metal: 0.55, rough: 0.24 }, DARK = { color: 0x14161e, metal: 0.6, rough: 0.4 }, GLASS = { color: 0x0a1420, metal: 0.95, rough: 0.06 }, MET = { color: 0x8a92a6, metal: 0.95, rough: 0.28 };
const glow = (c, k = 2) => ({ color: c, glow: k, metal: 0, rough: 0.6 });
const sym = (f) => [f(1), f(-1)].flat();
const torus = (r, t, n = 14) => new THREE.TorusGeometry(r, t, n > 20 ? 8 : 5, n);
/** Bánh lực nâng: vành + lõi plasma phát sáng nằm ngang. */
const hoverRing = (x, y, z, r, c = 0x2ad8ff) => [{ geo: torus(r, r * 0.2), m: M4(x, y, z, 1, 1, 1, Math.PI / 2), ...DARK }, { geo: torus(r * 0.78, r * 0.07), m: M4(x, y - r * 0.12, z, 1, 1, 1, Math.PI / 2), ...glow(c, 2.6) }, { geo: cyl(r * 0.6, r * 0.45, 0.07, 14), m: M4(x, y - 0.02, z), ...glow(c, 0.7) }];
const engine = (x, y, z, r, L, c = 0xff5aa8) => [{ geo: cyl(r, r * 0.8, L, 14), m: M4(x, y, z, 1, 1, 1, Math.PI / 2), ...MET }, { geo: torus(r * 0.9, r * 0.14, 16), m: M4(x, y, z - L / 2), ...DARK }, { geo: cyl(r * 0.75, r * 0.75, 0.06, 14), m: M4(x, y, z - L / 2 - 0.01, 1, 1, 1, Math.PI / 2), ...glow(c, 3) }];

const MODELS = {
  // Taxi / xe gia đình bay
  taxi: () => [
    { geo: loft([[-2.3, 0.72, 0.42, 0.98, 3.2], [-1.9, 0.98, 0.3, 1.12, 3.6], [-0.6, 1.04, 0.24, 1.08, 3.8], [0.9, 1.03, 0.24, 0.98, 3.6], [1.9, 0.94, 0.3, 0.84, 3.2], [2.35, 0.7, 0.4, 0.7, 2.8]]), ...PAINT },
    { geo: loft([[-1.85, 0.62, 0.95, 1.2, 3], [-1.2, 0.8, 0.95, 1.58, 3], [-0.2, 0.84, 0.92, 1.68, 3], [0.6, 0.8, 0.9, 1.5, 3], [1.35, 0.64, 0.86, 0.98, 2.6]]), ...GLASS },
    { geo: loft([[-1.3, 0.5, 1.5, 1.62, 3], [-0.2, 0.62, 1.6, 1.735, 3], [0.35, 0.5, 1.5, 1.66, 3]]), ...PAINT }, ...sym((s) => [{ geo: B, m: M4(s * 1.02, 0.62, 0, 0.06, 0.1, 3.3), ...glow(0x2ad8ff, 1.6) }, ...hoverRing(s * 0.86, 0.2, 1.35, 0.42), ...hoverRing(s * 0.86, 0.2, -1.35, 0.42), { geo: B, m: M4(s * 0.6, 0.62, 2.22, 0.36, 0.07, 0.12), ...glow(0xe8f6ff, 3.2) }, { geo: B, m: M4(s * 0.55, 0.78, -2.24, 0.5, 0.07, 0.1), ...glow(0xff1c3c, 2.6) }]),
    { geo: B, m: M4(0, 1.86, -0.2, 0.9, 0.24, 0.3), ...glow(0xffb52e, 1.9) }, ...engine(0, 0.62, -2.25, 0.2, 0.5)],
  // Xe thể thao mui thấp hình giọt nước
  pod: () => [
    { geo: loft([[-2.0, 0.35, 0.5, 0.85, 2.2], [-1.5, 0.8, 0.34, 1.02, 2.4], [-0.4, 1.0, 0.26, 1.0, 2.8], [0.8, 0.96, 0.26, 0.8, 2.8], [1.7, 0.66, 0.32, 0.6, 2.4], [2.15, 0.25, 0.4, 0.5, 2]]), ...PAINT }, { geo: loft([[-1.5, 0.3, 0.9, 1.08, 2.2], [-0.8, 0.64, 0.85, 1.36, 2.3], [0.1, 0.68, 0.8, 1.32, 2.4], [1.0, 0.42, 0.7, 0.86, 2.2]]), ...GLASS },
    ...sym((s) => [{ geo: loft([[-1.7, 0.1, 0.35, 0.62, 2.2, s * 1.05], [-1.1, 0.22, 0.24, 0.74, 2.4, s * 1.1], [-0.3, 0.16, 0.28, 0.6, 2.4, s * 1.08]], 10), ...PAINT }, { geo: loft([[0.7, 0.12, 0.26, 0.56, 2.2, s * 0.98], [1.2, 0.2, 0.22, 0.6, 2.4, s * 0.98], [1.7, 0.1, 0.28, 0.5, 2.2, s * 0.92]], 10), ...DARK }, { geo: B, m: M4(s * 0.86, 0.5, 0.2, 0.05, 0.05, 2.6, 0, s * 0.05), ...glow(0xff2d8a, 2) }, ...hoverRing(s * 0.8, 0.18, 1.15, 0.36, 0x7ad4ff), ...hoverRing(s * 0.86, 0.18, -1.2, 0.4, 0x7ad4ff), { geo: B, m: M4(s * 0.42, 0.5, 1.92, 0.4, 0.05, 0.1, 0, s * 0.35), ...glow(0xe8f6ff, 3) }, { geo: B, m: M4(s * 0.4, 0.8, -1.78, 0.46, 0.05, 0.08, 0, s * -0.4), ...glow(0xff1c3c, 2.6) }, { geo: B, m: M4(s * 0.7, 1.12, -1.6, 0.06, 0.4, 0.5, -0.4), ...DARK }]), { geo: B, m: M4(0, 1.34, -1.75, 1.6, 0.05, 0.36), ...PAINT }],
  // Xe cảnh sát bay
  cop: () => [
    { geo: loft([[-2.4, 0.7, 0.4, 0.95, 3.4], [-1.9, 1.02, 0.28, 1.12, 4], [-0.4, 1.08, 0.24, 1.06, 4], [1.0, 1.04, 0.24, 0.94, 3.8], [2.0, 0.92, 0.3, 0.76, 3.4], [2.5, 0.6, 0.38, 0.6, 3]]), color: 0xf0f2f8, metal: 0.4, rough: 0.26 }, { geo: loft([[-1.9, 0.6, 0.98, 1.2, 3], [-1.1, 0.78, 0.96, 1.52, 3], [0, 0.8, 0.92, 1.56, 3], [0.8, 0.72, 0.9, 1.3, 3], [1.45, 0.58, 0.84, 0.94, 2.6]]), ...GLASS },
    ...sym((s) => [{ geo: B, m: M4(s * 1.045, 0.7, -0.1, 0.06, 0.42, 1.9), color: 0x1830a8, metal: 0.4, rough: 0.3 }, { geo: B, m: M4(s * 1.08, 0.7, -0.1, 0.03, 0.05, 1.9), ...glow(0x4a9aff, 2) }, { geo: loft([[-2.7, 0.12, 0.5, 0.9, 2.4, s * 1.2], [-1.8, 0.26, 0.4, 1.02, 2.6, s * 1.24], [-0.9, 0.12, 0.5, 0.86, 2.4, s * 1.16]], 10), ...DARK }, { geo: cyl(0.17, 0.17, 0.06, 12), m: M4(s * 1.2, 0.7, -2.71, 1, 1, 1, Math.PI / 2), ...glow(0x5ab8ff, 3.4) }, ...hoverRing(s * 0.88, 0.18, 1.45, 0.44, 0x4a9aff), ...hoverRing(s * 0.88, 0.18, -1.4, 0.46, 0x4a9aff), { geo: B, m: M4(s * 0.6, 0.58, 2.32, 0.4, 0.07, 0.12), ...glow(0xe8f6ff, 3.2) }, { geo: B, m: M4(s * 0.5, 0.78, -2.38, 0.5, 0.06, 0.08), ...glow(0xff1c3c, 2.6) }, { geo: B, m: M4(s * 0.36, 1.66, -0.1, 0.56, 0.14, 0.26), ...glow(s > 0 ? 0xff1030 : 0x1048ff, 3.6) }]), { geo: B, m: M4(0, 1.6, -0.1, 1.4, 0.06, 0.34), ...DARK }],
  // Xe tải hàng
  truck: () => [
    { geo: loft([[1.6, 1.15, 0.35, 2.2, 5], [2.6, 1.15, 0.35, 2.3, 5], [3.5, 1.05, 0.4, 1.9, 4.4], [4.1, 0.85, 0.5, 1.3, 4]]), ...PAINT }, { geo: loft([[2.5, 1.0, 1.35, 2.36, 4.5], [3.3, 0.98, 1.3, 2.14, 4.2], [3.95, 0.84, 1.24, 1.5, 4]]), ...GLASS }, { geo: B, m: M4(0, 1.75, -1.3, 2.5, 2.5, 5.6), color: 0x3a4052, metal: 0.5, rough: 0.5 }, { geo: B, m: M4(0, 0.42, -0.9, 2.1, 0.3, 6.4), ...DARK },
    ...sym((s) => [{ geo: B, m: M4(s * 1.265, 2.0, -1.3, 0.03, 1.3, 4.4), ...glow(s > 0 ? 0xff2d8a : 0x18b8ff, 0.75) }, { geo: B, m: M4(s * 1.26, 3.0, -1.3, 0.05, 0.06, 5.6), ...glow(0xffa030, 1.8) }, { geo: B, m: M4(s * 1.26, 0.6, -1.3, 0.05, 0.06, 5.6), ...glow(0xffa030, 1.8) }, ...hoverRing(s * 0.95, 0.22, 2.7, 0.52, 0xffa030), ...hoverRing(s * 0.95, 0.22, -0.4, 0.52, 0xffa030), ...hoverRing(s * 0.95, 0.22, -3, 0.52, 0xffa030), { geo: B, m: M4(s * 0.6, 0.85, 4.02, 0.4, 0.09, 0.1), ...glow(0xe8f6ff, 3.2) }, { geo: B, m: M4(s * 0.85, 0.8, -4.12, 0.4, 0.12, 0.06), ...glow(0xff1c3c, 2.6) }])],
  // Mô-tô bay
  bike: () => [
    { geo: loft([[-1.3, 0.06, 0.82, 1.02, 2.2], [-0.8, 0.2, 0.62, 0.98, 2.4], [-0.1, 0.24, 0.42, 0.86, 2.6], [0.5, 0.26, 0.4, 1.04, 2.4], [1.0, 0.2, 0.46, 1.0, 2.2], [1.45, 0.06, 0.6, 0.76, 2]], 14), ...PAINT }, { geo: loft([[-0.75, 0.15, 0.9, 1.03, 2.6], [-0.1, 0.17, 0.82, 0.97, 2.6], [0.25, 0.13, 0.86, 0.98, 2.6]], 10), color: 0x1c1420, metal: 0, rough: 0.8 }, { geo: loft([[0.62, 0.17, 0.98, 1.16, 2.2], [0.86, 0.14, 0.94, 1.3, 2.2], [1.08, 0.05, 0.9, 1.0, 2]], 10), ...GLASS },
    ...sym((s) => [{ geo: B, m: M4(s * 0.32, 1.06, 0.62, 0.36, 0.05, 0.05, 0, s * -0.3), ...DARK }, { geo: loft([[-0.9, 0.05, 0.3, 0.5, 2.2, s * 0.32], [0, 0.1, 0.24, 0.5, 2.4, s * 0.36], [0.9, 0.04, 0.32, 0.46, 2.2, s * 0.3]], 8), ...DARK }, { geo: B, m: M4(s * 0.44, 0.38, 0, 0.03, 0.04, 1.4), ...glow(0x2ad8ff, 2.4) }]), ...hoverRing(0, 0.3, 1.05, 0.42), ...hoverRing(0, 0.3, -0.95, 0.44), { geo: B, m: M4(0, 0.82, 1.4, 0.26, 0.06, 0.08), ...glow(0xe8f6ff, 3.4) }, { geo: B, m: M4(0, 0.98, -1.3, 0.24, 0.05, 0.06), ...glow(0xff1c3c, 3) }, ...engine(0, 0.6, -1.15, 0.13, 0.5, 0x2ad8ff)],
  // Phi thuyền nhỏ
  jet: () => [
    { geo: loft([[-3.8, 0.4, 0.8, 1.5, 2.4], [-2.6, 0.85, 0.55, 1.75, 2.6], [-0.6, 1.0, 0.45, 1.7, 2.6], [1.4, 0.78, 0.5, 1.4, 2.4], [3.4, 0.36, 0.62, 1.04, 2.2], [5.0, 0.05, 0.76, 0.86, 2]], 20), ...PAINT }, { geo: loft([[-1.0, 0.4, 1.55, 1.82, 2.2], [0, 0.6, 1.4, 2.12, 2.2], [1.2, 0.5, 1.2, 1.84, 2.2], [2.4, 0.2, 1.05, 1.24, 2]], 14), ...GLASS },
    ...sym((s) => [{ geo: loft([[-0.12, 0.6, 1.0, 1.06, 6], [0.12, 0.6, 1.0, 1.06, 6]], 8), m: M4(s * 2.3, 0.05, -1.7, 2.6, 1, 9, 0, s * -0.35, s * 0.06), ...PAINT }, { geo: B, m: M4(s * 3.8, 1.18, -2.3, 0.07, 0.5, 1.9, 0, s * -0.1), ...DARK }, { geo: B, m: M4(s * 3.85, 1.18, -2.3, 0.05, 0.06, 1.9), ...glow(0x2ad8ff, 2.6) }, { geo: B, m: M4(s * 0.8, 2.0, -3.1, 0.07, 1.0, 1.1, -0.45, 0, s * -0.4), ...PAINT }, ...engine(s * 0.62, 1.12, -3.7, 0.36, 1.3), ...hoverRing(s * 2.0, 0.84, -1.6, 0.5)])],
  // Xe buýt trời
  bus: () => [{ geo: loft([[-5.6, 1.0, 0.6, 2.6, 5], [-5, 1.3, 0.4, 3.0, 6], [4, 1.3, 0.4, 3.0, 6], [5.2, 1.15, 0.45, 2.6, 5], [5.8, 0.9, 0.6, 1.7, 4]]), ...PAINT }, { geo: loft([[-4.8, 1.33, 1.55, 2.55, 7], [4.2, 1.33, 1.55, 2.55, 7]], 18), color: 0xffd8a0, glow: 0.55, metal: 0.4, rough: 0.2 }, { geo: loft([[4.1, 1.2, 1.4, 2.75, 5], [5.0, 1.12, 1.35, 2.5, 5], [5.62, 0.92, 1.3, 1.75, 4]]), ...GLASS }, ...sym((s) => [{ geo: B, m: M4(s * 1.31, 1.0, -0.4, 0.05, 0.12, 9.4), ...glow(0x35ffa8, 1.8) }, ...hoverRing(s * 1.0, 0.3, 3.8, 0.62, 0x35ffa8), ...hoverRing(s * 1.0, 0.3, 0, 0.62, 0x35ffa8), ...hoverRing(s * 1.0, 0.3, -3.8, 0.62, 0x35ffa8), { geo: B, m: M4(s * 0.6, 0.95, 5.66, 0.4, 0.1, 0.12), ...glow(0xe8f6ff, 3.2) }, { geo: B, m: M4(s * 0.8, 1.0, -5.58, 0.4, 0.14, 0.08), ...glow(0xff1c3c, 2.6) }])],
  // Drone tuần tra
  drone: () => [{ geo: new THREE.IcosahedronGeometry(0.42, 2), m: M4(0, 0, 0, 1, 0.72, 1), color: 0x20242f, metal: 0.8, rough: 0.3 }, { geo: new THREE.SphereGeometry(0.17, 12, 8), m: M4(0, -0.04, 0.34), ...glow(0xff2040, 3.6) }, ...[0, 1, 2, 3].flatMap((k) => { const a = k * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 0.85, z = Math.sin(a) * 0.85; return [{ geo: B, m: M4(x / 2, 0.05, z / 2, 0.8, 0.06, 0.1, 0, -a), ...DARK }, { geo: torus(0.3, 0.05, 16), m: M4(x, 0.08, z, 1, 1, 1, Math.PI / 2), ...DARK }, { geo: torus(0.23, 0.025, 16), m: M4(x, 0.07, z, 1, 1, 1, Math.PI / 2), ...glow(0xff3a5a, 2.4) }]; }), { geo: cyl(0.05, 0.05, 0.6, 6), m: M4(0, -0.24, 0.3, 1, 1, 1, Math.PI / 2), ...MET }],
};
/** Thông số lái: tốc độ (m/s), gia tốc, bám lái, máu, nửa chiều dài/rộng, chiều cao ghế. */
export const SPEC = {
  gt: { name: 'Hồng Hạc GT', vmax: 78, acc: 34, turn: 2.1, hp: 160, hl: 2.35, hw: 1.15, h: 1.25, price: 48000 }, pod: { name: 'Giọt Sương S', vmax: 66, acc: 28, turn: 2.2, hp: 120, hl: 2.1, hw: 1.1, h: 1.35, price: 21000 }, taxi: { name: 'Taxi Trời', vmax: 52, acc: 20, turn: 1.8, hp: 140, hl: 2.35, hw: 1.05, h: 1.9, price: 9000 },
  cop: { name: 'Thiết Ưng Cảnh Sát', vmax: 72, acc: 30, turn: 2.1, hp: 200, hl: 2.5, hw: 1.3, h: 1.7, price: 16000 }, truck: { name: 'Voi Ma Mút Cargo', vmax: 38, acc: 12, turn: 1.2, hp: 340, hl: 4.1, hw: 1.3, h: 3.1, price: 14000 }, bike: { name: 'Mô-tô Tia Chớp', vmax: 84, acc: 42, turn: 2.6, hp: 80, hl: 1.45, hw: 0.45, h: 1.3, price: 26000 },
  jet: { name: 'Phượng Hoàng X', vmax: 135, acc: 46, turn: 1.7, hp: 260, hl: 4.6, hw: 2.4, h: 2.2, price: 150000 }, bus: { name: 'Xe Buýt Trời', vmax: 34, acc: 9, turn: 0.9, hp: 420, hl: 5.7, hw: 1.35, h: 3.1, price: 12000 },
};
export const PAINTS = [0xff2d6a, 0x16c8e8, 0xfafcff, 0x24344c, 0xffc23a, 0x5a7dff, 0x2ad0b0, 0x8accff, 0x2a7af4, 0xdce8f4, 0xf2e6cc, 0x0f4a9c];

const cache = {};
export function vehicleGeometry(type) { return (cache[type] ??= mergeParts((MODELS[type] || MODELS.taxi)())); }
let mat; export const vehicleMaterial = () => (mat ??= propMaterial('veh', { envMapIntensity: 1.35 }));

// ---------------- Siêu xe chi tiết cao (mô hình CarConcept – CC BY 4.0) ----------------
const CAR = { tint: 0.72, w: [0.98, 1.4] };
let carHi, carMats;
export function setCarModels(hi, lo) {
  const e = (c, i) => new THREE.MeshStandardMaterial({ color: 0x050505, emissive: c, emissiveIntensity: i });
  carMats = { Dark: new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.45, metalness: 0.5 }), Glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1624, roughness: 0.03, metalness: 0.6, transparent: true, opacity: CAR.tint, envMapIntensity: 1.6 }), Int1: new THREE.MeshStandardMaterial({ color: 0x1b1a22, roughness: 0.8 }), Int2: new THREE.MeshStandardMaterial({ color: 0xb8204c, roughness: 0.6 }), Chrome: new THREE.MeshStandardMaterial({ color: 0xccd4e4, roughness: 0.12, metalness: 1 }), Dash: e(0x2ad8ff, 1.4), Head: e(0xdff4ff, 5), Brake: e(0xff1530, 4), Signal: e(0xff8a20, 2), Paint2: new THREE.MeshPhysicalMaterial({ color: 0x101119, roughness: 0.3, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.05 }) };
  carHi = hi;
  // LOD thấp gộp 1 geometry cho giao thông
  const MM = { Dark: DARK, Glass: GLASS, Int1: DARK, Int2: DARK, Chrome: MET, Head: glow(0xe8f6ff, 3.2), Brake: glow(0xff1c3c, 2.6), Signal: glow(0xff8a20, 1), Paint1: PAINT, Paint2: { color: 0x15161f, metal: 0.7, rough: 0.3 }, Dash: DARK };
  const parts = []; lo.updateMatrixWorld(true); lo.traverse((o) => { if (!o.isMesh) return; const g = new THREE.BufferGeometry(); const f = (a) => { const b = new Float32Array(a.count * 3); const v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).toArray(b, i * 3); return new THREE.BufferAttribute(b, 3); }; g.setAttribute('position', f(o.geometry.attributes.position)); g.setAttribute('normal', f(o.geometry.attributes.normal)); g.setIndex(o.geometry.index); parts.push({ geo: g, m: o.matrixWorld, ...(MM[o.material.name] || DARK) }); });
  for (const s of [1, -1]) for (const z of [1.485, -1.31]) parts.push(...hoverRing(s * 0.98, 0.3, z, 0.4)); cache.gt = mergeParts(parts);
}
const ringG = {};
/** Tạo Hồng Hạc GT: thân xe + 4 bánh từ trường xoay ngang khi bay. */
export function makeGT(color) {
  const root = new THREE.Group(); const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.65, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }); const body = carHi.clone(true);
  body.traverse((o) => { if (o.isMesh) { o.material = o.material.name === 'Paint1' ? paint : carMats[o.material.name] || carMats.Dark; o.castShadow = o.material !== carMats.Glass; o.receiveShadow = true; o.layers.enable(1); if (o.material === carMats.Glass) o.renderOrder = 3; } }); root.add(body);
  ringG.g ??= mergeParts([{ geo: torus(0.31, 0.075, 30), ...DARK }, { geo: torus(0.245, 0.022, 30), m: M4(0, 0, 0.06), ...glow(0x2ad8ff, 3) }, { geo: torus(0.245, 0.022, 30), m: M4(0, 0, -0.06), ...glow(0x2ad8ff, 3) }, ...[0, 1, 2, 3, 4].map((k) => ({ geo: B, m: M4(Math.cos(k * 1.2566) * 0.13, Math.sin(k * 1.2566) * 0.13, 0, 0.24, 0.045, 0.06, 0, 0, k * 1.2566), ...MET })), { geo: cyl(0.06, 0.06, 0.16, 12), m: M4(0, 0, 0, 1, 1, 1, Math.PI / 2), ...MET }]);
  const rings = []; for (const s of [1, -1]) for (const z of [1.485, -1.31]) { const p = new THREE.Group(); p.position.set(s * 0.93, 0.36, z); const m = new THREE.Mesh(ringG.g, vehicleMaterial()); m.rotation.y = Math.PI / 2; m.castShadow = true; m.layers.enable(1); p.add(m); p.userData.s = s; root.add(p); rings.push(p); }
  root.userData = { paint, rings }; return root;
}
