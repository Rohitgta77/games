// A drivable vehicle: Rapier rigid body with ray-cast suspension, steering, engine, brakes and reverse.
import * as THREE from 'three';
import { RAPIER, GR, groups, ALL } from '../physics/physics.js';
import { SPEC } from './models.js';
import { clamp, damp, lerp } from '../core/util.js';

const REST = .25, K = 30, SAG = 9.81 / (4 * K), L0 = REST - SAG, Z = new THREE.Vector3(0, 0, 1);
export class Ride {
  constructor(ph, type, color, x, y, z, yaw, v = 0) {
    const S = this.S = SPEC[type]; this.ph = ph; this.type = type; this.color = color; this.steer = 0; this.spin = 0; this.lean = 0; this.brake = 0; this.on = false; this.lights = 0; this.speed = v; this.pos = new THREE.Vector3(x, y, z); this.quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)); this.dq = new THREE.Quaternion(); this.hit = 0; this.health = 100;
    const b = this.body = ph.w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + .06, z).setRotation(this.quat).setLinvel(Math.sin(yaw) * v, 0, Math.cos(yaw) * v).setLinearDamping(.06).setAngularDamping(S.bike ? 2.2 : .9).setCanSleep(false).setCcdEnabled(true));
    const hw = S.w / 2 * .96, hy = (S.h - S.r) / 2 * (S.bike ? .8 : .86), I = S.mass / 3; // low centre of mass keeps tall vehicles upright
    b.setAdditionalMassProperties(S.mass, { x: 0, y: S.r * .75, z: 0 }, { x: I * (hy * hy + S.l * S.l / 4) * 1.1, y: I * (hw * hw + S.l * S.l / 4), z: I * (hw * hw + hy * hy) * (S.bike ? 6 : 1.6) }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.col = ph.w.createCollider(RAPIER.ColliderDesc.cuboid(hw, hy, S.l / 2 * .97).setTranslation(0, S.r + hy, 0).setDensity(0).setFriction(.25).setRestitution(.05).setCollisionGroups(groups(GR.VEH, ALL)), b);
    const c = this.ctl = ph.w.createVehicleController(b); c.indexUpAxis = 1; c.setIndexForwardAxis = 2; const zs = S.wheels.map(w => w[1]), zf = Math.max(...zs), zr = Math.min(...zs), wx = Math.max(.26, ...S.wheels.map(w => w[0]));
    [[wx, zf], [-wx, zf], [wx, zr], [-wx, zr]].forEach(([X, Q], i) => { c.addWheel({ x: X, y: S.r + L0, z: Q }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, S.r); c.setWheelSuspensionStiffness(i, K); c.setWheelMaxSuspensionTravel(i, .22); c.setWheelSuspensionCompression(i, 5); c.setWheelSuspensionRelaxation(i, 6); c.setWheelFrictionSlip(i, 1.9); c.setWheelSideFrictionStiffness(i, 1); c.setWheelMaxSuspensionForce(i, S.mass * 40); });
    this.susp = S.wheels.map(() => 0);
  }
  get yaw() { const q = this.quat; return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); }
  /** input: throttle -1..1, turn -1..1 (left positive), hand brake */
  control(t, turn, hand, dt) {
    const S = this.S, c = this.ctl, v = this.speed, a = Math.abs(v), lim = S.steer * lerp(1, .16, clamp(a / 22)); this.steer = damp(this.steer, turn * lim, S.bike ? 7 : 5.5, dt); let F = 0, B = 0; const wet = this.ph.wet || 0;
    if (this.on) { if (t > 0) v < -.6 ? B = 1 : F = S.F * t * clamp(1.06 - a / S.max); else if (t < 0) v > .6 ? B = 1 : F = S.F * .55 * t * clamp(1.05 - a / 6); else B = .035; } else B = 1; if (this.on && hand) B = 1; if (!t && a < .4) B = .5;
    this.brake = this.on && B > .5 ? 1 : 0; const imp = S.mass * 8.2 / 240 * B; for (let i = 0; i < 4; i++) { c.setWheelEngineForce(i, F / 4); c.setWheelBrake(i, hand && i < 2 ? imp * .3 : imp); c.setWheelFrictionSlip(i, (hand && i > 1 ? .8 : 1.9) * (1 - wet * .3)); } c.setWheelSteering(0, this.steer); c.setWheelSteering(1, this.steer);
    c.updateVehicle(dt, undefined, groups(ALL, GR.GROUND));
  }
  after(dt) {
    const b = this.body, p = b.translation(), q = b.rotation(), v = b.linvel(), S = this.S, c = this.ctl; this.pos.set(p.x, p.y, p.z); this.quat.set(q.x, q.y, q.z, q.w); const f = Z.clone().applyQuaternion(this.quat), old = this.speed; this.speed = v.x * f.x + v.y * f.y + v.z * f.z; this.up = 1 - 2 * (q.x * q.x + q.z * q.z); this.hit = Math.abs(old - this.speed) > 2.6 ? Math.abs(old - this.speed) : 0;
    this.spin += this.speed / S.r * dt; const s = i => clamp(L0 - (c.wheelSuspensionLength(i) ?? L0), -.12, .16); const w = [s(0), s(1), s(2), s(3)]; if (S.wheels.length === 4) this.susp = w; else if (S.wheels.length === 3) this.susp = [(w[0] + w[1]) / 2, w[2], w[3]]; else this.susp = [(w[0] + w[1]) / 2, (w[2] + w[3]) / 2];
    if (S.bike) this.lean = damp(this.lean, clamp(-Math.atan(this.speed * this.speed * Math.tan(this.steer) / (1.3 * 9.81)) * .75, -.62, .62), 6, dt); this.dq.copy(this.quat); if (S.bike) this.dq.multiply(new THREE.Quaternion().setFromAxisAngle(Z, this.lean + (this.on ? 0 : -.16)));
    if (this.up < .25) { this.flip = (this.flip || 0) + dt; if (this.flip > 1.6) { this.place(p.x, p.y + .5, p.z, this.yaw); this.flip = 0; } } else this.flip = 0; if (p.y < -3) this.place(p.x, 1, p.z, this.yaw);
  }
  place(x, y, z, yaw) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)); this.body.setTranslation({ x, y: y + .1, z }, true); this.body.setRotation(q, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.speed = 0; this.pos.set(x, y, z); this.quat.copy(q); }
  /** World position of a local point. */
  at(x, y, z) { return new THREE.Vector3(x, y, z).applyQuaternion(this.dq).add(this.pos); }
  dispose() { this.ph.w.removeVehicleController(this.ctl); this.ph.w.removeRigidBody(this.body); }
}
