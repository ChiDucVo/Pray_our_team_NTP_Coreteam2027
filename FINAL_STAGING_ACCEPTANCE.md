# Báo Cáo Nghiệm Thu Cuối Cùng (Staging & Optimistic UX Queue) — Pray For Our Team 2027 V2

- **Nhánh Git triển khai Staging:** `feat/pray-2027-v2` (so với Production `main` tại `8ead182`)
- **Backend Staging đang chạy:** Google Apps Script TEST **`@11`** (`TEST v2 @11 async mutation reconciliation`) + Google Sheets TEST (`PrayForOurTeam_TEST_DB`, `10.000+` bài đăng giả lập)
- **Frontend Local Dev / LAN:** Vite `6.4.6` (`http://localhost:5173/` & `http://10.241.9.236:5173/`, cấu hình qua `frontend/.env.development.local` *gitignored*)
- **Múi giờ / Ngôn ngữ chuẩn:** `Asia/Ho_Chi_Minh` / `vi_VN`
- **Bảo vệ Production:** **Tuyệt đối 100%** — chưa merge `main`, chưa push `main`, chưa sửa `.github/workflows/deploy-pages.yml`, chưa động tới Apps Script Production hay Google Sheets Production.
- **Bảo mật tài liệu:** Tuyệt đối **không** lưu mật khẩu TEST, session token hoặc dữ liệu thật trong báo cáo này hoặc trong Git.

---

## 1. Tài Nguyên Môi Trường TEST / STAGING Đã Tạo & Xác Minh

| Tài nguyên | Tên / Phiên bản | ID / Vị trí thực tế | Trạng thái bảo vệ |
| :--- | :--- | :--- | :--- |
| **Google Drive Root TEST** | `Pray For Our Team - V2 STAGING` | `10gaFv8qy8dRehkwAO5H56S2Y1RsWFek_` | Riêng tư trên Google Drive Staging |
| **Drive Subfolders** | `Migration Backups TEST` / `Test Reports` / `UI Screenshots` | `1ZFQnTstvQaUMsMtw58uTWOuBAjVl7Fug` / `1rTGQSYgMEws9e212o8102izUFoHWTbDa` / `1IzrMxIDZmVZsH-7tSoCMHzS_n90E4SsW` | Tách biệt hoàn toàn Production |
| **Google Sheets TEST** | `PrayForOurTeam_TEST_DB` | `1OLAOcynRcRWOd62EmAXsxSe1MRceO-1_siuCPA8Qh0w` | 100% dữ liệu giả lập (`10.000+` bài) |
| **Google Sheets V1 Mock** | `PrayForOurTeam_V1_MOCK_DB` | `1oGK7Q5KOGx2Ank6W58n_9IvlgpM-FF3tXfX9vgwnrfo` | Trong `Migration Backups TEST` |
| **Apps Script TEST** | `PrayForOurTeam_TEST_Backend` (`Pray_test_gas/`, `IS_TEST_ENVIRONMENT=true`) | Script ID `1KytnWd_QACvs6OVb37OtkuvWsdTfMioqqsEAU2R5IgQF4sgT_nLKdiQb` | Tách biệt `backend-gas/.clasp.json` Production |
| **Web App Deployment TEST** | Version **`@11`** (`Execute as: Me`, `Access: Anyone`) | Deployment `AKfycbwWnaVMf2F6tdMymsTpjcQJdZ9B8gV-lnCcKzZy_lpXdCJuS4sYpxCl0JD7sOGi8YhVog` | Chỉ `.env.development.local` trỏ tới |
| **Bundle Production `dist/`** | Kiểm tra tự động sau build cuối cùng | `dist/assets/index-CK5SJ3k2.js` (`515.79 kB`) | **`0` TEST ID/URL rò rỉ**, khóa `?api=` trên Production |

---

## 2. Kiến Trúc Asynchronous Mutation Queue & Optimistic UI Hoàn Chỉnh

Nhằm giải quyết triệt để lỗi UX cũ (ô bình luận phải chờ GAS 5–6s mới xóa và mở khóa, form khích lệ riêng bị kẹt `"Đang gửi..."` 2–3s+, danh sách bị spinner che bài mới đăng), hệ thống đã được nâng cấp với kiến trúc hàng đợi bất đồng bộ tại `frontend/src/services/mutationQueue.js` và đối chiếu idempotent phía `backend-gas/Code.gs` (`@11`):

1. **Hàng đợi bất đồng bộ có giới hạn & tách làn (`createMutationQueueManager`):**
   - Trạng thái từng tác vụ độc lập: `queued` → `pending` → `retrying` → `sent` / `failed`.
   - Giới hạn song song toàn cục `maxConcurrent = 2`, tuần tự FIFO theo làn bài đăng (`post:<postId>`) để không gây tranh chấp `ScriptLock` vô hạn lên Google Apps Script.
   - **Cô lập lỗi theo làn & theo item:** Một bình luận/khích lệ lỗi xác thực hoặc rớt mạng chỉ chuyển đúng item đó sang `failed` (`Chưa gửi được`), **không** khóa composer chính và **không** chặn các bình luận/tương tác độc lập khác tiếp tục đồng bộ.
2. **Quản lý ID tạm & Phụ thuộc chuỗi (`tempId` / `dependsOnMutationId`):**
   - Mọi bình luận, reply, khích lệ riêng, cập nhật hành trình, bài viết mới đều tạo `tempId` (`opt_*`) và `clientMutationId` duy nhất ngay lập tức (`<1 ms`).
   - Nếu reply nhắm vào bình luận cha đang chờ server, `prepareDispatchPayload` chờ cha có ID chính thức (`cmt_*`) rồi tự thay thế `parentCommentId` trước khi gọi GAS (`resolvedParentCommentId`).
   - Kết hợp `mergeServerPost` (union merge theo `comment.id`) để các phản hồi `comments.slice(-3)` từ feed/delta hoặc response về sai thứ tự không bao giờ làm mất bình luận vừa gửi.
3. **Phục hồi lỗi tại chỗ & Idempotency (`MutationLedger` + `syncDelta` reconciliation):**
   - Mỗi item `failed` giữ nguyên nội dung cục bộ với 4 thao tác: **`Thử lại`** (tái sử dụng nguyên `clientMutationId` cũ để chống trùng trên GAS `MutationLedger`), **`Sửa`** (chỉnh sửa ngay trong bong bóng lỗi không chạm tới nháp đang gõ ở composer chính, cấp `clientMutationId` mới khi gửi lại), **`Sao chép`**, và **`Hủy`**.
   - Nếu client rớt mạng sau khi GAS đã lưu thành công, lần `syncDelta` tiếp theo gửi `pendingClientMutations` để `resolvePendingClientMutations_` đối chiếu `CacheService` / `MutationLedger` và tự hợp nhất kết quả (`reconciledMutations`) về `sent`.
4. **Cách ly phiên & bảo mật bộ nhớ:**
   - Hàng đợi chạy hoàn toàn trong RAM (`ownerUserId`, `sessionGen`), tuyệt đối **không** ghi lời khích lệ riêng, nội dung nhạy cảm hay session token vào `localStorage`.
   - Khi đăng xuất hoặc chuyển tài khoản: cảnh báo nếu `hasUnsynced` còn tác vụ chờ/lỗi và gọi `clearSession(...)` xóa sạch mọi item/projection cũ.
   - Optimistic UI cho `privateEncouragements` chỉ chiếu cục bộ khi `item.ownerUserId === currentUserId`, tuyệt đối không hiển thị sang người dùng khác.
5. **Tối ưu Re-render React:** `PostCard.jsx` bọc `React.memo`, tách ổn định `postHandlers` khỏi map state thay đổi theo từng tick queue trong `App.jsx`, chỉ cập nhật đúng card hoặc bản ghi thay đổi; giữ focus `commentInputRef` khi gửi liên tiếp.

---

## 3. Benchmark UX Trước / Sau & Hiệu Năng Thực Tế Trên GAS TEST `@11`

> **Minh bạch phương pháp đo:** Mục *"Trước"* là hiện tượng đo thực tế trước nâng cấp; mục *"Sau (Pure JS UI/Queue)"* đo trực tiếp thời gian enqueue + projection trong `ux_queue_live_verify.mjs`; mục *"Sau (Browser E2E)"* bao gồm cả độ trễ cầu nối IPC của `webview_browser` Playwright (~`310–390 ms`/click); mục *"Lưu GAS TEST @11"* đo vòng đời thực tế từ lúc enqueue tới khi Google Sheets TEST (`10.000+` bài) ghi nhận xong. Không tuyên bố GAS xử lý trong 0ms.

| Thao tác tương tác | Trước nâng cấp (chờ GAS) | Sau nâng cấp — Pure JS UI & Projection | Sau nâng cấp — Trình duyệt thực tế *(gồm IPC bridge)* | Thời gian lưu thật lên GAS TEST `@11` & Đồng bộ |
| :--- | :--- | :--- | :--- | :--- |
| **Gửi bình luận liên tiếp (xóa ô nhập & mở khóa)** | `~5.000–6.000 ms`/bình luận (nút & ô nhập bị khóa) | **`0,10 – 21,45 ms`** (`p50: 0,20 ms`, `5` bình luận liên tiếp) | Click `324–389 ms` · Xóa ô nhập `336–409 ms` · Hiển thị `436–801 ms` (gõ/gửi tiếp ngay) | Bình luận đầu: `6.680,5 ms`; đủ `6` bình luận (`5` gốc + `1` reply): `25.555 ms` (trình duyệt) / `42.840 ms` (full batch) |
| **Gửi reply vào bình luận đang pending** | Phải đợi bình luận cha lưu xong | **`0,091 ms`** | `replyClickReturnMs: 347 ms` · Hiển thị `629 ms` | Lưu xong với `resolvedParentCommentId` hợp lệ |
| **Gửi lời khích lệ riêng (đóng/xóa form & gửi tiếp)** | `~2.000–3.000 ms+` kẹt `"Đang gửi..."` | **`0,08 – 0,11 ms`** (`p50: 0,08 ms`, `2` khích lệ liên tiếp) | Đóng form `375–551 ms` · Hiển thị `810–1.018 ms` · Mở lại form trống ngay | Lưu hoàn tất `2` khích lệ liên tiếp: `15.099 ms` (trình duyệt); chỉ hiện toast xác nhận **sau khi** backend ghi xong |
| **Thả / đổi cảm xúc (gộp rapid clicks) & Hiệp ý** | Đợi RPC cho từng click | Reaction **`0,135 ms`** · Hiệp ý **`0,113 ms`** | Phản hồi ngay + giữ trong lúc chuyển tab (`⏳ Đang đồng bộ`) | Gộp thao tác reaction trùng chưa chạy (`rev +1` thay vì `+2`); toàn batch `10` thao tác nền thoát sạch trong `69.676,89 ms` |
| **Đăng bài mới từ `Chia sẻ` → `Cầu nguyện`** | Bị spinner che nếu feed đang tải | Hiển thị ngay từ queue | Hiển thị tức thì trên dòng trạng thái `"Đang tải thêm..."` (`spinnerCount: 0`) | Lưu nền + gán `postId` thật |
| **Đồng bộ sang thiết bị/tài khoản khác** | Cần đồng bộ chéo sau khi hoàn tất | `—` | `~6–10 giây` không F5 (qua `syncDelta` polling) | `crossUserSyncDeltaMs = 5.625,68 ms`, nhận đủ `6` bình luận + `0` khích lệ riêng |

---

## 4. Audit Toàn Bộ 18 Thao Tác Tương Tác Trên Website V2

| # | Thao tác | Cơ chế phản hồi UI & Hàng đợi | Trạng thái kiểm chứng |
| :--- | :--- | :--- | :--- |
| 1 | Bình luận cấp 1 (`addComment`) | Xóa ô nhập + giữ focus `<10 ms`, projection tức thì, badge riêng từng bong bóng | **Đạt** (Unit + Live GAS `@11` + Browser) |
| 2 | Trả lời bình luận (`addComment` + `parentCommentId`) | Hiện ngay dưới bình luận cha, chờ `idMap` nếu cha còn `tempId` | **Đạt** (Unit + Live GAS `@11` + Browser) |
| 3 | Chỉnh sửa bình luận (`editComment`) | Đóng ô sửa tức thì, cập nhật nội dung & badge trên chính bình luận | **Đạt** (Code audit + Queue projection) |
| 4 | Xóa bình luận (`deleteComment`) | Ẩn ngay cục bộ, khôi phục & báo lỗi nếu GAS từ chối | **Đạt** (Code audit + Queue projection) |
| 5 | Gửi khích lệ riêng (`sendEncouragement`) | Xóa & đóng form tức thì, chỉ hiện ở khu vực riêng của **chính người gửi**, toast xác nhận sau ACK | **Đạt** (Unit + Live GAS `@11` + Browser) |
| 6 | Thả tim (`setReaction` `❤️`) | Đổi trạng thái/bộ đếm tức thì + gộp queue | **Đạt** (Browser + Queue) |
| 7 | Thả emoji (6 biểu tượng V2) | Cập nhật reaction counts tức thì | **Đạt** (Live GAS `@11` + Browser) |
| 8 | Đổi hoặc gỡ emoji | Giảm count icon cũ / tăng count icon mới ngay, gộp rapid changes | **Đạt** (Unit `adjustReactionCounts` + Browser `❤️ → 🙏`) |
| 9 | Hiệp ý cầu nguyện (`togglePrayer`) | Bật/tắt & tăng/giảm `prayerCount` ngay, coalesced desired-state | **Đạt** (Live GAS `@11` + Browser) |
| 10 | Cùng cảm tạ (`toggleThanksgivingParticipation`) | Bật/tắt & tăng/giảm `thanksCount` ngay, coalesced desired-state | **Đạt** (Code audit + Queue projection) |
| 11 | Lưu / bỏ lưu bài (`toggleBookmark`) | Cập nhật nút `Đã lưu` tức thì + gộp desired-state | **Đạt** (Browser + Code audit) |
| 12 | Gửi nan đề (`savePost` `prayer`) | Reset form & chuyển về feed ngay; hiển thị `opt_*` kể cả khi feed đang tải nền | **Đạt** (Browser Pass 2 `Instant Render QA`) |
| 13 | Gửi lời cảm tạ (`savePost` `thanksgiving`) | Reset form & chuyển tab Hành trình ngay với projection `opt_*` | **Đạt** (Code audit + Queue projection) |
| 14 | Chỉnh sửa bài đăng (`savePost` edit) | Đóng trình sửa & cập nhật card ngay kèm badge trạng thái | **Đạt** (Queue `post_update` projection) |
| 15 | Cập nhật hành trình (`addPrayerUpdate`) | Xóa ô nhập ngay, thêm mục timeline kèm sync chip & Thử lại/Hủy nếu lỗi | **Đạt** (`PostDetailModal.jsx` + `Code.gs` `createdUpdateId`) |
| 16 | Đánh dấu nhậm lời / đổi trạng thái (`changePrayerStatus`) | Đóng modal lựa chọn ngay, giữ nguyên lịch sử/cảm xúc/lượt cầu nguyện, tạo link cảm tạ nếu chọn | **Đạt** (`PostDetailModal.jsx` + `Code.gs` `linkedThanksgivingPost`) |
| 17 | Điểm danh thủ công (`manualCheckIn`) | Phản hồi thẻ & tổng người điểm danh tức thì (`resolveCheckInsWithQueue`), **0 self-notification** | **Đạt** (Unit + `HomeView`/`CheckInView` + `App.jsx`) |
| 18 | Đánh dấu thông báo đã đọc (`markNotificationsRead`) | Cập nhật badge & trạng thái đọc tức thì, chạy nền | **Đạt** (`App.jsx` non-blocking desire-state queue) |
| *—* | *Thao tác quản trị nhạy cảm & bảo mật* | Đổi mật khẩu, tạo/sửa/xóa user, Lời Chúa, xóa bài Admin **giữ xác nhận đồng bộ backend** trước khi cam kết | **Đạt** (Không dùng optimistic mù quáng) |

---

## 5. Tổng Hợp Kết Quả Kiểm Thử Sau Chỉnh Sửa Cuối Cùng

### A. Automated Tests & Production Build *(chạy sau chỉnh sửa cuối tại `PostCard.jsx`)*
- `npm run test:core` (`frontend/tests/core.test.mjs`): **`5 / 5 PASS`**
- `npm run test:queue` (`frontend/tests/mutation_queue.test.mjs`): **`4 / 4 PASS`** (tuần tự `10` bình luận không khóa UI + `mergeServerPost`, cô lập lỗi & chặn reply phụ thuộc + retry cùng `clientMutationId` / sửa đổi `clientMutationId`, đồng bộ `syncDelta` `reconciledMutations` khi mất kết nối thầm lặng, cô lập logout & bảo mật khích lệ riêng không rò chéo user & gộp reaction)
- `npm run test:v2` (`frontend/tests/v2_suite.test.mjs`): **`5 / 5 PASS`** (migration V1 → V2 giữ nguyên archive, phân quyền & ẩn danh tuyệt đối kể cả Admin/Search/CSV, vòng đời/tâm tình VIE1925/0 self-notification, concurrency 10 người / 20 phiên)
- `npm run build` (`vite v6.4.6`): **`✓ built in 3.12s`** (`dist/index.html` `1.25 kB`, `dist/assets/index-BrwT2Kts.css` `46.35 kB`, `dist/assets/index-CK5SJ3k2.js` `515.79 kB`), **`0` chuỗi TEST ID/URL rò rỉ trong `dist/`**.

### B. Live GAS TEST `@11` E2E & UI Browser QA *(0 console errors, 0 page errors)*
- **Live Queue Verification (`ux_queue_live_verify.mjs` trên kho `10.000+` bài):**
  - `pureJsUiFeedbackMs.allUnder100ms`: **`true`** (`0,08 ms – 21,45 ms`).
  - `10` thao tác hỗn hợp cùng lúc trên 1 bài (`5` bình luận + `1` reply phụ thuộc + `2` khích lệ riêng + `togglePrayer` + `2` reaction gộp thành `1`): `commentsCreatedOnGas: 6`, `encouragementsCreatedOnGas: 2`, `duplicatesDetected: 0`, `dependentReplyParentMapped: true`, `optimisticEncHiddenCrossUser: true`, `gasEncHiddenCrossUser: true`, `selfNotificationsCreated: 0`.
  - Xác nhận cross-user qua `syncDelta` + `getPosts` (`testmember2`) thấy đủ `6` bình luận, `1` hiệp ý, reaction `🙏`, **0 khích lệ riêng tư**.
  - Bài test tạm (`ltr_5d768de6-a4d`) đã được dọn sạch qua `adminDeletePost`.
- **Browser QA Pass 1 & 2 (`1280x800` Desktop & `375x812` Mobile):**
  - `5` bình luận liên tiếp + `1` reply + `2` khích lệ riêng liên tiếp + reaction swap `❤️ → 🙏` + `Bookmark` + `Hiệp ý` + chuyển tab liên tục trong khi header hiển thị `⏳ Đang đồng bộ`: tất cả đồng bộ sạch, `0` trùng lặp.
  - Kịch bản thất bại thật từ GAS (`1.505` ký tự `x` vượt giới hạn `1.500` ký tự): giữ nguyên `"Untouched new comment draft"` trong composer chính, hiện `⚠️ 1 mục chưa đồng bộ`, `Chưa gửi được` kèm `Thử lại` / `Sửa` / `Sao chép` / `Hủy`; sửa tại chỗ thành `"Recovered short comment"` → gửi lại thành công.
  - Kiểm tra Mobile `375x812`: khung bình luận vừa khít `fitsWithin375 = true`, không tràn ngang.
- **Browser QA Pass 3 (kiểm tra hậu sửa CSS `[overflow-wrap:anywhere]`):**
  - Thử lại chuỗi `'x'.repeat(1505)` trên `Nan đề #251 (2025)` → bong bóng `Chưa gửi được` tự xuống dòng gọn trong khung (`12` dòng trong ảnh xác minh, `pFitsInsideArticle: true`, `bodyFitsViewport: true`), bấm `Hủy` xóa sạch khỏi hàng đợi, để lại DB nguyên vẹn (`Tổng: 5991 bài`), **`0` lỗi console/page**.

### C. Migration, Bảo Mật, Quy Mô 10k Bài & Chịu Tải 10 Người / 20 Phiên *(tổng hợp từ `STAGING_QA_REPORT_V2.md`)*
- Migration trên DB trống (`17` bảng chính + `2` bảng archive `ChatMessages`/`Memes`) & DB V1 giả lập: idempotent (`0` bản ghi trùng khi chạy lại), giữ nguyên ẩn danh & lịch sử chat archive.
- Bảo mật & Ẩn danh: chặn `9/9` endpoint unauthenticated, chặn `5/5` hành động Admin từ tài khoản Member, tắt hoàn toàn `observerAuthor`, CSV an toàn thoát công thức, khóa `?api=` trên build Production. *(Ghi chú giới hạn kỹ thuật: chủ tài khoản sở hữu Google Sheet gốc vẫn có thể xem cột nội bộ khi mở file Sheet trực tiếp).*
- Quy mô & Chịu tải trên GAS TEST + Sheets TEST (`10.000+` bài): `bootstrap` p50 `~7.399 ms` (`26,58 KB`), `syncDelta` idle p50 `~1.909 ms` (`0,27–0,28 KB`); `10` thành viên / `20` phiên đồng thời với client retry `api.js` đạt **`10/10` (`0%` err cuối cùng, `0` mất/trùng dữ liệu)** ở cả `login`, `manualCheckIn`, `savePost`, `togglePrayer`, `setReaction`, `addComment` và **`20/20` OK** trên `syncDelta`.

---

## 6. Giới Hạn Hạ Tầng Đã Ghi Nhận Minh Bạch

1. **Tốc độ phản hồi UI vs Thời gian ghi Google Sheets (`10.000+` dòng):** Giao diện web phản hồi dưới `<100 ms` nhờ Optimistic UI & Mutation Queue; còn hạ tầng Google Apps Script miễn phí vẫn cần `~2–8 giây` cho mỗi request đọc/ghi qua HTTPS (khi dồn `10` ghi nối tiếp trên cùng 1 bài, lô nền mất `~69,7 giây` để xả xong hoàn toàn).
2. **Hạn chế sandbox kiểm thử trình duyệt ngoại tuyến:** Worker trình duyệt `webview_browser` không hỗ trợ `page.context().setOffline()` hoặc `page.evaluate()`, nên kịch bản mất kết nối giữa chừng được kiểm chứng bằng unit/sandbox suite (`mutation_queue.test.mjs`: `TIMEOUT` + `syncDelta` `reconciledMutations`), còn luồng fail/retry/edit/copy/cancel trên trình duyệt thật được kiểm chứng bằng lỗi từ chối thực tế từ GAS `@11` (`VALIDATION_ERROR` 1.505 ký tự).
3. **PWA Install Prompt trên điện thoại qua LAN:** Mở đầy đủ qua HTTP LAN (`http://10.241.9.236:5173/`), riêng cài đặt PWA Service Worker trên điện thoại yêu cầu HTTPS (cần Quick Tunnel HTTPS như `cloudflared` nếu muốn test cài app ra màn hình chính trên điện thoại).

---

## 7. Danh Sách File Thay Đổi Trên `feat/pray-2027-v2` (So với `main` `8ead182`)

- **Backend GAS (Production-ready, giữ sạch không chứa hook test):**
  - `backend-gas/Code.gs`, `backend-gas/MigrationAndFixtures.gs` *(Mới)*
- **Frontend Core, Services & Queue:**
  - `frontend/package.json`, `frontend/public/sw.js`, `frontend/src/App.jsx`, `frontend/src/index.css`
  - `frontend/src/services/api.js`, `frontend/src/services/localStoreBackend.js`, `frontend/src/services/mutationQueue.js` *(Mới)*
  - `frontend/src/utils/text.js`, `frontend/src/utils/unreadBadges.js`
- **Frontend Components:**
  - `ComposeView.jsx`, `GlobalSearchModal.jsx`, `JourneyView.jsx`, `PostCard.jsx`, `PostDetailModal.jsx`, `PrayerFeedView.jsx`, `CheckInView.jsx`, `HomeView.jsx`, `LoginScreen.jsx`, `NotificationDrawer.jsx`, `ProfileAndAdminView.jsx`
  - *(Đã xóa các component Chat tổng cũ: `ComposeLetterView.jsx`, `GroupChatView.jsx`, `LetterCard.jsx`, `MailboxView.jsx`, `imageCompress.js`)*
- **Tests & Báo cáo:**
  - `frontend/tests/core.test.mjs`, `frontend/tests/gasTestSandbox.mjs` *(Mới)*, `frontend/tests/mutation_queue.test.mjs` *(Mới)*, `frontend/tests/v2_suite.test.mjs` *(Mới)*
  - `TEST_ENVIRONMENT_SETUP.md` *(Mới)*, `STAGING_QA_REPORT_V2.md` *(Mới)*, `FINAL_STAGING_ACCEPTANCE.md` *(Mới)*

---

## 8. Trải Nghiệm Demo V2 & Quy Trình Lên Production (Chờ Phê Duyệt)

1. **Link trải nghiệm Staging V2 (đang chạy kết nối GAS TEST `@11`):**
   - **Trên máy tính:** `http://localhost:5173/`
   - **Trên điện thoại (cùng Wi-Fi):** `http://10.241.9.236:5173/`
   - **Gợi ý test nhanh cảm giác mượt mới:** Mở một nan đề, gõ **5 bình luận liên tiếp thật nhanh** rồi mở form **Khích lệ riêng** gửi **2 tin liên tiếp** — ô nhập xóa ngay tức thì để gõ tiếp không chờ GAS, trong khi đồng bộ vẫn tự hoàn tất ở nền (`⏳ Đang đồng bộ`). *(Tài khoản Admin & Member TEST được cung cấp riêng trong tin nhắn chat, không lưu vào Git hay Drive).*
2. **Triển khai Production chính thức (CHỈ làm khi bạn phê duyệt riêng):**
   - Sao lưu Google Sheet Production (`PrayForOurTeam_Database`) trước khi thao tác.
   - Từ `backend-gas/.clasp.json` Production: push `Code.gs`, `MigrationAndFixtures.gs`, `appsscript.json`, chạy `runMigrationDryRun()` → `runMigrationExecute()`, cập nhật Web App Deployment Production.
   - Merge `feat/pray-2027-v2` → `main` và push `main` để GitHub Actions deploy Production với `VITE_GAS_API_URL` chính thức.
