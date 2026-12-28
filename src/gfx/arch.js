import * as THREE from 'three';
import { patch } from './globals.js';
import { MIRROR_GLSL } from './mirror.js';

/** Bề mặt cho công trình lớn (đảo bay, vòng quay, bệ phóng…): toạ độ aDet.xy tính theo ô, aDet.z là loại, aDet.w là biến thể. */
export const AK = { plain: 0, plate: 1, window: 2, rock: 3, lawn: 4, deck: 5, tile: 6, chase: 7, solar: 8, metal: 9, water: 10, pave: 11 };
/** Bán kính chuẩn của đảo khi dựng hình; đảo thật chỉ phóng to thu nhỏ từ đây. */
export const ISLE_R = 60, POND_A = 2.1, POND_R = 0.70;

/** Khoảng cách tới mép lối đi và mép nước trên mặt đảo (âm = ở bên trong). Phải khớp với bản GLSL bên dưới. */
export function isleMap(x, z) {
  const R = ISLE_R, l = Math.hypot(x, z), a = Math.atan2(z, x);
  let path = Math.min(Math.abs(l - R * (0.47 + 0.03 * Math.sin(a * 3))) - 1.5, Math.abs(l - R * 0.905) - 1.3); if (l > R * 0.27 && l < R * 0.9) path = Math.min(path, Math.abs(Math.sin(2.5 * a + 0.35 * Math.sin(l * 0.12))) * l / 2.5 - 1.05);
  const ca = Math.cos(POND_A), sa = Math.sin(POND_A), qx = x - ca * R * POND_R, qz = z - sa * R * POND_R, b = Math.atan2(qz, qx); let pond = Math.hypot(qx, qz) - R * (0.125 + 0.022 * Math.sin(b * 3 + 1) + 0.012 * Math.sin(b * 5));
  const along = x * ca + z * sa; if (along > R * POND_R) pond = Math.min(pond, Math.abs(x * sa - z * ca) - 2.3 - 0.5 * Math.sin(l * 0.5)); return { path, pond };
}

const DETAIL = /* glsl */ `
  float sR, sM, sH, sC; vec3 sE; float mpx;
  float ln(float m,float w){ return smoothstep(w+mpx*.8,w-mpx*.2,m)*clamp(w*2.8/mpx,0.,1.); }
  float seam(float u){ float g=length(vec2(dFdx(u),dFdy(u))); return abs(fract(u+.5)-.5)/max(g,1e-5)*mpx; }
  float fill(float d){ return smoothstep(mpx*.6,-mpx*.6,d); }
  float nz(vec2 p){ return texture2D(uNoise,p).r; }
  vec4 tri(vec3 p, vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uNoise,p.zy)*w.x+texture2D(uNoise,p.xz)*w.y+texture2D(uNoise,p.xy)*w.z; }
  vec2 isle(vec2 p){ float R=${ISLE_R}.,l=length(p),a=atan(p.y,p.x); float d=min(abs(l-R*(.47+.03*sin(a*3.)))-1.5,abs(l-R*.905)-1.3); if(l>R*.27&&l<R*.9) d=min(d,abs(sin(2.5*a+.35*sin(l*.12)))*l/2.5-1.05);
    vec2 e=vec2(${Math.cos(POND_A).toFixed(5)},${Math.sin(POND_A).toFixed(5)}), q=p-e*R*${POND_R.toFixed(2)}; float b=atan(q.y,q.x); float w=length(q)-R*(.125+.022*sin(b*3.+1.)+.012*sin(b*5.)); if(dot(p,e)>R*${POND_R.toFixed(2)}) w=min(w,abs(p.x*e.y-p.y*e.x)-2.3-.5*sin(l*.5)); return vec2(d,w); }
  void waterSkin(inout vec3 c, vec2 p, float depth){ float a=texture2D(uNoise,p*.10+vec2(uTime*.022,uTime*.013)).b, b=texture2D(uNoise,p*.23-vec2(uTime*.03,-uTime*.017)).r; sH=(a*.6+b*.4)*.10; sR=.05; sM=0.; sC=1.; c=mix(vec3(.10,.42,.46),vec3(.012,.12,.20),smoothstep(0.,1.6,depth)); float cs=pow(max(1.-abs(a*2.-1.),0.),7.)+pow(max(1.-abs(b*2.-1.),0.),9.)*.6; c+=vec3(.20,.42,.40)*cs*.35*(1.-uNight)*smoothstep(2.,.2,depth); sE+=vec3(.03,.34,.55)*uNight*(.10+.32*smoothstep(1.5,0.,depth)+.3*cs); }
  void stone(inout vec3 c, vec2 p, float s){ vec2 g=p*s; g.x+=.5*mod(floor(g.y),2.); vec2 f=abs(fract(g)-.5); float w=max(fwidth(g.x),fwidth(g.y)); float j=smoothstep(.455-w,.49,max(f.x,f.y))*smoothstep(1.4,.3,w*3.); float h=h21(floor(g)); c=mix(vec3(.70,.77,.85),vec3(.90,.94,.98),h)*(.84+.24*nz(p*.31)); c*=1.-.42*j; sR=.55+.25*h; sH=-.012*j; sC=.12; }
  void detail(inout vec3 c){
    sR=vMt.w; sM=vMt.z; sH=0.; sE=vec3(0.); sC=0.; mpx=max(length(dFdx(vOP)),length(dFdy(vOP)))*.85+1e-5; int k=int(vDt.z+.5); float gl=vMt.y; vec2 u=vDt.xy; float near=smoothstep(.12,.02,mpx);
    if(k==1){ // tấm ốp gốm: mối ghép, bu lông, vài tấm sẫm màu, vệt nước mưa
      sC=.75; vec2 id=floor(u), f=fract(u); vec3 h=h23(id+vDt.w*7.); c*=mix(1.,.86+.20*h.x,smoothstep(.9,.25,max(fwidth(u.x),fwidth(u.y)))); float dk=step(.90,h.y)*smoothstep(.8,.2,max(fwidth(u.x),fwidth(u.y))); c=mix(c,c*vec3(.42,.56,.74),dk); sR+=(h.z-.5)*.16;
      float l=min(seam(u.x),seam(u.y)), g=ln(l,.030); sH-=.022*smoothstep(.07,0.,l); c*=1.-.62*g; sC*=1.-g; sR=mix(sR,.8,g);
      vec2 e=min(f,1.-f); float bw=max(fwidth(u.x),fwidth(u.y)); float bt=smoothstep(.022+bw,.018,length(e-vec2(.07,.07)))*smoothstep(.10,.03,bw); c*=1.-.45*bt; float st=texture2D(uNoise,vec2(u.x*.9,vOP.y*.02)).b; c*=1.-.13*smoothstep(.5,.8,st); }
    else if(k==2){ // kính có phòng sáng phía sau
      vec2 id=floor(u), f=fract(u); float w=max(fwidth(u.x),fwidth(u.y)); vec3 h=h23(id+vDt.w*13.); vec3 N=normalize(vNormal), dp1=dFdx(-vViewPosition), dp2=dFdy(-vViewPosition); vec2 d1=dFdx(u), d2=dFdy(u); vec3 a1=cross(dp2,N), a2=cross(N,dp1); vec3 T=normalize(a1*d1.x+a2*d2.x+1e-9), B=normalize(a1*d1.y+a2*d2.y+1e-9), V=normalize(-vViewPosition); float vn=max(-dot(V,N),.18);
      vec2 q=f-.5+vec2(dot(V,T),dot(V,B))/vn*.34; vec3 wm=mix(vec3(1.,.82,.58),vec3(.62,.84,1.),step(.62,h.x)); vec3 in0=mix(wm*.30,wm*.85,smoothstep(-.6,.5,q.y)); { float fx=abs(q.x-(h.z-.5)*.5), fh=-.30+.10*h.y; float sofa=max(step(fx,.24)*step(q.y,fh-.07),max(step(fx,.24)*step(.19,fx),step(fx,.19)*step(.0,h.x-.4))*step(q.y,fh)); in0=mix(in0,wm*.13,sofa); float lx=q.x-(h.z-.5)*.5-.30; float lamp=max(step(abs(lx),.008)*step(q.y,-.02),step(abs(lx),.050-.35*(q.y-.0))*step(abs(q.y-.02),.045)*2.); in0=mix(in0,wm*mix(.12,2.2,step(1.5,lamp)),min(lamp,1.)*step(h.y,.6)); } in0+=wm*1.5*smoothstep(.07,.02,abs(q.y-.44))*step(abs(q.x),.3); vec2 mq=q-vec2((h.y-.5)*.5,-.02); float mw=.052+.030*smoothstep(-.16,.015,mq.y)-.05*smoothstep(.02,.075,mq.y); float man=max(step(abs(mq.x+.012*sin(mq.y*30.))-mw,0.)*step(mq.y,.075),step(length((mq-vec2(.004,.115))*vec2(1.12,.82)),.037)); man*=1.-step(mq.y,-.19)*step(abs(mq.x),.012); in0=mix(in0,wm*.07,man*step(.60,h.z));
      float lit=step(h.y,mix(.30,.86,uNight)); in0*=mix(.10,1.,lit); vec2 e=min(f,1.-f); float fr=smoothstep(.045+w,.035-w*.4,min(e.x,e.y)); fr=mix(fr,.14,smoothstep(.4,1.,w)); float nr=smoothstep(1.,.35,w); in0=mix(wm*.34*mix(.35,.86,uNight),in0,nr);
      c=mix(vec3(.030,.085,.15)*(1.+.5*(h.x-.5)),vec3(.72,.82,.92),fr); sR=mix(.05,.4,fr); sM=0.; sC=1.-fr; sE+=in0*(1.-fr)*mix(.34,.85,uNight); sH+=.02*fr*near; }
    else if(k==3){ // vách đá: thớ ngang, khe nứt, rêu bám mặt ngửa, mạch tinh thể
      vec3 p=vDt.w>.5?vOP*3.4+vec3(7.,-31.,3.):vOP, n=normalize(vON); vec4 a=tri(p*.021,n), b=tri(p*.075+.3,n), d=tri(p*.31+.7,n); float s=p.y*.30+a.r*5.5+b.g*1.3; float band=fract(s), sid=floor(s); float ly=h11(sid*3.1+7.); vec3 r0=mix(vec3(.30,.36,.44),vec3(.66,.70,.74),ly); r0=mix(r0,vec3(.58,.52,.45),step(.78,h11(sid*1.7))*.55); c=r0*(.52+.62*b.r)*(.72+.52*d.b); float ck=smoothstep(.10,.0,b.a)*smoothstep(.5,.2,mpx); c*=1.-.60*ck; float lip=smoothstep(.0,.10,band)*smoothstep(1.,.90,band); c*=.70+.36*lip;
      sH=(b.r*1.1+d.b*.34+lip*.28-ck*.5)*.9; sR=.92; float ao=smoothstep(-.95,.35,n.y+.25*b.r); c*=.55+.45*ao; float moss=smoothstep(.05,.42,n.y+(a.g-.5)*1.1+(b.b-.5)*.7+smoothstep(-26.,-6.,p.y)*.62-.42); vec3 mc=mix(vec3(.045,.13,.035),vec3(.20,.36,.09),d.r)*(.75+.6*b.b); c=mix(c,mc,moss); sH+=moss*d.r*.25; float vein=smoothstep(.035,.0,abs(a.b-.52))*smoothstep(.56,.72,b.g)*(1.-moss)*smoothstep(-12.,-24.,p.y); sE+=vec3(.05,.55,1.)*vein*mix(.35,1.6,uNight); }
    else if(k==4){ // mặt đảo: cỏ, lối đá có đèn viền, bồn hoa, hồ và suối
      vec2 p=vOP.xz; vec2 m=isle(p); float n1=nz(p*.017), n2=texture2D(uNoise,p*.083).g, n3=texture2D(uNoise,p*.61).b; float bl=texture2D(uNoise,p*2.7).b*near+.5*(1.-near); vec3 g=mix(vec3(.050,.145,.028),vec3(.17,.33,.065),smoothstep(.3,.72,n1*.55+n2*.45)); g*=.62+.42*n3+.42*bl; g=mix(g,vec3(.26,.38,.09),smoothstep(.62,.8,n2)*.5); sR=.95; sH=(n3*.05+bl*.05); c=g;
      float bed=smoothstep(.56,.60,texture2D(uNoise,p*.031+.37).b)*smoothstep(1.2,2.4,m.x)*smoothstep(1.5,3.,m.y); if(bed>.01){ vec2 q=p*2.6; vec2 id=floor(q); vec3 h=h23(id); float r=length(fract(q)-.5-(h.xy-.5)*.4); float fw=fwidth(q.x)+fwidth(q.y); float dt=smoothstep(.30+fw,.22,r)*step(.32,h.z); vec3 fc=h.x<.45?vec3(.92,.96,1.):h.x<.75?vec3(.20,.50,.98):vec3(1.,.80,.22); dt=mix(dt,.36,smoothstep(.5,1.4,fw)); c=mix(c,fc*(.7+.4*h.y),bed*dt); sH+=.06*dt*bed; }
      vec3 st=vec3(1.); float r1=sR,h1=sH; stone(st,p,1.15); float ph=fill(m.x); c=mix(c,st,ph); sR=mix(r1,sR,ph); sH=mix(h1,sH,ph); float kb=fill(abs(m.x-.12)-.12); c=mix(c,vec3(.93,.96,1.),kb); float cE=fill(abs(m.x-.12)-.045)*step(.2,m.y); sE+=vec3(.16,.72,1.)*cE*mix(.08,1.5,uNight); sC*=ph;
      float sh=smoothstep(1.5,.0,m.y); c=mix(c,vec3(.62,.60,.54)*(.6+.5*n3),sh*.85*(1.-ph)); if(m.y<.05){ vec3 wc=c; float r2=sR,h2=sH; waterSkin(wc,p,-m.y); float wk=fill(m.y); c=mix(c,wc,wk); c=mix(c,vec3(.92,.97,1.),smoothstep(.45,.0,-m.y)*smoothstep(.45,.62,texture2D(uNoise,p*.55+uTime*.05).b)*wk*.7); sR=mix(r2,sR,wk); sH=mix(h2,sH,wk); } }
    else if(k==5){ float id=floor(u.x); float f=fract(u.x), h=h11(id*1.7+vDt.w), w=fwidth(u.x); float y=u.y+h*9.; float e=max(smoothstep(.06+w,.02,min(f,1.-f)),smoothstep(.02+fwidth(y),.005,abs(fract(y*.25)-.5)*0.+min(fract(y*.25),1.-fract(y*.25)))); e*=smoothstep(1.,.3,w); vec3 a=mix(vec3(.46,.31,.19),vec3(.68,.51,.34),h); a*=.80+.4*texture2D(uNoise,vec2(u.x*.31+h,y*.035)).b; c=a*c*(1.-.65*e); sR=.55; sH=-.02*e; sC=.25; }
    else if(k==6){ vec2 q=u*vec2(1.,1.732); vec2 a=mod(q,vec2(1.,1.732))-vec2(.5,.866), b=mod(q+vec2(.5,.866),vec2(1.,1.732))-vec2(.5,.866); vec2 g=dot(a,a)<dot(b,b)?a:b; float h=h21(floor((q-g)*2.+.5)); g=abs(g); float d=.5-max(g.x,dot(g,vec2(.5,.866))), w=fwidth(u.x)+fwidth(u.y); float m=smoothstep(.06+w,.03,d)*smoothstep(1.1,.35,w); c*=.72+.62*h*smoothstep(1.2,.3,w)+.31*smoothstep(.3,1.2,w); c*=1.-.6*m; sR=.42+.25*h; sH=-.02*m; sC=.25; }
    else if(k==7){ vec2 f=abs(fract(u)-.5); float w=max(fwidth(u.x),fwidth(u.y)); float m=mix(smoothstep(.46+w,.36-w*.3,max(f.x,f.y)),.7,smoothstep(.4,.9,w)); float id=floor(u.x), pt=vDt.w<1.5?.30+.9*smoothstep(.55,1.,fract(id*.0625-uTime*.55)):vDt.w<2.5?.45+.55*sin(uTime*2.2+id*.35):.35+.8*pow(.5+.5*sin(id*.196-uTime*1.8),3.)+.35*step(.93,h21(vec2(id,floor(uTime*7.)))); gl*=m*max(pt,.12); sC=.5; sR=.15; }
    else if(k==8){ vec2 f=fract(u), i=floor(u); float w=max(fwidth(u.x),fwidth(u.y)); float a=max(smoothstep(.47-w,.5,abs(f.x-.5)),smoothstep(.47-w,.5,abs(f.y-.5))); vec2 q=abs(fract(u*vec2(6.,6.))-.5); float b=smoothstep(.46,.5,max(q.x,q.y))*smoothstep(.12,.03,w); c=mix(vec3(.012,.055,.17)*(1.+.5*h21(i)),vec3(.45,.60,.78),b*.55); c=mix(c,vec3(.82,.88,.94),a*smoothstep(1.,.4,w)); sR=.12; sM=.3; sC=1.; sH=.02*a; }
    else if(k==9){ float s=texture2D(uNoise,vec2(vOP.y*.05+vOP.x*.01,(vOP.x+vOP.z)*.9)).b; c*=.80+.34*s; sR=clamp(sR+(s-.5)*.22,.08,1.); float l=min(seam(u.x),seam(u.y)), g=ln(l,.02); c*=1.-.6*g; sH-=.012*smoothstep(.05,0.,l); }
    else if(k==10){ waterSkin(c,vOP.xz,1.4); }
    else if(k==11){ // sàn bê tông bệ phóng / bãi đáp
      vec2 p=u; float r=length(p), a=atan(p.y,p.x); float n1=nz(p*.021+vDt.w), n2=texture2D(uNoise,p*.17).b; c*=.72+.30*n1+.16*n2; sR=.8; vec2 g=abs(fract(p*.2)-.5); float w=fwidth(p.x)*.2; c*=1.-.35*smoothstep(.485-w,.5,max(g.x,g.y))*smoothstep(.4,.1,w);
      if(vDt.w>.5&&vDt.w<1.5){ float ring=fill(abs(r-30.)-.8), hz=step(.5,fract(a*19.1)); c=mix(c,mix(vec3(.02,.025,.03),vec3(1.,.66,.05),hz),ring); c=mix(c,vec3(.93),fill(abs(r-26.6)-.14)+fill(abs(r-33.4)-.10)); float ray=fill(abs(sin(a*4.))*r*.25-.16)*step(16.,r)*step(r,26.); c=mix(c,vec3(.93),ray); c*=mix(1.,.20+.5*n2,smoothstep(17.,7.,r+n1*7.)); sE+=vec3(.2,.7,1.)*fill(abs(r-33.9)-.07)*mix(.1,1.8,uNight); }
      else if(vDt.w>1.5){ float s=length(p)/8.; c=mix(c,vec3(.16,.20,.27),fill(r-7.4)); c=mix(c,vec3(.96),fill(abs(r-6.2)-.16)); vec2 q=abs(p); float H=max(fill(max(abs(q.x-1.5)-.32,q.y-2.4)),fill(max(q.x-1.5,q.y-.30))); c=mix(c,vec3(.96),H); c=mix(c,vec3(1.,.72,.08),fill(abs(r-7.5)-.14)); float bl=fill(abs(r-6.8)-.13)*step(.8,fract(a*3.8197)); sE+=vec3(.2,.8,1.)*bl*(.5+1.6*uNight)*(.6+.4*sin(uTime*4.)); sR=.5; } }
    if(vMt.x>.01&&uNight>.01){ vec3 n=normalize(vON); float f=0.; for(int i=0;i<4;i++){ float a=.55+float(i)*1.571; f+=pow(max(dot(n,vec3(cos(a)*.94,-.34,sin(a)*.94)),0.),1.4)*(i==1||i==2?1.:.45); } sE+=c*vMt.x*f*(.05+.30*exp(-pow(abs((vOP.y-14.)/30.),2.))+.12*exp(-pow(abs((vOP.y-66.)/26.),2.)))*vec3(.86,.95,1.05)*uNight; } // đèn rọi từ dưới lên
    sE+=c*gl; c*=1.-min(vMt.y,1.)*.8;
  }
  vec3 bumpN(vec3 sp, vec3 n, float h){ vec3 sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1); float lx=length(sx)*.8, ly=length(sy)*.8; vec3 g=sign(d)*(clamp(dFdx(h),-lx,lx)*r1+clamp(dFdy(h),-ly,ly)*r2); return normalize(abs(d)*n-g); }`;

let mat;
export function archMaterial() {
  if (mat) return mat; mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1 });
  return patch(mat, 'arch', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aMat, aDet; varying vec4 vMt, vDt; varying vec3 vOP, vON;').replace('#include <color_vertex>', '#include <color_vertex>\n vMt=aMat; vDt=aDet; vOP=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vMt, vDt; varying vec3 vOP, vON;').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + MIRROR_GLSL).replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + DETAIL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n detail(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sR,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(sM,0.,1.);')
      .replace('#include <normal_fragment_maps>', 'if(uLite<.5&&mpx<.9) normal=bumpN(-vViewPosition,normal,sH);').replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sE*mix(.75,2.7,uNight);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat=sC; material.clearcoatF0=vec3(.09);')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #if defined(USE_FOG) && defined(USE_CLEARCOAT) && defined(USE_ENVMAP)
  { float mk=smoothstep(170.,110.,length(vFogV))*step(uLite,.5)*sC; if(mk>.3){ vec3 cn=inverseTransformDirection(clearcoatNormal,viewMatrix), mr=reflect(normalize(cWP-cameraPosition),cn); clearcoatRadiance=mix(clearcoatRadiance,mirrorCity(cWP+cn*1.2,mr),mk); } }
  #endif`);
  });
}
