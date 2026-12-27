// Quy hoạch thành phố: lưới 16×16 ô, mỗi ô 120 m, đường rộng 28 m.
export const PITCH = 120, ROAD = 28, N = 16, HALF = 960, WALK = 5;
export const BLOCK = PITCH - ROAD, SIDE_Y = 0.18, WATER_Y = -1.6;
/** Mép bắc của bãi biển (hết đường, bắt đầu lối dạo + cát). */
export const BEACH_Z = 854;
export const cellCenter = (i) => -HALF + (i + 0.5) * PITCH;
export const roadPos = (i) => -HALF + i * PITCH;
export const cellOf = (x) => Math.floor((x + HALF) / PITCH);

const LAGOON = new Set(['5,11', '6,11', '7,11', '8,11', '9,11', '9,10', '10,10', '10,9', '11,9']);
const PARK = new Set(['4,7', '11,6', '13,4', '14,8', '2,12', '12,12', '7,3', '13,10']);
/** Loại ô đất: quyết định kiến trúc, cây cối và mật độ người. */
export function cellType(i, j) {
  if (i < 0 || j < 0 || i >= N || j >= N) return 'sea';
  if (j === 15) return 'beach';
  const k = i + ',' + j;
  if (k === '7,7') return 'spire';
  if (k === '8,7') return 'plaza';
  if (LAGOON.has(k)) return 'lagoon';
  if (PARK.has(k)) return 'park';
  if (k === '2,2' || k === '3,2') return 'port';
  if (j === 14 || j === 13) return 'deco';
  if (i <= 3 && j <= 5) return 'industrial';
  if (i >= 12) return 'garden';
  if (i >= 1 && i <= 4 && j >= 8 && j <= 12) return 'old';
  if (i >= 5 && i <= 10 && j >= 4 && j <= 9) return 'downtown';
  return 'mid';
}
export const DISTRICT_NAME = {
  sea: 'Vịnh Hồng', beach: 'Bãi Biển Hoàng Hôn', spire: 'Tháp Long Vân', plaza: 'Quảng Trường Ánh Sáng', lagoon: 'Kênh Ngân Hà', park: 'Vườn Phù Đổng',
  port: 'Cảng Vũ Trụ Lạc Long', deco: 'Đại Lộ Vice', industrial: 'Khu Công Nghiệp Hỏa Tinh', garden: 'Thành Phố Vườn Treo', old: 'Phố Cổ 2099', downtown: 'Lõi Hologram', mid: 'Quận Tân Thế Kỷ',
};
export const districtAt = (x, z) => DISTRICT_NAME[cellType(cellOf(x), cellOf(z))];
/** Tâm đường gần nhất theo một trục. */
export const nearRoad = (v) => roadPos(Math.max(0, Math.min(N, Math.round((v + HALF) / PITCH))));
export function isRoad(x, z) {
  if (Math.abs(x) > HALF + ROAD / 2 || z < -HALF - ROAD / 2 || z > BEACH_Z) return false;
  return Math.abs(x - nearRoad(x)) < ROAD / 2 || Math.abs(z - nearRoad(z)) < ROAD / 2;
}
/** Độ cao mặt đất tự nhiên (chưa tính công trình). */
export function terrainY(x, z) {
  const H = HALF + ROAD / 2;
  if (z > BEACH_Z && z < 1060 && Math.abs(x) < H) return z < 900 ? SIDE_Y : SIDE_Y - (z - 900) * 0.029; // bãi cát thoải xuống biển
  if (Math.abs(x) > H || Math.abs(z) > H) return -14;
  if (isRoad(x, z)) return 0;
  if (cellType(cellOf(x), cellOf(z)) === 'lagoon') {
    const lx = Math.abs(x - cellCenter(cellOf(x))), lz = Math.abs(z - cellCenter(cellOf(z)));
    if (lx < BLOCK / 2 - WALK && lz < BLOCK / 2 - WALK) return -8;
  }
  return SIDE_Y;
}
