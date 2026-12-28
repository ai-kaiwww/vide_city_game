/** Mở kênh của chủ game: lúc bấm vào chơi, rồi lặp lại sau mỗi 10 phút chơi. */
export const LINKS = ['https://www.youtube.com/@kaiwin9931?sub_confirmation=1', 'https://www.tiktok.com/@peak95168/video/7723895267388378386'];
const EVERY = 600; // giây chơi thật, không tính lúc tạm dừng

/**
 * Trình duyệt chỉ cho mở tab ngay khi người chơi bấm chuột hoặc phím, và thường mỗi lần bấm chỉ được một tab.
 * Vì vậy link nằm trong hàng đợi, cái nào chưa mở được thì chờ lần bấm kế tiếp.
 */
export class Links {
  constructor(app) {
    this.app = app; this.q = []; this.t = 0; this.started = false;
    addEventListener('click', () => this.flush()); addEventListener('keydown', (e) => { if (e.code !== 'Escape' && !e.metaKey && !e.ctrlKey) this.flush(); }); addEventListener('touchend', () => { if (app.live) this.flush(); }); // ngoài lúc chơi thì để click lo, khỏi mở trước khi nút kịp chạy
  }
  start() { if (this.started) return; this.started = true; this.q = [...LINKS]; }
  tick(dt) { this.t += Math.min(dt, 1); if (this.t >= EVERY) { this.t = 0; this.q = [...LINKS]; } }
  flush() {
    if (!this.q.length || navigator.userActivation?.isActive === false) return; let n = 0;
    while (this.q.length) { const w = window.open(this.q[0], '_blank'); if (!w) break; try { w.opener = null; } catch { /* tab đã sang trang khác */ } this.q.shift(); n++; }
    if (n) this.app.pause();
  }
}
