import * as THREE from 'three';
import '@fontsource/chakra-petch/500.css'; import '@fontsource/chakra-petch/600.css'; import '@fontsource/chakra-petch/700.css';
import '@fontsource/be-vietnam-pro/400.css'; import '@fontsource/be-vietnam-pro/500.css'; import '@fontsource/be-vietnam-pro/600.css';
import './ui/style.css';
import './gfx/globals.js';
import { G } from './gfx/globals.js';
import { Sky } from './gfx/sky.js';
import { Pipeline, QUALITY } from './gfx/pipeline.js';
import { City } from './world/city.js';
import { CityLight } from './gfx/citylight.js';
import { Colliders } from './world/colliders.js';
import { Props } from './world/props.js';
import { Traffic } from './world/traffic.js';
import { Decor } from './world/decor.js';
import { loadModels } from './core/assets.js';
import { Audio3000 } from './core/audio.js';
import { Input } from './core/input.js';
import { Links } from './core/links.js';
import { setCarModels } from './entities/vehicleModels.js';
import { initRigs } from './entities/rig.js';
import { Game } from './game/game.js';
import { Hud } from './ui/hud.js';
import { Loader, Menu } from './ui/menu.js';
import { thumbs } from './ui/thumbs.js';
import { smooth } from './core/util.js';

const ui = document.querySelector('#ui'), canvas = document.querySelector('#c');
const load = new Loader(ui); const breathe = () => new Promise((r) => setTimeout(r, 0)); const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TIERS = ['low', 'medium', 'high', 'ultra'];
/** Cảnh quay cho menu: [từ, đến, nhìn từ, nhìn đến]. */
const SHOTS = [[V(-150, 26, 1010), V(120, 34, 985), V(-20, 34, 700), V(20, 60, 600)], [V(330, 150, 640), V(230, 215, 520), V(0, 190, 0), V(-40, 270, -60)], [V(-60, 7, 846), V(60, 9, 838), V(200, 12, 836), V(300, 16, 832)], [V(-900, 230, 340), V(-620, 300, 420), V(0, 190, -40), V(-20, 260, -40)], [V(160, 60, 1330), V(-40, 46, 1290), V(0, 44, 1140), V(-20, 70, 900)]];

class App {
  async boot() {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.fatal('Trình duyệt vừa ngắt đồ họa. Hãy tải lại trang.'); });
    const scene = (this.scene = new THREE.Scene()), camera = (this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.25, 9000));
    load.set(0.03, 'Đang tải mô hình…'); const VN = 'PHỞ BÁNH MÌ ĐẠI LỘ Neon'; await Promise.all([document.fonts.load('700 64px "Chakra Petch"', VN), document.fonts.load('600 16px "Chakra Petch"', VN), document.fonts.load('500 16px "Be Vietnam Pro"', VN)]);
    const models = loadModels((f) => load.set(0.03 + f * 0.12)); const sky = (this.sky = new Sky(scene, r)); sky.hour = 9.6; const col = new Colliders(), city = new City(scene, col);
    load.set(0.15, 'Đang xây thành phố năm 3000…'); let t = performance.now(); for (const p of city.build()) if (performance.now() - t > 40) { load.set(0.15 + (p || 0) * 0.4); await breathe(); t = performance.now(); }
    this.light = new CityLight(r, col); sky.light = this.light;
    const M = await models; setCarModels(M.car_hi.scene, M.car_lo.scene); initRigs(M); load.set(0.58, 'Đang thả xe bay lên trời…'); await breathe();
    const props = new Props(scene, city), traffic = new Traffic(scene, QUALITY.high), decor = new Decor(scene, city, M); await breathe();
    this.city = city; const pipe = (this.pipe = new Pipeline(r, scene, camera)); this.input = new Input(canvas); this.hud = new Hud(ui); this.audio = new Audio3000(); this.links = new Links(this);
    const game = (this.game = new Game({ scene, camera, pipe, sky, col, city, props, traffic, decor, audio: this.audio, hud: this.hud, input: this.input })); this.opt = game.opt; this.opt.fps ??= false;
    load.set(0.64, 'Đang gọi dân cư ra phố…'); for (const p of game.prewarm(QUALITY.high)) { load.set(0.64 + p * 0.12); await breathe(); }
    this.hud.attach(game); this.hud.thumbs = (list, color) => thumbs(r, scene, list, color); this.hud.onShop = (on) => this.hold(on); this.menu = new Menu(ui, this); this.applyOpt();
    scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });
    load.set(0.78, 'Đang chuẩn bị ánh sáng…'); await this.calibrate(); load.set(1, 'Xong!');
    this.input.onUnlock = () => this.pause(); addEventListener('resize', () => { pipe.resize(); this.dirty = true; if (this.mapOpen) this.hud.map.drawBig(); }); addEventListener('blur', () => { if (this.live && !this.input.noLock) this.pause(); }); addEventListener('pagehide', () => { if (game.state === 'play' && !game.missions.cur) game.save(); });
    if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) { this.input.enableTouch(this.hud.el); ui.classList.add('touch'); }
    this.fpsE = Object.assign(document.createElement('div'), { id: 'fps' }); this.fpsE.style.cssText = 'position:absolute;left:8px;top:4px;font:600 13px var(--t);opacity:.85'; ui.append(this.fpsE);
    this.toMenu(); this.last = performance.now(); requestAnimationFrame((n) => this.frame(n)); load.done(); document.title = 'VỊNH NEON 3000';
  }
  fatal(t) { this.dead = true; const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#0a2a52;font-size:20px;padding:30px;text-align:center'; d.textContent = t; ui.append(d); }

  // ------------------------------------------------------------ chất lượng
  /** Dựng sẵn shader ở vài góc nhìn rồi đo máy để chọn mức đồ họa vừa sức. */
  async calibrate() {
    const g = this.game, cam = this.camera, gl = this.r.getContext(), px = new Uint8Array(4); const draw = () => { this.r.info.reset(); this.pipe.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const auto = this.opt.quality === 'auto'; this.tier = auto ? 'high' : this.opt.quality; this.setTier(this.tier); g.fx.warm?.(); let i = 0; for (const s of SHOTS) { cam.position.copy(s[0]); cam.lookAt(s[2]); g.traffic.started = false; for (let k = 0; k < 6; k++) g.update(0.05, this.input); draw(); load.set(0.78 + ++i * 0.035); await breathe(); }
    const time = () => { draw(); draw(); let best = 1e9; for (let b = 0; b < 4; b++) { const t = performance.now(); for (let k = 0; k < 4; k++) draw(); best = Math.min(best, (performance.now() - t) / 4); if (best > 60) break; } return best; };
    const bench = () => Math.max(...[1, 2].map((k) => { cam.position.copy(SHOTS[k][0]); cam.lookAt(SHOTS[k][2]); return time(); }));
    if (auto) { let ms = bench(); if (ms > 15.5) { await new Promise((r) => setTimeout(r, 500)); ms = Math.min(ms, bench()); } /* lần đầu driver còn biên dịch shader nên đo lại cho công bằng */ if (ms > 34) this.tier = 'low'; else if (ms > 15.5) this.tier = 'medium'; this.bench = ms; if (this.tier !== 'high') { this.setTier(this.tier); draw(); } }
  }
  get quality() { return QUALITY[this.tier]; }
  setTier(k) { this.tier = k; const q = QUALITY[k], m = this.city.mats, D = (d, n, on) => { if ((n in d.defines) === on) return; on ? (d.defines[n] = '') : delete d.defines[n]; d.needsUpdate = true; }; D(m.solid, 'INTERIOR', q.detail > 0); D(m.ground, 'REFLECT', q.refl > 0); this.sky.sun.shadow.mapSize.setScalar(q.shadow); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; this.pipe.setQuality(q); this.game.setQuality(q); this.avg = 0; this.slowT = this.fastT = 0; this.cap = 1; }
  /** Độ phân giải động: máy đuối thì hạ nhẹ, máy khỏe lại thì nâng lên. */
  adapt(ms, dt) {
    if (ms > 200) return; this.avg = this.avg ? this.avg + (ms - this.avg) * 0.04 : ms; const p = this.pipe; if (this.avg > 19.5) { this.slowT += dt; this.fastT = 0; } else { this.slowT = 0; if (this.avg < 17.4) this.fastT += dt; }
    if (this.slowT > 1.4) { this.slowT = 0; if (p.scale > 0.66) { this.cap = Math.min(this.cap, p.scale - 0.01); p.scale = Math.max(0.62, p.scale - 0.1); p.resize(); this.avg = 0; } else if (this.opt.quality === 'auto' && this.tier !== 'low') { const k = TIERS[TIERS.indexOf(this.tier) - 1]; this.setTier(k); } }
    else if (this.fastT > 9 && p.scale < Math.min(1, this.cap)) { this.fastT = 0; p.scale = Math.min(1, this.cap, p.scale + 0.05); p.resize(); }
  }

  // ------------------------------------------------------------ trạng thái
  get live() { return this.game.state === 'play' && !this.held; }
  hold(on) { this.held = on; this.input.enabled = !on; this.input.k.clear(); this.input.hit.clear(); this.input.stick = [0, 0]; if (on) this.input.unlock(); else this.input.lock(); }
  click() { this.audio.start(); this.audio.play('ui'); }
  hasSave() { return this.game.hasSave(); }
  applyOpt() { const o = this.opt; this.audio.vol = o.vol; this.audio.mus = o.mus; this.input.sens = o.sens; }
  setOpt(k, v) { this.opt[k] = v; this.applyOpt(); if (k === 'quality') { this.setTier(v === 'auto' ? (this.bench ? (this.bench > 34 ? 'low' : this.bench > 15.5 ? 'medium' : 'high') : this.tier) : v); this.dirty = true; } this.game.saveOpt(); }
  toMenu() { this.game.state = 'menu'; this.held = false; this.input.enabled = false; this.input.unlock(); this.hud.show(false); this.menu.show(true); this.shot = 0; this.shotT = 0; this.sky.hour = 9.6; this.sky.apply(true); this.game.traffic.started = false; }
  play() { this.menu.show(false); this.game.cine = null; this.game.fadeV = undefined; this.pipe.fx.fade = 1; this.game.begin(); this.game.fadeTo(0); this.hud.show(true); this.hold(false); this.links.start(); }
  cont() { this.game.load(); this.play(); }
  new() { this.game.reset(); this.sky.hour = 8.6; this.sky.apply(true); this.play(); setTimeout(() => this.hud.toast('Ông Sáu Titan đang đợi ở dấu ! gần bãi biển', 5), 1600); }
  pause() { if (!this.live) return; this.hold(true); this.menu.open('stat', true); }
  resume() { this.hold(false); }
  abort() { this.game.missions.fail('Bạn đã bỏ nhiệm vụ'); this.menu.close(); }
  quit() { const g = this.game; if (g.missions.cur) g.missions.fail('quit'); if (g.player.vehicle) g.player.exit(true); g.setWanted(0); g.clearFoes(); g.save(); this.menu.paused = false; this.menu.close(); this.toMenu(); }
  toggleMap(on) { this.mapOpen = on; this.hold(on); this.hud.openMap(on); this.audio.play('ui'); }

  // ------------------------------------------------------------ vòng lặp
  frame(now) {
    if (this.dead) return; requestAnimationFrame((n) => this.frame(n)); const ms = now - this.last; this.last = now; const dt = Math.min(0.05, Math.max(0.001, ms / 1000)), I = this.input, g = this.game; I.poll(dt);
    if (this.mapOpen) { if (I.pressed('map') || I.pressed('pause')) this.toggleMap(false); } else if (this.hud.shopUi.isOpen) { if (I.pressed('pause')) this.hud.shopUi.close(); } else if (this.menu.isOpen) { if (I.pressed('pause')) this.menu.close(); } else if (this.live) { if (I.pressed('pause')) this.pause(); else if (I.pressed('map') && !g.cut) this.toggleMap(true); }
    if (this.mapOpen) this.hud.map.tick(dt); if (this.held) { I.end(); if (this.dirty) { this.dirty = false; this.r.info.reset(); this.pipe.render(); } this.avg = 0; return; }
    if (g.state === 'menu') this.fly(dt); else if (this.live) this.links.tick(ms / 1000); g.update(dt, I); if (g.state === 'play') this.hud.frame(dt); I.end(); this.r.info.reset(); this.pipe.render(); this.adapt(ms, dt);
    if (this.opt.fps) { this.fc = (this.fc || 0) + 1; this.ft = (this.ft || 0) + ms; if (this.ft > 500) { this.fpsE.textContent = `${Math.round(this.fc * 1000 / this.ft)} FPS · ${this.quality.name} ${Math.round(this.pipe.scale * 100)}%`; this.fc = this.ft = 0; } } else if (this.fpsE.textContent) this.fpsE.textContent = '';
  }
  fly(dt) { const D = 13, S = SHOTS[this.shot]; const fresh = this.shotT === 0; this.shotT += dt; const k = this.shotT / D, e = k * 0.75 + smooth(0, 1, k) * 0.25; this.game.cine = [S[0].clone().lerp(S[1], e), S[2].clone().lerp(S[3], e)]; if (fresh) { this.camera.position.copy(S[0]); this.game.traffic.started = false; } const f = this.pipe.fx; f.fade = Math.max(0, 1 - this.shotT / 0.7, (this.shotT - D + 0.6) / 0.6); if (this.shotT > D) { this.shotT = 0; this.shot = (this.shot + 1) % SHOTS.length; } }
}
const app = new App(); if (import.meta.env.DEV) window.app = app;
app.boot().catch((e) => { console.error(e); app.fatal('Không khởi động được đồ họa 3D (WebGL 2). Hãy thử Chrome hoặc Edge bản mới, và bật tăng tốc phần cứng.'); });
