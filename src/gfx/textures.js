import * as THREE from 'three';
import { mulberry } from '../core/util.js';

const H_SIGNS = ['PHỞ 3000', 'CÀ PHÊ TRÊN MÂY', 'BÁNH MÌ NEO', 'KARAOKE THIÊN HÀ', 'SỬA XE BAY', 'TRÀ ĐÁ VŨ TRỤ', 'BÚN BÒ SAO HỎA', 'TIỆM CYBER CÔ BA', 'NHA KHOA NANO', 'KHÁCH SẠN NGÂN HÀ', 'BAR TRỌNG LỰC 0', 'CHỢ LINH KIỆN', 'LẨU MẶT TRĂNG', 'TIỆM VÀNG LƯỢNG TỬ', 'GAME NET 9D', 'KEM SAO CHỔI',
  'CƠM TẤM ION', 'THỜI TRANG HOLO', 'NHÀ THUỐC 24/7', 'SPA ROBOT', 'NGÂN HÀNG KIM TINH', 'HỦ TIẾU PLASMA', 'CHÈ THÁI DƯƠNG', 'XE BAY CŨ GIÁ TỐT', 'VŨ KHÍ HỢP PHÁP', 'BIA HƠI QUỸ ĐẠO', 'TÍM CLUB', 'HẢI SẢN VỊNH HỒNG', 'GYM TRỌNG LỰC', 'ĐỒ CỔ THẾ KỶ 21', 'RẠP HOLOGRAM', 'MÌ CAY NOVA'];
const V_SIGNS = ['KARAOKE', 'KHÁCH SẠN', 'CÀ PHÊ', 'PHỞ BÒ', 'SPA', 'LẨU', 'BIA HƠI', 'NET 9D', 'TIỆM MÌ', 'RƯỢU', 'HOLO', 'ROBOT', 'NEON', 'CHỢ ĐÊM', 'VAPOR', 'NHÀ NGHỈ'];
const NEON = ['#ff2d8a', '#19e3ff', '#ffb52e', '#b04dff', '#35ffa8', '#ff5a3c', '#5a8bff', '#ff7ae0'];

/** Atlas 2048²: 32 biển ngang, 16 biển dọc, 4 áp-phích vuông. */
export function makeSignAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'); const r = mulberry(7);
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const glow = (txt, x, y, col, size, maxW) => {
    g.font = `700 ${size}px "Chakra Petch"`; let w = g.measureText(txt).width; if (w > maxW) { size *= maxW / w; g.font = `700 ${size}px "Chakra Petch"`; }
    g.shadowColor = col; g.shadowBlur = 26; g.fillStyle = col; g.fillText(txt, x, y); g.fillText(txt, x, y); g.shadowBlur = 6; g.fillStyle = '#fff'; g.globalAlpha = 0.75; g.fillText(txt, x, y); g.globalAlpha = 1; g.shadowBlur = 0;
  };
  H_SIGNS.forEach((t, i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 128, col = NEON[i % 8], solid = i % 5 === 2;
    g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip();
    const gr = g.createLinearGradient(x, y, x + 512, y + 128); gr.addColorStop(0, '#07060f'); gr.addColorStop(1, '#150a24'); g.fillStyle = gr; g.fillRect(x, y, 512, 128);
    if (solid) { g.fillStyle = col; g.fillRect(x, y, 512, 128); g.fillStyle = '#0a0614'; g.font = '700 66px "Chakra Petch"'; let w = g.measureText(t).width, s = Math.min(66, 66 * 450 / w); g.font = `700 ${s}px "Chakra Petch"`; g.fillText(t, x + 256, y + 68); }
    else { g.strokeStyle = NEON[(i + 3) % 8]; g.lineWidth = 5; g.shadowColor = g.strokeStyle; g.shadowBlur = 14; g.strokeRect(x + 12, y + 12, 488, 104); g.shadowBlur = 0; glow(t, x + 256, y + 68, col, 66, 440); }
    g.restore();
  });
  V_SIGNS.forEach((t, i) => {
    const x = i * 128, y = 1024, col = NEON[(i * 3 + 1) % 8];
    g.save(); g.beginPath(); g.rect(x, y, 128, 512); g.clip(); g.fillStyle = '#0a0716'; g.fillRect(x, y, 128, 512);
    g.strokeStyle = NEON[(i + 5) % 8]; g.lineWidth = 5; g.shadowColor = g.strokeStyle; g.shadowBlur = 14; g.strokeRect(x + 9, y + 9, 110, 494); g.shadowBlur = 0;
    g.translate(x + 64, y + 256); g.rotate(-Math.PI / 2); glow(t, 0, 4, col, 86, 450); g.restore();
  });
  const posters = [
    ['RỒNG NEO', 'NƯỚC TĂNG LỰC', ['#ff2d8a', '#5a16ff']], ['SAO HỎA', 'VÉ MỘT CHIỀU 999₵', ['#ff7a2e', '#a3123c']],
    ['NGỦ ĐÔNG', 'TRẢ GÓP 100 NĂM', ['#19e3ff', '#1a2cff']], ['TÌM VIỆC?', 'LÀM NGƯỜI MÁY ĐI!', ['#35ffa8', '#0c6a8a']]];
  posters.forEach(([a, b, [c1, c2]], i) => {
    const x = i * 512, y = 1536; g.save(); g.beginPath(); g.rect(x, y, 512, 512); g.clip();
    const gr = g.createLinearGradient(x, y, x, y + 512); gr.addColorStop(0, c1); gr.addColorStop(0.75, c2); gr.addColorStop(1, '#080414'); g.fillStyle = gr; g.fillRect(x, y, 512, 512);
    const rg = g.createRadialGradient(x + 256, y + 190, 10, x + 256, y + 190, 190); rg.addColorStop(0, '#fff'); rg.addColorStop(0.35, i === 1 ? '#ffb38a' : '#ffe0fa'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 0.85; g.fillStyle = rg; g.beginPath(); g.arc(x + 256, y + 190, 190, 0, 7); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 6; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + 256, y + 190, 215 - k * 34, 60 - k * 9, -0.35, 0, 7); g.stroke(); }
    for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(255,255,255,' + r() + ')'; g.fillRect(x + r() * 512, y + r() * 340, 3, 3); }
    g.fillStyle = '#fff'; g.font = '700 92px "Chakra Petch"'; g.shadowColor = c1; g.shadowBlur = 24; g.fillText(a, x + 256, y + 398); g.font = '600 38px "Chakra Petch"'; g.fillText(b, x + 256, y + 466); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = true;
  return t;
}
/** uv [u0,v0,u1,v1] trong atlas. */
export const signUV = {
  h: (i) => { const x = i % 4, y = Math.floor(i / 4); return [x / 4, 1 - (y + 1) / 16, (x + 1) / 4, 1 - y / 16]; },
  v: (i) => [i / 16, 0.25, (i + 1) / 16, 0.5],
  p: (i) => [i / 4, 0, (i + 1) / 4, 0.25],
};
export function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
