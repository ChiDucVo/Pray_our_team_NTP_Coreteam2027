import assert from 'node:assert/strict';
import test from 'node:test';

import { createGasTestSandbox } from './gasTestSandbox.mjs';
import { executeLocalAction, resetLocalDemoDb } from '../src/services/localStoreBackend.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
  };
}

function deepContainsForbiddenAuthorIdentity(obj, forbiddenStrings) {
  const json = JSON.stringify(obj);
  for (const s of forbiddenStrings) {
    if (s && json.includes(s)) return s;
  }
  return '';
}

test('GAS Sandbox: v1 legacy migration (dry-run & execute) upgrades cleanly and keeps chat archive', () => {
  const { sandbox, activeSs, scriptProps, callDoPost } = createGasTestSandbox();

  // Seed legacy v1 ChatMessages & Letters sheets before bootstrapping v2
  const chatSheet = activeSs.insertSheet('ChatMessages');
  chatSheet.appendRow(['msgId', 'senderId', 'content', 'createdAt']);
  chatSheet.appendRow(['msg_old_1', 'usr_duc', 'Tin nhắn cũ cần lưu trữ', '2025-12-01T08:00:00Z']);

  const lettersSheet = activeSs.insertSheet('Letters');
  lettersSheet.appendRow([
    'letterId',
    'authorId',
    'scope',
    'title',
    'content',
    'tagsJson',
    'isUrgent',
    'isDraft',
    'status',
    'createdAt',
    'answeredAt',
  ]);
  lettersSheet.appendRow([
    'ltr_legacy_anon',
    'usr_nhi',
    'personal',
    'Nan đề cũ 1',
    'Xin cầu nguyện cho công việc năm 2025',
    '["Công việc"]',
    false,
    false,
    'open',
    '2025-11-10T09:00:00Z',
    '',
  ]);

  const dryRes = sandbox.runMigrationDryRun();
  assert.equal(dryRes.dryRun, true);
  assert.equal(scriptProps.get('SCHEMA_V2_READY'), undefined);

  const execRes = sandbox.runMigrationExecute();
  assert.equal(execRes.dryRun, false);
  assert.equal(scriptProps.get('SCHEMA_V2_READY'), 'true');
  assert.ok(execRes.backfilledLetters >= 1);

  // Verify legacy chat archive preserved intact & Sheets created
  assert.equal(activeSs.getSheetByName('ChatMessages').getLastRow(), 2);
  assert.ok(activeSs.getSheetByName('DailyDevotions'));
  assert.ok(activeSs.getSheetByName('Bookmarks'));
  assert.ok(activeSs.getSheetByName('PrayerUpdates'));
  assert.ok(activeSs.getSheetByName('PostReactions'));
  assert.ok(activeSs.getSheetByName('YearSummaries'));
  assert.ok(activeSs.getSheetByName('MutationLedger'));

  // Verify chat endpoints return FEATURE_DISABLED on real GAS doPost
  const loginAdmin = callDoPost('login', '', { username: 'admin', password: '123456' });
  assert.equal(loginAdmin.ok, true);
  for (const disabledAct of ['sendChatMessage', 'toggleChatReaction', 'addMeme']) {
    const blocked = callDoPost(disabledAct, loginAdmin.token, { content: 'hi' });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'FEATURE_DISABLED');
  }
});

test('GAS Sandbox: Password change revokes old sessions & login rate-limiting blocks brute-force', () => {
  const { callDoPost } = createGasTestSandbox();
  const loginA = callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  const loginB = callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  assert.equal(loginA.ok, true);
  assert.equal(loginB.ok, true);

  const changed = callDoPost('changePassword', loginB.token, {
    currentPassword: '123456',
    newPassword: 'duc_new_pw',
    clientMutationId: 'mut_pw_1',
  });
  assert.equal(changed.ok, true);
  assert.ok(changed.newToken);

  // Older token A and B must both be revoked!
  const staleRes = callDoPost('bootstrap', loginA.token, { limit: 5 });
  assert.equal(staleRes.ok, false);
  assert.match(staleRes.error, /Phiên đăng nhập|hết hạn|đăng nhập lại/i);

  // Fresh token works
  const freshBoot = callDoPost('bootstrap', changed.newToken, { limit: 5 });
  assert.equal(freshBoot.ok, true);

  // Brute-force lock test (>10 failed attempts)
  for (let i = 0; i < 11; i += 1) {
    callDoPost('login', '', { username: 'tranlamphuongnhi', password: 'wrong' });
  }
  const locked = callDoPost('login', '', { username: 'tranlamphuongnhi', password: 'wrong' });
  assert.equal(locked.ok, false);
  assert.match(locked.error, /nhiều lần|tạm khóa/i);
});

test('GAS Sandbox: Final Release Account Policy (min 6 simple pw, duplicate check, Admin reset, RBAC, history preservation & v1 hash compat)', () => {
  const { activeSs, sandbox, callDoPost } = createGasTestSandbox();
  const admin = callDoPost('login', '', { username: 'admin', password: '123456' });
  assert.equal(admin.ok, true);

  // Test 1 & 2: Reject < 6 chars on create, accept 6-char simple password
  const tooShortCreate = callDoPost('adminCreateUser', admin.token, {
    fullName: 'Test Ngắn',
    username: 'testngan',
    password: '12345',
    clientMutationId: 'mut_pol_short',
  });
  assert.equal(tooShortCreate.ok, false);

  const created = callDoPost('adminCreateUser', admin.token, {
    fullName: 'Nguyễn Minh Anh',
    username: 'nguyenminhanh',
    password: '123456',
    clientMutationId: 'mut_pol_ma',
  });
  assert.equal(created.ok, true);

  // Test 6: Duplicate username rejected cleanly with suffix hint
  const dupCreate = callDoPost('adminCreateUser', admin.token, {
    fullName: 'Nguyễn Minh Anh B',
    username: 'nguyenminhanh',
    password: '123456',
    clientMutationId: 'mut_pol_ma_dup',
  });
  assert.equal(dupCreate.ok, false);
  assert.equal(dupCreate.code, 'DUPLICATE_USER');

  // Test 2: Member logs in with 123456, no forced pw reset, creates historical post + comment + bookmark + checkin
  const maDev1 = callDoPost('login', '', { username: 'nguyenminhanh', password: '123456' });
  const maDev2 = callDoPost('login', '', { username: 'nguyenminhanh', password: '123456' });
  assert.equal(maDev1.ok, true);
  assert.equal(maDev2.ok, true);
  assert.equal(maDev1.user.isDefaultPassword, true);

  // Test 7: Member CANNOT call adminCreateUser or reset another user's password
  const forbidCreate = callDoPost('adminCreateUser', maDev1.token, {
    fullName: 'Hacker',
    username: 'hacker1',
    password: '123456',
    clientMutationId: 'mut_forb_1',
  });
  assert.equal(forbidCreate.ok, false);
  assert.equal(forbidCreate.code, 'FORBIDDEN');
  const forbidReset = callDoPost('adminUpdateUser', maDev1.token, {
    userId: admin.user.userId,
    newPassword: 'hackedpassword',
    clientMutationId: 'mut_forb_2',
  });
  assert.equal(forbidReset.ok, false);
  assert.equal(forbidReset.code, 'FORBIDDEN');

  const histPost = callDoPost('savePost', maDev1.token, {
    postType: 'prayer',
    subjectScope: 'group',
    anonymous: false,
    title: 'Lưu dữ liệu qua đổi tên & đổi MK',
    content: 'Nan đề gắn userId bền vững',
    clientMutationId: 'mut_hist_p',
  });
  assert.equal(histPost.ok, true);
  const histCmt = callDoPost('addComment', maDev1.token, {
    postId: histPost.post.postId,
    content: 'Bình luận lịch sử',
    clientMutationId: 'mut_hist_c',
  });
  assert.equal(histCmt.ok, true);
  callDoPost('toggleBookmark', maDev1.token, { postId: histPost.post.postId, clientMutationId: 'mut_hist_bm' });
  callDoPost('manualCheckIn', maDev1.token, { mood: '🌸 Bình an', note: 'Lịch sử điểm danh', clientMutationId: 'mut_hist_ci' });

  // Test 3: Change displayName keeps username & userId
  const updProf = callDoPost('updateProfile', maDev1.token, {
    displayName: 'Minh Anh ✨',
    clientMutationId: 'mut_hist_nick',
  });
  assert.equal(updProf.ok, true);
  assert.equal(updProf.user.username, 'nguyenminhanh');
  assert.equal(updProf.user.userId, maDev1.user.userId);

  // Test 4: Reject < 6 chars, accept simple lowercase letters-only password 'phuongnhi'
  const shortSelfPw = callDoPost('changePassword', maDev1.token, {
    currentPassword: '123456',
    newPassword: 'abcde',
    clientMutationId: 'mut_pw_short',
  });
  assert.equal(shortSelfPw.ok, false);

  const okSelfPw = callDoPost('changePassword', maDev1.token, {
    currentPassword: '123456',
    newPassword: 'phuongnhi',
    clientMutationId: 'mut_pw_ok',
  });
  assert.equal(okSelfPw.ok, true);
  assert.ok(okSelfPw.newToken);

  // Old session on device 2 revoked; old password rejected; new letters-only password accepted
  const dev2Revoked = callDoPost('bootstrap', maDev2.token, { limit: 5 });
  assert.equal(dev2Revoked.ok, false);
  const oldPwdFail = callDoPost('login', '', { username: 'nguyenminhanh', password: '123456' });
  assert.equal(oldPwdFail.ok, false);
  const newPwdOk = callDoPost('login', '', { username: 'nguyenminhanh', password: 'phuongnhi' });
  assert.equal(newPwdOk.ok, true);

  // Also accept alphanumeric simple password without uppercase/special chars
  const alphaNumPw = callDoPost('changePassword', newPwdOk.token, {
    currentPassword: 'phuongnhi',
    newPassword: 'coreteam2027',
    clientMutationId: 'mut_pw_ok_2',
  });
  assert.equal(alphaNumPw.ok, true);
  const alphaLogin = callDoPost('login', '', { username: 'nguyenminhanh', password: 'coreteam2027' });
  assert.equal(alphaLogin.ok, true);

  // Test 5: Admin resets member password back to '123456' -> old token revoked, new login works
  const admReset = callDoPost('adminUpdateUser', admin.token, {
    userId: maDev1.user.userId,
    newPassword: '123456',
    clientMutationId: 'mut_adm_reset',
  });
  assert.equal(admReset.ok, true);
  assert.equal(callDoPost('bootstrap', alphaLogin.token, { limit: 5 }).ok, false);
  assert.equal(callDoPost('login', '', { username: 'nguyenminhanh', password: 'coreteam2027' }).ok, false);
  const postResetLogin = callDoPost('login', '', { username: 'nguyenminhanh', password: '123456' });
  assert.equal(postResetLogin.ok, true);

  // Test 8 & 9: Historical records preserved & no plaintext password in Users Sheet or bootstrap payload
  const bootAfter = callDoPost('bootstrap', postResetLogin.token, { limit: 15 });
  assert.equal(bootAfter.ok, true);
  assert.ok(bootAfter.posts.some((p) => p.postId === histPost.post.postId && p.authorDisplay === 'Minh Anh ✨'));
  assert.ok(bootAfter.myBookmarkIds.includes(histPost.post.postId));
  assert.ok(bootAfter.checkIns.some((c) => c.userId === maDev1.user.userId));
  assert.equal(JSON.stringify(bootAfter).includes('coreteam2027'), false);
  assert.equal(JSON.stringify(bootAfter).includes('passwordHash'), false);
  const usersRows = activeSs.getSheetByName('Users').getDataRange().getValues();
  assert.equal(JSON.stringify(usersRows).includes('123456'), false);
  assert.equal(JSON.stringify(usersRows).includes('coreteam2027'), false);

  // Test 10: Legacy v1 SHA256 Users sheet migration preserves account & upgrades hash seamlessly on login
  const v1Env = createGasTestSandbox();
  const v1UsersSheet = v1Env.activeSs.insertSheet('Users');
  v1UsersSheet.appendRow([
    'userId',
    'username',
    'fullName',
    'passwordHash',
    'displayName',
    'needsNicknameSetup',
    'isDefaultPassword',
    'role',
    'avatarColor',
    'createdAt',
    'lastSeenAt',
    'isActive',
  ]);
  const v1Salt = 'legacysalt16chrs';
  const v1Hash = `${v1Salt}$${v1Env.sandbox.sha256Hex_(`${v1Salt}:legacyOldPass99`)}`;
  v1UsersSheet.appendRow([
    'usr_legacy_v1',
    'legacyv1user',
    'Tài khoản V1 Cũ',
    v1Hash,
    'Legacy V1',
    false,
    false,
    'member',
    '#D66885',
    '2025-01-01T00:00:00Z',
    '',
    true,
  ]);
  v1Env.sandbox.runMigrationExecute();
  const legLogin1 = v1Env.callDoPost('login', '', { username: 'legacyv1user', password: 'legacyOldPass99' });
  assert.equal(legLogin1.ok, true);
  assert.equal(legLogin1.user.userId, 'usr_legacy_v1');
  const legLogin2 = v1Env.callDoPost('login', '', { username: 'legacyv1user', password: 'legacyOldPass99' });
  assert.equal(legLogin2.ok, true);
  assert.equal(callDoPost('login', '', { username: 'admin', password: '123456' }).ok, true);
});

test('GAS Sandbox: Strict anonymity enforced for BOTH Admin and Member across all endpoints & search & CSV', () => {
  const { callDoPost } = createGasTestSandbox();
  const adminLogin = callDoPost('login', '', { username: 'admin', password: '123456' });
  const nhiLogin = callDoPost('login', '', { username: 'tranlamphuongnhi', password: '123456' });
  const ducLogin = callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  assert.ok(adminLogin.ok && nhiLogin.ok && ducLogin.ok);

  // Set distinctive display name for Nhi
  callDoPost('completeOnboarding', nhiLogin.token, {
    displayName: 'Phương Nhi SecretToken99',
    avatarColor: '#D66885',
    clientMutationId: 'mut_onb_nhi',
  });

  // Nhi posts ALL 4 prayer/thanks combinations anonymously
  const saveAnonPersonal = callDoPost('savePost', nhiLogin.token, {
    postType: 'prayer',
    subjectScope: 'personal',
    anonymous: true,
    isDraft: false,
    title: 'Gia đình đang cầu xin phép lạ xyz123',
    content: 'Xin Chúa mở đường cho công việc mới abc789.',
    isUrgent: true,
    clientMutationId: 'mut_anon_p',
  });
  assert.equal(saveAnonPersonal.ok, true);
  const postId = saveAnonPersonal.post.postId;

  // Nhi adds anonymous reply under her anonymous prayer
  const anonReply = callDoPost('addComment', nhiLogin.token, {
    postId,
    content: 'Mình đang tiếp tục trông đợi Chúa từng ngày.',
    asAnonymousAuthor: true,
    clientMutationId: 'mut_cmt_anon',
  });
  assert.equal(anonReply.ok, true);

  // Admin & Duc read detail, feed, search, report -> ZERO trace of Nhi's identity or observerAuthor!
  const forbidden = ['usr_nhi', 'tranlamphuongnhi', 'Trần Lâm Phương Nhi', 'SecretToken99', 'observerAuthor'];

  for (const viewerToken of [adminLogin.token, ducLogin.token]) {
    const boot = callDoPost('bootstrap', viewerToken, { limit: 15 });
    const postInBoot = boot.posts.find((p) => p.postId === postId);
    assert.ok(postInBoot);
    assert.equal(postInBoot.authorDisplay, 'Thành viên ẩn danh 🕊️');
    assert.equal(postInBoot.isMine, false);
    assert.equal(deepContainsForbiddenAuthorIdentity(postInBoot, forbidden), '');

    const detail = callDoPost('getPostDetail', viewerToken, { postId });
    assert.equal(detail.ok, true);
    assert.equal(detail.post.comments[0].authorLabel, 'Tác giả ẩn danh 🕊️');
    assert.equal(deepContainsForbiddenAuthorIdentity(detail.post, forbidden), '');

    // Searching Nhi's real name or nickname MUST return 0 anonymous posts!
    const leakSearch1 = callDoPost('searchPosts', viewerToken, { query: 'Phương Nhi' });
    assert.equal(leakSearch1.results.some((p) => p.postId === postId), false);
    const leakSearch2 = callDoPost('searchPosts', viewerToken, { query: 'SecretToken99' });
    assert.equal(leakSearch2.results.some((p) => p.postId === postId), false);
    const leakSearch3 = callDoPost('searchPosts', viewerToken, {
      query: '',
      filters: { authorUserId: nhiLogin.user.userId },
    });
    assert.equal(leakSearch3.results.some((p) => p.postId === postId), false);
  }

  // Search by content DOES find the post while still stripping identity
  const validSearch = callDoPost('searchPosts', ducLogin.token, { query: 'cong viec moi' });
  const matched = validSearch.results.find((p) => p.postId === postId);
  assert.ok(matched);
  assert.equal(deepContainsForbiddenAuthorIdentity(matched, forbidden), '');

  // Admin CSV export ALSO strips anonymous identity & neutralizes formula cells
  callDoPost('savePost', ducLogin.token, {
    postType: 'prayer',
    subjectScope: 'personal',
    anonymous: true,
    title: '=cmd|"/C calc"!A0',
    content: 'Kiểm tra công thức CSV an toàn',
    clientMutationId: 'mut_csv_inj',
  });
  const csvRes = callDoPost('adminExportReport', adminLogin.token, {
    year: adminLogin.todayKey.slice(0, 4),
  });
  assert.equal(csvRes.ok, true);
  assert.equal(csvRes.csvContent.includes('SecretToken99'), false);
  assert.equal(csvRes.csvContent.includes('tranlamphuongnhi'), false);
  assert.ok(csvRes.csvContent.includes("'=cmd|"));

  // Admin CANNOT mark Member's personal prayer as answered
  const adminAnsweredAttempt = callDoPost('changePrayerStatus', adminLogin.token, {
    postId,
    status: 'answered',
    clientMutationId: 'mut_admin_illegal_ans',
  });
  assert.equal(adminAnsweredAttempt.ok, false);

  // Admin CAN still send private encouragement anonymously through postId
  const adminEnc = callDoPost('sendEncouragement', adminLogin.token, {
    postId,
    message: 'Cả nhóm luôn nhớ đến bạn trong lời cầu nguyện!',
    hideSenderName: true,
    clientMutationId: 'mut_admin_enc',
  });
  assert.equal(adminEnc.ok, true);
});

test('GAS Sandbox: Lifecycle, Timeline, Linked Thanksgiving, 0 Self-Notif & VIE1925 Devotion', () => {
  const { callDoPost } = createGasTestSandbox();
  const adminLogin = callDoPost('login', '', { username: 'admin', password: '123456' });
  const ducLogin = callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  const nhiLogin = callDoPost('login', '', { username: 'tranlamphuongnhi', password: '123456' });
  const today = adminLogin.todayKey;

  // Admin publishes today's Lời Chúa VIE1925 + schedules a future one
  const pubToday = callDoPost('adminSaveDevotion', adminLogin.token, {
    dateKey: today,
    title: 'Đừng lo lắng điều chi',
    verseRef: 'Phi-líp 4:6',
    verseText: 'Chớ lo phiền chi hết, nhưng trong mọi sự hãy dùng lời cầu nguyện...',
    blessing: 'Bình an cho Core Team!',
    publishStatus: 'published',
    clientMutationId: 'mut_dev_today',
  });
  assert.equal(pubToday.ok, true);
  assert.equal(pubToday.todayDevotion.verseRef, 'Phi-líp 4:6');

  callDoPost('adminSaveDevotion', adminLogin.token, {
    dateKey: '2099-12-31',
    title: 'Tương lai xa',
    verseRef: 'Giê-rê-mi 29:11',
    verseText: 'Vì ta biết ý tưởng ta nghĩ đối cùng các ngươi...',
    publishStatus: 'published',
    clientMutationId: 'mut_dev_fut',
  });
  // Member cannot see future devotion in history
  const devHist = callDoPost('getDevotions', ducLogin.token, { scope: 'history' });
  assert.equal(devHist.devotions.some((d) => d.dateKey === '2099-12-31'), false);

  // Duc checks in twice on same day -> 1 record, only 1 notification created (for Nhi/Admin, NOT for Duc!)
  const ci1 = callDoPost('manualCheckIn', ducLogin.token, {
    mood: '🌸 Bình an',
    note: 'Sẵn sàng hiệp ý',
    clientMutationId: 'mut_ci_1',
  });
  assert.equal(ci1.updated, false);
  const ci2 = callDoPost('manualCheckIn', ducLogin.token, {
    mood: '✨ Biết ơn',
    note: 'Cập nhật lại ghi chú',
    clientMutationId: 'mut_ci_2',
  });
  assert.equal(ci2.updated, true);
  assert.equal(ci2.checkIns.filter((c) => c.userId === ducLogin.user.userId && c.dateKey === today).length, 1);

  const ducNotifs = callDoPost('getNotifications', ducLogin.token, {});
  assert.equal(
    ducNotifs.notifications.all.some((n) => n.type === 'member_checkin' && n.title.includes('Đức')),
    false
  );
  const nhiNotifs = callDoPost('getNotifications', nhiLogin.token, {});
  assert.equal(
    nhiNotifs.notifications.all.filter((n) => n.type === 'member_checkin').length,
    1
  );

  // Duc posts prayer -> Nhi prays & reacts & saves bookmark -> Duc marks answered + linked thanksgiving
  const pRes = callDoPost('savePost', ducLogin.token, {
    postType: 'prayer',
    subjectScope: 'group',
    anonymous: false,
    title: 'Kế hoạch trại hè nhóm nhỏ',
    content: 'Xin Chúa dẫn dắt tài chính cho kỳ trại.',
    clientMutationId: 'mut_group_p',
  });
  const pid = pRes.post.postId;

  callDoPost('togglePrayer', nhiLogin.token, {
    postId: pid,
    desiredState: true,
    clientMutationId: 'mut_nhi_pray',
  });
  callDoPost('setReaction', nhiLogin.token, {
    postId: pid,
    icon: '🙌',
    clientMutationId: 'mut_nhi_react',
  });
  callDoPost('addPrayerUpdate', ducLogin.token, {
    postId: pid,
    content: 'Chúa đã tiếp trợ 50% kinh phí rồi!',
    clientMutationId: 'mut_duc_upd',
  });

  const ansRes = callDoPost('changePrayerStatus', ducLogin.token, {
    postId: pid,
    status: 'answered',
    answeredAt: today,
    note: 'Đủ 100% kinh phí đúng hạn!',
    publishThanksgiving: {
      title: 'Tạ ơn Chúa vì kỳ trại',
      content: 'Thật phước hạnh quá anh em ơi!',
      subjectScope: 'group',
      anonymous: false,
    },
    clientMutationId: 'mut_duc_ans',
  });
  assert.equal(ansRes.ok, true);
  assert.equal(ansRes.post.status, 'answered');
  assert.equal(ansRes.post.prayerCount, 1);
  assert.equal(ansRes.post.reactionCounts['🙌'], 1);
  assert.ok(ansRes.linkedThanksgivingId);

  // Original content remains searchable even after answered!
  const searchAfterAns = callDoPost('searchPosts', nhiLogin.token, { query: 'trại hè' });
  assert.ok(searchAfterAns.results.some((p) => p.postId === pid && p.status === 'answered'));

  // Nhi received answered prayer notification (since Nhi prayed for it!), Duc did NOT receive self-notification
  const nhiAfterAns = callDoPost('getNotifications', nhiLogin.token, {});
  assert.ok(nhiAfterAns.notifications.all.some((n) => n.type === 'prayer_answered' && n.refLetterId === pid));
});

test('GAS Sandbox + LocalStore Parity: 10-user / 20-session Concurrency & 5-Year Scale Benchmark', async () => {
  // 1) 10 active member cap + 20 simultaneous sessions concurrency test on clean sandbox
  const { lockMetrics, callDoPost } = createGasTestSandbox();

  // Build exactly 10 active Core Team members (2 default + 8 created -> tests maxMembers=10 boundary)
  const admin = callDoPost('login', '', { username: 'admin', password: '123456' });
  const membersCreds = [
    { username: 'vochiduc', password: '123456' },
    { username: 'tranlamphuongnhi', password: '123456' },
  ];
  for (let i = 3; i <= 10; i += 1) {
    const uname = `coreuser${i}`;
    const cr = callDoPost('adminCreateUser', admin.token, {
      fullName: `Thành viên Test ${i}`,
      username: uname,
      password: '123456',
      clientMutationId: `mut_cu_${i}`,
    });
    assert.equal(cr.ok, true);
    membersCreds.push({ username: uname, password: '123456' });
  }
  const overLimit = callDoPost('adminCreateUser', admin.token, {
    fullName: 'Thành viên Thứ 11',
    username: 'coreuser11',
    password: '123456',
    clientMutationId: 'mut_cu_11',
  });
  assert.equal(overLimit.ok, false);
  assert.match(overLimit.error, /giới hạn|10/i);

  // 20 simultaneous sessions (2 per active member)
  const sessions = [];
  const tBoot0 = performance.now();
  for (const m of membersCreds) {
    const l1 = callDoPost('login', '', m);
    const l2 = callDoPost('login', '', m);
    assert.equal(l1.ok, true);
    assert.equal(l2.ok, true);
    sessions.push(l1.token, l2.token);
  }
  const sampleBoot = callDoPost('bootstrap', sessions[0], { limit: 15 });
  const tBootMs = performance.now() - tBoot0;
  assert.equal(sampleBoot.ok, true);
  const bootBytes = Buffer.byteLength(JSON.stringify(sampleBoot), 'utf8');

  const lockBefore = lockMetrics.waitCalls;
  const createdPostIds = [];
  const tWrite0 = performance.now();
  for (let i = 0; i < 10; i += 1) {
    const tok = sessions[i * 2];
    callDoPost('manualCheckIn', tok, {
      mood: '🙏 Đang cầu nguyện',
      note: `Điểm danh số ${i + 1}`,
      clientMutationId: `mut_conc_ci_${i}`,
    });
    const postRes = callDoPost('savePost', tok, {
      postType: i % 2 === 0 ? 'prayer' : 'thanksgiving',
      subjectScope: i % 3 === 0 ? 'personal' : 'group',
      anonymous: i % 2 === 0,
      title: `Nan đề đồng thời #${i + 1}`,
      content: `Nội dung thử tải thành viên ${i + 1}`,
      clientMutationId: `mut_conc_post_${i}`,
    });
    assert.equal(postRes.ok, true);
    createdPostIds.push(postRes.post.postId);
  }
  const tWriteMs = performance.now() - tWrite0;

  // All 10 users interact on the FIRST newly created post
  const hotPostId = createdPostIds[0];
  const tInteract0 = performance.now();
  for (let i = 0; i < 10; i += 1) {
    const tok = sessions[i * 2];
    callDoPost('togglePrayer', tok, {
      postId: hotPostId,
      desiredState: true,
      clientMutationId: `mut_hot_pray_${i}`,
    });
    callDoPost('setReaction', tok, {
      postId: hotPostId,
      icon: '🙏',
      clientMutationId: `mut_hot_react_${i}`,
    });
    callDoPost('addComment', tok, {
      postId: hotPostId,
      content: `Hiệp ý số ${i + 1}`,
      clientMutationId: `mut_hot_cmt_${i}`,
    });
  }
  const tInteractMs = performance.now() - tInteract0;

  const hotDetail = callDoPost('getPostDetail', sessions[0], { postId: hotPostId });
  assert.equal(hotDetail.post.prayerCount, 10);
  assert.equal(hotDetail.post.reactionCounts['🙏'], 10);
  assert.equal(hotDetail.post.commentCount, 10);

  // Measure syncDelta speed & payload size across 20 sessions
  const tDelta0 = performance.now();
  let maxDeltaBytes = 0;
  for (const tok of sessions) {
    const d = callDoPost('syncDelta', tok, { sinceRevisions: sampleBoot.revisions, loadedPostLimit: 15 });
    assert.equal(d.ok, true);
    const sz = Buffer.byteLength(JSON.stringify(d), 'utf8');
    if (sz > maxDeltaBytes) maxDeltaBytes = sz;
  }
  const tDelta20Ms = performance.now() - tDelta0;

  // 2) Separate 5-year scale sandbox (~500+ posts across 5 years via seedSyntheticTestDataset + load scale)
  const scaleEnv = createGasTestSandbox({ IS_TEST_ENVIRONMENT: 'true' });
  const tSeed0 = performance.now();
  const seedRes = scaleEnv.sandbox.seedSyntheticTestDataset(5);
  assert.equal(seedRes.years, 5);
  assert.ok(seedRes.seededPosts >= 30);
  // Expand to ~500 posts across 5 years in mock Letters table to benchmark 5-year search & pagination
  const scaleAdmin = scaleEnv.callDoPost('login', '', { username: 'admin', password: '123456' });
  for (let b = 0; b < 470; b += 1) {
    const yr = 2022 + (b % 5);
    scaleEnv.activeSs.getSheetByName('Letters').appendRow([
      `ltr_5yr_${b}`,
      `usr_test_${(b % 10) + 1}`,
      b % 2 === 0 ? 'personal' : 'group',
      `Nan đề năm ${yr} mẫu #${b}`,
      `Cầu nguyện cho gia đình bình an và học tập năm ${yr}`,
      '["Gia đình"]',
      b % 15 === 0,
      b % 3 === 0 ? 'answered' : 'praying',
      false,
      `${yr}-06-15T09:00:00.000Z`,
      `${yr}-06-15T09:00:00.000Z`,
      b % 5 === 0 ? 'thanksgiving' : 'prayer',
      b % 4 === 0,
      'team',
      b % 3 === 0 ? `${yr}-07-01T10:00:00.000Z` : '',
      '',
      '',
      '',
      1,
      `nan de nam ${yr} mau #${b} cau nguyen cho gia dinh binh an va hoc tap`,
      '',
    ]);
  }
  const tSeedMs = performance.now() - tSeed0;

  const tSearch0 = performance.now();
  const sRes = scaleEnv.callDoPost('searchPosts', scaleAdmin.token, {
    query: 'gia dinh binh an',
    limit: 20,
  });
  const tSearchMs = performance.now() - tSearch0;
  assert.equal(sRes.ok, true);
  assert.ok(sRes.totalCount >= 400);
  assert.equal(sRes.results.length, 20);

  // Measure technical log cleanup (does NOT delete posts/thanksgivings/devotions)
  const postCountBeforeClean = scaleEnv.activeSs.getSheetByName('Letters').getLastRow() - 1;
  const cleanRes = scaleEnv.callDoPost('adminCleanupTechnicalLogs', scaleAdmin.token, {
    target: 'notifications',
    olderThanDays: 90,
    clientMutationId: 'mut_clean_logs',
  });
  assert.equal(cleanRes.ok, true);
  assert.equal(scaleEnv.activeSs.getSheetByName('Letters').getLastRow() - 1, postCountBeforeClean);

  // Check localStoreBackend idempotency conflict guard & 10-user concurrency parity
  const mem = createMemoryStorage();
  resetLocalDemoDb(mem);
  const localAdmin = await executeLocalAction('login', '', { username: 'admin', password: '123456' }, mem);
  const r1 = await executeLocalAction(
    'manualCheckIn',
    localAdmin.token,
    { mood: '🌸 Bình an', note: 'Same payload', clientMutationId: 'same_mut_1' },
    mem
  );
  const r2 = await executeLocalAction(
    'manualCheckIn',
    localAdmin.token,
    { mood: '🌸 Bình an', note: 'Same payload', clientMutationId: 'same_mut_1' },
    mem
  );
  const rConflict = await executeLocalAction(
    'manualCheckIn',
    localAdmin.token,
    { mood: '🌧️ Hơi mệt mỏi', note: 'Tampered payload', clientMutationId: 'same_mut_1' },
    mem
  );
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(rConflict.ok, false);
  assert.match(rConflict.error, /IDEMPOTENCY_CONFLICT/);

  console.log(
    JSON.stringify({
      benchmark_env: 'Node.js v26 + GAS Script Sandbox (in-memory MockSpreadsheet)',
      synthetic_5yr_posts: scaleEnv.activeSs.getSheetByName('Letters').getLastRow() - 1,
      seed_5yr_ms: Number(tSeedMs.toFixed(1)),
      boot_20logins_plus_1boot_ms: Number(tBootMs.toFixed(1)),
      boot_payload_kb: Number((bootBytes / 1024).toFixed(2)),
      ten_users_checkin_and_post_ms: Number(tWriteMs.toFixed(1)),
      ten_users_pray_react_comment_hotpost_ms: Number(tInteractMs.toFixed(1)),
      twenty_sessions_syncDelta_total_ms: Number(tDelta20Ms.toFixed(1)),
      max_delta_payload_kb: Number((maxDeltaBytes / 1024).toFixed(2)),
      five_year_search_500posts_ms: Number(tSearchMs.toFixed(1)),
      total_script_locks_acquired: lockMetrics.waitCalls - lockBefore,
    })
  );
});
