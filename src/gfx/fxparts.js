import * as THREE from 'three';
import { G, GLSL_COMMON } from './globals.js';
import { rand } from '../core/util.js';

const dyn = (g, n, a, k) => { const b = new THREE.InstancedBufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
const flush = (b, n, k) => { b.clearUpdateRanges(); b.addUpdateRange(0, n * k); b.needsUpdate = true; };
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const quad = (pos, idx) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = 0; return g; };

/** Kiểu hạt: quầng sáng, lửa cuộn, khói có khối, loé nòng súng, vòng sóng, tàn lửa. */
export const P = { glow: 0, fire: 1, smoke: 2, star: 3, ring: 4, ember: 5 };
/** Hạt vẽ bằng tấm phẳng hướng máy quay: lửa đổi màu theo nhiệt độ, khói tự đổ bóng theo hướng nắng. */
export class Sprites {
  constructor(scene, max, order) {
    this.max = max; this.n = 0; const f = (k) => new Float32Array(max * k); this.P = f(3); this.V = f(3); this.C = f(4); this.K = f(4); this.D = Array.from({ length: max }, () => ({}));
    const g = (this.geo = quad([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], [0, 1, 2, 0, 2, 3])); this.A = [dyn(g, 'iP', this.P, 3), dyn(g, 'iC', this.C, 4), dyn(g, 'iK', this.K, 4)];
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...G }, ...PRE, vertexShader: `attribute vec3 iP; attribute vec4 iC, iK; varying vec4 vC, vK; varying vec2 vQ, vR, vL; varying vec3 vW; uniform vec3 uSunDir; void main(){ vC=iC; vK=iK; vQ=position.xy*2.; float k=floor(iK.z+.5), sd=iK.w, a=(k==3.||k==4.)?sd*6.283:sd*6.283+iK.y*(fract(sd*7.3)-.5)*1.7; float c=cos(a),s=sin(a); vR=vec2(c*vQ.x-s*vQ.y,s*vQ.x+c*vQ.y); vec4 m=viewMatrix*vec4(iP,1.); vec3 l=(viewMatrix*vec4(uSunDir,0.)).xyz; vL=vec2(c*l.x-s*l.y,s*l.x+c*l.y); m.xy+=position.xy*iK.x; float z=-m.z; vC.a*=1.; vW=iP-cameraPosition; vK.y=iK.y; float nr=smoothstep(.15,.9+iK.x*.18,z); vC*=nr; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec4 vC, vK; varying vec2 vQ, vR, vL; varying vec3 vW; ${GLSL_COMMON}
        vec3 heat(float h){ return h<0.?vec3(0.):mix(mix(vec3(.55,.035,.0),vec3(3.2,.62,.04),smoothstep(0.,.34,h)),mix(vec3(4.9,1.85,.26),vec3(7.2,4.7,1.9),smoothstep(.62,1.12,h)),smoothstep(.30,.66,h)); }
        float nz(vec2 p){ vec4 n=texture2D(uNoise,p); return (n.r+n.g*.55+n.b*.3)/1.85; }
        void main(){ float r=length(vQ), t=vK.y, sd=vK.w; if(r>1.) discard; int k=int(vK.z+.5);
          if(k==0){ float a=exp(-r*r*5.)*(1.-r); gl_FragColor=vec4(vC.rgb*a,vC.a*a); }
          else if(k==1){ vec2 u=vR*(.15+.05*t)+vec2(sd*3.7,sd*9.1)+vec2(0.,-t*.05); float f=nz(u)*.62+nz(u*2.7+.31)*.38; float d=1.-r+(f-.44)*2.0-.18; float a=smoothstep(0.,.30,d); float h=1.06-t*1.42+(f-.44)*3.1-r*.5; vec3 e=heat(h)*vC.rgb; float sh=clamp(.5+(f-nz(u+vL*.035))*5.,0.,1.); vec3 sm=mix(vec3(.018,.017,.02),vec3(.10,.09,.085)*(uSunLit*.22+.10),sh); float fd=1.-smoothstep(.62,1.,t); a*=fd*vC.a; gl_FragColor=vec4(applyAtmo(sm,vW)*a*(1.-clamp(h*2.,0.,1.))+e*a,a*mix(.92,.55,clamp(h,0.,1.))); }
          else if(k==2){ vec2 u=vR*(.13+.04*t)+vec2(sd*5.3,sd*2.9)+vec2(t*.02,-t*.03); float f=nz(u)*.68+nz(u*2.4+.17)*.32; float d=1.-r+(f-.44)*1.9-.14; float a=smoothstep(0.,.62,d); float g=nz(u+vL*.05)*.68+nz((u+vL*.05)*2.4+.17)*.32; float lit=clamp(.42+(f-g)*5.5+dot(vR,vL)*.34,0.,1.); vec3 c=vC.rgb*(mix(uFogA*.55+.10,uSunLit*.62+uFogA*.25,lit)); float gw=max(0.,1.-t*5.)*vK.x*.0; a*=vC.a; gl_FragColor=vec4(applyAtmo(c,vW)*a,a); }
          else if(k==3){ float an=atan(vQ.y,vQ.x)+sd*6.283; float pt=pow(abs(cos(an*2.5+sd*9.)),5.)*.72+pow(abs(cos(an*4.+sd*31.)),9.)*.45+.16; float a=smoothstep(pt,pt*.15,r)+exp(-r*r*16.)*1.6+exp(-abs(vQ.y)*26.)*exp(-abs(vQ.x)*3.4)*.8; a*=1.-r; gl_FragColor=vec4(mix(vC.rgb,vec3(dot(vC.rgb,vec3(.5))),smoothstep(.4,0.,r)*.75)*a,min(1.,a)*vC.a); }
          else if(k==4){ float f=nz(vR*.3+sd); float a=exp(-pow(abs((r-.90)/.022),2.))+exp(-pow(abs((r-.83)/.10),2.))*.22; a*=smoothstep(.30,.72,f+.12)*1.5; gl_FragColor=vec4(vC.rgb*a,a*vC.a); }
          else { float a=smoothstep(1.,.15,r); a*=a; gl_FragColor=vec4(vC.rgb*a*(.6+.4*sin(uTime*31.+sd*90.)),0.); }
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  /** o: {g: trọng lực, dr: cản, a: độ đục, in: thời gian hiện dần, buoy: lực nổi} */
  add(k, x, y, z, vx, vy, vz, r, g, b, life, s0, s1, o = NONE) { if (this.n >= this.max) return; const i = this.n++, a = i * 3; this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.V[a] = vx; this.V[a + 1] = vy; this.V[a + 2] = vz; const d = this.D[i]; d.k = k; d.life = d.max = life; d.s0 = s0; d.s1 = s1; d.g = o.g ?? 0; d.dr = o.dr ?? 1; d.r = r; d.gg = g; d.b = b; d.a = o.a ?? (k === P.fire ? 1 : 0); d.i = o.in ?? 0.07; d.sd = Math.random(); d.fl = o.floor ?? 0.04; }
  update(dt) {
    const { P: Q, V, C, K, D } = this; for (let i = 0; i < this.n; i++) {
      const d = D[i]; d.life -= dt; if (d.life <= 0) { const j = --this.n; if (j !== i) { for (let k = 0; k < 3; k++) { Q[i * 3 + k] = Q[j * 3 + k]; V[i * 3 + k] = V[j * 3 + k]; } D[i] = D[j]; D[j] = d; } i--; continue; }
      const q = Math.exp(-d.dr * dt), a = i * 3, b = i * 4; V[a] *= q; V[a + 1] = V[a + 1] * q - d.g * dt; V[a + 2] *= q; Q[a] += V[a] * dt; Q[a + 1] += V[a + 1] * dt; Q[a + 2] += V[a + 2] * dt; if (Q[a + 1] < d.fl && d.g > 0) { Q[a + 1] = d.fl; V[a + 1] *= -0.35; }
      const t = 1 - d.life / d.max; let e = Math.min(1, t / d.i); if (d.k === 0 || d.k === 5) e *= Math.min(1, (1 - t) * 1.6); else if (d.k === 2) e *= (1 - t) ** 1.15; else if (d.k > 2) e = (1 - t) ** 1.4; const gr = d.k === 0 || d.k === 5 ? t : 1 - (1 - t) ** 2.4;
      K[b] = d.s0 + (d.s1 - d.s0) * gr; K[b + 1] = t; K[b + 2] = d.k; K[b + 3] = d.sd; if (d.k === 1 || d.k === 2) { C[b] = d.r; C[b + 1] = d.gg; C[b + 2] = d.b; C[b + 3] = d.a * e; } else { C[b] = d.r * e; C[b + 1] = d.gg * e; C[b + 2] = d.b * e; C[b + 3] = d.a * e; }
    } this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { flush(this.A[0], this.n, 3); flush(this.A[1], this.n, 4); flush(this.A[2], this.n, 4); }
  }
}
const NONE = {};

/** Kiểu tia: đạn sáng, vệt tia lửa, vệt khí ion, đuôi lửa động cơ, chùm đèn. */
export const B = { bolt: 0, spark: 1, trail: 2, plume: 3, cone: 4, arc: 5, laser: 6 };
export class Beams {
  constructor(scene, max) {
    this.max = max; this.n = 0; const f = (k) => new Float32Array(max * k); this.a = f(3); this.b = f(3); this.c = f(4); this.w = f(4); const g = (this.geo = quad([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3])); this.A = [dyn(g, 'iA', this.a, 3), dyn(g, 'iB', this.b, 3), dyn(g, 'iC', this.c, 4), dyn(g, 'iW', this.w, 4)]; this.px = { value: 0.0012 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...G, uPx: this.px }, ...PRE, side: THREE.DoubleSide, vertexShader: `attribute vec3 iA,iB; attribute vec4 iC,iW; varying vec2 vQ; varying vec4 vC; varying vec3 vK; uniform float uPx; void main(){ vec3 d=iB-iA; float L=length(d); d/=max(L,1e-4); float y=position.y, w=mix(iW.x,iW.y,y); vec3 p=mix(iA,iB,y); bool cp=iW.z<1.5; if(cp) p+=d*(y*2.-1.)*w; float z=length(p-cameraPosition), m=z*uPx*1.5; float f=1.; if(w<m){ f=mix(1.,w/m,.7); w=m; } vec3 s=normalize(cross(d,cameraPosition-p)+vec3(1e-6)); p+=s*position.x*w; vQ=vec2(position.x,y); vC=iC; vC.rgb*=f; vC.a*=f*smoothstep(.0,.8,z); vC.rgb*=smoothstep(.0,.8,z); vK=vec3(iW.z,iW.w,L); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vC; varying vec3 vK; ${GLSL_COMMON} void main(){ float x=abs(vQ.x), v=vQ.y; int k=int(vK.x+.5); vec3 c=vC.rgb; float a=0.;
        if(k==0){ float hd=smoothstep(0.,.85,v); float co=smoothstep(.36,.10,x/(.25+.75*hd))*hd, ha=exp(-x*x*6.)*(1.-x)*hd; float pk=max(c.r,max(c.g,c.b)); c=c*ha*1.15+(c*.35+vec3(pk*.75))*co*1.5; a=clamp(co+ha*.55,0.,1.)*vC.a; }
        else if(k==1){ float ha=exp(-x*x*5.)*(1.-x); c*=ha*v*v; a=ha*v*vC.a; }
        else if(k==2){ float n=texture2D(uNoise,vec2(v*vK.z*.03+vK.y,x*.05+vK.y*3.-uTime*.02)).r; float ha=exp(-x*x*4.)*(1.-x)*smoothstep(.12,.55,n+.18); c*=ha; a=ha*vC.a; }
        else if(k==3){ float n=texture2D(uNoise,vec2(v*.5-uTime*2.4+vK.y,x*.12+vK.y)).r; float wd=(1.-v*.55); float q=x/max(wd,.05); float ha=exp(-q*q*4.)*pow(max(1.-v,0.),1.25); float dm=.62+.38*cos(v*26.-1.2)*(1.-v); float co=smoothstep(.42,.05,q)*pow(max(1.-v,0.),2.2); float pk=max(c.r,max(c.g,c.b)); c=(c*ha*1.5+(c*.4+vec3(pk*.8))*co*dm*1.7)*(.72+.56*n); a=clamp(ha*.35+co*.5,0.,1.)*vC.a; }
        else if(k==4){ float ha=(1.-x*x)*pow(max(1.-v,0.),1.6)*smoothstep(0.,.04,v); float n=texture2D(uNoise,vec2(v*.4+uTime*.02,x*.1)).r; c*=ha*(.6+.6*n); a=0.; }
        else if(k==6){ float n=texture2D(uNoise,vec2(v*vK.z*.017-uTime*2.6,vQ.x*.16+vK.y)).r, n2=texture2D(uNoise,vec2(v*vK.z*.05-uTime*5.2,vQ.x*.35)).g; float ha=exp(-x*x*3.6)*(1.-x); float co=smoothstep(.36,.04,x/(.45+.95*n2)); float pk=max(c.r,max(c.g,c.b)); c=c*ha*(.25+1.9*n)+vec3(1.,.74,.40)*pk*co*.95; a=clamp(co+ha*.45,0.,1.)*vC.a; }
        else { float ha=exp(-x*x*9.); float pk=max(c.r,max(c.g,c.b)); c=c*ha+vec3(pk)*smoothstep(.3,.0,x); a=ha*vC.a; }
        gl_FragColor=vec4(c,a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  put(k, ax, ay, az, bx, by, bz, w0, w1, r, g, b, a = 0, sd = 0) { if (this.n >= this.max) return; const i = this.n++, q = i * 3, p = i * 4; this.a[q] = ax; this.a[q + 1] = ay; this.a[q + 2] = az; this.b[q] = bx; this.b[q + 1] = by; this.b[q + 2] = bz; this.c[p] = r; this.c[p + 1] = g; this.c[p + 2] = b; this.c[p + 3] = a; this.w[p] = w0; this.w[p + 1] = w1; this.w[p + 2] = k; this.w[p + 3] = sd; }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { flush(this.A[0], this.n, 3); flush(this.A[1], this.n, 3); flush(this.A[2], this.n, 4); flush(this.A[3], this.n, 4); } this.n = 0; }
}

/** Vết để lại trên tường và mặt đường: lỗ đạn nóng đỏ nguội dần, vệt cháy sém, vòng sóng quét trên mặt đất. */
export class Decals {
  constructor(scene, max = 120) {
    this.max = max; this.L = []; const f = (k) => new Float32Array(max * k); this.p = f(3); this.nn = f(3); this.k = f(4); this.c = f(4); const g = (this.geo = quad([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3])); this.A = [dyn(g, 'iP', this.p, 3), dyn(g, 'iN', this.nn, 3), dyn(g, 'iK', this.k, 4), dyn(g, 'iC', this.c, 4)];
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...G }, ...PRE, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: `attribute vec3 iP,iN; attribute vec4 iK,iC; varying vec2 vQ; varying vec4 vK,vC; varying vec3 vW; void main(){ vec3 n=normalize(iN), u=abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.); vec3 t=normalize(cross(u,n)), b=cross(n,t); float a=iK.w*6.283,c=cos(a),s=sin(a); vec2 q=vec2(c*position.x-s*position.y,s*position.x+c*position.y); vec3 p=iP+n*.025+(t*q.x+b*q.y)*iK.x; vQ=position.xy; vK=iK; vC=iC; vW=p-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vK,vC; varying vec3 vW; ${GLSL_COMMON} void main(){ float r=length(vQ), age=vK.y, sd=vK.w; if(r>1.) discard; int k=int(vK.z+.5); float an=atan(vQ.y,vQ.x); float n=texture2D(uNoise,vQ*.22+sd*vec2(3.1,7.7)).r, n2=texture2D(uNoise,vec2(an*.48+sd*5.,r*.06+sd)).g; vec3 c; float a;
        if(k==0){ float so=smoothstep(1.,.12,r+(n-.45)*1.1)*.72; float cr=smoothstep(.26,.16,r); float rim=exp(-pow(abs((r-.25)/.06),2.)); c=mix(vec3(.015),vec3(.0),cr)*so+vC.rgb*(exp(-r*r*14.)*exp(-age*2.6)*2.2+rim*exp(-age*1.7)*.8); a=clamp(so+cr*.6,0.,.95); }
        else if(k==1){ float ed=r+(n-.45)*.7+(n2-.45)*.55*smoothstep(.2,.8,r); float so=smoothstep(1.,.18,ed)*.86; float ck=smoothstep(.07,.0,abs(n-.46))*smoothstep(.8,.1,r); c=vec3(.012,.011,.012)*so+vec3(4.6,1.1,.12)*ck*exp(-age*.62)*(.7+.3*sin(uTime*9.+n*40.))*1.4; a=so; }
        else { float w=exp(-pow(abs((r-.90)/.05),2.))+exp(-pow(abs((r-.76)/.16),2.))*.35; w*=.5+n; c=vC.rgb*w; a=w*vC.a; }
        gl_FragColor=vec4(applyAtmo(c/max(a,1e-3),vW)*a*vC.a+0.*c,a*vC.a); if(k==2) gl_FragColor=vec4(c*vC.a,a*.35); if(k==0||k==1){ gl_FragColor.rgb=c*vC.a; } }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
  }
  add(k, p, nx, ny, nz, size, life, c = [5, 2, 0.6], grow = 0) { if (this.L.length >= this.max) { const i = this.L.findIndex((q) => q.k === 0); this.L.splice(i < 0 ? 0 : i, 1); } this.L.push({ k, x: p.x, y: p.y, z: p.z, nx, ny, nz, s: size, t: 0, life, c, sd: Math.random(), grow }); }
  update(dt) { let n = 0; for (let i = this.L.length - 1; i >= 0; i--) { const d = this.L[i]; d.t += dt; if (d.t > d.life) this.L.splice(i, 1); } for (const d of this.L) { const u = d.t / d.life, q = n * 3, p = n * 4; this.p[q] = d.x; this.p[q + 1] = d.y; this.p[q + 2] = d.z; this.nn[q] = d.nx; this.nn[q + 1] = d.ny; this.nn[q + 2] = d.nz; this.k[p] = d.grow ? d.s + (d.grow - d.s) * (1 - (1 - u) ** 2.6) : d.s; this.k[p + 1] = d.t; this.k[p + 2] = d.k; this.k[p + 3] = d.sd; this.c[p] = d.c[0]; this.c[p + 1] = d.c[1]; this.c[p + 2] = d.c[2]; this.c[p + 3] = d.k === 2 ? (1 - u) ** 1.6 : 1 - Math.max(0, (u - 0.75) * 4); n++; } this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { flush(this.A[0], n, 3); flush(this.A[1], n, 3); flush(this.A[2], n, 4); flush(this.A[3], n, 4); } }
}

/** Mảnh vỡ thật: văng, xoay, nảy trên mặt đất, kéo theo lửa và khói. */
export class Debris {
  constructor(scene, geos, mat, cap = 60) { this.L = []; this.cap = cap; this.M = geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = true; m.layers.enable(1); scene.add(m); return m; }); }
  add(kind, p, v, s, floor, color, hot = 0, life = 5) { if (this.L.filter((d) => d.kind === kind).length >= this.cap) return; this.L.push({ kind, x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, s, floor, c: color, hot, t: 0, life, ax: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), w: rand(5, 16), a: rand(0, 6), em: 0 }); }
  update(dt, fx) {
    const n = this.M.map(() => 0); for (let i = this.L.length - 1; i >= 0; i--) { const d = this.L[i]; d.t += dt; if (d.t > d.life) { this.L.splice(i, 1); continue; } d.vy -= 17 * dt; const dr = Math.exp(-0.25 * dt); d.vx *= dr; d.vz *= dr; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.a += d.w * dt; if (d.y < d.floor + d.s * 0.3 && d.vy < 0) { d.y = d.floor + d.s * 0.3; if (d.vy < -5) fx.streaks(d, 3, [6, 3, 0.8], 5, 0, 1, 0); d.vy *= -0.36; d.vx *= 0.62; d.vz *= 0.62; d.w *= 0.5; if (Math.abs(d.vy) < 0.8) { d.vy = 0; d.w = 0; } }
      if (d.hot > 0) { d.hot -= dt; d.em += dt * 46; while (d.em > 1) { d.em--; const k = d.s; fx.fi.add(P.fire, d.x, d.y, d.z, d.vx * 0.12 + rand(-0.6, 0.6), d.vy * 0.12 + rand(0, 1), d.vz * 0.12 + rand(-0.6, 0.6), 1, 1, 1, rand(0.28, 0.6), k * 1.5, k * 2.6, FI); if (Math.random() < 0.45) fx.sm.add(P.smoke, d.x, d.y, d.z, rand(-0.5, 0.5), rand(0.4, 1.6), rand(-0.5, 0.5), 0.16, 0.15, 0.16, rand(1, 2.1), k * 1.4, k * 4.4, SO); } }
      const m = this.M[d.kind], k = n[d.kind]++; const fade = Math.min(1, (d.life - d.t) * 2); _q.setFromAxisAngle(d.ax, d.a); _m.compose(_v.set(d.x, d.y, d.z), _q, _s.setScalar(d.s * fade)); m.setMatrixAt(k, _m); m.instanceColor.setXYZ(k, d.c[0], d.c[1], d.c[2]); }
    this.M.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; if (n[i]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
  }
}
const FI = { dr: 2, a: 0.95 }, SO = { dr: 1.4, a: 0.55 }, _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
