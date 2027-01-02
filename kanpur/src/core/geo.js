// Geometry builder: pushes boxes, cylinders, lathes and atlas quads into two merged buffers (surface + atlas).
import * as THREE from 'three';
import { L } from '../rendering/materials.js';

const cache = new Map();
export const rgb = h => { let c = cache.get(h); if (!c) { const n = parseInt(h.slice(1), 16); cache.set(h, c = [n >> 16, n >> 8 & 255, n & 255]); } return c; };

class Buf {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.l = []; this.i = []; this.v = 0; }
  geometry() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry(), A = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
    A('position', new Float32Array(this.p), 3); A('normal', new Int8Array(this.n), 4, true); A('uv', new Float32Array(this.t), 2); A('aCol', new Uint8Array(this.c), 4, true); A('aL', new Uint8Array(this.l), 4);
    g.setIndex(new THREE.BufferAttribute(this.v > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}
export class Geo {
  constructor(atlas) { this.s = new Buf(); this.a = new Buf(); this.R = atlas.reg; this.frame(0, 0, 1, 0, 0); }
  /** Local axes: a along (ux,uz), y up, b along (-uz,ux). */
  frame(x, z, ux, uz, y = 0) { this.fx = x; this.fz = z; this.ux = ux; this.uz = uz; this.fy = y; return this; }
  rot(x, z, ang, y = 0) { return this.frame(x, z, Math.cos(ang), Math.sin(ang), y); }
  vert(B, a, y, b, nx, ny, nz, u, v, c, l, ao, e = 0, w = 0) {
    const { ux, uz } = this; B.p.push(this.fx + ux * a - uz * b, this.fy + y, this.fz + uz * a + ux * b);
    B.n.push((ux * nx - uz * nz) * 127, ny * 127, (uz * nx + ux * nz) * 127, 0); B.t.push(u, v); B.c.push(c[0], c[1], c[2], ao); B.l.push(l, e, w, 0); return B.v++;
  }
  /** Quad from four local points in counter-clockwise order seen from outside. uv in metres. */
  quad(P, col, layer, o = {}) {
    const B = this.s, [p, q, r, s] = P, ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = s[0] - p[0], by = s[1] - p[1], bz = s[2] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const W = Math.hypot(ax, ay, az), H = Math.hypot(bx, by, bz), u0 = o.u0 || 0, v0 = o.v0 || 0, c = rgb(col), a0 = (o.ao0 ?? o.ao ?? 1) * 255, a1 = (o.ao1 ?? o.ao ?? 1) * 255, e = (o.e || 0) * 255;
    const i = this.vert(B, ...p, nx, ny, nz, u0, v0, c, layer, a0, e); this.vert(B, ...q, nx, ny, nz, u0 + W, v0, c, layer, a0, e); this.vert(B, ...r, nx, ny, nz, u0 + W, v0 + H, c, layer, a1, e); this.vert(B, ...s, nx, ny, nz, u0, v0 + H, c, layer, a1, e);
    B.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Axis-aligned box in the local frame. skip: letters of faces to omit (t,b,f,k,l,r). */
  box(a0, y0, b0, a1, y1, b1, col, layer = L.flat, o = {}) {
    const k = o.skip || '', q = (P, x) => this.quad(P, col, layer, x ? { ...o, ...x } : o);
    if (!k.includes('f')) q([[a1, y0, b0], [a0, y0, b0], [a0, y1, b0], [a1, y1, b0]]);
    if (!k.includes('k')) q([[a0, y0, b1], [a1, y0, b1], [a1, y1, b1], [a0, y1, b1]]);
    if (!k.includes('l')) q([[a0, y0, b0], [a0, y0, b1], [a0, y1, b1], [a0, y1, b0]]);
    if (!k.includes('r')) q([[a1, y0, b1], [a1, y0, b0], [a1, y1, b0], [a1, y1, b1]]);
    if (!k.includes('t')) q([[a0, y1, b1], [a1, y1, b1], [a1, y1, b0], [a0, y1, b0]]);
    if (!k.includes('b')) q([[a0, y0, b0], [a1, y0, b0], [a1, y0, b1], [a0, y0, b1]], o.under ? { ao: .5 } : null);
  }
  /** Surface of revolution from [radius, y] pairs, with optional square/octagonal segment count. */
  lathe(a, b, prof, seg, col, layer = L.flat, o = {}) {
    const B = this.s, c = rgb(col), e = (o.e || 0) * 255, ph = o.phase || 0, flat = o.flat; let v = 0;
    for (let k = 1; k < prof.length; k++) {
      const [r0, y0] = prof[k - 1], [r1, y1] = prof[k], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, ny = -dr / l, nr = dy / l;
      let i0 = -1;
      for (let s = 0; s <= seg; s++) for (const h of flat && s < seg ? [0, 1] : [0]) {
        if (flat) { if (s === seg) continue; } const t = ph + (s + h) / seg * Math.PI * 2, tn = flat ? ph + (s + .5) / seg * Math.PI * 2 : t, ca = Math.cos(t), sa = Math.sin(t), cn = Math.cos(tn), sn = Math.sin(tn), u = (s + h) / seg * Math.max(r0, r1) * 6.28;
        const i = this.vert(B, a + ca * r0, y0, b + sa * r0, cn * nr, ny, sn * nr, u, v, c, layer, 255, e); this.vert(B, a + ca * r1, y1, b + sa * r1, cn * nr, ny, sn * nr, u, v + l, c, layer, 255, e);
        if (flat ? h : s) B.i.push(i - 2, i - 1, i + 1, i - 2, i + 1, i);
      } v += l;
    }
  }
  cyl(a, b, r, y0, y1, seg, col, layer, o) { this.lathe(a, b, [[r, y0], [r, y1], [0, y1]], seg, col, layer, o); }
  /** Thin tube through local points. */
  tube(pts, r, col, layer = L.flat, sides = 3, o = {}) {
    const B = this.s, c = rgb(col), e = (o.e || 0) * 255; let prev = -1, len = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[Math.min(k + 1, pts.length - 1)], m = pts[Math.max(k - 1, 0)], d = [q[0] - m[0], q[1] - m[1], q[2] - m[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      let s = Math.abs(d[1]) > .95 ? [1, 0, 0] : [-d[2], 0, d[0]]; const sl = Math.hypot(...s); s = s.map(x => x / sl); const t = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]]; if (k) len += l / 2;
      const i = B.v; for (let j = 0; j <= sides; j++) { const a = j / sides * 6.2832, x = Math.cos(a), y = Math.sin(a), n = [s[0] * x + t[0] * y, s[1] * x + t[1] * y, s[2] * x + t[2] * y]; this.vert(B, p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, j / sides * r * 6, len, c, layer, 255, e); }
      if (prev >= 0) for (let j = 0; j < sides; j++) B.i.push(prev + j, i + j, i + j + 1, prev + j, i + j + 1, prev + j + 1); prev = i;
    }
  }
  ball(a, y, b, r, col, layer = L.flat, seg = 8, sy = 1, o) { const p = []; const n = Math.max(4, seg * .6 | 0); for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + i / n * Math.PI; p.push([Math.cos(t) * r, y + Math.sin(t) * r * sy]); } this.lathe(a, b, p, seg, col, layer, o); }
  /** Atlas quad. P: bottom-left, bottom-right, top-right, top-left as seen by the viewer. */
  pic(P, name, o = {}) {
    const B = this.a, uv = typeof name === 'string' ? this.R[name] : name; if (!uv) { console.warn('no atlas region', name); return; } const [p, q, r, s] = P, ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = s[0] - p[0], by = s[1] - p[1], bz = s[2] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const c = rgb(o.col || '#ffffff'), g = o.gloss ? 1 : 0, ao = (o.ao ?? 1) * 255, e = (o.e || 0) * 255, w = o.sway || 0, [u0, v0, u1, v1] = uv;
    const i = this.vert(B, ...p, nx, ny, nz, u0, v0, c, g, ao, e, o.swayAll ? w : 0); this.vert(B, ...q, nx, ny, nz, u1, v0, c, g, ao, e, w); this.vert(B, ...r, nx, ny, nz, u1, v1, c, g, ao, e, w); this.vert(B, ...s, nx, ny, nz, u0, v1, c, g, ao, e, o.swayAll ? w : 0);
    B.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Atlas picture on a plane facing -b (towards the street). */
  front(a0, a1, y0, y1, b, name, o) { this.pic([[a1, y0, b], [a0, y0, b], [a0, y1, b], [a1, y1, b]], name, o); }
  poly(pts, y, col, layer, down) { // flat polygon in world xz (frame must be identity)
    const B = this.s, c = rgb(col), tri = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), i = B.v;
    for (const p of pts) this.vert(B, p[0], y, p[1], 0, down ? -1 : 1, 0, p[0], p[1], c, layer, 255);
    for (const [q, r, s] of tri) { // earcut winding varies, so orient every triangle explicitly
      const up = (pts[r][0] - pts[q][0]) * (pts[s][1] - pts[q][1]) - (pts[s][0] - pts[q][0]) * (pts[r][1] - pts[q][1]) < 0;
      if (up === !down) B.i.push(i + q, i + r, i + s); else B.i.push(i + q, i + s, i + r);
    }
  }
  meshes(city, atlas) {
    const out = []; for (const [b, m] of [[this.s, city], [this.a, atlas]]) { const g = b.geometry(); if (g) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; out.push(o); } } return out;
  }
}
