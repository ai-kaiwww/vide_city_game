import * as THREE from 'three';
import { GameMap } from './map.js';
import { Shop } from './shop.js';
import { clamp, money } from '../core/util.js';
import { WEAPONS } from '../entities/player.js';
import { districtAt } from '../world/layout.js';

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const KEYS = {
  foot: [['W A S D', 'đi lại'], ['Shift', 'chạy nhanh'], ['Space', 'nhảy, giữ để bay phản lực'], ['F', 'lên / xuống xe'], ['G', 'gọi xe riêng'], ['1–4', 'đổi vũ khí'], ['M', 'bản đồ']],
  car: [['W / S', 'ga / phanh'], ['A D', 'bẻ lái'], ['Shift', 'tăng tốc'], ['Space', 'cất cánh, bay lên'], ['C', 'hạ xuống'], ['R', 'đổi đài'], ['F', 'xuống xe']],
};
const _v = new THREE.Vector3();

/** Lớp giao diện trong lúc chơi. Chỉ chạm DOM khi giá trị thật sự đổi để không tốn khung hình. */
export class Hud {
  constructor(root) {
    this.root = root; this.cache = {}; this.bubbles = []; this.hurts = []; this.shown = { foot: 0, car: 0 };
    this.el = el(`<div id="hud" class="off">
      <div class="bars"><i></i><i></i></div>
      <div id="tl"><div id="obj"></div><div id="timer"></div></div>
      <div id="tr"><div id="stars">${'<i>★</i>'.repeat(5)}</div><div id="cash"><b>₵0</b><span></span></div><div id="wep"><span></span><b></b></div></div>
      <div id="boss"><span></span><div><i></i></div></div>
      <div id="bl"><div id="mini"><canvas></canvas><svg viewBox="0 0 220 220">
          <path class="bg" d="M103 5.2A105 105 0 0 0 103 214.8" pathLength="100"/><path class="hp" d="M103 214.8A105 105 0 0 1 103 5.2" pathLength="100"/>
          <path class="bg" d="M117 5.2A105 105 0 0 1 117 214.8" pathLength="100"/><path class="ar" d="M117 214.8A105 105 0 0 0 117 5.2" pathLength="100"/></svg></div>
        <div id="place"><b></b><span></span></div></div>
      <div id="speedo"><svg viewBox="0 0 200 200"><path class="bg" d="M43.4 156.6A80 80 0 1 1 156.6 156.6" pathLength="100"/><path class="sp" d="M43.4 156.6A80 80 0 1 1 156.6 156.6" pathLength="100"/><path class="bg n" d="M53.3 146.7A66 66 0 1 1 146.7 146.7" pathLength="100"/><path class="ni" d="M53.3 146.7A66 66 0 1 1 146.7 146.7" pathLength="100"/></svg><b>0</b><em>km/h</em><span class="alt"></span><div class="dur"><i></i></div></div>
      <div id="fuel"><span>PHẢN LỰC</span><div><i></i></div></div>
      <div id="cross"><i></i><i></i><i></i><i></i><u></u></div><div id="hitm"></div><div id="hurts"></div>
      <div id="goal"><i></i><span></span></div><div id="bubs"></div>
      <div id="prompt"></div><div id="toast"></div><div id="veh"></div><div id="radio"><b></b><span></span></div>
      <div id="keys"></div><div id="big"><b></b><span></span></div><div id="say"><b></b><p></p></div></div>`);
    root.append(this.el); this.$ = (q) => this.el.querySelector(q);
    this.bigMap = el('<div id="bigmap" class="layer"><canvas></canvas><header><b>BẢN ĐỒ VỊNH NEON</b><span>Bấm vào bản đồ để đặt điểm đến · <kbd>M</kbd> đóng</span></header><ul></ul></div>'); root.append(this.bigMap);
    this.shopUi = new Shop(root, this);
    for (const [k, q] of Object.entries({ obj: '#obj', timerE: '#timer', cashB: '#cash b', cashD: '#cash span', wepN: '#wep span', wepA: '#wep b', prompt: '#prompt', toastE: '#toast', bigE: '#big', sayE: '#say', cross: '#cross', hitm: '#hitm', goalE: '#goal', bubs: '#bubs', hurtsE: '#hurts', veh: '#veh', radioE: '#radio', keysE: '#keys', bossE: '#boss', speedo: '#speedo', fuelE: '#fuel' })) this[k] = this.$(q);
    this.arc = { hp: this.$('.hp'), ar: this.$('.ar'), sp: this.$('.sp'), ni: this.$('.ni') }; this.stE = [...this.el.querySelectorAll('#stars i')];
  }
  attach(g) {
    this.g = g; this.map = new GameMap(g, this.$('#mini canvas'), this.bigMap.querySelector('canvas'));
    const seen = new Set(); this.bigMap.querySelector('ul').innerHTML = g.markers.list.filter((m) => !seen.has(m.label) && !m.mission && seen.add(m.label)).map((m) => `<li><i style="color:${hex(m.col)}">${m.icon}</i>${m.label}</li>`).join('') + '<li><i style="color:#ffd23a">!</i>Nhiệm vụ</li><li><i style="color:#ff5adc">◆</i>Ngọc Ký Ức</li><li><i style="color:#35d8ff">■</i>Xe riêng</li>';
  }
  /** Ghi giá trị chỉ khi khác lần trước. */
  set(k, v, f) { if (this.cache[k] === v) return false; this.cache[k] = v; f(v); return true; }
  text(k, node, v) { this.set(k, v, (x) => (node.textContent = x)); }
  cls(node, c, on) { this.set(c + (node.id || node.className), !!on, (x) => node.classList.toggle(c, x)); }
  pop(node, c = 'on') { node.classList.remove(c); void node.offsetWidth; node.classList.add(c); }
  show(on) { this.el.classList.toggle('off', !on); }

  // ------------------------------------------------------------ thông báo
  toast(t, s = 2) { this.toastE.textContent = t; this.pop(this.toastE); clearTimeout(this.tt); this.tt = setTimeout(() => this.toastE.classList.remove('on'), s * 1000); }
  big(t, sub = '', kind = 'title', ms = 3000) { clearTimeout(this.bt); if (t === null) { this.bigE.className = ''; return; } this.bigE.firstChild.textContent = t; this.bigE.lastChild.textContent = sub; this.bigE.className = ''; void this.bigE.offsetWidth; this.bigE.className = 'on ' + kind; if (kind !== 'bad' || ms < 5000) this.bt = setTimeout(() => (this.bigE.className = ''), ms); }
  say(who, t, col) { if (who === null) { this.sayE.classList.remove('on'); clearInterval(this.st); return; } this.sayE.firstChild.textContent = who; this.sayE.firstChild.style.color = hex(col); const p = this.sayE.lastChild; clearInterval(this.st); p.textContent = t; this.pop(this.sayE); let n = 0; this.st = setInterval(() => { this.g.audio.play('talk'); if (++n > t.length / 7) clearInterval(this.st); }, 85); }
  cash(v, d, why) { const from = this.cv ?? v; this.cv = v; clearInterval(this.ct); let i = 0; this.ct = setInterval(() => { i = Math.min(1, i + 0.09); this.cashB.textContent = money(from + (v - from) * i); if (i >= 1) clearInterval(this.ct); }, 24); if (d) { this.cashD.textContent = `${d > 0 ? '+' : '−'}${money(Math.abs(d))}${why ? ' · ' + why : ''}`; this.cashD.className = d > 0 ? 'up' : 'dn'; this.pop(this.cashD); } }
  stars(n, blink) { this.set('stars', n * 2 + (blink ? 1 : 0), () => { this.stE.forEach((s, i) => s.classList.toggle('on', i < n)); const p = this.stE[0].parentNode; p.classList.toggle('any', n > 0); p.classList.toggle('blink', !!blink); }); }
  objective(h, silent) { this.set('obj', h, (v) => { this.obj.classList.toggle('on', !!v); if (v) this.obj.innerHTML = v; if (v && !silent) this.pop(this.obj, 'new'); }); }
  timer(s, up) { if (s === null) return this.cls(this.timerE, 'on', false); s = Math.max(0, s); this.cls(this.timerE, 'on', true); this.cls(this.timerE, 'hot', !up && s < 15); this.text('tm', this.timerE, `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`); }
  boss(n, f) { this.cls(this.bossE, 'on', n !== null); if (n === null) return; this.text('bn', this.bossE.firstChild, n); this.set('bf', Math.round(clamp(f) * 200), (v) => (this.bossE.querySelector('i').style.transform = `scaleX(${v / 200})`)); }
  cinema(on) { this.el.classList.toggle('cinema', on); }
  vehicle(n) { this.veh.textContent = n; this.pop(this.veh); }
  radio(a) { const s = a.station; this.radioE.firstChild.textContent = '♪ ' + s.n; this.radioE.lastChild.textContent = s.d || ''; this.pop(this.radioE); }
  hit(kill) { this.hitm.classList.toggle('kill', !!kill); this.pop(this.hitm); }
  hurtFrom(p) { if (!p) return; const old = this.hurts.find((h) => h.p === p); if (old) { old.t = 1.2; return; } if (this.hurts.length > 5) return; const e = el('<i></i>'); this.hurtsE.append(e); this.hurts.push({ e, p, t: 1.2 }); }
  bubble(ent, t) { const o = this.bubbles.find((b) => b.ent === ent); if (o) { o.e.textContent = t; o.t = 3; return; } if (this.bubbles.length > 5) return; const e = el('<div></div>'); e.textContent = t; this.bubs.append(e); this.bubbles.push({ e, ent, t: 3 }); }
  shop(kind) { this.shopUi.open(kind); }
  help(k) { if (this.shown[k]++ > 1) return; this.keysE.innerHTML = KEYS[k].map(([a, b]) => `<div><kbd>${a}</kbd>${b}</div>`).join(''); this.pop(this.keysE); clearTimeout(this.kt); this.kt = setTimeout(() => this.keysE.classList.remove('on'), 14000); }

  // ------------------------------------------------------------ mỗi khung hình
  /** Chiếu điểm 3D ra màn hình; trả về false nếu nằm sau lưng. */
  project(p, y = 0) { const c = this.g.camera; _v.copy(p); _v.y += y; _v.applyMatrix4(c.matrixWorldInverse); const back = _v.z > -0.1; _v.applyMatrix4(c.projectionMatrix); this.px = (_v.x * 0.5 + 0.5) * innerWidth; this.py = (0.5 - _v.y * 0.5) * innerHeight; return !back; }
  frame(dt) {
    const g = this.g, P = g.player, v = P.vehicle, A = this.arc; if (this.cache.keymode !== !!v) { this.cache.keymode = !!v; this.help(v ? 'car' : 'foot'); }
    const dash = (k, e, f) => this.set(k, Math.round(clamp(f) * 200), (x) => { e.style.strokeDasharray = `${x / 2} 200`; }); dash('hp', A.hp, P.hp / 100); dash('ar', A.ar, P.armor / 100); this.set('low', P.hp < 28, (x) => A.hp.classList.toggle('low', x));
    const W = WEAPONS[P.weapon] || WEAPONS.fist; this.text('wn', this.wepN, W.name); this.text('wa', this.wepA, P.weapon === 'fist' ? '' : P.ammo[P.weapon]);
    this.cls(this.speedo, 'on', !!v); this.cls(this.fuelE, 'on', !v && (P.fuel < 0.995 || P.jet)); if (v) { this.text('sp', this.speedo.querySelector('b'), Math.round(P.speed * 3.6)); dash('spa', A.sp, P.speed / 140); dash('nia', A.ni, v.nitro); this.text('al', this.speedo.querySelector('.alt'), v.flying ? `▲ ${Math.max(0, Math.round(v.pos.y))} m` : 'mặt đường'); this.set('dur', Math.round(clamp(v.hp / v.spec.hp) * 100), (x) => { const i = this.speedo.querySelector('.dur i'); i.style.transform = `scaleX(${x / 100})`; i.classList.toggle('low', x < 35); }); } else this.set('fu', Math.round(P.fuel * 100), (x) => (this.fuelE.querySelector('i').style.transform = `scaleX(${x / 100})`));
    // tâm ngắm
    const armed = P.weapon !== 'fist'; this.cls(this.cross, 'on', !g.cut && !P.dead); this.cls(this.cross, 'gun', armed); this.cls(this.cross, 'foe', armed && P.over && !P.over.dead); this.cls(this.cross, 'aim', P.aiming);
    // gợi ý thao tác
    this.pt = (this.pt || 0) - dt; if (this.pt < 0) { this.pt = 0.12; const m = g.markers.near; let h = ''; if (P.dead || g.cut) h = ''; else if (!g.input.locked && !g.input.noLock && !g.input.touch) h = 'Bấm chuột vào màn hình để điều khiển'; else if (m && !(m.mission && g.missions.cur)) h = `<kbd>E</kbd>${m.hint}`; else if (v?.type === 'taxi' && !g.missions.cur) h = '<kbd>E</kbd>bắt đầu ca chạy taxi'; else if (!v) { const n = g.nearCar(); if (n) h = `<kbd>F</kbd>lên xe`; } this.set('pr', h, (x) => { if (x) this.prompt.innerHTML = g.input.touch ? x.replace('<kbd>F', '<kbd>XE') : x; this.prompt.classList.toggle('on', !!x); }); this.text('pl', this.$('#place b'), districtAt(P.pos.x, P.pos.z)); const hr = g.sky.hour; this.text('ck', this.$('#place span'), `${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.floor((hr % 1) * 6) * 10).padStart(2, '0')}  ·  năm 3000`); }
    // điểm đến
    const wp = g.markers.wp; this.cls(this.goalE, 'on', !!wp && !g.cut); if (wp && !g.cut) { const d = wp.pos.distanceTo(P.pos), ok = this.project(wp.pos, 3); let x = this.px, y = this.py; const mx = innerWidth / 2, my = innerHeight / 2, X = mx - 70, Y = my - 90; let dx = x - mx, dy = y - my; if (!ok) { const L = Math.hypot(dx, dy) || 1; dx = dx / L * 9999; dy = Math.abs(dy) / L * 9999 + 400; } const k = Math.max(Math.abs(dx) / X, Math.abs(dy) / Y, 1); const out = k > 1 || !ok; this.goalE.style.transform = `translate(${(mx + dx / k).toFixed(1)}px,${(my + dy / k).toFixed(1)}px)`; this.cls(this.goalE, 'out', out); this.set('gc', !!wp.mission, (m) => this.goalE.classList.toggle('mis', m)); this.text('gd', this.goalE.lastChild, d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'); }
    for (let i = this.bubbles.length - 1; i >= 0; i--) { const b = this.bubbles[i]; b.t -= dt; const p = b.ent.pos, ok = b.ent.active !== false && this.project(p, (b.ent.h || 1.7) + 0.35), near = p.distanceToSquared(g.camera.position) < 900; if (b.t < 0 || b.ent.active === false) { b.e.remove(); this.bubbles.splice(i, 1); continue; } b.e.style.opacity = ok && near ? Math.min(1, b.t * 3) : 0; b.e.style.transform = `translate(${this.px.toFixed(1)}px,${this.py.toFixed(1)}px) translate(-50%,-100%)`; }
    for (let i = this.hurts.length - 1; i >= 0; i--) { const h = this.hurts[i]; h.t -= dt; if (h.t < 0) { h.e.remove(); this.hurts.splice(i, 1); continue; } const a = Math.atan2(h.p.x - P.pos.x, h.p.z - P.pos.z) - P.cy; h.e.style.opacity = Math.min(1, h.t * 1.6); h.e.style.transform = `rotate(${-a}rad) translateY(-150px)`; }
    this.map.draw(dt);
  }
  openMap(on) { this.bigMap.classList.toggle('on', on); if (on) { this.map.route(); this.map.drawBig(); } }
}
