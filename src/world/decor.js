import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { G, GLSL_COMMON } from '../gfx/globals.js';
import { holoMaterial, beamMaterial } from '../gfx/materials.js';
import { mergeParts, M4 } from './geo.js';
import { loft, makeVehicle } from '../entities/vehicleModels.js';
import { TAU } from '../core/util.js';
import { Grand } from './grand.js';
import { Landmarks } from './landmarks.js';

/** Hoạt cảnh lớn: hologram vũ công, rồng, cá koi, tàu đệm từ, vòng quay, thác nước, đèn rọi. */
export class Decor {
  constructor(scene, city, models) {
    this.scene = scene; this.city = city; this.mixers = [];
    this.dancer(models.linh); this.dragon(); this.koi(); this.beacons(city.beacons); this.train(); this.search(); this.marks = new Landmarks(scene, city); this.grand = new Grand(scene, city);
  }
  dancer(gltf) {
    const o = SkeletonUtils.clone(gltf.scene), [x, y, z] = this.city.hologramAt, g = new THREE.Group(); g.add(o); g.position.set(x, y, z); g.scale.setScalar(17); this.scene.add(g); const m = holoMaterial(0x4ac4ff, { alpha: 0.7 }); o.traverse((q) => { if (q.isMesh) { q.material = m; q.frustumCulled = false; q.layers.enable(1); } });
    const mx = new THREE.AnimationMixer(o); mx.clipAction(gltf.animations.find((a) => a.name === 'SambaDance')).play(); this.mixers.push(mx); this.dance = g;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(9, 5, 26, 40, 1, true), new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv; ${GLSL_COMMON} void main(){ float a=pow(max(1.-vUv.y,0.),1.6)*(.5+.5*step(.5,fract(vUv.x*48.)))*(.7+.3*sin(vUv.y*90.-uTime*6.)); gl_FragColor=vec4(vec3(.35,.78,1.)*a*mix(.10,.42,uNight),1.);}` })); cone.position.set(x, y + 13, z); this.scene.add(cone);
  }
  dragon() {
    // Rồng hologram lượn quanh Tháp Long Vân – thân uốn trong vertex shader
    const P = [], N = [], T = [], I = [], S = 150, R = 10; let n = 0; const rad = (t) => t < 0.05 ? 3.4 + Math.sin(t / 0.05 * Math.PI) * 2.6 : 4.4 * Math.pow(1 - t, 0.55) + 0.2;
    for (let i = 0; i <= S; i++) { const t = i / S, r = rad(t); for (let k = 0; k <= R; k++) { const a = k / R * TAU; P.push(Math.cos(a) * r, Math.sin(a) * r, 0); N.push(Math.cos(a), Math.sin(a), 0); T.push(t); } if (i < S) for (let k = 0; k < R; k++) { const a = n + k; I.push(a, a + 1, a + R + 2, a, a + R + 2, a + R + 1); } n += R + 1; }
    const fin = (t0, t1, x0, y0, x1, y1, w = 0) => { const a = P.length / 3; P.push(x0, y0, 0, x0, y0, 0, x1, y1, w); for (let k = 0; k < 3; k++) N.push(1, 0, 0); T.push(t0, t1, t1 + (t1 - t0) * 0.7); I.push(a, a + 1, a + 2); }; for (let k = 2; k < 70; k++) { const t = k / 72, r = rad(t); fin(t, t + 0.011, 0, r * 0.9, 0, r * 1.9 + 0.6); } for (const s of [-1, 1]) { fin(0.028, 0.04, s * 3, 3.4, s * 5.4, 9.5); fin(0.02, 0.028, s * 2.4, 4, s * 3.4, 8); fin(-0.004, 0.004, s * 2.6, -0.5, s * 10, 3); for (const t of [0.2, 0.52]) { const r = rad(t); fin(t, t + 0.012, s * r, -r * 0.4, s * (r + 5), -r - 5); fin(t + 0.01, t + 0.022, s * r, -r * 0.4, s * (r + 3), -r - 6); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); const [x, z] = this.city.spire;
    const m = new THREE.ShaderMaterial({ uniforms: { ...G, uO: { value: new THREE.Vector3(x, 0, z) } }, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: `attribute float aT; varying float vT; varying vec3 vN,vV; uniform float uTime; uniform vec3 uO; vec3 C(float t){ float s=uTime*.16-t*3.4; float R=62.+10.*sin(uTime*.23+t*5.)+5.*sin(t*22.-uTime*1.6); return uO+vec3(cos(s)*R,205.+95.*sin(uTime*.07-t*1.9)+7.*sin(t*17.-uTime*1.9),sin(s)*R); }
        void main(){ vT=aT; vec3 c=C(aT), f=normalize(C(aT-.004)-C(aT+.004)); vec3 r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); vec3 w=c+r*position.x+u*position.y+f*position.z; vN=r*normal.x+u*normal.y; vV=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying float vT; varying vec3 vN,vV; ${GLSL_COMMON} void main(){ float fr=pow(max(1.-abs(dot(normalize(vN),normalize(vV))),0.),1.4); float sc=.6+.4*sin(vT*900.); vec3 c=mix(vec3(.75,.93,1.),vec3(.06,.42,1.),smoothstep(0.,.8,vT)); c=mix(c,vec3(.4,1.,1.),smoothstep(.7,1.,sin(vT*40.-uTime*3.))*.5); vec3 N=normalize(vN); float df=.45+.55*max(dot(N,uSunDir),0.); vec3 dc=mix(vec3(.10,.42,.92),vec3(.82,.95,1.),clamp(fr*1.1+.25*sin(vT*300.),0.,1.))*df*1.15; gl_FragColor=vec4(mix(dc,c*(fr*1.6+.22)*sc,uNight),1.-uNight); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.layers.enable(1); this.scene.add(o);
  }
  koi() { const g = mergeParts([{ geo: loft([[-3, 0.1, -0.2, 0.2, 2], [-1.8, 0.4, -0.5, 0.5, 2], [0, 0.9, -0.9, 1, 2], [1.6, 0.8, -0.8, 0.8, 2], [2.5, 0.3, -0.35, 0.3, 2]], 12) }, { geo: new THREE.ConeGeometry(1.1, 2.4, 4), m: M4(0, 0, -3.8, 0.12, 1, 1, Math.PI / 2) }, { geo: new THREE.ConeGeometry(0.7, 1.6, 4), m: M4(0, 1.3, 0, 0.1, 1, 1, -0.6) }]); const m = holoMaterial(0x7ad8ff, { alpha: 0.75, glitch: 0 }); this.fish = []; for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(g, m); f.scale.setScalar(1.6 + (k % 3)); f.layers.enable(1); f.userData = { r: 16 + (k % 4) * 9, s: 0.12 + (k % 3) * 0.05, p: k * 1.7, h: 11 + (k % 5) * 5, cx: [-180, -60, 60, 180, 300][k % 5], cz: 420 }; this.scene.add(f); this.fish.push(f); } }
  beacons(list) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3)); const m = new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float uTime; varying float vA; void main(){ vec4 mv=viewMatrix*vec4(position,1.); float d=-mv.z; vA=pow(.5+.5*sin(uTime*2.4+position.x*.1),6.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(1500./d,3.,46.); }`, fragmentShader: `varying float vA; ${GLSL_COMMON} void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*5.)*(1.-r); gl_FragColor=vec4(vec3(1.,.09,.13)*max(a,0.)*vA*mix(.8,4.,uNight),1.); }` }); const p = new THREE.Points(g, m); p.frustumCulled = false; this.scene.add(p);
  }
  /** Tàu đệm từ: 2 đầu tàu khí động + 4 toa, mỗi toa đổi mức chi tiết theo khoảng cách. */
  train() {
    const { pts, y } = this.city.rail; this.rail = []; let L = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); this.rail.push([a, b, L, d]); L += d; } this.railL = L; this.trainY = y; this.trains = []; for (let t = 0; t < 3; t++) for (let k = 0; k < 6; k++) { const o = makeVehicle(k % 5 ? 'trainCar' : 'trainHead', 0xffffff); this.scene.add(o); this.trains.push([o, t * L / 3 - k * 14.6, k]); }
  }
  railAt(s, o) { s = ((s % this.railL) + this.railL) % this.railL; let q = this.rail[0]; for (const r of this.rail) if (r[2] <= s) q = r; else break; const t = (s - q[2]) / q[3]; o.x = q[0][0] + (q[1][0] - q[0][0]) * t; o.z = q[0][1] + (q[1][1] - q[0][1]) * t; return o; }
  search() { const g = new THREE.CylinderGeometry(24, 1.2, 620, 20, 1, true); g.translate(0, 310, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); const m = beamMaterial(0.13); m.uniforms.uK = { value: 0.13 }; this.beams = []; const S = [[-60, 60, 0.6, 0.9, 1], [300, -180, 0.8, 0.93, 1], [-300, -60, 0.35, 0.6, 1], [180, 180, 0.4, 0.95, 1], [-180, 780, 0.8, 0.93, 1], [420, 780, 0.5, 0.8, 1]]; const im = (this.beamI = new THREE.InstancedMesh(g, m, S.length)); im.frustumCulled = false; S.forEach(([x, z, r, gg, b], k) => { im.setColorAt(k, _c.setRGB(r, gg, b)); this.beams.push([x, z, k]); }); this.scene.add(im); }
  update(dt, cam, zoom = 1) {
    this.zoom = zoom; this.grand.update(dt, cam); const t = G.uTime.value; const near = this.dance.position.distanceToSquared(cam) < 700 * 700; if (near) this.mixers[0].update(dt); this.dance.rotation.y = t * 0.1;
    for (const f of this.fish) { const u = f.userData, a = t * u.s + u.p; f.position.set(u.cx + Math.cos(a) * u.r, u.h + Math.sin(t * 0.4 + u.p) * 3, u.cz + Math.sin(a) * u.r); f.rotation.set(0, -a + Math.sin(t * 2.4 + u.p) * 0.16, 0); }
    for (const [o, s, k] of this.trains) { const q = s + t * 27; this.railAt(q - 5, _a); this.railAt(q + 5, _b); o.position.set((_a.x + _b.x) / 2, this.trainY + 0.15, (_a.z + _b.z) / 2); o.rotation.y = Math.atan2(_b.x - _a.x, _b.z - _a.z) + (k === 5 ? Math.PI : 0); o.userData.lod(o.position.distanceTo(cam) * 0.62 * this.zoom); }
    this.marks.update(dt, cam, zoom);
    for (const [x, z, k] of this.beams) { _e.set(Math.sin(t * 0.13 + k * 2) * 0.55, 0, Math.cos(t * 0.17 + k * 1.3) * 0.5); _m.makeRotationFromEuler(_e).setPosition(x, 6, z); this.beamI.setMatrixAt(k, _m); } this.beamI.instanceMatrix.needsUpdate = true; this.beamI.visible = G.uNight.value > 0.2;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color();
