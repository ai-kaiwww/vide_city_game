import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './globals.js';
import { clamp } from '../core/util.js';

const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const mat = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + frag, uniforms, defines, depthTest: false, depthWrite: false, fog: false });

/** Các mức đồ họa. `ultra` dành cho máy khoẻ; `auto` tự chọn & tự co giãn độ phân giải. */
export const QUALITY = {
  low: { name: 'Thấp', pr: 0.8, msaa: 0, shadow: 1024, refl: 0, ao: false, rays: false, lights: 2, detail: 0, peds: 10, cars: 34, air: 260, bloom: 5 },
  medium: { name: 'Vừa', pr: 1, msaa: 0, shadow: 1536, refl: 0.35, ao: false, rays: true, lights: 3, detail: 1, peds: 16, cars: 48, air: 420, bloom: 6 },
  high: { name: 'Cao', pr: 1.25, msaa: 2, shadow: 2048, refl: 0.42, ao: true, rays: true, lights: 5, detail: 1, peds: 30, cars: 64, air: 620, bloom: 6 },
  ultra: { name: 'Siêu đẹp', pr: 2, msaa: 4, shadow: 4096, refl: 0.6, ao: true, rays: true, lights: 6, detail: 1, peds: 40, cars: 80, air: 800, bloom: 6 },
};

export class Pipeline {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.quad = new FullScreenQuad();
    this.scale = 1; this.fx = { boost: 0, hurt: 0, exposure: 1, fade: 0, gray: 0, glitch: 0 };
    this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.layers.set(1);
    this.reflSkip = 0; this.w = this.h = 1;

    this.mPre = mat(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 s=vec3(0.); float w=0.;
      for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){ vec3 c=min(texture2D(t,vUv+vec2(i,j)*px).rgb,vec3(40.)); float k=1./(1.+max(c.r,max(c.g,c.b))); s+=c*k; w+=k; }
      s/=w; float b=max(s.r,max(s.g,s.b)); float q=clamp(b-th,0.,.6); q=q*q/2.4; s*=max(q,b-th-.3)/max(b,1e-4); gl_FragColor=vec4(max(s,0.),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0.72 } });
    this.mDown = mat(`uniform sampler2D t; uniform vec2 px; vec3 S(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;} void main(){
      vec3 c=S(0.,0.)*.125+(S(-2.,-2.)+S(2.,-2.)+S(-2.,2.)+S(2.,2.))*.03125+(S(-2.,0.)+S(2.,0.)+S(0.,2.)+S(0.,-2.))*.0625+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mUp = mat(`uniform sampler2D t; uniform vec2 px; uniform float k; vec3 S(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;} void main(){
      vec3 c=S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*2.+S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.); gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;

    this.mAO = mat(`uniform sampler2D tD; uniform vec2 px; uniform mat4 pi; uniform float near, far, asp, fov;
      float lin(float d){ return near*far/(far-d*(far-near)); }
      vec3 P(vec2 u){ float z=lin(texture2D(tD,u).r); return vec3((u*2.-1.)*vec2(asp,1.)*fov*z,-z); }
      void main(){ float d0=texture2D(tD,vUv).r; if(d0>.99999){gl_FragColor=vec4(1.,1.,0.,1.);return;}
        vec3 p=P(vUv); if(-p.z>260.){gl_FragColor=vec4(1.,-p.z/far,0.,1.);return;}
        vec3 r1=P(vUv+vec2(px.x,0.))-p, r2=p-P(vUv-vec2(px.x,0.)), u1=P(vUv+vec2(0.,px.y))-p, u2=p-P(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2, abs(u1.z)<abs(u2.z)?u1:u2));
        float R=clamp(-p.z*.05,.5,3.2); float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; float occ=0.;
        for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.; float an=a+float(i)*2.4; vec2 o=vec2(cos(an),sin(an))*sqrt(f)*R/(-p.z)/fov*vec2(1./asp,1.)*.5;
          vec3 v=P(vUv+o)-p; float l=dot(v,v); float c=max(dot(v,n)-.015*-p.z*.12,0.)/sqrt(l+1e-4); occ+=c*smoothstep(R*R*1.6,0.,l); }
        gl_FragColor=vec4(clamp(1.-occ/10.*2.1,0.,1.),-p.z/far,0.,1.); }`,
      { tD: { value: null }, px: { value: new THREE.Vector2() }, pi: { value: new THREE.Matrix4() }, near: { value: 0.1 }, far: { value: 1000 }, asp: { value: 1 }, fov: { value: 1 } });
    this.mBlur = mat(`uniform sampler2D t; uniform vec2 dir; void main(){ vec2 c=texture2D(t,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0)continue; vec2 q=texture2D(t,vUv+dir*float(i)).rg; float k=exp(-abs(q.g-c.g)/(c.g*.03+1e-5))*(1.-abs(float(i))*.22); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.mRays = mat(`uniform sampler2D t,tD; uniform vec2 sp; uniform float k; void main(){ vec2 d=(sp-vUv)/26.; vec2 u=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5); float w=1.; vec3 s=vec3(0.);
      for(int i=0;i<26;i++){ float sky=step(.99995,texture2D(tD,clamp(u,.001,.999)).r); s+=min(texture2D(t,u).rgb,vec3(3.))*sky*w; w*=.955; u+=d; } gl_FragColor=vec4(s/26.*k,1.); }`,
      { t: { value: null }, tD: { value: null }, sp: { value: new THREE.Vector2() }, k: { value: 0 } });

    this.mFinal = mat(/* glsl */ `
      uniform sampler2D t,tB,tAO,tR; uniform float uTime,exposure,boost,hurt,fade,gray,aoOn,glitch,flare; uniform vec2 res,sun; uniform vec3 sunCol; uniform vec4 wv[3];
      vec3 aces(vec3 v){ const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        v=A*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081); return clamp(B*v,0.,1.); }
      vec3 S(vec2 u){ return texture2D(t,u).rgb*(aoOn>.5?mix(1.,texture2D(tAO,u).r,.85):1.); }
      void main(){
        vec2 u=vUv, c=u-.5; float r2=dot(c,c);
        if(glitch>.001){ float l=floor(u.y*40.); float n=fract(sin(l*91.7+floor(uTime*24.)*13.1)*4758.5); u.x+=(n-.5)*.06*glitch*step(.7,n); }
        for(int i=0;i<3;i++){ vec4 w=wv[i]; if(w.w<=0.) continue; vec2 d=(u-w.xy)*vec2(res.x/res.y,1.); float l=length(d)+1e-4, k=(l-w.z)/(w.z*.16+.012); u-=d/l*exp(-k*k)*k*w.w*vec2(res.y/res.x,1.); }
        vec3 col; float ca=(.0011+boost*.006+hurt*.004+glitch*.01)*r2*4.;
        if(boost>.02){ vec3 s=vec3(0.); for(int i=0;i<8;i++){ float f=float(i)/8.; vec2 q=.5+(u-.5)*(1.-f*boost*.075*smoothstep(.02,.3,r2)); s+=vec3(S(q+c*ca).r,S(q).g,S(q-c*ca).b);} col=s/8.; }
        else col=vec3(S(u+c*ca).r,S(u).g,S(u-c*ca).b);
        vec3 b=texture2D(tB,u).rgb; col+=b*.34; col+=texture2D(tR,u).rgb;
        // Loé ống kính anamorphic theo mặt trời
        if(flare>.001){ vec2 a=vec2(res.x/res.y,1.); vec2 d=(u-sun)*a; vec3 f=vec3(0.);
          f+=sunCol*exp(-abs(d.y)*90.)*exp(-abs(d.x)*1.9)*.32;
          for(int i=1;i<5;i++){ float k=float(i)*.42-.2; vec2 g=(u-mix(sun,vec2(.5),k*1.6))*a; float R=.03+.03*float(i); f+=mix(vec3(.6,.8,1.),vec3(.3,.8,1.),float(i)/4.)*smoothstep(R,R*.8,length(g))*.035; }
          col+=f*flare; }
        col*=exposure*1.06;
        col=aces(col);
        // Grading: bóng ngả xanh, vùng sáng giữ trắng tinh
        float l=dot(col,vec3(.2126,.7152,.0722));
        col=mix(vec3(l),col,1.2-gray*1.1);
        col+=mix(vec3(-.006,.001,.014),vec3(-.004,.002,.008),smoothstep(0.,.75,l))*(1.-gray);
        col=mix(col,col*col*(3.-2.*col),.42);
        col*=1.-smoothstep(.16,.66,r2)*.26;
        col=mix(col,vec3(.85,.03,.12)*(.3+l),hurt*smoothstep(.06,.42,r2));
        col*=1.-fade;
        col=pow(max(col,0.),vec3(1./2.2));
        col+=(fract(sin(dot(gl_FragCoord.xy+uTime*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
        gl_FragColor=vec4(col,dot(col,vec3(.299,.587,.114)));
      }`, { t: { value: null }, tB: { value: null }, tAO: { value: null }, tR: { value: null }, uTime: G.uTime, exposure: { value: 1 }, boost: { value: 0 }, hurt: { value: 0 }, fade: { value: 0 }, gray: { value: 0 }, glitch: { value: 0 }, aoOn: { value: 0 }, flare: { value: 0 }, res: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector2() }, sunCol: { value: new THREE.Color() }, wv: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } });
    this.mFXAA = mat(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 M=texture2D(t,vUv);
      float nw=texture2D(t,vUv+vec2(-1.,-1.)*px).a,ne=texture2D(t,vUv+vec2(1.,-1.)*px).a,sw=texture2D(t,vUv+vec2(-1.,1.)*px).a,se=texture2D(t,vUv+px).a;
      float mn=min(M.a,min(min(nw,ne),min(sw,se))),mx=max(M.a,max(max(nw,ne),max(sw,se))); if(mx-mn<max(.03,mx*.09)){gl_FragColor=vec4(M.rgb,1.);return;}
      vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); float m=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*m,-8.,8.)*px;
      vec3 a=.5*(texture2D(t,vUv+d*(1./3.-.5)).rgb+texture2D(t,vUv+d*(2./3.-.5)).rgb); vec4 e=texture2D(t,vUv-d*.5),f=texture2D(t,vUv+d*.5); vec3 b=a*.5+.25*(e.rgb+f.rgb);
      float lb=dot(b,vec3(.299,.587,.114)); gl_FragColor=vec4((lb<mn||lb>mx)?a:b,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }

  setQuality(q) { this.q = q; this.scale = 1; this.resize(); }

  resize() {
    const q = this.q, W = innerWidth, H = innerHeight;
    const pr = Math.min(q.pr, devicePixelRatio || 1, 2) * this.scale * (q.pr < 1 ? 1 : 1);
    const w = Math.max(320, Math.round(W * Math.max(pr, 0.5))), h = Math.max(180, Math.round(H * Math.max(pr, 0.5)));
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.r.domElement.style.width = '100%'; this.r.domElement.style.height = '100%';
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
    if (w === this.w && h === this.h && this.builtFor === q) return;
    this.w = w; this.h = h; this.builtFor = q; this.dispose();
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { ...hf, depthBuffer: true, depthTexture: depth, samples: q.msaa });
    this.mips = []; let mw = w, mh = h;
    for (let i = 0; i < q.bloom; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(new THREE.WebGLRenderTarget(mw, mh, hf)); }
    if (q.ao) this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...hf, format: THREE.RGFormat }));
    if (q.rays) this.rays = new THREE.WebGLRenderTarget(w >> 2, h >> 2, hf);
    if (q.refl) this.refl = new THREE.WebGLRenderTarget(Math.round(w * q.refl), Math.round(h * q.refl), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    G.uRefl.value = this.refl ? this.refl.texture : this.black; G.uReflOn.value = this.refl ? 1 : 0;
  }
  dispose() {
    for (const t of [this.rtScene, this.rays, this.refl, this.ldr, ...(this.mips || []), ...(this.ao || [])]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.ao = this.rays = this.refl = null;
  }

  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.quad.render(this.r); }

  /** Phản chiếu phẳng tại y=0 cho mặt đường ướt và mặt biển. */
  renderReflection() {
    const c = this.camera, v = this.reflCam;
    const p = c.position; if (p.y > 420) { G.uReflOn.value = 0; return; }
    G.uReflOn.value = 1;
    _d.set(0, 0, -1).applyQuaternion(c.quaternion); _t.copy(p).add(_d);
    v.position.set(p.x, -p.y, p.z); v.up.set(0, 1, 0).applyQuaternion(c.quaternion); v.up.y *= -1;
    _t.y *= -1; v.lookAt(_t); v.near = c.near; v.far = 2600; v.fov = c.fov; v.aspect = c.aspect; v.updateProjectionMatrix(); v.updateMatrixWorld();
    G.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // cắt xiên mặt phẳng y=0
    _pl.setFromNormalAndCoplanarPoint(_n.set(0, 1, 0), _o.set(0, 0.02, 0)).applyMatrix4(v.matrixWorldInverse);
    _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    const e = v.projectionMatrix.elements;
    _q.set((Math.sign(_cp.x) + e[8]) / e[0], (Math.sign(_cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _cp.multiplyScalar(2 / _cp.dot(_q)); e[2] = _cp.x; e[6] = _cp.y; e[10] = _cp.z + 1; e[14] = _cp.w;
    const sm = this.r.shadowMap; const au = sm.autoUpdate; sm.autoUpdate = false;
    const tex = G.uRefl.value, dt = G.uDetail.value; G.uRefl.value = this.black; G.uDetail.value = 0; G.uLite.value = 1;
    this.r.setRenderTarget(this.refl); this.r.clear(); this.r.render(this.scene, v);
    G.uRefl.value = tex; G.uDetail.value = dt; G.uLite.value = 0; sm.autoUpdate = au;
  }

  render() {
    const { r, scene, camera, q, fx } = this;
    camera.updateMatrixWorld();
    G.uDetail.value = q.detail;
    // Bay cao thì gương và bóng đổ thay phiên nhau, mỗi thứ vẽ lại cách một khung hình: mắt không nhận ra mà nhẹ hẳn
    const odd = (this.tick = (this.tick || 0) + 1) & 1, alt = camera.position.y, jump = this.lastP.distanceToSquared(camera.position) > 900; this.lastP.copy(camera.position);
    if (this.refl && (alt < 12 || odd || jump)) this.renderReflection();
    r.shadowMap.autoUpdate = alt < 60 || !odd || jump;
    r.setRenderTarget(this.rtScene); r.clear(); r.render(scene, camera);
    const tex = this.rtScene.texture, dep = this.rtScene.depthTexture;

    this.mPre.uniforms.th.value = 1.5 - 0.76 * G.uNight.value; this.mPre.uniforms.t.value = tex; this.mPre.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mPre, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) { const s = this.mips[i - 1]; this.mDown.uniforms.t.value = s.texture; this.mDown.uniforms.px.value.set(1 / s.width, 1 / s.height); this.pass(this.mDown, this.mips[i]); }
    const ac = r.autoClear; r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.mUp.uniforms.t.value = s.texture; this.mUp.uniforms.px.value.set(1 / s.width, 1 / s.height); this.mUp.uniforms.k.value = 0.92; this.pass(this.mUp, this.mips[i - 1]); }
    r.autoClear = ac;

    const F = this.mFinal.uniforms;
    if (this.ao) {
      const u = this.mAO.uniforms, [a, b] = this.ao; u.tD.value = dep; u.px.value.set(1 / a.width, 1 / a.height); u.near.value = camera.near; u.far.value = camera.far; u.asp.value = camera.aspect; u.fov.value = Math.tan(camera.fov * Math.PI / 360);
      this.pass(this.mAO, a); const B = this.mBlur.uniforms;
      B.t.value = a.texture; B.dir.value.set(1 / a.width, 0); this.pass(this.mBlur, b);
      B.t.value = b.texture; B.dir.value.set(0, 1 / a.height); this.pass(this.mBlur, a);
      F.tAO.value = a.texture;
    }
    F.aoOn.value = this.ao ? 1 : 0;
    // Vị trí mặt trời trên màn hình
    _t.copy(camera.position).addScaledVector(G.uSunDir.value, 1000).project(camera);
    _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const facing = clamp(_d.dot(G.uSunDir.value) * 1.6 - 0.15), dayK = 1 - G.uNight.value * 0.85;
    const sx = _t.x * 0.5 + 0.5, sy = _t.y * 0.5 + 0.5;
    if (this.rays && facing > 0) {
      const u = this.mRays.uniforms; u.t.value = tex; u.tD.value = dep; u.sp.value.set(sx, sy); u.k.value = facing * 0.55 * dayK; this.pass(this.mRays, this.rays); F.tR.value = this.rays.texture;
    } else F.tR.value = this.black;
    // sóng xung kích của các vụ nổ gần: bẻ cong hình ảnh theo vòng lan
    for (let i = 0; i < 3; i++) { const w = this.warp?.[i], v = F.wv.value[i]; v.w = 0; if (!w) continue; _t.copy(w.p).applyMatrix4(camera.matrixWorldInverse); const z = -_t.z; if (z < 1) continue; _t.copy(w.p).project(camera); const e = w.t / w.life; v.set(_t.x * 0.5 + 0.5, _t.y * 0.5 + 0.5, w.R * (1 - (1 - e) ** 2.2) / (z * 2 * Math.tan(camera.fov * Math.PI / 360)), Math.min(0.05, 0.034 * w.k * Math.min(1.5, w.R * 2 / z)) * (1 - e) ** 1.5); }
    F.t.value = tex; F.tB.value = this.mips[0].texture; F.exposure.value = fx.exposure; F.boost.value = fx.boost; F.hurt.value = fx.hurt; F.fade.value = fx.fade; F.gray.value = fx.gray; F.glitch.value = fx.glitch;
    F.res.value.set(this.w, this.h); F.sun.value.set(sx, sy); F.sunCol.value.copy(G.uFogB.value); F.flare.value = this.flareVis * facing * dayK * (Math.abs(_t.x) < 1.1 && Math.abs(_t.y) < 1.1 ? 1 : 0);
    this.pass(this.mFinal, this.ldr);
    this.mFXAA.uniforms.t.value = this.ldr.texture; this.mFXAA.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mFXAA, null);
  }
  flareVis = 0; lastP = new THREE.Vector3(1e6, 0, 0);
}
const _d = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(), _pl = new THREE.Plane(), _cp = new THREE.Vector4(), _q = new THREE.Vector4();
