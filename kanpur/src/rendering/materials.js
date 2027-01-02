// Shared PBR materials. All city surfaces sample one texture array, so a whole chunk is a single draw call.
import * as THREE from 'three';
import { FIELD } from '../core/config.js';
import { rng } from '../core/util.js';

// layer index: [file, metres per tile, albedo gain so vertex tints read correctly]
const LAYERS = [['asphalt_02', 5, 1.15], ['concrete_pavers_02', 2.4, 1.5], ['concrete_wall_006', 3.5, 2.6], ['corrugated_iron_02', 2, 2.4], ['dirt_floor', 4, .8], ['gravel_concrete', 1.6, 1.1], ['marble_01', 2.2, 1.35], ['painted_plaster_wall', 3, 1.65], ['red_brick_03', 1.5, 1.6], ['red_sandstone_wall', 2.4, 1.7], ['rusty_metal_shutter', 2, 1.9], ['white_rough_plaster', 2.6, 1.15], ['wood_planks', 2, 1.5], ['worn_plaster_wall', 3, 2.2]];
export const L = { asphalt: 0, pavers: 1, concrete: 2, tin: 3, dirt: 4, gravel: 5, marble: 6, plaster: 7, brick: 8, stone: 9, shutter: 10, peel: 11, wood: 12, worn: 13, flat: 14, metal: 15, far: 20 };

export const U = { // uniforms shared by every material
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogCol: { value: new THREE.Color(.7, .75, .8) }, uFogSun: { value: new THREE.Color(1, .8, .6) },
  uFogDen: { value: .0016 }, uNoise: { value: null }, uField: { value: null }, uLamp: { value: null }, tA: { value: null }, tB: { value: null }, uF: { value: new THREE.Vector3(FIELD.x0, FIELD.z0, 1 / FIELD.size) },
};

async function pixels(url, n) {
  const im = await createImageBitmap(await (await fetch(url)).blob()), c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, n, n); im.close(); return g.getImageData(0, 0, n, n).data;
}
export async function loadTextures(n, aniso, progress) {
  const dir = n <= 512 ? 'assets/textures/512/' : 'assets/textures/', N = 16, sz = n * n * 4, A = new Uint8Array(sz * N), B = new Uint8Array(sz * N); let done = 0;
  await Promise.all(LAYERS.map(async ([f], i) => {
    const arm = f === 'gravel_concrete' ? 'concrete_wall_006' : f;
    const [d, nn, a] = await Promise.all([pixels(`${dir}${f}_diff.jpg`, n), pixels(`${dir}${f}_nor_gl.jpg`, n), pixels(`${dir}${arm}_arm.jpg`, n)]), o = i * sz;
    for (let k = 0; k < sz; k += 4) { const r = o + (n - 1 - (k / 4 / n | 0)) * n * 4 + (k / 4 % n) * 4; A[r] = d[k]; A[r + 1] = d[k + 1]; A[r + 2] = d[k + 2]; A[r + 3] = a[k + 1]; B[r] = nn[k]; B[r + 1] = nn[k + 1]; B[r + 2] = a[k]; B[r + 3] = a[k + 2]; }
    progress(++done / LAYERS.length);
  }));
  for (const [i, ro, me] of [[14, 120, 0], [15, 95, 255]]) for (let k = i * sz; k < (i + 1) * sz; k += 4) { A[k] = A[k + 1] = A[k + 2] = 255; A[k + 3] = ro; B[k] = B[k + 1] = 128; B[k + 2] = 255; B[k + 3] = me; }
  for (const [u, d, s] of [['tA', A, THREE.SRGBColorSpace], ['tB', B, THREE.NoColorSpace]]) {
    const t = new THREE.DataArrayTexture(d, n, n, N); t.format = THREE.RGBAFormat; t.colorSpace = s; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; U[u].value = t;
  }
  // tileable value noise, four octaves in four channels
  const M = 256, nd = new Uint8Array(M * M * 4), R = rng(5);
  for (let c = 0; c < 4; c++) { const P = [8, 16, 32, 64][c], v = Array.from({ length: P * P }, () => R()); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const fx = x / M * P, fy = y / M * P, i = fx | 0, j = fy | 0, s = t => t * t * (3 - 2 * t), a = s(fx - i), b = s(fy - j), q = (p, r) => v[(r % P) * P + p % P]; nd[(y * M + x) * 4 + c] = 255 * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); } }
  const t = new THREE.DataTexture(nd, M, M); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uNoise.value = t;
}
export function setField(data) { const t = new THREE.DataTexture(data, FIELD.res, FIELD.res); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uField.value = t; }
/** Bakes every street lamp and lit shop into one light map, so hundreds of lights cost one texture read. */
export function setLamps(list) {
  const n = 1024, s = FIELD.size / n, f = new Float32Array(n * n * 3);
  for (const l of list) { const r = l.r, i0 = Math.max(0, (l.x - r - FIELD.x0) / s | 0), i1 = Math.min(n - 1, (l.x + r - FIELD.x0) / s | 0), j0 = Math.max(0, (l.z - r - FIELD.z0) / s | 0), j1 = Math.min(n - 1, (l.z + r - FIELD.z0) / s | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(FIELD.x0 + (i + .5) * s - l.x, FIELD.z0 + (j + .5) * s - l.z) / r; if (d >= 1) continue; const a = (1 - d) ** 2 * l.i; for (let c = 0; c < 3; c++) f[(j * n + i) * 3 + c] += l.c[c] * a; } }
  const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, Math.sqrt(f[i * 3 + c] / 4) * 255); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLamp.value = t;
}

const HEAD = /* glsl */`
uniform float uTime,uNight,uWet,uFogDen; uniform vec3 uSunDir,uFogCol,uFogSun,uF; uniform sampler2D uNoise,uField,uLamp;
varying vec3 vFP;
vec3 gW,gV; // world position, camera-to-point vector
float gAO=1.;
vec3 lampAt(vec3 p){ vec3 l=texture2D(uLamp,(p.xz-uF.xy)*uF.z).rgb; return l*l*4.*uNight*smoothstep(13.,1.,p.y); }
vec3 perturb(vec3 n,vec3 p,vec2 uv,vec2 t){ vec3 a=dFdx(p),b=dFdy(p); vec2 c=dFdx(uv),d=dFdy(uv); vec3 e=cross(b,n),f=cross(n,a); vec3 T=e*c.x+f*d.x,B=e*c.y+f*d.y; float m=max(dot(T,T),dot(B,B)); float s=m==0.?0.:inversesqrt(m); return normalize(T*s*t.x+B*s*t.y+n*sqrt(max(.05,1.-dot(t,t)))); }
`;
const FOG = /* glsl */`
{ float d=length(gV); vec3 v=gV/max(d,.001); float h0=max(cameraPosition.y,0.),k=.016; float dy=gV.y; float hf=exp(-h0*k)*(abs(dy)>.5?(1.-exp(-dy*k))/(dy*k):1.);
 float f=1.-exp(-d*uFogDen*clamp(hf,0.,1.6)); float s=pow(max(dot(v,uSunDir),0.),6.); gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uFogCol,uFogSun,s*.75),f); }
`;
/** Adds shared uniforms, height fog and baked lamp light to a standard material. Extra hooks customise the surface. */
export function patch(mat, { vPars = '', vMain = '', vNormal = '', fPars = '', surf = '', emis = '', uniforms = {}, key = '', noLamp = false } = {}) {
  mat.fog = false;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFP;\n${vPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vNormal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`).replace('#include <fog_vertex>', 'vFP=mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${fPars}`)
      .replace('void main() {', 'void main() {\n gV=vFP*mat3(viewMatrix); gW=cameraPosition+gV;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${surf}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emis}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*gAO;
        ${noLamp ? '' : 'reflectedLight.directDiffuse+=diffuseColor.rgb*lampAt(gW)*(.55+.45*(vec4(normal,0.)*viewMatrix).y)*mix(.6,1.,gAO);'}`)
      .replace('#include <fog_fragment>', FOG);
  };
  mat.customProgramCacheKey = () => key || mat.type;
  return mat;
}
// the surface hook runs after roughness/metalness are declared, so they can be overwritten there
const CITY_V = `attribute vec4 aCol; attribute vec4 aL; varying vec4 vC; varying vec2 vT; flat varying float vL; varying float vE;`;
const CITY_VM = `vC=vec4(pow(aCol.rgb,vec3(2.2)),aCol.a); vT=uv; vL=aL.x; vE=aL.y/255.;`;
const arr = k => `float[16](${LAYERS.map(l => (k === 1 ? 1 / l[k] : l[k]).toFixed(4)).concat(['1.0', '1.0']).join(',')})`;

export function cityMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  return patch(m, {
    key: 'city', vPars: CITY_V, vMain: CITY_VM,
    fPars: `precision highp sampler2DArray; uniform sampler2DArray tA,tB; varying vec4 vC; varying vec2 vT; flat varying float vL; varying float vE; const float SC[16]=${arr(1)}; const float GA[16]=${arr(2)}; vec3 gEm=vec3(0.);
      float h21(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p+33.33); return fract(p.x*p.y*17.); }`,
    surf: `
    gAO=vC.a*mix(.58,1.,smoothstep(-1.,8.,gW.y));
    if(vL>19.){ // distant building: procedural window grid
      vec2 c=vec2(vT.x/2.9,vT.y/3.25),f=fract(c),id=floor(c); float wn=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.78)*step(.02,vT.y); float n=texture2D(uNoise,gW.xz*.02+gW.y*.01).r;
      diffuseColor.rgb=vC.rgb*(.75+.4*n)*mix(1.,.16,wn); roughnessFactor=mix(.92,.25,wn); metalnessFactor=0.; gEm=wn*step(.62,h21(id+floor(vC.rg*91.)))*vec3(1.,.72,.38)*uNight*.8;
    } else {
      int li=int(vL+.5); vec2 q=vT*SC[li]; vec4 a=texture(tA,vec3(q,float(li))),b=texture(tB,vec3(q,float(li)));
      vec3 al=a.rgb*GA[li]*vC.rgb; float n=texture2D(uNoise,vec2(gW.x+gW.z,gW.y*.6)*.045).r,n2=texture2D(uNoise,vec2(gW.x-gW.z,gW.y*.25)*.16).g;
      float wall=step(6.5,vL)*step(vL,13.5); // dust low down, rain streaks above
      float low=smoothstep(1.9,0.,gW.y)*wall; al=mix(al,vec3(.16,.125,.09)*(.6+a.r),low*(.3+.5*n)); al*=mix(1.,.5+.62*smoothstep(.2,.75,n2*.6+n*.5),wall*.75);
      diffuseColor.rgb=al; roughnessFactor=a.a; metalnessFactor=b.a*step(1.5,abs(vL-float(${L.shutter})))+b.a*.25*(1.-step(1.5,abs(vL-float(${L.shutter})))); gAO*=mix(1.,b.b,.8);
      vec3 wn=(vec4(normal,0.)*viewMatrix).xyz; float w=uWet*smoothstep(.3,.9,wn.y); roughnessFactor=mix(roughnessFactor,.16,w*.85); diffuseColor.rgb*=1.-.4*uWet*(.35+.65*smoothstep(.0,.9,wn.y));
      normal=perturb(normal,-vViewPosition,q,(b.rg*2.-1.)*(1.-w*.7)); gEm=vC.rgb*vE*(.05+4.*uNight);
    }`,
    emis: 'totalEmissiveRadiance+=gEm;',
  });
}
export function atlasMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
  return patch(m, {
    key: 'atlas', vPars: CITY_V + 'uniform float uTime;', vMain: CITY_VM + 'if(aL.z>1.){ float s=aL.z/255.*sin(uTime*2.6+position.x*1.7+position.z*1.3+position.y); transformed.x+=s*.35; transformed.z+=s*.22; }', uniforms: { tAt: { value: tex } },
    fPars: 'uniform sampler2D tAt; varying vec4 vC; varying vec2 vT; flat varying float vL; varying float vE; vec3 gEm;',
    surf: `vec4 t=texture2D(tAt,vT); if(t.a<.45) discard; gAO=vC.a*mix(.6,1.,smoothstep(-1.,8.,gW.y)); diffuseColor.rgb=t.rgb*vC.rgb; float lu=dot(t.rgb,vec3(.33));
      roughnessFactor=vL>.5?mix(.12,.8,smoothstep(.02,.2,lu)):.72; metalnessFactor=0.; gEm=t.rgb*vC.rgb*vE*(.06+2.3*uNight);
      if(vL>.5&&vE>.01) gEm=vec3(1.,.66,.32)*vE*uNight*(.35+.9*smoothstep(.3,.02,lu));`,
    emis: 'totalEmissiveRadiance+=gEm;',
  });
}
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  return patch(m, {
    key: 'ground', fPars: `precision highp sampler2DArray; uniform sampler2DArray tA,tB;
      vec4 sA(vec2 p,float l,float s){ return mix(texture(tA,vec3(p*s,l)),texture(tA,vec3(p.yx*s*.37+.31,l)),.38); }`,
    surf: `
    vec2 p=gW.xz; vec4 N=texture2D(uNoise,p*.013),N2=texture2D(uNoise,p*.11); vec4 F=texture2D(uField,(p-uF.xy)*uF.z);
    float wob=(N2.g-.5)*.35+(N2.a-.5)*.15; float rd=(.5-F.r)*16.+wob,pv=(.5-F.g)*16.+wob*.5,rl=(.5-F.b)*16.+wob*3.;
    float road=smoothstep(.06,-.06,rd),pave=smoothstep(.08,-.08,pv),rail=smoothstep(.6,-.6,rl),main=smoothstep(.35,.65,F.a);
    vec4 as=sA(p,0.,.2); vec4 pa=sA(p,1.,.42); vec4 di=sA(p,4.,.25); vec4 co=sA(p,2.,.28); vec4 gr=sA(p,5.,.6);
    vec3 dirt=mix(vec3(dot(di.rgb,vec3(.33))),di.rgb,.42)*vec3(.8,.75,.68)*(.55+.6*N.r); float ro=.95;
    vec3 asph=as.rgb*(.62+.55*N.g); asph=mix(asph,asph*.45,smoothstep(.66,.8,N.b*.6+N2.r*.45)*.6); // tar patches and oil
    vec3 lane=mix(co.rgb*2.1,pa.rgb*1.05,smoothstep(.42,.55,N.r))*vec3(.78,.76,.72)*(.6+.5*N.g);
    vec3 rc=mix(lane,asph,main); float dust=smoothstep(-2.2,0.,rd)*(.35+.5*N2.r); rc=mix(rc,dirt*.95,dust*.62);
    vec3 pc=mix(mix(vec3(dot(pa.rgb,vec3(.33))),pa.rgb,.5)*vec3(1.25,1.2,1.12)*(.65+.5*N.g),dirt,smoothstep(.52,.7,N.a*.5+N2.b*.5)*.7);
    vec3 c=mix(dirt,pc,pave); c=mix(c,gr.rgb*vec3(.42,.38,.35)*(.5+N2.a),rail); c=mix(c,rc,road*(1.-rail*.6));
    c*=1.-.55*smoothstep(.2,0.,abs(rd-.1))*(1.-rail); c*=1.-.4*smoothstep(.16,0.,abs(pv))*(1.-road); // drain lines
    ro=mix(.94,mix(.82,as.a,main),road);
    float pud=smoothstep(.56,.68,N.r*.55+N2.r*.3+N.a*.2)*(1.-rail)*(.4+.6*road); float w=uWet*mix(.45,1.,pud); c*=1.-.45*uWet-.12*w; ro=mix(ro,mix(.32,.03,pud),uWet);
    diffuseColor.rgb=c; roughnessFactor=ro; metalnessFactor=0.;
    float li=rail>.5?5.:road>.5?(main>.5?0.:N.r>.48?1.:2.):pave>.5?1.:4.; float sc=rail>.5?.6:road>.5?(main>.5?.2:N.r>.48?.42:.28):pave>.5?.42:.25;
    vec2 nn=texture(tB,vec3(p*sc,li)).rg*2.-1.; nn*=(1.-w); nn+=uWet*pud*vec2(sin(uTime*3.+p.x*9.),cos(uTime*2.6+p.y*9.))*.012; vec3 wn=normalize(vec3(nn.x,1.,-nn.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
    gAO=mix(.72,1.,smoothstep(3.,-3.,rd)*main);`,
  });
}
