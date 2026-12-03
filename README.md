# WebQuest Lịch sử và Địa lí Lớp 5 (Lớp 5A2 — Trường Tiểu học Trung Nhứt)

> **Sản phẩm số thuộc đề tài Sáng kiến kinh nghiệm năm học 2025 - 2026:**  
> *Thiết kế và ứng dụng mô hình học tập WebQuest kết hợp Trợ lý Trí tuệ nhân tạo (AI) nhằm phát triển năng lực tự chủ và hợp tác cho học sinh lớp 5 trong môn Lịch sử và Địa lí tại Trường Tiểu học Trung Nhứt, quận Thốt Nốt, TP. Cần Thơ.*

---

## Tổng quan tính năng nổi bật

- **Bám sát SGK Lịch sử và Địa lí 5 (Bộ sách Kết nối tri thức với cuộc sống):**
  1. **Chủ đề 2:** Những quốc gia đầu tiên trên lãnh thổ Việt Nam (Văn Lang, Âu Lạc, Phù Nam với hiện vật Óc Eo trưng bày tại Bảo tàng Cần Thơ, Chăm-pa).
  2. **Chủ đề 3:** Xây dựng và bảo vệ đất nước Việt Nam (Điện Biên Phủ 1954 và 55 ngày đêm Tổng tiến công mùa Xuân 1975 — kết thúc bằng 5 ngày thần tốc Chiến dịch Hồ Chí Minh 30/4/1975).
  3. **Chủ đề 5:** Tìm hiểu thế giới (Văn minh Ai Cập cổ đại và Văn minh Hy Lạp cổ đại).
  4. **Chủ đề 6:** Chung tay xây dựng thế giới (Bảo vệ sông rạch Thốt Nốt quê hương và gìn giữ thế giới hòa bình).
- **Trợ lý AI Sư phạm ngoại tuyến theo từng chủ đề:** Gợi mở câu hỏi tư duy, dẫn đúng vị trí sách giáo khoa và mục Tư liệu; không làm bài hộ học sinh.
- **Nộp bài 1 chạm thân thiện với phòng máy tính & điện thoại:**
  - Chọn nhanh Nhóm học tập & chạm chọn tên trong danh sách **35 học sinh lớp 5A2** (không cần đăng nhập mật khẩu).
  - Hỗ trợ **4 hình thức**: Tải ảnh từ máy / Chụp ảnh trực tiếp (nén JPEG 1280px), Ghi âm tối đa 2 phút (tự nhả quyền micro), Chọn phương án nhanh **A / B / C** (có biểu đồ trực quan theo lớp), hoặc Viết văn bản / dán liên kết.
- **Bảng Vinh danh & Chế độ Trình chiếu Tivi lớp học:** Nhận xét theo mức **Thông tư 27** (`Hoàn thành tốt`, `Hoàn thành`, `Cần cố gắng`), có Lightbox phóng to ảnh bài làm và bộ phát âm thanh dự phòng từ Google Drive cho Safari/iOS.
- **Lưu trữ trực tuyến 0 đồng (Google Apps Script + Google Sheets + Google Drive):** Đồng bộ đa thiết bị trong tiết học và xếp hàng ngoại tuyến tự động khi mạng trường yếu.
- **Bảo mật quản trị viên:** Mã PIN giáo viên được băm SHA-256 + Salt trên máy chủ Google Apps Script (`PropertiesService`) và không lưu bất kỳ mã PIN nào trong mã nguồn công khai.

---

## Cấu trúc mã nguồn (ES Modules — Không cần bước build)

```text
webquest-lsdl5-trungnhut/
├── index.html                  # Khung HTML5 ngữ nghĩa, không phụ thuộc CDN Tailwind
├── README.md
├── backend/
│   └── Code.gs                 # Mã máy chủ Google Apps Script (Sheets + Drive + SHA-256 PIN)
├── assets/
│   ├── *.jpg                   # 7 ảnh di sản giấy phép mở Wikimedia Commons
│   ├── credits.json            # Danh mục ghi công bản quyền hình ảnh
│   ├── css/
│   │   └── style.css           # Thiết kế Editorial Report + Framed Sheet đạt chuẩn WCAG AA
│   └── js/
│       ├── app.js              # Điểm khởi chạy & điều phối sự kiện ủy quyền
│       ├── storage.js          # Bộ điều hợp Apps Script + hàng đợi ngoại tuyến + CSV export
│       ├── ui-portal.js        # Trang chủ 4 chủ đề & dải 4 chỉ số chỉnh sửa được
│       ├── ui-topic.js         # Giao diện 6 bước WebQuest, Nghe đọc & Rubric Thông tư 27
│       ├── ui-submit.js        # Nộp bài ảnh/ghi âm/trắc nghiệm A-B-C 1 chạm
│       ├── ui-showcase.js      # Bảng Vinh danh, biểu đồ lớp & chế độ Tivi
│       ├── ui-admin.js         # Studio Cài đặt Giáo viên (5 tab quản trị toàn trang)
│       ├── ai-chat.js          # Trợ lý AI Sư phạm ngoại tuyến 4 chủ đề
│       ├── qr.js               # Bộ tạo mã QR SVG 100% ngoại tuyến
│       ├── icons.js            # Bộ biểu tượng SVG nét 1.75px nhẹ và đồng nhất
│       ├── motion.js           # Hiệu ứng cuộn & pháo hoa tôn trọng prefers-reduced-motion
│       └── utils.js            # Bảo vệ XSS, nén ảnh JPEG, TTS tiếng Việt, Toast
└── data/
    ├── site_config.json        # Cấu hình toàn trang, danh sách 4 nhóm & 35 học sinh mẫu
    ├── topics.json             # Dữ liệu 4 chủ đề WebQuest chuẩn SGK Kết nối tri thức
    └── submissions.json        # 2 bài nộp mẫu minh họa (có thể ẩn hoặc xóa trong Tab 5)
```

---

## Hướng dẫn cài đặt máy chủ lưu trữ 0 đồng (Google Apps Script)

1. Truy cập [script.google.com](https://script.google.com/), bấm **Dự án mới**.
2. Xóa code mặc định trong `Code.gs`, dán toàn bộ nội dung tệp [`backend/Code.gs`](backend/Code.gs) vào.
3. Trong trình soạn thảo Apps Script, tìm hàm `setupInitialEnvironment` (chỉ định mã PIN bí mật riêng của giáo viên làm tham số khi gọi trong hàm test hoặc biến hàm) và bấm **Chạy (Run)** **1 lần duy nhất** để hệ thống tự tạo:
   - Bảng tính Google Sheets `WebQuest_LSDL5_TrungNhut_5A2_Database` (gồm 3 sheet: `SiteConfig`, `Topics`, `Submissions`).
   - Thư mục Google Drive `WebQuest_LSDL5_5A2_BaiNop` để chứa ảnh chụp và file ghi âm của học sinh.
   - Hash SHA-256 của mã PIN giáo viên lưu kín trong `PropertiesService`.
4. Bấm **Triển khai (Deploy)** -> **Tạo mục triển khai mới (New deployment)** -> chọn loại **Ứng dụng web (Web app)**:
   - Thực thi dưới tên: **Tôi (Me)**
   - Quyền truy cập: **Bất kỳ ai (Anyone)**
5. Sao chép **URL Ứng dụng web** (kết thúc bằng `/exec`), mở mục **Cài đặt GV** trên website (hoặc Tab 4: *Máy chủ, QR & Sao lưu*) -> dán URL -> bấm **Lưu & Kiểm tra** và **Đẩy dữ liệu mặc định lên Sheet**.
6. Để đổi mã PIN bất kỳ lúc nào về sau, mở lại trình soạn thảo Google Apps Script, chạy một hàm tạm gọi `updateAdminPinFromScript('PIN_MOI_CUA_BAN')` là xong (giao diện web không hiển thị hay lưu mã PIN).

---

*Lưu ý khi mở trên máy tính cá nhân:* Do ứng dụng sử dụng JavaScript Modules (`<script type="module">`), khi chạy thử trên máy cần mở qua máy chủ HTTP cục bộ (ví dụ Live Server / `npx serve`) hoặc mở trực tiếp link **GitHub Pages** (`https://chauphan708.github.io/webquest-lsdl/`).
