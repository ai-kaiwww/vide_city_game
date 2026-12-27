import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { beamMaterial } from '../gfx/materials.js';
import { mergeParts, M4 } from './geo.js';
import { mulberry, TAU } from '../core/util.js';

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
function foliageMaterial(tex, glow) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  return patch(m, 'fol' + glow, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aW; uniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed=position; { vec4 wp=vec4(0.,0.,0.,1.);
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
        #endif
        float t=uTime*1.25+wp.x*.13+wp.z*.17; transformed.xz+=vec2(sin(t)+.4*sin(t*2.7+position.y),cos(t*.8)+.4*sin(t*2.1+position.x))*aW*.11; transformed.y+=sin(t*1.9+position.x*2.)*aW*.05; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n normal=normalize(vNormal);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*(${glow.toFixed(2)}*uNight+.10*(1.-uNight)*uFogB);`);
  });
}
function leafTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const r = mulberry(kind + 3);
  if (kind === 0) { // lá dừa: gân giữa + lá chét
    g.translate(0, 128); for (let k = 0; k < 46; k++) { const x = 6 + k * 5.3, L = Math.sin(Math.min(1, (k + 4) / 46) * Math.PI) * 104 + 16; for (const s of [-1, 1]) { g.strokeStyle = `hsl(${88 + r() * 24},${46 + r() * 16}%,${46 + r() * 26}%)`; g.lineWidth = 4.4; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 16, s * L * 0.55, x + 30, s * L); g.stroke(); } } g.strokeStyle = '#a8b070'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(250, 0); g.stroke();
  } else for (let k = 0; k < 230; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(r() * TAU); g.fillStyle = kind === 1 ? `hsl(${84 + r() * 34},${42 + r() * 22}%,${44 + r() * 32}%)` : `hsl(${318 + r() * 28},${70 + r() * 25}%,${66 + r() * 24}%)`; g.beginPath(); g.ellipse(0, 0, kind === 1 ? 14 : 10, kind === 1 ? 6 : 8, 0, 0, 7); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function foliageGeo(kind) {
  const P = [], N = [], U = [], C = [], W = [], I = []; const r = mulberry(kind * 11 + 5); let n = 0;
  if (kind === 0) { for (let f = 0; f < 15; f++) { const a = f / 15 * TAU + r() * 0.3, L = r.range(3.3, 4.4), up = r.range(0.2, 1.0), w = 0.78, ca = Math.cos(a), sa = Math.sin(a), S = 6; for (let k = 0; k <= S; k++) { const t = k / S, x = L * t * (1 - 0.18 * t), y = 7.6 + up * Math.sin(t * 1.7) * 1.25 - t * t * (2.7 - up); for (const s of [-1, 1]) { const dr = Math.abs(s) * 0.22 * t; P.push(ca * x - sa * s * w, y - dr - 0.12, sa * x + ca * s * w); N.push(ca * 0.3, 0.9, sa * 0.3); U.push(t, s * 0.5 + 0.5); const b = 0.65 + 0.5 * t; C.push(b, b, b); W.push(0.4 + t * 2.4); } if (k < S) { const q = n + k * 2; I.push(q, q + 1, q + 3, q, q + 3, q + 2); } } n += (S + 1) * 2; } }
  else { const cards = 40; for (let f = 0; f < cards; f++) { const a = r() * TAU, v = r.range(-0.55, 1), rr = Math.sqrt(1 - v * v * 0.8) * r.range(0.55, 1), cx = Math.cos(a) * rr * 2.05, cy = 4.55 + v * (kind === 2 ? 1.15 : 1.7), cz = Math.sin(a) * rr * 2.05, s = r.range(0.95, 1.5); const e = new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), ux = new THREE.Vector3(s, 0, 0).applyEuler(e), uy = new THREE.Vector3(0, s, 0).applyEuler(e); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = cx + ux.x * i + uy.x * j, y = cy + ux.y * i + uy.y * j, z = cz + ux.z * i + uy.z * j; P.push(x, y, z); const l = Math.hypot(x, (y - 3.8) * 1.1, z) || 1; N.push(x / l, (y - 3.8) / l, z / l); U.push(i * 0.5 + 0.5, j * 0.5 + 0.5); const b = 0.45 + 0.6 * Math.min(1, Math.max(0, (y - 2.8) / 3.4)); C.push(b, b, b); W.push(1.1); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); return g;
}
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), box = new THREE.BoxGeometry(1, 1, 1), sph = (n = 10) => new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7));

const PROP_GEO = {
  lamp: () => mergeParts([
    { geo: cyl(0.09, 0.16, 7.4), m: M4(0, 3.7, 0), color: 0x2a2d3a, metal: 0.8, rough: 0.35 }, { geo: cyl(0.3, 0.36, 0.5), m: M4(0, 0.25, 0), color: 0x1c1e28, metal: 0.7 }, { geo: box, m: M4(1.25, 7.55, 0, 2.7, 0.1, 0.22, 0, 0, 0.1), color: 0x2a2d3a, metal: 0.8, rough: 0.3 },
    { geo: box, m: M4(1.55, 7.5, 0, 1.9, 0.05, 0.16, 0, 0, 0.1), color: 0xffdcae, glow: 2.4 }, { geo: box, m: M4(0.13, 2.6, 0, 0.05, 3.2, 0.05), color: 0x18d8ff, glow: 1.3 }]),
  bench: () => mergeParts([{ geo: box, m: M4(0, 0.45, 0, 2.2, 0.1, 0.55), color: 0xd8d4e4, metal: 0.2 }, { geo: box, m: M4(0, 0.2, 0, 1.7, 0.4, 0.3), color: 0x24242e }, { geo: box, m: M4(0, 0.38, 0.29, 2.1, 0.04, 0.03), color: 0xff2d8a, glow: 1.6 }]),
  umbrella: () => mergeParts([{ geo: new THREE.ConeGeometry(1.7, 0.55, 10), m: M4(0, 2.45, 0), color: 0xff5a8a, metal: 0, rough: 0.8 }, { geo: new THREE.ConeGeometry(1.2, 0.42, 10), m: M4(0, 2.56, 0), color: 0xfff2e6, metal: 0, rough: 0.8 }, { geo: cyl(0.04, 0.04, 2.6, 6), m: M4(0, 1.3, 0), color: 0xdddddd }, { geo: box, m: M4(1, 0.28, 0, 0.7, 0.1, 1.9), color: 0x35d8d0, metal: 0 }, { geo: box, m: M4(1, 0.52, -0.8, 0.7, 0.1, 0.8, -0.9), color: 0x35d8d0, metal: 0 }]),
  stall: () => mergeParts([{ geo: box, m: M4(0, 0.55, 0, 2.6, 1.1, 1.2), color: 0x8a3a3a, rough: 0.6 }, { geo: box, m: M4(0, 1.13, 0, 2.8, 0.08, 1.4), color: 0xd8c8a8 }, { geo: box, m: M4(0, 2.5, 0.2, 3.1, 0.08, 2.1, 0.16), color: 0xe8483a, metal: 0, rough: 0.8 }, { geo: box, m: M4(0, 2.36, 1.18, 3, 0.3, 0.05), color: 0xffb050, glow: 1.6 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(-1.3, 1.25, 0.6), color: 0x444444 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(1.3, 1.25, 0.6), color: 0x444444 }, { geo: sph(8), m: M4(-0.6, 1.3, 0, 0.26, 0.2, 0.26), color: 0xffc070, glow: 0.5 }, { geo: sph(8), m: M4(0.5, 1.3, 0.1, 0.3, 0.2, 0.3), color: 0x9ad070 }]),
  lantern: () => mergeParts([{ geo: sph(9), m: M4(0, 0, 0, 0.36, 0.44, 0.36), color: 0xffffff, paint: 1, glow: 1.25 }, { geo: cyl(0.12, 0.12, 0.12, 8), m: M4(0, 0.44, 0), color: 0x3a2020 }, { geo: cyl(0.03, 0.05, 0.4, 5), m: M4(0, -0.6, 0), color: 0xffcc66, glow: 0.8 }]),
  trunk: () => { const p = []; for (let k = 0; k < 6; k++) p.push({ geo: cyl(0.13 - k * 0.006, 0.155 - k * 0.006, 1.34, 8), m: M4(Math.sin(k * 0.32) * 0.16 - 0.1, 0.62 + k * 1.24, 0), color: k % 2 ? 0x8a6a50 : 0x7a5a44, metal: 0, rough: 0.95 }); return mergeParts(p); },
  trunk2: () => mergeParts([{ geo: cyl(0.14, 0.26, 3.4, 7), m: M4(0, 1.7, 0), color: 0x5c4438, metal: 0, rough: 0.95 }, { geo: cyl(0.06, 0.12, 2, 5), m: M4(0.5, 3.8, 0.1, 1, 1, 1, 0, 0, -0.7), color: 0x5c4438, metal: 0, rough: 0.95 }, { geo: cyl(0.06, 0.12, 2, 5), m: M4(-0.4, 3.8, 0.3, 1, 1, 1, 0.4, 0, 0.6), color: 0x5c4438, metal: 0, rough: 0.95 }]),
};

/** Chỉ dựng thực thể trong bán kính quanh người chơi; cập nhật khi đi đủ xa. */
class Scatter {
  constructor(scene, meshes, items, radius, cap, opt = {}) {
    this.items = items; this.r = radius; this.cap = cap; this.last = new THREE.Vector3(1e9, 0, 0); this.cells = new Map(); const C = (this.C = 60);
    items.forEach((it, k) => { const key = Math.floor(it.x / C) * 1000 + Math.floor(it.z / C); let a = this.cells.get(key); if (!a) this.cells.set(key, (a = [])); a.push(it); });
    this.meshes = meshes.map(([g, m, o = {}]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.castShadow = o.cast ?? true; im.receiveShadow = o.recv ?? true; if (opt.refl) im.layers.enable(1); if (o.color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); scene.add(im); return im; });
  }
  update(p, force) {
    if (!force && this.last.distanceToSquared(p) < 400) return; this.last.copy(p); const C = this.C, R = this.r, cx = Math.floor(p.x / C), cz = Math.floor(p.z / C), q = Math.ceil(R / C); let n = 0; const m0 = this.meshes[0];
    // quét từ trong ra ngoài để khi đầy thì ưu tiên vật gần
    for (let ring = 0; ring <= q && n < this.cap; ring++) for (let i = -ring; i <= ring && n < this.cap; i++) for (let j = -ring; j <= ring; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const a = this.cells.get((cx + i) * 1000 + cz + j); if (!a) continue; for (const it of a) { if (n >= this.cap) break; if ((it.x - p.x) ** 2 + (it.z - p.z) ** 2 > R * R) continue; m0.instanceMatrix.array.set(it.m, n * 16); if (m0.instanceColor) m0.instanceColor.array.set(it.c, n * 3); n++; } }
    for (const m of this.meshes) { if (m !== m0) m.instanceMatrix.array.set(m0.instanceMatrix.array.subarray(0, n * 16)); m.count = n; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
const item = (x, y, z, ry = 0, s = 1, c) => ({ x, z, m: M4(x, y, z, s, s, s, 0, ry, 0).elements, c });

export class Props {
  constructor(scene, city) {
    const pm = (this.mat = propMaterial('prop')); const S = (this.sc = []); const r = mulberry(99);
    S.push(new Scatter(scene, [[PROP_GEO.lamp(), pm]], city.lamps.map(([x, z, a]) => item(x, 0.18, z, a)), 420, 620, { refl: true }));
    const cone = new THREE.CylinderGeometry(0.35, 4.2, 7.2, 14, 1, true); cone.translate(0, -3.6, 0);
    S.push(new Scatter(scene, [[cone, beamMaterial(0.085), { cast: false, recv: false }]], city.lamps.map(([x, z, a]) => item(x + Math.cos(a) * 1.6, 7.5, z - Math.sin(a) * 1.6, a)), 170, 130));
    const trees = [[], [], []]; for (const [x, y, z, s, t] of city.trees) trees[t].push(item(x, y, z, r() * TAU, s * (t ? 1.25 : 1.15)));
    const folG = [0, 1, 2].map(foliageGeo), folM = [foliageMaterial(leafTex(0), 0.05), foliageMaterial(leafTex(1), 0.06), foliageMaterial(leafTex(2), 0.42)];
    S.push(new Scatter(scene, [[folG[0], folM[0]], [PROP_GEO.trunk(), pm]], trees[0], 700, 500, { refl: true })); const t2 = PROP_GEO.trunk2();
    S.push(new Scatter(scene, [[folG[1], folM[1]], [t2, pm]], trees[1], 620, 640, { refl: false })); S.push(new Scatter(scene, [[folG[2], folM[2]], [t2, pm]], trees[2], 620, 640, { refl: true }));
    for (const k of ['bench', 'umbrella', 'stall']) { const its = city.props.filter((p) => p[0] === k).map(([, x, y, z, a]) => item(x, y, z, a)); if (its.length) S.push(new Scatter(scene, [[PROP_GEO[k](), pm]], its, 260, 160)); }
    const LC = [[1, 0.13, 0.06], [1, 0.5, 0.08], [1, 0.12, 0.45], [0.1, 0.75, 1]];
    S.push(new Scatter(scene, [[PROP_GEO.lantern(), pm, { color: true, cast: false }]], city.lanterns.map(([x, y, z, c]) => item(x, y, z, 0, 1, LC[c] || LC[0])), 300, 420, { refl: true }));
    // Đèn báo hàng không trên nóc nhà
    const bp = new Float32Array(city.beacons.flat()); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); this.beaconGeo = bg;
    for (const [x, z] of city.lamps) city.emitters.push([x, 6.8, z, 0xffd0a0, 1]);
  }
  update(p) { for (const s of this.sc) s.update(p); }
}
export { box as unitBox, cyl, sph };
