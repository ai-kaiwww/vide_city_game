import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { patch } from '../gfx/globals.js';
import { damp, clamp, lerp } from '../core/util.js';
import { mergeParts, M4 } from '../world/geo.js';
import { propMaterial, unitBox as B, cyl, sph } from '../world/props.js';

const SRC = {}; // kind → { scene, clips, hipY }
const HALF_PI = Math.PI / 2;

/** Đổi màu trang phục & tông da ngay trong shader (dùng chung texture). */
function citizenMat(base, hue, skin, map) {
  const m = new THREE.MeshStandardMaterial({ map: map.map, normalMap: map.normalMap, roughness: 0.62, metalness: 0.05 });
  const u = { uHue: { value: hue }, uSkin: { value: skin } };
  return patch(m, 'citizen', (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n uniform float uHue,uSkin;
      vec3 hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x); }
      vec3 rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 h=hsv(diffuseColor.rgb); float cloth=smoothstep(.095,.125,h.x)*smoothstep(.22,.19,h.x)*smoothstep(.3,.5,h.y)*smoothstep(.15,.4,h.z); vec3 c2=rgb(vec3(fract(h.x+uHue),h.y,h.z)); diffuseColor.rgb=mix(diffuseColor.rgb,c2,cloth);
        float sk=smoothstep(.0,.02,h.x)*smoothstep(.10,.075,h.x)*smoothstep(.35,.5,h.y)*(1.-cloth)*smoothstep(.42,.3,h.z); diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(.78,.50,.36)*(h.z*2.6+.28),uSkin),sk); }`).replace('#include <emissivemap_fragment>', FILL);
  });
}
function soldierMat(src, tint, glow) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 0.42, metalness: 0.55 }); const u = { uT: { value: new THREE.Color(tint) }, uGw: { value: new THREE.Color(glow) } };
  return patch(m, 'soldier', (s) => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec3 uT,uGw; float redM;').replace('#include <map_fragment>', `#include <map_fragment>\n { vec3 c=diffuseColor.rgb; float l=dot(c,vec3(.3,.6,.1)); redM=smoothstep(.62,.8,(c.r-max(c.g,c.b))/max(c.r,.02))*step(.06,c.r); diffuseColor.rgb=mix(uT*(l*2.4+.02),uGw*.2,redM); }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uGw*redM*4.;\n' + FILL); });
}
const FILL = `totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.17,.17,.19),vec3(.26,.17,.30),uNight); { float rim=pow(max(1.-max(dot(normal,normalize(vViewPosition)),0.),0.),2.6); totalEmissiveRadiance+=rim*mix(uFogB*.28,mix(vec3(1.,.25,.62),vec3(.15,.7,1.),normal.x*.5+.5)*.5,uNight)*(.25+diffuseColor.rgb); }`;
const fill = (m, key) => patch(m, 'fill' + key, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FILL); });
const BOTS = [[0xe9edf6, 0x18d8ff, 0.35, 0.3], [0x1a1c26, 0xff2d8a, 0.8, 0.25], [0xd9a441, 0xffe0a0, 1, 0.22], [0xb9c4d6, 0x35ffa8, 1, 0.16], [0x7a2bd0, 0xff9a30, 0.7, 0.3], [0xd2405a, 0xfff0d0, 0.5, 0.3], [0x2a7f9a, 0xffd040, 0.7, 0.28]];
const cacheM = {}; const cm = (k, f) => (cacheM[k] ??= f());

export function initRigs(models) {
  const reg = (k, g, clips) => { g.scene.updateMatrixWorld(true); SRC[k] = { scene: g.scene, clips }; };
  const xc = Object.fromEntries(models.xbot.animations.map((a) => [a.name.toLowerCase(), a])); reg('xbot', models.xbot, xc);
  const sc = Object.fromEntries(models.soldier.animations.map((a) => [a.name.toLowerCase(), a])); reg('soldier', models.soldier, sc);
  // Chuyển clip của xbot sang khung xương khác theo độ lệch quay trong không gian thế giới so với tư thế T.
  const srcRoot = SkeletonUtils.clone(models.xbot.scene), srcB = bones(srcRoot), srcRest = restWorld(srcB), baked = {};
  const mx = new THREE.AnimationMixer(srcRoot), names = Object.keys(srcB).filter((n) => !/Eye|_End|Toe/.test(n));
  for (const n in xc) { const a = mx.clipAction(xc[n]); a.play(); const F = Math.max(2, Math.round(xc[n].duration * 30) + 1), fr = []; for (let f = 0; f < F; f++) { a.time = Math.min((f / (F - 1)) * xc[n].duration, xc[n].duration - 1e-4); mx.update(0); srcRoot.updateMatrixWorld(true); const o = {}; for (const b of names) o[b] = srcB[b].getWorldQuaternion(new THREE.Quaternion()).multiply(srcRest[b].clone().invert()); o.hip = srcB.Hips.getWorldPosition(new THREE.Vector3()); fr.push(o); } baked[n] = fr; a.stop(); }
  const hipRestY = (() => { mx.stopAllAction(); return worldPos(bones(SkeletonUtils.clone(models.xbot.scene)).Hips).y; })();
  const retarget = (kind, gltf) => {
    reg(kind, gltf, {}); const s = SRC[kind], root = SkeletonUtils.clone(gltf.scene); root.updateMatrixWorld(true); const B2 = bones(root), rest = restWorld(B2), hy = worldPos(B2.Hips).y, k = hy / hipRestY, hipPar = B2.Hips.parent; const inv = hipPar.matrixWorld.clone().invert(); const list = names.filter((n) => B2[n]);
    for (const n in baked) { const fr = baked[n], T = fr.map((_, f) => (f / (fr.length - 1)) * xc[n].duration), Q = {}, P = []; for (const b of list) Q[b] = []; for (const o of fr) { for (const b of list) { const bone = B2[b]; _q.copy(o[b]).multiply(rest[b]); bone.parent.getWorldQuaternion(_q3); bone.quaternion.copy(_q3.invert().multiply(_q)); bone.updateMatrixWorld(true); Q[b].push(...bone.quaternion.toArray()); } _v.copy(o.hip).multiplyScalar(k).applyMatrix4(inv); P.push(_v.x, _v.y, _v.z); }
      s.clips[n] = new THREE.AnimationClip(n, xc[n].duration, [...list.map((b) => new THREE.QuaternionKeyframeTrack(B2[b].name + '.quaternion', T, Q[b])), new THREE.VectorKeyframeTrack(B2.Hips.name + '.position', T, P)]); }
    s.clips.dance = models.linh.animations.find((a) => a.name === 'SambaDance');
  };
  retarget('linh', models.linh); retarget('linh_lod', models.linh_lod);
  models.linh.scene.traverse((o) => { if (o.isMesh) SRC.linhMap = o.material; });
}
function bones(root) { root.updateMatrixWorld(true); const o = {}; root.traverse((b) => { if (b.isBone) o[b.name.replace(/^mixamorig:?/, '')] = b; }); return o; }
const restWorld = (B) => Object.fromEntries(Object.entries(B).map(([k, b]) => [k, b.getWorldQuaternion(new THREE.Quaternion())]));
const worldPos = (b) => b.getWorldPosition(new THREE.Vector3());
function findBone(root, name) { let r = null; root.traverse((o) => { if (!r && (o.name === 'mixamorig' + name || o.name === 'mixamorig:' + name)) r = o; }); return r; }

/** Nhân vật có xương: trộn đi/đứng/chạy + lớp tư thế thủ tục (ngắm, lái, bay, ngã). */
export class Rig {
  constructor(kind, look = 0) {
    const src = SRC[kind]; this.kind = kind; this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner); const o = (this.model = SkeletonUtils.clone(src.scene)); this.inner.add(o); if (kind === 'soldier') o.rotation.y = Math.PI;
    this.mats(o, kind, look); o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
    this.b = {}; for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftShoulder', 'RightShoulder']) { this.b[n] = findBone(o, n); this.b[n].userData.q0 = this.b[n].quaternion.clone(); this.b[n].userData.root = this.root; }
    this.mx = new THREE.AnimationMixer(o); this.act = {}; for (const n of ['idle', 'walk', 'run', 'dance', 'agree', 'headshake']) { const c = src.clips[n]; if (!c) continue; const a = this.mx.clipAction(c); a.enabled = true; a.setEffectiveWeight(n === 'idle' ? 1 : 0); a.play(); if (n !== 'idle') a.time = Math.random() * c.duration; this.act[n] = a; }
    this.w = { idle: 1, walk: 0, run: 0, dance: 0 }; this.aim = 0; this.sit = 0; this.fly = 0; this.fall = 0; this.punch = 0; this.recoil = 0; this.emote = null; this.t = Math.random() * 9;
  }
  mats(o, kind, look) {
    if (kind.startsWith('linh')) { const map = SRC.linhMap, k = 'c' + look; const m = kind === 'linh' && look === 0 ? cm('hero', () => { const q = new THREE.MeshStandardMaterial({ map: map.map, normalMap: map.normalMap, roughness: 0.55, metalness: 0.05 }); return fill(q, 'h'); }) : cm(k, () => citizenMat(null, (look * 0.137) % 1, [0, 0.55, 1, 0.85, 0.3][look % 5], map)); o.traverse((q) => { if (q.isMesh) q.material = m; }); }
    else if (kind === 'soldier') { const cop = look === 0; o.traverse((q) => { if (q.isMesh) q.material = cm('s' + look, () => soldierMat(q.material, cop ? 0x2a3f7a : look === 1 ? 0x3a3a42 : 0x5a1626, cop ? 0x2a7aff : look === 1 ? 0xff2030 : 0xffa020)); }); }
    else { const [c, g, mt, rg] = BOTS[look % BOTS.length]; o.traverse((q) => { if (!q.isMesh) return; const joint = /Joints/i.test(q.material.name); q.material = cm('b' + look + joint, () => fill(joint ? new THREE.MeshStandardMaterial({ color: 0x0c0d14, emissive: g, emissiveIntensity: 0.28, roughness: 0.4 }) : new THREE.MeshStandardMaterial({ color: c, metalness: mt, roughness: rg }), 'b')); }); }
  }
  /** Gắn phụ kiện cứng vào xương, kích thước theo mét, hướng theo tư thế T. */
  attach(bone, mesh, x = 0, y = 0, z = 0, ry = 0) { const b = this.b[bone]; this.root.updateMatrixWorld(true); b.updateWorldMatrix(true, false); _q.setFromRotationMatrix(_m.extractRotation(b.matrixWorld)).invert(); const s = _v.setFromMatrixScale(b.matrixWorld).x; mesh.scale.multiplyScalar(1 / s); mesh.position.set(x, y, z).applyQuaternion(_q).divideScalar(s); mesh.quaternion.copy(_q); if (ry) mesh.quaternion.multiply(_q2.setFromAxisAngle(_up, ry)); b.add(mesh); mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); return mesh; }

  update(dt, speed = 0, o = {}) {
    this.t += dt; const w = this.w, run = clamp((speed - 2.2) / 2.6), mv = clamp(speed / 0.9), em = this.emote === 'dance' && speed < 0.3 ? 1 : 0; const k = damp(9, dt);
    w.dance = lerp(w.dance, em, k); w.idle = lerp(w.idle, (1 - mv) * (1 - em), k); w.walk = lerp(w.walk, mv * (1 - run) * (1 - em), k); w.run = lerp(w.run, mv * run * (1 - em), k); for (const n in w) { const a = this.act[n]; if (a) { a.setEffectiveWeight(w[n]); } }
    this.act.walk.timeScale = clamp(speed / 1.55, 0.6, 1.9) * (o.back ? -1 : 1); this.act.run.timeScale = clamp(speed / 5.4, 0.75, 1.65) * (o.back ? -1 : 1); this.mx.update(dt);
    const e = (cur, tgt, r) => lerp(cur, tgt ? 1 : 0, damp(r, dt)); this.aim = e(this.aim, o.aim, 14); this.sit = o.sit ? 1 : 0; this.fly = e(this.fly, o.fly, 7); this.punch = Math.max(0, this.punch - dt * 3.4); this.recoil = Math.max(0, this.recoil - dt * 8);
    const b = this.b;
    if (this.fly > 0.02) { const f = this.fly, s = Math.sin(this.t * 3) * 0.06; rx(b.LeftUpLeg, -0.42 * f + s); rx(b.RightUpLeg, 0.18 * f - s); rx(b.LeftLeg, 0.95 * f); rx(b.RightLeg, 0.5 * f); this.inner.rotation.x = (o.lean || 0) * f; } else if (!this.fall) this.inner.rotation.x = 0;
    if (this.sit) { const bk = o.sit === 'bike'; this.reset(b.LeftUpLeg, b.RightUpLeg, b.LeftLeg, b.RightLeg); this.root.updateMatrixWorld(true); const f = this.fwd(_f), r = _r.set(f.z, 0, -f.x); const L = (s, up, fore, foot) => { const [a, c, d] = s > 0 ? [b.LeftUpLeg, b.LeftLeg, b.LeftFoot] : [b.RightUpLeg, b.RightLeg, b.RightFoot]; a.getWorldPosition(_a); _t.copy(_a).addScaledVector(f, fore).addScaledVector(_up, up).addScaledVector(r, s * foot); _p.copy(f).multiplyScalar(1).addScaledVector(_up, bk ? 0.6 : 1.2).addScaledVector(r, s * 0.35); ik(a, c, d, _t, _p); }; if (bk) { L(1, -0.56, 0.12, 0.16); L(-1, -0.56, 0.12, 0.16); rx(b.Spine, 0.42); rx(b.Neck, -0.3); } else { L(1, -0.28, 0.72, 0.04); L(-1, -0.28, 0.72, 0.04); rx(b.Spine, -0.12); } if (o.hands) { this.root.updateMatrixWorld(true); for (const s of [1, -1]) { _t.copy(this.root.position).addScaledVector(r, s * o.hands[0]).addScaledVector(_up, o.hands[1]).addScaledVector(f, o.hands[2]); _p.set(0, -1, 0).addScaledVector(r, s * 0.7); s > 0 ? ik(b.LeftArm, b.LeftForeArm, b.LeftHand, _t, _p) : ik(b.RightArm, b.RightForeArm, b.RightHand, _t, _p); } } }
    if (this.aim > 0.02 && o.target) { const a = this.aim, two = o.two; this.root.updateMatrixWorld(true); const s = _s.setFromMatrixPosition(b.RightArm.matrixWorld); const d = _d.copy(o.target).sub(s).normalize(); const up = Math.asin(clamp(d.y, -1, 1)); rx(b.Spine1, -up * 0.32 * a); rx(b.Head, -up * 0.25 * a); this.root.updateMatrixWorld(true); s.setFromMatrixPosition(b.RightArm.matrixWorld); d.copy(o.target).sub(s).normalize(); const r = _r.crossVectors(d, _up).normalize(); const reach = (two ? 0.4 : 0.5) - this.recoil * 0.09; const hand = _h.copy(s).addScaledVector(d, reach).addScaledVector(r, two ? -0.08 : -0.1).addScaledVector(_up, this.recoil * 0.05 - (two ? 0.06 : 0.02)); b.RightHand.getWorldPosition(_t).lerp(hand, a); _p.copy(r).multiplyScalar(0.7).addScaledVector(_up, -1); ik(b.RightArm, b.RightForeArm, b.RightHand, _t, _p); this.pointHand(d, a); if (two) { b.RightHand.getWorldPosition(_h).addScaledVector(d, 0.26).addScaledVector(_up, 0.02); b.LeftHand.getWorldPosition(_t).lerp(_h, a); _p.copy(r).multiplyScalar(-0.6).addScaledVector(_up, -1); ik(b.LeftArm, b.LeftForeArm, b.LeftHand, _t, _p); } }
    if (this.punch > 0) { const k2 = Math.sin(clamp(1 - this.punch) * Math.PI); this.root.updateMatrixWorld(true); const f = this.fwd(_f), h = this.punchL ? b.LeftHand : b.RightHand; _s.setFromMatrixPosition((this.punchL ? b.LeftArm : b.RightArm).matrixWorld).addScaledVector(f, 0.55).addScaledVector(_up, -0.02); h.getWorldPosition(_t).lerp(_s, k2); _p.set(0, -1, 0); this.punchL ? ik(b.LeftArm, b.LeftForeArm, b.LeftHand, _t, _p) : ik(b.RightArm, b.RightForeArm, b.RightHand, _t, _p); }
    if (o.dead) { this.fall = Math.min(1, this.fall + dt * 2.4); } else if (this.fall > 0) this.fall = o.dead === false ? 0 : Math.max(0, this.fall - dt * 2); if (this.fall > 0) { const f = this.fall, q = f * f * (3 - 2 * f); this.inner.rotation.x = -HALF_PI * q * (this.fallDir || 1); this.inner.position.y = 0.16 * q; rx(b.LeftArm, 0.5 * q); rx(b.RightUpLeg, -0.5 * q); rx(b.RightLeg, 0.8 * q); rx(b.Spine, 0.12 * q); } else this.inner.position.y = 0;
  }
  reset(...bs) { for (const q of bs) q.quaternion.copy(q.userData.q0); }
  fwd(v) { return v.set(0, 0, 1).applyQuaternion(this.root.quaternion); }
  /** Xoay bàn tay để nòng súng (trục -? của xương) trùng hướng bắn. */
  pointHand(d, a) { if (!this.gun) return; const h = this.b.RightHand; h.updateWorldMatrix(true, false); this.gun.updateWorldMatrix(true, false); _d2.set(0, 0, 1).transformDirection(this.gun.matrixWorld); _q.setFromUnitVectors(_d2, d); _q2.identity().slerp(_q, a); wrot(h, _q2); h.updateWorldMatrix(true, true); // giữ súng thẳng đứng
    this.gun.updateWorldMatrix(true, false); _d2.set(0, 1, 0).transformDirection(this.gun.matrixWorld); _p2.copy(_up).addScaledVector(d, -_up.dot(d)).normalize(); _q.setFromUnitVectors(_d2, _p2); _q2.identity().slerp(_q, a); wrot(h, _q2); }
  setGun(mesh) { if (this.gun) { this.gun.removeFromParent(); this.gun = null; } if (!mesh) return; const h = this.b.RightHand; this.root.updateMatrixWorld(true); const s = _v.setFromMatrixScale(h.matrixWorld).x; mesh.scale.setScalar(1 / s); mesh.position.set(0, 0.085 / s, 0.028 / s); mesh.rotation.set(-HALF_PI, 0, 0); h.add(mesh); mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); this.gun = mesh; }
  dispose() { this.root.removeFromParent(); this.mx.stopAllAction(); }
}
// ---- toán xương
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _d2 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _h = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _e1 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _m = new THREE.Matrix4();
/** Gập xương quanh trục ngang của nhân vật (dương = ngả ra trước). */
const rx = (b, a) => { _x.set(1, 0, 0).applyQuaternion(b.userData.root.quaternion); wrot(b, _qx.setFromAxisAngle(_x, a)); };
/** Nhân phép quay thế giới dq vào xương. */
function wrot(b, dq) { b.parent.getWorldQuaternion(_q3); _q4.copy(_q3).invert().multiply(dq).multiply(_q3); b.quaternion.premultiply(_q4); }
/** IK hai khúc: a→b→c chạm mục tiêu T, khuỷu hướng theo pole P. */
function ik(a, b, c, T, P) {
  a.updateWorldMatrix(true, true); a.getWorldPosition(_a); b.getWorldPosition(_b); c.getWorldPosition(_c); const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c); _u.copy(T).sub(_a); const D = clamp(_u.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.005); _u.normalize(); _w.copy(P).addScaledVector(_u, -P.dot(_u)).normalize(); const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); _e1.copy(_a).addScaledVector(_u, x).addScaledVector(_w, y);
  _q.setFromUnitVectors(_b.sub(_a).normalize(), _v.copy(_e1).sub(_a).normalize()); wrot(a, _q); a.updateWorldMatrix(false, true); b.getWorldPosition(_b); c.getWorldPosition(_c); _v.copy(_a).addScaledVector(_u, D); _q.setFromUnitVectors(_c.sub(_b).normalize(), _v.sub(_b).normalize()); wrot(b, _q); b.updateWorldMatrix(false, true);
}

// ---------------- Phụ kiện ----------------
const pm = () => cm('pm', () => propMaterial('prop')); const G = {}; const geo = (k, f) => (G[k] ??= f()); const mesh = (k, f) => new THREE.Mesh(geo(k, f), pm()); const g = (c, k) => ({ color: c, glow: k, metal: 0, rough: 0.5 }), D = { color: 0x1a1c26, metal: 0.8, rough: 0.35 }, W = { color: 0xe6e9f2, metal: 0.4, rough: 0.3 };
export const GEAR = {
  jetpack: () => mesh('jet', () => mergeParts([{ geo: B, m: M4(0, 0, -0.02, 0.26, 0.32, 0.1), ...D }, ...[1, -1].flatMap((s) => [{ geo: cyl(0.062, 0.075, 0.36, 12), m: M4(s * 0.12, -0.02, -0.09), color: 0xff2d6a, metal: 0.6, rough: 0.25 }, { geo: sph(10), m: M4(s * 0.12, 0.16, -0.09, 0.062), ...W }, { geo: cyl(0.05, 0.066, 0.07, 12), m: M4(s * 0.12, -0.235, -0.09), ...D }, { geo: cyl(0.045, 0.045, 0.02, 12), m: M4(s * 0.12, -0.272, -0.09), ...g(0x2ad8ff, 3) }]), { geo: B, m: M4(0, 0.05, -0.085, 0.07, 0.16, 0.04), ...g(0x2ad8ff, 2) }])),
  hat: () => mesh('hat', () => mergeParts([{ geo: new THREE.ConeGeometry(0.27, 0.17, 26), m: M4(0, 0.07, 0), color: 0xd8bd8a, metal: 0, rough: 0.9 }, { geo: new THREE.TorusGeometry(0.262, 0.009, 6, 30), m: M4(0, -0.012, 0, 1, 1, 1, HALF_PI), ...g(0xffa030, 2.4) }])),
  visor: (c = 0x18d8ff) => mesh('vis' + c, () => mergeParts([{ geo: new THREE.CylinderGeometry(0.105, 0.1, 0.045, 18, 1, true, -1.15, 2.3), color: c, glow: 2.6 }])),
  pistol: () => mesh('pis', () => mergeParts([{ geo: B, m: M4(0, 0.045, 0.06, 0.036, 0.055, 0.24), ...W }, { geo: B, m: M4(0, -0.03, -0.02, 0.032, 0.11, 0.05, 0.2), ...D }, { geo: cyl(0.013, 0.013, 0.08, 8), m: M4(0, 0.05, 0.21, 1, 1, 1, HALF_PI), ...D }, { geo: B, m: M4(0, 0.05, 0.06, 0.04, 0.012, 0.18), ...g(0x2ad8ff, 3) }])),
  smg: () => mesh('smg', () => mergeParts([{ geo: B, m: M4(0, 0.05, 0.1, 0.05, 0.085, 0.42), ...D }, { geo: B, m: M4(0, -0.04, -0.03, 0.036, 0.12, 0.055, 0.2), ...D }, { geo: B, m: M4(0, -0.06, 0.14, 0.032, 0.17, 0.055, -0.12), color: 0xff2d6a, metal: 0.4 }, { geo: cyl(0.017, 0.017, 0.16, 8), m: M4(0, 0.06, 0.38, 1, 1, 1, HALF_PI), color: 0x9aa4b8, metal: 1, rough: 0.2 }, { geo: B, m: M4(0, 0.06, 0.1, 0.055, 0.014, 0.36), ...g(0xff4ac0, 3) }, { geo: B, m: M4(0, 0.115, 0.06, 0.02, 0.04, 0.12), ...W }, { geo: B, m: M4(0, 0.03, -0.17, 0.034, 0.075, 0.16), ...D }])),
  launcher: () => mesh('lau', () => mergeParts([{ geo: cyl(0.062, 0.062, 0.86, 14), m: M4(0, 0.09, 0.14, 1, 1, 1, HALF_PI), color: 0x3a4254, metal: 0.8, rough: 0.3 }, { geo: cyl(0.085, 0.066, 0.12, 14), m: M4(0, 0.09, 0.6, 1, 1, 1, HALF_PI), ...W }, { geo: cyl(0.05, 0.05, 0.02, 14), m: M4(0, 0.09, 0.662, 1, 1, 1, HALF_PI), ...g(0xffa030, 3.4) }, { geo: B, m: M4(0, -0.04, -0.02, 0.036, 0.13, 0.055, 0.2), ...D }, { geo: new THREE.TorusGeometry(0.066, 0.01, 6, 18), m: M4(0, 0.09, 0.3), ...g(0xff5a30, 3) }, { geo: new THREE.TorusGeometry(0.066, 0.01, 6, 18), m: M4(0, 0.09, 0), ...g(0xff5a30, 3) }, { geo: B, m: M4(0.07, 0.15, 0.16, 0.03, 0.06, 0.14), ...D }])),
};
