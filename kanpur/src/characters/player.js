// Third-person hero: kinematic capsule on foot, seated pose in vehicles, smooth enter and exit.
import * as THREE from 'three';
import { RAPIER, GR, groups, ALL } from '../physics/physics.js';
import { pose, lin } from './people.js';
import { damp, dampAngle, clamp, wrapPi, lerp } from '../core/util.js';

const R = .27, H = .58, C = R + H;
export class Player {
  constructor(ph, x, z) {
    this.ph = ph; this.pos = new THREE.Vector3(x, 0, z); this.yaw = 0; this.v = 0; this.vy = 0; this.ph0 = 0; this.ground = true; this.air = 0; this.ride = null; this.trans = null; this.health = 100; this.down = 0; this.mode = null; this.turn = 0; this.vel = new THREE.Vector3();
    this.look = { kind: 'shirt', skin: lin('#9a6644'), top: lin('#27506b'), bot: lin('#2b303a'), acc: lin('#8f4a3c') };
    this.body = ph.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, C + .04, z)); this.col = ph.w.createCollider(RAPIER.ColliderDesc.capsule(H, R).setCollisionGroups(groups(GR.PLAYER, GR.GROUND | GR.STATIC | GR.VEH)), this.body);
    const k = this.kcc = ph.w.createCharacterController(.02); k.enableAutostep(.42, .2, false); k.enableSnapToGround(.35); k.setMaxSlopeClimbAngle(.95); k.setMinSlopeSlideAngle(1.1); k.setApplyImpulsesToDynamicBodies(false);
  }
  teleport(x, y, z, yaw = this.yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.v = this.vy = 0; this.vel.set(0, 0, 0); this.body.setTranslation({ x, y: y + C + .04, z }, true); this.body.setNextKinematicTranslation({ x, y: y + C + .04, z }); }
  /** inp: {x,y (move), sprint, jump}; cam: yaw of the camera */
  step(dt, inp, cam) {
    if (this.trans || this.ride) return; let mx = inp.x, my = inp.y; if (this.down > 0) { this.down -= dt; mx = my = 0; } if (this.mode) { if (mx || my || inp.jump) this.mode = null; else return; }
    const l = Math.hypot(mx, my), fx = Math.sin(cam), fz = Math.cos(cam), want = l > .1 ? (inp.sprint ? 6 : 2.3) : 0; this.v = damp(this.v, want, want > this.v ? 6 : 10, dt);
    if (l > .1) { const dx = fx * my - fz * mx, dz = fz * my + fx * mx, t = Math.atan2(dx, dz), o = this.yaw; this.yaw = dampAngle(this.yaw, t, this.ground ? 10 : 3, dt); this.turn = damp(this.turn, clamp(wrapPi(t - o), -1, 1), 8, dt); } else this.turn = damp(this.turn, 0, 8, dt);
    if (this.ground && inp.jump && this.down <= 0) { this.vy = 4.7; this.ground = false; this.jumped = true; } this.vy -= 13.5 * dt; const d = { x: Math.sin(this.yaw) * this.v * dt, y: this.vy * dt, z: Math.cos(this.yaw) * this.v * dt };
    this.jumped && this.vy > 0 ? this.kcc.disableSnapToGround() : this.kcc.enableSnapToGround(.35); this.kcc.computeColliderMovement(this.col, d, undefined, groups(GR.PLAYER, GR.GROUND | GR.STATIC | GR.VEH)); const m = this.kcc.computedMovement(), p = this.body.translation(); const was = this.ground; this.ground = this.kcc.computedGrounded() || (this.vy < -.3 && m.y > d.y * .4); // resting on a car edge counts as standing, or the fall speed would keep growing
    if (this.ground && this.vy < 0) { if (!was && this.vy < -9) { this.hurt((-this.vy - 9) * 11); this.down = .9; } this.vy = -1; this.jumped = false; } this.air = this.ground ? 0 : this.air + dt; const n = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }; if (n.y < -4) n.y = C + .5; this.body.setNextKinematicTranslation(n);
    this.vel.set(m.x / dt, 0, m.z / dt); const real = Math.hypot(m.x, m.z) / dt; if (this.ground) { const o = this.ph0; this.ph0 += real * dt * (real > 3.4 ? 2.55 : 4.1); this.stepped = Math.floor(o / Math.PI) !== Math.floor(this.ph0 / Math.PI) && real > .5; } this.rv = damp(this.rv || 0, real, 12, dt); this.pos.set(n.x, n.y - C - .02, n.z);
  }
  hurt(d) { this.health = clamp(this.health - d, 0, 100); this.pain = 1; }
  enter(r) { this.trans = { t: 0, r, from: this.pos.clone(), yaw: this.yaw, out: false }; this.v = 0; this.rv = 0; this.col.setEnabled(false); }
  exit(x, y, z) { const r = this.ride; this.ride = null; this.trans = { t: 0, r, from: new THREE.Vector3(x, y, z), yaw: r.yaw, out: true }; r.on = false; }
  /** Draws the hero and advances enter/exit. Returns 'in' or 'out' when a transition finishes. */
  draw(people, t, dt) {
    let ev = null, r = this.ride, T = this.trans; if (T) { T.t += dt / .62; if (T.t >= 1) { this.trans = null; if (T.out) { this.teleport(T.from.x, T.from.y, T.from.z, T.yaw); this.col.setEnabled(true); ev = 'out'; } else { this.ride = r = T.r; r.on = true; ev = 'in'; } T = null; } }
    if (T) { const k = T.out ? 1 - T.t : T.t, e = k * k * (3 - 2 * k), S = T.r.S.seat[0], s = T.r.at(...S), y = T.r.yaw; this.pos.set(lerp(T.from.x, s.x, e), lerp(T.from.y, s.y, e) + Math.sin(k * Math.PI) * .18, lerp(T.from.z, s.z, e)); const a = Float32Array.from(pose(T.r.S.pose, t)), b = pose('move', t, 1.4, k * 7); for (let i = 0; i < 48; i++) b[i] = lerp(b[i], a[i], e); if (!(T.r.S.hide && k > .6)) people.hero.draw(this.pos.x, this.pos.y, this.pos.z, T.yaw + wrapPi(y - T.yaw) * e, b, this.look); return ev; }
    if (r) { const s = r.at(...r.S.seat[0]); this.pos.copy(r.pos); this.yaw = r.yaw; if (!r.S.hide && !this.hide) people.hero.draw(s.x, s.y, s.z, r.yaw, pose(r.S.pose, t, 0, 0, { steer: r.steer }), this.look, 1, r.S.bike ? r.lean : 0); return ev; }
    if (this.hide) return ev; const P = this.down > 0 ? pose('fall', t) : this.mode ? pose(this.mode, t, 0, 1) : !this.ground && this.air > .12 ? pose('jump', t) : this.rv > .25 ? pose('move', t, this.rv, this.ph0, { turn: this.turn }) : pose('idle', t); const f = clamp(this.down * 3); people.hero.draw(this.pos.x, this.pos.y + f * .16, this.pos.z, this.yaw, P, this.look, 1, 0, -1.5 * f); return ev;
  }
}
