import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { beamMaterial } from '../gfx/materials.js';
import { mergeParts, M4 } from './geo.js';
import { mulberry, TAU } from '../core/util.js';
import { planStreet, planterFlora, tuftFlora, floraTex, holoPanelMaterial, jetGeo, jetMaterial, STRIP_L } from './street.js';

/** Vật liệu cho đạo cụ & xe: đọc aMat = (sơn, phát sáng, kim loại, nhám) theo đỉnh. */
export function propMaterial(key = 'prop', extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...extra });
  return patch(m, key + JSON.stringify(Object.keys(extra)), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aMat; varying vec4 vMt;')
      .replace('#include <color_vertex>', `#include <color_vertex>\n vMt=aMat;\n #ifdef USE_INSTANCING_COLOR\n vColor.rgb=mix(color.rgb,color.rgb*instanceColor.rgb,aMat.x);\n #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vMt;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMt.w;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMt.z;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vMt.y*mix(.75,2.7,uNight); diffuseColor.rgb*=1.-min(vMt.y,1.)*.8;');
  });
}
function foliageMaterial(tex, glow, px = 512) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  return patch(m, 'fol' + glow + px, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aW; uniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed=position; { vec4 wp=vec4(0.,0.,0.,1.);
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
        #endif
        float t=uTime*1.25+wp.x*.13+wp.z*.17; transformed.xz+=vec2(sin(t)+.4*sin(t*2.7+position.y),cos(t*.8)+.4*sin(t*2.1+position.x))*aW*.11; transformed.y+=sin(t*1.9+position.x*2.)*aW*.05; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n normal=normalize(vNormal);`)
      // giữ độ dày tán lá khi nhìn xa, và tan dần khi máy quay chui vào tán
      .replace('#include <alphatest_fragment>', `{ vec2 du=max(abs(dFdx(vMapUv)),abs(dFdy(vMapUv)))*${px}.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(du,du),1e-6)))*.34; float cd=length(vFogV); if(cd<3.4&&h21(floor(gl_FragCoord.xy))>smoothstep(1.3,3.4,cd)) discard; }\n#include <alphatest_fragment>`)
      // nắng xuyên qua lá
      .replace('#include <emissivemap_fragment>', `{ vec3 fv=vFogV*mat3(viewMatrix); float bk=pow(max(dot(normalize(fv),uSunDir),0.),2.); totalEmissiveRadiance+=diffuseColor.rgb*(${glow.toFixed(2)}*uNight+(1.-uNight)*uSunLit*(.035+.20*bk)*citySun(cameraPosition+fv,vec3(0.))); }`);
  });
}
function leafTex(kind) {
  const Z = kind ? 512 : 256, c = document.createElement('canvas'); c.width = c.height = Z; const g = c.getContext('2d'); const r = mulberry(kind + 3);
  if (kind === 0) { // lá dừa: gân giữa + lá chét
    g.translate(0, 128); for (let k = 0; k < 46; k++) { const x = 6 + k * 5.3, L = Math.sin(Math.min(1, (k + 4) / 46) * Math.PI) * 104 + 16; for (const s of [-1, 1]) { g.strokeStyle = `hsl(${88 + r() * 24},${46 + r() * 16}%,${46 + r() * 26}%)`; g.lineWidth = 4.4; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 16, s * L * 0.55, x + 30, s * L); g.stroke(); } } g.strokeStyle = '#a8b070'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(250, 0); g.stroke();
  } else {
    // cành nhỏ toả từ giữa, rồi lá nhọn; cây hoa thêm chùm hoa năm cánh phủ lên trên
    g.lineCap = 'round'; for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + r() * 0.4, L = 120 + r() * 90; g.strokeStyle = kind === 1 ? '#5b4a35' : '#6a5a50'; g.lineWidth = 4; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + 0.3) * L * 0.5, 256 + Math.sin(a + 0.3) * L * 0.5, 256 + Math.cos(a) * L, 256 + Math.sin(a) * L); g.stroke(); }
    const spot = () => { const a = r() * TAU, d = Math.sqrt(r()) * (200 + 26 * Math.sin(a * 5)); return [256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a]; }, nl = kind === 1 ? 520 : 210;
    for (let k = 0; k < nl; k++) { const [x, y, a] = spot(), f = k / nl, L = 15 + r() * 9, w = L * 0.42; g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 2); g.fillStyle = kind === 1 ? `hsl(${86 + r() * 30},${44 + r() * 20}%,${30 + f * 26 + r() * 12}%)` : `hsl(${96 + r() * 34},${28 + r() * 16}%,${56 + r() * 20}%)`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -w * 1.5, L, 0); g.quadraticCurveTo(0, w * 1.5, -L, 0); g.fill(); g.strokeStyle = 'rgba(235,255,210,.30)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.8, 0); g.stroke(); g.restore(); }
    if (kind === 2) for (let k = 0; k < 330; k++) { const [x, y] = spot(), R = 8 + r() * 6, a0 = r() * TAU, li = 84 + (k / 330) * 10; for (let p = 0; p < 5; p++) { const a = a0 + p * TAU / 5; g.fillStyle = `hsl(${204 + r() * 12},${50 + r() * 40}%,${li + r() * 5}%)`; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.62, R * 0.46, a, 0, 7); g.fill(); } g.fillStyle = `hsl(${200 + r() * 14},85%,72%)`; g.beginPath(); g.arc(x, y, R * 0.24, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Các búi lá của tán: [x, y, z, bán kính]. Cành cây vươn đúng tới từng búi. */
const CROWN = { 1: [[0, 5.5, 0, 1.25], [1.25, 4.6, 0.35, 1.1], [-1.05, 4.75, 0.75, 1.1], [-0.55, 4.4, -1.2, 1.05], [0.8, 4.9, -0.95, 1.0], [0.25, 4.15, 1.25, 0.95]], 2: [[0, 5.0, 0, 1.15], [1.5, 4.45, 0.3, 1.0], [-1.3, 4.6, 0.8, 1.0], [-0.75, 4.35, -1.35, 0.95], [1.0, 4.55, -1.15, 0.95], [0.35, 4.3, 1.5, 0.95]] };
function foliageGeo(kind, far = false) {
  const P = [], N = [], U = [], C = [], W = [], I = []; const r = mulberry(kind * 11 + 5); let n = 0;
  if (kind === 0) { for (let f = 0; f < 15; f++) { const a = f / 15 * TAU + r() * 0.3, L = r.range(3.3, 4.4), up = r.range(0.2, 1.0), w = 0.78, ca = Math.cos(a), sa = Math.sin(a), S = far ? 3 : 6; for (let k = 0; k <= S; k++) { const t = k / S, x = L * t * (1 - 0.18 * t), y = 7.6 + up * Math.sin(t * 1.7) * 1.25 - t * t * (2.7 - up); for (const s of [-1, 1]) { const dr = Math.abs(s) * 0.22 * t; P.push(ca * x - sa * s * w, y - dr - 0.12, sa * x + ca * s * w); N.push(ca * 0.3, 0.9, sa * 0.3); U.push(t, s * 0.5 + 0.5); const b = 0.65 + 0.5 * t; C.push(b, b, b); W.push(0.4 + t * 2.4); } if (k < S) { const q = n + k * 2; I.push(q, q + 1, q + 3, q, q + 3, q + 2); } } n += (S + 1) * 2; } }
  else CROWN[kind].forEach(([bx, by, bz, R], b) => { const cards = far ? 4 : b ? 11 : 13; for (let f = 0; f < cards; f++) { const a = r() * TAU, v = r.range(-0.75, 1), h = Math.sqrt(1 - v * v * 0.9), q = R * r.range(0.35, 0.8), cx = bx + Math.cos(a) * h * q, cy = by + v * q * 0.85, cz = bz + Math.sin(a) * h * q, s = far ? r.range(1.05, 1.35) : r.range(0.62, 0.95), e = new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), ux = new THREE.Vector3(s, 0, 0).applyEuler(e), uy = new THREE.Vector3(0, s, 0).applyEuler(e); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = cx + ux.x * i + uy.x * j, y = cy + ux.y * i + uy.y * j, z = cz + ux.z * i + uy.z * j; P.push(x, y, z); const ox = (x - bx) * 0.65 + x * 0.35, oy = (y - by) * 0.65 + (y - 3.9) * 0.45, oz = (z - bz) * 0.65 + z * 0.35, l = Math.hypot(ox, oy, oz) || 1; N.push(ox / l, oy / l, oz / l); U.push(i * 0.5 + 0.5, j * 0.5 + 0.5); const ao = (far ? 0.56 : 0.46) + 0.34 * Math.min(1, Math.hypot(x - bx, y - by, z - bz) / R) + 0.30 * Math.min(1, Math.max(0, (y - 3.3) / 2.8)); C.push(ao, ao, ao); W.push(1.0); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); return g;
}
/** Khúc cành từ a tới b, thuôn dần. */
const limb = (a, b, r0, r1, color, n = 6) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(); return { geo: new THREE.CylinderGeometry(r1, r0, L, n, 1, true), m: new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1)), color, metal: 0, rough: 0.95 }; };
const treeTrunk = (kind, bark, dark) => { const f = [0.05, 2.7, 0.03], p = [limb([0, -0.05, 0], [0.02, 0.5, 0], 0.27, 0.17, bark, 9), limb([0.02, 0.48, 0], [-0.05, 1.7, 0.04], 0.17, 0.145, bark, 9), limb([-0.05, 1.68, 0.04], f, 0.147, 0.12, bark, 9)]; CROWN[kind].forEach(([x, y, z], k) => { const m = [x * 0.42 + (k % 2 ? 0.1 : -0.08), 2.7 + (y - 2.7) * 0.52, z * 0.42]; p.push(limb(f, m, 0.085, 0.06, bark), limb(m, [x * 0.95, y, z * 0.95], 0.06, 0.02, dark, 5)); }); return mergeParts(p); };
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), box = new THREE.BoxGeometry(1, 1, 1), sph = (n = 10) => new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7));

const PROP_GEO = {
  lamp: () => mergeParts([
    { geo: cyl(0.09, 0.16, 7.4), m: M4(0, 3.7, 0), color: 0xe4ecf4, metal: 0.4, rough: 0.3 }, { geo: cyl(0.3, 0.36, 0.5), m: M4(0, 0.25, 0), color: 0xb8c8d8, metal: 0.5 }, { geo: box, m: M4(1.25, 7.55, 0, 2.7, 0.1, 0.22, 0, 0, 0.1), color: 0xe4ecf4, metal: 0.4, rough: 0.3 },
    { geo: box, m: M4(1.55, 7.5, 0, 1.9, 0.05, 0.16, 0, 0, 0.1), color: 0xf2f8ff, glow: 2.4 }, { geo: box, m: M4(0.13, 2.6, 0, 0.05, 3.2, 0.05), color: 0x18d8ff, glow: 1.3 }]),
  bench: () => mergeParts([{ geo: box, m: M4(0, 0.45, 0, 2.2, 0.1, 0.55), color: 0xd8d4e4, metal: 0.2 }, { geo: box, m: M4(0, 0.2, 0, 1.7, 0.4, 0.3), color: 0xb4c4d4 }, { geo: box, m: M4(0, 0.38, 0.29, 2.1, 0.04, 0.03), color: 0x35c8ff, glow: 1.6 }]),
  umbrella: () => mergeParts([{ geo: new THREE.ConeGeometry(1.7, 0.55, 10), m: M4(0, 2.45, 0), color: 0x58b4f8, metal: 0, rough: 0.8 }, { geo: new THREE.ConeGeometry(1.2, 0.42, 10), m: M4(0, 2.56, 0), color: 0xfff2e6, metal: 0, rough: 0.8 }, { geo: cyl(0.04, 0.04, 2.6, 6), m: M4(0, 1.3, 0), color: 0xdddddd }, { geo: box, m: M4(1, 0.28, 0, 0.7, 0.1, 1.9), color: 0x35d8d0, metal: 0 }, { geo: box, m: M4(1, 0.52, -0.8, 0.7, 0.1, 0.8, -0.9), color: 0x35d8d0, metal: 0 }]),
  stall: () => mergeParts([{ geo: box, m: M4(0, 0.55, 0, 2.6, 1.1, 1.2), color: 0xdce8f2, rough: 0.6 }, { geo: box, m: M4(0, 1.13, 0, 2.8, 0.08, 1.4), color: 0xd8c8a8 }, { geo: box, m: M4(0, 2.5, 0.2, 3.1, 0.08, 2.1, 0.16), color: 0x4aa4f0, metal: 0, rough: 0.8 }, { geo: box, m: M4(0, 2.36, 1.18, 3, 0.3, 0.05), color: 0xffb050, glow: 1.6 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(-1.3, 1.25, 0.6), color: 0x444444 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(1.3, 1.25, 0.6), color: 0x444444 }, { geo: sph(8), m: M4(-0.6, 1.3, 0, 0.26, 0.2, 0.26), color: 0xffc070, glow: 0.5 }, { geo: sph(8), m: M4(0.5, 1.3, 0.1, 0.3, 0.2, 0.3), color: 0x9ad070 }]),
  lantern: () => mergeParts([{ geo: sph(9), m: M4(0, 0, 0, 0.36, 0.44, 0.36), color: 0xffffff, paint: 1, glow: 1.25 }, { geo: cyl(0.12, 0.12, 0.12, 8), m: M4(0, 0.44, 0), color: 0x3a2020 }, { geo: cyl(0.03, 0.05, 0.4, 5), m: M4(0, -0.6, 0), color: 0xffcc66, glow: 0.8 }]),
  trunk: () => { const p = []; for (let k = 0; k < 6; k++) p.push({ geo: cyl(0.13 - k * 0.006, 0.155 - k * 0.006, 1.34, 8), m: M4(Math.sin(k * 0.32) * 0.16 - 0.1, 0.62 + k * 1.24, 0), color: k % 2 ? 0x8a6a50 : 0x7a5a44, metal: 0, rough: 0.95 }); return mergeParts(p); },
  trunk1: () => treeTrunk(1, 0x7a6048, 0x5c4636),
  trunk2: () => treeTrunk(2, 0x8a7a70, 0x64564e),
  trunkFar: () => mergeParts([limb([0, 0, 0], [0, 3.9, 0], 0.2, 0.1, 0x6e5a48, 5)]),
  // bồn cây ven đường: viền trắng, đất, dải đèn phía lòng đường
  planter: () => mergeParts([...[-1, 1].map((q) => ({ geo: box, m: M4(0, 0.13, q * 0.62, STRIP_L, 0.34, 0.14), color: 0xf0f5fa, metal: 0.05, rough: 0.45 })), ...[-1, 1].map((q) => ({ geo: box, m: M4(q * (STRIP_L / 2 - 0.07), 0.13, 0, 0.14, 0.34, 1.1), color: 0xf0f5fa, metal: 0.05, rough: 0.45 })), { geo: box, m: M4(0, 0.09, 0, STRIP_L - 0.2, 0.2, 1.1), color: 0x24401c, metal: 0, rough: 1 }, { geo: box, m: M4(0, 0.17, 0.70, STRIP_L - 0.3, 0.05, 0.02), color: 0x5ad4ff, glow: 1.1 }]),
  cafe: () => mergeParts([-1.05, 1.05].flatMap((X, k) => [{ geo: new THREE.ConeGeometry(1.25, 0.5, 8, 1, true), m: M4(X, 2.62, 0), color: k ? 0xf6fafd : 0x6cc0f8, metal: 0, rough: 0.8 }, { geo: new THREE.ConeGeometry(1.2, 0.4, 8, 1, true), m: M4(X, 2.55, 0, 1, -1, 1), color: 0xe4eef6, metal: 0, rough: 0.9 }, { geo: cyl(0.035, 0.035, 2.6, 6), m: M4(X, 1.3, 0), color: 0xe8eef4, metal: 0.5 }, { geo: cyl(0.44, 0.44, 0.05, 14), m: M4(X, 0.74, 0), color: 0xfafcfe, metal: 0.1, rough: 0.2 }, { geo: cyl(0.2, 0.26, 0.05, 10), m: M4(X, 0.03, 0), color: 0xb8c8d8 }, { geo: cyl(0.05, 0.06, 0.1, 8), m: M4(X + 0.18, 0.81, 0.1), color: 0x7a4a2a, metal: 0 }, { geo: cyl(0.05, 0.05, 0.16, 8), m: M4(X - 0.16, 0.84, -0.12), color: 0x9adcf8, glow: 0.25 }, ...[0.4, 2.5, 4.6].flatMap((a) => { const x = X + Math.cos(a) * 0.82, z = Math.sin(a) * 0.82; return [{ geo: cyl(0.2, 0.18, 0.07, 10), m: M4(x, 0.46, z), color: k ? 0x58b8f0 : 0xf2f6fa, metal: 0, rough: 0.6 }, { geo: cyl(0.03, 0.05, 0.44, 6), m: M4(x, 0.22, z), color: 0xc8d4e0, metal: 0.6 }, { geo: box, m: M4(X + Math.cos(a) * 1.02, 0.72, z * 1.24, 0.05, 0.36, 0.34, 0, -a), color: k ? 0x58b8f0 : 0xf2f6fa, metal: 0, rough: 0.6 }]; })])),
  holoPost: () => mergeParts([{ geo: cyl(0.62, 0.72, 0.42, 14), m: M4(0, 0.21, 0), color: 0xf0f5fa, metal: 0.2, rough: 0.35 }, { geo: cyl(0.52, 0.52, 0.06, 14), m: M4(0, 0.44, 0), color: 0x8ae4ff, glow: 1.6 }, ...[-1, 1].map((q) => ({ geo: box, m: M4(q * 1.24, 1.95, 0, 0.07, 3.0, 0.12), color: 0xf0f5fa, metal: 0.4, rough: 0.3 })), { geo: box, m: M4(0, 0.5, 0, 2.55, 0.08, 0.14), color: 0xf0f5fa, metal: 0.4, rough: 0.3 }]),
  pool: () => mergeParts([{ geo: new THREE.TorusGeometry(2.9, 0.24, 6, 36), m: M4(0, 0.36, 0, 1, 1, 1.35, Math.PI / 2), color: 0xf4f8fc, metal: 0.05, rough: 0.35 }, { geo: cyl(3.02, 3.12, 0.4, 36), m: M4(0, 0.17, 0), color: 0xdce6f0, metal: 0.05, rough: 0.5 }, { geo: cyl(2.75, 2.75, 0.02, 36), m: M4(0, 0.42, 0), color: 0x2a9cc4, metal: 0.55, rough: 0.06 }, { geo: new THREE.TorusGeometry(2.72, 0.05, 5, 36), m: M4(0, 0.44, 0, 1, 1, 1, Math.PI / 2), color: 0x7ae0ff, glow: 1.4 }, { geo: cyl(0.35, 0.6, 0.35, 14), m: M4(0, 0.55, 0), color: 0xf4f8fc, metal: 0.05, rough: 0.35 }]),
};

/** Chỉ dựng thực thể trong bán kính quanh người chơi; cập nhật khi đi đủ xa. */
class Scatter {
  constructor(scene, meshes, items, radius, cap, opt = {}) {
    this.items = items; this.r = radius; this.min2 = (opt.min || 0) ** 2; this.cap = cap; this.last = new THREE.Vector3(1e9, 0, 0); this.cells = new Map(); const C = (this.C = 60);
    items.forEach((it, k) => { const key = Math.floor(it.x / C) * 1000 + Math.floor(it.z / C); let a = this.cells.get(key); if (!a) this.cells.set(key, (a = [])); a.push(it); });
    this.meshes = meshes.map(([g, m, o = {}]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.castShadow = o.cast ?? true; im.receiveShadow = o.recv ?? true; if (opt.refl) im.layers.enable(1); if (o.color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); scene.add(im); return im; });
  }
  update(p, force) {
    if (!force && this.last.distanceToSquared(p) < 400) return; this.last.copy(p); const C = this.C, R = this.r, cx = Math.floor(p.x / C), cz = Math.floor(p.z / C), q = Math.ceil(R / C); let n = 0; const m0 = this.meshes[0];
    // quét từ trong ra ngoài để khi đầy thì ưu tiên vật gần
    for (let ring = 0; ring <= q && n < this.cap; ring++) for (let i = -ring; i <= ring && n < this.cap; i++) for (let j = -ring; j <= ring; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const a = this.cells.get((cx + i) * 1000 + cz + j); if (!a) continue; for (const it of a) { if (n >= this.cap) break; const d2 = (it.x - p.x) ** 2 + (it.z - p.z) ** 2; if (d2 > R * R || d2 < this.min2) continue; m0.instanceMatrix.array.set(it.m, n * 16); if (m0.instanceColor) m0.instanceColor.array.set(it.c, n * 3); n++; } }
    for (const m of this.meshes) { if (m !== m0) m.instanceMatrix.array.set(m0.instanceMatrix.array.subarray(0, n * 16)); m.count = n; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
const item = (x, y, z, ry = 0, s = 1, c) => ({ x, z, m: M4(x, y, z, s, s, s, 0, ry, 0).elements, c });

export class Props {
  constructor(scene, city) {
    const pm = (this.mat = propMaterial('prop')); const S = (this.sc = []); const r = mulberry(99), st = (city.street = planStreet(city));
    S.push(new Scatter(scene, [[PROP_GEO.lamp(), pm]], city.lamps.map(([x, z, a]) => item(x, 0.18, z, a)), 420, 620, { refl: true }));
    const cone = new THREE.CylinderGeometry(0.35, 4.2, 7.2, 14, 1, true); cone.translate(0, -3.6, 0);
    S.push(new Scatter(scene, [[cone, beamMaterial(0.085), { cast: false, recv: false }]], city.lamps.map(([x, z, a]) => item(x + Math.cos(a) * 1.6, 7.5, z - Math.sin(a) * 1.6, a)), 170, 130));
    const trees = [[], [], []]; for (const [x, y, z, s, t] of city.trees) trees[t].push(item(x, y, z, r() * TAU, s * (t ? 1.25 : 1.15)));
    // Gần: tán lá đầy đủ; xa: tán rút gọn, thân đơn giản
    const folM = [foliageMaterial(leafTex(0), 0.05, 256), foliageMaterial(leafTex(1), 0.06), foliageMaterial(leafTex(2), 0.34)], far = PROP_GEO.trunkFar(), NEAR = 120;
    for (const [k, trunk, cap] of [[0, 'trunk', 420], [1, 'trunk1', 900], [2, 'trunk2', 900]]) { S.push(new Scatter(scene, [[foliageGeo(k), folM[k]], [PROP_GEO[trunk](), pm]], trees[k], NEAR, 260, { refl: true })); S.push(new Scatter(scene, [[foliageGeo(k, true), folM[k]], [k ? far : PROP_GEO.trunk(), pm]], trees[k], 560, cap, { min: NEAR, refl: k !== 1 })); }
    // Vỉa hè: bồn hoa, cỏ, cà phê, bảng hologram, đài phun nước
    const at = (a) => a.map(([x, y, z, ry = 0, s = 1]) => item(x, y, z, ry, s)), flora = foliageMaterial(floraTex(), 0.10, 256), noCast = { cast: false };
    S.push(new Scatter(scene, [[PROP_GEO.planter(), pm, noCast]], at(st.planters), 300, 420)); S.push(new Scatter(scene, [[planterFlora(), flora, noCast]], at(st.planters), 170, 170)); S.push(new Scatter(scene, [[tuftFlora(), flora, noCast]], at(st.tufts), 85, 1700));
    S.push(new Scatter(scene, [[PROP_GEO.cafe(), pm]], at(st.cafes), 230, 140)); S.push(new Scatter(scene, [[PROP_GEO.pool(), pm]], st.pools.map(([x, y, z, s]) => item(x, y, z, 0, s)), 420, 24, { refl: true }));
    const hp = st.holos.map(([x, y, z, ry, k]) => item(x, y, z, ry, 1, [(k + 0.5) / 4, 1, 1])), panel = new THREE.PlaneGeometry(2.4, 2.4); panel.translate(0, 2.1, 0); S.push(new Scatter(scene, [[PROP_GEO.holoPost(), pm]], hp, 260, 120)); S.push(new Scatter(scene, [[panel, holoPanelMaterial(city.mats.sign.uniforms.map.value), { color: true, cast: false, recv: false }]], hp, 260, 120, { refl: true }));
    S.push(new Scatter(scene, [[jetGeo(), jetMaterial(), { cast: false, recv: false }]], st.jets.map(([x, y, z, h]) => item(x, y, z, x, h)), 520, 200, { refl: true }));
    for (const k of ['bench', 'umbrella', 'stall']) { const its = city.props.filter((p) => p[0] === k).map(([, x, y, z, a]) => item(x, y, z, a)); if (its.length) S.push(new Scatter(scene, [[PROP_GEO[k](), pm]], its, 260, 160)); }
    const LC = [[0.35, 0.75, 1], [1, 0.78, 0.4], [0.8, 0.93, 1], [0.1, 0.7, 1]];
    S.push(new Scatter(scene, [[PROP_GEO.lantern(), pm, { color: true, cast: false }]], city.lanterns.map(([x, y, z, c]) => item(x, y, z, 0, 1, LC[c] || LC[0])), 300, 420, { refl: true }));
    // Đèn báo hàng không trên nóc nhà
    const bp = new Float32Array(city.beacons.flat()); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); this.beaconGeo = bg;
    for (const [x, z] of city.lamps) city.emitters.push([x, 6.8, z, 0xdcecff, 1]);
  }
  update(p) { for (const s of this.sc) s.update(p); }
}
export { box as unitBox, cyl, sph };
