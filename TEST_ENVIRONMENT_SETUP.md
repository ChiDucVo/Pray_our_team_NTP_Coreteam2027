# Hướng Dẫn Thiết Lập Môi Trường TEST Độc Lập (Google Sheets TEST + Apps Script TEST)

> [!CAUTION]
> Tài liệu này dùng để tạo **một bản sao TEST hoàn toàn tách biệt** với Google Sheet và Apps Script đang chạy thật (`production`). Không chạy kiểm thử tải hoặc seed dữ liệu giả lập lên môi trường production.

## Bước 1: Tạo Google Sheet TEST mới
1. Mở Google Drive bằng tài khoản Google phát triển của bạn.
2. Tạo một file Google Sheet trống mới đặt tên: **`PrayForOurTeam_TEST_DB`**.
3. Copy **Spreadsheet ID** trên thanh địa chỉ URL (đoạn giữa `/d/` và `/edit`).

## Bước 2: Tạo dự án Apps Script TEST độc lập
Không chạy `clasp push` trực tiếp trong `backend-gas/` nếu `.clasp.json` đang trỏ vào `scriptId` production! Thay vào đó:

1. Sao chép thư mục `backend-gas/` sang một thư mục tạm bên ngoài repo (ví dụ `e:\Pray_test_gas\`), hoặc chuyển `.clasp.json` tạm sang dự án TEST:
   ```powershell
   mkdir e:\Pray_test_gas
   copy e:\Pray_for_our_team\backend-gas\Code.gs e:\Pray_test_gas\
   copy e:\Pray_for_our_team\backend-gas\MigrationAndFixtures.gs e:\Pray_test_gas\
   copy e:\Pray_for_our_team\backend-gas\appsscript.json e:\Pray_test_gas\
   cd e:\Pray_test_gas
   clasp create --type webapp --title "Pray For Our Team TEST Backend" --rootDir .
   ```
2. Khôi phục `appsscript.json` nếu `clasp create` ghi đè, rồi chạy:
   ```powershell
   clasp push -f
   clasp open-script
   ```

## Bước 3: Gắn Spreadsheet TEST & Cấp Quyền
1. Trong trình soạn thảo Apps Script TEST → vào **Cài đặt dự án (Project Settings)** → phần **Thuộc tính tập lệnh (Script Properties)** thêm 2 biến:
   - `SPREADSHEET_ID`: dán ID của file **`PrayForOurTeam_TEST_DB`** ở Bước 1.
   - `IS_TEST_ENVIRONMENT`: `true` *(cần thiết để hàm tạo dữ liệu giả lập nhiều năm hoạt động)*.
2. Chọn hàm **`runMigrationDryRun`** → bấm **Run** để xem log kiểm tra dry-run.
3. Chọn hàm **`runMigrationExecute`** → bấm **Run** và cấp quyền truy cập Google Sheets (chỉ 1 lần).
4. (Tùy chọn cho test tìm kiếm nhiều năm) Chọn hàm **`seedSyntheticTestDataset`** → bấm **Run** để sinh dữ liệu giả lập.
5. Bấm **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`) → copy **URL Web App TEST**.

## Bước 4: Kết Nối Frontend Local với Backend TEST
Chạy frontend cục bộ trên máy ở chế độ Dev:
```powershell
cd e:\Pray_for_our_team\frontend
npm run dev
```
Trong chế độ Dev (`npm run dev`), mở `http://localhost:5173/?api=<URL_WEB_APP_TEST>` hoặc bấm **Cấu hình** trên màn hình Đăng nhập để trỏ tới Backend TEST. *(Chức năng ghi đè URL này bị khóa hoàn toàn trên build Production để bảo mật).*
