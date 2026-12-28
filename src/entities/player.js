import * as THREE from 'three';
import { Rig, GEAR } from './rig.js';
import { clamp, damp, lerp, lerpAngle, wrapAngle, rand } from '../core/util.js';
import { WATER_Y } from '../world/layout.js';

export const WEAPONS = {
  fist: { name: 'Tay không', dmg: 22, rate: 0.42, range: 2.1 }, pistol: { name: 'Súng Plasma P-30', gear: 'pistol', dmg: 26, rate: 0.24, spread: 0.006, range: 170, col: [0.5, 2.8, 5.6], bw: 0.085, bl: 7, price: 0, pack: 60, cost: 200 },
  smg: { name: 'Liên Thanh Ion', gear: 'smg', two: true, dmg: 15, rate: 0.082, spread: 0.018, range: 150, auto: true, col: [2.6, 1.5, 7], bw: 0.075, bl: 8, price: 3500, pack: 150, cost: 450 }, launcher: { name: 'Phóng Tinh Vân', gear: 'launcher', two: true, dmg: 150, rate: 1.05, spread: 0, range: 260, rocket: true, col: [6, 2.4, 0.6], price: 9000, pack: 6, cost: 900 },
};
const ORDER = ['fist', 'pistol', 'smg', 'launcher'];
/** Chỗ ngồi: [x, y gốc nhân vật, z, kiểu ngồi, tay lái [ngang, cao, trước]] */
const SEAT = { gt: [0, -0.6, -0.18, 'car', [0.16, 1.02, 0.52]], bike: [0, -0.02, -0.28, 'bike', [0.33, 1.08, 0.86]] };

/** Người chơi: chạy, nhảy, ba lô phản lực, bắn, lái mọi loại xe + máy quay. */
export class Player {
  constructor(g) {
    this.g = g; this.rig = new Rig('linh', 0); g.scene.add(this.rig.root); this.rig.root.traverse((o) => o.layers.enable(1)); this.pack = GEAR.jetpack(); this.rig.attach('Spine2', this.pack, 0, 0.03, -0.12); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.hp = 100; this.armor = 0; this.fuel = 1; this.ground = true; this.vehicle = null; this.weapon = 'fist'; this.ammo = { pistol: 60, smg: 0, launcher: 0 }; this.own = { fist: 1, pistol: 1 }; this.cd = 0; this.h = 1.7; this.r = 0.32; this.dead = false;
    this.cy = Math.PI; this.cp = 0.14; this.dist = 4.6; this.fov = 62; this.focus = new THREE.Vector3(); this.target = new THREE.Vector3(); this.aiming = false; this.camMode = 0; this.stepT = 0; this.regen = 0; this.c = { th: 0, st: 0 };
  }
  center(o) { if (this.vehicle) return o.copy(this.vehicle.pos).setY(this.vehicle.pos.y + 0.9); return o.copy(this.pos).setY(this.pos.y + 1.1); }
  setWeapon(w) { if (!this.own[w] || this.weapon === w) return; this.weapon = w; const d = WEAPONS[w]; this.rig.setGun(d.gear ? GEAR[d.gear]() : null); this.rig.gun?.traverse((o) => o.layers.enable(1)); this.g.sound('ui'); }
  cycle(d) { let i = ORDER.indexOf(this.weapon); do i = (i + d + 4) % 4; while (!this.own[ORDER[i]]); this.setWeapon(ORDER[i]); }
  teleport(x, y, z, yaw = 0) { if (this.vehicle) this.exit(true); this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.cy = yaw; this.cp = 0.12; this.snap = true; }
  hurt(d) { if (this.dead || this.g.god) return; const a = Math.min(this.armor, d * 0.7); this.armor -= a; d -= a; this.hp -= d; this.regen = 6; this.g.pipe.fx.hurt = Math.min(1, this.g.pipe.fx.hurt + d * 0.022); if (this.hp <= 0) { this.hp = 0; this.g.wasted(); } }

  update(dt, inp, control) {
    const g = this.g; const [lx, ly] = control ? inp.look() : (inp.look(), [0, 0]); const k = this.aiming ? 0.62 : 1; this.cy = wrapAngle(this.cy - lx * k); this.cp = clamp(this.cp + ly * k * (g.opt.invert ? -1 : 1), -1.15, 1.2); const [mx, my] = control ? inp.move() : [0, 0]; const dn = (a) => control && inp.down(a), pr = (a) => control && inp.pressed(a);
    this.cd -= dt; this.regen -= dt; if (this.regen < 0 && !this.dead && this.hp < 60) this.hp = Math.min(60, this.hp + dt * 5);
    if (this.vehicle) this.drive(dt, mx, my, dn, pr); else this.foot(dt, mx, my, dn, pr);
    if (control && !this.dead) { if (pr('wnext')) this.cycle(1); if (pr('wprev')) this.cycle(-1); ORDER.forEach((w, i) => { if (pr('w' + (i + 1))) this.setWeapon(w); }); }
  }
  foot(dt, mx, my, dn, pr) {
    const g = this.g, p = this.pos, v = this.vel, W = WEAPONS[this.weapon]; const armed = this.weapon !== 'fist'; this.aiming = dn('aim') && armed && !this.dead; const shootHold = dn('fire') && armed; this.aimT = shootHold || this.aiming ? 1.1 : (this.aimT || 0) - dt; const aim = this.aimT > 0 && armed && !this.dead; const s = Math.sin(this.cy), c = Math.cos(this.cy); let wx = s * my - c * mx, wz = c * my + s * mx; const ml = Math.min(1, Math.hypot(mx, my)); if (this.dead) wx = wz = 0;
    const sprint = dn('sprint') && !this.aiming && ml > 0.1; const water = this.inWater; let sp = (water ? 3 : this.aiming ? 2.5 : sprint ? 8.4 : 5) * ml; const jet = this.jet; if (jet) sp = (sprint ? 21 : 12) * ml; const acc = this.ground ? 12 : jet ? 2.6 : 2.2; v.x += (wx * sp - v.x) * damp(acc, dt); v.z += (wz * sp - v.z) * damp(acc, dt);
    // nhảy / phản lực
    const gy = g.col.ground(p.x, p.z, p.y + 0.62, 0.2, true); const wat = g.col.onWater; this.inWater = wat && p.y < WATER_Y - 0.4; const floor = wat ? WATER_Y - 1.0 : gy; this.ground = p.y <= floor + 0.06 && v.y <= 0.1;
    if (pr('jump') && !this.dead) { if (this.ground || this.inWater) { v.y = this.inWater ? 9 : 7.4; this.ground = false; this.jumpT = 0.22; g.sound('jump'); } else this.jetArm = true; } this.jumpT = (this.jumpT || 0) - dt; if (!dn('jump')) { if (!this.ground && this.jumpT < 0) this.jetArm = true; } if (this.ground) this.jetArm = false;
    this.jet = !this.ground && dn('jump') && (this.jetArm || this.jumpT < 0) && this.fuel > 0 && !this.dead; if (this.jet) { v.y += (10.5 - v.y) * damp(3.4, dt); this.fuel = Math.max(0, this.fuel - dt * 0.15 / g.upg.jet); this.jetFx(dt); } else { v.y -= (dn('down') ? 34 : 21) * dt; if (this.fuel < 1) this.fuel = Math.min(1, this.fuel + dt * (this.ground ? 0.42 : 0.06)); } v.y = Math.max(v.y, -46);
    // tích phân + va chạm
    const n = Math.max(1, Math.ceil(v.length() * dt / 0.28)), h = dt / n; for (let i = 0; i < n; i++) { p.x += v.x * h; p.z += v.z * h; p.y += v.y * h; const hit = g.col.push(p, this.r, p.y + 0.55, p.y + this.h); if (hit) { const vn = v.x * hit.nx + v.z * hit.nz; if (vn < 0) { v.x -= hit.nx * vn; v.z -= hit.nz * vn; } } } if (v.y > 0) { const cl = g.col.ceiling(p.x, p.z, p.y + 0.9, 0.25); if (cl < p.y + this.h + 0.06) { p.y = cl - this.h - 0.06; v.y = Math.min(0, v.y); } }
    if (p.y <= floor) { if (v.y < -21 && !wat) { this.hurt((-v.y - 21) * 4.2); g.fx.shake = 0.5; g.sound('hit', p, 1); } if (wat && v.y < -5) { g.fx.splash(_a.set(p.x, WATER_Y, p.z), 1.2); g.sound('splash', p, 1); } p.y = wat ? Math.max(p.y, floor) + (floor - p.y) * damp(6, dt) : floor; if (v.y < 0) v.y = 0; } else if (p.y < floor + 0.5 && this.wasGround && v.y <= 0 && !this.jet) { p.y = lerp(p.y, floor, damp(18, dt)); } this.wasGround = this.ground;
    const dd = Math.hypot(p.x, p.z); if (dd > 2450) { p.x *= 2450 / dd; p.z *= 2450 / dd; }
    this.speed = Math.hypot(v.x, v.z); const back = aim && my < -0.1; if (aim) this.yaw = lerpAngle(this.yaw, this.cy, damp(16, dt)); else if (this.speed > 0.6 && ml > 0.05) this.yaw = lerpAngle(this.yaw, Math.atan2(v.x, v.z), damp(this.ground ? 12 : 5, dt)); if (pr('dance') && this.ground && !aim) this.rig.emote = this.rig.emote ? null : 'dance'; if (ml > 0.1 || aim) this.rig.emote = null;
    // bắn / đấm
    if (!this.dead) { if (armed) { if (dn('fire') && (W.auto || !this.held) && this.cd <= 0) { this.held = true; if (this.rig.aim > 0.55) this.shoot(W); else this.held = false; } if (!dn('fire')) this.held = false; } else if (pr('fire') && this.cd <= 0) { this.cd = W.rate; this.rig.punch = 1; this.rig.punchL = !this.rig.punchL; g.melee(this, W); } }
    if (this.ground && this.speed > 1) { this.stepT += dt * this.speed; if (this.stepT > 2.1) { this.stepT = 0; g.sound('step', p, 1); } }
    const r = this.rig; r.root.position.copy(p); r.root.rotation.y = this.yaw; if (this.inWater) r.root.position.y += Math.sin(r.t * 2) * 0.06; const air = !this.ground && !this.inWater; r.update(dt, this.dead ? 0 : this.inWater ? 1 : this.ground ? this.speed : 0.2, { aim, target: this.target, two: W.two, back, fly: air || this.inWater, lean: clamp(this.speed * 0.028, 0, 0.55), dead: this.dead });
  }
  jetFx(dt) { this.jt = (this.jt || 0) + dt; if (this.jt < 0.016) return; this.jt = 0; this.pack.getWorldPosition(_a); const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const k of [1, -1]) this.g.fx.spawn(_a.x + c * k * 0.12, _a.y - 0.3, _a.z - s * k * 0.12, this.vel.x * 0.4 + rand(-0.5, 0.5), this.vel.y * 0.3 - 6, this.vel.z * 0.4 + rand(-0.5, 0.5), 0.8, 2.6, 6, 0.24, 0.24, 0.04, { dr: 2 }); if (Math.random() < 0.25) this.g.fx.light(_a, [0.3, 0.7, 1], 14, 14); }
  shoot(W) {
    const g = this.g; if (this.ammo[this.weapon] <= 0) { this.cd = 0.4; g.sound('empty'); g.hud.toast('Hết đạn – ghé tiệm VŨ KHÍ HỢP PHÁP', 1.6); return; } this.ammo[this.weapon]--; this.cd = W.rate; this.rig.recoil = 1; g.sound(this.weapon, this.pos, 1); this.rig.gun.updateWorldMatrix(true, false); _a.set(0, 0.06, W.rocket ? 0.7 : 0.35).applyMatrix4(this.rig.gun.matrixWorld); _d.copy(this.target).sub(_a).normalize(); const s = W.spread * (this.aiming ? 0.4 : 1); _d.x += rand(-s, s); _d.y += rand(-s, s); _d.z += rand(-s, s); _d.normalize(); if (!W.rocket) g.fx.muzzle(_a, _d, W.col, W.auto ? 0.85 : 1, _s.set(-Math.cos(this.cy), 0, Math.sin(this.cy))); this.cp -= W.rocket ? 0.02 : 0.0035; if (W.rocket) g.rocket(_a, _d, this); else g.bullet(_a, _d, W, this); g.alarm(this.pos, 38);
  }

  // ------------------------------------------------------------ xe
  drive(dt, mx, my, dn, pr) {
    const v = this.vehicle, c = this.c, g = this.g; c.th = my; c.st = mx; c.up = dn('jump'); c.down = dn('down'); c.boost = dn('sprint'); c.brake = false; v.step(dt, c); if (!this.vehicle) return; this.pos.copy(v.pos); this.vel.copy(v.vel); this.yaw = v.yaw; this.speed = Math.abs(v.speed);
    const f = v.fwd(_f), sp = v.spec; for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; _a.set(v.pos.x + f.z * s * sp.hw * 0.72 - f.x * sp.hl, v.pos.y + sp.h * 0.42, v.pos.z - f.x * s * sp.hw * 0.72 - f.z * sp.hl); g.tails[i].set(_a, clamp((this.speed - 8) / 30) * (v.boosting ? 1.6 : 1)); }
    if (v.overWater && v.agl < 1.2 && this.speed > 9 && Math.random() < dt * 40) { g.fx.spawn(v.pos.x + rand(-1, 1), WATER_Y + 0.1, v.pos.z + rand(-1, 1), rand(-3, 3), rand(3, 7), rand(-3, 3), 0.55, 0.68, 0.8, 0.7, 0.5, 1.2, { g: 12, smoke: 0.25 }); }
    if (pr('horn')) { g.sound('horn', v.pos, 1); g.alarm(v.pos, 14, true); } if (dn('fire') && this.cd <= 0 && (this.weapon !== 'fist') && this.ammo[this.weapon] > 0) { const W = WEAPONS[this.weapon]; this.cd = W.rate * 1.15; this.ammo[this.weapon]--; this.gun2 = -(this.gun2 || 1); const J = v.type === 'jet', gx = J ? (W.rocket ? 1.75 : 0.46) : sp.hw * 0.55, gy = J ? (W.rocket ? 0.6 : 0.72) : v.type === 'bike' ? 0.72 : 0.52, gz = J ? (W.rocket ? 0.2 : 3.7) : sp.hl + 0.1; _a.set(this.gun2 * gx, gy, gz).applyEuler(v.root.rotation).add(v.pos); _d.copy(this.target).sub(_a).normalize(); g.sound(this.weapon, v.pos, 1); if (!W.rocket) g.fx.muzzle(_a, _d, W.col, 1.35); W.rocket ? g.rocket(_a, _d, this) : g.bullet(_a, _d, W, this); g.alarm(v.pos, 30); }
    const S = SEAT[v.type]; this.rig.root.visible = !!S; if (S) { _a.set(S[0], S[1], S[2]).applyEuler(v.root.rotation).add(v.pos); this.rig.root.position.copy(_a); this.rig.root.rotation.set(0, v.yaw, 0); this.rig.update(dt, 0, { sit: S[3], hands: S[4] }); this.rig.root.rotation.order = 'YXZ'; this.rig.root.rotation.set(v.pitch, v.yaw, v.roll); }
  }
  enter(v) { const g = this.g; if (v.dead) return; this.vehicle = v; if (v.driver === 'cop') v.cruiser && (v.cruiser.done = true); v.driver = 'player'; v.owned = true; this.rig.setGun(null); this.pack.visible = false; this.rig.emote = null; this.rig.aim = 0; this.vel.set(0, 0, 0); this.aimT = 0; this.aiming = false; g.sound('door', v.pos, 1); g.hud.vehicle(v.spec.name); g.hud.radio(g.audio); this.cp = 0.16; }
  exit(force) {
    const v = this.vehicle; if (!v) return; const g = this.g; if (!force && Math.abs(v.speed) > 26 && !v.flying) { g.hud.toast('Giảm tốc trước khi nhảy ra!', 1.4); return; } this.vehicle = null; v.driver = null; v.age = 0; const f = v.fwd(_f), w = v.spec.hw + 0.75; for (const s of [1, -1, 0]) { this.pos.set(v.pos.x + f.z * w * s, v.pos.y + (s ? 0.1 : v.spec.h + 0.3), v.pos.z - f.x * w * s); _a.copy(this.pos); if (!g.col.push(_a, 0.36, this.pos.y + 0.5, this.pos.y + 1.7)) break; } this.vel.copy(v.vel).multiplyScalar(0.7); if (v.flying) { this.jetArm = true; this.vel.y += 3; } this.rig.root.visible = true; this.rig.root.rotation.set(0, this.yaw, 0); this.pack.visible = true; const w0 = this.weapon; this.weapon = ''; this.setWeapon(w0) ; if (WEAPONS[w0].gear === undefined) this.weapon = w0; for (const t of g.tails) t.set(t.head, 0); g.sound('door', v.pos, 1);
  }

  // ------------------------------------------------------------ máy quay
  camera(dt, cam, inp) {
    const g = this.g, v = this.vehicle, calm = g.opt.cam === 0; let dist, H, side = 0, fov = 62; const T = _f;
    if (v) { const s = v.spec, big = s.hl * 1.55 + s.h * 0.8; dist = big + [4.4, 7.5, 2.9][this.camMode]; H = s.h * 0.72 + 0.75; T.copy(v.pos); T.y += H; const k = clamp(this.speed / s.vmax); fov = calm ? 62 + k * 4 : 62 + k * 13 + (v.boosting ? 5 : 0); dist += calm ? k * 0.9 : k * 1.8; if (performance.now() - inp.lastLook > 1300 && this.speed > 5) { const back = v.speed < -2 ? 0 : 1; if (back) { this.cy = lerpAngle(this.cy, v.yaw, damp(calm ? 1.9 : 2.8, dt)); this.cp = lerp(this.cp, 0.15 + clamp(-v.vel.y * 0.006, -0.12, 0.15), damp(1.2, dt)); } } }
    else { dist = this.aiming ? 2.2 : [4.2, 6.2, 2.9][this.camMode] + (this.jet ? 1 : 0); H = this.aiming ? 1.52 : 1.5; side = this.aiming ? 0.6 : this.aimT > 0 ? 0.42 : 0.24; T.copy(this.pos); T.y += this.dead ? 0.8 : H; fov = this.aiming ? 48 : calm ? 62 : 62 + clamp((this.speed - 6) / 14) * 6; }
    if (this.snap) { this.focus.copy(T); this.dist = dist; this.snap = false; } else { const q = v ? 22 : 18; this.focus.x += (T.x - this.focus.x) * damp(q * 1.6, dt); this.focus.z += (T.z - this.focus.z) * damp(q * 1.6, dt); this.focus.y += (T.y - this.focus.y) * damp(calm ? 9 : 14, dt); if (this.focus.distanceToSquared(T) > 36) this.focus.copy(T); }
    const cp = Math.cos(this.cp), look = _d.set(Math.sin(this.cy) * cp, -Math.sin(this.cp), Math.cos(this.cy) * cp); _s.set(-Math.cos(this.cy), 0, Math.sin(this.cy)); _a.copy(this.focus).addScaledVector(_s, side); const hs = side && g.col.ray(this.focus.x, this.focus.y, this.focus.z, _s.x, 0, _s.z, side + 0.25); if (hs) _a.copy(this.focus).addScaledVector(_s, Math.max(0, hs.t - 0.25)); const hit = g.col.ray(_a.x, _a.y, _a.z, -look.x, -look.y, -look.z, dist + 0.4); const D = hit ? Math.max(0.5, hit.t - 0.35) : dist; this.dist = D < this.dist ? lerp(this.dist, D, damp(26, dt)) : lerp(this.dist, D, damp(3.2, dt)); if (hit) this.dist = Math.min(this.dist, hit.t - 0.12 > 0.4 ? hit.t - 0.12 : 0.4);
    cam.position.copy(_a).addScaledVector(look, -this.dist); const gy = g.col.ground(cam.position.x, cam.position.z, cam.position.y + 0.3, 0.1, true) + 0.28; if (cam.position.y < gy) cam.position.y = gy; const sh = g.fx.shake * (calm ? 0.22 : 0.8); if (sh > 0.001) { cam.position.x += rand(-1, 1) * sh * 0.2; cam.position.y += rand(-1, 1) * sh * 0.2; } _t.copy(cam.position).add(look); cam.up.set(0, 1, 0); cam.lookAt(_t); this.fov = lerp(this.fov, fov, damp(this.aiming ? 12 : 3, dt)); if (Math.abs(cam.fov - this.fov) > 0.02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.look = look; const near = this.dist < 1 && !v; this.rig.root.visible = near ? false : v ? !!SEAT[v.type] : true;
    // điểm ngắm: tia từ tâm màn hình
    const r = g.aimRay(cam.position, look, 320, this); this.target.copy(cam.position).addScaledVector(look, Math.max(r.t, this.dist + 1.2)); this.over = r.ent; this.fx = clamp((this.speed - 30) / 90);
  }
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
