import * as THREE from 'three';
import { G, GLSL_COMMON } from '../gfx/globals.js';
import { SolidBuilder, NeonBuilder, mergeParts, M4, ngon } from './geo.js';
import { propMaterial, unitBox as B } from './props.js';
import { loft } from '../entities/vehicleModels.js';
import { AIR_LEVELS } from './traffic.js';
import { HALF, roadPos } from './layout.js';
import { mulberry, TAU } from '../core/util.js';

/** Những thứ khổng lồ quanh thành phố: biển mây, đại đô thị bên kia vịnh, tàu bay chở khách, làn bay hologram. */
export class Grand {
  constructor(scene, city) { this.scene = scene; this.city = city; this.skyline(); this.clouds(); this.liners(); this.lanes(); }

  /** Đại đô thị xa 2,6–5 km: hình khối đơn giản, dùng chung vật liệu nhà nên vẫn có hoa văn và đèn đêm. */
  skyline() {
    const S = new SolidBuilder(), E = new NeonBuilder(), r = mulberry(90210); const o = { smooth: true, cell: 11, floor: 13 };
    for (let c = 0; c < 17; c++) {
      const a = (c / 17) * TAU + r.range(-0.1, 0.1); if (Math.cos(a) > 0.72) continue; /* chừa khoảng trời biển phía nam */ const D = r.range(2700, 4300), cx = Math.sin(a) * D, cz = Math.cos(a) * D, R = r.range(260, 430);
      S.H = 0; S.set(0).color(0xdcebf8); S.prism(ngon(cx, cz, R, 26), -10, 14, { top: ngon(cx, cz, R * 0.94, 26) }); E.loop(ngon(cx, cz, R + 1, 26), 8, 5, 0x19d4ff);
      const n = r.int(8, 13); for (let k = 0; k < n; k++) {
        const b = r() * TAU, q = k ? Math.sqrt(r()) * R * 0.8 : 0, x = cx + Math.cos(b) * q, z = cz + Math.sin(b) * q, H = (k ? r.range(180, 620) : r.range(780, 1250)) * (1 - q / R * 0.35), w = k ? r.range(28, 62) : r.range(70, 100), seed = r() * 97, m = r.int(12, 22), kind = r.int(0, 2); S.H = H; S.set(r.pick([1, 2, 3]), seed).color(0xf4f9fd);
        let prev = ngon(x, z, w, m), y = 10, v = 0; const segs = 7; for (let s = 1; s <= segs; s++) { const t = s / segs, f = kind === 0 ? 1 - 0.8 * t * t : kind === 1 ? 0.35 + 0.65 * Math.pow(1 - t, 1.6) : 1 - 0.35 * Math.sin(t * Math.PI) - 0.25 * t, Q = ngon(x, z, w * f, m), y1 = 10 + H * t; v = S.wall(prev, Q, y, y1, { ...o, v0: v }); prev = Q; y = y1; } S.cap(prev, y); E.bar([x, y, z], [x, y + H * 0.14, z], 3, 0xe8f6ff);
        if (!k || r.chance(0.25)) for (const t of [0.42, 0.66]) { const L = ngon(x, z, w * r.range(1.25, 1.7), 30); S.set(1, seed + t).color(0xffffff); S.wall(L, L, H * t, H * t + 16, { ...o }); S.annulus(L, ngon(x, z, w * 0.5, 30), H * t + 16, 1, 8); S.annulus(L, ngon(x, z, w * 0.5, 30), H * t, -1); E.loop(L, H * t, 3, 0x19d4ff); }
      }
    }
    for (const [g, m] of [[S.geometry(), this.city.mats.solid], [E.geometry(), this.city.mats.neon]]) { const k = new THREE.Mesh(g, m); k.matrixAutoUpdate = false; k.frustumCulled = false; this.scene.add(k); }
  }

  /** Mây: tấm hướng về máy quay, mép xốp, sáng theo hướng nắng. Tránh chỗ có nhà và tan khi bay xuyên qua. */
  clouds() {
    const r = mulberry(1234), L = [], col = this.city.col; for (let t = 0; t < 900 && L.length < 46; t++) { const a = r() * TAU, d = r.range(180, 1500), x = Math.cos(a) * d, z = Math.sin(a) * d, y = r.range(300, 470), s = r.range(70, 150); if (col.near(x, z, s * 0.75).some((o) => o.y1 > y - s * 0.35)) continue; for (let k = 0; k < 3; k++) L.push([x + r.range(-0.7, 0.7) * s, y + r.range(-8, 10), z + r.range(-0.7, 0.7) * s, s * r.range(0.55, 1), r() * 40]); }
    for (let k = 0; k < 44; k++) { const a = k / 44 * TAU + r() * 0.1, d = r.range(2300, 5200); L.push([Math.cos(a) * d, r.range(120, 560), Math.sin(a) * d, r.range(240, 520), r() * 40]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.cl = L; this.cA = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 4), 4); this.cB = new THREE.InstancedBufferAttribute(new Float32Array(L.length), 1); g.setAttribute('aP', this.cA); g.setAttribute('aSd', this.cB); g.instanceCount = L.length;
    const m = new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aP; attribute float aSd; varying vec2 vQ; varying float vSd; varying vec3 vV; varying vec2 vS; uniform float uTime; uniform vec3 uSunDir;
        void main(){ vec3 c=aP.xyz; c.x+=mod(uTime*2.2+aSd*20.,400.)-200.; vec3 f=normalize(c-cameraPosition), rt=normalize(cross(f,vec3(0.,1.,0.))), up=cross(rt,f); vec3 w=c+rt*position.x*aP.w+up*position.y*aP.w*.5; vQ=position.xy; vSd=aSd; vV=w-cameraPosition; vS=vec2(dot(uSunDir,rt),dot(uSunDir,up)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec2 vQ,vS; varying float vSd; varying vec3 vV; ${GLSL_COMMON}
        float D(vec2 q){ vec2 u=q*vec2(.17,.10)+vSd*.37; float n=texture2D(uNoise,u+uTime*.0009).r*.62+texture2D(uNoise,u*2.7-uTime*.0014).g*.28+texture2D(uNoise,u*7.).b*.12; float b=1.-length(q*vec2(1.,q.y<0.?1.55:1.05)); return b*1.05+(n-.5)*1.5-.10; }
        void main(){ float d=D(vQ); float a=smoothstep(.02,.52,d); if(a<.004) discard; float d2=D(vQ+vS*.22); float lit=clamp(.52+(d-d2)*1.15+vQ.y*.28,0.,1.);
          float s=max(dot(normalize(vV),uSunDir),0.); vec3 day=mix(mix(vec3(.50,.66,.86),uFogA,.35),vec3(1.16,1.17,1.18),lit)+uFogB*pow(s,12.)*(1.-a)*.7; vec3 ng=mix(uFogA*.55+vec3(.01,.03,.07),vec3(.20,.32,.52),lit*lit); vec3 c=mix(day*mix(vec3(1.),uFogB,.25),ng,uNight);
          float dist=length(vV); gl_FragColor=vec4(applyAtmo(c,vV*.55),a*.88*smoothstep(30.,190.,dist)); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1100; this.scene.add(o); this.sortT = 0; this.sort(new THREE.Vector3(0, 100, 900));
  }
  sort(c) { const L = this.cl; for (const p of L) p.d = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2 + (p[2] - c.z) ** 2; L.sort((a, b) => b.d - a.d); const A = this.cA.array, S = this.cB.array; L.forEach((p, i) => { A[i * 4] = p[0]; A[i * 4 + 1] = p[1]; A[i * 4 + 2] = p[2]; A[i * 4 + 3] = p[3]; S[i] = p[4]; }); this.cA.needsUpdate = this.cB.needsUpdate = true; }

  /** Du thuyền không gian dài 190 m lượn quanh thành phố. */
  liners() {
    const W = { color: 0xfafcff, metal: 0.25, rough: 0.3 }, GL = { color: 0x5ab0f0, metal: 0.7, rough: 0.08 }, gl = (c, k) => ({ color: c, glow: k, metal: 0, rough: 0.6 }); const parts = [
      { geo: loft([[-92, 3, 2, 9, 2.4], [-80, 15, -3, 15, 3], [-30, 20, -7, 17, 3], [30, 19, -7, 16, 3], [70, 12, -3, 12, 2.6], [96, 1, 4, 6, 2]], 28), ...W }, { geo: loft([[-62, 9, 14, 24, 4], [-50, 13, 14, 28, 4], [6, 12, 14, 27, 4], [34, 6, 13, 20, 3]], 20), ...W }, { geo: loft([[-50, 13.3, 19, 21.4, 6], [6, 12.3, 19, 21.4, 6], [26, 8, 18, 20, 4]], 20), ...GL }, { geo: loft([[-46, 13.4, 23.6, 25.6, 6], [2, 12.4, 23.6, 25.6, 6]], 20), ...GL },
      ...[-1, 1].flatMap((s) => [{ geo: loft([[-104, 3, -2, 5, 2], [-96, 5.4, -4, 7, 2], [-60, 6, -4, 7, 2], [-44, 2, -1, 4, 2]], 16), m: M4(s * 25, 0, 0), ...W }, { geo: B, m: M4(s * 20, 2, -72, 14, 1.4, 26), ...W }, { geo: new THREE.CylinderGeometry(4.2, 4.2, 1.4, 20), m: M4(s * 25, 1.5, -104.4, 1, 1, 1, Math.PI / 2), ...gl(0x6ad0ff, 3.4) }, { geo: B, m: M4(s * 19.9, 6, 0, 0.5, 1.3, 104), ...gl(0xe4f4ff, 1.8) }, { geo: B, m: M4(s * 19.7, 0.5, 4, 0.5, 0.7, 110), ...gl(0x35c8ff, 2.2) }, { geo: B, m: M4(s * 9, 34, -66, 0.8, 22, 16, -0.35, 0, s * -0.3), ...W }]),
      { geo: new THREE.CylinderGeometry(7, 7, 1.2, 24), m: M4(0, 16.4, 52), color: 0xd8e8f6, metal: 0.2, rough: 0.5 }, { geo: new THREE.TorusGeometry(6.4, 0.3, 6, 28), m: M4(0, 17.2, 52, 1, 1, 1, Math.PI / 2), ...gl(0x35c8ff, 2.4) }]; const g = mergeParts(parts), m = propMaterial('prop'); this.ships = [[900, 330, 0, 0.011, 0], [1250, 440, 2.3, -0.008, 120], [640, 600, 4.2, 0.012, -80]].map(([R, y, a, w, oz]) => { const o = new THREE.Mesh(g, m); o.layers.enable(1); this.scene.add(o); return { o, R, y, a, w, oz }; });
  }

  /** Làn bay hologram: hai mép sáng và mũi tên trôi theo chiều xe chạy. */
  lanes() {
    const P = [], U = [], I = []; let n = 0; const add = (ax, y, c, dir) => { const off = dir * (ax === 'x' ? 1 : -1) * 7.6, w = 5.6, L = HALF + 60; for (const [s, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = q * L, b = c + off + s * w; P.push(ax === 'x' ? a : b, y, ax === 'x' ? b : a); U.push(s, a * dir); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
    for (const ax of ['x', 'z']) AIR_LEVELS[ax].forEach((y, k) => { for (let q = k ? 3 : 1; q <= (k ? 12 : 15); q++) for (const d of [-1, 1]) add(ax, y - 4.6, roadPos(q), d); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vU; varying vec3 vV; void main(){ vU=uv; vV=position-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; varying vec3 vV; ${GLSL_COMMON} void main(){ float d=length(vV); float fw=fwidth(vU.x); float e=smoothstep(.045+fw,.0,abs(abs(vU.x)-.95))*min(1.,.09/max(fw,.001)); float q=vU.y+abs(vU.x)*7.-uTime*26.; float fy=fwidth(q)/46.; float t=fract(q/46.); float ch=smoothstep(.0,.03+fy,t)*smoothstep(.13+fy,.09,t)*step(abs(vU.x),.55)*(1.-smoothstep(.05,.2,fy)); float a=(e*.55+ch*.6)*smoothstep(300.,70.,d)*smoothstep(46.,14.,abs(vV.y))*smoothstep(3.,16.,abs(vV.y)+d*.12); if(a<.004) discard; vec3 c=mix(vec3(.86,.97,1.),vec3(.12,.72,1.),uNight); gl_FragColor=vec4(c*a*mix(.55,1.1,uNight),a*mix(.5,.0,uNight)); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1090; this.scene.add(o); this.laneMesh = o;
  }

  update(dt, cam) {
    const t = G.uTime.value; this.sortT -= dt; if (this.sortT < 0) { this.sortT = 0.7; this.sort(cam); }
    for (const s of this.ships) { const a = s.a + t * s.w; s.o.position.set(Math.cos(a) * s.R, s.y + Math.sin(t * 0.2 + s.a) * 4, Math.sin(a) * s.R + s.oz); s.o.rotation.y = -a + (s.w > 0 ? 0 : Math.PI); }
  }
}
