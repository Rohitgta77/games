// Left-hand traffic on the OSM road graph: car following, yielding, junction choices, plus parked vehicles.
import * as THREE from 'three';
import { along } from '../world/osm.js';
import { deckHeight } from '../buildings/landmarks.js';
import { SPEC, PAINTS } from '../vehicles/models.js';
import { look, pose, POLICE } from '../characters/people.js';
import { rng, clamp, damp, dampAngle, wrapPi } from '../core/util.js';
import { BOUNDS, ISLAND, TEMPLE } from '../core/config.js';

const MAXV = { car: 11, suv: 11, auto: 8.5, erick: 6, bus: 9, moto: 11.5, scooter: 9.5 }, UP = new THREE.Vector3(0, 1, 0), A = {}, B = {};
const inB = (x, z, m = 20) => x > BOUNDS.x0 + m && x < BOUNDS.x1 - m && z > BOUNDS.z0 + m && z < BOUNDS.z1 - m;
export class Traffic {
  constructor(w, q) {
    this.w = w; this.q = q; this.cars = []; this.R = rng(Date.now() & 0xffff); this.edges = w.graph.edges.filter(e => e.len > 9 && inB(e.pts[0][0], e.pts[0][1])); this.parked = []; this.events = []; const R = rng(77);
    for (const e of w.graph.edges) { if (e.rev || e.road.bridge || e.road.round || e.road.cls === 'junction' || e.len < 14) continue; for (let s = R.range(5, 16); s < e.len - 5; s += R.range(8, e.road.p >= 3 ? 24 : 34)) { along(e, s, A); const sd = R.chance(.5) ? 1 : -1, wide = e.road.hw > 3.2, t = wide ? R.pick(['car', 'car', 'moto', 'moto', 'scooter', 'auto', 'erick']) : R.pick(['moto', 'scooter', 'moto', 'car', 'scooter']); if (t === 'car' && !wide && R.chance(.6)) continue; const S = SPEC[t], o = sd * (e.road.hw - S.w / 2 + (S.bike ? .25 : .12)), x = A.x - A.dz * o, z = A.z + A.dx * o; if (!inB(x, z, 8) || Math.hypot(x - ISLAND.x, z - ISLAND.z) < 46 || Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < 9) continue; const yaw = Math.atan2(A.dx, A.dz) + (sd > 0 ? Math.PI : 0) + R.range(-.08, .08) + (S.bike ? R.range(-.25, .25) : 0); this.parked.push({ type: t, color: R.pick(PAINTS[t]), x, y: 0, z, yaw, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), v: 0, parked: true, len: S.l, wid: S.w }); } }
    [['auto', 252], ['auto', 254.6], ['auto', 257.2], ['erick', 259.8], ['erick', 262], ['car', 168], ['car', 164.5], ['moto', 221], ['moto', 222.3], ['scooter', 223.6], ['moto', 225]].forEach(([t, x], i) => { const z = x > 250 ? 166 - (x - 252) * .5 : 189 - (x - 214) * .288, yaw = .28; this.parked.push({ type: t, color: PAINTS[t][i % PAINTS[t].length], x, y: 0, z, yaw, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), v: 0, parked: true, len: SPEC[t].l, wid: SPEC[t].w }); });
    this.parked.push({ type: 'suv', color: PAINTS.suv[0], x: -9.5, y: 0, z: -31.5, yaw: 1.1, quat: new THREE.Quaternion().setFromAxisAngle(UP, 1.1), v: 0, parked: true, len: 4.2, wid: 1.76 });
  }
  off(c, e) { const h = e.road.hw; return e.road.oneway || e.road.round ? (h > 3.2 ? c.lane * h * .45 : 0) : -Math.min(h * .48, Math.max(.7, h - 1.15)); }
  sample(c, ds, o) { let e = c.edge, s = c.s + ds; if (s > e.len && c.next) { s -= e.len; e = c.next; } else if (s < 0 && c.prev) { e = c.prev; s += e.len; } along(e, s, o); const k = this.off(c, e); o.x -= o.dz * k; o.z += o.dx * k; return o; }
  choose(c) {
    const big = c.type === 'bus', out = c.edge.to.out.filter(e => e !== c.edge.twin && (!big || e.road.p >= 3) && (e.road.hw > 2.1 || SPEC[c.type].w < 1.4)); if (!out.length) return c.edge.twin && !c.edge.road.oneway ? c.edge.twin : null; const p = c.edge.pts, n = p.length, ax = p[n - 1][0] - p[n - 2][0], az = p[n - 1][1] - p[n - 2][1], al = Math.hypot(ax, az) || 1;
    let t = 0; const ws = out.map(e => { const q = e.pts, x = q[1][0] - q[0][0], z = q[1][1] - q[0][1], d = (x * ax + z * az) / (al * (Math.hypot(x, z) || 1)), v = Math.max(.05, 1 + d) * (1 + e.road.p * .7) * (inB(q.at(-1)[0], q.at(-1)[1]) ? 1 : .05); t += v; return v; }); let r = this.R() * t; for (let i = 0; i < out.length; i++) if ((r -= ws[i]) <= 0) return out[i]; return out[0];
  }
  spawn(px, pz, near) {
    const R = this.R; for (let k = 0; k < 14; k++) { const e = R.pick(this.edges), s = R.range(2, e.len - 2); along(e, s, A); const d = Math.hypot(A.x - px, A.z - pz); if (d > 190 || d < near || !inB(A.x, A.z)) continue; if (e.road.p < 3 && R.chance(.62)) continue; const P = e.road.p, type = P >= 3 ? R.pick(['erick', 'erick', 'erick', 'auto', 'auto', 'moto', 'moto', 'moto', 'scooter', 'car', 'car', 'bus']) : R.pick(['moto', 'scooter', 'erick', 'moto', 'scooter']); if (type === 'bus' && (this.cars.filter(c => c.type === 'bus').length > 1 || e.road.bridge)) continue;
      if (this.cars.some(c => Math.hypot(c.x - A.x, c.z - A.z) < 11)) continue; const S = SPEC[type], c = { type, color: R.pick(PAINTS[type]), edge: e, prev: null, s, v: R.range(2, 5), vmax: MAXV[type] * R.range(.8, 1.1), lane: R.chance(.5) ? -1 : 1, len: S.l, wid: S.w, wait: 0, spin: 0, steer: 0, brake: 0, look: look(R), ph: R() * 6, n: S.seat.length > 1 ? R.int(0, S.seat.length - 1) : 0, pl: [look(R), look(R)], quat: new THREE.Quaternion(), y: 0 }; c.next = this.choose(c); this.sample(c, 0, A); c.x = A.x; c.z = A.z; c.yaw = Math.atan2(A.dx, A.dz); this.cars.push(c); return; }
  }
  /** P: player focus {x,z}; obs: other obstacles [{x,z,r,v,fx,fz,len,wid}] */
  step(dt, P, obs, t) {
    const C = this.cars; this.sp = (this.sp || 0) - dt; if (C.length < this.q.cars && this.sp < 0) { this.sp = .12; this.spawn(P.x, P.z, t < 3 ? 14 : 75); }
    for (let i = C.length - 1; i >= 0; i--) {
      const c = C[i], dp = Math.hypot(c.x - P.x, c.z - P.z); if (dp > 215 || (c.wait > 14 && dp > 48) || c.dead) { C.splice(i, 1); continue; } const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let gap = 60, lead = 99, kind = 0;
      const test = (o, own) => { const dx = o.x - c.x, dz = o.z - c.z, a = dx * fx + dz * fz; if (a < 0 || a > 30) return; const b = Math.abs(dx * fz - dz * fx), dot = o.yaw === undefined ? 1 : Math.cos(o.yaw - c.yaw), ow = o.yaw === undefined ? o.r * 2 : o.wid * Math.abs(dot) + o.len * Math.abs(Math.sin(o.yaw - c.yaw)), ol = o.yaw === undefined ? o.r * 2 : o.len * Math.abs(dot) + o.wid * Math.abs(Math.sin(o.yaw - c.yaw)); if (b > (c.wid + ow) / 2 + (dot < -.4 ? -.15 : .22)) return; if (own && dot < .75 && (c.wait > 2.2 + (i % 5) * .5 || (dot < -.4 && c.wait > .6))) return; const g = a - (c.len + ol) / 2; if (g < gap) { gap = g; lead = Math.max(0, (o.v || 0) * dot); kind = own ? 1 : 2; } };
      for (const o of C) if (o !== c) test(o, true); for (const o of obs) test(o, false);
      this.sample(c, 7 + c.v * .5, B); const bend = Math.abs(wrapPi(Math.atan2(B.dx, B.dz) - c.yaw)), v0 = Math.max(2, c.vmax * (c.edge.road.p >= 3 ? 1 : .55) * (1 - .62 * clamp(bend / 1.1)) * (Math.hypot(c.x - ISLAND.x, c.z - ISLAND.z) < 42 ? .62 : 1)), ss = 1.3 + Math.max(0, c.v * .95 + c.v * (c.v - lead) / 5), ac = 2 * (1 - (c.v / v0) ** 4 - (ss / Math.max(.25, gap)) ** 2);
      c.v = clamp(c.v + clamp(ac, -9, 2) * dt, 0, 14); if (gap < .7) c.v = 0; c.brake = damp(c.brake, ac < -1.2 || c.v < .15 ? 1 : 0, 9, dt); c.wait = c.v < .3 ? c.wait + dt : Math.max(0, c.wait - dt * 2); if (c.wait > 1.2 && this.R() < dt * (kind === 2 ? .8 : .1)) this.events.push({ k: 'horn', x: c.x, z: c.z, type: c.type });
      c.s += c.v * dt; if (c.s > c.edge.len) { if (!c.next) { C.splice(i, 1); continue; } c.s -= c.edge.len; c.prev = c.edge; c.edge = c.next; c.next = this.choose(c); }
      const L = c.len * .36; this.sample(c, L, A); this.sample(c, -L, B); const tx = (A.x + B.x) / 2, tz = (A.z + B.z) / 2, k = 1 - Math.exp(-7 * dt), ox = c.x, oz = c.z; c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; const d2 = Math.hypot(A.x - B.x, A.z - B.z); if (c.v > .05 && d2 > .2) { const y = c.yaw; c.yaw = dampAngle(c.yaw, Math.atan2(A.x - B.x, A.z - B.z), 6, dt); c.steer = damp(c.steer, clamp(wrapPi(c.yaw - y) / dt * c.len * .7 / Math.max(1.5, c.v), -.6, .6), 8, dt); } c.spin += Math.hypot(c.x - ox, c.z - oz) / SPEC[c.type].r;
      let pitch = 0; if (c.edge.road.deck) { const D = [c.edge.road.deck], h = deckHeight(D, c.x, c.z) ?? 0, h2 = deckHeight(D, c.x + fx * 2, c.z + fz * 2) ?? h; c.y = damp(c.y, h, 14, dt); pitch = -Math.atan((h2 - h) / 2); } else c.y = damp(c.y, 0, 9, dt); c.quat.setFromEuler(E.set(pitch, c.yaw, SPEC[c.type].bike ? -clamp(c.steer * c.v * .11, -.4, .4) : 0));
    }
  }
  /** Removes a vehicle from AI control so it can become a physics vehicle. */
  take(c) { const L = c.parked ? this.parked : this.cars, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); return c; }
  near(x, z, r) { const o = []; for (const L of [this.cars, this.parked]) for (const c of L) { const d = Math.hypot(c.x - x, c.z - z); if (d < r) { c.d = d; o.push(c); } } return o.sort((a, b) => a.d - b.d); }
  draw(vr, people, P, t, night) {
    for (const c of this.cars) { const S = SPEC[c.type]; c.lights = night > .35 ? 1 : 0; vr.draw(c.type, V.set(c.x, c.y, c.z), c.quat, c.color, c); const d = Math.hypot(c.x - P.x, c.z - P.z); if (S.hide || d > 110) continue; for (let i = 0; i <= c.n && i < S.seat.length; i++) { const l = i ? c.pl[i - 1] : c.look.kind === 'saree' && c.type !== 'scooter' ? c.pl[0] : c.look; Q.set(...S.seat[i]).applyQuaternion(c.quat); people.draw(l.kind, c.x + Q.x, c.y + Q.y, c.z + Q.z, c.yaw, pose(i ? 'sit' : S.pose, t, 0, c.ph + i, { steer: c.steer }), l, 1, S.bike ? -clamp(c.steer * c.v * .11, -.4, .4) : 0); } }
    for (const c of this.parked) if (Math.hypot(c.x - P.x, c.z - P.z) < 120) vr.draw(c.type, V.set(c.x, c.y, c.z), c.quat, c.color, STILL);
  }
}
const E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), Q = new THREE.Vector3(), STILL = {};
export { POLICE };
