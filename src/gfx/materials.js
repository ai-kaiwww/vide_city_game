import * as THREE from 'three';
import { G, GLSL_COMMON, patch } from './globals.js';
import { PITCH, ROAD, HALF } from '../world/layout.js';

/** Vật liệu công trình: 1 shader cho cả thành phố – cửa sổ, nội thất parallax, kính, cửa hàng. */
export function buildingMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 });
  return patch(m, 'building', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute vec4 aFac; varying vec4 vFac; varying vec3 vWP; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vFac=aFac; vWP=position; vWN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec4 vFac; varying vec3 vWP; varying vec3 vWN;
      float bRough, bMetal; vec3 bEmis;
`)
      .replace('#include <fog_pars_fragment>', /* glsl */ `#include <fog_pars_fragment>
      // Giả lập nội thất: bắn tia vào một căn phòng hộp sau ô cửa
      vec3 room(vec2 f, vec3 d, vec3 dim, vec3 h, vec3 tone){
        vec3 p=vec3(f*dim.xy,0.);
        vec3 id=1./max(abs(d),1e-4);
        float tx=((d.x>0.?dim.x-p.x:p.x))*id.x, ty=((d.y>0.?dim.y-p.y:p.y))*id.y, tz=dim.z*id.z;
        float t=min(tx,min(ty,tz)); vec3 q=p+d*t; vec3 c;
        vec3 wall=mix(tone,h*.7+.3,.28);
        if(t==tz){ c=wall*.62; vec2 b=q.xy/dim.xy; float sh=step(.14,b.y)*step(b.y,.62)*step(h.x*.5,b.x)*step(b.x,h.x*.5+.42); c=mix(c,h.yzx*.55*(0.5+.5*step(.5,fract(b.y*7.))),sh*.75); }
        else if(t==ty){ c=d.y>0.?wall*.85+vec3(1.4)*step(abs(q.x/dim.x-.5),.22)*step(abs(q.z/dim.z-.45),.16):wall*.3; }
        else c=wall*.52;
        // đồ đạc / bóng người ở giữa phòng
        float tm=dim.z*.45*id.z; if(tm<t){ vec2 b=(p+d*tm).xy/dim.xy; float x0=h.z*.6+.12; float ob=step(abs(b.x-x0),.13+.1*h.y)*step(b.y,.34+.16*h.x); float hd=step(length((b-vec2(x0,.56))*vec2(dim.x/dim.y,1.)),.055)*step(.6,h.y); c=mix(c,c*.16,max(ob,hd)); }
        return c*(1.-.42*min(t,tz)/(dim.z*1.6));
      }
      // Cửa hàng: kệ hàng nhiều màu, đèn trần, quầy và khách
      vec3 shelf(vec2 b, vec2 n, float sd, vec3 tone){ vec2 g=b*n; vec2 i=floor(g), q=fract(g); vec3 k=h23(i+sd*57.); float it=step(.10,q.x)*step(q.x,.9)*step(q.y,.35+.5*k.x)*step(.12,k.z); vec3 ic=.5+.5*cos(6.283*(k.y+vec3(0.,.33,.67))); vec3 c=mix(tone*.13,mix(vec3(dot(ic,vec3(.33))),ic,.55)*(.16+.55*k.x*k.x)*(.35+.65*tone),it); c+=tone*.9*smoothstep(.90,.96,q.y); return c; }
      vec3 shop(vec2 f, vec3 d, vec3 dim, float sd, vec3 tone){
        vec3 p=vec3(f*dim.xy,0.), id=1./max(abs(d),1e-4);
        float tx=((d.x>0.?dim.x-p.x:p.x))*id.x, ty=((d.y>0.?dim.y-p.y:p.y))*id.y, tz=dim.z*id.z, t=min(tx,min(ty,tz)); vec3 q=p+d*t; vec3 c;
        if(t==tz) c=shelf(vec2(q.x/dim.x,q.y/dim.y*1.15),vec2(9.,5.),sd,tone)*1.1+tone*.10;
        else if(t==ty) c=d.y>0.?tone*(.12+1.5*smoothstep(.12,.05,abs(fract(q.z/1.8)-.5))*step(.08,abs(q.x/dim.x-.5)+.1)):tone*.16*(.8+.4*step(.5,fract(floor(q.x)*.5+floor(q.z)*.5)))+tone*.10*smoothstep(1.4,0.,abs(q.x-dim.x*.5));
        else c=shelf(vec2(q.z/dim.z,q.y/dim.y*1.15),vec2(8.,5.),sd+3.+step(0.,d.x),tone)*.8+tone*.06;
        float tm=dim.z*.5*id.z; if(tm<t){ vec3 m=p+d*tm; float cx=(h11(sd+1.)*.4+.3)*dim.x; float ct=step(abs(m.x-cx),1.1)*step(m.y,1.05); c=mix(c,tone*(.16+.5*smoothstep(.97,1.05,m.y)),ct);
          float hx=cx+(h11(sd+4.)-.5)*1.2; vec2 hb=vec2(m.x-hx,m.y); float man=max(step(length((hb-vec2(0.,1.28))*vec2(1.,.62)),.27),step(length(hb-vec2(0.,1.72)),.13)); c=mix(c,vec3(.02,.018,.03)+tone*.05,man*step(.35,h11(sd+7.))); }
        float t2=dim.z*.2*id.z; if(t2<t){ vec3 m=p+d*t2; float hx=(h11(sd+9.)*.7+.15)*dim.x; vec2 hb=vec2(m.x-hx,m.y); float man=max(max(step(length((hb-vec2(0.,1.22))*vec2(1.,.6)),.25),step(length(hb-vec2(0.,1.68)),.125)),step(abs(abs(hb.x)-.1),.075)*step(hb.y,.9)); c=mix(c,vec3(.012,.012,.02)+tone*.03,man*step(.5,h11(sd+12.))); }
        return c;
      }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      bRough=.72; bMetal=.0; bEmis=vec3(0.);
      vec3 nW=normalize(vWN); float seed=vFac.z; int sty=int(vFac.w+.5); vec3 base=diffuseColor.rgb;
      float far=length(cameraPosition-vWP);
      float hs=h11(seed*17.3), hs2=h11(seed*31.7+2.);
      if(abs(nW.y)<.6 && sty>0){
        vec2 c=vFac.xy; vec2 fw=max(fwidth(c),vec2(1e-4)); float px=max(fw.x,fw.y);
        vec2 mr; float wr=.09, wm=.0; vec3 gl; float litP; vec3 warm=vec3(1.,.60,.27), cool=vec3(.42,.70,1.);
        gl=mix(vec3(.05,.085,.13),mix(vec3(.10,.05,.16),vec3(.03,.12,.12),step(.5,hs2)),step(.35,hs));
        litP=.42;
        if(sty==1){ mr=vec2(.035,.05); wm=.0; litP=.34; }            // kính liền
        else if(sty==2){ mr=vec2(.0,.27); litP=.46; }                 // băng ngang
        else if(sty==3){ mr=vec2(.24,.02); litP=.40; }                // lam dọc
        else if(sty==4){ mr=vec2(.17,.24); litP=.40; }                // chung cư
        else if(sty==5){ mr=vec2(.10,.30); litP=.22; }                // công nghiệp / megastructure
        else if(sty==6){ mr=vec2(.22,.20); litP=.36; }                // art-deco
        else { mr=vec2(.03,.10); litP=1.; }                           // 7: mặt tiền cửa hàng
        vec2 f=fract(c), id=floor(c);
        vec2 aa=fw*.75;
        vec2 e=smoothstep(mr-aa,mr+aa,f)*smoothstep(mr-aa,mr+aa,1.-f);
        float blur=clamp(px*1.9-.45,0.,1.);
        float win=mix(e.x*e.y,(1.-2.*mr.x)*(1.-2.*mr.y),blur);
        // sáng đèn: phân cấp theo khoảng cách để không nhiễu hạt
        float lv=max(0.,log2(px*2.2)); float l0=exp2(floor(lv)), l1=l0*2.;
        vec2 i0=floor(c/l0), i1=floor(c/l1);
        vec3 r0=h23(i0+seed*113.+l0), r1=h23(i1+seed*113.+l1); float lf=fract(lv);
        float act=litP*mix(.18,1.,uNight);
        float a0=smoothstep(act+.02,act-.02,r0.x), a1=smoothstep(act+.02,act-.02,r1.x);
        float lit=mix(a0,a1,lf)*step(.02,litP);
        vec3 hr=mix(r0,r1,lf);
        vec3 tone=mix(warm,cool,smoothstep(.62,.9,hr.y)); tone=mix(tone,vec3(1.,.3,.7),step(.965,hr.y));
        if(sty==1||sty==3) tone=mix(tone,cool,.45*step(.4,hs));
        float br=hr.z*hr.z; br*=br; vec3 em=tone*(.07+.75*br);
        #ifdef INTERIOR
        if(uDetail>.5 && far<190. && px<.5){
          vec3 D=normalize(vWP-cameraPosition); vec3 T=normalize(vec3(nW.z,0.,-nW.x)); vec3 d=vec3(dot(D,T),D.y,max(-dot(D,nW),.02));
          vec3 dim=sty==7?vec3(4.2,4.4,7.):vec3(3.3,3.6,5.); vec3 h=h23(id+seed*91.);
          float bay=floor(c.x/3.)+seed*7.; vec3 stn=sty==7?mix(vec3(1.,.72,.42),mix(vec3(1.,.32,.62),mix(vec3(.35,.8,1.),vec3(.95,.95,1.),step(.5,h11(bay+5.))),step(.6,h11(bay+2.))),step(.45,h11(bay)))*.85:tone;
          vec3 rc=sty==7?shop(f,d,dim,floor(c.x)+seed*13.,stn):room(f,d,dim,h,tone);
          float cur=(sty==7)?0.:step(.62,h.z)*smoothstep(.0,.02,f.x-(.62-h.x*.4)); rc=mix(rc,tone*(.42+.12*sin(f.x*70.)),cur*.85);
          float k=smoothstep(190.,110.,far)*(1.-blur);
          em=mix(em,rc*(sty==7?1.05:.16+1.05*pow(h23(id/1.+seed*113.+1.).z,3.)),k);
          lit=mix(lit,max(lit,.045),k);
        }
        #endif
        if(sty==7){ em*=1.05; if(blur>.0||far>150.) em=mix(em,vec3(.42,.26,.24)*(.6+.8*h21(id+seed)),clamp((far-120.)/60.,0.,1.)); }
        float gE=mix(.35,1.55,uNight)*lit;
        // mặt tường
        vec3 wc=base; float band=0.;
        float pn=texture2D(uNoise,vWP.xz*.021+vWP.y*.017).r;
        if(sty==5){ vec2 g=fract(c*vec2(.5,.33)); float ln=max(smoothstep(.03+fw.x,.0,g.x),smoothstep(.03+fw.y,.0,g.y))*(1.-blur); vec3 ph=h23(floor(c*vec2(.5,.33))+seed); wc*=.72+.5*ph.x*(1.-blur)+.14*blur; wc*=1.-ln*.6; bMetal=.65; bRough=.42+.25*ph.y; win*=step(.62,h23(id+seed*3.).x)*(1.-blur)+blur*.32; }
        else { wc*=.86+.28*pn; bRough=sty==1?.32:.62; bMetal=sty==1||sty==3?.55:.05; }
        if(sty==2){ float ed=smoothstep(.05,.0,abs(f.y-.27))*(1.-blur); wc*=1.-ed*.3; }
        diffuseColor.rgb=mix(wc,gl,win);
        float gv=(h21(id+seed)-.5)*(1.-blur);
        if(sty!=7&&blur<1.){ float nr=1.-blur; vec2 wf=(f-mr)/(1.-2.*mr); float rec=smoothstep(.16,.0,1.-wf.y)*.75+smoothstep(.07,.0,wf.x)*.45; diffuseColor.rgb*=1.-clamp(rec,0.,.85)*win*nr;
          float fr=smoothstep(.035+fw.x,.0,abs(abs(f.x-.5)-(.5-mr.x)))*step(mr.y-.03,f.y)*step(f.y,1.-mr.y+.03); if(mr.x>.05) diffuseColor.rgb=mix(diffuseColor.rgb,base*.35,fr*nr*.8);
          float mul=smoothstep(.02+fw.x,.0,abs(f.x-.5))*step(.1,mr.x); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05),mul*win*nr*.8);
          float sill=smoothstep(.05,.0,abs(f.y-mr.y+.045))*(1.-win)*step(.1,mr.y)*step(mr.x-.05,f.x)*step(f.x,1.05-mr.x); diffuseColor.rgb*=1.+sill*nr*.55;
          float jn=max(smoothstep(.012+fw.x,.0,min(f.x,1.-f.x)),smoothstep(.014+fw.y,.0,min(f.y,1.-f.y)))*(1.-win); diffuseColor.rgb*=1.-jn*nr*.35;
          float streak=texture2D(uNoise,vec2(c.x*.13+seed,c.y*.012)).b; diffuseColor.rgb*=1.-(1.-win)*nr*.28*smoothstep(.45,.75,streak); }
        bRough=mix(bRough,wr+.05*gv,win); bMetal=mix(bMetal,sty==6||sty==4?.55:.86,win);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.30,.36,.46),vec3(.52,.42,.55),hs)*(1.+gv*.35),win*(sty==6||sty==4?.35:.62));
        bEmis+=em*gE*win;
        // dải sáng dọc chạy trên một số toà
        if((sty==1||sty==3)&&hs>.45){ float ln=smoothstep(.10+fw.x,.02,abs(fract(c.x/9.+.5)-.5)*9.*.5)*(1.-blur*.65); float run=.35+.65*smoothstep(.75,1.,fract(c.y*.03-uTime*.16+hs)); bEmis+=mix(vec3(.1,.8,1.),vec3(1.,.15,.65),step(.72,hs))*ln*run*uNight*1.05; }
      } else if(abs(nW.y)>=.6){
        vec2 g=abs(fract(vWP.xz*.25)-.5); float ln=smoothstep(.47,.5,max(g.x,g.y))*smoothstep(220.,60.,far);
        float pn=texture2D(uNoise,vWP.xz*.03).r; diffuseColor.rgb=base*(.62+.5*pn)*(1.-ln*.35); bRough=.8;
      } else { float pn=texture2D(uNoise,vWP.xz*.04+vWP.y*.03).b; diffuseColor.rgb*=.8+.4*pn; bRough=.5; bMetal=.35; }
      // Ánh neon từ đường phố hắt ngược lên chân nhà
      { float hue=.5+.5*sin(vWP.x*.021+sin(vWP.z*.017)*2.2); vec3 sg=mix(vec3(1.,.16,.52),vec3(.08,.55,1.),smoothstep(.3,.7,hue)); sg=mix(sg,vec3(1.,.55,.2),smoothstep(.72,1.,h11(floor(vWP.x/120.)*7.+floor(vWP.z/120.)*3.1)));
        bEmis+=diffuseColor.rgb*sg*uNight*(exp(-vWP.y*.07)*.95+exp(-vWP.y*.014)*.09)*(nW.y>.6?.25:1.); }
      diffuseColor.rgb*=mix(.62,1.,smoothstep(-1.,9.,vWP.y));`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=bRough;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=bMetal;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=bEmis;`);
  });
}

/** Mặt đất: đường, vỉa hè, cỏ, cát, quảng trường + phản chiếu ướt. */
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  return patch(m, 'ground', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute float aKind; varying float vKind; varying vec3 vWP; varying vec4 vRP; uniform mat4 uReflMat;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vKind=aKind; vWP=position; vRP=uReflMat*vec4(position.x,0.,position.z,1.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying float vKind; varying vec3 vWP; varying vec4 vRP; float gR, gWet; vec3 gE; vec2 gN;
      float ln(float d,float w,float fw){ return smoothstep(w+fw,w-fw*.2,abs(d)); }`)
      .replace('#include <color_fragment>', /* glsl */ `
      vec2 P=vWP.xz; int kd=int(vKind+.5); gE=vec3(0.); gN=vec2(0.);
      vec4 n1=texture2D(uNoise,P*.013), n2=texture2D(uNoise,P*.11), n3=texture2D(uNoise,P*.63);
      float dist=length(cameraPosition-vWP); float near=smoothstep(140.,20.,dist);
      vec2 rc=(floor((P+${HALF}.)/${PITCH}.+.5))*${PITCH}.-${HALF}.; vec2 d=P-rc; // lệch so với tim đường
      bool vx=abs(d.x)<${ROAD / 2}., vz=abs(d.y)<${ROAD / 2}.;
      float fw=max(fwidth(P.x),fwidth(P.y)); vec3 col; gR=.92; gWet=0.;
      float pud=smoothstep(.50,.62,n1.r*.6+n2.g*.4);
      if(kd==0){
        col=vec3(.034,.036,.046)*(.72+.6*n3.b*near+.3*n2.r); gR=.62;
        gWet=mix(.30,1.,uWet)*mix(.55,1.,pud);
        bool cross=vx&&vz; float a=vx?d.x:d.y, b=vx?P.y:P.x; float bl=vx?d.y:d.x;
        if(!cross){
          float ed=ln(abs(a)-12.6,.07,fw); float pulse=.35+.65*smoothstep(.82,1.,fract(b*.012*(a>0.?1.:-1.)+uTime*.22));
          gE+=vec3(.05,.75,1.)*ed*pulse*mix(.35,1.8,uNight);
          float mid=ln(abs(a)-.28,.07,fw); gE+=vec3(1.,.18,.55)*mid*mix(.3,1.25,uNight);
          float dash=ln(abs(a)-6.4,.07,fw)*smoothstep(.45,.47,fract(b/9.))*smoothstep(-5.,5.,abs(bl)-18.); col=mix(col,vec3(.75),dash*.8); gE+=vec3(.5,.8,1.)*dash*uNight*.35;
          // vạch qua đường phát sáng
          float cw=smoothstep(14.4,14.6,abs(bl))*smoothstep(18.7,18.5,abs(bl))*step(abs(a),12.4); float st=smoothstep(.5-fw,.5+fw,abs(fract(a/1.7)-.5)*2.);
          col=mix(col,vec3(.72,.76,.8),cw*st*.75); gE+=vec3(.55,.9,1.)*cw*st*uNight*.32;
          // mũi tên làn
          vec2 ar=vec2(abs(abs(a)-3.3),(fract(b/60.)*60.-30.)*(a>0.?1.:-1.)); float aw=step(abs(ar.y),1.6)*step(ar.x,mix(.0,.75,clamp((1.6-ar.y)*.5,0.,1.))*step(0.,ar.y)+.13*step(ar.y,.2)); col=mix(col,vec3(.6),aw*.55*near);
          // tấm ghép công nghệ
          vec2 g=abs(fract(vec2(a/4.,b/4.))-.5); col*=1.-smoothstep(.485,.5,max(g.x,g.y))*.45*near;
        } else {
          float r=length(d); float ring=ln(r-8.5,.09,fw)+ln(r-5.,.05,fw)*.6; float sp=smoothstep(.0,1.,fract(atan(d.y,d.x)/6.283*3.-uTime*.12)); gE+=vec3(.05,.75,1.)*ring*(.25+sp*1.2)*mix(.35,1.5,uNight);
        }
      } else if(kd==1){ // cỏ
        col=mix(vec3(.030,.085,.030),vec3(.075,.13,.035),n2.r)*(.6+.8*n3.b); gR=1.;
        float fl=step(.985,h21(floor(P*2.4)))*near; col=mix(col,mix(vec3(.9,.25,.55),vec3(1.,.8,.3),h21(floor(P*2.4)+3.)),fl*.8); gE+=vec3(.1,.9,.7)*step(.992,h21(floor(P*3.1)+9.))*uNight*near*.8;
      } else if(kd==2){ // cát
        float rp=mix(.5,sin(P.y*2.2+n2.r*9.+P.x*.25)*.5+.5,near); float sn=mix(n1.g,n2.g,near*.55); col=mix(vec3(.78,.62,.46),vec3(.95,.80,.62),sn)*(.86+.12*rp*near+.18*n3.b*near); gR=1.;
        col*=.9+.2*smoothstep(.35,.65,n3.g)*near; gE+=col*uFogB*.30*(1.-uNight)*(.72+.28*rp); float wetS=smoothstep(-.55,-1.5,vWP.y); col*=mix(1.,.45,wetS); gWet=wetS*.75; gR=mix(1.,.35,wetS); gN=(vec2(n3.r,n3.g)-.5)*.3*near;
      } else { // vỉa hè / quảng trường
        float ts=kd==4?3.:1.5; vec2 g=P/ts; if(kd==4) g=mat2(.7071,-.7071,.7071,.7071)*g; vec2 id=floor(g), q=abs(fract(g)-.5); float jn=smoothstep(.47,.5,max(q.x,q.y))*smoothstep(90.,25.,dist);
        vec3 t1=(kd==4?vec3(.15,.13,.19):vec3(.16,.16,.18))*mix(1.,.62,uNight); col=t1*(.75+.35*h21(id)*near+.35*n2.r)*(1.-jn*.5); gR=.55; gWet=mix(.18,.8,uWet)*mix(.55,1.,pud); if(kd==4){ gWet=max(gWet,.75); gR=.25; float r=length(P-vec2(60.,-60.)); float ring=smoothstep(.12+fw,.0,abs(fract(r/7.)-.5)*7.-.0)*step(r,40.); gE+=mix(vec3(1.,.2,.6),vec3(.1,.8,1.),fract(r/40.-uTime*.1))*ring*(.3+uNight*1.4)*(.4+.6*sin(r*.3-uTime*2.)); }
        vec2 lc=abs(abs(d)-14.18); float cl=smoothstep(.10+fw,.03,min(lc.x,lc.y)); gE+=vec3(.05,.7,1.)*cl*mix(.05,.8,uNight);
      }
      // Quầng đèn đường (vị trí lặp nên tính giải tích, không tốn đèn thật)
      if(uNight>.02&&kd!=2){
        vec2 lp; float g=0.; float along, side;
        side=abs(abs(d.x)-11.5); along=(fract((P.y+${HALF}.)/40.)-.5)*40.; g+=exp(-(side*side+along*along)*.012);
        side=abs(abs(d.y)-11.5); along=(fract((P.x+${HALF}.)/40.)-.5)*40.; g+=exp(-(side*side+along*along)*.012);
        float hue=.5+.5*sin(P.x*.021+sin(P.y*.017)*2.2); vec3 sg=mix(vec3(1.,.16,.52),vec3(.08,.55,1.),smoothstep(.3,.7,hue));
        gE+=(col+.012)*(vec3(1.,.80,.62)*g*2.6+sg*(kd>=3?.34:.7))*uNight;
      }
      diffuseColor.rgb=col*(1.-gWet*.35); gR=mix(gR,.12,gWet*.75);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=gR;`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `totalEmissiveRadiance+=gE;
        #ifdef REFLECT
        if(uReflOn>.5&&gWet>.02){
          vec3 V=normalize(cameraPosition-vWP); float fr=.035+.965*pow(1.-max(V.y,0.),5.);
          vec2 rn=(texture2D(uNoise,P*.23).rg+texture2D(uNoise,P*.9+vec2(uTime*.02*uWet,0.)).gb-1.)*mix(.012,.022,1.-pud);
          vec2 uv=vRP.xy/vRP.w+rn*clamp(14./dist,.12,1.2); float lod=mix(3.4,.8,pud*gWet);
          vec3 rf=textureLod(uRefl,uv,lod).rgb*.44; for(int i=1;i<4;i++){ float o=float(i)*mix(.012,.003,pud)*clamp(40./dist,.3,2.); rf+=(textureLod(uRefl,uv+vec2(0.,o),lod+.6).rgb+textureLod(uRefl,uv-vec2(0.,o),lod+.6).rgb)*.093; }
          totalEmissiveRadiance+=min(rf,vec3(7.))*(fr*.95+.10*pud+.035)*gWet;
        }
        #endif`);
  });
}

export function oceanMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G }, fog: false,
    vertexShader: `varying vec3 vWP; varying vec4 vRP; uniform mat4 uReflMat; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; vRP=uReflMat*vec4(w.x,0.,w.z,1.); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vWP; varying vec4 vRP; ${GLSL_COMMON}
      vec3 wv(vec2 p,vec2 d,float f,float s,float a){ float x=dot(p,d)*f+uTime*s; return vec3(d*cos(x)*f*a,sin(x)*a); }
      void main(){
        vec3 V=cameraPosition-vWP; float dist=length(V); V/=dist; vec2 P=vWP.xz;
        float calm=max(abs(P.x),abs(P.y))<958.?.35:1.;
        vec3 w=wv(P,vec2(.8,.6),.09,.8,.34)+wv(P,vec2(-.55,.83),.16,1.1,.17)+wv(P,vec2(.98,-.2),.31,1.7,.07)+wv(P,vec2(.1,1.),.52,2.3,.035);
        float far=clamp(320./dist,.10,1.); vec2 n=w.xy*calm*far*far; float k=clamp(1.-dist/700.,.0,1.); n+=(texture2D(uNoise,P*.0031+uTime*.0011).rg-.5)*.16*(1.-k);
        n+=((texture2D(uNoise,P*.021+uTime*.006).rg+texture2D(uNoise,P*.053-uTime*.011).gb-1.)*.42+(texture2D(uNoise,P*.17+uTime*.02).rb-.5)*.24)*k*mix(.55,1.,calm);
        vec3 N=normalize(vec3(-n.x,1.,-n.y));
        float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.); fr=min(fr,.92);
        vec3 R=reflect(-V,N); R.y=abs(R.y);
        vec3 sky=mix(atmoColor(R),mix(vec3(.10,.30,.62),vec3(.03,.03,.12),uNight),smoothstep(.0,.65,R.y));
        if(uReflOn>.5){ vec2 uv=vRP.xy/vRP.w+n*clamp(9./dist,.012,.10); vec3 a=vec3(0.); for(int i=-3;i<4;i++){ float f=float(i); a+=min(textureLod(uRefl,uv+vec2(n.x*.012*f,f*.017*(1.+k)),2.).rgb,vec3(1.9)); } sky=a/7.; }
        float sh=clamp((P.y-955.)/110.,0.,1.); float inBeach=step(abs(P.x),974.)*step(900.,P.y);
        vec3 deep=mix(vec3(.006,.075,.13),vec3(.004,.010,.035),uNight), shal=mix(vec3(.05,.42,.42),vec3(.02,.08,.14),uNight);
        vec3 wc=mix(deep,shal,inBeach*(1.-sh)*.85+.12*(1.-calm)); wc+=shal*max(w.z,0.)*.35*far*far;
        float sp=pow(max(dot(R,uSunDir),0.),260.); vec3 col=mix(wc,sky,fr)+uFogB*sp*mix(5.,1.2,uNight);
        if(inBeach>.5){ float e=P.y-963.+sin(P.x*.05+uTime*.45)*3.2+sin(P.x*.21-uTime*.6)*1.1+sin(uTime*.55)*3.; float fo=texture2D(uNoise,P*.09+uTime*.01).b; float f1=smoothstep(3.2,0.,abs(e))*smoothstep(.35,.7,fo+.25); float f2=smoothstep(2.6,0.,abs(e-17.+sin(P.x*.03)*4.))*smoothstep(.5,.75,fo); col=mix(col,(uFogA*.5+.45)*mix(1.,.35,uNight),clamp(f1+f2*.7,0.,1.)*.85); }
        gl_FragColor=vec4(applyAtmo(col,-V*dist),1.);
      }`,
  });
}

/** Neon phát sáng (thanh đèn). Màu nằm trong vertex color, `w` là pha nhấp nháy. */
export function neonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G }, vertexShader: `attribute vec4 aCol; varying vec4 vC; varying vec3 vV; void main(){ vC=aCol; vec4 w=modelMatrix*vec4(position,1.); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec4 vC; varying vec3 vV; ${GLSL_COMMON} void main(){ float p=vC.w<.5?1.:(vC.w<1.5?.55+.45*sin(uTime*2.2+vV.y*.02):step(.0,sin(uTime*3.1))); vec3 c=vC.rgb*mix(.55,2.5,uNight)*p; gl_FragColor=vec4(applyAtmo(c,vV),1.); }`,
  });
}
export function signMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, map: { value: tex } }, side: THREE.DoubleSide,
    vertexShader: `attribute float aS; varying vec2 vUv; varying float vS; varying vec3 vV; void main(){ vUv=uv; vS=aS; vec4 w=modelMatrix*vec4(position,1.); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vS; varying vec3 vV; ${GLSL_COMMON} void main(){ vec4 t=texture2D(map,vUv); float fl=vS>.9?.55+.45*step(.12,h11(floor(uTime*13.)+vS*91.)):1.; vec3 c=t.rgb*t.rgb*mix(.85,2.1,uNight)*fl; gl_FragColor=vec4(applyAtmo(c,vV),1.); }`,
  });
}
/** Hologram: quét dòng, viền fresnel, nhiễu. */
export function holoMaterial(color, { skinning = false, tex = null, alpha = 0.7, glitch = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uC: { value: new THREE.Color(color) }, uC2: { value: new THREE.Color(color).offsetHSL(0.14, 0, 0.05) }, map: { value: tex }, uA: { value: alpha }, uGl: { value: glitch } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: tex ? THREE.DoubleSide : THREE.FrontSide, defines: tex ? { TEX: 1 } : {},
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vL; uniform float uTime,uGl;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){ vUv=uv; vec3 objectNormal=normal; vec3 transformed=position;
        #ifdef USE_SKINNING
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        #endif
        vec4 w=modelMatrix*vec4(transformed,1.); float g=step(.985,fract(sin(floor(uTime*9.)*12.9)*437.5)); w.x+=sin(w.y*3.+uTime*40.)*.6*g*uGl; vL=transformed; vN=normalize(mat3(modelMatrix)*objectNormal); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vN,vV,vL; varying vec2 vUv; uniform vec3 uC,uC2; uniform float uA; uniform sampler2D map; ${GLSL_COMMON}
      void main(){ vec3 V=normalize(vV); float y=vV.y+cameraPosition.y; float d=length(vV); float sc=.72+.28*sin(y*mix(5.,1.2,smoothstep(60.,400.,d))-uTime*5.); float sw=smoothstep(.93,1.,fract(y*.018-uTime*.13));
        #ifdef TEX
        vec4 t=texture2D(map,vUv); vec3 c=t.rgb*t.rgb*1.5*sc+uC*sw*.35; float a=max(t.a,.12);
        #else
        float fr=pow(1.-abs(dot(normalize(vN),V)),1.7); vec3 c=mix(uC,uC2,.5+.5*sin(y*.09+uTime*.5))*(fr*1.45+.11)*sc+uC*sw*.5; float a=1.;
        #endif
        gl_FragColor=vec4(c*uA*a*mix(.42,1.15,uNight)*exp(-d*.00045),1.); }`,
  });
}
/** Chùm sáng thể tích giả cho đèn đường, đèn pha, đèn rọi. */
export function beamMaterial(k = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uK: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN,vV; varying vec3 vC; void main(){ vUv=uv; mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
      m=modelMatrix*instanceMatrix;
      #endif
      vC=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
      vC=instanceColor;
      #endif
      vec4 w=m*vec4(position,1.); vN=normalize(mat3(m)*normal); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN,vV,vC; uniform float uK; ${GLSL_COMMON} void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float d=length(vV); float a=pow(clamp(vUv.y,0.,1.),1.6)*pow(clamp(f,0.,1.),2.2)*uK*uNight*smoothstep(1.5,9.,d)*exp(-d*.0035); gl_FragColor=vec4(vC*a,1.); }`,
  });
}
