# Lộ trình tính năng signal.phaisinh.online

Trạng thái ngày 13/11/2026. **Mọi mục dưới đây là đề xuất chưa triển khai**, trừ phần "Đã có ở bản 2.0".

## Đã có ở bản 2.0 (giao diện mới)
- Giao diện theo quy chuẩn phaisinh.online (sáng mặc định, tối theo hệ thống), header/footer thống nhất với oi.phaisinh.online.
- Câu tóm tắt tự sinh, 4 KPI (bot giữ lệnh, lệnh đóng + tỷ lệ thắng, lãi/lỗ trung bình mỗi lệnh, bot dẫn đầu có ≥ 3 lệnh).
- Khối "Vị thế đang mở" riêng với lãi/lỗ tạm tính theo giá realtime.
- Trang chủ `/` tập trung vào 4 KPI, **Tín hiệu đang mở** realtime và **Top 5 bot nổi bật**; tách **Bảng xếp hạng** đầy đủ thành trang tĩnh riêng `/xep-hang` (`public/xep-hang.html`, 0 lượt Worker, `/ranking` & `/leaderboard` chuyển hướng 301 về `/xep-hang`), kèm nút **Tìm kiếm nhanh** trên header mọi trang.
- Trang bot `/bot/{MÃ}` có meta SEO/OG sinh tại edge, biểu đồ lũy kế có tooltip, nhật ký lệnh + CSV, tab "Lãi/lỗ theo kỳ" (thống kê điểm lãi/lỗ theo ngày/tuần/tháng/năm kèm biểu đồ cột & xuất CSV), máy tính khối lượng theo rủi ro và ký quỹ.
  - Khối & nút tham gia nhóm Zalo chính của từng bot (`zalo_link`, `zalo_group_name` trong `src/index.js`, `public/bot.html`, `public/assets/bot.js`, `public/assets/app.css` — hiển thị khi API VPS `server.py` trả về link nhóm chính).
- **Bình chọn bot yêu thích** (Cloudflare D1 `signal-votes` / `VOTES_DB`, không giới hạn số lần bấm, gom nhịp bấm 380ms): nút Yêu thích trên `/bot/{MÃ}` và cột `Bình chọn` sắp xếp được trên `/xep-hang` và Top bot ở `/`.
- **Yêu thích nhóm Zalo (`/tin-hieu-zalo`, 03/12/2026):** gắn nút bình chọn tim (`.vote-btn.sm`, đồng bộ D1 qua `createVoteClient`) trên từng thẻ nhóm, lưu danh sách yêu thích cá nhân vào `localStorage` (`signal_zalo_favs`) kèm bộ lọc `Yêu thích` (có nút `Bỏ lưu`) và sắp xếp `Yêu thích nhất`.
- Ảnh poster chia sẻ (17/11/2026, `public/assets/share.js` + `qr.js`, nạp lười khi bấm nút "Tải ảnh" gọn cạnh bộ chọn kỳ ở trang chủ và trong hàng nút trang bot): khổ dọc 1080×1920, nền sáng/tối mặc định theo giao diện người xem (đổi được trong hộp thoại; token `--sig-poster-{light|dark}-*`). Nhiều mẫu để chia sẻ nhiều lần trong ngày không lặp: trang chủ có Xếp hạng / Tiêu điểm (bot dẫn đầu, ưu tiên bot đủ 3 lệnh) / Vị thế (Long–Short realtime, mặc định trong phiên); trang bot có Hiệu suất / Nhật ký lệnh / Lệnh mở. Tiêu đề sinh từ số liệu và nhãn phiên (Phiên sáng, Phiên chiều, Tổng kết phiên…). Đầu ảnh chỉ có một dòng `signal.phaisinh.online` (kiêm logo) và mã QR 100px góc phải trên; chân ảnh chỉ còn một dòng miễn trừ kèm giờ cập nhật. Mã QR (bộ sinh QR tự viết, đã đối chiếu 40/40 với thư viện Python `qrcode`) dẫn về `signal.phaisinh.online/?src=qr` (giữ `?ky=` theo kỳ) hoặc `/bot/{MÃ}`; `?src=qr` chỉ thêm khi URL ≤ 42 byte để QR giữ phiên bản 3 (29×29 ô, 3px/ô ở cỡ 100px). Cần thử quét bằng Zalo trên điện thoại thật; nếu khó quét, tăng `QR_DEFAULT` trong `share.js` lên 120–140.
  - Hộp thoại xem trước: "Chia sẻ ảnh" (Web Share API, hiện trên điện thoại hỗ trợ chia sẻ tệp), "Tải ảnh", "Sao chép lời giới thiệu" (câu tóm tắt + liên kết, vì Zalo thường bỏ phần chữ khi chia sẻ ảnh).

- **Giới thiệu giao dịch tự động, chia sẻ và tracking (28/12/2026):** banner trang chủ, dải gọn ở `/xep-hang`, khối ba lựa chọn trên `/bot/{MÃ}` (thay nút Zalo, nút bài giới thiệu và thẻ Zalo cũ), khối xây bot với AI; nút Chia sẻ cho bot và bảng xếp hạng; ảnh OG tĩnh `assets/og-*.jpg` (ảnh cũ trả 404); sự kiện GA4 kèm `source`/`bot_id` trong `analytics.js`.

## A. Chất lượng dữ liệu (nên làm trước, ảnh hưởng độ tin cậy)
| # | Đề xuất | Lý do | Công sức |
|---|---|---|---|
| A1 | Webhook ghi đúng `side` (BUY/SELL) và `order_type` (EXIT/REVERSE) | Hiện mọi tín hiệu lưu `side=""` và `order_type=ENTRY`, kể cả lệnh đảo chiều có lãi/lỗ → nhật ký lệnh thiếu hướng. | Nhỏ (trade_service/trade_bots) |
| A2 | Lưu `open_time` dạng ISO thay vì "lúc 14:45 ngày 13/11/2026" | Giao diện đang phải đoán định dạng. | Nhỏ |
| A3 | Điểm tổng hợp phạt mẫu nhỏ (Bayesian/Wilson cho tỷ lệ thắng, tối thiểu N lệnh) | Bot 1 lệnh thắng không bị đẩy lên cao ở backend. **Đã xử lý ở frontend (30/11/2026):** bảng xếp hạng mặc định và poster (`rankBots` trong `common.js`) sắp theo `pnl_points` giảm dần và đẩy bot `< 3` lệnh xuống sau nhóm đủ mẫu. | Nhỏ |
| A4 | Lãi/lỗ sau phí (phí GD + thuế + trượt giá 0,3–0,5 điểm/lệnh, cấu hình được) | Con số sát thực tế hơn, tăng uy tín. **Đã bổ sung công tắc ở frontend (04/12/2026):** nút bật/tắt `Sau phí (~0,4đ/lệnh)` trên `/xep-hang` và dòng ước tính `Sau phí` trên `/bot/{MÃ}`. | Trung bình |
| A6 | ~~Đồng bộ `sparkline` đầy đủ, timezone `VN_TZ`, `timeframe` bot và hiển thị lệnh hòa~~ **Đã làm 04/12/2026:** mở rộng `sparkline_points` lên tối đa 500 lệnh trong `trade_bots.py` (VPS) để `profit_factor`, `max_drawdown` và đường lũy kế khớp toàn kỳ; sửa lỗi cộng +7h `created_at` khi tính lại; đồng bộ `timeframe` 70 bot theo tín hiệu thực tế; hiển thị rõ số lệnh hòa và nhãn phạm vi trên `share.js`, `bot.js`, `index.js`. | Tránh lệch số liệu giữa KPI và biểu đồ. | Nhỏ |
| A7 | ~~Mốc tự đóng Intraday 14:28 → 14:29 và đóng theo FSP ngày đáo hạn~~ **Đã làm 17/12/2026 (VPS `trade_service.py`, `trade_bots.py`, `server.py`):** từ 14:29 bot Intraday chỉ chặn lệnh vào mới, tín hiệu đóng của TradingView vẫn nhận đến 14:29:59; sau 30 giây chờ không có tín hiệu đóng thì tự đóng (`EOD_ATC`). Ngày đáo hạn (lưu FSP bằng `POST /api/v1/bots/expiry-settle {"fsp":…}`; 17/12/2026 = 1747.9) từ 14:45 mọi vị thế còn mở được đóng theo FSP (`EXPIRY_FSP`, nhãn "Đáo hạn (FSP)"). Cần đặt FSP mỗi kỳ đáo hạn (Thứ Năm thứ ba). | Số liệu lãi/lỗ đúng thực tế, bot sang hợp đồng mới sạch vị thế. | Nhỏ |
| A5 | Giá realtime lấy bằng tác vụ nền thay vì gọi đồng bộ trong vòng lặp async | `fetch_vn30f1m_live_price()` chạy chặn trong `event_generator`; khi hết cache sẽ chặn cả server. | Nhỏ |

## B. Tăng trưởng & chia sẻ
| # | Đề xuất | Giá trị |
|---|---|---|
| B1 | Đăng ký nhận tín hiệu theo bot (chọn bot → nhận Telegram/Zalo riêng), trang xác nhận | Biến người xem thành người theo dõi, đo được chuyển đổi. |
| B2 | Ảnh OG động `/og/bot/{MÃ}.png` sinh tại Worker (Satori/resvg-wasm) với lãi/lỗ, tỷ lệ thắng | Xem trước liên kết đẹp khi dán link (bổ sung cho poster tải về). |
| B6 | Kỳ "Quý" cho bảng xếp hạng và poster | API hiện trả về toàn số 0 với `period=quarterly`; cần thêm kỳ quý trong `server.py` rồi thêm nút "Quý" vào `.seg` và `PERIOD_LABEL`. |
| B7 | Đo lượt quét QR / lượt chia sẻ (Cloudflare Web Analytics theo `?src=qr`, đếm bấm nút poster) | Biết poster nào kéo người xem về nhiều nhất để tối ưu. |
| B8 | ~~Poster "Tổng kết phiên" tự sinh lúc 15:00 và đăng sẵn lên nhóm Zalo/bantin~~ **Đã làm 03/12/2026:** `bot_poster.py` (Pillow 1080×1920) + `trade_bots.py` + `server.py` (`bot_daily_summary_scheduler_loop` chạy 15:00 T2–T6 gửi text + ảnh poster vào nhóm Zalo từng bot, nhóm Zalo chung & kênh Telegram chung) + bảng điều khiển trong `cms_html.py`. | Nội dung định kỳ lan tỏa không cần người dùng bấm. |
| B9 | Tự động đăng bài tổng kết cuối ngày lên `bovagau.vn` (đã viết sẵn client `deploy/bovagau_publisher.py` dùng REST API để gắn vào `bot_daily_summary_scheduler_loop` cùng ảnh `bot_poster.py`) và mở rộng sang `facebook.com` | Kéo người dùng từ cộng đồng chứng khoán/MXH về `signal.phaisinh.online`. |
| B3 | Nhúng widget `<iframe>`/script "Top 5 bot hôm nay" cho phaisinh.online và bantin | Đồng bộ hệ sinh thái, kéo traffic chéo. |
| B4 | Bản tổng kết cuối phiên tự động (15:00) đăng bantin + Telegram, có link về signal | Nội dung định kỳ không tốn công. |
| B5 | Thêm "Bot tín hiệu" vào eco-bar/menu của phaisinh.online và oi | Liên kết nội bộ, SEO. |

## C. Phân tích cho người dùng chuyên nghiệp
| # | Đề xuất | Giá trị |
|---|---|---|
| C1 | ~~So sánh 2–4 bot cùng biểu đồ lũy kế~~ **Đã làm 04/12/2026:** nút chọn so sánh `+` trên mỗi hàng `/xep-hang`, thanh nổi `.cmp-bar` và hộp thoại `#cmp-dialog` vẽ biểu đồ lũy kế đa chuỗi + bảng đối chiếu. | Chọn bot theo phong cách. |
| C2 | Lịch nhiệt lãi/lỗ theo ngày và theo khung giờ trong phiên | Thấy bot mạnh ở phiên sáng/chiều. |
| C3 | ~~Chỉ số mở rộng: chuỗi thắng/thua dài nhất, thời gian giữ lệnh TB, lệnh lãi/lỗ nhất~~ **Đã làm 04/12/2026:** khối `#ext-stats` trên `/bot/{MÃ}` tính trực tiếp từ lịch sử lệnh (`bot.js`). | Chuẩn đánh giá chiến lược. |
| C4 | "Danh mục bot": chọn nhiều bot + tỷ trọng → đường vốn tổng hợp, tương quan | Phân tán rủi ro. |
| C5 | ~~Đồ thị giá VN30F1M trong phiên có đánh dấu điểm vào/ra của bot~~ **Đã làm 03/12/2026 (mở rộng 07/12/2026, đồng nhất bộ lọc 10/12/2026):** khối "Diễn biến giá & điểm lệnh" trên `/bot/{MÃ}` (`bot.html` + `bot.js`), lấy nến từ `apibantin.phaisinh.online/api/chart-data` (CORS), vẽ đường giá + điểm Long/Short + vùng giữ lệnh (gồm cả lệnh qua đêm) + thước đo lãi/lỗ + TP/SL vị thế đang mở. Đồng nhất một bộ lọc duy nhất (`1 phiên` theo ngày / `Tuần` / `Tháng` / `Tất cả` / `Tùy chỉnh` Từ–Đến) điều khiển đồng thời cả **Hiệu suất**, **Diễn biến giá & điểm lệnh** và **Lãi/lỗ lũy kế**, kèm chọn khung nến (`Tự động / M5 / M15 / H1 / Ngày`). | Trực quan nhất cho người mới. |
| C6 | Đồng thuận thuật toán theo thời gian (tỷ lệ Long/Short qua các phiên) đặt cạnh vị thế khối ngoại của oi.phaisinh.online | Kết nối dữ liệu hai chuyên trang. |

## D. Vận hành & hạ tầng
| # | Đề xuất | Giá trị |
|---|---|---|
| D1 | Đẩy sự kiện vào lệnh qua Durable Object/WebSocket (hoặc KV + polling 5s) thay vì SSE xuyên VPS | VPS không giữ kết nối mỗi người xem; cần gói Paid cho DO. |
| D2 | VPS đẩy snapshot leaderboard lên KV/R2 mỗi 10s, Worker đọc KV | VPS gần như không nhận request đọc. |
| D3 | ~~Đo lường truy cập~~ **Đã làm 18/11/2026:** GA4 `G-1X33LL2HJH` (dùng chung property với phaisinh.online, bantin) qua `public/assets/analytics.js`, kèm sự kiện signal_cta, join_channel, select_bot, article_open, download_script, export_csv, share_open, copy_link, outbound_subsite. Còn lại: đánh dấu join_channel là conversion trong GA. | Đo hiệu quả. |
| D4 | Test tự động (Playwright) chụp màn hình 375/768/1280, sáng/tối | Chống vỡ giao diện khi agent sửa. |
| D5 | CI GitHub Actions: `npm run check` + `wrangler deploy` khi merge `main` | Triển khai một chạm. |
