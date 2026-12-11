# Báo Cáo Nghiệm Thu Cuối Cùng & Đóng Băng Release Candidate V2.0
## Pray For Our Team – NTP Core Team 2027

- **Trạng thái phiên bản:** **OFFICIAL RELEASE CANDIDATE V2.0 (FEATURE FREEZE)**
- **Nhánh Git phát triển / Staging:** `feat/pray-2027-v2` (so với Production `main` tại `8ead182`)
- **Backend Staging đang chạy:** Google Apps Script TEST **`@13`** (`RC v2.0 final cache-bypass login`) + Google Sheets TEST (`PrayForOurTeam_TEST_DB`, `10.000+` bài đăng giả lập)
- **Website Production (chưa chạm):** `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`
- **Múi giờ / Ngôn ngữ:** `Asia/Ho_Chi_Minh` / `vi_VN`
- **Bảo vệ Production:** **Tuyệt đối 100%** — chưa merge `main`, chưa push `main`, chưa sửa `.github/workflows/deploy-pages.yml`, chưa động tới Google Sheets Production hay Apps Script Production.
- **Bảo mật tài liệu:** Tuyệt đối **không** lưu mật khẩu TEST, Production, session token hay dữ liệu cá nhân thật trong báo cáo này hoặc Git.

---

## 1. Tài Nguyên Môi Trường TEST / STAGING & Đóng Băng Code

| Thành phần | Giá trị xác minh thực tế | Ghi chú bảo mật |
| :--- | :--- | :--- |
| **Google Drive Root TEST** | `Pray For Our Team - V2 STAGING` (`10gaFv8qy8dRehkwAO5H56S2Y1RsWFek_`) | Riêng tư trên Google Drive Staging |
| **Drive Subfolders** | `Migration Backups TEST` (`1ZFQnTstvQaUMsMtw58uTWOuBAjVl7Fug`) · `Test Reports` (`1rTGQSYgMEws9e212o8102izUFoHWTbDa`) · `UI Screenshots` (`1IzrMxIDZmVZsH-7tSoCMHzS_n90E4SsW`) | Tách biệt hoàn toàn Production |
| **Google Sheets TEST** | `PrayForOurTeam_TEST_DB` (`1OLAOcynRcRWOd62EmAXsxSe1MRceO-1_siuCPA8Qh0w`) | 100% dữ liệu giả lập |
| **Google Sheets V1 Mock** | `PrayForOurTeam_V1_MOCK_DB` (`1oGK7Q5KOGx2Ank6W58n_9IvlgpM-FF3tXfX9vgwnrfo`) | Lưu trong `Migration Backups TEST` |
| **Apps Script TEST** | `PrayForOurTeam_TEST_Backend` (`Pray_test_gas/`, Script ID `1KytnWd_QACvs6OVb37OtkuvWsdTfMioqqsEAU2R5IgQF4sgT_nLKdiQb`) | Deployment **`@13`**: `AKfycbwWnaVMf2F6tdMymsTpjcQJdZ9B8gV-lnCcKzZy_lpXdCJuS4sYpxCl0JD7sOGi8YhVog` |
| **Frontend Build `dist/`** | `dist/assets/index-0FC5B3mo.js` (`524.93 kB`), CSS `47.29 kB` | **`0` TEST ID/URL rò rỉ**, khóa `?api=` trên Production |

---

## 2. Xác Nhận Giữ Nguyên Điểm Danh & Kiến Trúc Cốt Lõi V2.0

- **Chức năng Điểm danh được bảo toàn nguyên vẹn:** Giữ nguyên [CheckInView.jsx](frontend/src/components/CheckInView.jsx), bảng `CheckIns`, mutation `checkin` / `manualCheckIn`, thông báo điểm danh, bảng nhịp đồng hành 7/14/30 ngày và toàn bộ dữ liệu cũ.
- **Giữ nguyên 6 mục điều hướng:** `Trang chủ` · `Chia sẻ` · `Cầu nguyện` · `Hành trình` · `Điểm danh` · `Hồ sơ` + Global Smart Search & chuông Thông báo trên Header.
- **Điểm danh thủ công:** Chỉ ghi nhận khi thành viên chủ động bấm nút, không tự điểm danh khi mở app/đăng nhập, đồng bộ giữa các thiết bị qua Smart Polling + `syncDelta`.
- **Giữ nguyên các trụ cột V2.0 đã chốt:** Blush Rose Sanctuary (Light & Warm Dark), bỏ Chat tổng (giữ archive `ChatMessages` & `Memes`), 8 tổ hợp Nan đề/Cảm tạ, bảo mật ẩn danh tuyệt đối trên giao diện & báo cáo (kể cả Admin), Lời Chúa mỗi ngày VIE1925, Hàng đợi bất đồng bộ `mutationQueue.js` + Optimistic UI.

---

## 3. Kết Quả Đơn Giản Hóa Tài Khoản & Chính Sách Mật Khẩu Mới

### A. Quy tắc tạo tài khoản & Quản trị viên
- **Gợi ý username tiếng Việt chuẩn hóa (`slugifyVietnameseUsername`):** Chuyển thường, bỏ dấu tiếng Việt, `đ -> d`, bỏ khoảng trắng & ký tự đặc biệt. Xác minh tự động & trên UI:
  - `Trần Lâm Phương Nhi` → `tranlamphuongnhi`
  - `Nguyễn Minh Anh` → `nguyenminhanh`
  - `Võ Đức Thành` → `voducthanh`
- **Giao diện Admin tạo thành viên ([ProfileAndAdminView.jsx](frontend/src/components/ProfileAndAdminView.jsx)):**
  - Hiển thị rõ `Vai trò mặc định: Member`.
  - Cho phép Admin chỉnh sửa username đề xuất trước khi tạo; kiểm tra trùng theo thời gian thực ngay khi gõ kèm cảnh báo vàng và nút **`Dùng gợi ý: @<username>2`**.
  - Mật khẩu khởi tạo mặc định `123456` (chỉnh sửa được, tối thiểu `6` ký tự), có nút **Hiện / Ẩn mật khẩu** (`Eye`/`EyeOff`).
  - Khung tạm trên RAM (`lastCreatedAccount` / `lastResetAccount`) hỗ trợ nút **`Sao chép thông tin tài khoản`** để Admin gửi riêng cho thành viên (tuyệt đối không lưu mật khẩu vào `localStorage`, Google Sheets dạng rõ hay báo cáo).
- **Bảo vệ trùng đồng thời ở Backend ([Code.gs](backend-gas/Code.gs)):** `handleAdminCreateUser_` chạy trong `withIdempotentLock_` (`ScriptLock`), đọc trực tiếp bảng `Users` (`noCache = true`), chặn trùng username (`DUPLICATE_USER`) và giới hạn 10 thành viên.

### B. Chính sách mật khẩu đơn giản & Đặt lại mật khẩu
- **Quy tắc thống nhất Frontend (`validateSimplePassword`), GAS (`Code.gs`), Local Demo (`localStoreBackend.js`):**
  - Tối thiểu **`6` ký tự**; chấp nhận chỉ số (`123456`, `12345678`), chỉ chữ (`phuongnhi`) hoặc chữ + số (`coreteam2027`); **không** bắt buộc chữ hoa, ký tự đặc biệt, OTP, email hay đổi mật khẩu ngay lần đăng nhập đầu tiên.
  - Có nhãn nhắc nhẹ không chặn thao tác khi tài khoản đang dùng `123456`.
  - Màn hình đăng nhập ([LoginScreen.jsx](frontend/src/components/LoginScreen.jsx)) hiển thị rõ: `"Quên mật khẩu? Vui lòng liên hệ Quản trị viên (Admin) để được đặt lại."`
  - Admin đặt lại mật khẩu thành viên về `123456` (có nút điền nhanh `123456`) hoặc mật khẩu `>= 6` ký tự khác, không xem được mật khẩu hiện tại của thành viên, tự động thu hồi mọi session cũ của tài khoản đó.
- **Lưu ý rủi ro minh bạch:** Mật khẩu khởi tạo chung `123456` và username ghép từ họ tên có bản chất dễ đoán; lớp băm muối `v2$` (SHA-256 lặp 64 vòng có salt) và giới hạn 5 lần sai / 5 phút giảm rủi ro dò quét hàng loạt chứ **không** loại bỏ hoàn toàn rủi ro nếu thành viên giữ mật khẩu quá phổ biến. Tài khoản Admin Production bắt buộc đặt mật khẩu riêng, không dùng `123456`.

### C. Bảo toàn tài khoản cũ, Dữ liệu lịch sử & Lỗi nghiêm trọng đã vá trong kiểm tra cuối
1. **Vá lỗi văng phiên khi tự đổi mật khẩu ([App.jsx](frontend/src/App.jsx), [ProfileAndAdminView.jsx](frontend/src/components/ProfileAndAdminView.jsx)):** Trước khi sửa, `handleChangePassword` lưu `res.newToken` vào `localStorage` nhưng không cập nhật state `token` và `tokenRef.current` trong `App.jsx`, khiến lần reload kế tiếp dùng token cũ đã bị thu hồi và văng người dùng ra màn hình đăng nhập. Đã bổ sung `handlePasswordTokenRotated` (`onPasswordUpdated`) để xoay token im lặng ngay trong phiên hiện tại.
2. **Vá lỗi cache bảng `Users` trong GAS ([Code.gs](backend-gas/Code.gs)):** Đổi `REV_CACHED_TABLES_.Users` sang `'members'` + gọi `invalidateUsersTableCache_` khi đổi mật khẩu + đặt `readTable_(ctx, 'Users', true)` cho `handleLogin_` và `handleAdminCreateUser_`. Mọi tài khoản mới tạo, mật khẩu vừa đổi hoặc vừa reset có hiệu lực đăng nhập tức thì `0s` sau khi API trả lời.
3. **Nâng đồng bộ ngưỡng mật khẩu tối thiểu từ `4` lên `6` ký tự** ở cả `Code.gs`, `localStoreBackend.js`, `text.js` và `ProfileAndAdminView.jsx`.
4. **Sửa chi tiết text & emoji trên modal onboarding ([OnboardingNicknameModal.jsx](frontend/src/components/OnboardingNicknameModal.jsx)):** Cập nhật mô tả xem trước sang `"Cầu nguyện & Hành trình"` và dùng `sliceGraphemes` cho chữ/emoji đầu huy hiệu.

---

## 4. Tổng Hợp Bằng Chứng Kiểm Thử (Chạy Sau Chỉnh Sửa Cuối Cùng)

### A. Automated Tests & Production Build
- **`npm run test:core`:** **`6 / 6 PASS`** (grapheme `< 40`, chuẩn hóa tìm kiếm tiếng Việt & chống CSV formula injection, tạo username tiếng Việt cho `Trần Lâm Phương Nhi` / `Nguyễn Minh Anh` / `Võ Đức Thành`, chính sách mật khẩu `>= 6` ký tự & gợi ý suffix trùng, `Check-In` timezone VN, vô hiệu hóa Chat tổng, vệ sinh storage).
- **`npm run test:queue`:** **`4 / 4 PASS`** (`10` bình luận liên tiếp + union merge, cô lập lỗi + chặn reply phụ thuộc + retry idempotent/sửa nội dung, đối chiếu `syncDelta` `reconciledMutations` khi rớt mạng thầm lặng, bảo mật logout & cross-user khích lệ riêng).
- **`npm run test:v2`:** **`6 / 6 PASS`** (migration V1 → V2 giữ archive, thu hồi session & rate limit, **Test 1–10 Chính sách tài khoản mới & tương thích hash V1 cũ không cần reset mật khẩu**, ẩn danh tuyệt đối Admin/Member/Search/CSV, vòng đời/VIE1925/0 self-notification, concurrency 10 thành viên / 20 phiên).
- **`npm run build`:** **`✓ built in 3.12s`** (`dist/index.html` `1.25 kB`, `dist/assets/index-m8BTfaKX.css` `47.29 kB`, `dist/assets/index-0FC5B3mo.js` `524.93 kB`), kiểm tra **`0` chuỗi TEST Script/Sheet/Deployment ID rò rỉ**.

### B. Live GAS TEST `@13` & Browser QA
- **Live Account Policy E2E (`rc2_account_policy_verify.mjs` trên GAS `@13`):** Xác nhận đăng nhập các tài khoản cũ hoạt động bình thường; chặn Member gọi `adminCreateUser`/`adminUpdateUser` (`FORBIDDEN`); từ chối mật khẩu `< 6` ký tự; chấp nhận mật khẩu chữ thường đơn giản `'phuongnhi'`; thu hồi session cũ trên thiết bị thứ 2 ngay lập tức; từ chối mật khẩu cũ; Admin reset về `'123456'` thu hồi session trước đó và đăng nhập lại `'123456'` thành công; không trả `passwordHash` trong API; khôi phục sạch tài khoản test sau kiểm tra.
- **Browser QA RC V2.0 (`http://localhost:5173/` → GAS TEST `@13`, `0` lỗi console / `0` lỗi page):**
  - Màn hình đăng nhập hiển thị thông báo liên hệ Quản trị viên khi quên mật khẩu.
  - Mục `Điểm danh` hoạt động bình thường với đủ `6` tab điều hướng, giữ trạng thái thủ công.
  - Mục `Hồ sơ`: xác nhận nút Hiện/Ẩn ở 3 ô mật khẩu, kiểm tra chặn `< 6` ký tự, đổi thành công sang `'phuongnhi'` và **người dùng giữ nguyên phiên đăng nhập (không bị văng)**; đăng xuất và xác nhận mật khẩu cũ bị từ chối.
  - Mục `Quản trị Core Team → Thành viên`: xác nhận nhãn `Vai trò mặc định: Member`, tự động gợi ý `tranlamphuongnhi` / `nguyenminhanh`, cảnh báo trùng `@testmember1` + gợi ý `@testmember12`, đặt lại mật khẩu cho `@testmember2` với khung sao chép tạm thời trên RAM, khôi phục đăng nhập lại bình thường.
  - Mobile `375x812`: 6 tab điều hướng đáy vừa khít `369.6px <= 375px`, không tràn trang.
- **Kế thừa hợp lệ các bài kiểm thử trước từ V2.0 trên GAS TEST (không có thay đổi phá vỡ logic lõi):**
  - Optimistic UX Queue (`@11`, `ux_queue_live_verify.mjs`): pure JS enqueue/projection `0,08–21,45 ms` (`allUnder100ms = true`), 5 bình luận liên tiếp + reply + 2 khích lệ riêng + reaction/prayer đồng bộ sạch không trùng, `0` self-notification.
  - Scale & Concurrency (`@8`–`@10` trên kho `10.000+` bài): `bootstrap` p50 `~7.399 ms`, `syncDelta` idle `0,27–0,28 KB`, `10` người đồng thời / `20` phiên `syncDelta` đạt `10/10` và `20/20` OK với `0` mất/trùng dữ liệu.

---

## 5. Đánh Giá Lỗi Còn Tồn Tại & Hạn Chế Chấp Nhận Được

- **Lỗi Critical:** **`0`**
- **Lỗi High:** **`0`**
- **Hạn chế Medium / Low đã biết & được chấp nhận theo đặc tả:**
  1. Tác vụ đọc/ghi đầu cuối trên Google Apps Script + Sheets miễn phí mất `~2–8s` (đồng bộ giữa các thiết bị `~6–10s` qua polling); giao diện đã xử lý mượt bằng Optimistic UI & Mutation Queue.
  2. Mật khẩu mặc định `123456` và username từ họ tên mang tính tiện lợi cho nhóm nhỏ 10 người (Admin Production phải đặt mật khẩu Admin riêng không phải `123456`).
  3. Chủ sở hữu Google Sheet gốc vẫn có quyền mở file Sheet xem bảng dữ liệu thô (`authorId`), không thể ẩn danh tuyệt đối trước chủ CSDL gốc.
  4. Một chuỗi ký tự không dấu cách rất dài trong dữ liệu test câu Kinh Thánh (`"hhhh..."`) trên màn hình nhỏ 375px có thể chạm sát mép thẻ con nhưng không gây tràn trang (`body <= 375px`), còn văn bản tiếng Việt bình thường tự xuống dòng chuẩn.
  5. Test cài đặt PWA trên điện thoại ngoài `localhost` yêu cầu HTTPS (GitHub Pages Production đáp ứng sẵn HTTPS).

---

## 6. Danh Sách File Thay Đổi Trên `feat/pray-2027-v2` (So với `main` `8ead182`)

- **Backend:** `backend-gas/Code.gs`, `backend-gas/MigrationAndFixtures.gs` *(Mới)*
- **Frontend Services & Utils:** `frontend/package.json`, `frontend/public/sw.js`, `frontend/src/App.jsx`, `frontend/src/index.css`, `frontend/src/services/api.js`, `frontend/src/services/localStoreBackend.js`, `frontend/src/services/mutationQueue.js` *(Mới)*, `frontend/src/utils/text.js`, `frontend/src/utils/unreadBadges.js`
- **Frontend Components:** `CheckInView.jsx`, `ComposeView.jsx`, `GlobalSearchModal.jsx`, `HomeView.jsx`, `JourneyView.jsx`, `LoginScreen.jsx`, `NotificationDrawer.jsx`, `OnboardingNicknameModal.jsx`, `PostCard.jsx`, `PostDetailModal.jsx`, `PrayerFeedView.jsx`, `ProfileAndAdminView.jsx` *(Đã gỡ bỏ các file Chat tổng cũ: `ComposeLetterView.jsx`, `GroupChatView.jsx`, `LetterCard.jsx`, `MailboxView.jsx`, `imageCompress.js`)*
- **Tests & Docs:** `frontend/tests/core.test.mjs`, `frontend/tests/gasTestSandbox.mjs` *(Mới)*, `frontend/tests/mutation_queue.test.mjs` *(Mới)*, `frontend/tests/v2_suite.test.mjs` *(Mới)*, `TEST_ENVIRONMENT_SETUP.md` *(Mới)*, `STAGING_QA_REPORT_V2.md` *(Mới)*, `FINAL_STAGING_ACCEPTANCE.md` *(Mới)*

---

## 7. Kế Hoạch Triển Khai Production & Rollback An Toàn *(Chưa Thực Hiện — Chờ Phê Duyệt)*

### Bước chuẩn bị & Phát hành theo đúng thứ tự
1. **Sao lưu Production:** Tạo bản sao toàn bộ Google Sheet Production hiện tại trên Google Drive và sao lưu bản code V1 hiện hành từ `backend-gas/.clasp.json` Production + nhánh `main` (`8ead182`).
2. **Xác minh định danh Production trước khi chạm:** Kiểm tra đúng Script ID Production trong `backend-gas/.clasp.json` cục bộ, đúng `SPREADSHEET_ID` Production trong Apps Script Project Settings, và đúng `VITE_GAS_API_URL` / GitHub Actions variable `vars.VITE_GAS_API_URL` trỏ về URL Web App Production đã xác nhận (`https://script.google.com/macros/s/AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ/exec`).
3. **Diễn tập & chạy Migration additive:**
   - Thử migration trên bản sao Google Sheet Production vừa copy trước để xác nhận không lỗi dữ liệu thật.
   - Thông báo nhóm bảo trì ngắn ~3–5 phút để tránh ghi dữ liệu trong lúc nâng cấp.
   - Push `backend-gas/` (`Code.gs`, `MigrationAndFixtures.gs`, `appsscript.json`) lên Apps Script Production; chạy `runMigrationDryRun()` kiểm tra log, sau đó chạy `runMigrationExecute()`. Xác minh giữ nguyên toàn bộ tài khoản V1 cũ (`Users`), lịch sử `Letters`, `CheckIns` và lưu trữ `ChatMessages` / `Memes`.
4. **Cập nhật Web App Production & Bảo mật Admin:**
   - Cập nhật deployment Production trỏ lên phiên bản V2.0 (giữ nguyên URL Production cũ để không đứt cấu hình).
   - Đăng nhập Admin Production: kiểm tra đổi mật khẩu Admin nếu đang ở `123456` sang mật khẩu riêng an toàn; giữ nguyên mật khẩu các thành viên V1 hiện có; chỉ tạo thêm tài khoản khi Admin cung cấp danh sách thực tế hoặc thao tác trên giao diện Admin.
5. **Phát hành Frontend Production:**
   - Merge `feat/pray-2027-v2` vào `main` và push `main` để `.github/workflows/deploy-pages.yml` tự build (với `VITE_GAS_API_URL` Production) và xuất bản lên `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`.
6. **Kiểm tra sau phát hành & Dọn TEST:**
   - Kiểm tra nhanh luồng đăng nhập, xem nan đề, gửi bình luận liên tiếp, điểm danh thủ công và Lời Chúa VIE1925 trên URL Production (không seed dữ liệu giả lập hay load-test trên Production).
   - Xoay/vô hiệu hóa các tài khoản TEST không còn nhu cầu sử dụng.

### Kế hoạch Rollback an toàn (Không mất dữ liệu mới)
- **Nguyên tắc vàng:** **Không** khôi phục đè toàn bộ Google Sheets Production bằng bản backup cũ nếu sau lúc nâng cấp đã có người dùng gửi nan đề/bình luận/điểm danh mới, và **không** quay lại code backend V1 làm lộ danh tính tác giả ẩn danh (`observerAuthor`) hoặc mất `v2$` auth.
- Vì Migration V2 là additive (chỉ thêm bảng và cột mới, không xóa cột cũ): nếu có sự cố giao diện khẩn cấp, ưu tiên tạo bản sửa nóng trên V2 và đẩy bản vá; nếu cần tạm đóng giao diện mới tức thì thì chỉ revert frontend hoặc chuyển nhánh tạm mà vẫn bảo toàn dữ liệu mới đã phát sinh trên Google Sheets.

---

## 8. Kết Luận Nghiệm Thu

> **KẾT LUẬN: READY FOR PRODUCTION**  
> Release Candidate V2.0 đã hoàn tất toàn bộ yêu cầu đóng băng tính năng, đơn giản hóa tài khoản/mật khẩu tối thiểu 6 ký tự, giữ nguyên Điểm danh, bảo toàn tài khoản/dữ liệu cũ, vá dứt điểm các lỗi nghiêm trọng phát hiện khi audit, đạt 100% unit/sandbox tests và kiểm chứng thành công trên môi trường STAGING GAS `@13`. Sẵn sàng phát hành Production ngay khi Chủ dự án phê duyệt.
