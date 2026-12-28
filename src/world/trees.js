import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { mulberry, TAU } from '../core/util.js';

/** Loài cây: 0 dừa, 1 cây tán xanh, 2 cây hoa trắng – xanh, 3 liễu phát sáng, 4 bụi xanh, 5 bụi hoa, 6 dây leo rủ. */
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- vật liệu
export function foliageMaterial(tex, glow, px = 512) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  return patch(m, 'fol' + glow + px, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aW; uniform float uTime; varying float vTint;')
      .replace('#include <begin_vertex>', `vec3 transformed=position; { vec4 wp=vec4(0.,0.,0.,1.);
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
        #endif
        vTint=fract(wp.x*.0713+wp.z*.1137+wp.y*.031); float t=uTime*1.25+wp.x*.13+wp.z*.17; transformed.xz+=vec2(sin(t)+.4*sin(t*2.7+position.y),cos(t*.8)+.4*sin(t*2.1+position.x))*aW*.11; transformed.y+=sin(t*1.9+position.x*2.)*aW*.05; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vTint;').replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n normal=normalize(vNormal);`)
      // mỗi cây một sắc lá hơi khác nhau: ngả vàng, ngả lam, đậm, nhạt
      .replace('#include <color_fragment>', `#include <color_fragment>\n { float h=vTint*2.-1.; diffuseColor.rgb*=vec3(1.+.16*h,1.+.03*h,1.-.18*h)*(.90+.20*fract(vTint*7.3)); }`)
      // giữ độ dày tán lá khi nhìn xa, và tan dần khi máy quay chui vào tán
      .replace('#include <alphatest_fragment>', `{ vec2 du=max(abs(dFdx(vMapUv)),abs(dFdy(vMapUv)))*${px}.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(du,du),1e-6)))*.34; float cd=length(vFogV); if(cd<3.4&&h21(floor(gl_FragCoord.xy))>smoothstep(1.3,3.4,cd)) discard; }\n#include <alphatest_fragment>`)
      // nắng xuyên qua lá
      .replace('#include <emissivemap_fragment>', `{ vec3 fv=vFogV*mat3(viewMatrix); float bk=pow(max(dot(normalize(fv),uSunDir),0.),2.); totalEmissiveRadiance+=diffuseColor.rgb*(${glow.toFixed(2)}*uNight*(.75+.25*sin(uTime*.9+vTint*20.))+(1.-uNight)*uSunLit*(.035+.20*bk)*citySun(cameraPosition+fv,vec3(0.))); }`);
  });
}
/** Vỏ cây: thớ dọc nứt nẻ, rêu ở gốc; dừa thì có ngấn vòng. */
export function barkMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  return patch(m, 'bark', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aB; varying vec2 vB;').replace('#include <color_vertex>', '#include <color_vertex>\n vB=aB;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vB;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n { float ring=step(10.,vB.y); float y=vB.y-ring*20.; float a=texture2D(uNoise,vec2(vB.x*.55,y*.10)).a, b=texture2D(uNoise,vec2(vB.x*1.7,y*.34)).b; float g=mix(smoothstep(.02,.34,a)*.62+b*.55,.62+.45*smoothstep(.0,.28,fract(y*2.6))*smoothstep(1.,.75,fract(y*2.6)),ring); diffuseColor.rgb*=.38+.78*g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.14,.04),smoothstep(.55,.0,y)*smoothstep(.4,.6,b)*.7*(1.-ring)); }`);
  });
}

// ---------------------------------------------------------------- ảnh lá vẽ bằng canvas
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const finish = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Một chiếc lá hai nửa sáng – tối có gân giữa. */
function leaf(g, x, y, a, L, w, h, s, l) {
  g.save(); g.translate(x, y); g.rotate(a); for (const k of [-1, 1]) { g.fillStyle = `hsl(${h},${s}%,${l + (k > 0 ? 6 : -4)}%)`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, k * w * 1.15, L * 0.7, k * w * 0.85, L, 0); g.closePath(); g.fill(); }
  g.strokeStyle = `hsla(${h - 14},${s}%,${Math.min(92, l + 24)}%,.55)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.92, 0); g.stroke(); g.restore();
}
function flower(g, x, y, R, r) { const a0 = r() * TAU, li = 86 + r() * 9, hue = 204 + r() * 14, sat = 35 + r() * 55; for (let p = 0; p < 5; p++) { const a = a0 + p * TAU / 5; g.fillStyle = `hsl(${hue},${sat}%,${li + r() * 4}%)`; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.58, y + Math.sin(a) * R * 0.58, R * 0.6, R * 0.42, a, 0, 7); g.fill(); g.strokeStyle = `hsla(${hue},70%,70%,.5)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.stroke(); } g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x, y, R * 0.2, 0, 7); g.fill(); }
export function leafTex(kind) {
  const r = mulberry(kind * 17 + 3);
  if (kind === 0) { // tàu dừa: sống lá giữa, lá chét thon rủ về ngọn
    const [c, g] = canvas(512, 256); for (let k = 0; k < 58; k++) { const t = k / 57, x = 8 + t * 478, L = (Math.sin(Math.min(1, t * 0.92 + 0.10) * Math.PI) ** 0.6) * 118 + 8; for (const s of [-1, 1]) { const a = s * (1.12 - t * 0.62 + (r() - 0.5) * 0.12); leaf(g, x, 128, a, L / Math.max(0.55, Math.abs(Math.sin(a))) * 0.94, 5.6, 92 + r() * 22, 44 + r() * 14, 24 + t * 12 + r() * 9); } } g.strokeStyle = '#9aa85c'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 128); g.lineTo(300, 128); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(290, 128); g.lineTo(508, 128); g.stroke(); return finish(c);
  }
  if (kind === 3 || kind === 6) { // nhành rủ: 4 sợi dọc mọc lá nhỏ
    const [c, g] = canvas(256, 512); for (let q = 0; q < 5; q++) { const x0 = 28 + q * 50, ph = r() * 6; g.strokeStyle = kind === 3 ? '#a8cfe0' : '#5a7a3a'; g.lineWidth = 2.6; g.beginPath(); for (let y = 0; y <= 500; y += 10) { const x = x0 + Math.sin(y * 0.013 + ph) * 10; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); const end = 400 + r() * 100; for (let y = 6; y < end; y += 12) { const x = x0 + Math.sin(y * 0.013 + ph) * 10, f = 1 - y / 640; for (const s of [-1, 1]) { const a = Math.PI / 2 - s * (0.75 + r() * 0.4), L = (kind === 3 ? 25 : 30) * f + r() * 8; if (kind === 3) leaf(g, x, y, a, L, 5.2, 196 + r() * 16, 52 + r() * 30, 74 + r() * 16); else leaf(g, x, y, a, L, 9, 88 + r() * 30, 42 + r() * 16, 24 + r() * 16); } if (r() < 0.16) flower(g, x + (r() - 0.5) * 14, y, 7 + r() * 4, r); } } return finish(c);
  }
  // nhành lá: vài cành con toả từ giữa, lá mọc so le hai bên
  const [c, g] = canvas(512, 512), bloom = kind === 2 || kind === 5; g.lineCap = 'round'; const n = 9; for (let k = 0; k < n; k++) {
    const a = k / n * TAU + r() * 0.5, L = 176 + r() * 62, bd = (r() - 0.5) * 0.9, P = (t) => [256 + Math.cos(a + bd * t) * L * t, 256 + Math.sin(a + bd * t) * L * t]; g.strokeStyle = bloom ? '#75665c' : '#5d4c36'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 256); for (let t = 0.1; t <= 1; t += 0.1) g.lineTo(...P(t)); g.stroke();
    for (let t = 0.12; t <= 1.02; t += bloom ? 0.10 : 0.062) for (const s of [-1, 1]) { const [x, y] = P(t), q = a + bd * t + s * (0.95 - t * 0.35 + r() * 0.35), LL = (bloom ? 24 : 38) + r() * 14; leaf(g, x, y, q, LL, LL * 0.30, bloom ? 98 + r() * 30 : 84 + r() * 36, 40 + r() * 20, 21 + t * 15 + r() * 10); } leaf(g, ...P(1), a + bd, 40, 11, 88, 48, 42);
  }
  if (bloom) for (let k = 0; k < 170; k++) { const a = r() * TAU, d = Math.sqrt(r()) * (212 + 24 * Math.sin(a * 5)); flower(g, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 13 + r() * 9, r); } return finish(c);
}

// ---------------------------------------------------------------- khung cành
/** Ống vỏ cây đi qua các điểm; rf = độ xoè rễ ở gốc. */
function bark(B, pts, rad, sides, hex, rf = 0, ring = 0) {
  const c = new THREE.Color(hex), up = V(0.3, 1, 0.1).normalize(), D = V(), X = V(), Y = V(); let len = 0; const base = B.P.length / 3;
  pts.forEach((p, i) => {
    D.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize(); X.crossVectors(Math.abs(D.dot(up)) > 0.95 ? V(1, 0, 0) : up, D).normalize(); Y.crossVectors(D, X); if (i) len += p.distanceTo(pts[i - 1]);
    for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, fl = rf && i < 3 ? 1 + rf * (0.45 + 0.55 * Math.max(0, Math.cos(a * 5))) * (1 - i / 3) ** 1.6 : 1, R = rad[i] * fl, nx = Math.cos(a), ny = Math.sin(a); B.P.push(p.x + (X.x * nx + Y.x * ny) * R, p.y + (X.y * nx + Y.y * ny) * R, p.z + (X.z * nx + Y.z * ny) * R); B.N.push(X.x * nx + Y.x * ny, X.y * nx + Y.y * ny, X.z * nx + Y.z * ny); B.C.push(c.r, c.g, c.b); B.U.push(a * rad[0] * 6, (ring ? 20 : 0) + p.y); }
    if (i) for (let k = 0; k < sides; k++) { const q = base + (i - 1) * (sides + 1) + k, w = q + sides + 1; B.I.push(q, w, q + 1, q + 1, w, w + 1); }
  });
}
const barkGeo = (B) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B.U, 2)); g.setIndex(B.I); fixWinding(g); return g; };
/** Bảo đảm mặt ngoài quay ra ngoài theo pháp tuyến. */
function fixWinding(g) { const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, a = V(), b = V(), c = V(), n = V(); for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]).sub(a); c.fromBufferAttribute(P, I[i + 2]).sub(a); b.cross(c); n.fromBufferAttribute(N, I[i]); if (b.dot(n) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } }
const memo = {};
/** Khung cây tán: thân, 6 cành chính, mỗi cành 3 nhánh; trả về danh sách đoạn cành và đầu cành. */
function skeleton(kind) {
  if (memo[kind]) return memo[kind]; const r = mulberry(kind * 31 + 7), segs = [], tips = [], wide = kind === 3 ? 1.12 : kind === 2 ? 1.08 : 1, trunk = [V(0, -0.12, 0), V(0.02, 0.18, 0.01), V(0.07, 0.75, 0.03), V(-0.03, 1.5, 0.08), V(0.05, 2.3, 0.0), V(0.02, 3.1, -0.05)]; segs.push([trunk, [0.24, 0.215, 0.17, 0.145, 0.125, 0.095], 0]);
  for (let k = 0; k < 7; k++) { const top = k === 6, a = k * 2.4 + r() * 0.5, y0 = top ? 3.05 : 1.95 + k * 0.17, L = top ? 1.5 : r.range(1.55, 2.0) * wide, el = top ? 1.5 : r.range(0.45, 0.85), o = V(Math.sin(y0) * 0.03, y0, 0), d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), P = [o]; for (let q = 1; q <= 4; q++) { const t = q / 4; P.push(o.clone().addScaledVector(d, L * t).add(V(Math.sin(q * 2 + k) * 0.07, t * t * 0.42, Math.cos(q * 1.7 + k) * 0.07))); } segs.push([P, [0.088, 0.072, 0.056, 0.042, 0.026], 1]);
    tips.push([P[4], 0.9]); for (let b = 0; b < 3; b++) { const i = 2 + (b % 2), p = P[i], aa = a + (b - 1) * 1.05 + r.range(-0.25, 0.25) + (top ? b * 2.1 : 0), LL = r.range(0.75, 1.15) * wide, e2 = r.range(0.1, 0.75), q = p.clone().add(V(Math.cos(aa) * Math.cos(e2) * LL, Math.sin(e2) * LL + 0.12, Math.sin(aa) * Math.cos(e2) * LL)), m = p.clone().lerp(q, 0.5).add(V(0, 0.08, 0)); segs.push([[p, m, q], [0.044, 0.032, 0.014], 2]); tips.push([q, r.range(0.68, 0.92)]); } }
  return (memo[kind] = { segs, tips });
}
/** lvl: 0 cận cảnh, 1 gần, 2 xa. */
export function trunkGeo(kind, lvl) {
  const B = { P: [], N: [], C: [], U: [], I: [] };
  if (kind === 0) { const P = [], R = [], n = lvl === 2 ? 4 : 14; for (let k = 0; k <= n; k++) { const t = k / n; P.push(V(0.55 * Math.sin(t * 1.5) - 0.55 * t * t * 0.55, -0.1 + t * 7.7, 0.18 * Math.sin(t * 2.6))); R.push(0.17 - 0.07 * t + (t < 0.12 ? (0.12 - t) * 1.1 : 0) + (t > 0.93 ? (t - 0.93) * 0.9 : 0)); } bark(B, P, R, lvl === 2 ? 5 : 10, 0x9a8468, 0, 1); if (lvl < 2) { const T = P.at(-1); for (let k = 0; k < 7; k++) { const a = k * 0.9, s = new THREE.SphereGeometry(0.125, 8, 6), o = B.P.length / 3; const pp = s.attributes.position, c = new THREE.Color(k % 3 ? 0x5c7a34 : 0x8a6a34); for (let i = 0; i < pp.count; i++) { B.P.push(T.x + Math.cos(a) * 0.24 + pp.getX(i), T.y - 0.2 - (k % 2) * 0.1 + pp.getY(i) * 1.2, T.z + Math.sin(a) * 0.24 + pp.getZ(i)); B.N.push(pp.getX(i) * 8, pp.getY(i) * 8, pp.getZ(i) * 8); B.C.push(c.r * 1.6, c.g * 1.6, c.b * 1.6); B.U.push(0.3, 1); } for (const i of s.index.array) B.I.push(o + i); } } return barkGeo(B); }
  const hex = [0, 0x8a705a, 0x9a8c84, 0xc4ccd4][kind], dark = [0, 0x6a5444, 0x7a6c64, 0xa8b4be][kind]; for (const [p, R, o] of skeleton(kind).segs) { if (lvl === 2 && o === 2) continue; const q = lvl === 2 ? [p[0], p[p.length >> 1], p.at(-1)] : p, w = lvl === 2 ? [R[0], R[R.length >> 1], R.at(-1)] : R; bark(B, q, w, o ? (lvl === 0 ? 6 : lvl === 1 ? 4 : 3) : lvl === 0 ? 14 : lvl === 1 ? 9 : 5, o ? dark : hex, o || lvl === 2 ? 0 : 0.95); } return barkGeo(B);
}
// ---------------------------------------------------------------- tán lá
class Cards {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.W = []; this.I = []; this.n = 0; }
  v(x, y, z, nx, ny, nz, u, w, b, s) { const l = Math.hypot(nx, ny, nz) || 1; this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l); this.U.push(u, w); Array.isArray(b) ? this.C.push(...b) : this.C.push(b, b, b); this.W.push(s); return this.n++; }
  card(c, s, e, fn) { const ux = V(s, 0, 0).applyEuler(e), uy = V(0, s, 0).applyEuler(e), q = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.push(this.v(...fn(c.x + ux.x * i + uy.x * j, c.y + ux.y * i + uy.y * j, c.z + ux.z * i + uy.z * j, i * 0.5 + 0.5, j * 0.5 + 0.5))); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.P, 3], ['normal', this.N, 3], ['uv', this.U, 2], ['color', this.C, 3], ['aW', this.W, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.I); return g; }
}
/** Dải rủ từ một điểm: rộng w, dài L, S đốt. */
function strand(K, x, y, z, a, w, L, S, r, lean = 0.12, tone = 1) { const ca = Math.cos(a), sa = Math.sin(a), ox = r.range(-1, 1) * lean, oz = r.range(-1, 1) * lean; const u0 = r.int(0, 1) * 0.4, u1 = u0 + 0.6; let p = null; for (let k = 0; k <= S; k++) { const t = k / S, X = x + ox * t * L, Z = z + oz * t * L, Y = y - t * L, b = tone * (0.62 + 0.42 * t), n = [ca * 0.4 + x * 0.12, 0.75, sa * 0.4 + z * 0.12], q = [K.v(X - sa * w / 2, Y, Z + ca * w / 2, ...n, u0, 1 - t, b, t * 1.9), K.v(X + sa * w / 2, Y, Z - ca * w / 2, ...n, u1, 1 - t, b, t * 1.9)]; if (p) K.I.push(p[0], q[0], q[1], p[0], q[1], p[1]); p = q; } }
export function foliageGeo(kind, lvl) {
  const K = new Cards(), r = mulberry(kind * 11 + 5);
  if (kind === 0) { // ba tầng tàu lá: ngọn dựng, giữa xoè, dưới rủ
    const T = V(0.55 * Math.sin(1.5) - 0.3025, 7.62, 0.18 * Math.sin(2.6)), S = [8, 5, 3][lvl]; for (const [n, e0, dr, L0] of lvl === 2 ? [[7, 0.75, 1.5, 3.6], [7, 0.1, 1.5, 3.4]] : [[7, 1.12, 1.35, 3.0], [10, 0.62, 1.75, 3.8], [9, 0.12, 1.55, 3.6]]) for (let f = 0; f < n; f++) {
      const a = f / n * TAU + r() * 0.45 + e0, L = L0 * r.range(0.88, 1.12), e = e0 + r.range(-0.12, 0.12), ca = Math.cos(a), sa = Math.sin(a); let x = 0, y = 0, pr = null; for (let k = 0; k <= S; k++) { const t = k / S, el = e - dr * t * t - t * 0.25, w = (lvl === 2 ? 1.0 : 0.82) * (0.55 + 0.6 * Math.sin(Math.min(1, t * 1.05 + 0.12) * Math.PI)), fold = 0.42 + 0.5 * t; if (k) { x += Math.cos(el) * L / S; y += Math.sin(el) * L / S; } const b = 0.5 + 0.55 * t + (e0 > 1 ? 0.12 : e0 < 0.3 ? -0.14 : 0), up = [ca * -Math.sin(el), Math.cos(el), sa * -Math.sin(el)], sw = 0.3 + t * 2.4, q = [];
        for (const s of [-1, 0, 1]) { const h = -Math.abs(s) * fold * w * 0.62, sd = s * w * 0.86; q.push(K.v(T.x + ca * x - sa * sd + up[0] * h, T.y + y + up[1] * h, T.z + sa * x + ca * sd + up[2] * h, up[0] - sa * s * 0.35, up[1] + 0.25, up[2] + ca * s * 0.35, t, s * 0.5 + 0.5, b * (s ? 1 : 0.86), sw)); }
        if (pr) for (const i of [0, 1]) K.I.push(pr[i], q[i], q[i + 1], pr[i], q[i + 1], pr[i + 1]); pr = q; } }
    return K.geometry();
  }
  if (kind === 4 || kind === 5) { const n = [34, 20, 7][lvl]; for (let f = 0; f < n; f++) { const a = r() * TAU, v = r.range(0.0, 1), h = Math.sqrt(1 - v * v * 0.8), R = r.range(0.35, 0.72), c = V(Math.cos(a) * h * R, 0.18 + v * 0.62, Math.sin(a) * h * R); K.card(c, r.range(0.30, 0.42) * (lvl === 2 ? 1.6 : 1), new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), (x, y, z, u, w) => { const ao = 0.40 + 0.62 * Math.min(1, Math.max(0, y) / 0.95); return [x, y, z, x, y + 0.35, z, u, w, ao, 0.35]; }); } return K.geometry(); }
  const { tips } = skeleton(kind), cards = [15, 8, 2][lvl], cy = 4.35;
  if (kind === 3) { // liễu: mỗi đầu cành thả một chùm nhành dài phát sáng
    const n = [9, 5, 2][lvl], S = [6, 3, 2][lvl]; for (const [t, R] of tips) for (let f = 0; f < n; f++) { const a = r() * TAU, q = R * Math.sqrt(r()) * 0.95, far = Math.hypot(t.x, t.z); const Y = t.y + 0.5 - q * 0.45 - far * far * 0.10, L = Math.min(Y - 0.5 - 0.9 * r(), (0.9 + far * 0.95) * r.range(0.55, 1.3)); strand(K, t.x * 0.94 + Math.cos(a) * q, Y, t.z * 0.94 + Math.sin(a) * q, Math.atan2(t.z, t.x) + r.range(-0.9, 0.9), r.range(0.36, 0.56) * (lvl === 2 ? 1.7 : 1), L, S, r, 0.10, 0.62 + 0.40 * Math.min(1, far / 2.4)); }
    for (const [t, R] of tips) for (let f = 0; f < (lvl === 2 ? 1 : 3); f++) K.card(V(t.x * 0.92 + r.range(-0.3, 0.3), t.y + 0.42 - Math.hypot(t.x, t.z) ** 2 * 0.10, t.z * 0.92 + r.range(-0.3, 0.3)), R * 0.72, new THREE.Euler(-1.45 + t.z * 0.3 + r.range(-0.5, 0.5), 0, r() * TAU).reorder('XYZ'), (x, y, z, u, w) => [x, y, z, x * 0.3, 1, z * 0.3, u, w, 0.95, 0.8]); return K.geometry();
  }
  for (const [t, R0] of tips) { const R = R0 * (kind === 2 ? 0.98 : 1.04); for (let f = 0; f < cards; f++) { const a = r() * TAU, v = r.range(-0.8, 1), h = Math.sqrt(1 - v * v * 0.9), q = R * r.range(0.30, 0.92), c = V(t.x + Math.cos(a) * h * q, t.y + 0.12 + v * q * 0.72, t.z + Math.sin(a) * h * q);
    K.card(c, [r.range(0.36, 0.54), r.range(0.46, 0.68), r.range(0.95, 1.25)][lvl], new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), (x, y, z, u, w) => { const dx = (x - t.x) * 0.75 + x * 0.22, dy = (y - t.y) * 0.75 + (y - cy) * 0.42 + 0.12, dz = (z - t.z) * 0.75 + z * 0.22, in0 = Math.min(1, Math.hypot(x - t.x, y - t.y, z - t.z) / R), out = Math.min(1, Math.hypot(x, (y - cy) * 1.25, z) / 2.7), ao = 0.26 + 0.24 * in0 + 0.42 * out * out + 0.22 * Math.max(0, Math.min(1, (y - 3.2) / 2.8)); return [x, y, z, dx, dy, dz, u, w, ao, 0.6 + out * 0.5]; }); } }
  return K.geometry();
}
/** Rèm dây leo quanh mép đảo: vòng bán kính R tại cao độ y. */
export function vineCurtain(R, y, n, seed, S = 5) { const K = new Cards(), r = mulberry(seed); let a = 0; for (let k = 0; k < n; k++) { a += TAU / n * r.range(0.3, 1.7); const L = (2 + 10 * Math.pow(0.5 + 0.5 * Math.sin(a * 5 + seed) * Math.sin(a * 2.3 + 1), 2)) * r.range(0.5, 1.25), m = L > 5 ? 5 : 3, W = r.range(0.9, 1.9); for (let j = 0; j < m; j++) { const e = m > 1 ? j / (m - 1) * 2 - 1 : 0, b = a + e * W / R + r.range(-0.004, 0.004), q = R + r.range(-0.2, 0.75); strand(K, Math.cos(b) * q, y + r.range(-0.2, 0.35), Math.sin(b) * q, b + r.range(-0.7, 0.7), r.range(0.42, 0.85), Math.max(0.9, L * (1 - 0.62 * Math.abs(e) ** 1.4) * r.range(0.55, 1.15)), L > 4 ? S : 3, r, 0.05, 0.95); } } return K.geometry(); }
