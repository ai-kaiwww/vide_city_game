/** Gương thành phố dùng chung cho kính nhà, sơn xe và kính xe. Chèn sau GLSL_COMMON. */
export const MIRROR_GLSL = /* glsl */ `
      // Phản chiếu trong kính: dò tia trên bản đồ độ cao thành phố, trúng nhà thì tô mặt tiền, trượt thì lấy trời mây
      vec3 skyMirror(vec3 R){
        float y=max(R.y,0.); vec3 c=mix(atmoColor(R),uMidC,smoothstep(0.,.26,y)); c=mix(c,mix(uMidC,uZenC,mix(.42,1.,uNight)),smoothstep(.14,.9,y)); vec2 q=R.xz/(y+.16);
        float n=texture2D(uNoise,q*.055+uTime*.0006).r*.62+texture2D(uNoise,q*.17).g*.38; float k=smoothstep(.47,.66,n)*smoothstep(.02,.2,y); vec3 cl=mix(vec3(1.10),uFogA*.55+.05,uNight);
        return mix(c,cl,k*.85)+uSunLit*.6*pow(max(dot(R,uSunDir),0.),420.);
      }
      vec3 mirrorCity(vec3 o, vec3 R){
        vec3 sky=skyMirror(R); float t=9.,pt=0.; vec3 q=o; float H=0.; bool hit=false;
        for(int i=0;i<11;i++){ q=o+R*t; if(q.y<0.){ hit=true; H=0.; break; } if(q.y>900.) break; H=textureLod(uCity,cityUV(q.xz),i<4?0.:1.).r; if(q.y<H-1.){ hit=true; break; } pt=t; t*=1.42; }
        if(!hit) return sky;
        for(int i=0;i<4;i++){ float m=(pt+t)*.5; q=o+R*m; float h=textureLod(uCity,cityUV(q.xz),0.).r; if(q.y<max(h-1.,0.)){ t=m; H=h; } else pt=m; }
        q=o+R*t; float sun=citySun(q-R*5.,vec3(0.)); vec3 c;
        if(H<2.||q.y<.6){ c=vec3(.20,.24,.30)*(uSunLit*.24*sun+uMidC*.55+.02); }
        else { vec2 Rh=normalize(R.xz); float nl=max(-dot(Rh,normalize(uSunDir.xz))*length(uSunDir.xz),0.); float cell=h21(floor(q.xz/46.)); float g=clamp(q.y/max(H,1.),0.,1.); vec3 wall=mix(vec3(.42,.68,.96),vec3(.95,.97,1.),mix(.35,1.,cell>.35?g:1.-g));
          float fl=fract(q.y/3.6), wd=fract((q.x+q.z)/3.3), fd=exp(-t*.006); float w=mix(.5,step(.3,fl)*step(.16,wd),fd); vec3 gl=mix(vec3(.10,.28,.52),sky*.7,.5); c=mix(wall*(uSunLit*.30*sun*(nl+.12)+uMidC*.5+uBounce*.35+.015),gl,w*.62);
          c+=mix(vec3(1.,.82,.6),vec3(.6,.84,1.),cell)*uNight*step(.62,h21(floor(vec2(q.y/3.6,(q.x+q.z)/3.3))))*.5*w; }
        return applyAtmo(c,R*t*1.2);
      }
`;
