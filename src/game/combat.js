import * as THREE from 'three';
import { G } from '../gfx/globals.js';
import { P as K, B } from '../gfx/fxparts.js';
import { vehicleMaterial } from '../entities/vehicleSkin.js';
import { Q, weld, cyl, cone, rbox, disc, at, CARBON, METAL, glow, plasma } from '../entities/vehicleParts.js';
import { Vehicle } from '../entities/vehicle.js';
import { SPEC } from '../entities/vehicleModels.js';
import { M4 } from '../world/geo.js';
import { ROAD, HALF, PITCH, N, roadPos, WATER_Y } from '../world/layout.js';
import { clamp, damp, rand, TAU } from '../core/util.js';

/** Kiểu đạn của từng phe: màu, độ dày, độ loé, âm thanh. */
export const FOE = { cop: { c: [6, 2, 0.5], w: 0.08, len: 6, k: 0.8, s: 'cop' }, guard: { c: [6.5, 1.2, 0.3], w: 0.08, len: 6, k: 0.9, s: 'cop' }, drone: { c: [6.5, 0.7, 1], w: 0.075, len: 5, k: 0.8, s: 'cop' }, cruiser: { c: [6.5, 2.2, 0.5], w: 0.13, len: 9, k: 1.7, s: 'gunship', v: 300 }, boss: { c: [7.5, 2.4, 0.5], w: 0.26, len: 13, k: 3.4, s: 'gunship', v: 260 } };
let rocketG; const rocketGeo = () => { if (rocketG) return rocketG; const o = Q.k; Q.k = 1; rocketG = weld([{ geo: cyl(0.085, 0.085, 0.8, 16), m: at(0, 0, 0, Math.PI / 2), color: 0xe8eef8, metal: 0.4, rough: 0.3 }, { geo: cone(0.085, 0.28, 16), m: at(0, 0, 0.54, Math.PI / 2), color: 0xff6a20, metal: 0.3, rough: 0.35 }, { geo: cyl(0.09, 0.09, 0.05, 16), m: at(0, 0, 0.26, Math.PI / 2), ...glow(0x2ad8ff, 3) }, { geo: cyl(0.06, 0.08, 0.12, 14), m: at(0, 0, -0.45, Math.PI / 2), ...METAL }, { geo: disc(14), m: M4(0, 0, -0.52, 0.06, 1, 0.06, -Math.PI / 2), ...plasma(0xffb050, 5, 3) }, ...[0, 1, 2, 3].map((k) => ({ geo: rbox(0.012, 0.22, 0.2, 0.004), m: at(0, 0, 0, 0, 0, k * Math.PI / 2 + 0.78).multiply(M4(0, 0.16, -0.32)), ...CARBON }))]); Q.k = o; return rocketG; };

/** Phần chiến đấu và rượt đuổi của Game (ghép vào Game.prototype). */
export const Combat = {
  fxSetup() { const c = this.col; this.fx.floor = (x, z, y) => c.ground(x, z, y ?? 1e3, 0.2, true); this.fx.wet = (x, z) => { c.ground(x, z, 1.5, 0.2, true); return c.onWater; }; this.pipe.warp = this.fx.warp; this.blocks = []; },
  /** Đạn người chơi: gây sát thương ngay, hình ảnh viên đạn bay tới rồi mới nổ tia lửa. */
  bullet(o, d, W, by) {
    const r = this.aimRay(o, d, W.range, by), e = r.ent, n = r.n, end = o.clone().addScaledVector(d, r.t), dd = d.clone(); if (e) this.damageEnt(e, W.dmg * rand(0.9, 1.1), by, d, end); const metal = e && (e.spec || e.mesh || e.bot || e.alive !== undefined || e.m);
    this.fx.bolt(o, end, W.col, { w: W.bw || 0.07, len: W.bl || 6, hit: () => { if (e) { this.fx.impact(end, -dd.x, -dd.y + 0.2, -dd.z, metal ? W.col : [2.4, 1.2, 0.8], metal ? 'metal' : 'flesh', W.ik || 1); this.sound(metal ? 'clang' : 'hit', end, 0.6); } else if (n) { this.fx.impact(end, n.nx, n.ny, n.nz, W.col, end.y < WATER_Y + 0.1 ? 'water' : 'wall', W.ik || 1); if (Math.random() < 0.35) this.sound('zap', end, 0.5); } } });
  },
  /** Đạn kẻ địch: trúng thì gây sát thương, trượt thì bay vèo qua và găm vào tường, mặt đường, mặt nước. */
  foeShot(o, T, hit, dmg, by, st = FOE.cop, spread = 1.6) {
    const fx = this.fx, P = this.player, A = o.clone(), E = T.clone(); if (!hit) E.add(_a.set(rand(-1, 1), rand(-0.6, 0.9), rand(-1, 1)).normalize().multiplyScalar(spread * rand(0.8, 1.5))); const d = E.clone().sub(A), L = d.length() || 1; d.divideScalar(L); fx.muzzle(A, d, st.c, st.k); this.sound(st.s, A, 1);
    if (hit) { this.hitPlayer(dmg, by); fx.bolt(A, E, st.c, { w: st.w, len: st.len, v: st.v, hit: () => { const v = P.vehicle; P.center(E); if (v) { E.x -= d.x * v.spec.hw; E.z -= d.z * v.spec.hw; E.y += rand(-0.3, 0.4); } fx.impact(E, -d.x, 0.3, -d.z, st.c, v ? 'metal' : 'flesh', st.k * 0.8); if (v) this.sound('clang', E, 0.7); } }); return; }
    const h = this.col.ray(A.x, A.y, A.z, d.x, d.y, d.z, L + 130); E.copy(A).addScaledVector(d, h ? h.t : L + 130); fx.bolt(A, E, st.c, { w: st.w, len: st.len, v: st.v, whiz: () => this.sound('whiz', null, 0.8), hit: h ? () => { fx.impact(E, h.nx, h.ny, h.nz, st.c, E.y < WATER_Y + 0.1 ? 'water' : 'wall', st.k); if (st.k > 2) fx.explosion(E, 1.6, { small: true, parts: 0 }); } : null });
  },
  rocket(o, d, by, opt = {}) {
    const m = new THREE.Mesh(rocketGeo(), vehicleMaterial()), mine = by === this.player; m.position.copy(o); m.scale.setScalar(mine ? 1 : 1.5); m.layers.enable(1); this.scene.add(m); const R = { m, p: o.clone(), d: d.clone(), t: 0, by, lock: mine ? this.lockOn(o, d) : null, dmg: opt.dmg ?? (mine ? 150 : 65), R: opt.R ?? 7.5, n: opt.swarm ?? (mine ? 5 : 0), ph: rand(0, TAU), last: [], e: 0, foe: !mine }; this.rockets.push(R);
    this.fx.muzzle(o, d, [6, 2.8, 0.8], 2.6); for (let i = 0; i < 9; i++) this.fx.sm.add(K.smoke, o.x, o.y, o.z, -d.x * rand(2, 9) + rand(-1, 1), -d.y * 4 + rand(0, 1), -d.z * rand(2, 9) + rand(-1, 1), 0.8, 0.82, 0.86, rand(0.5, 1.2), 0.3, 2, { a: 0.5, dr: 2.4 }); return R;
  },
  flyRockets(dt) {
    const fx = this.fx; for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]; r.t += dt; if (r.lock && !r.lock.dead && !r.lock.gone && r.lock.active !== false) { _a.copy(r.lock.pos).sub(r.p).normalize(); r.d.lerp(_a, damp(4.5, dt)).normalize(); } const st = (r.foe ? 78 : 62 + Math.min(1, r.t * 2.4) * 62) * dt, h = this.aimRay(r.p, r.d, st + 0.5, r.by), mv = Math.min(st, h.t); const x0 = r.p.x, y0 = r.p.y, z0 = r.p.z; r.p.addScaledVector(r.d, mv); r.m.position.copy(r.p); r.m.quaternion.setFromUnitVectors(_z, r.d); r.m.rotateZ(r.t * 9);
      const c = r.foe ? [7, 1.6, 0.4] : [6.5, 3, 0.9]; _b.copy(r.p).addScaledVector(r.d, -0.55); fx.plume(_b, -r.d.x, -r.d.y, -r.d.z, 3.4, 0.3, c, 1.3); fx.glow(_b, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 2.6); if (Math.random() < 0.4) fx.light(_b, [1, 0.5, 0.2], 90, 20, 14);
      r.e += mv; while (r.e > 0.75) { r.e -= 0.75; const u = r.e / Math.max(mv, 0.01), k = r.foe ? 0.42 : 0.82; fx.sm.add(K.smoke, r.p.x + (x0 - r.p.x) * u - r.d.x * 0.7, r.p.y + (y0 - r.p.y) * u - r.d.y * 0.7, r.p.z + (z0 - r.p.z) * u - r.d.z * 0.7, rand(-0.35, 0.35), rand(-0.1, 0.5), rand(-0.35, 0.35), k, k, k * 1.05, rand(1.1, 2.1), 0.34, rand(1.5, 2.6), { a: 0.55, dr: 0.5, in: 0.04 }); }
      if (r.n) { _u.set(0, 1, 0).cross(r.d); if (_u.lengthSq() < 0.01) _u.set(1, 0, 0); _u.normalize(); _w.crossVectors(r.d, _u); const rr = 1.9 * Math.sin(Math.min(1, r.t * 3.4) * 1.571); for (let k = 0; k < r.n; k++) { const a = r.ph + k * TAU / r.n + r.t * 12, q = [r.p.x + (_u.x * Math.cos(a) + _w.x * Math.sin(a)) * rr - r.d.x * (0.6 + k % 2), r.p.y + (_u.y * Math.cos(a) + _w.y * Math.sin(a)) * rr - r.d.y * (0.6 + k % 2), r.p.z + (_u.z * Math.cos(a) + _w.z * Math.sin(a)) * rr - r.d.z * (0.6 + k % 2)]; if (r.last[k]) fx.lines.push({ k: B.trail, a: r.last[k], b: q, w0: 0.07, w1: 0.07, g: 0.3, c: k % 2 ? [1.2, 3.4, 5.4] : [5, 2.4, 0.7], t: 0.75, m: 0.75, a0: 0.3, sd: k * 0.3 }); r.last[k] = q; _b.set(...q); fx.glow(_b, k % 2 ? 1.5 : 6, k % 2 ? 4 : 3, k % 2 ? 6.5 : 0.9, 1.3); } }
      if (h.t < st + 0.5 || r.t > 4) { const at0 = r.p.clone(); this.explode(at0, r.R, r.dmg, r.by); for (let k = 0; k < r.n; k++) { const a = r.ph + k * TAU / r.n; fx.later(0.05 + k * 0.055, () => fx.explosion(_b.set(at0.x + Math.cos(a) * 3.6, at0.y + rand(-0.6, 2.4), at0.z + Math.sin(a) * 3.6), 3.2, { small: true, parts: 1 })); } r.m.removeFromParent(); this.rockets.splice(i, 1); }
    }
  },
  /** Hạ xe địch: chậm hình chớp nhoáng + đếm chuỗi hạ gục. */
  takedown(v) { this.combo = this.time - (this.comboT ?? -99) < 9 ? this.combo + 1 : 1; this.comboT = this.time; const n = this.combo; this.stats.kills++; this.hud.feat(n > 1 ? `HẠ GỤC ×${n}` : 'HẠ GỤC', v.spec.name); this.addCash(150 * n); this.sound('impact', null, 1); if (this.slow === 1 && !this.cut && !this.ending) { this.slowT = 0.62; } },
  slowmo(raw) { if (!(this.slowT > 0) || this.ending) return; this.slowT -= raw; this.slow = this.slowT <= 0 ? 1 : this.slowT < 0.3 ? 1 - this.slowT / 0.3 * 0.7 : 0.3; },
  /** Lướt sát xe khác ở tốc độ cao. */
  nearMiss() {
    const P = this.player, v = P.vehicle; if (!v || P.speed < 30 || this.cut || this.time < (this.nmT || 0)) return; const p = v.pos, f = v.fwd(_a), hit = (c, y) => { if (Math.abs(y - p.y) > 2.6 || c.nm > this.time) return false; const dx = c.x - p.x, dz = c.z - p.z; if (dx * dx + dz * dz > 90) return false; const l = Math.abs(dx * f.z - dz * f.x), s = SPEC[c.type]; if (Math.abs(dx * f.x + dz * f.z) > 3 || l > s.hw + v.spec.hw + 1.7) return false; c.nm = this.time + 8; return true; };
    let ok = false; if (p.y < 6) { for (const c of this.traffic.cars) if (c.alive && hit(c, c.y)) { ok = true; break; } } else for (let k = 0; k < this.traffic.nAir; k++) { const c = this.traffic.air[k]; if (hit(c, c.cy ?? c.y)) { ok = true; break; } } if (!ok) return; this.nmT = this.time + 1; this.miss = this.time - (this.missT ?? -99) < 7 ? this.miss + 1 : 1; this.missT = this.time; this.sound('whoosh', null, 1); this.hud.feat(this.miss > 1 ? `NÉ SÁT ×${this.miss}` : 'NÉ SÁT', `+₵${20 * this.miss}`, true); this.cash += 20 * this.miss; this.hud.cash(this.cash);
  },
  /** Đèn chớp đỏ–xanh, chùm sáng quét của xe tuần tra. */
  copLights(v, cone) {
    const c = this.camera.position, d2 = c.distanceToSquared(v.pos); if (d2 > 250000) return; const n = G.uNight.value, t = this.time * 5.5 + v.pos.x * 0.01, r = Math.floor(t) % 2, pk = Math.max(0, 1 - (t % 1) * 1.1), s = 1.5 + n * 1.6 + Math.sqrt(d2) * 0.012, e = v.root.rotation; for (const q of [1, -1]) { const on = (q > 0) === !!r; if (!on) continue; _b.set(q * 0.36, 1.74, -0.2).applyEuler(e).add(v.pos); const col = q > 0 ? [7, 0.5, 0.7] : [0.5, 1.4, 8]; this.fx.glow(_b, col[0] * pk, col[1] * pk, col[2] * pk, s * 1.5, 0.12 * pk); this.fx.glow(_b, col[0] * pk * 0.35, col[1] * pk * 0.35, col[2] * pk * 0.35, s * 4.6); if (d2 < 2500) this.fx.light(_b, q > 0 ? [1, 0.08, 0.12] : [0.1, 0.28, 1], 26 + n * 130, 22, 12); }
    if (n > 0.2 && d2 < 60000) { const a = this.time * 6.5; _b.set(0, 1.76, -0.2).applyEuler(e).add(v.pos); this.fx.cone(_b, Math.cos(a), -0.16, Math.sin(a), 15, 3.2, [2.2, 0.1, 0.16], n * 0.5); this.fx.cone(_b, -Math.cos(a), -0.16, -Math.sin(a), 15, 3.2, [0.12, 0.4, 2.6], n * 0.5); if (cone) { _d.copy(cone).sub(v.pos); const L = _d.length(); _d.divideScalar(L || 1); _b.set(0, 0.2, 1.4).applyEuler(e).add(v.pos); this.fx.cone(_b, _d.x, _d.y, _d.z, L * 1.1, 1 + L * 0.075, [1.5, 1.9, 2.4], n * 0.42); } }
  },
  /** Chốt chặn: ba xe tuần tra nằm ngang đường, lính nấp phía sau. */
  roadblock() {
    const P = this.player, v = P.vehicle; if (!v || v.pos.y > 7 || P.speed < 16 || this.blocks.length) return false; const f = v.fwd(_a), ax = Math.abs(f.x) > Math.abs(f.z), s = Math.sign(ax ? f.x : f.z), side = ax ? P.pos.z : P.pos.x, k = Math.round((side + HALF) / PITCH), c = roadPos(k); if (Math.abs(side - c) > ROAD / 2 || k < 0 || k > N) return false;
    let u = (ax ? P.pos.x : P.pos.z) + s * rand(150, 200); const cell = Math.floor((u + HALF) / PITCH); u = roadPos(cell) + PITCH / 2 + rand(-14, 14); const dist = (u - (ax ? P.pos.x : P.pos.z)) * s; if (dist < 105 || Math.abs(u) > HALF - 30 || (!ax && u > 830)) return false; const gap = rand(0, 1) < 0.5 ? 1 : -1;
    [-8.6, -2.7, 3.2].forEach((o, i) => { o *= gap; const x = ax ? u + rand(-1, 1) : c + o, z = ax ? c + o : u + rand(-1, 1), w = new Vehicle(this, 'cop', 0xffffff, x, 0.6, z, (ax ? 0 : Math.PI / 2) + rand(-0.25, 0.25) + (i % 2 ? Math.PI : 0)); w.temp = true; w.block = true; this.blocks.push(w); if (i < 2) { const n = this.freeCop(); if (n) n.spawn(ax ? u + s * 3.4 : c + o + rand(-1, 1), 0.2, ax ? c + o + rand(-1, 1) : u + s * 3.4, 60 + this.wanted * 10, Math.atan2(-(ax ? s : 0), -(ax ? 0 : s))); } }); this.hud.toast('Thiết Ưng dựng chốt chặn phía trước!', 2); this.sound('star'); return true;
  },
  chase(dt) {
    for (let i = this.blocks.length - 1; i >= 0; i--) { const v = this.blocks[i]; if (v.gone || v.dead || v.driver === 'player') { this.blocks.splice(i, 1); continue; } if (v.pos.distanceToSquared(this.player.pos) > 44000 || !this.wanted) { this.blocks.splice(i, 1); continue; } this.copLights(v); } for (const c of this.cruisers) if (!c.done) this.copLights(c.v, c.los || this.wanted ? this.player.pos : null);
    if (this.wanted >= 3 && !this.searching) { this.rbT = (this.rbT ?? 9) - dt; if (this.rbT < 0) this.rbT = this.roadblock() ? rand(26, 40) : 1.5; } this.nearMiss();
  },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
