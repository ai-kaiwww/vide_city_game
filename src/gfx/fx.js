import * as THREE from 'three';
import { G, GLSL_COMMON } from './globals.js';
import { Sprites, Beams, Decals, Debris, P, B } from './fxparts.js';
import { vehicleMaterial } from '../entities/vehicleSkin.js';
import { Q, weld, rbox, cyl, hover, at, rod, CARBON, METAL, STEEL, paint } from '../entities/vehicleParts.js';
import { rand, clamp } from '../core/util.js';

const lerp = (a, b, k) => a + (b - a) * k;
/** Hình các mảnh vỡ: tấm vỏ cong, cụm máy, vành lực nâng. */
function shards() { const o = Q.k; Q.k = 0.45; const g = [weld([{ geo: rbox(1.1, 0.06, 0.7), m: at(0, 0, 0, 0.1, 0, 0.12), ...paint() }, { geo: rbox(0.5, 0.05, 0.6), m: at(0.68, 0.16, 0, 0, 0, 0.7), ...paint() }, { geo: rbox(0.9, 0.05, 0.08), m: at(0, -0.06, 0.2), ...STEEL }]), weld([{ geo: rbox(0.5, 0.34, 0.6), ...STEEL }, { geo: cyl(0.13, 0.16, 0.9, 10), m: at(0.1, 0.12, 0.1, 1.2, 0, 0.4), ...METAL }, rod([-0.2, 0, 0], [-0.7, 0.3, 0.3], 0.05, CARBON), rod([0.2, -0.1, -0.2], [0.6, -0.4, -0.5], 0.04, METAL)]), weld(hover(0, 0, 0, 0.42))]; Q.k = o; return g; }

/** Hiệu ứng chiến đấu: đạn sáng bay thật, loé nòng, tia lửa, vụ nổ nhiều tầng, mảnh vỡ cháy, vệt cháy sém, sóng bẻ cong ánh sáng. */
export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.cam = camera; this.sm = new Sprites(scene, 1500, 4); this.fi = new Sprites(scene, 1900, 5); this.be = new Beams(scene, 1100); this.de = new Decals(scene); this.db = new Debris(scene, shards(), vehicleMaterial());
    this.bolts = []; this.lines = []; this.sp = []; this.q = []; this.fires = []; this.warp = []; this.pend = []; this.blink = 0;
    this.flash = new THREE.PointLight(0xffa050, 0, 60, 1.6); scene.add(this.flash); this.fl = { i: 0, d: 9 };
    // mưa
    const N = 1400, rp = new Float32Array(N * 6), re = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = rand(-28, 28), y = rand(0, 26), z = rand(-28, 28); for (let k = 0; k < 2; k++) { rp.set([x, y, z], (i * 2 + k) * 3); re[i * 2 + k] = k; } } const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aE', new THREE.BufferAttribute(re, 1));
    this.rainU = { ...G, uK: { value: 0 } }; this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: this.rainU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float aE; uniform float uTime; varying float vA; void main(){ vec3 p=position; p.y-=uTime*24.; p.x-=uTime*2.; vec3 c=cameraPosition+vec3(0.,4.,0.); p=mod(p-c+vec3(28.,13.,28.),vec3(56.,26.,56.))+c-vec3(28.,13.,28.); p.y+=aE*.75; p.x+=aE*.06; vA=(1.-aE)*smoothstep(1.,5.,length(p-cameraPosition)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `varying float vA; uniform float uK; ${GLSL_COMMON} void main(){ gl_FragColor=vec4(mix(vec3(.55,.62,.7),vec3(.75,.55,.95),uNight)*vA*uK*.42,1.); }` })); this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    this.shake = 0; this.trails = []; this.floor = () => 0;
  }
  /** Hạt đơn (giữ cách gọi cũ): smoke > 0 là khói, còn lại là đốm sáng. */
  spawn(x, y, z, vx, vy, vz, r, g, b, life, s0, s1, o = {}) { if (o.smoke) this.sm.add(P.smoke, x, y, z, vx, vy, vz, r * 1.5, g * 1.5, b * 1.5, life, s0, s1, { g: o.g, dr: o.dr, a: o.smoke * 1.25 }); else this.fi.add(o.k ?? P.glow, x, y, z, vx, vy, vz, r, g, b, life, s0, s1, o); }
  /** Việc hẹn giờ theo thời gian trong game (vụ nổ nhiều nhịp). */
  later(t, f) { this.q.push({ t, f }); }
  /** Tia lửa kéo vệt, có trọng lực và nảy. */
  streaks(p, n = 10, c = [5, 2.6, 0.8], sp = 9, nx = 0, ny = 1, nz = 0, o = {}) { for (let i = 0; i < n && this.sp.length < 620; i++) { const v = sp * rand(0.35, 1.25), a = rand(0, 6.283), e = rand(-1, 1), r = Math.sqrt(1 - e * e), l = o.spread ?? 0.75; this.sp.push({ x: p.x, y: p.y, z: p.z, vx: (nx + Math.cos(a) * r * l) * v, vy: (ny + e * l) * v, vz: (nz + Math.sin(a) * r * l) * v, t: rand(0.25, 0.75) * (o.life ?? 1), m: 0.7 * (o.life ?? 1), c, w: o.w ?? 0.022, g: o.g ?? 15, f: o.floor ?? -99, dr: o.dr ?? 0.7 }); } }
  sparks(p, n = 10, c = [4, 2, 0.8], sp = 7, nx = 0, ny = 1, nz = 0) { this.streaks(p, Math.ceil(n * 1.3), [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3], sp * 1.5, nx * 0.7, ny * 0.7, nz * 0.7); this.fi.add(P.glow, p.x, p.y, p.z, 0, 0, 0, c[0], c[1], c[2], 0.1, 0.9, 0.2); }
  smoke(p, n = 3, s = 1.2, dark = 0.08) { for (let i = 0; i < n; i++) this.sm.add(P.smoke, p.x + rand(-0.4, 0.4), p.y + rand(-0.2, 0.4), p.z + rand(-0.4, 0.4), rand(-0.7, 0.7), rand(1.4, 3), rand(-0.7, 0.7), dark * 1.6, dark * 1.6, dark * 1.8, rand(1.2, 2.6), s, s * 3.6, { a: 0.62, dr: 0.6 }); }
  light(p, c, i, r = 40, d = 9) { if (i < this.flash.intensity * 0.6) return; this.flash.position.copy(p); this.flash.color.setRGB(c[0], c[1], c[2]); this.flash.intensity = Math.max(this.flash.intensity, i); this.flash.distance = r; this.fl.d = d; }

  // ------------------------------------------------------------ súng đạn
  /** Đạn sáng bay từ a tới b rồi gọi hit(). */
  bolt(a, b, c, o = {}) { const L = a.distanceTo(b); if (L < 0.05) return o.hit?.(); this.bolts.push({ a: a.clone(), d: b.clone().sub(a).divideScalar(L), L, s: 0, v: o.v ?? 330, len: o.len ?? 7, w: o.w ?? 0.075, c, hit: o.hit, tr: o.trail ?? 0.32, wz: o.whiz }); }
  tracer(a, b, c = [0.4, 2.6, 4], w = 0.05) { this.bolt(a, b, c, { w: w * 1.5 }); }
  /** Loé đầu nòng: hoa lửa, nón lửa, khói mỏng, vỏ đạn văng. */
  muzzle(p, d, c, k = 1, side) {
    this.fi.add(P.star, p.x + d.x * 0.1 * k, p.y + d.y * 0.1 * k, p.z + d.z * 0.1 * k, 0, 0, 0, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, 0.07, 1.15 * k, 0.75 * k, { a: 0.5, dr: 0 }); this.fi.add(P.glow, p.x, p.y, p.z, 0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0.09, 1.9 * k, 0.5 * k);
    for (let i = 0; i < 3; i++) { const l = (0.7 + Math.random() * 0.8) * k, x = d.x + rand(-0.22, 0.22), y = d.y + rand(-0.22, 0.22), z = d.z + rand(-0.22, 0.22); this.lines.push({ k: B.bolt, a: [p.x + x * l, p.y + y * l, p.z + z * l], b: [p.x, p.y, p.z], w0: 0.02 * k, w1: 0.1 * k, c, t: 0.05, m: 0.05, a0: 0.6 }); }
    this.sm.add(P.smoke, p.x + d.x * 0.3, p.y + d.y * 0.3, p.z + d.z * 0.3, d.x * 2.4, d.y * 2.4 + 0.5, d.z * 2.4, 0.55, 0.6, 0.66, rand(0.35, 0.7), 0.16 * k, 0.95 * k, { a: 0.2, dr: 3 }); this.streaks(p, 3, c, 9 * k, d.x, d.y, d.z, { spread: 0.35, life: 0.45, w: 0.014 });
    if (side) this.streaks(p, 1, [5, 3.2, 1], 3.4, side.x, 1.3, side.z, { spread: 0.18, life: 1.5, w: 0.026, floor: this.floor(p.x, p.z, p.y) + 0.03, g: 13 }); this.light(p, [c[0] / 5, c[1] / 5, c[2] / 5], 70 * k, 18, 16);
  }
  /** Đạn chạm: kind 'wall' (để lỗ nóng đỏ), 'metal' (toé lửa + hồ quang), 'flesh', 'water'. */
  impact(p, nx, ny, nz, c, kind = 'wall', k = 1) {
    if (kind === 'water') return this.splash(p, 0.45 * k); const n = kind === 'metal' ? 20 : kind === 'flesh' ? 6 : 12; this.streaks(p, Math.round(n * k), kind === 'metal' ? [7, 4, 1.4] : [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], 10 + 3 * k, nx, ny, nz, { life: 1.05, w: 0.026 }); this.fi.add(P.star, p.x + nx * 0.05, p.y + ny * 0.05, p.z + nz * 0.05, 0, 0, 0, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6, 0.09, 1.1 * k, 0.5 * k, { a: 0.4, dr: 0 }); this.fi.add(P.ring, p.x + nx * 0.08, p.y + ny * 0.08, p.z + nz * 0.08, 0, 0, 0, c[0] * 0.24, c[1] * 0.24, c[2] * 0.24, 0.16, 0.2 * k, 1.3 * k, { dr: 0 }); this.fi.add(P.glow, p.x, p.y, p.z, 0, 0, 0, c[0], c[1], c[2], 0.16, 1.7 * k, 0.5 * k);
    if (kind === 'wall') { this.de.add(0, p, nx, ny, nz, 0.42 * k, 14, [c[0], c[1], c[2]]); for (let i = 0; i < 2; i++) this.sm.add(P.smoke, p.x, p.y, p.z, nx * 2.2 + rand(-0.7, 0.7), ny * 2.2 + rand(0, 1.2), nz * 2.2 + rand(-0.7, 0.7), 0.8, 0.8, 0.84, rand(0.4, 0.9), 0.2 * k, 1.3 * k, { a: 0.4, dr: 2.6 }); } else if (kind === 'metal') { for (let i = 0; i < 2; i++) this.arc(p, 0.9 * k, [1.5, 3.4, 6]); }
  }
  /** Tia hồ quang điện gãy khúc quanh điểm p. */
  arc(p, r, c, q) { let x = p.x, y = p.y, z = p.z; const n = 5, dx = q ? (q.x - x) / n : 0, dy = q ? (q.y - y) / n : 0, dz = q ? (q.z - z) / n : 0, vx = q ? 0 : rand(-r, r) / n, vy = q ? 0 : rand(-r, r) / n, vz = q ? 0 : rand(-r, r) / n, j = r * (q ? 0.16 : 0.3); for (let i = 0; i < n; i++) { const e = q && i === n - 1, a = e ? q.x : x + dx + vx + rand(-j, j), b = e ? q.y : y + dy + vy + rand(-j, j), d = e ? q.z : z + dz + vz + rand(-j, j); this.lines.push({ k: B.arc, a: [x, y, z], b: [a, b, d], w0: 0.03, w1: 0.03, c, t: 0.09, m: 0.09, a0: 0.4 }); x = a; y = b; z = d; } }
  /** Cọ xát kim loại: chùm tia lửa kéo dài ngược hướng chạy. */
  scrape(p, v, k = 1) { const l = Math.hypot(v.x, v.y, v.z) || 1; this.streaks(p, Math.ceil(5 * k), [7, 3.6, 0.9], 8 + l * 0.22, -v.x / l * 0.8, 0.45, -v.z / l * 0.8, { spread: 0.42, life: 1.1, w: 0.028 }); }

  // ------------------------------------------------------------ hiệu ứng vẽ tức thời (gọi mỗi khung hình)
  glow(p, r, g, b, s, a = 0) { this.pend.push([p.x, p.y, p.z, r, g, b, s, a]); }
  /** Đuôi lửa động cơ có vân kim cương. */
  plume(p, dx, dy, dz, L, w, c, k = 1) { this.be.put(B.plume, p.x, p.y, p.z, p.x + dx * L, p.y + dy * L, p.z + dz * L, w, w * 0.8, c[0] * k, c[1] * k, c[2] * k, 0.7, (p.x + p.z) * 0.01 % 1); }
  cone(p, dx, dy, dz, L, w, c, k = 1) { this.be.put(B.cone, p.x, p.y, p.z, p.x + dx * L, p.y + dy * L, p.z + dz * L, 0.15, w, c[0] * k, c[1] * k, c[2] * k, 0, 0); }
  laser(a, b, w0, w1, c) { this.be.put(B.laser, a.x, a.y, a.z, b.x, b.y, b.z, w0 * 2.6, w1 * 2.6, c[0], c[1], c[2], 0.8, 0.3); }
  ray(a, b, w, c, al = 0.6) { this.be.put(B.arc, a.x, a.y, a.z, b.x, b.y, b.z, w, w, c[0], c[1], c[2], al, 0); }

  // ------------------------------------------------------------ nổ
  /** Sóng bẻ cong ánh sáng trên màn hình. */
  distort(p, R, k = 1, life = 0.55) { if (this.warp.length > 2) this.warp.shift(); this.warp.push({ p: p.clone(), R, k, t: 0, life }); }
  /** Vụ nổ nhiều tầng. o: {color, parts, small, water} */
  explosion(p, R = 8, o = {}) {
    const g = this.floor(p.x, p.z, p.y + 1), low = p.y - g < R * 0.9, wet = low && this.wet?.(p.x, p.z), k = R / 8, fi = this.fi, sm = this.sm, D = this.cam.position.distanceTo(p), big = R > 5; const at0 = p.clone(); if (low) at0.y = Math.max(at0.y, g + R * 0.16); const X = at0.x, Y = at0.y, Z = at0.z;
    // nhịp 1: chớp trắng + sóng xung kích
    fi.add(P.star, X, Y, Z, 0, 0, 0, 14, 9, 4.6, 0.12, R * 3.6, R * 2.2, { a: 0.6, dr: 0 }); fi.add(P.glow, X, Y, Z, 0, 0, 0, 5.4, 2.2, 0.6, 0.42, R * 4.8, R * 2.8); fi.add(P.ring, X, Y, Z, 0, 0, 0, 3, 2.2, 1.6, 0.32, R * 0.5, R * 5.6, { dr: 0, a: 0.05 }); this.distort(at0, R * 3.6, clamp(k * 1.1, 0.3, 1.5)); this.light(at0, [1, 0.5, 0.18], Math.min(9000, 4200 * k * k), R * 13, 4.6);
    // nhịp 2: cầu lửa cuộn, mỗi nhịp to và đỏ hơn
    for (let i = 0; i < 15; i++) { const a = rand(0, 6.283), e = rand(-0.25, 1), c = Math.sqrt(1 - Math.min(1, e * e)), s = rand(5, 15) * k; fi.add(P.fire, X, Y, Z, Math.cos(a) * c * s, e * s + 1.5 * k, Math.sin(a) * c * s, 1.25, 1.15, 1.05, rand(0.65, 1.2), R * rand(0.22, 0.4), R * rand(0.7, 1.1), { dr: 3.2, a: 1, in: 0.02 }); }
    this.later(0.07, () => { for (let i = 0; i < 12; i++) { const a = rand(0, 6.283), r = rand(0.1, 0.45) * R; fi.add(P.fire, X + Math.cos(a) * r, Y + rand(-0.1, 0.5) * R, Z + Math.sin(a) * r, Math.cos(a) * 5.5 * k, rand(2, 9) * k, Math.sin(a) * 5.5 * k, 1.1, 1, 0.95, rand(0.85, 1.55), R * 0.24, R * rand(0.7, 1.1), { dr: 2.4, in: 0.05 }); } });
    this.later(0.17, () => { for (let i = 0; i < 9; i++) { const a = rand(0, 6.283); fi.add(P.fire, X + Math.cos(a) * R * 0.3, Y + rand(0.1, 0.7) * R, Z + Math.sin(a) * R * 0.3, Math.cos(a) * 2 * k, rand(4, 10) * k, Math.sin(a) * 2 * k, 1, 0.92, 0.86, rand(1.1, 2), R * 0.28, R * rand(0.8, 1.2), { dr: 1.7, in: 0.08 }); } if (big) this.light(at0, [1, 0.42, 0.12], 1900 * k * k, R * 11, 2.4); });
    // nhịp 3: cột khói có khối, ruột còn đỏ lửa, bốc lên thành nấm
    const ns = big ? 20 : 7; this.later(0.1, () => { for (let i = 0; i < ns; i++) { const a = rand(0, 6.283), u = i / ns, r = rand(0, 0.5) * R; sm.add(P.smoke, X + Math.cos(a) * r, Y + u * R * 0.55, Z + Math.sin(a) * r, Math.cos(a) * rand(0.6, 3.6) * k, rand(2, 8.5) * k * (0.5 + u), Math.sin(a) * rand(0.6, 3.6) * k, 0.15, 0.14, 0.145, rand(3, big ? 6.4 : 3.8), R * 0.4, R * rand(1.2, 2.1), { a: 0.94, dr: 0.72, in: 0.07 }); } });
    if (big) for (let j = 0; j < 5; j++) this.later(0.34 + j * 0.15, () => { for (let i = 0; i < 2; i++) { const a = rand(0, 6.283); fi.add(P.fire, X + Math.cos(a) * R * 0.26, Y + (0.25 + j * 0.16) * R, Z + Math.sin(a) * R * 0.26, Math.cos(a) * k, rand(4, 8) * k, Math.sin(a) * k, 0.92, 0.82, 0.76, rand(0.9, 1.5), R * 0.3, R * rand(0.65, 0.95), { dr: 0.9, in: 0.12 }); } sm.add(P.smoke, X + rand(-0.3, 0.3) * R, Y + (0.4 + j * 0.2) * R, Z + rand(-0.3, 0.3) * R, rand(-1, 1), rand(5, 8) * k, rand(-1, 1), 0.14, 0.13, 0.135, rand(4, 7), R * 0.5, R * rand(1.6, 2.4), { a: 0.9, dr: 0.55, in: 0.12 }); });
    // tia lửa, mảnh vỡ kéo lửa, tàn lửa
    this.streaks(at0, Math.round(big ? 70 : 34), [8, 4.2, 1.2], 26 * Math.sqrt(k), 0, 0.35, 0, { spread: 1, life: 2, w: 0.04 * Math.sqrt(k), floor: g, dr: 1.2, g: 13 }); const c = _c.set(o.color ?? 0x3a4254), n = o.parts ?? (big ? 9 : 3);
    for (let i = 0; i < n; i++) { const a = rand(0, 6.283), s = rand(8, 21) * Math.sqrt(k); this.db.add(o.color !== undefined && i % 3 === 2 ? 2 : i % 2, at0, _v.set(Math.cos(a) * s, rand(7, 19) * Math.sqrt(k), Math.sin(a) * s), rand(0.45, 1.15) * Math.min(1.5, Math.sqrt(k)), g, i % 2 ? [0.35, 0.36, 0.4] : [c.r, c.g, c.b], i < 7 ? rand(0.7, 1.5) : 0, rand(3.5, 6)); }
    for (let i = 0; i < (big ? 26 : 8); i++) fi.add(P.ember, X + rand(-0.4, 0.4) * R, Y + rand(0, 0.6) * R, Z + rand(-0.4, 0.4) * R, rand(-3, 3), rand(1.5, 6), rand(-3, 3), 7, 2.6, 0.5, rand(1.2, 3.2), 0.13, 0.05, { dr: 0.7 });
    // mặt đất: vòng bụi quét, vết cháy sém; mặt nước: cột nước
    if (wet) { this.splash(_p.set(X, g + 0.1, Z), 1.6 * k); this.de.add(2, _p, 0, 1, 0, R * 0.3, 1.1, [2.4, 2.8, 3], R * 2.6); } else if (low) { _p.set(X, g + 0.03, Z); this.de.add(1, _p, 0, 1, 0, R * 0.92, 26); this.de.add(2, _p, 0, 1, 0, R * 0.2, 0.6, [5, 3.4, 2], R * 2.5); for (let i = 0; i < (big ? 22 : 9); i++) { const a = (i / 22) * 6.283 + rand(-0.1, 0.1), s = rand(13, 21) * k; sm.add(P.smoke, X + Math.cos(a) * R * 0.25, g + 0.4, Z + Math.sin(a) * R * 0.25, Math.cos(a) * s, rand(0.3, 1.6), Math.sin(a) * s, 0.62, 0.6, 0.58, rand(0.9, 1.7), R * 0.14, R * 0.5, { a: 0.42, dr: 2.5 }); } }
    if (o.small) return; const m = R * 9; this.shake = Math.max(this.shake, clamp(1.3 - D / m)); this.blink = Math.max(this.blink, clamp(1 - D / (R * 5)) * 0.8);
  }
  /** Đám cháy bám theo vật (xác xe) hoặc một điểm. */
  burn(o, dur = 9, s = 1) { this.fires.push({ o, t: dur, m: dur, s, e: 0 }); }
  splash(p, k = 1) { const s2 = Math.sqrt(k); for (let i = 0; i < 26 * s2; i++) { const a = rand(0, 6.283), s = rand(0.6, 5) * k; this.sm.add(P.smoke, p.x, p.y, p.z, Math.cos(a) * s, rand(3, 12) * k, Math.sin(a) * s, 1.5, 1.6, 1.7, rand(0.5, 1.2), 0.22 * s2, 1.1 * s2, { g: 14, a: 0.5, dr: 0.4 }); } this.streaks(p, Math.round(16 * s2), [1.2, 1.5, 1.8], 9 * k, 0, 1.2, 0, { spread: 0.7, w: 0.03, life: 1.4 }); this.de.add(2, _e.set(p.x, p.y + 0.05, p.z), 0, 1, 0, 0.3 * k, 0.9, [1.5, 1.8, 2], 4.2 * k); }
  addTrail(color, w = 0.12, len = 22) { const T = new Trail(this.scene, color, w, len); this.trails.push(T); return T; }
  removeTrail(t) { t.mesh.removeFromParent(); t.mesh.geometry.dispose(); this.trails.splice(this.trails.indexOf(t), 1); }
  update(dt, h, rain) {
    const be = this.be, cam = this.cam; be.px.value = 2 * Math.tan(cam.fov * 0.00872665) / Math.max(h, 1); for (let i = this.q.length - 1; i >= 0; i--) { const q = this.q[i]; q.t -= dt; if (q.t <= 0) { this.q.splice(i, 1); q.f(); } }
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t -= dt; const p = f.o.pos || f.o; if (f.t <= 0 || f.o.gone) { this.fires.splice(i, 1); continue; } if (cam.position.distanceToSquared(p) > 48400) continue; const k = Math.min(1, f.t / 2.5) * f.s; f.e += dt * 26 * Math.min(1, f.t / 2.5); while (f.e > 1) { f.e--; this.fi.add(P.fire, p.x + rand(-0.9, 0.9) * k, p.y + rand(0.2, 0.9) * k, p.z + rand(-0.9, 0.9) * k, rand(-0.4, 0.4), rand(1.8, 4), rand(-0.4, 0.4), 0.95, 0.9, 0.85, rand(0.5, 1.05), 0.7 * k, 1.9 * k, { dr: 0.6, in: 0.12 }); if (Math.random() < 0.36) this.sm.add(P.smoke, p.x + rand(-0.6, 0.6) * k, p.y + 1.6 * k, p.z + rand(-0.6, 0.6) * k, rand(-0.5, 0.9), rand(2.6, 4.4), rand(-0.5, 0.5), 0.1, 0.095, 0.1, rand(2.4, 4.4), 1.1 * k, 4.8 * k, { a: 0.7, dr: 0.25, in: 0.14 }); if (Math.random() < 0.3) this.fi.add(P.ember, p.x, p.y + k, p.z, rand(-1.6, 1.6), rand(2, 6), rand(-1.6, 1.6), 7, 2.6, 0.5, rand(0.7, 1.7), 0.09, 0.03); } }
    this.db.update(dt, this); this.sm.update(dt); this.fi.update(dt); this.de.update(dt);
    // đạn sáng
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i], s0 = b.s; b.s += b.v * dt; const hd = Math.min(b.s, b.L), tl = Math.max(0, Math.min(b.s, b.L) - b.len), a = b.a, d = b.d; be.put(B.bolt, a.x + d.x * tl, a.y + d.y * tl, a.z + d.z * tl, a.x + d.x * hd, a.y + d.y * hd, a.z + d.z * hd, b.w * 0.5, b.w, b.c[0] * 1.5, b.c[1] * 1.5, b.c[2] * 1.5, 0.75); if (b.tr) this.lines.push({ k: B.trail, a: [a.x + d.x * Math.max(0, s0 - 2), a.y + d.y * Math.max(0, s0 - 2), a.z + d.z * Math.max(0, s0 - 2)], b: [a.x + d.x * hd, a.y + d.y * hd, a.z + d.z * hd], w0: b.w * 0.8, w1: b.w * 0.8, g: b.w * 3.2, c: [b.c[0] * 0.5, b.c[1] * 0.5, b.c[2] * 0.5], t: b.tr, m: b.tr, a0: 0.12, sd: i * 0.37 }); if (b.wz) { _d.copy(cam.position).sub(a); const q = _d.dot(d); if (q > s0 && q <= b.s) { const l = _d.addScaledVector(d, -q).length(); if (l < 5) b.wz(l); } } if (b.s >= b.L) { this.bolts.splice(i, 1); b.hit?.(); } }
    for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i]; l.t -= dt; if (l.t <= 0) { this.lines.splice(i, 1); continue; } const k = l.t / l.m, w = l.g ? lerp(l.g, l.w0, k) : 0; be.put(l.k, l.a[0], l.a[1], l.a[2], l.b[0], l.b[1], l.b[2], l.g ? w : l.w0, l.g ? w : l.w1, l.c[0] * k, l.c[1] * k, l.c[2] * k, l.a0 * k, l.sd || 0); }
    for (let i = this.sp.length - 1; i >= 0; i--) { const s = this.sp[i]; s.t -= dt; if (s.t <= 0) { this.sp[i] = this.sp[this.sp.length - 1]; this.sp.pop(); continue; } const q = Math.exp(-s.dr * dt); s.vx *= q; s.vz *= q; s.vy = s.vy * q - s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < s.f && s.vy < 0) { s.y = s.f; s.vy *= -0.42; s.vx *= 0.7; s.vz *= 0.7; } const k = Math.min(1, s.t / s.m * 1.8), e = 0.026; be.put(B.spark, s.x - s.vx * e, s.y - s.vy * e, s.z - s.vz * e, s.x, s.y, s.z, s.w * 0.5, s.w, s.c[0] * k, s.c[1] * k * (0.45 + 0.55 * k), s.c[2] * k * k, 0.35 * k); }
    for (const w of this.warp) w.t += dt; while (this.warp.length && this.warp[0].t > this.warp[0].life) this.warp.shift();
    // quầng sáng tức thời gộp vào lô hạt của khung hình này
    { const F = this.fi; let n = F.n; for (const [x, y, z, r, g, b, s, a] of this.pend) { if (n >= F.max) break; F.P[n * 3] = x; F.P[n * 3 + 1] = y; F.P[n * 3 + 2] = z; F.C[n * 4] = r; F.C[n * 4 + 1] = g; F.C[n * 4 + 2] = b; F.C[n * 4 + 3] = a; F.K[n * 4] = s; F.K[n * 4 + 1] = 0; F.K[n * 4 + 2] = 0; F.K[n * 4 + 3] = 0; n++; } this.pend.length = 0; if (n > F.n) { F.geo.instanceCount = n; F.mesh.visible = true; F.A.forEach((q, i) => { q.clearUpdateRanges(); q.addUpdateRange(0, n * (i ? 4 : 3)); q.needsUpdate = true; }); } }
    be.end(); this.flash.intensity *= Math.exp(-dt * this.fl.d); if (this.flash.intensity < 0.05) this.flash.intensity = 0; this.blink = Math.max(0, this.blink - dt * 5); this.shake = Math.max(0, this.shake - dt * 1.7); this.rain.visible = rain > 0.03; this.rainU.uK.value = rain; for (const t of this.trails) t.update(dt, cam.position);
  }
}
/** Vệt đèn hậu kéo dài phía sau xe. */
class Trail {
  constructor(scene, color, w, len) { this.len = len; this.w = w; this.h = []; const g = new THREE.BufferGeometry(); this.p = new Float32Array(len * 6); this.a = new Float32Array(len * 2); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.a, 1)); const I = []; for (let i = 0; i < len - 1; i++) { const q = i * 2; I.push(q, q + 1, q + 3, q, q + 3, q + 2); this.a[q] = this.a[q + 1] = (1 - i / len) ** 1.5; } this.a[len * 2 - 1] = this.a[len * 2 - 2] = 0; g.setIndex(I); this.k = { value: 0 }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, k: this.k, uNight: G.uNight }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aA; varying float vA; void main(){vA=aA;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vA; uniform vec3 c; uniform float k,uNight; void main(){gl_FragColor=vec4(c*vA*k*mix(.35,1.5,uNight),1.);}' })); this.mesh.frustumCulled = false; this.mesh.layers.enable(1); scene.add(this.mesh); this.head = new THREE.Vector3(); this.acc = 0; }
  set(p, k) { this.head.copy(p); this.k.value += (k - this.k.value) * 0.12; }
  update(dt, cam) { this.mesh.visible = this.k.value > 0.02; if (!this.h.length || this.h[0].distanceToSquared(this.head) > 2500) { this.h = Array.from({ length: this.len }, () => this.head.clone()); } this.acc += dt; if (this.acc > 0.022) { this.acc = 0; const l = this.h.pop(); l.copy(this.head); this.h.unshift(l); } else this.h[0].copy(this.head); if (!this.mesh.visible) return; for (let i = 0; i < this.len; i++) { const a = this.h[i], b = this.h[Math.min(i + 1, this.len - 1)], c = this.h[Math.max(0, i - 1)]; _d.copy(c).sub(b); _e.copy(cam).sub(a); _d.cross(_e).normalize().multiplyScalar(this.w); this.p.set([a.x + _d.x, a.y + _d.y, a.z + _d.z, a.x - _d.x, a.y - _d.y, a.z - _d.z], i * 6); } this.mesh.geometry.attributes.position.needsUpdate = true; }
}
const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
