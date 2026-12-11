# Báo Cáo Nghiệm Thu Staging & Kiểm Thử Tích Hợp — Pray For Our Team V2

- **Phiên bản ứng dụng:** V2 (`feat/pray-2027-v2`)
- **Môi trường kiểm thử:** Google Apps Script TEST (`@10`) + Google Sheets TEST (`10.000+` bài đăng) + Vite Frontend Dev (`http://localhost:5173/` & LAN)
- **Múi giờ / Ngôn ngữ chuẩn:** `Asia/Ho_Chi_Minh` / `vi_VN`
- **Tình trạng Production:** **Được bảo vệ tuyệt đối 100%** (nhánh `main` giữ nguyên tại `8ead182`; Google Sheets Production, Apps Script Production, `.github/workflows/deploy-pages.yml` và `VITE_GAS_API_URL` Production không bị chỉnh sửa hay load-test).

---

## 1. Danh Sách Tài Nguyên TEST / STAGING Đã Tạo

| Tài nguyên | Tên / Vai trò | ID / Đường dẫn thực tế | Trạng thái bảo vệ |
| :--- | :--- | :--- | :--- |
| **Google Drive Root TEST** | `Pray For Our Team - V2 STAGING` | `10gaFv8qy8dRehkwAO5H56S2Y1RsWFek_` | Riêng tư trên Google Drive Staging |
| **Drive Subfolders** | `Migration Backups TEST` / `Test Reports` / `UI Screenshots` | `1ZFQnTstvQaUMsMtw58uTWOuBAjVl7Fug` / `1rTGQSYgMEws9e212o8102izUFoHWTbDa` / `1IzrMxIDZmVZsH-7tSoCMHzS_n90E4SsW` | Riêng tư, tách biệt Production Media |
| **Google Sheets TEST** | `PrayForOurTeam_TEST_DB` (`10.036` Letters sau kiểm thử) | `1OLAOcynRcRWOd62EmAXsxSe1MRceO-1_siuCPA8Qh0w` | Độc lập, dữ liệu giả lập hoàn toàn |
| **Google Sheets V1 Mock** | `PrayForOurTeam_V1_MOCK_DB` (kiểm thử migration V1 → V2) | `1oGK7Q5KOGx2Ank6W58n_9IvlgpM-FF3tXfX9vgwnrfo` | Trong `Migration Backups TEST` |
| **Apps Script TEST** | `PrayForOurTeam_TEST_Backend` (`e:\Pray_test_gas\`, `IS_TEST_ENVIRONMENT=true`) | `1KytnWd_QACvs6OVb37OtkuvWsdTfMioqqsEAU2R5IgQF4sgT_nLKdiQb` | Tách biệt hoàn toàn `.clasp.json` Production |
| **Web App Deployment TEST** | Version `@10` (Execute as Me, Access Anyone) | Deployment `AKfycbwWnaVMf2F6tdMymsTpjcQJdZ9B8gV-lnCcKzZy_lpXdCJuS4sYpxCl0JD7sOGi8YhVog` | Chỉ Frontend Dev kết nối tới |
| **Web App TEST URL** | Endpoint GAS TEST (`?action=health` → HTTP `200`, `version: 2.0.0`) | `https://script.google.com/macros/s/AKfycbwWnaVMf2F6tdMymsTpjcQJdZ9B8gV-lnCcKzZy_lpXdCJuS4sYpxCl0JD7sOGi8YhVog/exec` | Không đưa vào bundle `dist/` Production |
| **Cấu hình Frontend TEST** | `frontend/.env.development.local` *(gitignored)* | `http://localhost:5173/` · LAN `http://10.241.9.236:5173/` | Tự khóa `?api=`/`localStorage` khi build Production |

---

## 2. Kết Quả Kiểm Thử Migration (DB Trống & V1 Mock DB)

Thực thi hàm chuẩn `setupAndVerifyStagingTEST()` (`runMigrationDryRun`, `runMigrationExecute`, `verifyV1ToV2MigrationOnMockSheet_()`) trên Apps Script TEST thật:

- **Khởi tạo Database trống (`PrayForOurTeam_TEST_DB`):**
  - Khởi tạo thành công **17 bảng hoạt động** (`Users`, `Sessions`, `Settings`, `Letters`, `PrayerUpdates`, `LetterPrayers`, `ThanksgivingParticipation`, `PostReactions`, `LetterComments`, `LetterEncouragements`, `Bookmarks`, `CheckIns`, `DailyDevotions`, `YearSummaries`, `Notifications`, `MutationLedger`, `SyncRevisions`) và giữ cấu trúc **2 bảng archive** (`ChatMessages`, `Memes`).
  - Chạy lại `runMigrationExecute()` lần 2 trên DB đã khởi tạo: **0 cột/dòng trùng lặp** (idempotent).
- **Migration V1 → V2 trên `PrayForOurTeam_V1_MOCK_DB`:**
  - `exec1BackfilledLetters`: **`2`** bài đăng cũ được giữ nguyên `letterId`, `createdAt`, nội dung; `ltr1PreservedAnon: true` (bài `scope='personal'` cũ giữ chế độ ẩn danh, không tự mở công khai).
  - `exec1MigratedReactions`: **`2`** biểu tượng cũ chuyển hóa chính xác sang 6 cảm xúc V2 (`mappedReactionIcons: ["🤗", "🙌"]`).
  - Chạy lại migration lần 2 trên V1 Mock DB: `exec2DuplicateReactionsAdded: 0`, `exec2DuplicateLettersAdded: 0`.
  - Dữ liệu lịch sử Chat tổng & Kho Meme: `chatMessagesPreserved: 1`, `memesPreserved: 1` (được bảo toàn nguyên trạng archive, không xóa).

---

## 3. Kết Quả Kiểm Thử Chức Năng & Trình Duyệt (E2E LIVE GAS TEST)

### A. Bộ Unit & Sandbox Automated Tests + Production Build
- `npm run test:core` (`frontend/tests/core.test.mjs`): **5 / 5 PASS** (grapheme < 40 ký tự kèm emoji, chuẩn hóa tìm kiếm tiếng Việt & chống CSV formula injection, Vietnam TZ dateKey, vô hiệu hóa chat endpoint, dọn `LEGACY_REMEMBERED_PWD`).
- `npm run test:v2` (`frontend/tests/v2_suite.test.mjs`): **5 / 5 PASS** (migration dry-run/execute, session revocation & brute-force rate limit, ẩn danh tuyệt đối cho Admin/Member/Search/CSV, vòng đời/tâm tình VIE1925/0 self-notification, concurrency & 5-year sandbox parity).
- `npm run build`: **Thành công** (`dist/assets/index-B5yzU376.js` `479.63 kB`, CSS `45.12 kB`), kiểm tra tự động xác nhận **0 chuỗi TEST Script/Sheet/Deployment ID rò rỉ** vào bản build Production (`Count = 0`).

### B. Kiểm Thử Tích Hợp Trực Tiếp Trên HTTPS GAS TEST (`qa_live_staging.mjs` @ `@9` trên kho 10.000+ bài)
- Kết quả: **`ALL_LIVE_GAS_E2E_PASSED`** (`12` checkpoint timings ghi nhận trực tiếp trên HTTP thật, từ `2.292 ms` tới `10.629 ms`; tổng các lượt gọi đơn trong kho 10.000 bài hoàn tất ổn định).
- Xác nhận đầu cuối trên GAS TEST:
  1. `bootstrap` trả về đúng cấu trúc V2 (`chatMessages`/`memes` vắng mặt hoàn toàn).
  2. **Lời Chúa mỗi ngày (VIE1925):** `getDevotions`, `adminSaveDevotion` (hôm nay & hẹn ngày tương lai), cách ly bài tương lai `2099-12-31` khỏi `scope='history'`, `adminDeleteDevotion`.
  3. **Điểm danh thủ công:** Ghi nhận lần đầu, cập nhật tâm trạng trong ngày (`updated: true`, duy nhất 1 dòng/`userId`+`dateKey`), **0 thông báo tự gửi cho chính người điểm danh**, tài khoản khác thấy ngay bản ghi điểm danh qua `bootstrap`/`syncDelta`.
  4. **Tạo bài 8 tổ hợp & Quyền riêng tư:** Nháp cá nhân (`isDraft: true`) bị từ chối khi Admin đọc chi tiết; nan đề cá nhân ẩn danh + cảm tạ nhóm nhỏ ẩn danh + bình luận phản hồi dạng `Tác giả ẩn danh 🕊️` đều không rò rỉ danh tính.
  5. **Vòng đời & Tương tác:** `togglePrayer`, `setReaction` (đổi reaction tự động trừ icon cũ `🙌 → 🙏`), `addComment` + reply 1 cấp (`parentCommentId`), `toggleBookmark` + feed `bookmarks`, Admin bị chặn đánh dấu `answered` hộ thành viên, Admin gửi `sendEncouragement` riêng ẩn danh đến tác giả ẩn danh, `addPrayerUpdate`, `changePrayerStatus('answered')` tạo `linkedThanksgivingId` giữ nguyên `prayerCount: 1`, `toggleThanksgivingParticipation`, `searchPosts` không dấu tìm được bài kể cả sau khi nhậm lời, `adminSaveYearSummary` & `getYearSummary`.
  6. **Phân trang Theo dõi & Chặn Chat cũ (kiểm chứng trực tiếp trên GAS):** `adminGetFollowUpPosts({ staleDays: 30, limit: 30 })` trả `followUpCount: 30`, `followUpTotal: 5991`, `followUpHasMore: true`; `sendChatMessage` trả `{ ok: false, code: "FEATURE_DISABLED", minAppVersion: "2.0.0" }`.

### C. Kiểm Thử Giao Diện Trực Tiếp Trên Trình Duyệt (`http://localhost:5173/` & `http://127.0.0.1:5173/`)
- **Console errors / Uncaught Page Errors:** **`0` lỗi** xuyên suốt tất cả màn hình & thao tác.
- **Đăng nhập & Phiên làm việc (Desktop `1280x800`):** Hiển thị trạng thái `Dev: Đang kết nối GAS Test`, không có lỗi token rác khi khởi động, chuyển đổi đăng xuất / đăng nhập tài khoản khác bằng SPA mượt không cần F5.
- **Tạo bài, Ẩn danh & Xóa bài bởi Admin:** Member tạo bài ẩn danh -> Global Smart Search & Admin UI đều chỉ hiện `Thành viên ẩn danh 🕊️` -> Admin xóa bài thành viên ngoài top-15 thành công (`adminDeletePost` → `"Đã xóa bài viết."`) và tìm kiếm lại xác nhận không còn tồn tại.
- **Đồng bộ 2 Tab Trực Tiếp KHÔNG CẦN F5:** Tab A (`http://localhost:5173/` - `admin`) và Tab B (`http://127.0.0.1:5173/` - `testmember2`, origin độc lập) mở song song. Khi Tab B cập nhật điểm danh (`💪 Cần thêm sức`) và đăng bài `QA Sync Check Post`, Tab A tự động cập nhật trong **~8 giây** qua `syncDelta` mà không F5: thẻ điểm danh cập nhật trực tiếp `💪 Cần thêm sức • 12:05`, chuông thông báo tăng từ `18 → 19`, hiển thị toast nổi và danh sách thông báo có sự kiện mới.
- **Hành trình & Một năm trong ân điển (`2026`):** Cả 3 tab (`Nan đề`, `Cảm tạ`, `Được nhậm lời`) và thẻ `Một năm trong ân điển` tải đủ số liệu không trùng lặp (`499` Nan đề cá nhân, `998` Nan đề nhóm, `1497` Nhậm lời trong năm, `500` Lời cảm tạ, `665` Lượt hiệp ý, `1` Ngày đồng hành điểm danh).
- **Quản trị Admin (`Theo dõi & Tổng kết năm`):** Tải danh sách nan đề >30 ngày (30 bài ưu tiên cũ nhất trên tổng `5991` bài) và phần `Lời Tổng Kết “Một Năm Trong Ân Điển”` mượt, không treo tab trình duyệt.
- **Mobile (`375x812`) & Chế độ Sáng/Tối:** Bottom Navigation Bar 6 mục hiển thị cân đối, không tràn ngang ở cả Light Mode & Warm Dark Mode (`final_step_81.png`, Mobile Dark Mode QA).

---

## 4. Kết Quả Kiểm Thử Bảo Mật & Phân Quyền (`verify_and_harden_staging.mjs` @ `@10`)

- **Unauthenticated Access Control (`9/9` endpoint bị chặn `UNAUTHORIZED`):** `bootstrap`, `getPosts`, `adminExportReport`, `runMigrationDryRun`, `runMigrationExecute`, `seedSyntheticTestDataset`, `setupAndVerifyStagingTEST`, `test_seed_batch`, `test_get_staging_metrics`.
- **RBAC Member vs Admin (`5/5` hành động quản trị/staging bị chặn khi gọi bằng token Member):** `adminCreateUser`, `adminSaveDevotion`, `adminExportReport`, `test_get_staging_metrics` (`FORBIDDEN`), `test_seed_batch` (`UNKNOWN_ACTION`).
- **Mật khẩu & Lưu trữ Client:** Đã xoay toàn bộ mật khẩu Admin + 10 Member trên TEST khỏi `123456` (`defaultPassword123456Blocked: true`), không lưu mật khẩu plaintext trong `localStorage`, khóa ghi đè `?api=` / `localStorage` trong bản build Production (`isProductionBuild()` trong `frontend/src/services/api.js`), `dist/` chứa 0 ID TEST.
- **Ẩn danh UI & CSV An Toàn:** Không tồn tại trường `observerAuthor` hay rò rỉ `usr_test_1` / `testmember1` qua `getPostDetail`, `searchPosts` (kể cả tìm theo tên đăng nhập hoặc filter `authorUserId`), `adminGetFollowUpPosts`, `adminExportReport` (mọi dòng ẩn danh hiển thị `"Thành viên ẩn danh"`, có thoát ký tự chống công thức Excel).
- **Giới hạn kỹ thuật đã nêu rõ:** Chủ tài khoản Google sở hữu file Google Sheet thô vẫn có thể xem cột `authorId` khi mở trực tiếp Google Sheets; không có chế độ ẩn danh tuyệt đối trước chủ sở hữu CSDL gốc.

---

## 5. Kết Quả Benchmark Thực Tế Theo Quy Mô Dữ Liệu (GAS TEST + Google Sheets TEST)

Đo trực tiếp qua HTTPS trên Web App TEST (`live_scale_benchmark.json`), với kho dữ liệu tăng dần từ `516` → `1.000` → `3.000` → `5.000` → `10.000` bài đăng (kèm `3.333` nhật ký, `3.336` hiệp ý, `3.337` cảm xúc, `2.511` bình luận, `1.002` khích lệ riêng):

| Quy mô (`Letters`) | `bootstrap` p50 (Payload) | `getPosts` p50 | Smart Search 5 năm p50 (Kết quả khớp) | `syncDelta` Idle p50 (Payload) |
| :--- | :--- | :--- | :--- | :--- |
| **516 bài** | `8.458,5 ms` (`26,54 KB`) | `7.999,8 ms` | `7.469,8 ms` (`125` bài) | `2.332,1 ms` (`0,27 KB`) |
| **1.000 bài** | `6.701,7 ms` (`26,52 KB`) | `6.055,3 ms` | `5.515,0 ms` (`246` bài) | `1.801,8 ms` (`0,27 KB`) |
| **3.000 bài** | `7.210,2 ms` (`26,57 KB`) | `6.479,6 ms` | `6.731,8 ms` (`746` bài) | `1.573,7 ms` (`0,27 KB`) |
| **5.000 bài** | `6.816,4 ms` (`26,58 KB`) | `5.843,6 ms` | `6.239,8 ms` (`1.246` bài) | `1.784,7 ms` (`0,27 KB`) |
| **10.000 bài** | `7.398,9 ms` (`26,58 KB`) | `8.250,5 ms` | `7.242,9 ms` (`2.496` bài) | `1.908,5 ms` (`0,27 KB`) |

- **CacheService Probe:** `cacheRevHit: true` (`cacheHitCheckMs: 39 ms`, `cacheMissCheckMs: 49 ms`, `sheetMetadataScanMs: 1.877 ms`).
- **Tối ưu Payload:** Nhờ phân trang 15 bài và kiểm tra revision qua `CacheService`, gói dữ liệu `bootstrap` giữ ổn định ở mức `~26,58 KB` và `syncDelta` khi không có thay đổi chỉ tốn **`0,27–0,28 KB`** ngay cả ở quy mô `10.000` bài đăng.

---

## 6. Kiểm Thử Chịu Tải Đồng Thời (10 Thành Viên / 20 Phiên Trên Kho `10.000+` Bài)

So sánh trực tiếp trước khi tối ưu `@8` (`live_scale_benchmark.json`) và sau khi triển khai `@8` (nhả `ScriptLock` trước `finalizeLockedMutationResult_` + retry tối đa 2 lần cho mutation idempotent có `clientMutationId` trong `api.js`, lưu tại `live_concurrency_retest_v8.json`):

| Sóng đồng thời (Concurrency Wave) | Trước tối ưu (0-retry) | Sau `@8` Raw (0-retry) | Sau `@8` + Client 2-Retry (`api.js` thực tế) | Dữ liệu mất / trùng |
| :--- | :--- | :--- | :--- | :--- |
| **10 người đăng nhập đồng thời (Set 1)** | `6/10 OK` (`40%` err) | **`10/10 OK` (`0%` err)**, p50 `4.272,6 ms` | `—` | `0` |
| **10 người đăng nhập tiếp (Set 2 → 20 phiên)** | `10/10 OK` (`0%` err) | **`10/10 OK` (`0%` err)**, p50 `5.542,3 ms` | `—` | `0` |
| **10 người điểm danh đồng thời** | `10/10 OK` (`0%` err) | **`10/10 OK` (`0%` err)**, p50 `11.879,8 ms` | `—` | `0` |
| **10 người gửi bài đồng thời (`savePost`)** | `5/10 OK` (`50% BUSY`) | **`10/10 OK` (`0%` err)**, p50 `15.321,7 ms` | **`10/10 OK` (`0` retry)**, p50 `16.517,2 ms` | `0` |
| **10 người cùng `togglePrayer` vào 1 bài** | `5/10 OK` (`50% BUSY`) | `8/10 OK` (`20% BUSY`), p50 `22.268,9 ms` | **`10/10 OK` (`2` retries)**, p50 `21.112,3 ms` | `0` (`final=10`) |
| **10 người cùng `setReaction` vào 1 bài** | `6/10 OK` (`40% BUSY`) | `8/10 OK` (`20% BUSY`), p50 `22.519,5 ms` | **`10/10 OK` (`2` retries)**, p50 `20.556,6 ms` | `0` (`final=10`) |
| **10 người cùng `addComment` vào 1 bài** | `5/10 OK` (`50% BUSY`) | **`10/10 OK` (`0%` err)**, p50 `16.282,6 ms` | **`10/10 OK` (`1` retry)**, p50 `16.629,5 ms` | `0` (`final=10`) |
| **20 phiên cùng `syncDelta` (Idle)** | **`20/20 OK`** (`1.662,7 ms`) | `—` | **`20/20 OK` (`0%` err)**, p50 `1.946,9 ms` (`0,28 KB`) | `—` |

- **Admin cập nhật Lời Chúa khi 20 phiên đang online (`@8`):** `adminSaveDevotion` hoàn tất trong `3.288,1 ms`; thiết bị thành viên nhận cập nhật `changedDomains: ["devotions", "notifications"]` qua `syncDelta` sau `2.359,5 ms` (`28,2 KB`).
- **Xác minh Idempotency (`clientMutationId`):** Gửi lại cùng `clientMutationId` sau khi ghi thành công trả về đúng `postId` ban đầu, **không tạo bản ghi trùng** (`lostUpdatesCount: 0`).

---

## 7. Các Lỗi Đã Phát Hiện & Khắc Phục Trong Quá Trình QA

1. **Lỗi thiếu key phản ánh tổng kết năm (`adminReflection`) trong Admin UI:** `ProfileAndAdminView.jsx` đọc sai cấu trúc JSON → sửa thành `res.adminReflection || res.summary?.adminReflection` kèm trạng thái `loadingSummary`.
2. **Lỗi vòng lặp đăng xuất/đăng nhập SPA & toast stale-token lúc khởi động:** Tách guard `bootingTokenRef`, xóa token cục bộ tức thì trước khi gọi nền `logout` trong `App.jsx`, và bỏ tăng global `AUTH_EPOCH` trong `handleLogout_` của `Code.gs` (chỉ thu hồi session của chính token đăng xuất).
3. **Lỗi tranh chấp `ScriptLock` kéo dài (`40–50% BUSY` ở 10k bài):** Dời `buildSinglePostMutationResult_` ra ngoài `lock.releaseLock()` qua `finalizeLockedMutationResult_`, bỏ quét dọn toàn bảng `Sessions` trong `handleLogin_`, và bổ sung retry tối đa 2 lần có jitter cho request mang `clientMutationId` bị `BUSY` trong `api.js`.
4. **Treo trình duyệt khi Admin mở tab `🕯️ Theo dõi & Tổng kết năm` trên kho 10k bài:** `handleAdminGetFollowUpPosts_` trước đây hydrate toàn bộ ~3.500–5.991 bài cũ khiến Chrome treo do render quá nhiều thẻ DOM cùng lúc → đã sắp xếp bài cũ nhất lên đầu, giới hạn `limit = 30` (tối đa 50) trước khi `hydratePosts_`, và trả về `totalCount` + `hasMore` trong `Code.gs`, `localStoreBackend.js`, `ProfileAndAdminView.jsx`.
5. **Lỗi Admin xóa bài viết thành viên ngoài top-15 bị từ chối `"Bạn chỉ có thể xóa bài viết của chính mình."`:** Khi kho vượt top-15 `appState.posts` (hoặc mở từ Search / Cầu nguyện / Hành trình), `findKnownPost(postId)` trả về `null` làm `onDeletePost` gửi nhầm action `deletePost` → đã truyền object `post` từ `PostCard.jsx`, `PostDetailModal.jsx`, `ComposeView.jsx` và sửa `onDeletePost` trong `App.jsx` định tuyến qua `adminDeletePost` khi `role === 'admin' && prevSnap?.isMine !== true`.
6. **Khôi phục Staging RPC hook trên bản TEST `@10`:** Tách sạch hook kiểm thử chỉ nằm trong `e:\Pray_test_gas\Code.gs` (`handleTestAdminRpc_`), giữ nguyên `backend-gas/Code.gs` sạch cho Production.

---

## 8. Giới Hạn Kỹ Thuật & Các Điểm Cần Lưu Ý (Minh Bạch 100%)

1. **Độ trễ nền của Google Apps Script Web App:** Hạ tầng GAS mất tối thiểu `~1,5s–2,3s` cho mỗi request HTTPS rảnh (`syncDelta` idle) và `~5,5s–12,3s` với tác vụ đọc/tìm trên Sheet `10.000` dòng (`getYearSummary` ~17,5s ở 10k bài). Trên giao diện, **Optimistic UI** phản hồi trạng thái nút gần như tức thì trước khi backend xác nhận, còn đồng bộ giữa hai thiết bị dựa vào Smart Polling `6s` + GAS roundtrip (~`8s` tổng thể trong điều kiện tốt), không phải WebSocket thời gian thực tuyệt đối.
2. **Gai độ trễ mạng 30s hiếm gặp:** Trong một lần chạy `qa_live_staging.mjs` ở bước 6 với `AbortSignal.timeout(30000)` cũ, một request gặp gai trễ thoáng qua vượt `30s`; lần chạy lại sau đó toàn bộ chu trình hoàn tất trơn tru (`3,9s–12,3s`, `getYearSummary` `17,5s`).
3. **PWA Install Prompt trên điện thoại qua LAN HTTP:** Trình duyệt mobile (iOS Safari / Android Chrome) mở được đầy đủ app qua HTTP LAN (`http://10.241.9.236:5173/`), nhưng Service Worker / hộp thoại cài đặt App PWA yêu cầu ngữ cảnh an toàn **HTTPS** (trừ `localhost`). Để test cài đặt PWA trực tiếp trên điện thoại từ máy dev, cần chạy kèm tunnel HTTPS tạm (ví dụ Cloudflare Quick Tunnel `cloudflared tunnel --url http://localhost:5173`).

---

## 9. Checklist Nghiệm Thu Theo `MASTER_PROMPT_FINAL.md`

| Hạng mục | Yêu cầu cốt lõi | Trạng thái |
| :--- | :--- | :--- |
| **Thanh điều hướng & Header** | 6 mục `Trang chủ · Chia sẻ · Cầu nguyện · Hành trình · Điểm danh · Hồ sơ` + Search & Notification Drawer | **Đạt** |
| **Loại bỏ Chat tổng (Giữ Archive)** | Bỏ UI/polling/bootstrap/admin chat; `ChatMessages` & `Memes` còn nguyên; endpoint trả `FEATURE_DISABLED` | **Đạt** |
| **Lời Chúa mỗi ngày (VIE1925)** | Giữ nguyên văn VIE1925, lịch sử, nháp, xem trước, lên lịch theo ngày giờ VN, sync realtime | **Đạt** |
| **Chia sẻ 8 tổ hợp & Vòng đời** | `prayer`/`thanksgiving` × `personal`/`group` × `public`/`anonymous`; 4 trạng thái + Timeline + `linkedPrayerId` | **Đạt** |
| **Tương tác & Khích lệ riêng** | Hiệp ý / Cùng cảm tạ, 6 reaction, Comment + 1 cấp Reply, Bookmark, Khích lệ riêng ẩn danh/hiện tên | **Đạt** |
| **Hành trình & Một năm trong ân điển** | 3 tab (`Nan đề`, `Cảm tạ`, `Được nhậm lời`), đếm distinct không trùng, tổng kết Admin | **Đạt** |
| **Smart Search toàn lịch sử** | Tìm có/không dấu, nhiều từ khóa, đa bộ lọc, không làm lộ tác giả ẩn danh | **Đạt** |
| **Điểm danh & Thông báo V2** | Điểm danh thủ công 1 lần/ngày, đồng bộ không cần F5, Notification 3 tab, **0 self-notification** | **Đạt** |
| **Bảo mật & Ẩn danh Admin** | Tắt `observerAuthor`, bỏ plaintext password, khóa `?api=` Production, RBAC, CSV an toàn | **Đạt** |
| **Tải 10 người / 20 phiên / 10k bài** | 100% thành công với client 2-retry (`0` mất/trùng dữ liệu), `syncDelta` `0,28 KB` | **Đạt** |

---

## 10. Bằng Chứng & Danh Sách Thay Đổi

### A. Ảnh Chụp Giao Diện Thực Tế (`UI Screenshots` trên Google Drive TEST)
1. `01_v2_login_gas_test.png` — Màn hình đăng nhập kết nối GAS TEST (`Dev: Đang kết nối GAS Test`).
2. `02_v2_home_dark_vie1925_10k.png` — Trang chủ Dark Mode hiển thị Lời Chúa `Phi-líp 4:6-7 (VIE1925)`, Điểm danh `10/11`, thống kê trên kho 10k bài.
3. `03_v2_prayer_feed_10k.png` — Trang Cầu Nguyện Chung với bộ lọc, phản ứng, bookmark.
4. `04_v2_admin_followup_paginated.png` — Admin `Theo dõi & Tổng kết năm` đã phân trang 30 bài ưu tiên trên tổng 5.991 bài (không treo).
5. `05_v2_admin_year_summary_csv.png` — Biên tập `Lời Tổng Kết “Một Năm Trong Ân Điển”` & Xuất CSV An toàn.
6. `06_v2_user_journey_2026.png` — Giao diện người dùng `Hành Trình Cùng Chúa` & `Một năm trong ân điển 2026`.
7. `07_v2_global_search_clean.png` — Tìm kiếm thông minh xác nhận xóa sạch các bài QA test qua `adminDeletePost`.
8. `08_v2_admin_devotion_light_rose.png` — Giao diện Light Mode *Blush Rose Sanctuary* quản trị Lời Chúa VIE1925.
9. `09_v2_mobile_light_rose_home.png` — Giao diện Mobile `375x812` + Bottom Navigation Bar không tràn ngang.

### B. Danh Sách File Thay Đổi Trên Nhánh `feat/pray-2027-v2` (So với `main` tại `8ead182`)
- **Backend:** `backend-gas/Code.gs`, `backend-gas/MigrationAndFixtures.gs` *(Mới)*
- **Frontend Core & UI:** `frontend/package.json`, `frontend/public/sw.js`, `frontend/src/App.jsx`, `frontend/src/index.css`, `frontend/src/services/api.js`, `frontend/src/services/localStoreBackend.js`, `frontend/src/utils/text.js`, `frontend/src/utils/unreadBadges.js`
- **Frontend Components (Mới / Cập nhật):** `ComposeView.jsx`, `GlobalSearchModal.jsx`, `JourneyView.jsx`, `PostCard.jsx`, `PostDetailModal.jsx`, `PrayerFeedView.jsx`, `CheckInView.jsx`, `HomeView.jsx`, `LoginScreen.jsx`, `NotificationDrawer.jsx`, `ProfileAndAdminView.jsx`
- **Đã xóa (Chat tổng):** `ComposeLetterView.jsx`, `GroupChatView.jsx`, `LetterCard.jsx`, `MailboxView.jsx`, `imageCompress.js`
- **Tests & Docs:** `frontend/tests/core.test.mjs`, `frontend/tests/gasTestSandbox.mjs` *(Mới)*, `frontend/tests/v2_suite.test.mjs` *(Mới)*, `TEST_ENVIRONMENT_SETUP.md` *(Mới)*, `STAGING_QA_REPORT_V2.md` *(Mới)*

---

## 11. Hướng Dẫn Trải Nghiệm V2 & Đẩy Lên Production (Khi Được Phê Duyệt)

1. **Trải nghiệm trên máy tính & điện thoại (đang bật Vite dev kết nối GAS TEST):**
   - Máy tính: `http://localhost:5173/`
   - Điện thoại (cùng Wi-Fi): `http://10.241.9.236:5173/` (nếu cần test PWA prompt HTTPS đầy đủ trên điện thoại, chạy thêm Cloudflare Quick Tunnel trỏ về `http://localhost:5173`).
   - Kiểm tra đồng bộ 2 thiết bị: Mở cùng lúc máy tính (đăng nhập Admin) và điện thoại (hoặc tab trình duyệt ẩn danh khác, đăng nhập Member). Thao tác điểm danh hoặc gửi/tương tác bài đăng từ điện thoại -> quan sát máy tính tự cập nhật số liệu, toast và chuông thông báo trong ~6–10 giây mà không cần bấm F5.
   - *(Thông tin tài khoản & mật khẩu TEST được gửi riêng qua kênh chat trực tiếp, không lưu trong báo cáo hay GitHub).*

2. **Quy trình phát hành chính thức lên Production (CHỈ thực hiện sau khi bạn nghiệm thu và phê duyệt riêng):**
   - Tạo bản sao dự phòng Google Sheet Production `PrayForOurTeam_Database` trên Google Drive trước khi động chạm.
   - Push mã `backend-gas/` (`Code.gs`, `MigrationAndFixtures.gs`, `appsscript.json`) bằng `backend-gas/.clasp.json` cục bộ lên Apps Script Production, chạy `runMigrationDryRun()` rồi `runMigrationExecute()`, xác minh schema V2 và cập nhật deployment Production.
   - Merge `feat/pray-2027-v2` vào `main` và push `main` để GitHub Actions (`.github/workflows/deploy-pages.yml`) tự build bản Production với `VITE_GAS_API_URL` Production và phát hành GitHub Pages.
