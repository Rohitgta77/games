// HDR pipeline: scene (MSAA) -> SSAO + contact shadows -> bloom -> SSR, light shafts, DOF -> ACES, grade, FXAA.
import * as THREE from 'three';
import { U } from './materials.js';

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform sampler2D tD; uniform mat4 iP,iV,P,Vm; uniform vec2 px; varying vec2 v;
 vec3 vp(vec2 u){ float z=texture2D(tD,u).r; vec4 p=iP*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; } float hs(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    this.c = { tD: { value: null }, iP: { value: new THREE.Matrix4() }, iV: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, Vm: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } };
    const M = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.ao = M(`${DEPTH} uniform vec3 sunV; void main(){ vec3 p=vp(v); if(-p.z>220.){ gl_FragColor=vec4(1.,1.,0.,1.); return; }
      vec3 a=vp(v+vec2(px.x,0.))-p,b=p-vp(v-vec2(px.x,0.)),c=vp(v+vec2(0.,px.y))-p,d=p-vp(v-vec2(0.,px.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
      float r0=hs(gl_FragCoord.xy)*6.283,o=0.,R=.9; float sr=R*P[1][1]*.5/-p.z; sr=clamp(sr,.004,.16);
      for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.; float an=r0+f*15.1; vec2 u=v+vec2(cos(an)*px.y/px.x*0.+cos(an)*(px.x/px.y),sin(an))*sr*f; vec3 q=vp(u)-p; float l=length(q); o+=max(dot(q,n)/max(l,.001)-.09,0.)*smoothstep(R*1.8,0.,l); }
      float ao=clamp(1.-o*.24,0.,1.); float cs=1.; vec3 s=p+n*.03; float st=.045*max(1.,-p.z*.12); // contact shadow march
      if(-p.z<45.) for(int i=1;i<=7;i++){ vec3 q=s+sunV*st*(float(i)-hs(gl_FragCoord.yx)*.8); vec4 h=P*vec4(q,1.); vec2 u=h.xy/h.w*.5+.5; float dz=vp(u).z-q.z; if(dz>.015&&dz<.28){ cs=.58; break; } }
      gl_FragColor=vec4(ao,cs,-p.z/220.,1.); }`, { ...this.c, sunV: { value: new THREE.Vector3() } });
    this.blur = M('uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec4 c=texture2D(t,v); vec2 s=c.rg; float w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=texture2D(t,v+d*float(i)); float k=smoothstep(.012,0.,abs(q.b-c.b)/max(c.b,.02)*.1); s+=q.rg*k; w+=k; } gl_FragColor=vec4(s/w,c.b,1.); }', { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.down = M('uniform sampler2D t; uniform vec2 d; uniform float th; varying vec2 v; vec3 s(vec2 o){ vec3 c=min(texture2D(t,v+o*d).rgb,vec3(24.)); if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,l); } return c; } void main(){ gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.))+s(vec2(0.))*2.)/6.,1.); }', { t: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = M('uniform sampler2D t; uniform vec2 d; uniform float k; varying vec2 v; void main(){ vec3 c=texture2D(t,v).rgb*4.; c+=(texture2D(t,v+vec2(d.x,0.)).rgb+texture2D(t,v-vec2(d.x,0.)).rgb+texture2D(t,v+vec2(0.,d.y)).rgb+texture2D(t,v-vec2(0.,d.y)).rgb)*2.; c+=texture2D(t,v+d).rgb+texture2D(t,v-d).rgb+texture2D(t,v+vec2(d.x,-d.y)).rgb+texture2D(t,v+vec2(-d.x,d.y)).rgb; gl_FragColor=vec4(c/16.*k,1.); }', { t: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.comp = M(`#define AO ${q.ao}\n#define SSR ${q.ssr}\n#define SHAFT ${q.shafts}\n#define DOF ${q.dof}\n${DEPTH} uniform sampler2D tC,tB,tAO,uNoise; uniform vec3 sunS,sunC,cam,grade; uniform float uWet,uNight,uTime,expo,focus,dof,fade,hurt;
      vec3 aces(vec3 x){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
      vec3 scene(vec2 u){ vec3 c=texture2D(tC,u).rgb;
      #if AO
       vec4 a=texture2D(tAO,u); float z=texture2D(tD,u).r; if(z<1.) c*=a.r*mix(1.,a.g,(1.-uNight)*(1.-uWet*.8));
      #endif
       return c; }
      void main(){ float z=texture2D(tD,v).r; vec3 p=vp(v); vec3 c=scene(v);
      #if SSR
       if(uWet>.05&&z<1.&&-p.z<90.){ vec3 w=(iV*vec4(p,1.)).xyz; if(w.y<.07&&w.y>-.05){ vec4 N=texture2D(uNoise,w.xz*.013),M=texture2D(uNoise,w.xz*.11); float pud=smoothstep(.5,.68,N.r*.55+M.r*.3+N.a*.2);
         vec3 nv=normalize(mat3(Vm)*normalize(vec3((M.g-.5)*.04,1.,(M.b-.5)*.04))),d=normalize(p),r=reflect(d,nv); float fr=.04+.96*pow(1.-max(dot(-d,nv),0.),5.); float s=.25; vec3 q=p; bool hit=false; vec2 hu;
         for(int i=0;i<26;i++){ q+=r*s; s*=1.17; vec4 h=P*vec4(q,1.); hu=h.xy/h.w*.5+.5; if(hu.x<0.||hu.x>1.||hu.y<0.||hu.y>1.) break; float dz=vp(hu).z-q.z; if(dz>0.&&dz<s*2.2+.3){ hit=true; break; } }
         if(hit){ vec2 e=smoothstep(vec2(0.),vec2(.12),hu)*smoothstep(vec2(1.),vec2(.88),hu); c=mix(c,texture2D(tC,hu).rgb,e.x*e.y*clamp(fr*1.5+.05,0.,.85)*mix(.3,1.,pud)*uWet); } } }
      #endif
      #if DOF
       if(dof>0.){ float co=clamp(abs(-p.z-focus)/max(focus,1.)*dof,0.,1.)*(z<1.||dof>.5?1.:.6); if(co>.04){ vec3 s=c; float w=1.; for(int i=0;i<18;i++){ float f=float(i)+.5,a=f*2.4,r=sqrt(f/18.)*co*9.; vec2 u=v+vec2(cos(a),sin(a))*r*px; vec3 k=min(scene(u),vec3(14.)); s+=k; w+=1.; } c=s/w; } }
      #endif
       c+=texture2D(tB,v).rgb*mix(.07,.12,uNight);
      #if SHAFT
       if(sunS.z>0.){ vec2 d=(sunS.xy-v)/14.; vec2 u=v+d*hs(gl_FragCoord.xy); float s=0.; for(int i=0;i<14;i++){ s+=step(1.,texture2D(tD,u).r)*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); u+=d; } float l=length((sunS.xy-v)*vec2(px.y/px.x,1.)); c+=sunC*s/14.*.2*sunS.z*smoothstep(1.1,0.,l); }
      #endif
       c*=expo; c=aces(c); // filmic grade: warm highlights, cool shadows, gentle contrast
       float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.1); c+=mix(vec3(-.008,.002,.016),vec3(.018,.006,-.014),smoothstep(0.,.75,l))*grade.x; c=mix(c,c*c*(3.-2.*c),.16);
       vec2 q=v-.5; c*=1.-dot(q,q)*.5; c=mix(c,vec3(.45,.02,.02),hurt*dot(q,q)*1.7); c+=(hs(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.018; c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c*fade,1.); }`,
      { ...this.c, tC: { value: null }, tB: { value: null }, tAO: { value: null }, uNoise: U.uNoise, uWet: U.uWet, uNight: U.uNight, uTime: U.uTime, sunS: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, cam: { value: new THREE.Vector3() }, grade: { value: new THREE.Vector3(1, 0, 0) }, expo: { value: 1.3 }, focus: { value: 10 }, dof: { value: 0 }, fade: { value: 1 }, hurt: { value: 0 } });
    this.fxaa = M(`uniform sampler2D t; uniform vec2 px; varying vec2 v; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); } void main(){ vec3 m=texture2D(t,v).rgb; float a=L(texture2D(t,v+vec2(-1.,-1.)*px).rgb),b=L(texture2D(t,v+vec2(1.,-1.)*px).rgb),c=L(texture2D(t,v+vec2(-1.,1.)*px).rgb),d=L(texture2D(t,v+px).rgb),e=L(m);
      float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); vec3 o=m; if(hi-lo>max(.04,hi*.1)){ vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078125),k=1./(min(abs(g.x),abs(g.y))+r); g=clamp(g*k,-8.,8.)*px; vec3 A=.5*(texture2D(t,v+g*(1./3.-.5)).rgb+texture2D(t,v+g*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,v-g*.5).rgb+texture2D(t,v+g*.5).rgb); float lb=L(B); o=lb<lo||lb>hi?A:B; }
      else { vec3 s=texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb; o=clamp(m+(m-s*.25)*.28,0.,1.); } gl_FragColor=vec4(o,1.); }`, { t: { value: null }, px: this.c.px });
  }
  size(w, h) {
    this.rts?.forEach(t => t.dispose()); const H = THREE.HalfFloatType, mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: H, depthBuffer: false, ...o });
    const D = new THREE.DepthTexture(w, h); D.type = THREE.UnsignedIntType; this.main = mk(w, h, { depthBuffer: true, samples: this.q.msaa, depthTexture: D }); this.a1 = mk(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.a2 = mk(w / 2, h / 2, { type: THREE.UnsignedByteType });
    this.b = []; let a = w / 2, b = h / 2; for (let i = 0; i < 5; i++) { this.b.push(mk(a, b)); a /= 2; b /= 2; } this.ldr = mk(w, h, { type: THREE.UnsignedByteType }); this.rts = [this.main, this.a1, this.a2, this.ldr, ...this.b]; this.c.px.value.set(1 / w, 1 / h); this.w = w; this.h = h;
  }
  pass(m, rt, clear = true) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.autoClear = clear; this.r.render(this.sc, this.cam); this.r.autoClear = true; }
  render(scene, cam, sunOn) {
    const r = this.r, c = this.c, m = this.comp.uniforms; r.setRenderTarget(this.main); r.render(scene, cam); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    c.tD.value = this.main.depthTexture; c.iP.value.copy(cam.projectionMatrixInverse); c.P.value.copy(cam.projectionMatrix); c.iV.value.copy(cam.matrixWorld); c.Vm.value.copy(cam.matrixWorldInverse);
    if (this.q.ao) { this.ao.uniforms.sunV.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse); this.pass(this.ao, this.a1); const u = this.blur.uniforms; u.t.value = this.a1.texture; u.d.value.set(2 / this.w, 0); this.pass(this.blur, this.a2); u.t.value = this.a2.texture; u.d.value.set(0, 2 / this.h); this.pass(this.blur, this.a1); m.tAO.value = this.a1.texture; }
    let src = this.main; this.b.forEach((t, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.d.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : 1.15; this.pass(this.down, t); src = t; });
    for (let i = 4; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.b[i].texture; u.d.value.set(1 / this.b[i].width, 1 / this.b[i].height); u.k.value = 1; this.pass(this.up, this.b[i - 1], false); }
    const s = U.uSunDir.value.clone().multiplyScalar(500).add(cam.position), f = U.uSunDir.value.clone().transformDirection(cam.matrixWorldInverse); s.project(cam); m.sunS.value.set(s.x * .5 + .5, s.y * .5 + .5, f.z < -.15 ? sunOn : 0);
    m.tC.value = this.main.texture; m.tB.value = this.b[0].texture; m.cam.value.copy(cam.position); this.pass(this.comp, this.ldr); this.fxaa.uniforms.t.value = this.ldr.texture; this.pass(this.fxaa, null);
  }
}
