import * as THREE from 'three';

/** Uniform dùng chung cho MỌI vật liệu: đổi một chỗ, cả thế giới đổi theo. */
export const G = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uWet: { value: 0.35 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFogA: { value: new THREE.Color() },
  uFogB: { value: new THREE.Color() },
  uFogC: { value: new THREE.Color() },
  uFogP: { value: new THREE.Vector4(0.0012, 0.012, 0.00012, 0) }, // mật độ, suy giảm theo cao độ, khói đều, cường độ quầng thành phố
  uNoise: { value: null },
  uRefl: { value: null },
  uReflMat: { value: new THREE.Matrix4() },
  uReflOn: { value: 1 },
  uDetail: { value: 1 },
  uLite: { value: 0 }, // 1 khi vẽ vào gương phản chiếu: tô nhà bằng công thức rút gọn
  uFocus: { value: new THREE.Vector3() },
  uCity: { value: null }, // độ cao mái nhà toàn thành phố
  uSunMap: { value: null }, // độ cao mép bóng nắng
  uBounce: { value: new THREE.Color() }, // nắng dội từ tường trắng và mặt đường
  uSunLit: { value: new THREE.Color() },
  uZenC: { value: new THREE.Color() },
  uMidC: { value: new THREE.Color() },
};

export const GLSL_COMMON = /* glsl */ `
uniform float uTime, uNight, uWet, uReflOn, uDetail, uLite;
uniform vec3 uSunDir, uFogA, uFogB, uFogC, uFocus, uBounce, uSunLit, uZenC, uMidC;
uniform vec4 uFogP;
uniform sampler2D uNoise, uRefl, uCity, uSunMap;
uniform mat4 uReflMat;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h23(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
vec2 cityUV(vec2 p){ return p/2200.+.5; }
// 1 = có nắng, 0 = nằm trong bóng của nhà khác
float citySun(vec3 p, vec3 n){
  vec2 u=cityUV(p.xz+n.xz*3.4); vec2 e=abs(u-.5); float s=textureLod(uSunMap,u,0.).r;
  return max(smoothstep(-2.6,2.6,p.y+n.y*2.4-s),smoothstep(.47,.5,max(e.x,e.y)));
}
// x: phần bầu trời nhìn thấy (1 = thoáng), y: không khí trước mặt có nắng không
vec2 citySky(vec3 p, vec3 n){
  float y=p.y+1.; vec2 e=abs(cityUV(p.xz)-.5);
  float o=clamp((textureLod(uCity,cityUV(p.xz+n.xz*9.),2.4).r-y)/20.,0.,1.)*.36+clamp((textureLod(uCity,cityUV(p.xz+n.xz*28.),4.).r-y)/70.,0.,1.)*.32+clamp((textureLod(uCity,cityUV(p.xz+n.xz*46.),5.3).r-y)/150.,0.,1.)*.22;
  float l=smoothstep(-26.,16.,y+6.-textureLod(uSunMap,cityUV(p.xz+n.xz*17.),0.).r);
  float k=smoothstep(.47,.5,max(e.x,e.y)); return mix(vec2(1.-o,l),vec2(1.),k);
}
vec3 atmoColor(vec3 rd){
  float s=max(dot(rd,uSunDir),0.);
  return mix(uFogA,uFogB,clamp(pow(s,6.)*.6+pow(s,40.)*.4,0.,1.));
}
vec3 applyAtmo(vec3 col, vec3 wv){
  float d=length(wv); vec3 rd=wv/max(d,1e-3);
  float h0=max(cameraPosition.y,0.);
  float k=rd.y*uFogP.y;
  float e=clamp(-d*k,-30.,4.);
  float amt=uFogP.x*exp(-h0*uFogP.y)*(abs(k)<1e-5?d:(1.-exp(e))/k);
  amt=max(amt,0.)+d*uFogP.z+pow(d*.00019,3.); // gần thì trong veo, chỉ tan vào chân trời ở rất xa
  float f=1.-exp(-amt);
  vec3 fc=atmoColor(rd);
  // Quầng neon hắt lên màn sương thấp vào ban đêm
  float hy=max(cameraPosition.y+wv.y,0.);
  float hue=.5+.5*sin((cameraPosition.x+wv.x)*.0031+sin((cameraPosition.z+wv.z)*.0027)*1.7);
  vec3 city=mix(uFogC,uFogC*vec3(.55,1.1,1.3),hue);
  fc+=city*uFogP.w*exp(-hy*.011);
  return mix(col,fc,f);
}
`;

// ---- Thay toàn bộ fog mặc định của three bằng sương mù khí quyển theo cao độ ----
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogV;\n#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vFogV = mvPosition.xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogV;\n uniform vec3 fogColor; uniform float fogDensity;\n#endif\n` + GLSL_COMMON;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = applyAtmo(gl_FragColor.rgb, vFogV * mat3(viewMatrix));\n#endif`;

// ---- Nắng, bóng, bầu trời bị che và ánh sáng dội cho MỌI vật liệu chuẩn ----
{
  const C = THREE.ShaderChunk, sub = (k, a, b) => { if (!C[k].includes(a)) throw new Error('three.js đổi shader: ' + k); C[k] = C[k].replace(a, b); };
  { // đèn điểm, đèn rọi đang tắt hoặc ngoài tầm chiếu thì khỏi tính: ban ngày cả thành phố nhẹ hẳn đi
    let n = 0; C.lights_fragment_begin = C.lights_fragment_begin.replace(/RE_Direct\( directLight, geometryPosition/g, (m) => (n++ < 2 ? 'if(directLight.visible) ' + m : m)); if (n < 3) throw new Error('three.js đổi shader: vòng lặp đèn'); }
  sub('lights_fragment_begin', 'IncidentLight directLight;', `IncidentLight directLight;
#ifdef USE_FOG
  vec3 cWP=cameraPosition+vFogV*mat3(viewMatrix), cWN=inverseTransformDirection(normal,viewMatrix); vec2 cSky=uLite>.5?vec2(.75,.6):citySky(cWP,cWN);
#endif`);
  sub('lights_fragment_begin', 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;', `{ float shK=1.;
    #ifdef USE_FOG
    vec2 sq=abs(vDirectionalShadowCoord[ i ].xy-.5); float fk=uLite>.5?1.:smoothstep(.38,.48,max(sq.x,sq.y)); if(fk>.001) shK=citySun(cWP,cWN);
    if(fk<.999) shK=mix(( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0,shK,fk);
    #else
    shK=( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
    #endif
    directLight.color*=shK; }`);
  C.lights_fragment_maps += `
#if defined(USE_FOG) && defined(RE_IndirectDiffuse)
  irradiance*=mix(.52,1.,cSky.x); irradiance=mix(irradiance,vec3(dot(irradiance,vec3(.26,.52,.22)))*vec3(.96,1.,1.06),.42*(1.-uNight)); // bóng râm ban ngày bớt xanh bệt
  irradiance+=uBounce*(cSky.y*.8+.2)*(.34+1.05*(1.-cSky.x))*(.62-.38*dot(cWN,uSunDir));
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
  radiance*=mix(.42,1.,cSky.x);
  #endif
#endif`;
}

const attach = (shader) => { for (const k in G) shader.uniforms[k] = G[k]; };
THREE.Material.prototype.onBeforeCompile = function (shader) { attach(shader); };

/** Vá shader có sẵn của three mà vẫn giữ uniform chung. */
export function patch(mat, key, fn) {
  mat.onBeforeCompile = (shader) => { attach(shader); fn(shader); };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Noise lặp được 256² (4 kênh: fbm, fbm lệch, value tần số cao, worley-ish). */
export function makeNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const lat = (seed, n) => {
    const a = new Float32Array(n * n);
    let s = seed;
    for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s / 4294967296; }
    return a;
  };
  const layer = (seed, n) => {
    const a = lat(seed, n);
    return (x, y) => {
      const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const g = (i, j) => a[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
      return (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty;
    };
  };
  const fbm = (seed, base) => {
    const L = [0, 1, 2, 3, 4].map((o) => layer(seed + o * 77, base << o));
    return (x, y) => { let v = 0, a = 0.5; for (const l of L) { v += l(x, y) * a; a *= 0.5; } return v / 0.97; };
  };
  const A = fbm(11, 4), B = fbm(911, 4), C = fbm(5151, 16), D = fbm(777, 8);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    data[i++] = A(u, v) * 255; data[i++] = B(u, v) * 255; data[i++] = C(u, v) * 255; data[i++] = Math.abs(D(u, v) * 2 - 1) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
G.uNoise.value = makeNoiseTexture();
