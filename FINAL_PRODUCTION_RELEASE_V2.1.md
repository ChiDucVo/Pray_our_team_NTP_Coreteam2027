# FINAL PRODUCTION RELEASE REPORT — PRAY FOR OUR TEAM V2.1.0

**Phiên bản phát hành:** `V2.1.0` (`tag: v2.1.0`) — **Mobile Web Push Notifications**  
**Ngày phát hành (UTC / Asia/Ho_Chi_Minh):** `2026-12-23T17:46Z` / `2026-12-24 00:46`  
**Website Production:** `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`  
**Repository:** `https://github.com/ChiDucVo/Pray_our_team_NTP_Coreteam2027`

---

## 1. Thành phần & Hạ tầng Production đã triển khai

| Thành phần | Định danh / Trạng thái | Ghi chú |
|---|---|---|
| **Git Branch / Tag** | `main` (`4d38d4b`) / `v2.1.0` | Merge từ `feat/mobile-push-notifications` (`e747881`) trên nền V2.0.0 (`0171170`) |
| **GitHub Actions Pages** | Run `#51398107166` — `completed` (`success`) | Build từ SHA `4d38d4b5ece0eedeb755d29979b243ee0cfc81e7` |
| **Apps Script Production** | Script ID `1xrGn8Ba5yGnuGugzetlbhuszb5lPqIZBLn1E97Zr7jXl1tlvt4isTESi` | Phiên bản `@4` (`v2.1.0 Production Release (Mobile Web Push)`) — đẩy sạch 3 file (`appsscript.json`, `Code.gs`, `Migration.gs`) |
| **Web App Deployment ID** | `AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ` | Giữ nguyên URL Production (`.../exec`) |
| **Google Sheets Production** | `PrayForOurTeam_Database` (`1CK-2aWkEqINdRyYCILN0gWDLbwJZ8B9XNM5scM7M9J8`) | Bảo toàn toàn bộ bảng V2.0.0; thêm 3 bảng Push rỗng (`PushDevices`, `PushPreferences`, `PushOutbox`), `historicalPushBackfilled: 0` |
| **Trigger nền Push** | `runScheduledPushOutbox` (chu kỳ 1 phút) | `triggerActive: true`, đã xác thực OAuth RS256 + `UrlFetchApp` (`tokenObtained: true`) |
| **Firebase Project PROD** | `pray-for-our-team-prod` (`projectNumber: 610183470866`) | Gói Spark miễn phí, Service Account tối thiểu quyền (`roles/firebasecloudmessaging.admin`), tách biệt hoàn toàn khỏi STAGING |
| **Service Worker PWA** | `./sw.js` (`CACHE_NAME = 'pray-team-static-v2.1.1'`) | Gộp Push + PWA offline cache, icon PNG `192x192`, `512x512`, `apple-touch-icon.png` (`180x180`) |

---

## 2. Xác minh tự động & Kiểm tra Production trực tiếp

### 2.1. Bộ kiểm thử tự động & Production Build
- `npm run test:core`: `6/6` pass (`0` fail)
- `npm run test:queue`: `4/4` pass (`0` fail)
- `npm run test:v2`: `6/6` pass (`0` fail)
- `npm run test:push`: `8/8` pass (`0` fail)
- `npm run build` (`VITE_GAS_API_URL` Production): build thành công (`dist/assets/index-BPerarVJ.js`), `TOTAL_LEAKS=0` (không chứa ID/URL STAGING, `TempProdPushSetup`, hoặc private key).

### 2.2. Kiểm tra endpoint Backend & GitHub Pages thực tế
- **Production GAS Web App (`@4`)**:
  - `GET ?action=health`: `200 OK` (`todayKey: "2026-12-24"`).
  - Unauthenticated `POST`: `bootstrap`, `getPushSettings`, `processPushOutbox`, `registerPushDevice`, legacy `getChatMessages`, `testAdminRpc` đều trả `UNAUTHORIZED`.
- **GitHub Pages Live (`https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`)**:
  - HTTP `200` trên `/`, `/sw.js` (`pray-team-static-v2.1.1`), `/manifest.webmanifest`, `/icon-192.png`, `/icon-512.png`, `/apple-touch-icon.png`.
  - Bundle live (`index-BPerarVJ.js`) chứa đúng `VITE_GAS_API_URL` Production và `0` rò rỉ STAGING/secret.
- **Headless Chrome CDP Smoke Test (`?api=local` trên link Production)**:
  - Desktop `1280x800` & Mobile `375x812`: hiển thị sạch màn hình đăng nhập, không tràn ngang (`scrollWidth === clientWidth`), `"Đã kết nối hệ thống Core Team"`.
  - `?api=local` bị khóa hoàn toàn trên Production (`hasDevConfig: false`, `hasLocalDemo: false`).
  - `consoleErrors: []`, `exceptions: []`, `httpFailures: []`.
  - Service Worker active tại `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/sw.js`.
  - `Notification.permission` giữ nguyên `"default"` khi vừa mở trang (không tự ý bật popup xin quyền).
- **Giới hạn phạm vi kiểm tra sau phát hành**: Quá trình kiểm tra Production không đăng nhập vào tài khoản thành viên thật để bảo vệ mật khẩu và dữ liệu thực tế; người dùng/thành viên sẽ bật **Cài đặt thông báo** trực tiếp bằng tài khoản chính thức trên điện thoại.

---

## 3. Hướng dẫn thành viên bật thông báo trên điện thoại

### Trên iPhone / iPad (iOS 16.4+ Safari)
1. Mở Safari, truy cập `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`.
2. Bấm nút **Chia sẻ (Share)** -> chọn **Thêm vào MH chính (Add to Home Screen)**.
3. **Thoát Safari**, mở ứng dụng **Pray Team** từ màn hình chính và đăng nhập tài khoản chính thức.
4. Vào **Hồ sơ** -> tab **Cài đặt thông báo** -> gạt bật **Thông báo trên điện thoại**, bấm **Cho phép (Allow)** -> có thể bấm **Gửi thông báo thử (5s sau)** rồi khóa màn hình để kiểm tra.

### Trên Android (Chrome / PWA)
1. Mở Chrome (hoặc mở ứng dụng đã cài từ Chrome), truy cập `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/` và đăng nhập.
2. Vào **Hồ sơ** -> tab **Cài đặt thông báo** -> bật công tắc **Thông báo trên điện thoại** -> bấm **Cho phép**.

---

## 4. Phương án Rollback an toàn về V2.0.0
1. **Frontend**: Checkout hoặc revert về tag `v2.0.0` (commit `0171170`) trên `main` và đẩy lên GitHub để GitHub Pages build lại V2.0.0.
2. **Backend GAS**: Trong Apps Script Editor hoặc `clasp deploy -i AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ -V 3`, trỏ lại deployment về phiên bản `@3` (`v2.0.0 Production Release`).
3. **Database**: Không cần khôi phục hoặc xóa 3 bảng Push mới vì V2.0.0 hoàn toàn tương thích và bỏ qua chúng mà không ảnh hưởng dữ liệu cốt lõi.
