// Skinned people, cows and dogs. Bone matrices live in a texture, so each body type is one draw call.
import * as THREE from 'three';
import { patch } from '../rendering/materials.js';
import { rgb } from '../core/geo.js';

// bones: 0 hips 1 spine 2 chest 3 head | 4-6 left arm | 7-9 right arm | 10-12 left leg | 13-15 right leg
const PAR = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14], NB = 16, COLS = NB * 3 + 4;
const HUMAN = [[0, .96, 0], [0, 1.08, 0], [0, 1.28, 0], [0, 1.5, 0], [.185, 1.42, 0], [.205, 1.15, -.01], [.215, .9, .01], [-.185, 1.42, 0], [-.205, 1.15, -.01], [-.215, .9, .01], [.09, .93, 0], [.095, .5, .005], [.1, .08, -.02], [-.09, .93, 0], [-.095, .5, .005], [-.1, .08, -.02]];
const BEAST = [[0, 1.05, -.5], [0, 1.1, 0], [0, 1.1, .4], [0, 1.2, .72], [.17, .95, .42], [.17, .52, .42], [.17, .1, .42], [-.17, .95, .42], [-.17, .52, .42], [-.17, .1, .42], [.17, .95, -.55], [.17, .52, -.58], [.17, .1, -.55], [-.17, .95, -.55], [-.17, .52, -.58], [-.17, .1, -.55]];
// parts: 0 skin 1 top 2 bottom 3 accent 4 hair 5 shoe 6 eye white 7 dark

class Skin {
  constructor() { this.p = []; this.b = []; this.i = []; this.n = 0; }
  /** Rings: {c:[x,y,z], r:[rx,rz], b:[boneA,boneB,weightB], pow}. Axis may be any direction; rings lie in the plane given by u,v. */
  loft(rings, seg, part, o = {}) {
    const u = o.u || [1, 0, 0], v = o.v || [0, 0, 1], s0 = this.n;
    for (const R of rings) for (let s = 0; s < seg; s++) { const t = s / seg * 6.28318, pw = R.pow || 1, c = Math.cos(t), d = Math.sin(t), x = Math.sign(c) * Math.abs(c) ** pw * R.r[0], z = Math.sign(d) * Math.abs(d) ** pw * R.r[1] * (d > 0 && R.f ? R.f : 1); this.p.push(R.c[0] + u[0] * x + v[0] * z, R.c[1] + u[1] * x + v[1] * z, R.c[2] + u[2] * x + v[2] * z); this.b.push(R.b[0], R.b[1] ?? R.b[0], (R.b[2] || 0), part); this.n++; }
    for (let k = 1; k < rings.length; k++) for (let s = 0; s < seg; s++) { const a = s0 + (k - 1) * seg + s, b = s0 + (k - 1) * seg + (s + 1) % seg, c = a + seg, d = b + seg; o.flip ? this.i.push(a, b, d, a, d, c) : this.i.push(a, d, b, a, c, d); }
    for (const [k, f] of [[0, 1], [rings.length - 1, 0]]) { const R = rings[k], c = this.n; this.p.push(...R.c); this.b.push(R.b[0], R.b[1] ?? R.b[0], R.b[2] || 0, part); this.n++; for (let s = 0; s < seg; s++) { const a = s0 + k * seg + s, b = s0 + k * seg + (s + 1) % seg; (!!f !== !!o.flip) ? this.i.push(c, a, b) : this.i.push(c, b, a); } }
  }
  ball(c, r, bone, part, seg = 6, o = {}) { const R = [], n = Math.max(3, seg * .7 | 0); for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i + .001) / (n + .002) * Math.PI; R.push({ c: [c[0], c[1] + Math.sin(t) * r[1], c[2]], r: [Math.cos(t) * r[0], Math.cos(t) * r[2]], b: [bone] }); } this.loft(R, seg, part, o); }
  geo(mod) {
    if (mod) for (let i = 0; i < this.n; i++) mod(this.p, i * 3, this.b[i * 4 + 3]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(this.b), 4)); g.setIndex(this.i); g.computeVertexNormals();
    // make sure normals face outwards from the local limb axis
    const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k of ['position', 'normal', 'aB']) ig.setAttribute(k, g.attributes[k]); return ig;
  }
}
function body(kind, hi) {
  const S = new Skin(), n = hi ? 16 : 9, m = hi ? 12 : 7, fem = kind === 'saree', kur = kind === 'kurta', T = 1, B = kur ? 2 : 2;
  const w = fem ? .88 : 1, ring = (y, rx, rz, b, z = 0, f, pow = .86) => ({ c: [0, y, z], r: [rx * w, rz], b, f, pow });
  if (!fem) S.loft([ring(.86, .158, .108, [0]), ring(.95, .17, .115, [0]), ring(1.03, .162, .108, [0, 1, .5])], n, B); // hips
  S.loft([ring(fem ? 1 : .98, .166, .114, [0, 1, .3]), ring(1.06, fem ? .14 : .165, .112, [1], 0), ring(1.17, fem ? .148 : .172, .113, [1, 2, .5], .003, 1.05), ring(1.3, .188, .12, [2], .004, fem ? 1.35 : 1.14), ring(1.39, .196, .112, [2], 0, 1.05), ring(1.445, .165, .088, [2], -.006), ring(1.485, .085, .066, [2, 3, .3], -.008, 1, 1)], n, T);
  if (kur) S.loft([ring(1.06, .168, .117, [0]), ring(.9, .185, .135, [0]), ring(.72, .2, .15, [0]), ring(.56, .212, .158, [0])].reverse(), n, T);
  if (fem) { S.loft([ring(.07, .2, .17, [0], .01), ring(.3, .185, .155, [0], .01), ring(.6, .185, .15, [0], .005), ring(.85, .19, .145, [0]), ring(1, .165, .12, [0, 1, .4])], n, B); S.loft([{ c: [-.12, .96, .08], r: [.06, .07], b: [0, 1, .5] }, { c: [-.05, 1.14, .115], r: [.07, .03], b: [1] }, { c: [.06, 1.3, .145], r: [.085, .03], b: [2] }, { c: [.14, 1.45, .03], r: [.07, .06], b: [2] }, { c: [.12, 1.3, -.13], r: [.1, .03], b: [2] }, { c: [.1, 1, -.15], r: [.12, .025], b: [1] }, { c: [.09, .68, -.16], r: [.13, .02], b: [0] }], 7, 3); }
  else S.loft([ring(1, .168, .116, [0, 1, .4]), ring(1.035, .168, .116, [0, 1, .4])], n, 7); // belt
  S.loft([{ c: [0, 1.46, -.008], r: [.058, .06], b: [2, 3, .4] }, { c: [0, 1.56, .004], r: [.053, .057], b: [3] }], m, 0); // neck
  // head: sculpted ellipsoid
  const H = new Skin(), hn = hi ? 24 : 11, R = []; const hk = hi ? 20 : 9; for (let i = 0; i <= hk; i++) { const t = -Math.PI / 2 + (i + .02) / (hk + .04) * Math.PI; R.push({ c: [0, 1.645 + Math.sin(t) * .125, .012], r: [Math.cos(t) * .078, Math.cos(t) * .098], b: [3] }); } H.loft(R, hn, 0);
  for (let i = 0; i < H.n; i++) { let x = H.p[i * 3], y = H.p[i * 3 + 1] - 1.645, z = H.p[i * 3 + 2] - .012; const g = (X, Y, sx, sy) => Math.exp(-((x - X) ** 2) / sx - ((y - Y) ** 2) / sy); if (y < 0) { x *= 1 - .9 * y * y / .0156 * .36; } if (z > 0) { z += .03 * g(0, -.012, .00022, .0012) + .018 * g(0, .012, .0002, .0006) - .012 * (g(.032, .016, .0003, .0002) + g(-.032, .016, .0003, .0002)) + .008 * g(0, .04, .003, .0002) + .009 * g(0, -.055, .0006, .00016) + .012 * g(0, -.1, .0008, .0006); z -= .006 * (g(.05, -.045, .0004, .001) + g(-.05, -.045, .0004, .001)); } H.p[i * 3] = x; H.p[i * 3 + 1] = y + 1.645; H.p[i * 3 + 2] = z + .012; }
  const o = S.n; S.p.push(...H.p); S.b.push(...H.b); S.i.push(...H.i.map(k => k + o)); S.n += H.n;
  for (const s of [1, -1]) { S.ball([s * .08, 1.635, 0], [.012, .03, .018], 3, 0, 5); S.ball([s * .031, 1.66, .094], [.0135, .009, .009], 3, 6, hi ? 8 : 5); S.ball([s * .031, 1.66, .1015], [.006, .007, .004], 3, 7, 5); S.loft([{ c: [s * .012, 1.682, .111], r: [.004, .004], b: [3] }, { c: [s * .032, 1.687, .108], r: [.005, .005], b: [3] }, { c: [s * .052, 1.68, .092], r: [.003, .003], b: [3] }], 4, 4, { u: [0, 1, 0], v: [0, 0, 1] }); }
  S.loft([{ c: [-.026, 1.588, .104], r: [.004, .004], b: [3] }, { c: [0, 1.59, .114], r: [.0075, .006], b: [3] }, { c: [.026, 1.588, .104], r: [.004, .004], b: [3] }], 5, 0, { u: [0, 1, 0], v: [0, 0, 1] });
  const hr = []; for (let i = 0; i <= 8; i++) { const t = -.35 + i / 8 * 1.9; hr.push({ c: [0, 1.655 + Math.sin(t) * .1285, -.012 - (1 - i / 8) * .012], r: [Math.cos(Math.min(1.54, t)) * .082, Math.cos(Math.min(1.54, t)) * .0985], b: [3], f: i < 3 ? .3 + i * .16 : .99 }); } S.loft(hr, hn, 4); // hair cap with a hairline
  if (fem) S.ball([0, 1.63, -.115], [.045, .045, .04], 3, 4, 7); else if (!kur) S.loft([{ c: [-.028, 1.604, .108], r: [.005, .006], b: [3] }, { c: [0, 1.607, .117], r: [.008, .006], b: [3] }, { c: [.028, 1.604, .108], r: [.005, .006], b: [3] }], 5, 4, { u: [0, 1, 0], v: [0, 0, 1] });
  for (const s of [1, -1]) {
    const A = s > 0 ? 4 : 7, Lg = s > 0 ? 10 : 13, a = (y, x, r, b, z = 0) => ({ c: [s * x, y, z], r: [r, r * 1.05], b });
    const sl = kur ? .93 : 1.17; // sleeve length
    S.loft([a(1.455, .15, .05, [2, A, .3]), a(1.43, .188, .062, [2, A, .7]), a(1.34, .2, .06, [A]), a(1.2, .206, .052, [A, A + 1, .15]), ...(kur ? [a(1.12, .208, .05, [A, A + 1, .8]), a(.93, .215, .045, [A + 1])] : [a(1.17, .207, .054, [A, A + 1, .3])])].reverse(), m, T);
    if (!kur) S.loft([a(1.22, .206, .043, [A, A + 1, .1]), a(1.14, .207, .042, [A, A + 1, .6]), a(1.05, .21, .04, [A + 1]), a(.93, .214, .028, [A + 1])].reverse(), m, 0);
    S.loft([{ c: [s * .215, .935, .008], r: [.02, .028], b: [A + 1, A + 2, .5] }, { c: [s * .217, .88, .012], r: [.017, .042], b: [A + 2] }, { c: [s * .216, .83, .016], r: [.014, .038], b: [A + 2] }, { c: [s * .212, .765, .018], r: [.009, .024], b: [A + 2] }].reverse(), hi ? 10 : 6, 0); S.loft([{ c: [s * .21, .9, .035], r: [.01, .012], b: [A + 2] }, { c: [s * .205, .845, .06], r: [.008, .009], b: [A + 2] }].reverse(), 5, 0);
    if (!fem) S.loft([{ c: [s * .085, .92, 0], r: [.086, .104], b: [0, Lg, .5] }, { c: [s * .09, .8, 0], r: [.083, .095], b: [Lg] }, { c: [s * .094, .56, .004], r: [.066, .07], b: [Lg, Lg + 1, .2] }, { c: [s * .095, .47, .004], r: [.061, .064], b: [Lg, Lg + 1, .8] }, { c: [s * .097, .32, -.006], r: [.058, .062], b: [Lg + 1] }, { c: [s * .1, .075, -.012], r: [.054, .062], b: [Lg + 1] }].reverse(), m, B);
    S.loft([{ c: [s * .1, 0, .035], r: [.042, .125], b: [Lg + 2] }, { c: [s * .1, .03, .035], r: [.046, .132], b: [Lg + 2] }, { c: [s * .1, .06, .01], r: [.042, .095], b: [Lg + 2] }, { c: [s * .1, .1, -.03], r: [.036, .045], b: [Lg + 2, Lg + 1, .4] }], hi ? 14 : 8, 5);
  }
  return S.geo();
}
function beast(dog) {
  const S = new Skin(), r = (z, y, rx, ry, b) => ({ c: [0, y, z], r: [rx, ry], b }), ax = { u: [1, 0, 0], v: [0, 1, 0], flip: true };
  S.loft([r(-.82, 1.12, .08, .1, [0]), r(-.72, 1.08, .2, .22, [0]), r(-.45, 1.02, .25, .28, [0, 1, .3]), r(0, .98, .28, .32, [1]), r(.35, 1.03, .24, .29, [2, 1, .4]), r(.55, 1.12, .17, .24, [2]), r(.74, 1.25, .12, .17, [2, 3, .5]), r(.9, 1.34, .095, .12, [3])], 12, 1, ax);
  S.loft([r(.82, 1.36, .07, .08, [3]), r(.9, 1.37, .1, .115, [3]), r(1.05, 1.32, .085, .1, [3]), r(1.22, 1.24, .06, .065, [3]), r(1.28, 1.22, .05, .05, [3])], 9, 1, ax); S.ball([0, 1.215, 1.285], [.048, .035, .02], 3, 7, 6);
  for (const s of [1, -1]) { S.ball([s * .085, 1.37, 1.02], [.014, .016, .016], 3, 7, 5); S.loft([{ c: [s * .09, 1.42, .9], r: [.02, .03], b: [3] }, { c: [s * (dog ? .11 : .2), dog ? 1.52 : 1.39, .88], r: [.008, .035], b: [3] }], 6, 1); if (!dog) S.loft([{ c: [s * .06, 1.46, .92], r: [.02, .02], b: [3] }, { c: [s * .12, 1.56, .94], r: [.014, .014], b: [3] }, { c: [s * .1, 1.66, .97], r: [.004, .004], b: [3] }], 5, 3); for (const [z, b] of [[.42, s > 0 ? 4 : 7], [-.57, s > 0 ? 10 : 13]]) S.loft([{ c: [s * .16, 1, z], r: [.09, .12], b: [b] }, { c: [s * .17, .74, z], r: [.065, .08], b: [b] }, { c: [s * .17, .5, z], r: [.042, .05], b: [b, b + 1, .6] }, { c: [s * .17, .14, z], r: [.035, .038], b: [b + 1] }, { c: [s * .17, .0, z + .02], r: [.045, .055], b: [b + 1, b + 2, .5] }].reverse(), 7, 1); }
  S.loft([{ c: [0, 1.16, -.82], r: [.025, .025], b: [0] }, { c: [0, dog ? 1.35 : .85, dog ? -1.05 : -.92], r: [.018, .018], b: [0] }, { c: [0, dog ? 1.5 : .5, dog ? -.98 : -.93], r: [dog ? .012 : .035, .02], b: [0] }], 6, 1); return S.geo();
}

const VS = `uniform sampler2D tBone; attribute vec4 aB; varying vec3 vPart; varying float vP; mat4 BM(float b){ int r=gl_InstanceID,c=int(b+.5)*3; vec4 x=texelFetch(tBone,ivec2(c,r),0),y=texelFetch(tBone,ivec2(c+1,r),0),z=texelFetch(tBone,ivec2(c+2,r),0); return transpose(mat4(x,y,z,vec4(0.,0.,0.,1.))); }`;
const SK = 'mat4 sm=BM(aB.x)*(1.-aB.z)+BM(aB.y)*aB.z;';
class Crowd { // one body type
  constructor(scene, geo, joints, max, mat) {
    this.J = joints; this.max = max; this.data = new Float32Array(COLS * max * 4); this.tex = new THREE.DataTexture(this.data, COLS, max, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.n = 0;
    const un = { tBone: { value: this.tex } };
    const m = patch(new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 }), { key: 'people', uniforms: un, vPars: VS, vNormal: SK + 'objectNormal=mat3(sm)*objectNormal; { int p=int(aB.w+.5); vP=aB.w; vPart=p<4?texelFetch(tBone,ivec2(48+p,gl_InstanceID),0).rgb:p==4?vec3(.018,.014,.012):p==5?vec3(.05,.035,.025):p==6?vec3(.75,.72,.68):vec3(.02,.018,.016); }', vMain: 'transformed=(sm*vec4(transformed,1.)).xyz;', fPars: 'varying vec3 vPart; varying float vP;', surf: 'diffuseColor.rgb=vPart; roughnessFactor=vP<.5?.52:vP>5.5?.15:.86; if(vP>.5&&vP<3.5){ float f=texture2D(uNoise,gW.xy*1.7+gW.z).a; diffuseColor.rgb*=.82+.36*f; normal=normalize(normal+.22*(vec3(f,texture2D(uNoise,gW.zy*2.1).a,.5)-.5)); } gAO=mix(.7,1.,smoothstep(0.,1.2,gW.y));' });
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = s => { Object.assign(s.uniforms, un); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SK} transformed=(sm*vec4(transformed,1.)).xyz;`); }; dm.customProgramCacheKey = () => 'peopleD';
    const o = this.mesh = new THREE.Mesh(geo, m); o.customDepthMaterial = dm; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; geo.instanceCount = 0; scene.add(o); this.M = new Float32Array(NB * 12);
  }
  begin() { this.n = 0; }
  /** pose: Float32Array(48) of euler xyz per bone. look: {skin,top,bot,acc} colours 0..1 linear. */
  draw(x, y, z, yaw, pose, look, sc = 1, lean = 0, pitch = 0) {
    if (this.n >= this.max) return; const o = this.n++ * COLS * 4, D = this.data, M = this.M, J = this.J, cy = Math.cos(yaw) * sc, sy = Math.sin(yaw) * sc, cl = Math.cos(lean), sl = Math.sin(lean), cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let b = 0; b < NB; b++) {
      const rx = pose[b * 3], ry = pose[b * 3 + 1], rz = pose[b * 3 + 2], a = Math.cos(rx), A = Math.sin(rx), c = Math.cos(ry), C = Math.sin(ry), e = Math.cos(rz), E = Math.sin(rz), j = J[b], k = b * 12, p = PAR[b] * 12;
      const r00 = c * e, r01 = -c * E, r02 = C, r10 = a * E + A * e * C, r11 = a * e - A * E * C, r12 = -A * c, r20 = A * E - a * e * C, r21 = A * e + a * E * C, r22 = a * c, tx = j[0] - (r00 * j[0] + r01 * j[1] + r02 * j[2]), ty = j[1] - (r10 * j[0] + r11 * j[1] + r12 * j[2]), tz = j[2] - (r20 * j[0] + r21 * j[1] + r22 * j[2]);
      let P0, P1, P2, P3, P4, P5, P6, P7, P8, P9, Pa, Pb;
      if (b) { P0 = M[p]; P1 = M[p + 1]; P2 = M[p + 2]; P3 = M[p + 3]; P4 = M[p + 4]; P5 = M[p + 5]; P6 = M[p + 6]; P7 = M[p + 7]; P8 = M[p + 8]; P9 = M[p + 9]; Pa = M[p + 10]; Pb = M[p + 11]; } else { // root = yaw * pitch * lean
        const q00 = cl, q01 = -sl, q10 = cp * sl, q11 = cp * cl, q12 = -sp, q20 = sp * sl, q21 = sp * cl, q22 = cp; P0 = cy * q00 + sy * q20; P1 = cy * q01 + sy * q21; P2 = sy * q22; P4 = q10 * sc; P5 = q11 * sc; P6 = q12 * sc; P8 = -sy * q00 + cy * q20; P9 = -sy * q01 + cy * q21; Pa = cy * q22; P3 = x; P7 = y + (this.hip || 0); Pb = z; }
      M[k] = P0 * r00 + P1 * r10 + P2 * r20; M[k + 1] = P0 * r01 + P1 * r11 + P2 * r21; M[k + 2] = P0 * r02 + P1 * r12 + P2 * r22; M[k + 3] = P0 * tx + P1 * ty + P2 * tz + P3; M[k + 4] = P4 * r00 + P5 * r10 + P6 * r20; M[k + 5] = P4 * r01 + P5 * r11 + P6 * r21; M[k + 6] = P4 * r02 + P5 * r12 + P6 * r22; M[k + 7] = P4 * tx + P5 * ty + P6 * tz + P7; M[k + 8] = P8 * r00 + P9 * r10 + Pa * r20; M[k + 9] = P8 * r01 + P9 * r11 + Pa * r21; M[k + 10] = P8 * r02 + P9 * r12 + Pa * r22; M[k + 11] = P8 * tx + P9 * ty + Pa * tz + Pb;
    }
    D.set(M, o); let q = o + NB * 12; for (const c of [look.skin, look.top, look.bot, look.acc]) { D[q++] = c[0]; D[q++] = c[1]; D[q++] = c[2]; D[q++] = 1; }
  }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.tex.needsUpdate = true; }
}
export class People {
  constructor(scene, q) { const n = q.peds + 46; this.hero = new Crowd(scene, body('shirt', true), HUMAN, 2); this.t = { shirt: new Crowd(scene, body('shirt'), HUMAN, n), kurta: new Crowd(scene, body('kurta'), HUMAN, n), saree: new Crowd(scene, body('saree'), HUMAN, n), cow: new Crowd(scene, beast(false), BEAST, 10), dog: new Crowd(scene, beast(true), BEAST, 12) }; this.all = [this.hero, ...Object.values(this.t)]; }
  begin() { for (const c of this.all) c.begin(); } end() { for (const c of this.all) c.end(); }
  draw(kind, ...a) { this.t[kind].draw(...a); }
}
export const lin = h => rgb(h).map(v => (v / 255) ** 2.2);
const SKN = ['#8d5a3b', '#a06a48', '#7a4a30', '#b57f58', '#94603f', '#6b402a'].map(lin), TOP = ['#e8e4da', '#3b5f8a', '#a8323a', '#5a7a4a', '#d9a63a', '#6b6f78', '#25364f', '#b86a3a', '#8a4a6a', '#c9d4dc', '#2f6b6b', '#e0c9a0'].map(lin), BOT = ['#2a3444', '#3b3b3b', '#6b5a44', '#1f2733', '#8a8070', '#4a4038'].map(lin), SAR = ['#c2185b', '#d84315', '#6a1b9a', '#00695c', '#f9a825', '#1565c0', '#ad1457', '#2e7d32', '#b71c1c', '#e65100'].map(lin), WHT = ['#f0ece2', '#e5dcc8', '#d9e2e8', '#f2ddb0'].map(lin), GLD = lin('#d9a441');
export function look(R) { const u = R(), skin = R.pick(SKN); if (u < .28) { const s = R.pick(SAR); return { kind: 'saree', skin, top: R.pick(SAR), bot: s, acc: s }; } if (u < .46) { const w = R.pick(WHT); return { kind: 'kurta', skin, top: w, bot: w, acc: GLD }; } return { kind: 'shirt', skin, top: R.pick(TOP), bot: R.pick(BOT), acc: GLD }; }
export const POLICE = { kind: 'shirt', skin: SKN[0], top: lin('#b09464'), bot: lin('#a88c5c'), acc: GLD };

/** Writes a pose. Gait uses opposite arm and leg swing, knee lift, hip sway and counter-rotating shoulders. */
const P = new Float32Array(48); const S = Math.sin, C = Math.cos;
export function pose(m, t, v = 0, ph = 0, o = {}) {
  P.fill(0); const set = (b, x, y = 0, z = 0) => { P[b * 3] = x; P[b * 3 + 1] = y; P[b * 3 + 2] = z; };
  if (m === 'move') { const run = Math.min(1, Math.max(0, (v - 2) / 3)), k = Math.min(1, v / 1.1), A = (.42 + run * .42) * k, s = S(ph), tu = (o.turn || 0);
    set(0, run * .1, s * .09 * k, 0); set(1, .03 + run * .1, -s * .08 * k, -tu * .1); set(2, .02, -s * .1 * k, 0); set(3, -.05 - run * .15, s * .09 * k - (o.head || 0), 0);
    for (const [L, g] of [[10, 1], [13, -1]]) { const q = S(ph) * g, c = C(ph) * g, lift = Math.max(0, c); set(L, -q * A - .06 - run * .22 * lift, 0, 0); set(L + 1, .08 + k * (lift * (.75 + run * .85) + Math.max(0, -q) * .12), 0, 0); set(L + 2, -.05 + q * .28 * k - lift * .1, 0, 0); }
    for (const [L, g] of [[4, -1], [7, 1]]) { const q = S(ph) * g; set(L, -q * (.36 + run * .5) * k + .04, 0, g * -(.07 + run * .08)); set(L + 1, -(.14 + run * 1.25 + Math.max(0, q) * .3 * k), 0, 0); } if (k < 1) { const b = S(t * 1.6 + ph) * .012 * (1 - k); P[3] += b; P[6] += b; P[12 + 2] += .03 * (1 - k); } return P; }
  if (m === 'jump') { set(1, .1); set(10, -.7); set(11, 1.1); set(13, -.15); set(14, .6); set(4, -.5, 0, .5); set(7, -.5, 0, -.5); set(5, -.6); set(8, -.6); return P; }
  if (m === 'sit' || m === 'drive' || m === 'ride') { const r = m === 'ride'; set(1, r ? .22 : -.08); set(2, r ? .12 : 0); set(3, r ? -.28 : .02, S(t * .5 + ph) * .25); for (const [L, g] of [[10, 1], [13, -1]]) { set(L, r ? -1.12 : -1.45, 0, g * (r ? .2 : .1)); set(L + 1, r ? 1.25 : 1.3); } const st = (o.steer || 0) * .3; if (m === 'sit') for (const [L, g] of [[4, 1], [7, -1]]) { set(L, -.5, 0, g * .05); set(L + 1, -.9, g * -.3); } else for (const [L, g] of [[4, 1], [7, -1]]) { set(L, -(r ? .98 : .85) + st * g, 0, g * (r ? .22 : .06)); set(L + 1, -(r ? .42 : .75), g * -.15); } return P; }
  if (m === 'work') { const q = t * 2.4 + ph; set(1, .16 + S(q * .5) * .04); set(3, .18, S(t * .7 + ph) * .3); set(4, -.75 + S(q) * .25, 0, .12); set(5, -.9 + C(q) * .25); set(7, -.8 + C(q * .9) * .22, 0, -.12); set(8, -.85); return P; }
  if (m === 'talk') { const q = t * 2 + ph; set(1, S(q * .4) * .03); set(3, S(q * 1.3) * .07, S(q * .5) * .2); set(7, -.55 + S(q) * .3, 0, -.15); set(8, -1.1 + S(q * 1.4) * .35, .3); set(4, -.1, 0, .06); set(5, -.25); return P; }
  if (m === 'pray') { set(1, .12); set(3, .25); set(4, -.72, 0, -.28); set(5, -1.45, -.55); set(7, -.72, 0, .28); set(8, -1.45, .55); return P; }
  if (m === 'fall') { set(4, -.4, 0, 1); set(7, .3, 0, -.9); set(10, -.5); set(11, .8); set(13, .1); set(14, .3); return P; }
  if (m === 'beast') { const k = Math.min(1, v); for (const [L, g] of [[4, 1], [7, -1], [10, -1], [13, 1]]) { const q = S(ph) * g; set(L, q * .38 * k); set(L + 1, Math.max(0, C(ph) * g) * .6 * k * (L > 9 ? 1 : -1)); } set(3, .15 + S(t * .6 + ph) * .1 + (k < .1 ? .35 * Math.max(0, S(t * .23 + ph)) : 0), S(t * .35 + ph) * .3); return P; }
  const b = S(t * 1.7 + ph) * .015; set(1, b, S(t * .31 + ph) * .05); set(2, b); set(3, -b, S(t * .43 + ph) * .28); set(4, .02, 0, .07); set(5, -.16); set(7, .02, 0, -.07); set(8, -.16); set(10, 0, 0, .03); set(13, 0, 0, -.03); return P;
}
