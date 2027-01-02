// Fills the streets with building plots. Mapped OSM footprints are kept; gaps are infilled along the real roads.
import { rng, Grid, polyArea, hash2, inPoly } from '../core/util.js';
import { keepOut, templeZone } from './osm.js';
import { TOWER, TEMPLE, HEROES } from '../core/config.js';

const corners = (x, z, ux, uz, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + ux * a * w / 2 - uz * b * d / 2, z + uz * a * w / 2 + ux * b * d / 2]);
function sat(A, B) {
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length, nx = P[j][1] - P[i][1], nz = P[i][0] - P[j][0], l = Math.hypot(nx, nz) || 1;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of A) { const v = (p[0] * nx + p[1] * nz) / l; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const p of B) { const v = (p[0] * nx + p[1] * nz) / l; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (a1 < b0 + .05 || b1 < a0 + .05) return false;
  }
  return true;
}

/** Local frame of a lot: u runs along the street front, v points from the front into the plot. */
export function makeLots(w) {
  const R = rng(20891), lots = [], grid = new Grid(16), out = keepOut(w), f = w.field;
  const put = l => { l.seed = hash2(Math.round(l.x * 10), Math.round(l.z * 10)); l.i = lots.length; lots.push(l); grid.add(l, l.x, l.z, l.rad); return l; };
  const size = (x, z, p) => { // taller near the chowraha and on main roads
    const c = Math.exp(-Math.hypot(x - TOWER.x, z - TOWER.z) / 320);
    return Math.max(1, Math.min(6, Math.round(1.6 + c * 1.5 + (p >= 3 ? .8 : 0) + R.range(-.9, 1.2))));
  };
  for (const h of HEROES) { const pts = polyArea(h.pts) < 0 ? [...h.pts].reverse() : h.pts, x = pts.reduce((a, p) => a + p[0], 0) / pts.length, z = pts.reduce((a, p) => a + p[1], 0) / pts.length; put({ x, z, poly: pts, conv: pts, rad: Math.max(...pts.map(p => Math.hypot(p[0] - x, p[1] - z))), floors: h.floors, front: true, p: 4, hero: h.name, style: h.style }); }
  const zone = templeZone(w);
  for (const b of w.buildings) { // mapped footprints
    if (b.kind === 'train_station' || b.kind === 'roof' || b.pts.length < 3) continue;
    let x = 0, z = 0; for (const p of b.pts) { x += p[0]; z += p[1]; } x /= b.pts.length; z /= b.pts.length;
    if (Math.abs(x - TEMPLE.x) < 6 && Math.abs(z - TEMPLE.z) < 7 || zone(x, z) || b.pts.some(p => zone(p[0], p[1], -.5))) continue;
    put({ x, z, poly: b.pts, conv: b.pts, rad: Math.max(...b.pts.map(p => Math.hypot(p[0] - x, p[1] - z))), floors: Math.min(5, 2 + Math.round(Math.abs(polyArea(b.pts)) / 400 + R.range(0, 1.6))), osm: b.id, front: true, p: 2 });
  }
  const free = (c, x, z, rad) => {
    for (const o of grid.near(x, z, rad)) {
      if (Math.hypot(o.x - x, o.z - z) > o.rad + rad) continue;
      if (o.poly ? (o.poly.some(p => inPoly(p[0], p[1], c)) || c.some(p => inPoly(p[0], p[1], o.poly)) || sat(c, o.poly)) : sat(c, o.conv)) return false;
    }
    return true;
  };
  const clear = (x, z, ux, uz, W, D, m) => {
    const nu = Math.ceil(W / 1.6), nv = Math.ceil(D / 1.6);
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
      const u = (a / nu - .5) * W, v = (b / nv - .5) * D, X = x + ux * u - uz * v, Z = z + uz * u + ux * v;
      if (f.pave(X, Z) < m || out(X, Z)) return false;
    }
    return true;
  };
  const roads = w.roads.filter(r => !r.bridge && !r.tunnel && r.cls !== 'junction' && !r.round && r.cls !== 'steps').sort((a, b) => b.p - a.p);
  for (const r of roads) for (const side of [1, -1]) {
    let carry = 0;
    for (let k = 1; k < r.pts.length; k++) {
      const A = r.pts[k - 1], B = r.pts[k], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1) continue;
      // u = tangent flipped so that (-uz, ux) points away from the road
      const tx = (B[0] - A[0]) / L * side, tz = (B[1] - A[1]) / L * side; let s = carry; carry = 0;
      while (s < L) {
        const W0 = r.p >= 3 ? R.range(5.5, 12) : R.range(4.2, 8.5); let ok = null;
        for (const [W, D] of [[W0, R.range(9, 15)], [W0, 7], [4.4, 5]]) {
          const c = side > 0 ? s + W / 2 : s + W / 2, off = r.hw + r.pave + .12 + D / 2;
          const bx = A[0] + (B[0] - A[0]) / L * c, bz = A[1] + (B[1] - A[1]) / L * c, x = bx - tz * off, z = bz + tx * off;
          if (x < -700 || x > 880 || z < -700 || z > 700) continue;
          if (!clear(x, z, tx, tz, W - .4, D - .3, .02)) continue;
          const cs = corners(x, z, tx, tz, W - .06, D), rad = Math.hypot(W, D) / 2;
          if (!free(cs, x, z, rad)) continue;
          ok = put({ x, z, ux: tx, uz: tz, w: W - .06, d: D, conv: cs, rad, floors: size(x, z, r.p), front: true, p: r.p }); break;
        }
        s += ok ? ok.w + .06 + (R.chance(.07) ? R.range(.8, 2.2) : 0) : 1.4;
      }
      carry = Math.max(0, s - L);
    }
  }
  // block interiors: plainer houses seen over the roofs and from gaps
  const nFront = lots.length;
  for (let x = -640; x < 820; x += 8.5) for (let z = -640; z < 640; z += 8.5) {
    const X = x + R.range(-2, 2), Z = z + R.range(-2, 2), near = grid.near(X, Z, 14); let o = null, best = 1e9;
    for (const l of near) if (l.ux !== undefined) { const q = Math.hypot(l.x - X, l.z - Z); if (q < best) { best = q; o = l; } }
    if (!o) continue;
    for (const [W, D] of [[R.range(7, 10), R.range(7, 11)], [5.5, 5.5]]) {
      if (!clear(X, Z, o.ux, o.uz, W, D, .5)) continue;
      const cs = corners(X, Z, o.ux, o.uz, W, D), rad = Math.hypot(W, D) / 2; if (!free(cs, X, Z, rad)) continue;
      put({ x: X, z: Z, ux: o.ux, uz: o.uz, w: W, d: D, conv: cs, rad, floors: Math.max(1, o.floors + R.int(-1, 0)), front: false, p: 0 }); break;
    }
  }
  // which walls can be seen: only those get windows, pipes and painted advertisements
  const solid = (x, z) => grid.at(x, z).some(o => inPoly(x, z, o.conv));
  for (const l of lots) { if (!l.front || l.ux === undefined) continue; const see = (u, v) => { let n = 0; for (const k of [-.35, 0, .35]) { const a = u ? u * (l.w / 2 + 1.6) : k * l.w, b = v ? v * (l.d / 2 + 1.6) : k * l.d; if (!solid(l.x + l.ux * a - l.uz * b, l.z + l.uz * a + l.ux * b)) n++; } return n > 1; }; l.see = [see(-1, 0), see(1, 0), see(0, 1)]; }
  return { lots, grid, nFront };
}
