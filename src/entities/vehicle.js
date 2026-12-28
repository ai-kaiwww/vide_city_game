import * as THREE from 'three';
import { SPEC, makeVehicle } from './vehicleModels.js';
import { clamp, damp, rand } from '../core/util.js';

const HOVER = 0.42;
/** Miệng phụt của từng xe: [ngang, cao, trước–sau, bán kính, độ dài lửa, màu]. */
const CYN = [0.7, 2.6, 6], AMB = [6, 2.6, 0.7], NOZ = { gt: [0.34, 0.42, -2.16, 0.1, 1, CYN], pod: [0.34, 0.56, -2.2, 0.13, 1, CYN], taxi: [0.38, 0.5, -2.5, 0.12, 0.8, AMB], cop: [1.22, 0.76, -2.95, 0.17, 1.1, [0.9, 2.2, 6.5]], bike: [0.12, 0.62, -1.32, 0.07, 0.8, CYN], bus: [0.62, 0.86, -5.95, 0.2, 0.8, [0.9, 6, 3]], jet: [0.62, 1.12, -4.5, 0.36, 1.7, [1.2, 3, 7]] };
/** Xe thật có vật lý: lướt trên đường, cất cánh, giữ độ cao, va chạm, cháy nổ. */
export class Vehicle {
  constructor(game, type, color, x, y, z, yaw = 0) {
    this.g = game; this.type = type; this.spec = SPEC[type]; this.color = color; this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3(); this.yaw = yaw; this.yr = 0; this.pitch = 0; this.roll = 0; this.hp = this.spec.hp; this.driver = null; this.flying = y > 6; this.nitro = 1; this.age = 0; this.dead = false; this.burn = 0; this.hitCd = 0; this.speed = 0;
    this.root = makeVehicle(type, color); this.rings = this.root.userData.rings;
    this.root.rotation.order = 'YXZ'; this.ringA = 0; game.scene.add(this.root); game.vehicles.push(this); this.sync();
  }
  paint(c) { this.color = c; this.root.userData.set(c); }
  /** Đổi mức chi tiết theo khoảng cách nhìn (đã tính cả ống kính). */
  lod(cam, zoom) { this.root.userData.lod(cam.distanceTo(this.pos) * zoom); }
  fwd(o) { return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  sync() { this.root.position.copy(this.pos); this.root.rotation.set(this.pitch, this.yaw, this.roll); }

  /** c = { th, st, up, down, boost, brake } (−1..1) */
  step(dt, c = IDLE) {
    const s = this.spec, p = this.pos, v = this.vel, g = this.g; this.age += dt; this.hitCd -= dt; let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let vf = v.x * fx + v.z * fz, vl = -v.x * fz + v.z * fx;
    if (!this.driver && !this.flying && Math.abs(vf) + Math.abs(vl) + Math.abs(v.y) < 0.05 && this.age > 1.5 && !this.burn) { this.speed = 0; return; } // xe đỗ: ngủ
    const boost = c.boost && this.nitro > 0.02 && c.th > 0; this.boosting = boost; this.nitro = clamp(this.nitro + (boost ? -dt * 0.24 : dt * 0.1)); const vmax = s.vmax * (boost ? 1.32 : 1);
    if (this.dead) c = IDLE;
    if (c.th > 0) vf += (vf < 0 ? s.acc * 2.2 : s.acc * (boost ? 1.7 : 1) * Math.max(0, 1 - (vf / vmax) ** 2)) * c.th * dt; else if (c.th < 0) vf += (vf > 1 ? -s.acc * 2.1 : vf > -13 ? -s.acc * 0.6 : 0) * -c.th * dt; else vf *= Math.exp(-(this.driver ? 0.42 : 1.6) * dt); if (vf > vmax) vf += (vmax - vf) * damp(1.4, dt); if (c.brake) vf *= Math.exp(-2.4 * dt);
    vl *= Math.exp(-(c.brake ? 0.9 : this.flying ? 2.6 : 4.6) * dt);
    const k = clamp(Math.abs(vf) / 10), sr = c.st * s.turn * ((k * (1 - 0.5 * clamp(Math.abs(vf) / s.vmax))) * (vf < -0.5 ? -1 : 1) + (this.flying ? 0.55 * (1 - k) : 0)) * (c.brake ? 1.5 : 1); this.yr += (sr - this.yr) * damp(7, dt); this.yaw -= this.yr * dt; fx = Math.sin(this.yaw); fz = Math.cos(this.yaw); v.x = fx * vf - fz * vl; v.z = fz * vf + fx * vl;
    // cao độ
    const gy = g.col.ground(p.x, p.z, p.y + 0.95, s.hw * 0.55, true) + HOVER; this.overWater = g.col.onWater; this.agl = p.y - gy;
    if (this.dead) this.flying = false; if (c.up) this.flying = true;
    if (this.flying) { const vt = c.up ? 17 + Math.max(0, vf) * 0.08 : c.down ? -19 : 0; v.y += (vt - v.y) * damp(c.up || c.down ? 2.6 : 3.4, dt); if (this.agl < 0.7 && !c.up) this.flying = false; }
    else if (p.y > gy + 0.5) v.y -= 20 * dt; else v.y += ((gy + Math.sin(this.age * 2.1) * 0.035 - p.y) * 90 - v.y * 13) * dt;
    if (p.y > 640 && v.y > 0) v.y *= 0.8; const dist = Math.hypot(p.x, p.z); if (dist > 2500) { v.x -= p.x / dist * 90 * dt; v.z -= p.z / dist * 90 * dt; }
    // di chuyển chia bước nhỏ để không xuyên tường ở tốc độ cao
    const sp = v.length(), n = Math.max(1, Math.ceil(sp * dt / 0.9)), h = dt / n; for (let i = 0; i < n; i++) { p.x += v.x * h; p.z += v.z * h; p.y += v.y * h; this.collide(); }
    if (p.y < gy - 0.25 && !this.flying) { if (v.y < -14) this.impact(-v.y * 0.7, 0, 1, 0); p.y = gy - 0.25; v.y = Math.max(v.y, 0); } if (p.y < gy - 0.3) { p.y = gy - 0.3; if (v.y < 0) v.y = 0; }
    if (v.y > 0) { const c2 = g.col.ceiling(p.x, p.z, p.y + s.h * 0.5, s.hw * 0.7); if (c2 < p.y + s.h + 0.2) { p.y = Math.max(gy - 0.2, c2 - s.h - 0.2); v.y = 0; } }
    this.speed = vf; const D = damp(5, dt); this.roll += (clamp(this.yr * vf * 0.011, -0.5, 0.5) - this.roll) * D; this.pitch += (clamp(-v.y * 0.013 + (c.th > 0 ? 0.03 : c.th < 0 && vf > 2 ? -0.05 : 0), -0.4, 0.4) - this.pitch) * D;
    if (this.rings) { const t = this.flying ? 1 : 0; this.ringA += (t - this.ringA) * damp(4, dt); for (const r of this.rings) { r.rotation.z = this.ringA * Math.PI / 2 * r.userData.s; r.children[0].rotation.x += vf * dt * 2.4 * (1 - this.ringA); } }
    if (!this.dead && this.hp < this.spec.hp * 0.35 && Math.random() < dt * 14) g.fx.smoke(this.pos, 1, 0.8, 0.07);
    if (this.hp <= 0 && !this.dead) { this.burn += dt; if (!this.lit) { this.lit = true; g.fx.burn(this, 2.7, 0.8); } if (this.burn > 2.6) this.explode(); }
    this.sync(); this.exhaust(boost);
  }
  /** Đuôi lửa động cơ: dài và sáng theo ga, bùng lên khi tăng tốc. */
  exhaust(boost) {
    const g = this.g, z = NOZ[this.type]; if (!z || !this.driver || this.dead || g.camera.position.distanceToSquared(this.pos) > 90000) return; const th = clamp(Math.abs(this.speed) / this.spec.vmax), b = boost ? 1 : 0, w = z[3] * (1.25 + b * 0.75), L = (0.35 + th * 1.5 + b * 3) * z[4] * rand(0.88, 1.12), e = this.root.rotation; this.bk = (this.bk || 0) + (b - (this.bk || 0)) * 0.2; _q.set(0, 0, -1).applyEuler(e);
    for (const s of [1, -1]) { _p.set(s * z[0], z[1], z[2]).applyEuler(e).add(this.pos); g.fx.plume(_p, _q.x, _q.y, _q.z, L, w, z[5], 0.4 + th * 0.5 + b * 0.8); if (b) g.fx.glow(_p, z[5][0] * 0.5, z[5][1] * 0.5, z[5][2] * 0.5, w * 9); }
    if (b && !this.wasB && this.driver === 'player') { _p.set(0, z[1], z[2] - 0.6).applyEuler(e).add(this.pos); g.fx.fi.add(4, _p.x, _p.y, _p.z, this.vel.x * 0.9, this.vel.y, this.vel.z * 0.9, 1.5, 3, 5, 0.3, 0.5, 5.5, { dr: 0 }); g.sound('boost', null, 1); } this.wasB = b;
  }
  collide() {
    const s = this.spec, p = this.pos, r = s.hw * 1.02, L = Math.max(0, s.hl - s.hw), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); for (const k of L > 0.4 ? [1, -1] : [0]) { _p.set(p.x + fx * L * k, 0, p.z + fz * L * k); const ox = _p.x, oz = _p.z, h = this.g.col.push(_p, r, p.y + 0.75, p.y + s.h); if (!h) continue; p.x += _p.x - ox; p.z += _p.z - oz; const vn = this.vel.x * h.nx + this.vel.z * h.nz; if (vn < 0) { this.vel.x -= h.nx * vn * 1.32; this.vel.z -= h.nz * vn * 1.32; if (k) this.yaw += clamp((fx * h.nz - fz * h.nx) * k * vn * -0.0035, -0.05, 0.05); if (-vn > 5) this.impact(-vn, h.nx, 0, h.nz); } const sp = Math.hypot(this.vel.x, this.vel.z); if (sp > 9 && this.age > (this.scT || 0)) { this.scT = this.age + 0.03; _q.set(p.x + fx * L * k - h.nx * r, p.y + rand(0.35, 0.9), p.z + fz * L * k - h.nz * r); this.g.fx.scrape(_q, this.vel, clamp(sp / 30, 0.4, 1.4)); if (this.age > (this.scS || 0)) { this.scS = this.age + 0.16; this.g.sound('scrape', this.pos, 0.5); } } }
  }
  impact(f, nx, ny, nz) { if (this.hitCd > 0) return; this.hitCd = 0.22; const g = this.g, me = g.player.vehicle === this; _p.copy(this.pos).addScaledVector(_q.set(nx, 0, nz), -this.spec.hw); _p.y += 0.7; g.fx.sparks(_p, Math.min(30, 6 + f), [6, 3, 0.9], 9, nx, ny, nz); if (f > 13) { const c = new THREE.Color(this.color), fl = g.fx.floor(_p.x, _p.z, _p.y + 1); for (let i = 0; i < Math.min(4, f / 10); i++) g.fx.db.add(i % 2, _p, _q.set(nx * 6 + rand(-4, 4), rand(3, 8), nz * 6 + rand(-4, 4)), rand(0.2, 0.42), fl, [c.r, c.g, c.b], 0, 3); } g.sound('crash', this.pos, clamp(f / 26)); this.damage(f * 0.95 * (me ? 0.42 : 1)); if (me) { g.fx.shake = Math.max(g.fx.shake, clamp(f / 34)); if (f > 30) g.player.hurt((f - 30) * 0.4); } }
  damage(d, by) { if (this.dead) return; if (this.invuln) d *= this.invuln; this.hp -= d; if (by) this.lastHit = by; if (this.hp <= -60) this.explode(); }
  explode() { if (this.dead) return; this.dead = true; this.hp = 0; const g = this.g; g.explode(this.pos, 8.5, 130, this.lastHit, this); if (g.player.vehicle === this) { g.player.exit(true); g.player.hurt(200); } this.driver = null; this.vel.y += 7; this.wreckT = 0; const blk = new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.95, metalness: 0.2 }); const u = this.root.userData; if (u.glass) { u.wreck = true; u.glass.visible = false; } this.root.traverse((o) => { if (o.isMesh) o.material = blk; }); this.onDead?.(); if (this.type === 'cop' && (this.cruiser || this.block) && this.lastHit === g.player) g.takedown(this); }
  remove() { this.root.removeFromParent(); this.root.userData.dispose?.(); const a = this.g.vehicles, i = a.indexOf(this); if (i >= 0) a.splice(i, 1); this.gone = true; }
}
const IDLE = { th: 0, st: 0 }, _p = new THREE.Vector3(), _q = new THREE.Vector3();
