import { terrainY, WATER_Y } from './layout.js';
const C = 40;
const key = (ix, iz) => (ix + 128) * 512 + (iz + 128);

/** Va chạm tĩnh: hộp thẳng trục + trụ đứng trong lưới băm không gian. */
export class Colliders {
  constructor() { this.grid = new Map(); this.stamp = 0; this.list = []; this._out = []; }
  _add(o, x0, z0, x1, z1) {
    o.s = 0; this.list.push(o);
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(o); }
    return o;
  }
  box(x, z, w, d, y0, y1) { return this._add({ t: 0, x, z, hx: w / 2, hz: d / 2, y0, y1 }, x - w / 2, z - d / 2, x + w / 2, z + d / 2); }
  cyl(x, z, r, y0, y1) { return this._add({ t: 1, x, z, r, y0, y1 }, x - r, z - r, x + r, z + r); }
  near(x, z, r) {
    const out = this._out; out.length = 0; const s = ++this.stamp;
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const a = this.grid.get(key(i, j)); if (a) for (const o of a) if (o.s !== s && !o.off) { o.s = s; out.push(o); } }
    return out;
  }
  /** Mặt đứng được cao nhất không vượt quá yMax; nước trả về mặt nước nếu `float`. */
  ground(x, z, yMax, r = 0.2, float = false) {
    let y = terrainY(x, z); this.onWater = false;
    if (y < WATER_Y) { this.onWater = true; if (float) y = WATER_Y; }
    for (const o of this.near(x, z, r)) {
      if (o.y1 > yMax || o.y1 <= y) continue;
      if (o.t === 0 ? Math.abs(x - o.x) < o.hx + r && Math.abs(z - o.z) < o.hz + r : (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2) { y = o.y1; this.onWater = false; }
    }
    return y;
  }
  /** Đẩy hình trụ (bán kính r, từ y0 → y1) ra khỏi vật cản. Trả về pháp tuyến va chạm hoặc null. */
  push(p, r, y0, y1) {
    let hit = null;
    for (const o of this.near(p.x, p.z, r)) {
      if (o.y1 <= y0 || o.y0 >= y1) continue;
      if (o.t === 0) {
        const dx = p.x - o.x, dz = p.z - o.z, cx = Math.max(-o.hx, Math.min(o.hx, dx)), cz = Math.max(-o.hz, Math.min(o.hz, dz)); let ex = dx - cx, ez = dz - cz; const d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); ex /= d; ez /= d; p.x += ex * (r - d); p.z += ez * (r - d); hit = { nx: ex, nz: ez, o }; }
        else { const px = o.hx - Math.abs(dx), pz = o.hz - Math.abs(dz); if (px < pz) { const s = Math.sign(dx) || 1; p.x = o.x + s * (o.hx + r); hit = { nx: s, nz: 0, o }; } else { const s = Math.sign(dz) || 1; p.z = o.z + s * (o.hz + r); hit = { nx: 0, nz: s, o }; } }
      } else {
        const dx = p.x - o.x, dz = p.z - o.z, R = o.r + r, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue; const d = Math.sqrt(d2) || 1e-3; p.x = o.x + dx / d * R; p.z = o.z + dz / d * R; hit = { nx: dx / d, nz: dz / d, o };
      }
    }
    return hit;
  }
  /** Trần thấp nhất phía trên (để nhảy/bay không xuyên). */
  ceiling(x, z, y, r) { let c = Infinity; for (const o of this.near(x, z, r)) if (o.y0 > y && o.y0 < c && (o.t === 0 ? Math.abs(x - o.x) < o.hx + r && Math.abs(z - o.z) < o.hz + r : (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2)) c = o.y0; return c; }
  /** Bắn tia, trả {t, nx, ny, nz} gần nhất hoặc null. */
  ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max, n = null; const s = ++this.stamp;
    if (dy < 0) { const t = (0.1 - oy) / dy; if (t > 0 && t < best && terrainY(ox + dx * t, oz + dz * t) > -2) { best = t; n = [0, 1, 0]; } else { const t2 = (WATER_Y - oy) / dy; if (t2 > 0 && t2 < best) { best = t2; n = [0, 1, 0]; } } }
    let ix = Math.floor(ox / C), iz = Math.floor(oz / C); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1; const ax = Math.abs(dx) < 1e-9 ? Infinity : Math.abs(C / dx), az = Math.abs(dz) < 1e-9 ? Infinity : Math.abs(C / dz);
    let tx = Math.abs(dx) < 1e-9 ? Infinity : ((ix + (dx > 0 ? 1 : 0)) * C - ox) / dx, tz = Math.abs(dz) < 1e-9 ? Infinity : ((iz + (dz > 0 ? 1 : 0)) * C - oz) / dz, t0 = 0;
    for (let g = 0; g < 200 && t0 < best; g++) {
      const a = this.grid.get(key(ix, iz));
      if (a) for (const o of a) {
        if (o.s === s || o.off) continue; o.s = s; let ta = 0, tb = best, nn = null;
        const slab = (p, d, lo, hi, n0) => { if (Math.abs(d) < 1e-9) return p > lo && p < hi; let u = (lo - p) / d, v = (hi - p) / d, sg = -1; if (u > v) { const w = u; u = v; v = w; sg = 1; } if (u > ta) { ta = u; nn = [n0[0] * sg, n0[1] * sg, n0[2] * sg]; } if (v < tb) tb = v; return ta <= tb; };
        if (!slab(oy, dy, o.y0, o.y1, [0, 1, 0])) continue;
        if (o.t === 0) { if (!slab(ox, dx, o.x - o.hx, o.x + o.hx, [1, 0, 0]) || !slab(oz, dz, o.z - o.hz, o.z + o.hz, [0, 0, 1])) continue; }
        else { const mx = ox - o.x, mz = oz - o.z, A = dx * dx + dz * dz, B = mx * dx + mz * dz, D = B * B - A * (mx * mx + mz * mz - o.r * o.r); if (A < 1e-9) { if (mx * mx + mz * mz > o.r * o.r) continue; } else { if (D < 0) continue; const q = Math.sqrt(D), u = (-B - q) / A, v = (-B + q) / A; if (u > ta) { ta = u; nn = [(mx + dx * u) / o.r, 0, (mz + dz * u) / o.r]; } if (v < tb) tb = v; if (ta > tb) continue; } }
        if (nn && ta < best && ta > 0) { best = ta; n = nn; }
      }
      if (tx < tz) { t0 = tx; tx += ax; ix += sx; } else { t0 = tz; tz += az; iz += sz; }
    }
    return n ? { t: best, nx: n[0], ny: n[1], nz: n[2] } : null;
  }
  /** Có vật cản giữa hai điểm không? */
  blocked(a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; const h = this.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, l - 0.5); return !!h; }
}
