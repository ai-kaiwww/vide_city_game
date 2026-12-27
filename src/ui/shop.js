import { WEAPONS } from '../entities/player.js';
import { SPEC, PAINTS } from '../entities/vehicleModels.js';
import { money } from '../core/util.js';
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
/** Cửa hàng: vũ khí, món ăn, xe bay. */
export class Shop {
  constructor(root, hud) {
    this.hud = hud; this.el = document.createElement('div'); this.el.className = 'layer'; this.el.id = 'shop'; root.append(this.el); this.col = PAINTS[0];
    this.el.addEventListener('click', (e) => { if (e.target === this.el || e.target.closest('[data-x]')) return this.close(); const c = e.target.closest('[data-c]'); if (c) { this.col = +c.dataset.c; this.g.sound('ui'); return this.draw(); } const b = e.target.closest('[data-i]'); if (b) this.buy(+b.dataset.i); });
  }
  get g() { return this.hud.g; }
  open(kind) { this.kind = kind; this.note = ''; this.isOpen = true; this.draw(); this.el.classList.add('on'); this.hud.onShop?.(true); }
  close() { if (!this.isOpen) return; this.isOpen = false; this.el.classList.remove('on'); this.g.sound('ui'); this.g.save(); this.hud.onShop?.(false); }
  items() {
    const g = this.g, P = g.player;
    if (this.kind === 'gun') return [
      ...['smg', 'launcher'].filter((k) => !P.own[k]).map((k) => ({ t: WEAPONS[k].name, d: k === 'smg' ? 'Bắn liên thanh, hợp đấu gần. Tặng 150 viên.' : 'Đạn nổ diện rộng, hạ được xe và drone. Tặng 6 quả.', ic: k === 'smg' ? '⌁' : '✺', p: WEAPONS[k].price, f: () => { P.own[k] = 1; P.ammo[k] += WEAPONS[k].pack; P.setWeapon(k); } })),
      ...['pistol', 'smg', 'launcher'].filter((k) => P.own[k]).map((k) => ({ t: `Đạn ${WEAPONS[k].name}`, d: `+${WEAPONS[k].pack} viên · đang có ${P.ammo[k]}`, ic: '▤', p: WEAPONS[k].cost, f: () => (P.ammo[k] += WEAPONS[k].pack) })),
      { t: 'Giáp nano', d: 'Hồi đầy giáp, chặn 70% sát thương', ic: '⛨', p: 800, off: P.armor >= 100, f: () => (P.armor = 100) },
      { t: `Bình phản lực cấp ${Math.min(4, g.upg.jet + 1)}`, d: g.upg.jet >= 4 ? 'Đã nâng tối đa' : 'Bay ba lô phản lực lâu hơn', ic: '⇪', p: 4000 * g.upg.jet, off: g.upg.jet >= 4, f: () => g.upg.jet++ }];
    if (this.kind === 'food') return [
      { t: 'Phở bò Titan', d: 'Hồi đầy máu', ic: '♨', p: 60, off: P.hp >= 100, f: () => (P.hp = 100) },
      { t: 'Bánh mì Neo', d: 'Hồi 40 máu', ic: '◒', p: 25, off: P.hp >= 100, f: () => (P.hp = Math.min(100, P.hp + 40)) },
      { t: 'Cà phê sữa đá nano', d: 'Hồi 20 máu và 30 giáp', ic: '◉', p: 120, off: P.hp >= 100 && P.armor >= 100, f: () => { P.hp = Math.min(100, P.hp + 20); P.armor = Math.min(100, P.armor + 30); } }];
    return ['taxi', 'pod', 'bike', 'gt', 'cop', 'truck', 'bus', 'jet'].map((k) => { const s = SPEC[k], own = g.stats.garage === k || (!g.stats.garage && k === 'gt'); return { t: s.name, car: k, p: own ? 500 : s.price, own, bar: [['Tốc độ', s.vmax / 135], ['Gia tốc', s.acc / 46], ['Độ bền', s.hp / 420]], f: () => { g.stats.garage = k; g.stats.garageColor = this.col; g.callCd = 0; this.after = () => g.callCar(); } }; });
  }
  draw() {
    const g = this.g, T = { gun: ['VŨ KHÍ HỢP PHÁP', 'Có hoá đơn, có bảo hành, không hỏi lý do.'], food: ['PHỞ 3000', 'Nước dùng ninh 900 năm.'], car: ['SHOWROOM XE BAY', 'Xe mua xong thành xe riêng, bấm G để gọi.'] }[this.kind]; this.list = this.items(); const car = this.kind === 'car';
    this.el.innerHTML = `<div class="panel ${car ? 'wide' : ''}"><header><div><b>${T[0]}</b><span>${T[1]}</span></div><em>${money(g.cash)}</em><button data-x aria-label="Đóng">✕</button></header>
      ${car ? `<div class="sw"><span>Màu sơn</span>${PAINTS.map((c) => `<button data-c="${c}" class="${c === this.col ? 'on' : ''}" style="background:${hex(c)}" aria-label="Màu ${hex(c)}"></button>`).join('')}</div>` : ''}
      <div class="items ${car ? 'cars' : ''}">${this.list.map((it, i) => `<button class="it" data-i="${i}" ${it.off || it.p > g.cash ? 'disabled' : ''}>${it.car ? `<canvas data-car="${it.car}" width="384" height="200"></canvas>` : `<i>${it.ic}</i>`}<div class="tx"><b>${it.t}</b>${it.bar ? it.bar.map(([n, k]) => `<small>${n}<u><s style="width:${Math.min(100, k * 100)}%"></s></u></small>`).join('') : `<span>${it.d}</span>`}</div><em>${it.own ? 'Sơn lại ' : ''}${it.off && it.p !== undefined ? 'Đã đủ' : money(it.p)}</em></button>`).join('')}</div><footer>${this.note || 'Bấm vào món muốn mua'}</footer></div>`;
    if (car) this.hud.thumbs?.(this.el.querySelectorAll('canvas[data-car]'), this.col);
  }
  buy(i) { const it = this.list[i], g = this.g; if (!it || it.off || it.p > g.cash) return; g.addCash(-it.p, it.t); g.sound('coin'); it.f(); this.note = `Đã mua ${it.t}`; if (this.after) { const f = this.after; this.after = null; this.close(); setTimeout(f, 200); return; } this.draw(); }
}
