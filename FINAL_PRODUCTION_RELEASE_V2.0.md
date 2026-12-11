# Báo Cáo Phát Hành Chính Thức — Pray For Our Team V2.0 (GO LIVE)
## NTP Core Team 2027

- **Trạng thái hệ thống:** **OFFICIAL PRODUCTION GO LIVE — V2.0.0 (END OF DEVELOPMENT / OPERATION & MAINTENANCE)**
- **Ngày giờ phát hành thực tế (`Asia/Ho_Chi_Minh`):** `2026-12-12` (`03:27–03:45 +07:00`)
- **Nhánh & Commit Production (`main`):** gộp `feat/pray-2027-v2` (`ccdcd43`) vào `main` (`8ead182` → **`128793f`**, kèm commit lưu báo cáo này trên `main`)
- **Release Tag:** **`v2.0.0`**
- **Website Production chính thức:** `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`
- **API Apps Script Production:** `https://script.google.com/macros/s/AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ/exec`
- **Apps Script Production:** `Pray For Our Team Backend` — Script ID `1xrGn8Ba5yGnuGugzetlbhuszb5lPqIZBLn1E97Zr7jXl1tlvt4isTESi` · **Version `3`** (`v2.0.0 Production Release`) · Deployment ID `AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ`
- **Google Sheets Production:** `PrayForOurTeam_Database` — ID `1CK-2aWkEqINdRyYCILN0gWDLbwJZ8B9XNM5scM7M9J8` (`https://docs.google.com/spreadsheets/d/1CK-2aWkEqINdRyYCILN0gWDLbwJZ8B9XNM5scM7M9J8/edit?usp=drivesdk`)
- **Thư mục Sao lưu Production (Google Drive riêng tư):**
  - Root folder: `Pray For Our Team - PRODUCTION BACKUPS` (`1BG6DGZUYCyzgAHib1SMbM3c8b0bqt4Ul`, Shared: `false`)
  - Subfolder Pre-V2 (`Asia/Ho_Chi_Minh`): `Backup_PreV2_2026-12-12_03-02-04` (`1f13YZGWGqgGdwsNyJyZhamymxeQn6wHG`)
  - Bản sao Spreadsheet gốc: `PrayForOurTeam_Database_BACKUP_PreV2_2026-12-12_03-02-04` (`1Xi7wLqRSdSL3dtPI2zaNt0YX4YyJlaRpYdZO7BVV6cs`, `https://docs.google.com/spreadsheets/d/1Xi7wLqRSdSL3dtPI2zaNt0YX4YyJlaRpYdZO7BVV6cs/edit?usp=drivesdk`)
  - Mã nguồn V1 & metadata đã lưu kèm trong subfolder Drive: `appsscript.json`, `Code.js`, `prod_deployments_pre_v2.txt`, `prod_versions_pre_v2.txt`

> **Bảo mật tài liệu:** Báo cáo này tuyệt đối không lưu mật khẩu tài khoản, session token hay khóa bí mật.

---

## 1. Xác Minh Tách Biệt Môi Trường & Đóng Băng V2.0

- **Tách biệt Production & STAGING:**
  - Bộ mã triển khai lên Apps Script Production (`backend-gas/`) chỉ gồm đúng 3 tệp sạch: [appsscript.json](backend-gas/appsscript.json), [Code.gs](backend-gas/Code.gs) và [Migration.gs](backend-gas/Migration.gs).
  - Toàn bộ fixture generator, script kiểm thử (`testFixtures.gs`, `TestStagingRunner.gs`), cấu hình TEST (`Pray_test_gas/`) và `PrayForOurTeam_TEST_DB` hoàn toàn không được đưa lên Production.
  - Quét trực tiếp Production JS bundle sau build (`index-B-CNeq9j.js`): **`0`** chuỗi URL/Script/Sheet ID của môi trường TEST và **`1`** khớp URL Deployment Production chính thức; biến `?api=local` / `localStorage` bị khóa cứng trên Production build và không fallback về Local Demo.
- **Đóng băng phạm vi V2.0:** Giữ nguyên toàn bộ `6` mục điều hướng (`Trang chủ`, `Chia sẻ`, `Cầu nguyện`, `Hành trình`, `Điểm danh`, `Hồ sơ`), `Tìm kiếm thông minh`, `Thông báo`, `Lời Chúa mỗi ngày (VIE1925)`, `Tổng kết năm`, hệ thống giao diện `Blush Rose Sanctuary` tương phản cao (Light & Warm Rose Dark Mode), Responsive Mobile/Desktop, PWA, `mutationQueue.js` + Optimistic UI, `viewCache.js`, `Delta Sync`, và bỏ `Chat tổng` (giữ archive `ChatMessages` & `Memes`).

---

## 2. Kết Quả Migration Production (V1 → V2.0)

1. **Diễn tập trước trên bản chụp Production (Node GAS Sandbox):** `runMigrationDryRun()` → `runMigrationExecute()` lần 1 → `runMigrationExecute()` lần 2 xác nhận idempotent (`0` lỗi, `createdSheets: []`, `addedColumns: {}`, `backfilledLetters: 0`, `skippedExistingReactions: 2`).
2. **Thực thi chính thức trên `PrayForOurTeam_Database`:**
   - Khởi tạo đủ **8 bảng V2 mới:** `PrayerUpdates`, `ThanksgivingParticipation`, `PostReactions` (`2` cảm xúc cũ được chuyển đổi an toàn), `Bookmarks`, `DailyDevotions`, `YearSummaries`, `MutationLedger`, `SyncRevisions` (`13` domain).
   - Bổ sung cộng thêm (`additive`) các cột V2 trên `Users`, `Sessions`, `Letters`, `LetterPrayers`, `LetterComments`, `LetterEncouragements`, `CheckIns`, `Notifications` mà không ghi đè dữ liệu cũ.
   - Kích hoạt chuẩn hóa mật khẩu băm muối `v2$` (SHA-256 lặp 64 vòng kèm salt riêng) và thu hồi toàn bộ phiên V1 cũ (`activeSessions = 0` trước khi bàn giao).

---

## 3. Hiện Trạng Dữ Liệu Sau Dọn Dẹp & Tài Khoản Hoạt Động

### A. Tài khoản chính thức đang hoạt động (`Users = 3`, `0` tài khoản TEST)
| STT | `userId` | `username` | Vai trò | Tên hiển thị mới | Tên hiển thị cũ trước Go-Live | Trạng thái phiên sau dọn |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `usr_admin` | `admin` | `admin` | `Quản trị viên` | `Người quan sát` | Đã thu hồi toàn bộ phiên cũ (`v2$`) |
| 2 | `usr_vochiduc` | `vochiduc` | `member` | `Võ Chí Đức` | `Võ Chí Đức 🌸` | Đã thu hồi toàn bộ phiên cũ (`v2$`) |
| 3 | `usr_tranlamphuongnhi` | `tranlamphuongnhi` | `member` | `Trần Lâm Phương Nhi` | `Cánh cụt biết bay 🌸` | Đã thu hồi toàn bộ phiên cũ (`v2$`) |

- Cả 3 tài khoản được khởi tạo mật khẩu theo yêu cầu Go-Live và giữ nguyên toàn bộ `userId`, `username` cùng lịch sử liên kết.
- **Lưu ý bảo mật quan trọng cho Admin:** Ngay sau khi đăng nhập lần đầu vào trang chính thức, Quản trị viên cần vào **Hồ sơ → Đổi mật khẩu** để đặt mật khẩu Admin riêng thay cho mật khẩu khởi tạo trước khi chia sẻ cho cả nhóm dùng chung. Các thành viên có thể tự đổi tên hiển thị/biệt danh và mật khẩu theo chính sách tối thiểu 6 ký tự.

### B. Dữ liệu được bảo toàn & Dữ liệu QA đã dọn
- **Số lượng tài khoản TEST / dữ liệu giả lập `500–10.000` bài bị lẫn trên Production:** **`0`** (kho dữ liệu giả lập nằm hoàn toàn bên môi trường TEST riêng).
- **Dữ liệu phát sinh từ Smoke Test (`[QA_SMOKE]`):** toàn bộ **`3` bài QA** (`ltr_6886e73c-701`, `ltr_1fa0c857-77f`, `ltr_70b06aff-258`), comment QA, reaction/prayer QA, bản nháp Lời Chúa QA, thông báo QA và session kiểm thử đã được dọn sạch (`leftoverQaNotifs = 0`, `DailyDevotions = 0`, `activeSessions = 0`).
- **Dữ liệu ngày 10–11/12/2026 hiện có được bảo toàn theo nguyên tắc an toàn:** Vì Chủ dự án bỏ qua câu hỏi xác nhận xóa riêng 3 bài dùng thử V1 (`"Cầu nguyện sức khoẻ cho gia dình"`, `"Cầu nguyện đám cứi"`, `"Abc"`/`"Abcdeff"`) nên hệ thống bảo toàn nguyên vẹn toàn bộ để không rủi ro xóa nhầm dữ liệu thật:
  - `Letters` đang hiển thị: **`3`** *(3 tombstone QA đã đánh dấu `deletedAt` nên không xuất hiện trên UI/Search/Thống kê)*
  - `LetterComments` đang hiển thị: **`1`**
  - `LetterPrayers`: **`2`** | `PostReactions`: **`2`** | `LetterEncouragements`: **`5`** *(4 bản ghi cũ + 1 bản ghi gắn trên bài QA đã ẩn theo bài)*
  - `CheckIns`: **`4`** *(từ 10–11/12/2026; **`0`** check-in tự động cho hôm nay `2026-12-12`)*
  - `Notifications`: **`19`** | Archive `ChatMessages`: **`5`** | Archive `Memes`: **`4`**
  - Nếu muốn xóa bài `"Abc"` / `"Abcdeff"`, Admin có thể bấm **Xóa** trực tiếp trên giao diện chỉ với 1 thao tác.

---

## 4. Bằng Chứng Kiểm Thử, Build & Triển Khai

### A. Automated Tests & Production Build
- **`npm run test:core`:** **`6 / 6 PASS`** (`35,89 ms`)
- **`npm run test:queue`:** **`4 / 4 PASS`** (`4.142,30 ms`)
- **`npm run test:v2`:** **`6 / 6 PASS`** (`295,56 ms`)
- **`npm run build`:** **`✓ built in 3.01s`** (`dist/index.html` `1.25 kB`, `dist/assets/index-CiB4LRD3.css` `48.87 kB`, `dist/assets/index-B-CNeq9j.js` `527.43 kB`, `TEST_LEAKS=0`, `PROD_URL_HITS=1`)

### B. GitHub Actions & GitHub Pages
- **Workflow Run `48869558244`** (`Deploy Frontend to GitHub Pages`, nhánh `main`, commit `128793f`): **`status = completed`**, **`conclusion = success`** (`https://github.com/ChiDucVo/Pray_our_team_NTP_Coreteam2027/actions/runs/48869558244`).
- **Kiểm tra live trên `https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`:**
  - `sw.js` trả về **`const CACHE_NAME = 'pray-team-static-v2.0';`** (vô hiệu hóa hoàn toàn cache V1 cũ).
  - Bundle `assets/index-B-CNeq9j.js` chứa URL Deployment Production chính thức (`hasProdUrl: true`), không chứa TEST URL/Sheet ID (`hasTestUrl: false`, `hasTestSheet: false`).

### C. Smoke Test Production (API + Trình Duyệt HTTPS Thật)
- **Lightweight API Smoke Test trên Production `@3`:** **`smokeApiPass: true`** — xác minh đăng nhập đủ 3 tài khoản chính thức (`admin`, `vochiduc`, `tranlamphuongnhi`), chặn thành viên gọi API Admin (`FORBIDDEN`), tạo & đồng bộ bài qua `syncDelta`, `togglePrayer`, `setReaction`, `addComment`, `sendEncouragement`, đổi/khôi phục tên hiển thị & mật khẩu, lưu nháp/xóa Lời Chúa `VIE1925`, `getYearSummary(2026)`, và tự dọn sạch bản ghi QA.
- **Browser Smoke Test (`https://chiducvo.github.io/Pray_our_team_NTP_Coreteam2027/`):**
  - **HTTPS & Khóa bảo mật:** Trang mở HTTP `200`; truy cập kèm `?api=local` vẫn kết nối hệ thống Production, không hiển thị `Dev Config` hay `Local Demo`; `manifest.webmanifest` và `sw.js` (`v2.0`) phản hồi HTTP `200` *(sandbox trình duyệt chặn `page.evaluate` nên không đọc trực tiếp `navigator.serviceWorker.getRegistrations()`, đã xác minh nạp thành công qua HTTP/DOM)*.
  - **Console / Page Errors:** **`0`** lỗi console, **`0`** lỗi page.
  - **Desktop (`1280x850`) & Mobile (`375x812`):** Hoạt động đủ `6` mục điều hướng (giữ nguyên Điểm danh thủ công, không còn Chat tổng), tương phản rõ ở cả Light Mode và Warm Rose Dark Mode, Mobile vừa khít (`369.6px <= 375px`, không tràn ngang), `Smart Search` bảo vệ tuyệt đối danh tính tác giả ẩn danh (`Thành viên ẩn danh 🕊️`), tab Quản trị hiển thị đúng `3` tài khoản (`2/10` thành viên).

---

## 5. Trạng Thái Bảo Mật, Hạn Chế Chấp Nhận & Phương Án Rollback

- **Bảo mật:** Không lưu plaintext password trên Sheet hay `localStorage`, hash `v2$` có salt + rate-limit `5` lần sai/`5` phút, thu hồi session tức thì khi đổi/đặt lại mật khẩu, `observerAuthor` đã loại bỏ hoàn toàn trên API/UI/tìm kiếm/export, Production build khóa cứng endpoint tin cậy.
- **Hạn chế chấp nhận được:** Thời gian phản hồi mạng đầu cuối Google Apps Script miễn phí (~1,3–2,3s khi cache-hit) đã được làm mượt trên giao diện bằng Optimistic UI, Mutation Queue và SWR `viewCache`; chủ sở hữu Google Sheet gốc vẫn có quyền xem dữ liệu thô trên Google Sheets; mật khẩu khởi tạo `123456` cần được Admin đổi ngay sang mật khẩu riêng.
- **Phương án Rollback khi cần:**
  - **Không** khôi phục đè toàn bộ bảng nếu đã phát sinh dữ liệu cầu nguyện mới sau thời điểm Go-Live và **không** quay lại backend V1 làm mất bảo mật `v2$` & ẩn danh.
  - Bản sao nguyên trạng trước nâng cấp nằm tại Google Drive `Backup_PreV2_2026-12-12_03-02-04` (`1f13YZGWGqgGdwsNyJyZhamymxeQn6wHG`), kèm mã nguồn Apps Script V1 và commit Git `8ead182`. Nếu cần vá lỗi giao diện hoặc logic, triển khai bản vá trực tiếp trên nhánh `main` từ tag `v2.0.0`.
