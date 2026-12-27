import * as THREE from 'three';
import { mergeParts, M4 } from './geo.js';
import { unitBox as B } from './props.js';
import { vehicleGeometry, vehicleMaterial, SPEC, PAINTS } from '../entities/vehicleModels.js';
import { N, HALF, PITCH, roadPos, terrainY } from './layout.js';
import { mulberry, rand, pick, clamp, lerpAngle, damp } from '../core/util.js';
import { G } from '../gfx/globals.js';

const TYPES = ['taxi', 'pod', 'gt', 'truck', 'bus', 'cop', 'bike'];
/** Phiên bản xa: ~80 tam giác + vệt đèn, để hàng trăm xe vẫn nhẹ. */
function farGeo(type) {
  const s = SPEC[type], w = s.hw * 1.7, l = s.hl * 1.9, h = s.h; const g = (c, k) => ({ color: c, glow: k, metal: 0, rough: 0.6 });
  return mergeParts([{ geo: B, m: M4(0, h * 0.36, 0, w, h * 0.42, l), color: 0xffffff, paint: 1, metal: 0.5, rough: 0.3 }, { geo: B, m: M4(0, h * 0.7, -l * 0.06, w * 0.76, h * 0.42, l * 0.52), color: 0x0a1420, metal: 0.9, rough: 0.1 }, { geo: B, m: M4(0, h * 0.12, 0, w * 0.8, 0.12, l * 0.8), ...g(type === 'pod' ? 0xff4ac0 : 0x2ad8ff, 2.2) },
    { geo: B, m: M4(0, h * 0.38, l * 0.5, w * 0.8, 0.14, 0.1), ...g(0xe8f6ff, 4) }, { geo: B, m: M4(0, h * 0.45, -l * 0.5, w * 0.84, 0.14, 0.1), ...g(0xff1c3c, 3.4) }, { geo: B, m: M4(0, h * 0.4, -l * 0.5 - 2.6, 0.22, 0.05, 5), ...g(0xff2a4a, 0.8) }]);
}
/** Vẽ hàng loạt xe bằng InstancedMesh, 2 mức chi tiết. */
export class Fleet {
  constructor(scene, near, far) {
    const m = vehicleMaterial(); this.sets = {}; for (const t of TYPES) { const mk = (g, cap, cast) => { const im = new THREE.InstancedMesh(g, m, cap); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); im.count = 0; im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; im.layers.enable(1); scene.add(im); return im; }; this.sets[t] = { near: mk(vehicleGeometry(t), near, true), far: mk(farGeo(t), far, false) }; }
  }
  begin() { for (const t in this.sets) { this.sets[t].near.count = 0; this.sets[t].far.count = 0; } }
  add(type, m, c, near) { const s = this.sets[type]; const im = near && s.near.count < s.near.instanceMatrix.count ? s.near : s.far; const k = im.count; if (k >= im.instanceMatrix.count) return; im.instanceMatrix.array.set(m, k * 16); const a = im.instanceColor.array; a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; im.count = k + 1; }
  end() { for (const t in this.sets) for (const im of [this.sets[t].near, this.sets[t].far]) { if (!im.count) { im.visible = false; continue; } im.visible = true; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, im.count * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, im.count * 3); im.instanceColor.needsUpdate = true; } }
}
const colors = PAINTS.map((c) => new THREE.Color(c)); const YEL = new THREE.Color(0xffb020), WHITE = new THREE.Color(0xffffff);
const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // +z, +x, -z, -x
const SPAN = 1700;
export const AIR_LEVELS = { x: [44, 118, 214], z: [58, 132, 236] };

export class Traffic {
  constructor(scene, q) {
    this.fleet = new Fleet(scene, 60, 420); this.t = 0; this.air = []; this.cars = []; const r = mulberry(321);
    // ---- làn bay
    for (let k = 0; k < 800; k++) { const ax = r.chance(0.5) ? 'x' : 'z', lv = r() < 0.52 ? 0 : r() < 0.62 ? 1 : 2, road = lv === 0 ? r.int(1, N - 1) : r.int(3, 12), dir = r.chance(0.5) ? 1 : -1, type = r.pick(['taxi', 'taxi', 'pod', 'pod', 'gt', 'truck', 'bus']); this.air.push({ ax, y: AIR_LEVELS[ax][lv] + r.range(-2.5, 2.5) + (r.chance(0.5) ? 6 : 0), c: roadPos(road) + dir * (ax === 'x' ? 1 : -1) * r.pick([4.5, 10]), dir, s: r() * SPAN, v: (type === 'truck' || type === 'bus' ? 17 : r.range(24, 34)) + lv * 7, type, col: type === 'taxi' ? YEL : r.pick(colors), off: 0, x: 0, z: 0 }); }
    this.setQuality(q);
  }
  setQuality(q) { this.nAir = q.air; this.nCars = q.cars; while (this.cars.length < this.nCars) this.cars.push({ alive: false, wait: Math.random() * 1.5 }); }

  /** Đèn giao thông: true nếu trục dọc (z) được đi. */
  green(i, j, dir) { const ph = (this.t / 11 + ((i + j) % 2) * 0.5) % 1; const z = dir % 2 === 0; return z ? ph < 0.42 : ph > 0.5 && ph < 0.92; }
  spawn(c, f, first) {
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * 6.283, d = first ? rand(30, 260) : rand(170, 290), i = Math.round((f.x + Math.cos(a) * d + HALF) / PITCH), j = Math.round((f.z + Math.sin(a) * d + HALF) / PITCH), dir = Math.floor(Math.random() * 4); if (i < 0 || j < 0 || i > N || j > N - 1) continue; const [dx, dz] = DIR[dir], ni = i + dx, nj = j + dz; if (ni < 0 || nj < 0 || ni > N || nj > N - 1) continue;
      Object.assign(c, { alive: true, i, j, dir, lane: Math.random() < 0.5 ? 0 : 1, s: rand(20, 90), v: 8, type: pick(['taxi', 'taxi', 'pod', 'pod', 'gt', 'gt', 'truck', 'bus', 'bike', 'pod', 'taxi', Math.random() < 0.4 ? 'cop' : 'pod']), turn: null, bob: Math.random() * 6, stuck: 0 }); c.vmax = c.type === 'truck' || c.type === 'bus' ? rand(9, 11) : rand(12, 17); c.col = c.type === 'taxi' ? YEL : c.type === 'cop' ? WHITE : c.type === 'bus' ? colors[pick([1, 5, 8])] : pick(colors); this.place(c); c.yaw = Math.atan2(dx, dz);
      if (this.cars.some((o) => o !== c && o.alive && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < 130)) { c.alive = false; continue; } if (!first && this.eye && this.inView(c)) { c.alive = false; continue; } return true;
    } return false;
  }
  inView(c) { const e = this.eye, dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz); return d < 240 && (dx * this.look.x + dz * this.look.z) / d > 0.5; }
  place(c) {
    if (c.turn) { const t = c.turn, u = clamp(c.s / t.L), a = 1 - u; c.x = a * a * t.x0 + 2 * a * u * t.x1 + u * u * t.x2; c.z = a * a * t.z0 + 2 * a * u * t.z1 + u * u * t.z2; c.tyaw = Math.atan2(2 * a * (t.x1 - t.x0) + 2 * u * (t.x2 - t.x1), 2 * a * (t.z1 - t.z0) + 2 * u * (t.z2 - t.z1)); return; }
    const [dx, dz] = DIR[c.dir], o = c.lane ? 9.4 : 3.6; c.x = roadPos(c.i) + dx * c.s - dz * o; c.z = roadPos(c.j) + dz * c.s + dx * o; c.tyaw = Math.atan2(dx, dz);
  }
  beginTurn(c) {
    const [dx, dz] = DIR[c.dir], ni = c.i + dx, nj = c.j + dz; const opts = []; for (const [k, w] of [[0, 5], [1, 2], [3, 2]]) { const d = (c.dir + k) % 4, [ex, ez] = DIR[d]; if (ni + ex < 0 || nj + ez < 0 || ni + ex > N || nj + ez > N - 1) continue; for (let q = 0; q < w; q++) opts.push(d); } const nd = opts.length ? pick(opts) : (c.dir + 2) % 4; const [ex, ez] = DIR[nd]; const o0 = c.lane ? 9.4 : 3.6, X = roadPos(ni), Z = roadPos(nj); const t = { x0: X - dx * 17 - dz * o0, z0: Z - dz * 17 + dx * o0, x2: X + ex * 17 - ez * o0, z2: Z + ez * 17 + ex * o0 };
    if (nd === c.dir) { t.x1 = (t.x0 + t.x2) / 2; t.z1 = (t.z0 + t.z2) / 2; } else { t.x1 = dx ? t.x2 : t.x0; t.z1 = dx ? t.z0 : t.z2; } t.L = Math.hypot(t.x1 - t.x0, t.z1 - t.z0) * 0.86 + Math.hypot(t.x2 - t.x1, t.z2 - t.z1) * 0.86; c.turn = t; c.s = 0; c.i = ni; c.j = nj; c.dir = nd;
  }
  /** obstacles: danh sách {x,z,r} (người chơi, xe thật, cảnh sát…) mà xe phải nhường. */
  update(dt, focus, cam, obstacles) {
    this.t += dt; this.eye = cam.position; this.look = _v.set(0, 0, -1).applyQuaternion(cam.quaternion); const F = this.fleet; F.begin(); const e = cam.position;
    for (let k = 0; k < this.nAir; k++) {
      const a = this.air[k]; a.s = (a.s + a.v * dt) % SPAN; const ce = a.ax === 'x' ? e.x : e.z; let u = a.s * a.dir - ce; u -= Math.floor(u / SPAN + 0.5) * SPAN; const w = u; u += ce; if (a.gone > 0) { a.gone -= dt; continue; } a.off *= 1 - damp(0.8, dt); if (a.ax === 'x') { a.x = u; a.z = a.c + a.off; } else { a.z = u; a.x = a.c + a.off; } const edge = clamp((SPAN / 2 - Math.abs(w)) / 60); if (edge <= 0.02) continue; const y = a.y + Math.sin(this.t * 1.3 + k) * 0.25; a.cy = y;
      const s = edge, m = _m; if (a.ax === 'x') { m[0] = 0; m[2] = -s * a.dir; m[8] = s * a.dir; m[10] = 0; } else { m[0] = s * a.dir; m[2] = 0; m[8] = 0; m[10] = s * a.dir; } m[5] = s; m[12] = a.x; m[13] = y; m[14] = a.z; const d2 = (a.x - e.x) ** 2 + (y - e.y) ** 2 + (a.z - e.z) ** 2; F.add(a.type, m, a.col, d2 < 8100);
    }
    const first = !this.started; this.started = true;
    for (let k = 0; k < this.nCars; k++) {
      const c = this.cars[k]; if (!c.alive) { c.wait -= dt; if (first || c.wait <= 0) { c.wait = 0.6; if (focus.y < 160) this.spawn(c, focus, first); } if (!c.alive) continue; }
      if ((c.x - focus.x) ** 2 + (c.z - focus.z) ** 2 > 330 * 330) { c.alive = false; c.wait = Math.random(); continue; }
      let want = c.vmax; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), my = SPEC[c.type].hl; if (!c.turn) { const left = 103 - c.s; if (left < c.v * 1.3 + 4 && !this.green(c.i + DIR[c.dir][0], c.j + DIR[c.dir][1], c.dir)) want = left < 1.2 ? 0 : Math.min(want, left * 0.9); } else want = Math.min(want, 9.5);
      const see = 7 + c.v * 1.05 + my; for (const o of this.cars) { if (o === c || !o.alive) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz; if (f < 0.5 || f > see + 3) continue; const l = Math.abs(dx * fz - dz * fx); if (l < 1.9) want = Math.min(want, Math.max(0, (f - my - SPEC[o.type].hl - 1.6) * 0.9)); }
      let honk = false; for (const o of obstacles) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz; if (f < 0 || f > see + o.r) continue; if (o.y > 4) continue; const l = Math.abs(dx * fz - dz * fx); if (l < 1.4 + o.r) { want = Math.min(want, Math.max(0, (f - my - o.r - 1.2) * 0.8)); honk = true; } }
      if (c.panic > 0) { c.panic -= dt; want = Math.max(want, 22); }
      c.v += clamp(want - c.v, -26 * dt, 7 * dt); if (c.v < 0.4) { c.stuck += dt; if (honk && c.stuck > 2.2) { c.stuck = -4 - Math.random() * 6; this.onHonk?.(c); } if (c.stuck > 26 && !this.inView(c)) { c.alive = false; continue; } } else c.stuck = Math.min(c.stuck, 0);
      c.s += c.v * dt; if (c.turn) { if (c.s >= c.turn.L) { c.s = 17 + (c.s - c.turn.L); c.turn = null; } } else if (c.s >= 103) this.beginTurn(c); this.place(c); c.yaw = lerpAngle(c.yaw, c.tyaw, damp(12, dt)); const y = 0.42 + Math.sin(this.t * 2.1 + c.bob) * 0.05; c.y = y; const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), m = _m; m[0] = cs; m[2] = -sn; m[8] = sn; m[10] = cs; m[5] = 1; m[12] = c.x; m[13] = y; m[14] = c.z; F.add(c.type, m, c.col, (c.x - e.x) ** 2 + (c.z - e.z) ** 2 + e.y * e.y < 9000);
    }
    F.end();
  }
  /** Xe giao thông gần nhất quanh điểm (cả trên không). */
  nearest(p, r) { let best = null, bd = r * r; for (const c of this.cars) { if (!c.alive) continue; const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 + (c.y - p.y) ** 2; if (d < bd) { bd = d; best = c; } } if (p.y > 25) for (let k = 0; k < this.nAir; k++) { const c = this.air[k]; if (c.gone > 0) continue; const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 + ((c.cy ?? c.y) - p.y) ** 2; if (d < bd) { bd = d; best = c; } } return best; }
  /** Lấy xe ra khỏi luồng để biến thành xe vật lý. */
  take(c) { const air = 'ax' in c; const o = { type: c.type, color: c.col.getHex(), x: c.x, y: air ? c.cy : c.y, z: c.z, yaw: air ? (c.ax === 'x' ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI) : c.yaw, v: c.v, air }; if (air) c.gone = 40; else { c.alive = false; c.wait = 5; } return o; }
  scare(p, r) { for (const c of this.cars) if (c.alive && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r * r) c.panic = 5; }
}
const _m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), _v = new THREE.Vector3();
