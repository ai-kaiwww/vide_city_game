import * as THREE from 'three';
import { Rig, GEAR } from './rig.js';
import { Vehicle } from './vehicle.js';
import { vehicleGeo, vehicleMaterial } from './vehicleModels.js';
import { N, HALF, PITCH, BLOCK, cellCenter, cellType, cellOf, isRoad } from '../world/layout.js';
import { FOE } from '../game/combat.js';
import { rand, pick, clamp, damp, lerpAngle, TAU } from '../core/util.js';

const WALK_R = BLOCK / 2 - 2.6, COR = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const LINES = { flee: ['Cứu tôi với!', 'Chạy mau!', 'Trời đất ơi!', 'Gọi cảnh sát đi!'], bump: ['Ê, nhìn đường chứ!', 'Hệ thống va chạm… lỗi!', 'Đi đứng kiểu gì vậy?', 'Áo mới mua ở Sao Hỏa đó!'], talk: ['Phở 3000 dạo này ngon ghê.', 'Nghe nói Sao Hỏa hết chỗ đậu xe rồi.', 'Cẩn thận, Thiết Ưng đang tuần tra.', 'Rồng trên Tháp Long Vân đẹp quá ha!', 'Hồi thế kỷ 21 xe còn chạy bằng bánh cơ.', 'Bơi ngoài vịnh nhớ canh cá mập máy.', 'Ông Sáu Titan đang tìm người chạy hàng.', 'Trời đẹp vầy đi vòng quay là nhất.'] };

/** Nhân vật đi bộ dùng chung: di chuyển, va chạm, máu, ngã. */
class Walker {
  constructor(g, rig) { this.g = g; this.rig = rig; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.vy = 0; this.hp = 40; this.h = 1.7; this.r = 0.34; this.active = false; this.skip = 0; this.acc = 0; g.scene.add(rig.root); rig.root.visible = false; }
  place(x, y, z, yaw = 0) { this.pos.set(x, y, z); this.yaw = yaw; this.active = true; this.dead = false; this.deadT = 0; this.vy = 0; this.kx = this.kz = 0; this.speed = 0; this.rig.root.visible = true; this.rig.fall = 0; this.rig.emote = null; return this; }
  hide() { this.active = false; this.rig.root.visible = false; }
  walk(dt, dx, dz, speed) { const l = Math.hypot(dx, dz); if (l > 0.01 && speed > 0) { this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), damp(8, dt)); this.speed += (speed - this.speed) * damp(6, dt); this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; } else this.speed *= Math.exp(-9 * dt); }
  physics(dt) { const c = this.g.col, p = this.pos; if (this.kx || this.kz) { p.x += this.kx * dt; p.z += this.kz * dt; const q = Math.exp(-3 * dt); this.kx *= q; this.kz *= q; if (Math.abs(this.kx) + Math.abs(this.kz) < 0.1) this.kx = this.kz = 0; } c.push(p, this.r, p.y + 0.5, p.y + this.h); const gy = c.ground(p.x, p.z, p.y + 0.6, 0.15, true); if (p.y > gy + 0.03) { this.vy -= 22 * dt; p.y = Math.max(gy, p.y + this.vy * dt); if (p.y === gy) this.vy = 0; } else { p.y += (gy - p.y) * damp(16, dt); this.vy = 0; } }
  knock(vx, vy, vz) { this.kx = vx; this.kz = vz; this.vy = vy; this.pos.y += 0.1; }
  anim(dt, o = NONE) { const c = this.g.camera.position, d = c.distanceToSquared(this.pos); const n = d > 6400 ? 4 : d > 1600 ? 2 : 1; this.acc += dt; this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw; if (++this.skip % n) return; this.rig.update(this.acc, this.speed, o); this.acc = 0; }
  damage(d, by, dir) { if (this.dead || !this.active) return; this.hp -= d; if (this.hp <= 0) { this.dead = true; this.deadT = 0; if (dir) this.knock(dir.x * 5, 2.4, dir.z * 5); this.onDie?.(by); } else this.onHurt?.(by); }
}
const NONE = {};

/** Dân cư đi dạo, tán gẫu, nhảy múa, hoảng loạn. */
export class Ped extends Walker {
  constructor(g, i) { const bot = i % 5 === 1 || i % 5 === 3, rig = new Rig(bot ? 'xbot' : 'linh_lod', bot ? i % 7 : 1 + (i * 3) % 13); if (bot) { if (i % 3 === 0) rig.attach('Head', GEAR.hat(), 0, 0.19, 0.01); else rig.attach('Head', GEAR.visor([0x18d8ff, 0xff2d8a, 0xffa030][i % 3]), 0, 0.1, 0.03); } super(g, rig); this.bot = bot; this.pace = rand(1.15, 1.7); }
  spawn(first) {
    const f = this.g.player.pos; if (f.y > 90) return false;
    for (let k = 0; k < 10; k++) { const a = rand(0, TAU), d = first ? rand(6, 80) : rand(26, 98), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, i = cellOf(x), j = cellOf(z), t = cellType(i, j); if (t === 'sea' || t === 'port') continue; this.i = i; this.j = j; this.mode = 'walk'; this.hp = 40; this.fleeT = 0;
      if (t === 'beach') { this.place(x, 0.2, rand(857, 905), rand(0, TAU)); this.mode = pick(['wander', 'dance', 'idle', 'wander']); this.tx = x + rand(-20, 20); this.tz = rand(857, 900); } else if (t === 'plaza') { const b = rand(0, TAU), R = rand(18, 34); this.place(cellCenter(i) + Math.cos(b) * R, 0.2, cellCenter(j) + Math.sin(b) * R, Math.atan2(-Math.cos(b), -Math.sin(b))); this.mode = pick(['dance', 'dance', 'idle']); }
      else { this.c = Math.floor(rand(0, 4)); this.dir = pick([1, 3]); const u = Math.random(), A = COR[this.c], B = COR[(this.c + this.dir) % 4], cx = cellCenter(i), cz = cellCenter(j), px = cx + (A[0] + (B[0] - A[0]) * u) * WALK_R, pz = cz + (A[1] + (B[1] - A[1]) * u) * WALK_R; if (Math.hypot(px - f.x, pz - f.z) < (first ? 4 : 24)) continue; this.c = (this.c + this.dir) % 4; this.off = rand(-2, -0.2); /* phía nhà là quán xá, phía đường là bồn cây */ this.place(px, 0.2, pz, rand(0, TAU)); if (Math.random() < 0.14) this.mode = 'idle'; }
      if (!first && this.g.inView(this.pos, 60)) { this.hide(); continue; } this.rig.emote = this.mode === 'dance' && !this.bot ? 'dance' : null; if (this.mode === 'dance' && this.bot) this.mode = 'idle'; return true; } return false;
  }
  update(dt) {
    if (!this.active) { this.wait = (this.wait || 0) - dt; if (this.wait < 0) { this.wait = rand(0.3, 1); this.spawn(false); } return; } const f = this.g.player.pos, dx = f.x - this.pos.x, dz = f.z - this.pos.z, d2 = dx * dx + dz * dz; if (d2 > 125 * 125 || Math.abs(f.y - this.pos.y) > 110) { this.hide(); return; }
    if (this.dead) { this.deadT += dt; this.physics(dt); this.anim(dt, { dead: true }); this.speed = 0; if (this.deadT > 14 && !this.g.inView(this.pos, 200)) this.hide(); return; }
    if (this.fleeT > 0) { this.fleeT -= dt; const s = this.threat || f; let ax = this.pos.x - s.x, az = this.pos.z - s.z; this.walk(dt, ax, az, 5.4); this.rig.emote = null; if (this.fleeT <= 0) this.mode = 'wander', (this.tx = this.pos.x + rand(-15, 15)), (this.tz = this.pos.z + rand(-15, 15)); }
    else if (this.mode === 'walk') { const o = WALK_R + this.off, C = COR[this.c], tx = cellCenter(this.i) + C[0] * o, tz = cellCenter(this.j) + C[1] * o, ex = tx - this.pos.x, ez = tz - this.pos.z; if (ex * ex + ez * ez < 1.4) { if (Math.random() < 0.3) { const w = pick([[C[0], 0], [0, C[1]]]), ni = this.i + w[0], nj = this.j + w[1], t = cellType(ni, nj); if (t !== 'sea' && t !== 'beach' && t !== 'port') { this.i = ni; this.j = nj; this.c = COR.findIndex((q) => q[0] === (w[0] ? -C[0] : C[0]) && q[1] === (w[1] ? -C[1] : C[1])); return; } } this.c = (this.c + this.dir) % 4; } this.walk(dt, ex, ez, this.pace); }
    else if (this.mode === 'wander') { const ex = this.tx - this.pos.x, ez = this.tz - this.pos.z; if (ex * ex + ez * ez < 1) { if (Math.random() < dt * 0.4) { this.tx = this.pos.x + rand(-18, 18); this.tz = clamp(this.pos.z + rand(-18, 18), -950, 905); } this.speed *= 0.9; } else this.walk(dt, ex, ez, this.pace * 0.8); } else this.speed = 0;
    this.sayCd = (this.sayCd || rand(2, 9)) - dt; if (d2 < 1.1 && this.fleeT <= 0 && !this.g.player.vehicle) { const l = Math.sqrt(d2) || 1; this.pos.x -= dx / l * dt * 2.4; this.pos.z -= dz / l * dt * 2.4; if (this.sayCd < 0 && this.g.player.speed > 3) { this.say(pick(LINES.bump)); this.sayCd = 5; } } else if (d2 < 16 && this.sayCd < 0) { this.sayCd = rand(12, 30); if (Math.random() < 0.6) this.say(pick(LINES.talk)); }
    this.physics(dt); this.anim(dt);
  }
  say(t) { this.g.hud.bubble(this, t); }
  scare(from, t = 7) { if (this.dead || !this.active) return; if (this.fleeT <= 0 && Math.random() < 0.35) this.say(pick(LINES.flee)); this.threat = from.clone ? from.clone() : from; this.fleeT = t + rand(0, 3); }
  onHurt(by) { this.scare(by?.pos || this.g.player.pos); }
  onDie(by) { if (by === this.g.player) { this.g.crime(2, this.pos); this.g.dropCash(this.pos, Math.floor(rand(20, 160))); } }
}

/** Lính bộ: cảnh sát Thiết Ưng (cop) hoặc bảo vệ tập đoàn (guard). */
export class Gunner extends Walker {
  constructor(g, team, look) { const rig = new Rig('soldier', look ?? (team === 'cop' ? 0 : 2)); rig.setGun(team === 'cop' ? GEAR.pistol() : GEAR.smg()); super(g, rig); this.team = team; this.h = 1.85; this.shotCd = 1; this.burst = 0; }
  spawn(x, y, z, hp = 70, yaw = 0) { this.place(x, y, z, yaw); this.hp = this.hpMax = hp; this.shotCd = rand(0.6, 1.6); this.home = this.pos.clone(); this.alert = this.team === 'cop'; this.strafe = pick([-1, 1]); this.stuck = 0; this.arrest = 0; return this; }
  update(dt) {
    if (!this.active) return; const g = this.g, pl = g.player, T = pl.center(_a); if (this.team === 'cop' && g.searching && !this.los) T.set(g.lastSeen.x, g.lastSeen.y + 1, g.lastSeen.z); const dx = T.x - this.pos.x, dz = T.z - this.pos.z, d = Math.hypot(dx, dz); if (this.dead) { this.deadT += dt; this.physics(dt); this.speed = 0; this.anim(dt, { dead: true }); if (this.deadT > 9) this.hide(); return; }
    if (this.team === 'cop' && (d > 190 || (!g.wanted && !g.inView(this.pos, 120)))) { this.hide(); return; } if (!this.alert && d < 34 && Math.abs(T.y - this.pos.y) < 14) { this.alert = true; g.hud.bubble(this, 'Kẻ đột nhập! Khai hỏa!'); }
    const hostile = this.alert && (this.team !== 'cop' || g.wanted > 0) && !pl.dead; let aim = false; this.losT = (this.losT || 0) - dt; if (this.losT < 0) { this.losT = 0.25; _b.copy(this.pos); _b.y += 1.5; this.los = d < 120 && this.pos.distanceToSquared(pl.pos) < 14400 && !g.col.blocked(_b, pl.center(_c)); if (this.los && this.team === 'cop') g.spot(); }
    if (hostile) { const low = this.team === 'cop' && g.wanted <= 1 && !pl.vehicle; if (this.los && d < 60) { aim = !low; if (low) { this.walk(dt, dx, dz, d > 1.3 ? 6 : 0); if (d < 2 && Math.abs(T.y - 1 - this.pos.y) < 1.5) { this.arrest += dt * (pl.speed < 2.5 ? 1 : 0.2); if (this.arrest > 1.3) g.busted(); } else this.arrest = Math.max(0, this.arrest - dt); } else { if (d > 17) this.walk(dt, dx, dz, 4.6); else if (d < 6) { this.walk(dt, -dx, -dz, 2); } else this.walk(dt, -dz * this.strafe, dx * this.strafe, 1.7); if (Math.random() < dt * 0.4) this.strafe *= -1; } if (aim) { this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), damp(12, dt)); this.shotCd -= dt; if (this.shotCd < 0 && this.rig.aim > 0.8) this.fire(T, d); } } else { const px = this.pos.x, pz = this.pos.z; let ex = dx, ez = dz; if (this.stuck > 0.6) { ex = -dz * this.strafe; ez = dx * this.strafe; this.stuck -= dt * 0.6; } this.walk(dt, ex, ez, d > 3 ? 5 : 0); this.moved = px; const h = g.col.push(_c.copy(this.pos), this.r + 0.05, this.pos.y + 0.5, this.pos.y + 1.6); if (h) this.stuck = Math.min(2, this.stuck + dt * 2.4); } } else { const hx = this.home.x - this.pos.x, hz = this.home.z - this.pos.z; this.walk(dt, hx, hz, Math.hypot(hx, hz) > 1.2 ? 1.5 : 0); }
    this.physics(dt); this.anim(dt, { aim, target: T, two: this.team !== 'cop', back: false });
  }
  fire(T, d) { const g = this.g; this.burst = this.burst > 0 ? this.burst - 1 : this.team === 'cop' ? 1 : 3; this.shotCd = this.burst > 0 ? 0.13 : rand(0.8, 1.6); this.rig.recoil = 1; this.rig.gun.getWorldPosition(_b); const miss = clamp(0.24 + d * 0.012 + g.player.speed * 0.018, 0.2, 0.93), hit = Math.random() > miss; g.foeShot(_b, T, hit, this.team === 'cop' ? 3.4 : 4.6, this, FOE[this.team] || FOE.guard, 1.5); }
  onHurt() { this.alert = true; } onDie(by) { const g = this.g; if (by === g.player) { if (this.team === 'cop') g.crime(4, this.pos); g.stats.kills++; g.dropAmmo(this.pos); } this.onDeath?.(); }
}

/** Drone tấn công. */
export class Drone {
  constructor(g, team = 'cop') { this.g = g; this.team = team; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.h = 0.7; this.r = 0.75; this.mesh = new THREE.InstancedMesh(vehicleGeo('drone', 'hi').body, vehicleMaterial(), 1); this.mesh.setMatrixAt(0, new THREE.Matrix4()); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; g.scene.add(this.mesh); this.active = false; }
  spawn(x, y, z, hp = 34, home = null) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.hp = hp; this.dead = false; this.active = true; this.mesh.visible = true; this.a = rand(0, TAU); this.cd = rand(1, 2); this.home = home; return this; }
  hide() { this.active = false; this.mesh.visible = false; }
  update(dt) {
    if (!this.active) return; const g = this.g, T = g.player.center(_a), d = this.pos.distanceTo(T); if (this.team === 'cop' && g.searching && d > 60) T.set(g.lastSeen.x, g.lastSeen.y + 8, g.lastSeen.z); if (this.team === 'cop' && (!g.wanted || d > 260)) { this.vel.y += 20 * dt; this.pos.addScaledVector(this.vel, dt); this.mesh.position.copy(this.pos); if (d > 200) this.hide(); return; } const chase = !this.home || d < 75; this.a += dt * 0.7; if (chase) _b.set(T.x + Math.cos(this.a) * 13, T.y + 6 + Math.sin(this.a * 1.7) * 2, T.z + Math.sin(this.a) * 13); else _b.set(this.home.x + Math.cos(this.a) * 9, this.home.y + 5, this.home.z + Math.sin(this.a) * 9); _c.copy(_b).sub(this.pos); const l = _c.length(); _c.multiplyScalar(Math.min(1, l / 9) * (24 + g.player.speed * 0.8) / (l || 1)); this.vel.lerp(_c, damp(1.9, dt)); this.pos.addScaledVector(this.vel, dt); const h = g.col.push(this.pos, 0.7, this.pos.y - 0.4, this.pos.y + 0.4); if (h) this.vel.y += 26 * dt; const gy = g.col.ground(this.pos.x, this.pos.z, this.pos.y + 1, 0.4, true); if (this.pos.y < gy + 1.4) this.pos.y = gy + 1.4;
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = Math.atan2(T.x - this.pos.x, T.z - this.pos.z); this.mesh.rotation.x = clamp(this.vel.length() * 0.01, 0, 0.3); if (chase && !g.player.dead) { this.cd -= dt; if (this.cd < 0 && d < 60) { this.cd = rand(0.9, 1.7); if (!g.col.blocked(this.pos, T)) { if (this.team === 'cop') g.spot(); const hit = Math.random() < clamp(0.6 - g.player.speed * 0.014, 0.12, 0.6); this.gs = -(this.gs || 1); _c.set(this.gs * 0.2, -0.24, 0.75).applyEuler(this.mesh.rotation).add(this.pos); g.foeShot(_c, T, hit, 3.6, this, FOE.drone, 2); } } }
  }
  damage(d, by) { if (this.dead || !this.active) return; this.hp -= d; if (this.hp <= 0) { this.dead = true; this.g.explode(this.pos, 3.2, 20, by, this); this.hide(); if (by === this.g.player) { this.g.stats.kills++; if (this.team === 'cop') this.g.crime(3, this.pos); } this.onDeath?.(); } }
}

/** Xe tuần tra: bay qua nhà để đuổi, hạ cánh thả lính khi người chơi đi bộ. */
export class Cruiser {
  constructor(g, x, y, z) { this.g = g; this.v = new Vehicle(g, 'cop', 0xffffff, x, y, z, 0); this.v.driver = 'cop'; this.v.flying = true; this.v.cruiser = this; this.crew = 2; this.cd = 1.5; this.c = { th: 0, st: 0, up: false, down: false, boost: false }; this.t = 0; this.av = 0; }
  update(dt) {
    const g = this.g, v = this.v, c = this.c, P = g.player, T = P.center(_a), hunt = g.searching; if (hunt) { const a = this.t * 0.35 + this.v.pos.x * 0.001; T.set(g.lastSeen.x + Math.cos(a) * 55, g.lastSeen.y + 14, g.lastSeen.z + Math.sin(a) * 55); } this.t += dt; if (v.dead || v.gone || v.driver !== 'cop') { this.done = true; return; } const dx = T.x - v.pos.x, dz = T.z - v.pos.z, d = Math.hypot(dx, dz);
    if (!g.wanted) { c.up = v.pos.y < 120; c.th = 0.6; c.st = 0; c.down = false; v.step(dt, c); if (d > 220 || this.t > 90) { this.done = true; v.remove(); } return; } if (d > 520) { this.done = true; v.remove(); return; }
    const want = Math.atan2(dx, dz); let e = Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw)); fwd(v.yaw, _d); this.rt = (this.rt || 0) - dt; if (this.rt < 0) { this.rt = 0.12; const L = clamp(Math.abs(v.speed) * 1.5, 16, 85), h = g.col.ray(v.pos.x, v.pos.y + 0.8, v.pos.z, _d.x, 0, _d.z, L); this.wall = h ? h.t / L : 1; _b.copy(v.pos); _b.y += 1; const R = hunt ? 85 : 165; this.los = v.pos.distanceToSquared(P.pos) < R * R && !g.col.blocked(_b, P.center(_c)); if (this.los) g.spot(); }
    const onFoot = !P.vehicle, land = onFoot && !hunt && d < 30 && this.crew > 0, tgtY = land ? 0 : onFoot && d < 60 ? Math.max(T.y + 9, 9) : T.y + (d > 60 ? 16 : 0.6); c.st = clamp(-e * 2.2, -1, 1); c.th = Math.abs(e) > 1.7 && d < 50 ? -0.4 : clamp((d - (onFoot ? 17 : 2)) / 26, -1, 1); c.boost = d > 130 && this.wall === 1; c.up = v.pos.y < tgtY - 1.5; c.down = v.pos.y > tgtY + 2 && (d < 90 || v.pos.y > 150) && this.wall > 0.5; if (this.wall < 1) { c.up = true; c.down = false; c.th = Math.min(c.th, this.wall < 0.35 ? -1 : 0.25); } v.nitro = 1; v.step(dt, c);
    if (land && v.agl < 1.4 && Math.abs(v.speed) < 9) { for (let k = 0; k < this.crew; k++) { const s = g.freeCop(); if (s) { const a = v.yaw + (k ? 1 : -1) * 1.57; s.spawn(v.pos.x + Math.sin(a) * 2.2, v.pos.y, v.pos.z + Math.cos(a) * 2.2, 60 + g.wanted * 14, v.yaw); } } this.crew = 0; g.sound('door', v.pos, 1); }
    // pháo đôi bắn từng loạt; truy nã nặng thì phóng thêm tên lửa mini
    if (g.wanted >= 2 && this.los && d < 82 && !P.dead) { this.cd -= dt; if (this.cd < 0) { if (!(this.bst > 0)) { this.bst = 4; this.bh = Math.random() < clamp(0.55 - P.speed * 0.006, 0.18, 0.5); } this.bst--; this.cd = this.bst > 0 ? 0.085 : rand(0.45, 1) * (g.wanted > 3 ? 0.6 : 1) * (onFoot ? 2.4 : 1); this.gs = -(this.gs || 1); _b.set(this.gs * 0.95, 0.55, 2.7).applyEuler(v.root.rotation).add(v.pos); g.foeShot(_b, T, this.bh, 1.25, v, FOE.cruiser, 2.4); } if (g.wanted >= 4) { this.rk = (this.rk ?? rand(4, 8)) - dt; if (this.rk < 0 && d > 18) { this.rk = rand(8, 13); _b.set(0, 1.9, 0.4).applyEuler(v.root.rotation).add(v.pos); _c.copy(P.vehicle?.vel || P.vel).multiplyScalar(d / 85 * 0.8).add(T).add(_e.set(rand(-4, 4), rand(-1, 2), rand(-4, 4))).sub(_b).normalize(); g.rocket(_b, _c, v, { dmg: 26, R: 5 }); g.sound('launcher', v.pos, 0.8); } } }
  }
}
const fwd = (y, o) => o.set(Math.sin(y), 0, Math.cos(y));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
