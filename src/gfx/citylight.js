import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './globals.js';

/** Miền phủ của bản đồ (mét), phải khớp CITY_SPAN trong globals.js. */
const SPAN = 2200, N = 1024, M = 768, STRIPS = 12;

/**
 * Ánh sáng quy mô thành phố từ một bản đồ độ cao duy nhất:
 *  - uCity: độ cao mái nhà (có mipmap) → che khuất bầu trời trong hẻm phố, dò phản chiếu cho kính.
 *  - uSunMap: tại mỗi điểm, dưới độ cao nào thì nằm trong bóng → bóng nắng cho cả thành phố chỉ với một lần đọc.
 */
export class CityLight {
  constructor(renderer, col) {
    this.r = renderer; const H = new Float32Array(N * N), k = N / SPAN, T = (v) => (v + SPAN / 2) * k;
    // Xếp khối từ dưới lên; khối lơ lửng (cầu, vành đai, đĩa vườn) không được coi là cột đặc tới đất
    for (const o of [...col.list].sort((a, b) => a.y0 - b.y0)) {
      const rx = o.t ? o.r : o.hx, rz = o.t ? o.r : o.hz; if (o.y1 < 3 || Math.min(rx, rz) < 1.5) continue;
      const x0 = Math.max(0, Math.floor(T(o.x - rx))), x1 = Math.min(N - 1, Math.ceil(T(o.x + rx))), z0 = Math.max(0, Math.floor(T(o.z - rz))), z1 = Math.min(N - 1, Math.ceil(T(o.z + rz)));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = (i + 0.5) / k - SPAN / 2 - o.x, z = (j + 0.5) / k - SPAN / 2 - o.z; if (o.t ? x * x + z * z > o.r * o.r : Math.abs(x) > o.hx || Math.abs(z) > o.hz) continue; const q = j * N + i; if (o.y0 > 3 && H[q] < o.y0 - 8) continue; if (o.y1 > H[q]) H[q] = o.y1; }
    }
    const half = new Uint16Array(N * N); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
    const t = (this.tex = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; G.uCity.value = t;
    const mk = () => new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.a = mk(); this.b = mk(); this.k = 0; this.dir = new THREE.Vector3(0, -1, 0);
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { h: { value: t }, L: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 vUv; uniform sampler2D h; uniform vec3 L; void main(){ float l=max(length(L.xz),1e-3); vec2 d=L.xz/l/${SPAN}.; float tn=L.y/l, s=0., t=3.; for(int i=0;i<104;i++){ float st=i<56?3.4:min(3.4+float(i-55)*.62,26.); vec2 u=vUv+d*t; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; s=max(s,textureLod(h,u,i<56?0.:log2(st*.4)).r-t*tn); t+=st; if(t*tn>900.) break; } gl_FragColor=vec4(s,0.,0.,1.); }` }));
    this.update(true);
  }
  /** Mỗi khung hình chỉ vẽ 1/12 bản đồ bóng rồi mới tráo, nên nắng trôi mượt mà không hề khựng. */
  update(force) {
    const r = this.r, L = this.quad.material.uniforms.L.value, old = r.getRenderTarget(), ac = r.autoClear; if (force) this.k = 0; if (this.k === 0) { if (!force && L.distanceToSquared(G.uSunDir.value) < 1e-7) return; L.copy(G.uSunDir.value); } const jump = this.dir.distanceToSquared(L) > 0.002;
    r.autoClear = false; const n = force || jump ? STRIPS : 1; if (n > 1) this.k = 0; this.b.scissorTest = true;
    for (let i = 0; i < n; i++) { const y = Math.floor((this.k * M) / STRIPS), y1 = Math.floor(((this.k + 1) * M) / STRIPS); this.b.scissor.set(0, y, M, y1 - y); r.setRenderTarget(this.b); this.quad.render(r); this.k++; }
    if (this.k >= STRIPS) { this.k = 0; this.dir.copy(L); [this.a, this.b] = [this.b, this.a]; G.uSunMap.value = this.a.texture; } r.setRenderTarget(old); r.autoClear = ac;
  }
}
