// Assembles the city and streams detailed chunks around the player; distant chunks use a light skyline mesh.
import * as THREE from 'three';
import { Geo } from '../core/geo.js';
import { CHUNK, FIELD, TEMPLE, BOUNDS } from '../core/config.js';
import { loadOSM, along, templeAngle } from './osm.js';
import { makeLots } from './lots.js';
import { buildLot, buildFar, heightOf } from '../buildings/building.js';
import { placeProps, buildProp } from '../environment/props.js';
import * as LM from '../buildings/landmarks.js';
import { cityMaterial, atlasMaterial, groundMaterial, setField, setLamps } from '../rendering/materials.js';
import { inPoly } from '../core/util.js';

const tick = () => new Promise(r => setTimeout(r));
export class World {
  async load(scene, atlas, q, progress) {
    this.q = q; this.scene = scene; this.atlas = atlas; const w = this.osm = await loadOSM('assets/map/kanpur-osm.json'); progress(.15); await tick();
    this.field = w.field; this.graph = w.graph; setField(w.field.tex); this.lots = makeLots(w); progress(.35); await tick();
    const ctx = this.ctx = { lamps: [], cols: [], decks: [], plats: [] }; this.city = cityMaterial(); this.atl = atlasMaterial(atlas.tex);
    const g = new Geo(atlas); LM.ghantaGhar(g, ctx.lamps); LM.chowraha(g, ctx);
    const dir = templeAngle(w); this.temple = LM.temple(g, ctx, dir); this.temple.cow = LM.templeNeighbours(g, ctx, dir); LM.station(g, w, ctx); LM.flyovers(g, w, ctx); progress(.45); await tick();
    for (const m of g.meshes(this.city, this.atl)) { m.frustumCulled = false; scene.add(m); } // landmarks stay loaded
    this.hands = LM.clockHands(); scene.add(...this.hands.groups); this.trains = new LM.Trains(scene, w, atlas, this.city, this.atl); ctx.cols.push(...this.trains.boxes);
    placeProps(w, this.lots, ctx); setLamps(ctx.lamps); progress(.55); await tick();
    const gm = new THREE.PlaneGeometry(FIELD.size, FIELD.size, 8, 8).rotateX(-Math.PI / 2).translate(FIELD.x0 + FIELD.size / 2, 0, FIELD.z0 + FIELD.size / 2), ground = new THREE.Mesh(gm, groundMaterial()); ground.receiveShadow = true; scene.add(ground);
    this.chunks = new Map(); const C = (x, z) => { const i = Math.floor(x / CHUNK), j = Math.floor(z / CHUNK), k = i * 1000 + j; let c = this.chunks.get(k); if (!c) this.chunks.set(k, c = { k, x: (i + .5) * CHUNK, z: (j + .5) * CHUNK, lots: [], items: [], near: null, far: null, job: null }); return c; };
    for (const l of this.lots.lots) C(l.x, l.z).lots.push(l); for (const it of ctx.items) C(it.x, it.z).items.push(it);
    let n = 0; for (const c of this.chunks.values()) { if (c.lots.length) { const f = new Geo(atlas); for (const l of c.lots) buildFar(f, l); c.far = f.meshes(this.city, this.atl)[0]; c.far.castShadow = false; scene.add(c.far); } if (++n % 24 === 0) { progress(.55 + .4 * n / this.chunks.size); await tick(); } }
    progress(1);
  }
  /** Builds at most `ms` milliseconds of geometry per call so streaming never stalls a frame for long. */
  stream(x, z, ms) {
    const R = this.q.near, t0 = performance.now(); let best = null, bd = 1e9, pending = 0;
    for (const c of this.chunks.values()) {
      const d = Math.hypot(c.x - x, c.z - z); c.d = d; if (c.far) { c.far.visible = !c.near && d < this.q.far; }
      if (d < R + CHUNK * .4) { if (!c.near) { pending++; if (d < bd) { bd = d; best = c; } } } else if (d > R + CHUNK * 1.3 && c.near) { for (const m of c.near) { this.scene.remove(m); m.geometry.dispose(); } c.near = null; c.job = null; } else if (c.job && !c.near) c.job = null;
      if (c.near) for (const m of c.near) m.castShadow = d < this.q.shadowR + CHUNK;
    }
    while (best && performance.now() - t0 < ms) {
      const c = best, j = c.job ||= { g: new Geo(this.atlas), i: 0 }, N = c.lots.length + c.items.length;
      while (j.i < N && performance.now() - t0 < ms) { if (j.i < c.lots.length) buildLot(j.g, c.lots[j.i], this.field); else buildProp(j.g, c.items[j.i - c.lots.length]); j.i++; }
      if (j.i >= N) { c.near = j.g.meshes(this.city, this.atl); for (const m of c.near) this.scene.add(m); if (c.far) c.far.visible = false; c.job = null; pending--; best = null; bd = 1e9; for (const o of this.chunks.values()) if (!o.near && o.d < R + CHUNK * .4 && o.d < bd) { bd = o.d; best = o; } }
    }
    return pending;
  }
  /** Ground height: bridges and platforms sit above the flat street level. */
  height(x, z, yRef = 1e9) { const d = LM.deckHeight(this.ctx.decks, x, z, yRef); if (d !== null) return d; for (const p of this.ctx.plats) if (yRef > -.5 && inPoly(x, z, p.pts)) return p.y; return 0; }
  get heightOf() { return heightOf; }
}
export { along };
