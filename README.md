# vide_city_game

**VỊNH NEON 3000**: game thế giới mở 3D chạy trên trình duyệt. Bạn là Linh, tay lái giao hàng ở một thành phố bay bên vịnh vào năm 3000. Cả thành phố, bầu trời, thời tiết, âm thanh và nhạc radio đều sinh bằng code.

## Chạy game

Cần Node.js 20.19 trở lên (nếu dùng bản 22 thì từ 22.12).

```bash
npm install
npm run dev      # mở game để chơi / sửa code
npm run build    # xuất bản vào dist/
npm run preview  # chạy thử bản dist/
```

Thư mục `dist/` là trang tĩnh, đưa lên máy chủ nào cũng được. Với Netlify nối Git thì chỉ cần push: `netlify.toml` đã khai báo lệnh build và thư mục phát. Nếu kéo thả thủ công, hãy kéo thư mục `dist/`, đừng kéo cả repo (trình duyệt không chạy được mã nguồn chưa build nên trang sẽ trắng). Nên dùng Chrome hoặc Edge, bật tăng tốc phần cứng.

## Trong game có gì

- Thành phố 16×16 ô phố với 12 khu: Đại Lộ Vice, Lõi Hologram, Phố Cổ 2099, Kênh Ngân Hà, Vườn Treo, Cảng Vũ Trụ…
- 8 loại xe, xe nào cũng vừa chạy đường vừa bay được. Có ba lô phản lực để bay không cần xe.
- 6 nhiệm vụ cốt truyện với trùm cuối, thêm đua Vòng Mây, chạy taxi và 25 viên Ngọc Ký Ức giấu khắp nơi.
- Cảnh sát Thiết Ưng 5 sao: mất dấu thì họ lùng quanh chỗ cuối cùng nhìn thấy bạn.
- Cửa hàng vũ khí, quán ăn, tiệm sơn xe, showroom, 4 đài radio.
- Ngày đêm, mưa, đường ướt phản chiếu, bóng đổ, tia nắng.
- Kính nhà soi mây trời và nhà đối diện, bóng nắng phủ cả thành phố, nắng dội từ tường trắng. Biển có sóng vỗ bờ và bọt.
- Vỉa hè có hàng cây, bồn hoa, quán cà phê, bảng hologram, đài phun nước.
- Sáu đảo bay có rừng cây, biệt thự, hồ, thác nước; vòng quay Mắt Rồng trình diễn ánh sáng ban đêm; tên lửa Lạc Long 7 phóng lên rồi tự quay về đáp.
- Bản đồ nổi 3D, đấu súng và rượt đuổi có vụ nổ, khói, mảnh vỡ.
- Tự lưu tiến độ trong trình duyệt.
- Mở kênh YouTube và TikTok của chủ game lúc vào chơi và sau mỗi 10 phút chơi (sửa link trong `src/core/links.js`).

## Phím điều khiển

| Phím | Việc |
|---|---|
| W A S D | đi lại, lái xe |
| Chuột / chuột trái / chuột phải | nhìn / bắn, đấm / ngắm kỹ |
| Shift | chạy nhanh, tăng tốc |
| Space | nhảy, giữ để bay phản lực; trên xe là bay lên |
| C hoặc Q | hạ độ cao |
| F | lên, xuống xe |
| E | tương tác, bỏ qua thoại |
| G | gọi xe riêng |
| 1–4 hoặc cuộn chuột | đổi vũ khí |
| R / H | đổi đài / bóp còi |
| V / T / B | khoảng cách máy quay / tua 3 giờ / nhảy múa |
| M hoặc Tab | bản đồ, bấm để đặt điểm đến |
| Esc hoặc P | tạm dừng, cài đặt |

Chơi được bằng tay cầm và màn hình cảm ứng.

## Độ mượt

Lúc tải, game đo máy rồi chọn mức đồ họa (Thấp, Vừa, Cao). Khi chơi, độ phân giải tự hạ nhẹ nếu máy đuối. Muốn cố định thì vào **Cài đặt → Đồ họa**; mức **Siêu đẹp** dành cho card đồ họa rời. Máy quay mặc định là **Êm**, không rung và không đổi góc nhìn.

## Cấu trúc code

| Thư mục | Nội dung |
|---|---|
| `src/core` | nhập liệu, âm thanh, tải mô hình, tiện ích |
| `src/gfx` | chuỗi dựng hình, bầu trời, vật liệu, hiệu ứng |
| `src/world` | quy hoạch và dựng thành phố, giao thông, va chạm |
| `src/entities` | nhân vật, xe, cảnh sát, drone |
| `src/game` | luật chơi, nhiệm vụ, điểm đánh dấu |
| `src/ui` | HUD, bản đồ, cửa hàng, menu |

## Nguồn mô hình 3D

- **Car Concept** (`car_hi.glb`, `car_lo.glb`): © 2024 Darmstadt Graphics Group GmbH, mô hình và texture của Eric Chadwick, giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), lấy từ [glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept). Đã chỉnh sửa: bỏ texture, biển số, logo; gộp vật liệu; giảm lưới.
- **Nhân vật** (`linh.glb`, `linh_lod.glb`, `xbot.glb`, `soldier.glb`): từ bộ ví dụ của [three.js](https://github.com/mrdoob/three.js), gốc [Mixamo](https://www.mixamo.com/). Đã nén và chỉnh màu. Các trang ví dụ không ghi giấy phép riêng cho những mô hình này, nên hãy xem điều khoản Mixamo trước khi phát hành thương mại.
- Font [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) và [Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro).

Game lấy cảm hứng từ dòng game thế giới mở, nhân vật, cốt truyện, địa danh và hình ảnh đều là của riêng dự án này.
