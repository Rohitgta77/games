// Turns the OpenStreetMap extract into roads, a drivable graph, footprints and a ground distance field.
import { toXZ, FIELD, ROAD, ISLAND, TEMPLE, LANDMARKS, HEROES } from '../core/config.js';
import { clamp, inPoly, polyArea, segDist } from '../core/util.js';

const LIM = { x0: -760, x1: 940, z0: -780, z1: 800 };
const inside = ([x, z]) => x > LIM.x0 && x < LIM.x1 && z > LIM.z0 && z < LIM.z1;

export async function loadOSM(url) {
  const data = await (await fetch(url)).json();
  const roads = [], rails = [], buildings = [], platforms = [], zones = [], pois = [];
  for (const e of data.elements) {
    const t = e.tags || {};
    if (e.type === 'node') { const [x, z] = toXZ(e.lat, e.lon); if (t.name) pois.push({ x, z, name: t.name, tags: t }); continue; }
    if (e.type !== 'way' || !e.geometry) continue;
    const pts = e.geometry.map(g => toXZ(g.lat, g.lon));
    if (!pts.some(inside)) continue;
    const closed = e.nodes[0] === e.nodes.at(-1);
    if (t.building) { if (closed) { pts.pop(); buildings.push({ id: e.id, kind: t.building, pts: polyArea(pts) < 0 ? pts.reverse() : pts, name: t.name }); } }
    else if (t.railway === 'platform') platforms.push({ name: t.name || '', pts, closed });
    else if (t.railway === 'rail') rails.push({ pts });
    else if (t.highway && ROAD[t.highway]) {
      const c = ROAD[t.highway], oneway = t.oneway === 'yes' || t.junction === 'roundabout';
      let hw = c.hw; if (oneway && c.p >= 3) hw = c.p === 5 ? 4.2 : 3.3;
      if (e.id === 414455922) hw = 3.5; // temple street is clearly wider than a lane in Street View
      const round = t.junction === 'roundabout'; if (round) hw = 7;
      roads.push({ id: e.id, cls: t.highway, hw, pave: c.pave, p: c.p, oneway, round, bridge: t.bridge === 'yes', tunnel: t.tunnel === 'yes', name: t.name || '', pts, nodes: e.nodes });
    } else if (closed && (t.landuse === 'railway' || t.landuse === 'construction' || t.amenity === 'bus_station' || t.leisure === 'park' || t.railway === 'station' || t.public_transport === 'station' || /Yard|Kanpur Central/.test(t.name || ''))) zones.push({ kind: t.landuse || t.leisure || t.amenity || 'railway', name: t.name || '', pts: pts.slice(0, -1) });
  }
  const w = { roads, rails, buildings, platforms, zones, pois };
  w.field = buildField(w);
  w.graph = buildGraph(roads);
  return w;
}

/** R: signed distance to carriageway, G: to pavement, B: to rail ballast, A: 1 for asphalt main roads, 0 for lanes. */
function buildField(w) {
  const { x0, z0, size, res, range } = FIELD, s = size / res, N = res * res;
  const road = new Float32Array(N).fill(99), pave = new Float32Array(N).fill(99), rail = new Float32Array(N).fill(99), cls = new Uint8Array(N);
  const seg = (a, b, r, cb) => {
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - x0) / s)), i1 = Math.min(res - 1, Math.ceil((Math.max(a[0], b[0]) + r - x0) / s));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - z0) / s)), j1 = Math.min(res - 1, Math.ceil((Math.max(a[1], b[1]) + r - z0) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cb(j * res + i, segDist(x0 + (i + .5) * s, z0 + (j + .5) * s, a[0], a[1], b[0], b[1]));
  };
  for (const r of [...w.roads].sort((a, b) => a.p - b.p)) {
    if (r.bridge || r.tunnel) continue;
    const a = r.p >= 3 ? 255 : 0;
    for (let k = 1; k < r.pts.length; k++) seg(r.pts[k - 1], r.pts[k], r.hw + range + 3, (q, d) => {
      const e = d - r.hw; if (e < road[q]) { road[q] = e; cls[q] = a; }
      const g = e - r.pave; if (g < pave[q]) pave[q] = g;
    });
  }
  for (const r of w.rails) for (let k = 1; k < r.pts.length; k++) seg(r.pts[k - 1], r.pts[k], 2.6 + range, (q, d) => { if (d - 2.6 < rail[q]) rail[q] = d - 2.6; });
  // The chowraha: open asphalt disc with the Nehru Park island cut out of it.
  seg([150, 205], [285, 166], 46, (q, d) => { pave[q] = Math.min(pave[q], d - 21); });
  // forecourt on the city side of Kanpur Central
  seg([160, 214], [285, 181], 40, (q, d) => { road[q] = Math.min(road[q], d - 9); pave[q] = Math.min(pave[q], d - 12); cls[q] = d < 11 ? 255 : cls[q]; });
  seg([ISLAND.x, ISLAND.z], [ISLAND.x, ISLAND.z], 46, (q, d) => {
    const disc = d - 32, isl = ISLAND.r - d;
    road[q] = Math.max(Math.min(road[q], disc), isl); pave[q] = Math.min(pave[q], disc - 3); if (d < 34) cls[q] = 255;
  });
  const tex = new Uint8Array(N * 4), e = d => clamp(.5 - d / (2 * range)) * 255;
  for (let q = 0; q < N; q++) { tex[q * 4] = e(road[q]); tex[q * 4 + 1] = e(pave[q]); tex[q * 4 + 2] = e(rail[q]); tex[q * 4 + 3] = cls[q]; }
  const at = (arr, x, z) => { const i = Math.floor((x - x0) / s), j = Math.floor((z - z0) / s); return i < 0 || j < 0 || i >= res || j >= res ? 99 : arr[j * res + i]; };
  return { tex, road: (x, z) => at(road, x, z), pave: (x, z) => at(pave, x, z), rail: (x, z) => at(rail, x, z) };
}

/** Directed edges between shared OSM nodes; traffic and pedestrians both walk this graph. */
function buildGraph(roads) {
  const use = new Map();
  for (const r of roads) { if (r.tunnel) continue; r.nodes.forEach((n, i) => use.set(n, (use.get(n) || 0) + (i === 0 || i === r.nodes.length - 1 ? 2 : 1))); }
  const nodes = new Map(), edges = [];
  const node = (id, p) => { let n = nodes.get(id); if (!n) nodes.set(id, n = { id, x: p[0], z: p[1], out: [], walk: [] }); return n; };
  for (const r of roads) {
    if (r.tunnel || r.cls === 'steps') continue;
    let s = 0;
    for (let i = 1; i < r.pts.length; i++) {
      if (i < r.pts.length - 1 && use.get(r.nodes[i]) < 2) continue;
      const pts = r.pts.slice(s, i + 1), a = node(r.nodes[s], pts[0]), b = node(r.nodes[i], pts.at(-1)); s = i;
      const mk = (p, f, t, rev) => { const cum = [0]; for (let k = 1; k < p.length; k++) cum.push(cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); return { pts: p, cum, len: cum.at(-1), from: f, to: t, road: r, rev, cars: [] }; };
      const f = mk(pts, a, b, false); if (f.len < .5) continue;
      const g = mk([...pts].reverse(), b, a, true); f.twin = g; g.twin = f;
      if (r.p >= 1 && !(r.bridge && r.p < 3)) { a.out.push(f); edges.push(f); if (!r.oneway) { b.out.push(g); edges.push(g); } }
      if (!r.bridge && !r.round) { a.walk.push(f); b.walk.push(g); }
    }
  }
  return { nodes: [...nodes.values()], edges, walks: [...nodes.values()].flatMap(n => n.walk) };
}

/** Point, heading and side offset along an edge at distance s. */
export function along(e, s, out = {}) {
  s = clamp(s, 0, e.len); let k = 1; while (k < e.cum.length - 1 && e.cum[k] < s) k++;
  const a = e.pts[k - 1], b = e.pts[k], l = e.cum[k] - e.cum[k - 1] || 1, t = (s - e.cum[k - 1]) / l;
  out.dx = (b[0] - a[0]) / l; out.dz = (b[1] - a[1]) / l; out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t;
  return out;
}

/** Direction the temple faces: towards the nearest mapped street. */
export function templeAngle(w) {
  let best = 1e9, a = 0; for (const r of w.roads) if (r.p >= 1 && !r.bridge) for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i], dx = q[0] - p[0], dz = q[1] - p[1], t = clamp(((TEMPLE.x - p[0]) * dx + (TEMPLE.z - p[1]) * dz) / (dx * dx + dz * dz || 1)), X = p[0] + dx * t - TEMPLE.x, Z = p[1] + dz * t - TEMPLE.z, d = Math.hypot(X, Z); if (d < best && d > .1) { best = d; a = Math.atan2(X / d, -Z / d); } }
  return a;
}
/** Plots beside and behind the temple that are modelled by hand from Street View. */
export function templeZone(w) {
  const a = templeAngle(w), c = Math.cos(a), s = Math.sin(a), W = LANDMARKS.temple.width / 2;
  return (x, z, m = 0) => { const X = x - TEMPLE.x, Z = z - TEMPLE.z, p = X * c + Z * s, q = -X * s + Z * c; return p > -W - 19.4 - m && p < -W - .3 + m && q > -4.6 - m && q < 10.4 + m; };
}

export function keepOut(w) { // areas that are not filled with generated buildings
  const zone = templeZone(w);
  return (x, z) => Math.hypot(x - ISLAND.x, z - ISLAND.z) < 36 || HEROES.some(h => inPoly(x, z, h.pts)) || Math.hypot(x - 48, z + 45) < 6 || Math.hypot(x - 30, z + 52) < 13
    || Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < 5.6 || Math.hypot(x - TEMPLE.x - 3.6, z - TEMPLE.z - 4) < 2
    || zone(x, z) || w.field.rail(x, z) < 3.5 || w.zones.some(o => inPoly(x, z, o.pts));
}
