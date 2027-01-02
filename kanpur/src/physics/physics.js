// Rapier world. Static colliders are simple boxes, kept apart from the render meshes and streamed in 40 m cells.
import RAPIER from '@dimforge/rapier3d-compat';
import { BOUNDS } from '../core/config.js';

export { RAPIER };
export const GR = { GROUND: 1, STATIC: 2, VEH: 4, PLAYER: 8 }, ALL = 0xffff;
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
const CELL = 40, yq = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

export class Physics {
  static async init() { await RAPIER.init(); }
  constructor(w) {
    this.w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); this.w.timestep = 1 / 60; this.fixed = this.w.createRigidBody(RAPIER.RigidBodyDesc.fixed()); this.cells = new Map(); this.live = new Set();
    const add = (d, member) => this.w.createCollider(d.setCollisionGroups(groups(member, ALL)), this.fixed);
    for (let i = -7; i < 9; i++) for (let j = -7; j < 8; j++) add(RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(i * 100 + 50, -1, j * 100).setFriction(1), GR.GROUND); // tiles keep contact precision high
    const { x0, x1, z0, z1 } = BOUNDS, W = (x1 - x0) / 2, D = (z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const [x, z, a, b] of [[x0 - 1, cz, 1, D], [x1 + 1, cz, 1, D], [cx, z0 - 1, W, 1], [cx, z1 + 1, W, 1]]) add(RAPIER.ColliderDesc.cuboid(a, 40, b).setTranslation(x, 40, z), GR.STATIC);
    for (const l of w.lots.lots) { const h = w.heightOf(l); if (!l.poly) { this.put(l.x, l.z, l.w / 2, h / 2, l.d / 2, Math.atan2(l.uz, l.ux)); continue; }
      const P = l.poly; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .3) continue; this.put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, L / 2, h / 2, .18, Math.atan2(b[1] - a[1], b[0] - a[0])); } }
    for (const c of w.ctx.cols) c.cyl ? this.put(c.x, c.z, c.r, c.h / 2, 0, 0, true) : this.put(c.x, c.z, c.w / 2, c.h / 2, c.d / 2, c.a || 0);
    const mesh = (v, i, m) => add(RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(i)).setFriction(1), m);
    for (const D2 of w.ctx.decks) { // bridge surface is drivable ground; parapets are walls
      const v = [], i = [], sv = [], si = [], h = D2.hw + (D2.foot ? 0 : .5); D2.pts.forEach((p, k) => { v.push(p.x + p.nx * h, p.y, p.z + p.nz * h, p.x - p.nx * h, p.y, p.z - p.nz * h); if (k) { const q = k * 2; i.push(q - 2, q, q - 1, q - 1, q, q + 1); } });
      for (const s of [-1, 1]) D2.pts.forEach((p, k) => { const lo = !D2.foot && p.y < 4.2 ? 0 : p.y - .2, n = sv.length / 3; sv.push(p.x + p.nx * h * s, lo, p.z + p.nz * h * s, p.x + p.nx * h * s, p.y + 1.1, p.z + p.nz * h * s); if (k) si.push(n - 2, n, n - 1, n - 1, n, n + 1); }); mesh(v, i, GR.GROUND); mesh(sv, si, GR.STATIC);
    }
    for (const p of w.ctx.plats) { const P = p.pts, xs = P.map(q => q[0]), x0p = Math.min(...xs), x1p = Math.max(...xs); // platforms as overlapping slabs along their length
      for (let x = x0p; x < x1p; x += 6) { let lo = 1e9, hi = -1e9; for (const X of [x + 1, x + 3, x + 5]) for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if ((a[0] > X) !== (b[0] > X)) { const z = a[1] + (b[1] - a[1]) * (X - a[0]) / (b[0] - a[0]); lo = Math.min(lo, z); hi = Math.max(hi, z); } } if (hi > lo && hi - lo < 40) this.put(x + 3, (lo + hi) / 2, 3, p.y / 2, (hi - lo) / 2, 0, false, GR.GROUND); } }
  }
  put(x, z, hx, hy, hz, a, cyl, m = GR.STATIC) { const r = Math.hypot(hx, hz), o = { x, z, hx, hy, hz, a, cyl, m, c: null, n: 0 }; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = i * 1000 + j; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(o); } }
  stream(x, z) {
    const I = Math.floor(x / CELL), J = Math.floor(z / CELL), want = new Set(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) want.add((I + i) * 1000 + J + j);
    for (const k of want) if (!this.live.has(k)) { this.live.add(k); for (const o of this.cells.get(k) || []) if (o.n++ === 0) { const d = o.cyl ? RAPIER.ColliderDesc.cylinder(o.hy, o.hx) : RAPIER.ColliderDesc.cuboid(o.hx, o.hy, o.hz); o.c = this.w.createCollider(d.setTranslation(o.x, o.hy, o.z).setRotation(yq(-o.a)).setFriction(.35).setCollisionGroups(groups(o.m, ALL)), this.fixed); } }
    for (const k of this.live) if (!want.has(k) && Math.max(Math.abs(Math.floor(k / 1000 + .5) - I), Math.abs(k - Math.floor(k / 1000 + .5) * 1000 - J)) > 3) { this.live.delete(k); for (const o of this.cells.get(k) || []) if (--o.n === 0) { this.w.removeCollider(o.c, false); o.c = null; } }
  }
  /** Distance to the first wall or ground hit, or max. */
  ray(o, d, max, filter = GR.STATIC | GR.GROUND) { const h = this.w.castRay(new RAPIER.Ray(o, d), max, true, undefined, groups(ALL, filter)); return h ? (h.timeOfImpact ?? h.toi) : max; }
  /** True when a person-sized or vehicle-sized spot is free of walls. */
  free(x, z, r = .4, y = 1) { let hit = false; this.w.intersectionsWithShape({ x, y, z }, yq(0), new RAPIER.Ball(r), () => { hit = true; return false; }, undefined, groups(ALL, GR.STATIC | GR.VEH)); return !hit; }
  step() { this.w.step(); }
}

/** Moving boxes for nearby traffic and parked vehicles. */
export class BoxPool {
  constructor(ph, n = 26) { this.ph = ph; this.b = Array.from({ length: n }, () => { const b = ph.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0)), c = ph.w.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 1).setFriction(.3).setCollisionGroups(groups(GR.VEH, GR.VEH | GR.PLAYER)), b); return { b, c, o: null }; }); }
  /** list: [{o,x,y,z,quat,w,h,l}] nearest first */
  sync(list) {
    const keep = new Set(list.slice(0, this.b.length).map(e => e.o)), free = []; for (const s of this.b) if (!s.o || !keep.has(s.o)) { if (s.o) { s.o = null; s.b.setTranslation({ x: 0, y: -60, z: 0 }, false); } free.push(s); }
    const has = new Map(this.b.filter(s => s.o).map(s => [s.o, s])); for (const e of list.slice(0, this.b.length)) { let s = has.get(e.o); const p = { x: e.x, y: e.y + e.h / 2 + .1, z: e.z }; if (!s) { s = free.pop(); s.o = e.o; s.c.setHalfExtents({ x: e.w / 2, y: e.h / 2, z: e.l / 2 }); s.b.setTranslation(p, true); s.b.setRotation(e.quat, true); } s.b.setNextKinematicTranslation(p); s.b.setNextKinematicRotation(e.quat); }
  }
}
