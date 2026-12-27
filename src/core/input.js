/** Bàn phím + chuột + tay cầm + cảm ứng, quy về "hành động" chung. */
const MAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyC: 'down', KeyQ: 'down', KeyF: 'enter', KeyE: 'use', KeyM: 'map', Tab: 'map', KeyR: 'radio', KeyH: 'horn', KeyG: 'call', KeyB: 'dance', KeyT: 'time', KeyV: 'cam', Escape: 'pause', KeyP: 'pause', Digit1: 'w1', Digit2: 'w2', Digit3: 'w3', Digit4: 'w4', Enter: 'ok' };
const PAD = { 0: 'jump', 1: 'down', 2: 'use', 3: 'enter', 4: 'wprev', 5: 'horn', 6: 'aim', 7: 'fire', 8: 'map', 9: 'pause', 10: 'sprint', 12: 'radio', 13: 'call', 14: 'dance', 15: 'wnext' };
export class Input {
  constructor(el) {
    this.el = el; this.k = new Set(); this.hit = new Set(); this.mx = this.my = 0; this.sens = 1; this.enabled = false; this.stick = [0, 0]; this.touch = false; this.lastLook = 0; this.padPrev = {}; this.drag = false;
    addEventListener('keydown', (e) => { const a = MAP[e.code]; if (!a) return; if (this.enabled || e.code === 'Tab') e.preventDefault(); if (!e.repeat) this.press(a); }); addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.k.delete(a); }); addEventListener('blur', () => this.k.clear());
    el.addEventListener('mousedown', (e) => { if (!this.enabled || this.touch) return; if (!this.locked) { this.lock(); if (this.noLock) this.drag = true; if (!this.noLock) return; } this.press(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : 'wnext'); }); addEventListener('mouseup', (e) => { this.drag = false; this.k.delete(e.button === 0 ? 'fire' : 'aim'); });
    addEventListener('mousemove', (e) => { if (!this.enabled || this.touch) return; if (this.locked || this.noLock) { const m = 160; this.mx += Math.max(-m, Math.min(m, e.movementX)); this.my += Math.max(-m, Math.min(m, e.movementY)); if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) this.lastLook = performance.now(); } });
    el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', (e) => { if (this.enabled) this.press(e.deltaY > 0 ? 'wnext' : 'wprev', true); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const l = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) this.ever = true; if (l && !this.locked && this.enabled) this.onUnlock?.(); }); document.addEventListener('pointerlockerror', () => this.failLock());
  }
  /** Trình duyệt chặn khóa chuột trong ~1 giây sau khi bấm Esc, nên chỉ bỏ hẳn khóa chuột khi chưa từng khóa được. */
  failLock() { this.fails = (this.fails || 0) + 1; if (!this.ever && this.fails > 2) this.noLock = true; }
  lock() { if (this.touch || this.noLock || this.locked) return; if (!this.el.requestPointerLock) { this.noLock = true; return; } try { this.el.requestPointerLock()?.catch?.(() => this.failLock()); } catch { this.failLock(); } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  press(a, once) { this.hit.add(a); if (!once) this.k.add(a); }
  release(a) { this.k.delete(a); }
  down(a) { return this.k.has(a); } pressed(a) { return this.hit.has(a); }
  poll(dt) { const g = navigator.getGamepads?.()[0]; if (!g) return; const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v); this.stick = [dz(g.axes[0]), dz(g.axes[1])]; this.padUsed = this.stick[0] || this.stick[1]; const lx = dz(g.axes[2]), ly = dz(g.axes[3]); if (lx || ly) { this.mx += lx * dt * 1150; this.my += ly * dt * 800; this.lastLook = performance.now(); } for (const b in PAD) { const d = g.buttons[b]?.pressed; if (d && !this.padPrev[b]) this.press(PAD[b]); else if (!d && this.padPrev[b]) this.release(PAD[b]); this.padPrev[b] = d; } }
  move() { let x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0), y = (this.down('fwd') ? 1 : 0) - (this.down('back') ? 1 : 0); if (this.stick[0] || this.stick[1]) { x = this.stick[0]; y = -this.stick[1]; } const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }
  look() { const r = [this.mx * 0.0021 * this.sens, this.my * 0.0021 * this.sens]; this.mx = this.my = 0; return r; }
  end() { this.hit.clear(); }

  /** Nút ảo cho điện thoại. */
  enableTouch(root) {
    this.touch = true; const d = document.createElement('div'); d.id = 'touch'; d.innerHTML = `<div id="joy"><i></i></div><div id="tb">${[['fire', '✦'], ['jump', '▲'], ['down', '▼'], ['sprint', '»'], ['enter', 'XE'], ['use', 'E'], ['aim', '◎'], ['wnext', '⇄']].map(([a, t]) => `<b data-a="${a}">${t}</b>`).join('')}</div><b id="tm" data-a="map">BẢN ĐỒ</b><b id="tp" data-a="pause">II</b>`; root.append(d);
    const joy = d.querySelector('#joy'), nub = joy.firstChild; let jid = null, look = null; const J = (t) => { const r = joy.getBoundingClientRect(), R = r.width / 2; let x = (t.clientX - r.left - R) / R, y = (t.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = [x, y]; nub.style.transform = `translate(${x * 42}px,${y * 42}px)`; };
    joy.addEventListener('touchstart', (e) => { e.preventDefault(); jid = e.changedTouches[0].identifier; J(e.changedTouches[0]); }); const mv = (e) => { for (const t of e.changedTouches) { if (t.identifier === jid) J(t); else if (look && t.identifier === look.id) { this.mx += (t.clientX - look.x) * 2.4; this.my += (t.clientY - look.y) * 2.4; look.x = t.clientX; look.y = t.clientY; this.lastLook = performance.now(); } } }; addEventListener('touchmove', mv, { passive: true });
    addEventListener('touchend', (e) => { for (const t of e.changedTouches) { if (t.identifier === jid) { jid = null; this.stick = [0, 0]; nub.style.transform = ''; } if (look && t.identifier === look.id) look = null; } }); this.el.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; look = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
    d.querySelectorAll('[data-a]').forEach((b) => { b.addEventListener('touchstart', (e) => { e.preventDefault(); b.classList.add('on'); this.press(b.dataset.a); }); b.addEventListener('touchend', () => { b.classList.remove('on'); this.release(b.dataset.a); }); });
  }
}
