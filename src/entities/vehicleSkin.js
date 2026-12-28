import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { MIRROR_GLSL } from '../gfx/mirror.js';

// ---------------------------------------------------------------- chữ in trên thân xe
const WORDS = ['TAXI TRỜI', 'CẢNH SÁT', 'THIẾT ƯNG', 'PHƯỢNG HOÀNG X', 'VOI MA MÚT', 'CARGO 3000', 'GIỌT SƯƠNG S', 'TIA CHỚP', 'XE BUÝT TRỜI', 'THIẾT LONG', '07', '3000', 'TUYẾN MÂY 07 · BIỂN – TRUNG TÂM', 'CẤM BƯỚC LÊN', 'GIAO KHẮP HỆ MẶT TRỜI', 'TAXI', 'HỒNG HẠC GT', 'MẮT RỒNG', 'CÀ PHÊ MÂY', 'KEM SAO BĂNG', 'HẢI SẢN TƯƠI', 'QUÀ LƯU NIỆM', 'LẠC LONG 7', 'CẢNG VŨ TRỤ LẠC LONG', 'CỨU HỘ BIỂN', 'ĐỢI PHÓNG', 'CHUYẾN 3000 · SAO THỔ'];
export const W = Object.fromEntries(WORDS.map((w, i) => [w, i]));
const ROW = 64, ASPECT = [];
let atlas;
function wordAtlas() {
  if (atlas) return atlas; const c = document.createElement('canvas'); c.width = 1024; c.height = ROW * WORDS.length; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left';
  WORDS.forEach((w, i) => { x.font = '700 46px "Chakra Petch", sans-serif'; const m = Math.min(1000, x.measureText(w).width); x.fillText(w, 12, ROW * (i + 0.53), 1000); ASPECT[i] = (m + 24) / ROW; });
  atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 8; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; return atlas;
}

export const wordAspect = (i) => (wordAtlas(), ASPECT[i]);

// ---------------------------------------------------------------- shader thân xe
/** Kiểu bề mặt ghi trong aDet.z: mỗi mảng của xe tự vẽ chi tiết của nó, luôn sắc nét ở mọi khoảng cách. */
export const SKIN = { plain: 0, paint: 1, carbon: 2, glass: 3, hex: 4, slat: 5, word: 6, led: 7, plasma: 8, brushed: 9, screen: 10, rib: 11, fabric: 12, window: 13 };

const VERT = (s) => s.replace('#include <common>', '#include <common>\n attribute vec4 aMat, aDet; varying vec4 vMt, vDt; varying vec3 vOP, vON, vOE;')
  .replace('#include <color_vertex>', `#include <color_vertex>\n vMt=aMat; vDt=aDet; vOP=position; vON=normal; { mat4 mw=modelMatrix;\n #ifdef USE_INSTANCING\n mw=mw*instanceMatrix;\n #endif\n vOE=transpose(mat3(mw))*((mw*vec4(position,1.)).xyz-cameraPosition); }\n #ifdef USE_INSTANCING_COLOR\n vColor.rgb=mix(color.rgb,color.rgb*instanceColor.rgb,aMat.x);\n #endif`);

const DETAIL = () => /* glsl */ `
  uniform sampler2D uWords; const float ASP[${WORDS.length}]=float[](${ASPECT.map((a) => a.toFixed(3)).join(',')});
  float sR, sM, sH, sC; vec3 sE; float mpx;
  float ln(float m,float w){ return smoothstep(w+mpx*.8,w-mpx*.2,m)*clamp(w*2.8/mpx,0.,1.); }
  float seam(float u){ float g=length(vec2(dFdx(u),dFdy(u))); return abs(fract(u+.5)-.5)/max(g,1e-5)*mpx; }
  float rr(vec2 p,vec2 h,float r){ vec2 q=abs(p)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  float fill(float d){ return smoothstep(mpx*.6,-mpx*.6,d); }
  float word(vec2 p,vec2 c,float h,int i){ vec2 u=vec2((p.x-c.x)/(h*ASP[i])+.5,(p.y-c.y)/h+.5); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return 0.; u=vec2(u.x*ASP[i]*${ROW}./1024.,1.-(float(i)+1.-u.y)/${WORDS.length}.); return smoothstep(.36,.62,texture2D(uWords,u).r); }
  float cell(vec2 p){ return h21(floor(p)); }
  // Đường mở cửa, nắp máy, sọc sơn và chữ của từng dòng xe. p: toạ độ trên thân, sd: +1/-1 theo hông
  void livery(int L, inout vec3 c, inout float line){
    vec3 p=vOP; float side=smoothstep(.45,.75,abs(vON.x)), top=smoothstep(.55,.85,vON.y), sx=sign(vON.x); vec2 q=vec2(-sx*p.z,p.y);
    float lum=dot(c,vec3(.3,.55,.15)); vec3 ac=lum>.42?vec3(.018,.035,.085):vec3(.86,.93,1.), ink=ac; float ax=abs(p.x);
    if(L==1){ // Giọt Sương
      float sw=p.y-(.46+.17*smoothstep(-1.9,.4,p.z)-.10*smoothstep(.6,2.,p.z)); c=mix(c,ac,fill(abs(sw)-.018)*side); c=mix(c,c*.30,fill(sw+.055)*side*.9);
      c=mix(c,ac,(fill(abs(ax-.17)-.045)+fill(abs(ax-.255)-.012))*top); c=mix(c,ink,word(q,vec2(sx*.98,.80),.17,${W['07']})*side); line=min(line,abs(rr(vec2(p.z+.02,p.y-.66),vec2(.62,.25),.09))+(1.-side)*9.);
      line=min(line,abs(rr(vec2(p.x,p.z-1.28),vec2(.42,.42),.12))+(1.-top)*9.);
    } else if(L==2){ // Taxi
      vec2 k=vec2(p.z,p.y-.60)/.085; float band=fill(abs(p.y-.60)-.085)*side; vec3 ck=mod(floor(k.x)+floor(k.y),2.)<.5?vec3(.015,.018,.026):vec3(.92); c=mix(c,ck,band*fill(abs(p.z+.05)-1.75)); c=mix(c,vec3(.02),word(q,vec2(sx*.62,.86),.165,${W['TAXI TRỜI']})*side);
      line=min(line,abs(rr(vec2(p.z-.42,p.y-.70),vec2(.50,.36),.09))+(1.-side)*9.); line=min(line,abs(rr(vec2(p.z+.62,p.y-.70),vec2(.50,.36),.09))+(1.-side)*9.); line=min(line,abs(rr(vec2(p.x,p.z-1.65),vec2(.66,.50),.16))+(1.-top)*9.);
    } else if(L==3){ // Cảnh sát
      float cut=p.z*.55+p.y-.62; float d=max(-(p.z+1.15-p.y*.5),p.z-1.02+p.y*.5); vec3 nb=vec3(.012,.045,.24); c=mix(c,nb,fill(d)*side); c=mix(c,vec3(.12,.55,1.),fill(abs(d-.05)-.016)*side); c=mix(c,vec3(.95),word(q,vec2(sx*.10,.80),.24,${W['CẢNH SÁT']})*side*fill(d)); c=mix(c,vec3(.40,.75,1.),word(q,vec2(sx*.12,.60),.10,${W['THIẾT ƯNG']})*side);
      c=mix(c,nb,(1.-fill(.36-ax+.10*p.z))*0.+fill(abs(ax-.52-.05*p.z)-.09)*top*step(.95,p.z)); c=mix(c,nb,word(vec2(p.x,-p.z),vec2(0.,-1.62),.30,${W['3000']})*top); line=min(line,abs(rr(vec2(p.z-.05,p.y-.70),vec2(.62,.36),.09))+(1.-side)*9.); line=min(line,abs(rr(vec2(p.x,p.z-1.62),vec2(.70,.52),.14))+(1.-top)*9.);
    } else if(L==4){ // đầu xe tải
      c=mix(c,ac,fill(abs(p.y-1.02-.10*(p.z-2.6))-.06)*side); c=mix(c,ac*.8+.1,fill(abs(p.y-.90-.10*(p.z-2.6))-.015)*side); line=min(line,abs(rr(vec2(p.z-2.45,p.y-1.15),vec2(.55,.72),.10))+(1.-side)*9.);
    } else if(L==5){ // thùng hàng
      float hz=fill(abs(p.y-.66)-.09)*side; c=mix(c,fract((p.z+p.y)*2.4)<.5?vec3(1.,.62,.05):vec3(.02),hz);
    } else if(L==6){ // xe buýt
      float w=p.y-(1.05+.22*sin(p.z*.55+.6)); c=mix(c,vec3(.90,.96,1.),fill(w)*side); c=mix(c,mix(vec3(.10,.75,.95),vec3(.10,.95,.65),smoothstep(-5.,5.,p.z)),fill(abs(w-.05)-.05)*side); c=mix(c,vec3(.03,.16,.42),word(q,vec2(sx*2.2,.84),.30,${W['XE BUÝT TRỜI']})*side);
      line=min(line,abs(rr(vec2(p.z-3.6,p.y-1.55),vec2(.62,1.02),.08))+(1.-side)*9.); line=min(line,abs(p.z-3.6)+(1.-side)*9.+step(1.02,abs(p.y-1.55))*9.);
    } else if(L==7){ // Phượng Hoàng X
      float f=ax*.9+p.z*.55; vec3 hot=mix(c,vec3(1.,.93,.80),.86); float tip=smoothstep(1.3,3.6,ax); c=mix(c,ac,fill(abs(fract(f*1.15)-.5)-.44+.42*(1.-tip))*top*step(1.05,ax)*.85); c=mix(c,ac,fill(ax-.10-.05*max(p.z,0.))*top*step(1.7,p.z)); c=mix(c,vec3(.93,.96,1.),word(q,vec2(-sx*1.95,.98),.24,${W['PHƯỢNG HOÀNG X']})*side); c=mix(c,vec3(.95),word(vec2(-p.x,p.z)*vec2(sign(p.x),1.),vec2(-2.35,-1.62),.42,${W['07']})*top*step(1.2,ax));
    } else if(L==8){ // giáp vảy Thiết Long
      vec2 g=vec2(ax*1.0+p.y*.6,p.z)*vec2(1.7,1.25); g.x+=mod(floor(g.y),2.)*.5; vec2 h=vec2(fract(g.x)-.5,fract(g.y)); float d=length(vec2(h.x*1.15,h.y-.05))-.62; sH-=.030*smoothstep(-.16,.04,d); c*=mix(1.,.30,smoothstep(-.07,.02,d)); c+=vec3(.10,.17,.30)*smoothstep(-.22,-.10,d)*smoothstep(-.02,-.10,d)*top; sR+=.12*cell(g); c*=.78+.44*cell(floor(g)+3.);
    } else if(L==9){ // Tia Chớp
      float z=p.z+.15*sin(p.y*9.); c=mix(c,ac,fill(abs(p.y-.78-.16*p.z+.05*sign(fract(p.z*1.1)-.5))-.022)*side); c=mix(c,ink,word(q,vec2(sx*.20,.68),.105,${W['TIA CHỚP']})*side);
    } else if(L==10){ // tàu đệm từ
      c=mix(c,vec3(.05,.45,.95),fill(abs(p.y-1.05-.12*sin(p.z*.45))-.05)*side); line=min(line,abs(rr(vec2(abs(p.z)-4.2,p.y-1.6),vec2(.62,1.12),.10))+(1.-side)*9.);
    }
  }
  void detail(inout vec3 c){
    sR=vMt.w; sM=vMt.z; sH=0.; sE=vec3(0.); sC=0.; mpx=max(length(dFdx(vOP)),length(dFdy(vOP)))*.85+1e-5; int k=int(vDt.z+.5); float near=smoothstep(.030,.006,mpx); vec3 V=normalize(vViewPosition); float nv=abs(dot(normalize(vNormal),V)), gl=vMt.y; vec2 u=vDt.xy;
    if(k==1){
      sC=1.; float line=min(seam(u.x),seam(u.y)); livery(int(vDt.w),c,line);
      float lum=dot(c,vec3(.33)); c*=mix(.58,1.,smoothstep(.0,.75,nv)); c+=c*pow(max(1.-nv,0.),3.)*.45; // sơn kẹo: đổi sắc theo góc nhìn
      vec3 f3=vOP*230.; float fk=smoothstep(.0052,.0016,mpx); if(fk>.01){ vec3 aN=abs(vON); vec2 fp=aN.y>.6?f3.xz:aN.x>.5?f3.zy:f3.xy; float h=cell(fp); c*=1.+fk*(step(.88,h)*.34*h-.03); sR+=fk*(h-.5)*.12; }
      float g=ln(line,.0034)*mix(.55,.92,near); sH-=.0055*smoothstep(.013,.0,line)*near; c*=1.-.82*g; sC*=1.-g; sR=mix(sR,.8,g); c*=1.-.16*smoothstep(.034,.0,line)*near;
      c*=mix(.62,1.,smoothstep(-.9,.1,vON.y)); // gầm tối dần
    } else if(k==2){ vec3 aN=abs(vON); vec2 q=(aN.y>.6?vOP.xz:aN.x>.55?vOP.zy:vOP.xy)*46.; float f=smoothstep(.013,.003,mpx); vec2 id=floor(q); float tw=mod(id.x+id.y,4.)<2.?1.:0.; vec2 s=fract(q)-.5; float br=tw>.5?1.-abs(s.x)*1.5:1.-abs(s.y)*1.5; c=mix(c,c*(tw>.5?1.9:.55)*(.45+.75*br),f); sR=mix(.34,tw>.5?.26:.46,f); sM=.35; sC=.85; sH+=.0006*br*f; }
    else if(k==3){ sC=1.; c=vec3(.006,.012,.022); sR=.05; sM=0.; float s=min(seam(u.x),seam(u.y)); float g=ln(s,.020); c=mix(c,vec3(.02,.024,.032),g); sR=mix(sR,.42,g); sH+=.004*g; float dsh=smoothstep(.55,1.,vOP.y); sE+=vec3(.05,.22,.34)*.10*smoothstep(.35,.0,abs(vON.y))*(1.-g); }
    else if(k==4){ vec2 q=u*vec2(1.,1.732); vec2 a=mod(q,vec2(1.,1.732))-vec2(.5,.866), b=mod(q+vec2(.5,.866),vec2(1.,1.732))-vec2(.5,.866); vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); float d=.5-max(g.x,dot(g,vec2(.5,.866))); float w=fwidth(u.x)+fwidth(u.y); float m=smoothstep(.10+w,.07-w*.3,d); m=mix(m,.32,smoothstep(.35,.9,w)); c=mix(vec3(.004,.005,.008),c,m); sR=mix(.9,sR,m); sM*=m; sH+=.004*m*near; }
    else if(k==5){ float w=fwidth(u.y), f=fract(u.y); float m=mix(smoothstep(.0,.16+w,f)*smoothstep(.62+w,.50-w*.2,f),.42,smoothstep(.4,1.,w)); c=mix(vec3(.005,.006,.010),c,m); sR=mix(.85,sR,m); sM*=m; sH+=.012*m*(1.-f)*near; }
    else if(k==6){ float m=word(u,vec2(0.),1.,int(vDt.w)); c=mix(vec3(.010,.014,.026),c,m); gl*=m; }
    else if(k==7){ vec2 f=abs(fract(u)-.5); float w=max(fwidth(u.x),fwidth(u.y)); float m=smoothstep(.46+w,.40-w*.3,max(f.x,f.y)); float hot=1.-smoothstep(.0,.5,length(f)); m=mix(m,.72,smoothstep(.4,.9,w)); gl*=m*(.62+.75*hot); sC=.6; sR=.12; }
    else if(k==8){ float a=u.x*6.2832, r=u.y, n=max(vDt.w,3.); float sw=.5+.5*sin(a*n+r*7.-uTime*13.), s2=.5+.5*sin(a*(n+2.)-r*11.+uTime*9.); float rim=smoothstep(.62,.95,r)*smoothstep(1.02,.95,r); gl*=(.28+.95*sw*sw*smoothstep(.12,.6,r)+.35*s2*r+1.5*rim+1.25*exp(-r*r*16.)); c=mix(c,vec3(1.),clamp(rim*.45+exp(-r*r*22.)*.7,0.,.85)); }
    else if(k==9){ vec3 aN=abs(vON); float s=(aN.y>.6?vOP.x:vOP.y)*420.+vOP.z*6.; float f=smoothstep(.006,.0016,mpx); c*=1.+f*(h11(floor(s))-.5)*.34; sR=clamp(sR+f*(h11(floor(s)+9.)-.5)*.18,.08,1.); float l=min(seam(u.x),seam(u.y)); float g=ln(l,.004); c*=1.-.8*g; sH-=.004*smoothstep(.012,0.,l)*near; }
    else if(k==10){ vec2 q=u; int w0=int(vDt.w); float t=uTime*.10; vec3 bg=mix(vec3(.01,.10,.34),vec3(.02,.46,.86),clamp(q.y*.5+.5+.35*sin(q.x*1.7+uTime*.7),0.,1.)); bg+=vec3(.25,.75,1.)*smoothstep(.05,.0,abs(q.y+.36-.10*sin(q.x*3.+uTime*1.6)))*.8; float m=word(vec2(q.x,q.y),vec2(0.,.12),min(.52,2.55/ASP[w0]),w0); vec2 dt=abs(fract(vOP.zy*46.)-.5); float dots=mix(1.,smoothstep(.5,.2,max(dt.x,dt.y))*1.35,smoothstep(.016,.005,mpx)); c=mix(bg,vec3(1.),m)*dots; }
    else if(k==11){ float w=fwidth(u.x), f=fract(u.x); float p0=smoothstep(.10,.22,f)*smoothstep(.90,.78,f); float fd=smoothstep(.9,.25,w); sH+=.045*p0*near; c*=mix(1.,.72+.34*p0,fd); livery(int(vDt.w),c,gl); sC=.55; gl=0.; }
    else if(k==12){ vec2 q=vOP.xy*60.+vOP.z*60.; float f=smoothstep(.01,.003,mpx); c*=1.+f*.3*(sin(q.x)*sin(q.y)); }
    else if(k==13){ // cửa sổ toa: khoang sáng bên trong, ghế, hành khách, rèm – nhìn lệch theo góc mắt
      sC=1.; sR=.06; sM=0.; float id=h11(floor(vOP.z*1.013)*3.7+sign(vON.x)*9.); vec3 vd=normalize(vOE); vec2 q=u-.5; q.x+=vd.z/max(abs(vd.x),.25)*.34; q.y+=vd.y/max(abs(vd.x),.25)*.26; vec2 g=vec2(fract(q.x*2.+.5)-.5,q.y); float cid=h21(vec2(floor(q.x*2.+.5),floor(vOP.z*1.013)+sign(vON.x)*31.));
      vec3 in0=mix(vec3(.10,.13,.18),vec3(.62,.70,.80),smoothstep(-.45,.6,q.y)); in0+=vec3(1.,.93,.80)*1.1*smoothstep(.05,.0,abs(q.y-.47)); float seat=smoothstep(.02,-.02,rr(g-vec2(0.,-.36),vec2(.30,.24),.10)); in0=mix(in0,vec3(.03,.11,.26),seat); float hd=smoothstep(.02,-.02,length((g-vec2(.02,.03))*vec2(1.25,1.))-.115), bd=smoothstep(.02,-.02,rr(g-vec2(.02,-.27),vec2(.21,.19),.14)); vec3 pc=mix(vec3(.10,.16,.30),vec3(.50,.42,.36),fract(cid*7.)); in0=mix(in0,mix(pc,vec3(.32,.20,.14),hd),max(hd,bd)*step(.38,cid)); c=in0; gl=mix(.10,.62,uNight)/mix(.75,2.7,uNight); float fr=smoothstep(.47,.49,max(abs(u.x-.5),abs(u.y-.5))); c=mix(c,vec3(.012),fr); gl*=1.-fr; float tint=smoothstep(.40,.44,u.y); c*=1.-.6*tint; sE+=c*gl; c*=.35; gl=0.; }
    sE+=c*gl; float dk=1.-min(vMt.y,1.)*.8; c*=dk;
  }
  vec3 bumpN(vec3 sp, vec3 n, float h){ vec3 sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1); float lx=length(sx)*.7, ly=length(sy)*.7; vec3 g=sign(d)*(clamp(dFdx(h),-lx,lx)*r1+clamp(dFdy(h),-ly,ly)*r2); return normalize(abs(d)*n-g); }`;

/** Lớp bóng phủ ngoài phản chiếu thật các toà nhà quanh xe. */
const GLOSS = (mask) => /* glsl */ `#include <lights_fragment_maps>
  #if defined(USE_FOG) && defined(USE_CLEARCOAT) && defined(USE_ENVMAP)
  { float mk=smoothstep(110.,70.,length(vFogV))*step(uLite,.5)*(${mask}); if(mk>.04){ vec3 cn=inverseTransformDirection(clearcoatNormal,viewMatrix), mr=reflect(normalize(cWP-cameraPosition),cn); clearcoatRadiance=mix(clearcoatRadiance,mirrorCity(cWP+cn*1.2,mr),mk); } }
  #endif`;

let body, glass;
export function vehicleMaterial() {
  if (body) return body; const tex = wordAtlas(); body = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.2 });
  return patch(body, 'veh2', (s) => {
    s.uniforms.uWords = { value: tex }; s.vertexShader = VERT(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vMt, vDt; varying vec3 vOP, vON, vOE;').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + MIRROR_GLSL).replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + DETAIL())
      .replace('#include <color_fragment>', '#include <color_fragment>\n detail(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sR,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(sM,0.,1.);')
      .replace('#include <normal_fragment_maps>', 'if(mpx<.03) normal=bumpN(-vViewPosition,normal,sH);').replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sE*mix(.75,2.7,uNight);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat=sC; material.clearcoatF0=vec3(.12);').replace('#include <lights_fragment_maps>', GLOSS('sC'));
  });
}
/** Kính xe trong suốt thật: nhìn được khoang lái, viền gốm đen, phản chiếu mạnh dần ở góc nghiêng. */
export function vehicleGlass() {
  if (glass) return glass; glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.02, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, envMapIntensity: 1.2 });
  return patch(glass, 'vehglass', (s) => {
    s.vertexShader = VERT(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vMt, vDt; varying vec3 vOP, vON; float gA;').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + MIRROR_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mpx=max(length(dFdx(vOP)),length(dFdy(vOP)))*.85+1e-5; vec2 gu=vec2(length(vec2(dFdx(vDt.x),dFdy(vDt.x))),length(vec2(dFdx(vDt.y),dFdy(vDt.y)))); vec2 gm=abs(fract(vDt.xy+.5)-.5)/max(gu,vec2(1e-5))*mpx; float gs=min(gm.x,gm.y); float gf=smoothstep(.026+mpx,.022-mpx*.3,gs); float nv=abs(dot(normalize(vNormal),normalize(vViewPosition)));
        float clr=step(.5,vDt.w); gA=mix(mix(mix(.44,.09,clr),mix(.93,.72,clr),pow(max(1.-nv,0.),2.2)),1.,gf); diffuseColor.rgb=mix(vec3(.004,.010,.018),mix(vec3(.014,.017,.024),vec3(.72,.80,.88),clr),gf);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoatF0=vec3(.13);').replace('#include <lights_fragment_maps>', GLOSS('1.')).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=gA;');
  });
}
/** Cho siêu xe Hồng Hạc (mô hình thật) cùng lớp bóng phản chiếu thành phố. */
export function glossy(m, key) { return patch(m, 'gloss' + key, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + MIRROR_GLSL).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoatF0=vec3(.075);').replace('#include <lights_fragment_maps>', GLOSS('1.')); }); }
