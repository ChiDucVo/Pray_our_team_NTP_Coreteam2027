# Hướng Dẫn Liên Kết Google Apps Script (`clasp`) & GitHub Pages

## 1. Liên kết Backend Google Apps Script bằng `clasp` (Lần đầu)
Máy của bạn đã được cài sẵn `@google/clasp`. Hãy mở terminal tại thư mục `backend-gas`:

```powershell
cd e:\Pray_for_our_team\backend-gas
clasp login
```

1. Trình duyệt sẽ mở trang đăng nhập Google — hãy chọn tài khoản Google sẽ dùng để lưu **Google Sheet Database** & **Google Drive Media**.
2. Tạo dự án Apps Script mới (chạy 1 lần duy nhất):
   ```powershell
   clasp create --type webapp --title "Pray For Our Team Backend" --rootDir .
   ```
   Lệnh này tự tạo file `.clasp.json` chứa `scriptId` riêng của bạn. *(Lưu ý: nếu `clasp create` có ghi đè `appsscript.json`, hãy chạy `git checkout -- appsscript.json` để giữ nguyên cấu hình Web App trước khi push.)*
3. Đẩy code `Code.gs` và `appsscript.json` lên Google Apps Script:
   ```powershell
   clasp push
   ```
4. Mở giao diện Apps Script trên web để cấp quyền Google Sheets & Google Drive lần đầu và Deploy Web App:
   ```powershell
   clasp open-script
   ```
   - Trong trang Apps Script: bấm **Deploy (Triển khai)** → **New deployment (Tạo triển khai mới)** → chọn loại **Web app**.
   - **Execute as**: `Me` (tài khoản của bạn).
   - **Who has access**: `Anyone` (Bất kỳ ai — ứng dụng tự kiểm soát đăng nhập bằng username/password bên trong).
   - Bấm **Deploy**, xác nhận cấp quyền Google Sheets & Drive cho script, sau đó **copy URL Web App** (dạng `https://script.google.com/macros/s/.../exec`).

## 2. Kết nối Frontend với Google Apps Script URL
- **Cách nhanh nhất (cấu hình trực tiếp trên giao diện)**: Mở trang web → bấm **Cấu hình** ngay trên màn hình Đăng nhập (hoặc trong phần Admin) → dán URL Web App vào → bấm **Lưu & Kiểm tra kết nối**.
- **Cách gắn cố định cho cả 10 người dùng (GitHub Pages)**:
  1. Vào repo GitHub của bạn: **Settings → Secrets and variables → Actions → tab Variables → New repository variable**.
  2. Tạo variable tên: `VITE_GAS_API_URL`, giá trị là URL Web App Apps Script ở trên.
  3. Vào **Settings → Pages → Build and deployment → Source** chọn **GitHub Actions**.
  4. Từ đó mỗi lần `git push`, cả team truy cập đúng 1 link `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/` là tự kết nối thẳng vào Google Sheet của bạn!

## 3. Tự xem & Tự xóa bớt Database lâu dài
- Sau lần chạy đầu tiên (`health` hoặc đăng nhập lần đầu), Apps Script tự tạo file Google Sheet **`PrayForOurTeam_Database`** và thư mục Google Drive **`PrayForOurTeam_Media`** ngay trên Google Drive của bạn.
- Bạn có thể xóa bớt tin nhắn cũ, thông báo cũ hoặc thư đã nhậm lời ngay trong **Admin Panel (`Người quan sát`)** trên web, hoặc mở thẳng file Google Sheet trên Drive để sao lưu / xóa dòng thủ công.
