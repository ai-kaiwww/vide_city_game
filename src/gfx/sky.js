import * as THREE from 'three';
import { G, GLSL_COMMON } from './globals.js';
import { lerp, clamp } from '../core/util.js';

// Bảng màu theo giờ: trời xanh trong, chân trời trắng sữa; đêm xanh biển sâu với ánh băng.
const KEYS = [
  { h: 0, zen: 0x020a20, mid: 0x0a2350, hor: 0x1f5088, glow: 0x3a76b4, sun: 0xc8dcff, sunI: 1.0, hs: 0x6a8cd0, hg: 0x3a6498, hi: 0.44, den: 0.42, night: 1, city: 0.2, exp: 1.08 },
  { h: 4.6, zen: 0x04102e, mid: 0x123468, hor: 0x2f669e, glow: 0x5a90c4, sun: 0xb8d4ff, sunI: 1.1, hs: 0x6a8cd0, hg: 0x3a6498, hi: 0.44, den: 0.5, night: 1, city: 0.18, exp: 1.05 },
  { h: 6.1, zen: 0x2558ac, mid: 0x78aee4, hor: 0xdce9f6, glow: 0xffe9cf, sun: 0xffe6cc, sunI: 2.6, hs: 0x9cc4f4, hg: 0x9fb8d4, hi: 0.8, den: 0.6, night: 0.42, city: 0.03, exp: 1.0 },
  { h: 8, zen: 0x1a62c8, mid: 0x5caef2, hor: 0xbce0fc, glow: 0xf2f9ff, sun: 0xfff3e0, sunI: 4.3, hs: 0xc8e2fc, hg: 0xc4d4e2, hi: 1.0, den: 0.3, night: 0, city: 0, exp: 0.98 },
  { h: 12.5, zen: 0x145ac4, mid: 0x4aa4f0, hor: 0xb4ddfc, glow: 0xf2f9ff, sun: 0xfff8ee, sunI: 4.7, hs: 0xc8e2fc, hg: 0xc4d4e2, hi: 1.0, den: 0.28, night: 0, city: 0, exp: 0.95 },
  { h: 16, zen: 0x1b60c4, mid: 0x5cacee, hor: 0xc2e1fa, glow: 0xfff4e2, sun: 0xfff0d8, sunI: 4.5, hs: 0xc8e0fa, hg: 0xc4d2e0, hi: 1.0, den: 0.3, night: 0, city: 0, exp: 0.98 },
  { h: 17.7, zen: 0x1f56b0, mid: 0x74ace4, hor: 0xe6ecf4, glow: 0xffe4be, sun: 0xffe2b8, sunI: 4.2, hs: 0xb4d2f6, hg: 0xb4c4d8, hi: 0.95, den: 0.42, night: 0.16, city: 0.02, exp: 1.02 },
  { h: 18.6, zen: 0x12347e, mid: 0x4a80c8, hor: 0xb4cdec, glow: 0xffdcc0, sun: 0xffd8bc, sunI: 2.2, hs: 0x86aee8, hg: 0x7ea2cc, hi: 0.72, den: 0.46, night: 0.66, city: 0.1, exp: 1.04 },
  { h: 19.6, zen: 0x051538, mid: 0x14407e, hor: 0x3a76b4, glow: 0x5c94cc, sun: 0xb8d4ff, sunI: 1.15, hs: 0x6a8cd0, hg: 0x3a6498, hi: 0.44, den: 0.46, night: 1, city: 0.18, exp: 1.06 },
  { h: 24, zen: 0x020a20, mid: 0x0a2350, hor: 0x1f5088, glow: 0x3a76b4, sun: 0xc8dcff, sunI: 1.0, hs: 0x6a8cd0, hg: 0x3a6498, hi: 0.44, den: 0.42, night: 1, city: 0.2, exp: 1.08 },
].map((k) => { for (const c of ['zen', 'mid', 'hor', 'glow', 'sun', 'hs', 'hg']) k[c] = new THREE.Color(k[c]); return k; });

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZen, uMid, uSunCol, uSunReal;
uniform float uStars, uCloud, uSimple, uRain;
${GLSL_COMMON}
float sphereHit(vec3 rd, vec3 c, float r, out vec3 n){ float b=dot(rd,c); float d=b*b-dot(c,c)+r*r; if(d<0.||b<0.) return -1.; float t=b-sqrt(d); n=(rd*t-c)/r; return t; }
float cloudD(vec2 p){
  float a=texture2D(uNoise,p*.11+uTime*.0006).r;
  float b=texture2D(uNoise,p*.31-uTime*.0011).g;
  float c=texture2D(uNoise,p*.93+uTime*.002).b;
  return a*.55+b*.3+c*.15;
}
void main(){
  vec3 rd=normalize(vDir);
  float y=max(rd.y,0.);
  vec3 atmo=atmoColor(rd);
  vec3 col=mix(atmo,uMid,smoothstep(0.,.26,y));
  col=mix(col,uZen,smoothstep(.14,.85,y));
  float s=max(dot(rd,uSunDir),0.);
  float day=1.-uNight;
  col+=uFogB*(pow(s,9.)*.32+pow(s,90.)*.55)*(1.-uNight*.75);
  if(uSimple<.5){
    // Mặt trời
    float sr=max(dot(rd,uSunReal),0.);
    float disc=smoothstep(.99935,.99965,sr);
    col+=uSunCol*disc*14.*smoothstep(-.06,.02,uSunReal.y);
    // Sao + dải ngân hà
    vec3 a=abs(rd); vec2 sp; float face;
    if(a.y>a.x&&a.y>a.z){sp=rd.xz/a.y;face=1.;} else if(a.x>a.z){sp=rd.yz/a.x;face=2.;} else {sp=rd.xy/a.z;face=3.;}
    float st=0.; vec3 stc=vec3(0.);
    for(int i=0;i<2;i++){
      float sc=i==0?90.:210.; vec2 g=sp*sc; vec2 id=floor(g); vec3 h=h23(id+face*71.+float(i)*37.);
      vec2 o=fract(g)-.5-(h.xy-.5)*.7; float m=step(.86,h.z);
      float tw=.7+.3*sin(uTime*(1.+h.x*3.)+h.y*40.);
      float b=m*smoothstep(.11,.0,length(o))*tw*(h.z-.86)*9.;
      stc+=b*mix(vec3(.6,.82,1.),vec3(1.,.96,.88),h.x);
    }
    float band=exp(-pow(dot(rd,normalize(vec3(.5,.42,-.75))),2.)*14.);
    float neb=texture2D(uNoise,sp*.35).r*texture2D(uNoise,sp*.9+.3).g;
    stc=stc*(1.+band*1.6)+band*neb*neb*vec3(.45,.85,1.6)*.95;
    float hz=smoothstep(.02,.35,y);
    col+=stc*uStars*hz;
    // Hành tinh có vành đai (thuộc địa "Lạc Long") – biểu tượng của bầu trời năm 3000
    vec3 pc=normalize(vec3(-.62,.40,-.68)); vec3 n; float R=.158;
    vec3 rn=normalize(vec3(.32,.86,.30));
    float body=0.; vec3 pcol=vec3(0.);
    float th=sphereHit(rd,pc,R,n);
    float edge=length(cross(rd,pc));
    float ab=smoothstep(R,R-.003,edge)*step(0.,dot(rd,pc));
    if(th>0.){
      float lit=clamp(dot(n,normalize(vec3(.75,.35,.45)))*1.25+.12,0.,1.);
      float lat=dot(n,rn);
      float bn=texture2D(uNoise,vec2(lat*1.3+.1,lat*.4+n.x*.05)).r;
      vec3 pc1=mix(vec3(.86,.93,1.),vec3(.26,.52,.92),smoothstep(.35,.65,bn));
      pc1=mix(pc1,vec3(.96,.98,1.),smoothstep(.55,.75,texture2D(uNoise,vec2(lat*3.,n.x*.12)).g)*.6);
      float rim=pow(max(1.-max(dot(n,-rd),0.),0.),3.);
      pcol=pc1*lit*.95+rim*lit*vec3(.6,.85,1.)*.8;
    }
    float pd=dot(rn,rd); float rt=dot(rn,pc)/pd; vec3 rp=rd*rt-pc; float rr=length(rp);
    float ring=0.; vec3 rcol=vec3(0.);
    if(rt>0.&&rr>R*1.28&&rr<R*2.3){
      float q=(rr/R-1.28)/1.02; float g=texture2D(uNoise,vec2(q*1.7,.5)).b*.7+texture2D(uNoise,vec2(q*6.,.2)).g*.5;
      ring=smoothstep(0.,.05,q)*smoothstep(1.,.85,q)*smoothstep(.3,.72,g);
      float behind=(th>0.&&rt>th)?0.:1.; ring*=behind;
      float sh=smoothstep(R*.9,R*1.05,length(cross(rp,normalize(vec3(.75,.35,.45)))))+step(0.,dot(rp,vec3(.75,.35,.45)));
      rcol=mix(vec3(1.,.98,.94),vec3(.55,.78,1.),q)*clamp(sh,.12,1.);
    }
    float vis=mix(.38,1.,uNight)*smoothstep(-.02,.2,y);
    col=mix(col,mix(col*.75,vec3(0.),uNight*.8)+pcol*mix(.42,.95,uNight),ab*vis);
    col+=rcol*ring*vis*.62;
    // Trăng nhỏ
    vec3 m1=normalize(vec3(.55,.5,-.42)); float mt=sphereHit(rd,m1,.028,n);
    if(mt>0.){ float l=clamp(dot(n,normalize(vec3(-.6,.3,.6))),0.,1.); float cr=texture2D(uNoise,n.xy*.6+.4).r; col=mix(col,col*.5+vec3(.85,.92,1.)*l*(.55+cr*.7),vis); }
    // Vành đai quỹ đạo nhân tạo vắt ngang trời
    vec3 on=normalize(vec3(.28,.52,.80)); float od=dot(rd,on)+.10;
    float seg=atan(rd.x,rd.y+.3);
    float ow=.0052; float o=smoothstep(ow,ow*.55,abs(od));
    float pan=step(.12,fract(seg*46.));
    vec3 oc=mix(vec3(.80,.88,.98)*(.25+day*.75),vec3(.16,.24,.40),uNight);
    oc+=step(.80,h11(floor(seg*420.)))*vec3(.8,.93,1.)*uNight*1.6*step(abs(od),ow*.4);
    oc+=exp(-pow(abs((abs(od)-ow*.8)/.0007),2.))*vec3(.3,.9,1.)*(.35+uNight*1.6);
    col=mix(col,oc*(.6+.4*pan),o*smoothstep(.0,.22,y)*mix(.55,.95,uNight));
    // Cực quang
    float au=texture2D(uNoise,vec2(rd.x/(y+.25)*.22+uTime*.002,rd.z*.12)).r;
    float av=smoothstep(.52,.75,au)*smoothstep(.1,.35,y)*smoothstep(.95,.4,y)*smoothstep(.2,-.6,rd.z);
    col+=av*mix(vec3(.05,.85,.95),vec3(.18,.42,1.),smoothstep(.2,.6,y))*uNight*.2;
  }
  // Mây
  if(rd.y>.015){
    vec2 cp=rd.xz/(rd.y+.09)*1.15;
    float d=cloudD(cp);
    float cov=mix(.56,.36,uCloud);
    float c=smoothstep(cov,cov+.24,d);
    float d2=cloudD(cp+uSunDir.xz*.18);
    float lit=clamp(.55+(d-d2)*4.2,0.,1.);
    vec3 cs=mix(mix(uZen,uMid,.7),uFogA,mix(.62,.3,uNight));
    vec3 cl=mix(uFogB*1.05,vec3(1.12),day*.7);
    vec3 cc=mix(cs,cl,lit*(1.-uNight*.72));
    cc+=uFogB*pow(s,10.)*(1.-c*.6)*.9*(1.-uNight*.7);
    cc=mix(cc,vec3(dot(cc,vec3(.33)))*.55,uRain*.7);
    col=mix(col,cc,c*smoothstep(.015,.19,rd.y)*mix(.86,.72,uNight));
  }
  // Ba lớp núi xa, nhạt dần vào chân trời
  if(uSimple<.5&&uLite<.5&&rd.y<.118){
    float az=atan(rd.x,rd.z)*.15915+.5, sea=smoothstep(.16,.30,abs(az-.5)); // chừa phía biển nam
    for(int i=2;i>=0;i--){ float f=float(i), x=az*(15.-f*3.)+f*3.7; float hh=0.,am=1.,fr=1.; for(int k=0;k<4;k++){ float id=floor(x*fr), q=fract(x*fr); float a=h11(id+f*31.+float(k)*7.), b=h11(id+1.+f*31.+float(k)*7.); float pk=.28+.44*h11(id*3.1+float(k)); hh+=am*(q<pk?mix(a*.35,.55+.45*b,q/pk):mix(.55+.45*b,b*.35,(q-pk)/(1.-pk))); am*=.36; fr*=2.7; }
      hh=(hh*(.052+f*.020)-.012)*sea; float ed=smoothstep(.0011,-.0011,rd.y-hh); vec3 mc=mix(mix(uMid,uZen,.45),atmo,.36+f*.17); float sn=smoothstep(.052+f*.016,.074+f*.018,rd.y+(texture2D(uNoise,vec2(az*40.,rd.y*7.)).b-.5)*.018); mc=mix(mc,mix(atmo,vec3(1.05),.6)*mix(1.,.45,uNight),sn*.75); mc=mix(mc,atmo,smoothstep(.045,-.004,rd.y)*.75); col=mix(col,mc,ed*step(.0005,hh)); }
  }
  if(rd.y<0.) col=mix(atmo,atmo*.72,smoothstep(0.,-.3,rd.y));
  gl_FragColor=vec4(max(col,0.),1.);
}`;

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.hour = 9.5; this.cloud = 0.35; this.rain = 0;
    this.speed = 24 / (24 * 60); // 24 phút thật = 1 ngày trong game
    const uni = {
      ...G, uZen: G.uZenC, uMid: G.uMidC, uSunCol: { value: new THREE.Color() },
      uSunReal: { value: new THREE.Vector3() }, uStars: { value: 0 }, uCloud: { value: 0.3 }, uSimple: { value: 0 }, uRain: { value: 0 },
    };
    this.uni = uni;
    const mk = (simple) => new THREE.ShaderMaterial({
      uniforms: { ...uni, uSimple: { value: simple } }, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: SKY_FRAG,
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), mk(0));
    this.dome.frustumCulled = false; this.dome.renderOrder = 1000; this.dome.layers.enable(1);
    scene.add(this.dome);

    this.envScene = new THREE.Scene();
    const ed = new THREE.Mesh(new THREE.IcosahedronGeometry(50, 3), mk(1)); ed.frustumCulled = false;
    this.envScene.add(ed);
    // Dải "thành phố" giả trong env map để kính và sơn xe có thứ để phản chiếu
    this.envCity = [];
    const bg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2, r = 26 + (i % 5) * 2, h = 4 + ((i * 7919) % 13);
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ fog: false }));
      m.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r); m.scale.set(2.2, h, 2.2); m.lookAt(0, h / 2 - 3, 0);
      m.userData.k = i; this.envScene.add(m); this.envCity.push(m);
    }
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null; this.envHour = -99;

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.camera.near = 10; sh.camera.far = 1500; sh.bias = -0.0004; sh.normalBias = 0.35;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    this.exposure = 1; this.shadowExtent = 0;
    this.apply(true);
  }

  apply(force) {
    const h = this.hour; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((h - a.h) / (b.h - a.h));
    const f = (k) => lerp(a[k], b[k], t); const c = (k, o) => o.copy(a[k]).lerp(b[k], t);
    const rn = this.rain;
    c('zen', this.uni.uZen.value); c('mid', this.uni.uMid.value); c('hor', G.uFogA.value); c('glow', G.uFogB.value); c('sun', this.uni.uSunCol.value);
    c('hg', G.uFogC.value);
    if (rn > 0) for (const o of [this.uni.uZen.value, this.uni.uMid.value, G.uFogA.value, G.uFogB.value]) {
      const g = (o.r + o.g + o.b) / 3; o.lerp(_c.setRGB(g * 0.8, g * 0.85, g), rn * 0.6);
    }
    G.uNight.value = clamp(f('night') + rn * 0.35 * (1 - f('night')));
    G.uFogP.value.set(0.0011 * f('den') * (1 + rn * 1.6), 0.0115, 0.0001 * f('den') * (1 + rn * 2), f('city'));
    // Mặt trời lặn phía biển (nam – tây nam)
    const ang = ((h - 6) / 12) * Math.PI, el = Math.sin(ang);
    const sr = this.uni.uSunReal.value.set(Math.cos(ang) * 0.72, el * 0.86, 0.42 + 0.3 * (1 - Math.abs(el))).normalize();
    const day = h > 5.6 && h < 19.0;
    const L = G.uSunDir.value;
    if (day) { L.copy(sr); if (L.y < 0.1) { L.y = 0.1; L.normalize(); } } else L.set(-0.45, 0.66, -0.6).normalize();
    this.sun.color.copy(this.uni.uSunCol.value);
    let si = f('sunI') * (1 - rn * 0.75);
    // hạ ánh sáng về 0 đúng lúc đổi mặt trời ↔ mặt trăng để bóng không nhảy
    si *= Math.min(1, Math.abs(h - 5.6) / 0.35, Math.abs(h - 19.0) / 0.35);
    this.sun.intensity = si; G.uSunLit.value.copy(this.sun.color).multiplyScalar(si); G.uBounce.value.copy(G.uSunLit.value).multiplyScalar(0.34).multiply(_w);
    c('hs', this.hemi.color); c('hg', this.hemi.groundColor); this.hemi.intensity = f('hi') * 1.25;
    this.exposure = f('exp');
    this.uni.uStars.value = clamp((f('night') - 0.45) * 1.9) * (1 - rn); this.uni.uCloud.value = clamp(this.cloud + rn * 0.7); this.uni.uRain.value = rn;
    let dh = Math.abs(h - this.envHour); dh = Math.min(dh, 24 - dh);
    if (force || dh > 0.22) this.updateEnv();
    this.light?.update(force);
  }

  updateEnv() {
    this.envHour = this.hour;
    const n = G.uNight.value;
    for (const m of this.envCity) {
      const k = m.userData.k, hue = [0.56, 0.52, 0.6, 0.55, 0.58][k % 5];
      m.material.color.copy(G.uFogA.value).lerp(this.uni.uMid.value, (k % 3) * 0.3).multiplyScalar(0.86);
      if (k % 2 === 0) m.material.color.lerp(_c.setHSL(hue, 0.9, 0.62), n * 0.8).multiplyScalar(1 + n * 1.3);
      else m.material.color.multiplyScalar(1 - n * 0.6);
    }
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 100);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = lerp(0.5, 0.7, n);
    old?.dispose();
  }

  update(dt, focus, camera) {
    this.hour = (this.hour + dt * this.speed) % 24;
    this.apply(false);
    // Bản đồ bóng bám theo người chơi, khoá theo texel để không rung
    const alt = Math.max(0, camera.position.y);
    const ext = alt < 40 ? 95 : 230; // ngoài vùng này bóng lấy từ bản đồ bóng của cả thành phố
    const sc = this.sun.shadow.camera;
    if (ext !== this.shadowExtent) { this.shadowExtent = ext; sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); this.sun.shadow.normalBias = ext * 0.0028; }
    const L = G.uSunDir.value, tx = (ext * 2) / this.sun.shadow.mapSize.x;
    _f.set(0, 0, -1).applyQuaternion(camera.quaternion); _f.y = 0; _f.normalize().multiplyScalar(ext * 0.45);
    _p.copy(focus).add(_f); _p.y = Math.max(0, focus.y - 30);
    _r.set(L.z, 0, -L.x).normalize(); _u.crossVectors(L, _r);
    const pr = Math.round(_p.dot(_r) / tx) * tx, pu = Math.round(_p.dot(_u) / tx) * tx, pl = _p.dot(L);
    _p.set(0, 0, 0).addScaledVector(_r, pr).addScaledVector(_u, pu).addScaledVector(L, pl);
    this.sun.target.position.copy(_p); this.sun.position.copy(_p).addScaledVector(L, 750);
  }
}
const _w = new THREE.Color(1, 0.965, 0.92), _c = new THREE.Color(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
