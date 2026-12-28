import * as THREE from 'three';
import { G, GLSL_COMMON } from '../gfx/globals.js';
import { mulberry, TAU } from '../core/util.js';
import { N, SIDE_Y, WATER_Y, cellCenter, cellType, roadPos } from './layout.js';

/** Dải cây ven đường: tâm dải cách tâm ô 44,8 m; mỗi cạnh có 4 bồn dài 14,4 m (phải khớp mặt đất trong groundMaterial). */
export const STRIP_D = 44.8, STRIP_C = [-28, -10, 10, 28], STRIP_L = 14.4;
const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// xác suất trồng cây, tỉ lệ cây hoa trắng, xác suất bảng hologram, số quán cà phê mỗi cạnh
const PLAN = { downtown: [0.95, 0.6, 0.5, 1], mid: [0.95, 0.35, 0.3, 1], garden: [1, 0.45, 0.15, 2], old: [0.85, 0.2, 0.2, 1], deco: [0.9, 0, 0.3, 2], industrial: [0.6, 0.1, 0.12, 0], lagoon: [0.9, 0.7, 0.15, 0], park: [0.9, 0.4, 0, 0], plaza: [1, 0.8, 0.6, 0], spire: [1, 0.8, 0.5, 0] };

// Chỗ chừa trống cho cửa hàng, người giao nhiệm vụ (bán kính nhỏ) và tiệm sơn cho xe chạy vào (bán kính lớn)
const C = cellCenter, KEEP = [[34, 822.5, 6], [-34, 822.5, 6], [130, 822.5, 6], [C(3), C(9) + 43.5, 6], [C(9) + 30, C(8) - 43.5, 6], [C(6) - 30, roadPos(8) - 17, 6], [C(3) - 20, C(11) - 43.6, 6], [C(8) - 26, C(7) + 30, 6], [180, -17, 9], [roadPos(6) + 19, C(13) + 30, 11], [C(10) + 30, roadPos(5) + 17, 11]];
const kept = (x, z, min = 0) => KEEP.some(([a, b, r]) => r > min && Math.hypot(x - a, z - b) < r);

/** Rải đồ vật vỉa hè lên thành phố đã xây xong; chỉ đặt ở chỗ không đụng nhà. */
export function planStreet(city) {
  const r = mulberry(3000), col = city.col, out = { planters: [], holos: [], cafes: [], jets: [], pools: [], tufts: [...city.tufts] };
  const free = (x, z, R) => { for (const o of col.near(x, z, R)) { if (o.y1 < 0.6 || o.y0 > 5) continue; if (o.t ? Math.hypot(x - o.x, z - o.z) < o.r + R : Math.abs(x - o.x) < o.hx + R && Math.abs(z - o.z) < o.hz + R) return false; } return true; };
  const pool = (x, z, s = 1) => { if (!free(x, z, 3.4 * s)) return; out.pools.push([x, SIDE_Y, z, s]); out.jets.push([x, SIDE_Y + 0.5, z, 4.6 * s]); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; out.jets.push([x + Math.cos(a) * 2 * s, SIDE_Y + 0.4, z + Math.sin(a) * 2 * s, 1.7 * s]); } col.cyl(x, z, 3.1 * s, 0, SIDE_Y + 0.62); city.trees = city.trees.filter((t) => t[1] > 1 || (t[0] - x) ** 2 + (t[2] - z) ** 2 > 30 * s); };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const type = cellType(i, j), P = PLAN[type]; if (!P) continue; const cx = cellCenter(i), cz = cellCenter(j);
    for (const [nx, nz] of SIDES) {
      const at = (c, d) => [cx + nx * d + nz * c, cz + nz * d + nx * c], ry = Math.atan2(nx, nz);
      for (const c of STRIP_C) {
        const [x, z] = at(c, STRIP_D); if (kept(x, z, 7)) continue; out.planters.push([x, SIDE_Y, z, ry]);
        if (type === 'deco' && nz === 1) continue; // cạnh này đã có hàng dừa
        if (r() < P[0]) city.trees.push([x + nz * r.range(-1.5, 1.5), SIDE_Y, z + nx * r.range(-1.5, 1.5), r.range(0.82, 1.08), type === 'deco' ? 0 : r() < P[1] ? 2 : 1]);
      }
      for (const c of [-19, 19]) if (r() < P[2]) { const [x, z] = at(c, STRIP_D); if (!kept(x, z)) out.holos.push([x, SIDE_Y, z, ry + Math.PI / 2, r.int(0, 3)]); }
      let n = P[3]; for (let k = 0; k < 7 && n; k++) { const [x, z] = at(r.range(-37, 37), 38.9); if (kept(x, z) || !free(x, z, 1.75) || out.cafes.some((q) => Math.hypot(q[0] - x, q[2] - z) < 6)) continue; out.cafes.push([x, SIDE_Y, z, ry + r.range(-0.3, 0.3)]); n--; }
    }
    if (type === 'plaza') for (const [a, b] of CORNERS) pool(cx + a * 35, cz + b * 35, 1.1);
    if (type === 'spire') for (const [a, b] of CORNERS) pool(cx + a * 35.5, cz + b * 35.5, 1.15);
    if (type === 'park') { pool(cx - 25, cz + 25, 1.3); pool(cx + 25, cz - 25, 1.3); for (let k = 0; k < 2100; k++) { const x = r.range(-40.5, 40.5), z = r.range(-40.5, 40.5); if (Math.hypot(x, z) < 12 || Math.hypot(x + 25, z - 25) < 4.4 || Math.hypot(x - 25, z + 25) < 4.4) continue; out.tufts.push([cx + x, SIDE_Y, cz + z, r() * TAU, r.range(0.7, 1.35)]); } }
    // Nhạc nước trên kênh
    if (type === 'lagoon') for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) { const x = cx + k * 13, z = cz + s * 31; if (free(x, z, 4)) out.jets.push([x, WATER_Y, z, k % 2 ? 8 : k ? 11 : 16]); }
  }
  return out;
}

const merge = (P, N3, U, C, W, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); return g; };
/** Thảm cỏ + hoa: các thẻ đứng xen kẽ; pos = [x, z, rộng, cao, góc, ô atlas 0..3]. */
export function floraGeo(pos) {
  const P = [], N3 = [], U = [], C = [], W = [], I = []; let n = 0;
  for (const [x, z, w, h, a, t] of pos) { const ca = Math.cos(a) * w / 2, sa = Math.sin(a) * w / 2; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + ca * i, j * h - 0.03, z + sa * i); N3.push(0, 1, 0); U.push((t + 0.01 + (i * 0.5 + 0.5) * 0.98) / 4, j); const b = 0.42 + 0.63 * j; C.push(b, b, b); W.push(j * 0.55); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
  return merge(P, N3, U, C, W, I);
}
export function planterFlora() { const r = mulberry(8), a = []; for (let k = 0; k < 34; k++) a.push([(k / 33 - 0.5) * (STRIP_L - 0.9), r.range(-0.34, 0.34), r.range(0.85, 1.25), r.range(0.55, 0.85), r.range(-0.9, 0.9), k % 3 === 0 ? 0 : 1 + (k % 3 === 1 ? r.int(0, 2) : 0)]); return floraGeo(a); }
export function tuftFlora() { const r = mulberry(9), a = []; for (let k = 0; k < 5; k++) a.push([r.range(-0.5, 0.5), r.range(-0.5, 0.5), r.range(0.7, 1.1), r.range(0.32, 0.55), k * 0.63, k === 4 ? 2 : 0]); return floraGeo(a); }
/** Atlas 4 ô: cỏ, hoa trắng, hoa xanh, hoa vàng. */
export function floraTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), r = mulberry(21);
  for (let t = 0; t < 4; t++) {
    g.save(); g.beginPath(); g.rect(t * 256, 0, 256, 256); g.clip(); g.translate(t * 256, 0);
    for (let k = 0; k < (t ? 46 : 74); k++) { const x = 14 + r() * 228, h = (t ? 0.35 + r() * 0.35 : 0.35 + r() * 0.62) * 240, b = (r() - 0.5) * 60; g.strokeStyle = `hsl(${92 + r() * 34},${44 + r() * 22}%,${28 + r() * 30}%)`; g.lineWidth = 4.5 + r() * 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 260); g.quadraticCurveTo(x + b * 0.2, 256 - h * 0.6, x + b, 256 - h); g.stroke(); }
    if (t) for (let k = 0; k < 24; k++) { const x = 24 + r() * 208, y = 28 + r() * 120, R = 9 + r() * 7, hue = [205, 212, 46][t - 1], sat = [40, 88, 95][t - 1], li = [95, 68, 66][t - 1]; for (let p = 0; p < 5; p++) { const a = p * TAU / 5 + r(); g.fillStyle = `hsl(${hue + r() * 10},${sat}%,${li - r() * 9}%)`; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.62, R * 0.42, a, 0, 7); g.fill(); } g.fillStyle = t === 3 ? '#fff4c8' : '#ffd766'; g.beginPath(); g.arc(x, y, R * 0.26, 0, 7); g.fill(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Bảng quảng cáo hologram đứng bên lề: lấy hình từ atlas biển hiệu, instanceColor.r = chỉ số áp-phích. */
export function holoPanelMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, map: { value: tex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vUv; varying vec3 vV; varying float vI,vS; uniform float uTime; void main(){ vUv=uv; vI=floor(instanceColor.r*4.+.1); vec4 o=instanceMatrix*vec4(0.,0.,0.,1.); vS=fract(o.x*.137+o.z*.071); vec4 w=instanceMatrix*vec4(position,1.); w.y+=sin(uTime*1.1+vS*6.28)*.06; vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vV; varying float vI,vS; ${GLSL_COMMON} void main(){
      float d=length(vV); vec2 u=gl_FrontFacing?vUv:vec2(1.-vUv.x,vUv.y); float k=floor(uTime*.12+vS*4.), f=fract(uTime*.12+vS*4.); float id=mod(vI+k,4.); float gl=step(.94,f)*(h21(vec2(floor(u.y*24.),floor(uTime*20.)))-.5)*.25;
      vec2 a=vec2((id+clamp(u.x+gl,.02,.98))/4.,u.y*.25); vec3 t=texture2D(map,a).rgb; t*=t;
      vec2 e=min(u,1.-u); float bd=smoothstep(.022,.008,min(e.x,e.y)), sc=.86+.14*sin(vUv.y*260.-uTime*5.)*smoothstep(60.,12.,d); float sw=smoothstep(.04,0.,abs(fract(u.y-uTime*.18+vS)-.5)-.005);
      vec3 c=t*sc*mix(.95,1.7,uNight)+vec3(.35,.85,1.)*(bd*mix(.8,2.,uNight)+sw*.10); float al=mix(.82,.90,uNight); gl_FragColor=vec4(applyAtmo(c,vV)*al,al); }`,
  });
}

/** Tia nước: cột phun + vòm rơi, chiều cao lấy từ tỉ lệ y của instance. */
export function jetGeo() {
  const P = [], U = [], I = []; let n = 0; const S = 12;
  const surf = (prof, k) => { const m = prof.length; for (let i = 0; i < m; i++) for (let s = 0; s <= S; s++) { const a = s / S * TAU; P.push(Math.cos(a) * prof[i][0], prof[i][1], Math.sin(a) * prof[i][0]); U.push(s / S + k, i / (m - 1)); } for (let i = 0; i < m - 1; i++) for (let s = 0; s < S; s++) { const a = n + i * (S + 1) + s; I.push(a, a + 1, a + S + 2, a, a + S + 2, a + S + 1); } n += m * (S + 1); };
  surf([[0.018, 0], [0.022, 0.4], [0.032, 0.75], [0.055, 0.98]], 0);
  surf(Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [0.02 + 0.24 * t, 1 - t * t]; }), 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
export function jetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vV; varying float vH; uniform float uTime; void main(){ vUv=uv; vec4 o=instanceMatrix*vec4(0.,0.,0.,1.); float H=length(instanceMatrix[1].xyz); vH=H; float b=H>5.?.72+.28*sin(uTime*.9+o.x*.09+o.z*.05):.94+.06*sin(uTime*2.+o.x); vec3 p=position; p.y*=b; vec4 w=instanceMatrix*vec4(p,1.); w.xz+=vec2(.05,.03)*sin(uTime*1.7+o.x)*p.y*p.y*H*.25; vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vV; varying float vH; ${GLSL_COMMON} void main(){
      float fall=step(1.5,vUv.x), v=vUv.y, u=fract(vUv.x); float d=length(vV); float sp=uTime*mix(-1.7,-.75,fall);
      float n=texture2D(uNoise,vec2(u*2.,v*.55+sp*.55)).b*.55+texture2D(uNoise,vec2(u*5.,v*1.4+sp*.9)).r*.55;
      float a=mix(.62+.3*n,smoothstep(.40,.72,n+.10*(1.-v))*(1.-v*.55)*.72,fall); vec3 wp=cameraPosition+vV; float s=citySun(wp,vec3(0.));
      vec3 V=normalize(vV); vec3 c=mix(uMidC*.7+uSunLit*.20*(.35+.65*s)+uSunLit*.5*s*pow(max(dot(V,uSunDir),0.),6.),vec3(.16,.55,1.)*(.5+1.1*(1.-v)),uNight); c*=.75+.5*n;
      gl_FragColor=vec4(applyAtmo(c,vV),a*smoothstep(.6,2.4,d)); }`,
  });
}
