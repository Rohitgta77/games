// Keyboard and mouse. Mouse look uses pointer lock, with click-and-drag as a fallback.
export class Input {
  constructor(el) {
    this.el = el; this.k = new Set(); this.hit = new Set(); this.dx = this.dy = this.wheel = 0; this.on = false; this.drag = false;
    addEventListener('keydown', e => { if (!this.on || e.ctrlKey || e.metaKey || /INPUT|SELECT/.test(e.target.tagName)) return; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.k.add(e.code); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.drag = false; });
    el.addEventListener('mousedown', () => { this.drag = true; if (this.on) this.lock(); }); addEventListener('mouseup', () => { this.drag = false; });
    addEventListener('mousemove', e => { if (this.on && (document.pointerLockElement === el || this.drag)) { this.dx += Math.max(-180, Math.min(180, e.movementX)); this.dy += Math.max(-180, Math.min(180, e.movementY)); } }); el.addEventListener('wheel', e => { if (this.on) this.wheel += Math.sign(e.deltaY); }, { passive: true }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  lock() { if (document.pointerLockElement !== this.el) try { this.el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* drag still works */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(...c) { return c.some(x => this.k.has(x)); } pressed(c) { const h = this.hit.has(c); this.hit.delete(c); return h; }
  get axis() { return { x: (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0), y: (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0) }; }
  end() { this.hit.clear(); this.dx = this.dy = this.wheel = 0; }
  enable(v) { this.on = v; this.k.clear(); this.end(); if (!v) this.unlock(); }
}
