import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { beamMaterial } from '../gfx/materials.js';
import { mergeParts, M4 } from './geo.js';
import { mulberry, TAU } from '../core/util.js';
import { foliageMaterial, barkMaterial, foliageGeo, trunkGeo, leafTex } from './trees.js';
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
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), box = new THREE.BoxGeometry(1, 1, 1), sph = (n = 10) => new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7));

const PROP_GEO = {
  lamp: () => mergeParts([
    { geo: cyl(0.09, 0.16, 7.4), m: M4(0, 3.7, 0), color: 0xe4ecf4, metal: 0.4, rough: 0.3 }, { geo: cyl(0.3, 0.36, 0.5), m: M4(0, 0.25, 0), color: 0xb8c8d8, metal: 0.5 }, { geo: box, m: M4(1.25, 7.55, 0, 2.7, 0.1, 0.22, 0, 0, 0.1), color: 0xe4ecf4, metal: 0.4, rough: 0.3 },
    { geo: box, m: M4(1.55, 7.5, 0, 1.9, 0.05, 0.16, 0, 0, 0.1), color: 0xf2f8ff, glow: 2.4 }, { geo: box, m: M4(0.13, 2.6, 0, 0.05, 3.2, 0.05), color: 0x18d8ff, glow: 1.3 }]),
  bench: () => mergeParts([{ geo: box, m: M4(0, 0.45, 0, 2.2, 0.1, 0.55), color: 0xd8d4e4, metal: 0.2 }, { geo: box, m: M4(0, 0.2, 0, 1.7, 0.4, 0.3), color: 0xb4c4d4 }, { geo: box, m: M4(0, 0.38, 0.29, 2.1, 0.04, 0.03), color: 0x35c8ff, glow: 1.6 }]),
  umbrella: () => mergeParts([{ geo: new THREE.ConeGeometry(1.7, 0.55, 10), m: M4(0, 2.45, 0), color: 0x58b4f8, metal: 0, rough: 0.8 }, { geo: new THREE.ConeGeometry(1.2, 0.42, 10), m: M4(0, 2.56, 0), color: 0xfff2e6, metal: 0, rough: 0.8 }, { geo: cyl(0.04, 0.04, 2.6, 6), m: M4(0, 1.3, 0), color: 0xdddddd }, { geo: box, m: M4(1, 0.28, 0, 0.7, 0.1, 1.9), color: 0x35d8d0, metal: 0 }, { geo: box, m: M4(1, 0.52, -0.8, 0.7, 0.1, 0.8, -0.9), color: 0x35d8d0, metal: 0 }]),
  stall: () => mergeParts([{ geo: box, m: M4(0, 0.55, 0, 2.6, 1.1, 1.2), color: 0xdce8f2, rough: 0.6 }, { geo: box, m: M4(0, 1.13, 0, 2.8, 0.08, 1.4), color: 0xd8c8a8 }, { geo: box, m: M4(0, 2.5, 0.2, 3.1, 0.08, 2.1, 0.16), color: 0x4aa4f0, metal: 0, rough: 0.8 }, { geo: box, m: M4(0, 2.36, 1.18, 3, 0.3, 0.05), color: 0xffb050, glow: 1.6 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(-1.3, 1.25, 0.6), color: 0x444444 }, { geo: cyl(0.04, 0.04, 2.5, 5), m: M4(1.3, 1.25, 0.6), color: 0x444444 }, { geo: sph(8), m: M4(-0.6, 1.3, 0, 0.26, 0.2, 0.26), color: 0xffc070, glow: 0.5 }, { geo: sph(8), m: M4(0.5, 1.3, 0.1, 0.3, 0.2, 0.3), color: 0x9ad070 }]),
  lantern: () => mergeParts([{ geo: sph(9), m: M4(0, 0, 0, 0.36, 0.44, 0.36), color: 0xffffff, paint: 1, glow: 1.25 }, { geo: cyl(0.12, 0.12, 0.12, 8), m: M4(0, 0.44, 0), color: 0x3a2020 }, { geo: cyl(0.03, 0.05, 0.4, 5), m: M4(0, -0.6, 0), color: 0xffcc66, glow: 0.8 }]),
  // bồn cây ven đường: viền trắng, đất, dải đèn phía lòng đường
  planter: () => mergeParts([...[-1, 1].map((q) => ({ geo: box, m: M4(0, 0.13, q * 0.62, STRIP_L, 0.34, 0.14), color: 0xf0f5fa, metal: 0.05, rough: 0.45 })), ...[-1, 1].map((q) => ({ geo: box, m: M4(q * (STRIP_L / 2 - 0.07), 0.13, 0, 0.14, 0.34, 1.1), color: 0xf0f5fa, metal: 0.05, rough: 0.45 })), { geo: box, m: M4(0, 0.09, 0, STRIP_L - 0.2, 0.2, 1.1), color: 0x24401c, metal: 0, rough: 1 }, { geo: box, m: M4(0, 0.17, 0.70, STRIP_L - 0.3, 0.05, 0.02), color: 0x5ad4ff, glow: 1.1 }]),
  cafe: () => mergeParts([-1.05, 1.05].flatMap((X, k) => [{ geo: new THREE.ConeGeometry(1.25, 0.5, 8, 1, true), m: M4(X, 2.62, 0), color: k ? 0xf6fafd : 0x6cc0f8, metal: 0, rough: 0.8 }, { geo: new THREE.ConeGeometry(1.2, 0.4, 8, 1, true), m: M4(X, 2.55, 0, 1, -1, 1), color: 0xe4eef6, metal: 0, rough: 0.9 }, { geo: cyl(0.035, 0.035, 2.6, 6), m: M4(X, 1.3, 0), color: 0xe8eef4, metal: 0.5 }, { geo: cyl(0.44, 0.44, 0.05, 14), m: M4(X, 0.74, 0), color: 0xfafcfe, metal: 0.1, rough: 0.2 }, { geo: cyl(0.2, 0.26, 0.05, 10), m: M4(X, 0.03, 0), color: 0xb8c8d8 }, { geo: cyl(0.05, 0.06, 0.1, 8), m: M4(X + 0.18, 0.81, 0.1), color: 0x7a4a2a, metal: 0 }, { geo: cyl(0.05, 0.05, 0.16, 8), m: M4(X - 0.16, 0.84, -0.12), color: 0x9adcf8, glow: 0.25 }, ...[0.4, 2.5, 4.6].flatMap((a) => { const x = X + Math.cos(a) * 0.82, z = Math.sin(a) * 0.82; return [{ geo: cyl(0.2, 0.18, 0.07, 10), m: M4(x, 0.46, z), color: k ? 0x58b8f0 : 0xf2f6fa, metal: 0, rough: 0.6 }, { geo: cyl(0.03, 0.05, 0.44, 6), m: M4(x, 0.22, z), color: 0xc8d4e0, metal: 0.6 }, { geo: box, m: M4(X + Math.cos(a) * 1.02, 0.72, z * 1.24, 0.05, 0.36, 0.34, 0, -a), color: k ? 0x58b8f0 : 0xf2f6fa, metal: 0, rough: 0.6 }]; })])),
  holoPost: () => mergeParts([{ geo: cyl(0.62, 0.72, 0.42, 14), m: M4(0, 0.21, 0), color: 0xf0f5fa, metal: 0.2, rough: 0.35 }, { geo: cyl(0.52, 0.52, 0.06, 14), m: M4(0, 0.44, 0), color: 0x8ae4ff, glow: 1.6 }, ...[-1, 1].map((q) => ({ geo: box, m: M4(q * 1.24, 1.95, 0, 0.07, 3.0, 0.12), color: 0xf0f5fa, metal: 0.4, rough: 0.3 })), { geo: box, m: M4(0, 0.5, 0, 2.55, 0.08, 0.14), color: 0xf0f5fa, metal: 0.4, rough: 0.3 }]),
  pool: () => mergeParts([{ geo: new THREE.TorusGeometry(2.9, 0.24, 6, 36), m: M4(0, 0.36, 0, 1, 1, 1.35, Math.PI / 2), color: 0xf4f8fc, metal: 0.05, rough: 0.35 }, { geo: cyl(3.02, 3.12, 0.4, 36), m: M4(0, 0.17, 0), color: 0xdce6f0, metal: 0.05, rough: 0.5 }, { geo: cyl(2.75, 2.75, 0.02, 36), m: M4(0, 0.42, 0), color: 0x2a9cc4, metal: 0.55, rough: 0.06 }, { geo: new THREE.TorusGeometry(2.72, 0.05, 5, 36), m: M4(0, 0.44, 0, 1, 1, 1, Math.PI / 2), color: 0x7ae0ff, glow: 1.4 }, { geo: cyl(0.35, 0.6, 0.35, 14), m: M4(0, 0.55, 0), color: 0xf4f8fc, metal: 0.05, rough: 0.35 }]),
};

/** Chỉ dựng thực thể trong bán kính quanh người chơi; cập nhật khi đi đủ xa. */
class Scatter {
  constructor(scene, meshes, items, radius, cap, opt = {}) {
    this.items = items; this.r = radius; this.min2 = (opt.min || 0) ** 2; this.step2 = (opt.step || 20) ** 2; this.cap = cap; this.last = new THREE.Vector3(1e9, 0, 0); this.cells = new Map(); const C = (this.C = 60);
    items.forEach((it, k) => { const key = Math.floor(it.x / C) * 1000 + Math.floor(it.z / C); let a = this.cells.get(key); if (!a) this.cells.set(key, (a = [])); a.push(it); });
    this.meshes = meshes.map(([g, m, o = {}]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.castShadow = o.cast ?? true; im.receiveShadow = o.recv ?? true; if (opt.refl) im.layers.enable(1); if (o.color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); scene.add(im); return im; });
  }
  update(p, force) {
    if (!force && this.last.distanceToSquared(p) < this.step2) return; this.last.copy(p); const C = this.C, R = this.r, cx = Math.floor(p.x / C), cz = Math.floor(p.z / C), q = Math.ceil(R / C); let n = 0; const m0 = this.meshes[0];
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
    const trees = [[], [], [], []]; for (const [x, y, z, s, t] of city.trees) trees[t].push(item(x, y, z, r() * TAU, s * (t ? 1.25 : 1.15)));
    // Ba mức: cận cảnh đủ cành lá, gần, xa. Vành cận cảnh cập nhật dày hơn để không thấy cây "nhảy" hình
    const folM = [foliageMaterial(leafTex(0), 0.05), foliageMaterial(leafTex(1), 0.06), foliageMaterial(leafTex(2), 0.34), foliageMaterial(leafTex(3), 1.15)], bk = barkMaterial(), HERO = 36, NEAR = 130;
    for (const [k, cap, nc] of [[0, 420, 160], [1, 900, 240], [2, 900, 240], [3, 300, 110]]) for (const [lvl, R, c, opt] of [[0, HERO, 34, { step: 7, refl: true }], [1, NEAR, nc, { step: 7, min: HERO, refl: true }], [2, 560, cap, { min: NEAR - 14, refl: k !== 1 }]]) S.push(new Scatter(scene, [[foliageGeo(k, lvl), folM[k]], [trunkGeo(k, lvl), bk]], trees[k], R, c, opt));
    for (const k of [4, 5]) { const its = city.shrubs.filter((q) => q[4] === k).map(([x, y, z, s]) => item(x, y, z, r() * TAU, s)); S.push(new Scatter(scene, [[foliageGeo(k, 0), folM[k - 3]]], its, 34, 90, { step: 7 }), new Scatter(scene, [[foliageGeo(k, 1), folM[k - 3]]], its, 190, 420, { step: 7, min: 34 })); } city.barkM = bk;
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
