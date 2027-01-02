// Pedestrians, vendors, customers, cows and dogs around the player.
import { along } from '../world/osm.js';
import { look, pose, lin, POLICE } from '../characters/people.js';
import { rng, clamp, damp, dampAngle } from '../core/util.js';
import { BOUNDS, ISLAND } from '../core/config.js';

const A = {}, COW = ['#d8d0c2', '#6a4a34', '#b9aa98', '#3a302a'].map(lin), DOG = ['#a8804a', '#5a4230', '#c9b290', '#2e2824'].map(lin), DK = lin('#2a2320'), HORN = lin('#8a7a60');
const inB = (x, z) => x > BOUNDS.x0 + 6 && x < BOUNDS.x1 - 6 && z > BOUNDS.z0 + 6 && z < BOUNDS.z1 - 6;
export class Peds {
  constructor(w, q) { this.w = w; this.q = q; this.p = []; this.R = rng((Date.now() >> 3) & 0xffff); this.edges = w.graph.walks.filter(e => e.len > 5 && inB(e.pts[0][0], e.pts[0][1])); this.events = []; const r = rng(31); this.vend = w.ctx.vendors.map((v, i) => ({ ...v, look: look(r), ph: i * 1.7 })); this.vend.push({ x: 9, z: -37, a: 2.6, kind: 'police', look: POLICE, ph: 2 }, { x: -3.5, z: -24, a: .8, kind: 'police', look: POLICE, ph: 4 }); const cw = w.temple.cow; this.vend.push({ x: cw[0], z: cw[1], a: cw[2], kind: 'cow', look: { kind: 'cow', skin: lin('#8a5230'), top: lin('#9a5c36'), bot: DK, acc: HORN }, ph: 1 }); this.cell = new Map(); for (const v of this.vend) { const k = (v.x / 40 | 0) * 1000 + (v.z / 40 | 0); (this.cell.get(k) || this.cell.set(k, []).get(k)).push(v); } }
  target(p, o) { const e = p.edge, r = e.road; along(e, p.s, o); const k = p.side * (e.rev ? -1 : 1) * (r.p >= 3 ? r.hw + p.off : r.hw * (.45 + p.off * .35)); o.x -= o.dz * k; o.z += o.dx * k; return o; }
  add(px, pz, near) {
    const R = this.R; for (let k = 0; k < 10; k++) { const e = R.pick(this.edges), s = R() * e.len; along(e, s, A); const d = Math.hypot(A.x - px, A.z - pz); if (d > 105 || d < near || !inB(A.x, A.z)) continue; const u = R(), an = u < .035 ? 'cow' : u < .085 ? 'dog' : null, p = { an, look: look(R), edge: e, s, side: R.chance(.5) ? 1 : -1, off: R.range(-.1, .55), v0: an ? R.range(.4, .8) : R.range(1.05, 1.6), v: 1, ph: R() * 6, sc: an === 'dog' ? R.range(.46, .56) : an ? R.range(.92, 1.05) : R.range(.92, 1.04), idle: 0, t: R.range(4, 30), dx: 0, dz: 0, down: 0, y: 0 }; if (an) { const c = R.pick(an === 'cow' ? COW : DOG); p.look = { kind: an, skin: c, top: c, bot: DK, acc: HORN }; } if (this.p.filter(q => q.an === an).length > 7 && an) continue; this.target(p, A); p.x = A.x; p.z = A.z; p.yaw = Math.atan2(A.dx, A.dz); this.p.push(p); return; }
  }
  /** obst: vehicles nearby; me: {x,z,v,fx,fz,ride} */
  step(dt, P, obst, me, t) {
    const R = this.R; if (this.p.length < this.q.peds) for (let i = 0; i < (t < 3 ? 6 : 1); i++) this.add(P.x, P.z, t < 3 ? 5 : 48);
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i], d = Math.hypot(p.x - P.x, p.z - P.z); if (d > 125) { this.p.splice(i, 1); continue; } if (p.down > 0) { p.down -= dt; p.v = 0; continue; } p.t -= dt; if (p.t < 0) { if (p.idle) { p.idle = 0; p.t = R.range(12, 45); } else { p.idle = p.an ? 1 : R.chance(.5) ? 1 : 2; p.t = R.range(3, 9); } }
      let want = p.idle ? 0 : p.v0, fear = 0, ax = 0, az = 0; if (me.ride && Math.abs(me.v) > 2.5) { const s = Math.sign(me.v), rx = p.x - me.x, rz = p.z - me.z, a = (rx * me.fx + rz * me.fz) * s, b = rx * me.fz - rz * me.fx; if (a > -1 && a < Math.abs(me.v) * 1.3 + 2.5 && Math.abs(b) < me.wid / 2 + 1.1) { fear = 1; const k = b >= 0 ? 1 : -1; ax = me.fz * k * 4.4; az = -me.fx * k * 4.4; } if (Math.abs(a) < me.len / 2 + .25 && Math.abs(b) < me.wid / 2 + .22 && Math.abs(me.v) > 3) { p.down = 4.5; p.yaw = Math.atan2(-me.fx * s, -me.fz * s); this.events.push({ k: 'hit', x: p.x, z: p.z }); continue; } }
      for (const o of obst) { const rx = p.x - o.x, rz = p.z - o.z, r = o.wid / 2 + .75, l = o.len / 2 + .6, fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), a = rx * fx + rz * fz, b = rx * fz - rz * fx; if (Math.abs(a) < l && Math.abs(b) < r) { const k = (b >= 0 ? 1 : -1) * (1 - Math.abs(b) / r) * 5; ax += fz * k; az -= fx * k; } }
      if (!me.ride) { const rx = p.x - me.x, rz = p.z - me.z, r = Math.hypot(rx, rz); if (r < .75 && r > .01) { ax += rx / r * 2.5; az += rz / r * 2.5; } }
      p.dx = damp(p.dx + ax * dt, 0, fear ? .2 : .9, dt); p.dz = damp(p.dz + az * dt, 0, fear ? .2 : .9, dt); p.v = damp(p.v, want, 4, dt); p.s += p.v * dt; if (p.s > p.edge.len) { const o = p.edge.to.walk, c = o.filter(e => e !== p.edge.twin && e.len > 1); const n = c.length ? R.pick(c) : p.edge.twin; if (n.rev !== p.edge.rev) p.side *= -1; p.s -= p.edge.len; p.edge = n; if (!inB(n.pts.at(-1)[0], n.pts.at(-1)[1])) { this.p.splice(i, 1); continue; } }
      this.target(p, A); const k = 1 - Math.exp(-3 * dt), ox = p.x, oz = p.z; let mx = (A.x + p.dx - p.x) * k, mz = (A.z + p.dz - p.z) * k; const ml = Math.hypot(mx, mz), cap = (fear ? 5 : 2.2) * dt; if (ml > cap) { mx *= cap / ml; mz *= cap / ml; } p.x += mx; p.z += mz; p.rv = damp(p.rv || 0, Math.hypot(p.x - ox, p.z - oz) / dt, 8, dt); if (p.rv > .2) p.yaw = dampAngle(p.yaw, Math.atan2(p.x - ox, p.z - oz), 7, dt); p.ph += p.rv * dt * (p.an === 'dog' ? 7 : p.rv > 3 ? 2.6 : 4.1);
    }
  }
  draw(people, cam, P, t) {
    const fx = cam.matrixWorld.elements, vis = (x, z, r) => { const dx = x - cam.position.x, dz = z - cam.position.z; return -(dx * fx[8] + dz * fx[10]) > -r; };
    for (const p of this.p) { if (!vis(p.x, p.z, 9)) continue; const f = clamp(p.down * 2), P2 = p.down > 0 ? pose('fall', t) : p.an ? pose('beast', t, p.rv || 0, p.ph) : (p.rv || 0) > .2 ? pose('move', t, p.rv, p.ph) : pose(p.idle === 2 ? 'talk' : 'idle', t, 0, p.ph); people.draw(p.an || p.look.kind, p.x, f * .16, p.z, p.yaw, P2, p.look, p.sc, 0, p.an ? 0 : -1.5 * f); }
    const I = P.x / 40 | 0, J = P.z / 40 | 0; let n = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const v of this.cell.get((I + i) * 1000 + J + j) || []) if (n < 40 && Math.hypot(v.x - P.x, v.z - P.z) < 75 && vis(v.x, v.z, 5)) { n++; people.draw(v.look.kind, v.x, 0, v.z, v.a, v.kind === 'cow' ? pose('beast', t, 0, v.ph) : pose(v.kind === 'customer' ? (v.ph % 3 < 1.5 ? 'talk' : 'idle') : v.kind === 'police' ? 'talk' : 'work', t, 0, v.ph), v.look); }
  }
  stall(x, z, r = 3) { let b = null, m = r; for (const v of this.vend) { if (v.kind === 'customer' || v.kind === 'police' || v.kind === 'cow') continue; const d = Math.hypot(v.x - x, v.z - z); if (d < m) { m = d; b = v; } } return b; }
}
export { ISLAND };
