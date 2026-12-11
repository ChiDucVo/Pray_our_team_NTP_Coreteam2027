# Báo Cáo Nghiệm Thu Cuối Cùng & Đóng Băng Release Candidate V2.0
## Pray For Our Team – NTP Core Team 2027

- **Trạng thái phiên bản:** **OFFICIAL RELEASE CANDIDATE V2.0 (FEATURE FREEZE)**
- **Nhánh Git phát triển / Staging:** `feat/pray-2027-v2` (so với Production `main` tại `8ead182`)
- **Backend Staging đang chạy:** Google Apps Script TEST **`@14`** (`RC v2.0 UI contrast & cached getPosts speed`) + Google Sheets TEST (`PrayForOurTeam_TEST_DB`, `10.000+` bài đăng giả lập)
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
| **Apps Script TEST** | `PrayForOurTeam_TEST_Backend` (`Pray_test_gas/`, Script ID `1KytnWd_QACvs6OVb37OtkuvWsdTfMioqqsEAU2R5IgQF4sgT_nLKdiQb`) | Deployment **`@14`**: `AKfycbwWnaVMf2F6tdMymsTpjcQJdZ9B8gV-lnCcKzZy_lpXdCJuS4sYpxCl0JD7sOGi8YhVog` |
| **Frontend Build `dist/`** | `dist/assets/index-C5GLbIjW.js` (`527.36 kB`), CSS `48.87 kB` | **`0` TEST ID/URL rò rỉ**, khóa `?api=` trên Production |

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

### D. Nâng cấp Tương phản UI & Tốc độ chuyển Tab / Mục (`@14` + `viewCache.js`)
1. **Thiết kế lại hệ màu tương phản cao cho Light Mode & Warm Rose Dark Mode ([index.css](frontend/src/index.css) & các component):**
   - Khai báo đầy đủ biến `--lavender-accent`, `--lavender-bg`, `--lavender-border` (khắc phục triệt để lỗi nút `🙏 Bài tôi đang hiệp ý` bị mất nền khiến chữ trắng chìm vào nền sáng trên Light Mode).
   - Chuẩn hóa hệ thống lớp trạng thái `.tab-active-rose`, `.tab-active-lavender`, `.tab-active-group`, `.tab-active-neutral`, `.tab-active-tint`, `.tab-inactive` cho Sidebar, Bottom Nav, `Hồ sơ`, `Cầu nguyện`, `Hành trình`, `Chia sẻ`, `Điểm danh`, `Trang chủ`, `Tìm kiếm` và `Thông báo`:
     - **Light Mode:** Nền đậm độ bão hòa cao (`#be3e62` Rose / `#5e4c8d` Lavender / `#34262b` Neutral) với chữ trắng `#ffffff` và viền đậm (`#962847` / `#44346e` / `#1e1417`); Bottom Nav dùng `#fae0e9` / `#992547`.
     - **Dark Mode:** Nền pastel sáng nổi bật (`#f190a9` + chữ mận tối `#1b0e14`, `#c4b5f4` + `#18102a`, `#f6ecef` + `#1b1518`) thay cho chữ trắng trên hồng nhạt mờ; Bottom Nav dùng `#522637` / `#ffe3ec`.
2. **Tăng tốc chuyển Tab & Sub-tab Frontend ([viewCache.js](frontend/src/services/viewCache.js)):** Triển khai SWR cache trong bộ nhớ RAM theo phiên (`clearViewQueryCache` khi đăng nhập/đăng xuất, không lưu xuống `localStorage`), kết hợp `getInstantSeedPosts` lọc tức thì từ `canonicalPosts` đang có để hiển thị bài ngay `< 50 ms` khi chuyển tab và làm mới nền không nhấp nháy khung xương.
3. **Tối ưu đọc & cache Google Apps Script `@14` ([Code.gs](backend-gas/Code.gs)):** Mở rộng `REV_CACHED_TABLES_` thêm `LetterPrayers`, `ThanksgivingParticipation`, `PostReactions`, `PrayerUpdates`, `YearSummaries` (kèm `bumpRevision_(['posts'])` khi lưu tổng kết năm); bổ sung cache phản hồi phân trang theo từng user + revision (`GETP_...` và `YSUM_...`, TTL `120s`); tối ưu `hydratePosts_` bằng `groupForPostIds_` + quét một lượt `allLetters` thay vì cấp phát từ điển `10.000` khóa mỗi lần đọc.

---

## 4. Tổng Hợp Bằng Chứng Kiểm Thử (Chạy Sau Chỉnh Sửa Cuối Cùng)

### A. Automated Tests & Production Build
- **`npm run test:core`:** **`6 / 6 PASS`** (`42,87 ms`) — grapheme `< 40`, chuẩn hóa tìm kiếm tiếng Việt & chống CSV formula injection, tạo username tiếng Việt cho `Trần Lâm Phương Nhi` / `Nguyễn Minh Anh` / `Võ Đức Thành`, chính sách mật khẩu `>= 6` ký tự & gợi ý suffix trùng, `Check-In` timezone VN, vô hiệu hóa Chat tổng, vệ sinh storage.
- **`npm run test:queue`:** **`4 / 4 PASS`** (`4.072,09 ms`) — `10` bình luận liên tiếp + union merge, cô lập lỗi + chặn reply phụ thuộc + retry idempotent/sửa nội dung, đối chiếu `syncDelta` `reconciledMutations` khi rớt mạng thầm lặng, bảo mật logout & cross-user khích lệ riêng.
- **`npm run test:v2`:** **`6 / 6 PASS`** (`301,73 ms`) — migration V1 → V2 giữ archive, thu hồi session & rate limit, **Test 1–10 Chính sách tài khoản mới & tương thích hash V1 cũ không cần reset mật khẩu**, ẩn danh tuyệt đối Admin/Member/Search/CSV, vòng đời/VIE1925/0 self-notification, concurrency 10 thành viên / 20 phiên.
- **`npm run build`:** **`✓ built in 3.34s`** (`dist/index.html` `1.25 kB`, `dist/assets/index-CiB4LRD3.css` `48.87 kB`, `dist/assets/index-C5GLbIjW.js` `527.36 kB`), kiểm tra **`0` chuỗi TEST Script/Sheet/Deployment ID rò rỉ**.

### B. Live GAS TEST & Browser QA Chính Sách Tài Khoản (RC V2.0)
- **Live Account Policy E2E (`rc2_account_policy_verify.mjs` trên GAS `@13`):** Xác nhận đăng nhập các tài khoản cũ hoạt động bình thường; chặn Member gọi `adminCreateUser`/`adminUpdateUser` (`FORBIDDEN`); từ chối mật khẩu `< 6` ký tự; chấp nhận mật khẩu chữ thường đơn giản `'phuongnhi'`; thu hồi session cũ trên thiết bị thứ 2 ngay lập tức; từ chối mật khẩu cũ; Admin reset về `'123456'` thu hồi session trước đó và đăng nhập lại `'123456'` thành công; không trả `passwordHash` trong API; khôi phục sạch tài khoản test sau kiểm tra.
- **Browser QA RC V2.0 Account Policy (`http://localhost:5173/` → GAS TEST `@13`, `0` lỗi console / `0` lỗi page):**
  - Màn hình đăng nhập hiển thị thông báo liên hệ Quản trị viên khi quên mật khẩu.
  - Mục `Điểm danh` hoạt động bình thường với đủ `6` tab điều hướng, giữ trạng thái thủ công.
  - Mục `Hồ sơ`: xác nhận nút Hiện/Ẩn ở 3 ô mật khẩu, kiểm tra chặn `< 6` ký tự, đổi thành công sang `'phuongnhi'` và **người dùng giữ nguyên phiên đăng nhập (không bị văng)**; đăng xuất và xác nhận mật khẩu cũ bị từ chối.
  - Mục `Quản trị Core Team → Thành viên`: xác nhận nhãn `Vai trò mặc định: Member`, tự động gợi ý `tranlamphuongnhi` / `nguyenminhanh`, cảnh báo trùng `@testmember1` + gợi ý `@testmember12`, đặt lại mật khẩu cho `@testmember2` với khung sao chép tạm thời trên RAM, khôi phục đăng nhập lại bình thường.
  - Mobile `375x812`: 6 tab điều hướng đáy vừa khít `369.6px <= 375px`, không tràn trang.

### C. Đo Đạc Chuyển Tab, Tốc Độ GAS `@14` & Kiểm Tra Tương Phản Light/Dark (Mới Nhất)
- **Live Benchmark GAS TEST `@14` (`gas_tab_bench.mjs` trên kho `10.000+` dòng):**
  - `getPosts(prayer_feed)` (`15` bài): Cold **`8.959 ms`** → Cache Hit **`1.589 ms` / `2.204 ms`** (TB **`1.897 ms`**, nhanh hơn `~4,7x`).
  - `getPosts(my_praying)` (`15` bài): Cold **`6.247 ms`** → Cache Hit **`1.359 ms` / `1.261 ms`** (TB **`1.310 ms`**, nhanh hơn `~4,8x`).
  - `getPosts(bookmarks)`: Cold **`7.042 ms`** → Cache Hit **`1.597 ms` / `2.047 ms`** (TB **`1.822 ms`**).
  - `getPosts(journey_prayers)` (`15` bài): Cold **`6.455 ms`** → Cache Hit **`1.527 ms` / `1.430 ms`** (TB **`1.479 ms`**).
  - `getYearSummary(2026)`: Cold **`21.340 ms`** → Cache Hit **`2.249 ms` / `1.539 ms`** (TB **`1.894 ms`**, nhanh hơn `~11,3x`).
  - **Cô lập cache đa tài khoản (`my_posts` giữa `testmember1` và `testmember2`):** `overlapCount = 0` (`isolated = true`).
  - *Giải thích giới hạn vật lý:* Mức **`~1,26–2,25s`** trên cache-hit là sàn kết nối HTTPS + dispatch container của Google Apps Script Web App miễn phí từ Việt Nam; trên giao diện, SWR cache & `getInstantSeedPosts` hiển thị dữ liệu đã ghé ngay lập tức mà không khóa thao tác chờ mạng.
- **Browser QA Light/Dark UI Contrast & Chuyển Tab (`@14` trên `testmember3` + `?demo=1` cho tab Quản trị, `0` lỗi console / `0` lỗi page):**
  - **Light Mode & Dark Mode Desktop (`1280x850`):** Xác nhận bằng CSS active rules và ảnh chụp thực tế: `🙏 Bài tôi đang hiệp ý`, `📝 Bài tôi đã đăng`, `Sổ cầu nguyện cá nhân`, `Bài của tôi & Hiệp ý`, `Cầu nguyện` filter pills, `Hành trình` (`Nan đề`, `Cảm tạ`, `Được nhậm lời`), Sidebar và các tab `Quản trị Core Team` đều sắc nét, tương phản cao (`#5e4c8d`/`#ffffff` & `#be3e62`/`#ffffff` ở Light Mode; `#c4b5f4`/`#18102a` & `#f190a9`/`#1b0e14` ở Dark Mode). *(Lưu ý nhỏ: khung animation chuyển màu CSS ~300ms ngay tích tắc vừa bấm đổi Light/Dark tự ổn định rõ nét ngay sau khi chuyển xong).*
  - **Thời gian chuyển tab đo qua Playwright (`click → render`, đã bao gồm ~500–900ms chi phí IPC Playwright):** `Hồ sơ` `925 ms` (revisit `596 ms`), `Cầu nguyện` `1.136 ms` (revisit `651 ms`), `Hành trình` `776 ms` (revisit `983 ms`, tab `Cảm tạ` tải `500` bài), `Điểm danh` `1.088 ms` (revisit `1.025 ms`), `🙏 Bài tôi đang hiệp ý` đầu `4.877 ms` → revisit có cache `1.654 ms` (`stillLoading: false`, giữ nguyên `30` bài), `📝 Bài tôi đã đăng` `906 ms` (`sawLoading: false`).
  - **Mobile `375x812`:** Active bottom nav pill hiển thị tương phản rõ ở cả Light (`#fae0e9`/`#992547`) & Dark (`#522637`/`#ffe3ec`); `Hồ sơ` rộng `369.6px`, `Cầu nguyện` đo `375.2px` (lệch subpixel `0.2px`, hiển thị gọn không có thanh cuộn ngang).
- **Kế thừa hợp lệ các bài kiểm thử trước từ V2.0 trên GAS TEST (không có thay đổi phá vỡ logic lõi):**
  - Optimistic UX Queue (`@11`, `ux_queue_live_verify.mjs`): pure JS enqueue/projection `0,08–21,45 ms` (`allUnder100ms = true`), 5 bình luận liên tiếp + reply + 2 khích lệ riêng + reaction/prayer đồng bộ sạch không trùng, `0` self-notification.
  - Scale & Concurrency (`@8`–`@10` trên kho `10.000+` bài): `bootstrap` p50 `~7.399 ms`, `syncDelta` idle `0,27–0,28 KB`, `10` người đồng thời / `20` phiên `syncDelta` đạt `10/10` và `20/20` OK với `0` mất/trùng dữ liệu.

---

## 5. Đánh Giá Lỗi Còn Tồn Tại & Hạn Chế Chấp Nhận Được

- **Lỗi Critical:** **`0`**
- **Lỗi High:** **`0`**
- **Hạn chế Medium / Low đã biết & được chấp nhận theo đặc tả:**
  1. Tác vụ đọc/ghi đầu cuối trên Google Apps Script + Sheets miễn phí mất `~1,3–2,3s` với cache-hit (đồng bộ nền không khóa thao tác) và `~6–21s` cho truy vấn lạnh `10.000+` dòng; giao diện đã tối ưu mượt bằng Optimistic UI, Mutation Queue và SWR `viewCache`.
  2. Mật khẩu mặc định `123456` và username từ họ tên mang tính tiện lợi cho nhóm nhỏ 10 người (Admin Production phải đặt mật khẩu Admin riêng không phải `123456`).
  3. Chủ sở hữu Google Sheet gốc vẫn có quyền mở file Sheet xem bảng dữ liệu thô (`authorId`), không thể ẩn danh tuyệt đối trước chủ CSDL gốc.
  4. Một chuỗi ký tự không dấu cách rất dài trong dữ liệu test câu Kinh Thánh (`"hhhh..."`) trên màn hình nhỏ 375px có thể chạm sát mép thẻ con nhưng không gây tràn trang (`body <= 375px`), còn văn bản tiếng Việt bình thường tự xuống dòng chuẩn.
  5. Test cài đặt PWA trên điện thoại ngoài `localhost` yêu cầu HTTPS (GitHub Pages Production đáp ứng sẵn HTTPS).

---

## 6. Danh Sách File Thay Đổi Trên `feat/pray-2027-v2` (So với `main` `8ead182`)

- **Backend:** `backend-gas/Code.gs`, `backend-gas/MigrationAndFixtures.gs` *(Mới)*
- **Frontend Services & Utils:** `frontend/package.json`, `frontend/public/sw.js`, `frontend/src/App.jsx`, `frontend/src/index.css`, `frontend/src/services/api.js`, `frontend/src/services/localStoreBackend.js`, `frontend/src/services/mutationQueue.js` *(Mới)*, `frontend/src/services/viewCache.js` *(Mới)*, `frontend/src/utils/text.js`, `frontend/src/utils/unreadBadges.js`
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
> Release Candidate V2.0 đã hoàn tất toàn bộ yêu cầu đóng băng tính năng, đơn giản hóa tài khoản/mật khẩu tối thiểu 6 ký tự, giữ nguyên Điểm danh, bảo toàn tài khoản/dữ liệu cũ, thiết kế lại tương phản sáng/tối và tăng tốc chuyển tab bằng SWR cache + GAS `@14` response cache, đạt 100% unit/sandbox tests và kiểm chứng thành công trên môi trường STAGING GAS `@14`. Sẵn sàng phát hành Production ngay khi Chủ dự án phê duyệt.
