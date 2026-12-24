# Changelog — Pray For Our Team (NTP Core Team 2027)

Tài liệu ghi nhận lịch sử phát hành chính thức, thay đổi schema và phương án rollback an toàn.

---

## [V2.1.1] — Official Production Patch Release (`main`, tag `v2.1.1`, GAS `@5`)

### Sửa lỗi & Cải thiện
- **Nạp sẵn cấu hình Push tức thì (`0 ms`)**: `handleLogin_`, `getSession` và `handleBootstrap_` trong `backend-gas/Code.gs` trả kèm `pushConfig` công khai (không chứa secret), đồng thời frontend (`App.jsx`, `firebasePush.js`) lưu cache theo URL backend (`getCachedPushPublicConfig` / `setCachedPushPublicConfig`) để loại bỏ độ trễ khi mở tab **Cài đặt thông báo**.
- **Chặn bấm sớm khi đang tải cấu hình (`NotificationSettingsPanel.jsx`)**: Bổ sung trạng thái `waitingInitialConfig` vô hiệu hóa nút kích hoạt với nhãn **Đang tải cấu hình...** trong lúc `getPushSettings` chưa trả về (tránh lỗi giả trên mạng 4G di động), đồng thời tách lỗi mạng (`configLoadError` + nút **Thử lại**) khỏi lỗi thiếu cấu hình thật.
- **Tối ưu Samsung / Android**: Nhận diện `SamsungBrowser` (Samsung Internet), phát hiện trình duyệt nhúng (`Zalo / Messenger / Facebook / WebView`) để hướng dẫn mở bằng Chrome / Samsung Internet, đảm bảo `navigator.serviceWorker.ready` khi đăng ký token và cập nhật `sw.js` lên `pray-team-static-v2.1.2`.
- **Rollback**: Trỏ GAS Production về `@4` và revert/checkout tag `v2.1.0`.

---

## [V2.1.0] — Official Production Release (`main`, tag `v2.1.0`, GAS `@4`)

### Mục tiêu
Bổ sung hệ thống **Mobile Web Push Notifications** qua Firebase Cloud Messaging (FCM HTTP v1 API + Firebase Web SDK) trên kiến trúc hiện tại (React/Vite PWA, GitHub Pages, Google Apps Script, Google Sheets), không thay đổi hạ tầng lưu trữ và không làm chậm thao tác người dùng.

### Thay đổi Backend (`backend-gas/Code.gs`, `backend-gas/Migration.gs`)
- **Schema cộng thêm (Additive Migration)**:
  - `PushDevices`: Lưu đăng ký thiết bị đa máy (`deviceId`, `userId`, `sessionTokenHash`, `fcmToken`, `platform`, `browser`, `isPwa`, `isActive`, `failCount`, ...).
  - `PushPreferences`: Lưu cấu hình nhận thông báo theo tài khoản (`prefDailyDevotion` & `prefCheckIn` mặc định `false`, các loại khác mặc định `true`, DND `dndEnabled`, `dndStart`, `dndEnd`).
  - `PushOutbox`: Hàng đợi gửi thông báo bất đồng bộ có TTL (`12h`), `dedupKey`, `collapseTag`, trạng thái `pending`/`retrying`/`sent`/`failed_permanent`/`expired`/`cancelled` và lịch exponential backoff (`retryCount`).
  - Không backfill dữ liệu `Notifications` lịch sử vào `PushOutbox` khi nâng cấp (`historicalPushBackfilled: 0`).
  - Không nạp bảng push vào `bootstrap` hoặc `syncDelta` để giữ payload nhẹ.
- **Tách `ScriptLock` và non-blocking HTTP v1 dispatch**:
  - `enqueuePushForNotification_()` chỉ ghi hàng đợi bên trong giao dịch lock (không gọi `UrlFetchApp` trong `ScriptLock`).
  - `processPushOutbox` (và trigger dự phòng `runScheduledPushOutbox`) claim batch theo lease lock ngắn -> nhả `ScriptLock` -> ký JWT RS256 OAuth + gọi `UrlFetchApp.fetchAll()` tới FCM HTTP v1 API -> cập nhật trạng thái & tự động vô hiệu hóa token chết (`404 UNREGISTERED`).
- **Bảo mật & Quyền riêng tư**:
  - Không tạo thông báo cho chính tài khoản thực hiện hành động.
  - Mặt nạ nội dung màn hình khóa mặc định: không lộ danh tính tác giả ẩn danh (`anonymous`), không lộ nội dung đầy đủ của nan đề hoặc lời khích lệ riêng.
  - Không lộ secret (`FCM_SA_PRIVATE_KEY`, `FCM_SA_CLIENT_EMAIL`) qua `getPushSettings` hay `bootstrap`.
  - Thu hồi đăng ký Push theo thiết bị khi `logout`, đổi tài khoản trên cùng trình duyệt, hoặc thu hồi toàn bộ thiết bị của user khi `changePassword`, `adminUpdateUser` (đặt lại mật khẩu / khóa tài khoản) và `adminDeleteUser`.
  - Hỗ trợ deep link an toàn thông qua ID (`openPost`, `commentId`, `encouragementId`, `focus`, `nav`).

### Thay đổi Frontend (`frontend/public/sw.js`, `frontend/src/`)
- **Unified Service Worker (`frontend/public/sw.js`)**: Gộp xử lý `push`, `notificationclick`, `pushsubscriptionchange` trực tiếp vào `./sw.js` (`pray-team-static-v2.1.1`), không tạo `firebase-messaging-sw.js` xung đột scope PWA. Sử dụng icon PNG chuẩn PWA (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png` 180×180) tương thích iOS Safari & Android Chrome.
  - Khi app đang mở (`visibilityState === 'visible' && focused`): đồng bộ `runDeltaSync` và không hiện banner OS trùng lặp.
  - Khi app nền/đóng/khóa màn hình: hiển thị thông báo hệ thống + cập nhật App Badge (`navigator.setAppBadge`).
- **Firebase Push Client (`frontend/src/services/firebasePush.js`)**: Dynamic import `firebase/app` & `firebase/messaging`, nhận diện runtime (Desktop, Android Chrome, iOS Safari yêu cầu Add to Home Screen), không bao giờ tự động xin quyền `Notification.requestPermission()` khi mở trang.
- **UI Cài đặt thông báo (`frontend/src/components/NotificationSettingsPanel.jsx`)**: Bổ sung tab **Cài đặt thông báo** trong **Hồ sơ**, gồm công tắc tổng, 9 nhóm sự kiện, giờ Không làm phiền DND (giờ Việt Nam `Asia/Ho_Chi_Minh`), quản lý danh sách thiết bị, nút gửi thông báo thử (gửi ngay & hẹn 5s test nền), hướng dẫn Android Chrome & iPhone iOS PWA tiếng Việt.
- **Deep linking & Local Demo Parity**: `App.jsx`, `NotificationDrawer.jsx`, `PostDetailModal.jsx`, `PostCard.jsx`, `api.js`, `localStoreBackend.js`.

### Hạ tầng Production V2.1.0
- **Backend Apps Script**: `Pray For Our Team Backend` — phiên bản `@4` (`v2.1.0 Production Release (Mobile Web Push)`), Web App deployment giữ nguyên URL Production, đã kích hoạt trigger nền `runScheduledPushOutbox` (mỗi 1 phút).
- **Firebase Cloud Messaging (Spark Free)**: Project Production độc lập `pray-for-our-team-prod` + Service Account tối thiểu quyền (`roles/firebasecloudmessaging.admin`) lưu trong `ScriptProperties`.
- **Database Google Sheets**: `PrayForOurTeam_Database` đã bổ sung 3 bảng Push (`PushDevices`, `PushPreferences`, `PushOutbox`) bằng migration cộng thêm an toàn (`historicalPushBackfilled: 0`), toàn bộ dữ liệu V2.0.0 được bảo toàn nguyên vẹn.

### Phương án Rollback V2.1.0
1. **Frontend**: Nếu cần rollback về bản V2.0.0, chạy `git revert` merge commit trên `main` (hoặc khôi phục từ tag `v2.0.0`, commit `0171170`) và kích hoạt workflow GitHub Pages. Service Worker `pray-team-static-v2.1.1` sẽ được thay thế khi người dùng tải lại bản trước.
2. **Backend GAS**: Trong Apps Script Editor hoặc `clasp deploy -i <PROD_DEPLOYMENT_ID> -V 3`, trỏ lại Web App Production về phiên bản `@3` (`v2.0.0 Production Release`).
3. **Database Google Sheets**: Không xóa hay sửa dữ liệu bảng hiện hữu (`Users`, `Letters`, `Notifications`, `CheckIns`, `ChatMessages` archive...). 3 bảng mới (`PushDevices`, `PushPreferences`, `PushOutbox`) độc lập hoàn toàn; bản V2.0.0 bỏ qua chúng bình thường mà không cần rollback schema.

---

## [V2.0.0] — Release `main` (`0171170`, tag `v2.0.0`)
- Phát hành chính thức Pray For Our Team V2.0.0 với Kiến trúc Optimistic UI, Mutation Queue, Delta Sync, SWR View Cache, Bảo mật ẩn danh tuyệt đối, Lời Chúa VIE1925, Điểm danh thủ công, và Tổng kết năm.
