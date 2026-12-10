import assert from 'node:assert/strict';
import { executeLocalAction, resetLocalDemoDb } from '../src/services/localStoreBackend.js';
import { countGraphemes, validateNickname } from '../src/utils/text.js';
import {
  computeUnreadNavCounts,
  formatBadgeCount,
  loadSeenNavState,
  markItemsAsSeen,
  saveSeenNavState,
} from '../src/utils/unreadBadges.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

async function runTests() {
  const storage = createMemoryStorage();
  resetLocalDemoDb(storage);

  // 1. Grapheme counting & < 40 char rule with complex emojis
  const emojiName = 'Võ Chí Đức 🙏🕊️✨🌸💖';
  assert.equal(countGraphemes(emojiName), 16);
  assert.equal(validateNickname(emojiName).valid, true);

  const exact39 = 'a'.repeat(35) + '🙏🕊️✨🌸';
  assert.equal(countGraphemes(exact39), 39);
  assert.equal(validateNickname(exact39).valid, true);

  const exact40 = 'a'.repeat(36) + '🙏🕊️✨🌸';
  assert.equal(countGraphemes(exact40), 40);
  assert.equal(validateNickname(exact40).valid, false);

  // 2. Login with seeded accounts (admin, Võ Chí Đức, Trần Lâm Phương Nhi)
  const adminLogin = await executeLocalAction(
    'login',
    '',
    { username: 'admin', password: '123456' },
    storage
  );
  assert.equal(adminLogin.user.role, 'admin');
  assert.equal(adminLogin.user.displayName, 'Người quan sát');

  const ducLogin = await executeLocalAction(
    'login',
    '',
    { username: 'vochiduc', password: '123456' },
    storage
  );
  assert.equal(ducLogin.user.fullName, 'Võ Chí Đức');
  assert.equal(ducLogin.user.needsNicknameSetup, true);

  const nhiLogin = await executeLocalAction(
    'login',
    '',
    { username: 'tranlamphuongnhi', password: '123456' },
    storage
  );
  assert.equal(nhiLogin.user.fullName, 'Trần Lâm Phương Nhi');
  assert.equal(nhiLogin.user.needsNicknameSetup, true);

  // 3. First-time nickname onboarding + self password change
  await executeLocalAction(
    'completeOnboarding',
    ducLogin.token,
    { displayName: 'Đức Bình An 🕊️✨' },
    storage
  );
  await executeLocalAction(
    'completeOnboarding',
    nhiLogin.token,
    { displayName: 'Phương Nhi 🌸💖' },
    storage
  );
  await executeLocalAction(
    'changePassword',
    ducLogin.token,
    { currentPassword: '123456', newPassword: 'duc2027' },
    storage
  );
  const ducRelogin = await executeLocalAction(
    'login',
    '',
    { username: 'vochiduc', password: 'duc2027' },
    storage
  );
  assert.equal(ducRelogin.user.isDefaultPassword, false);

  // 4. Draft privacy + Personal Anonymous Letter vs Admin Observer view
  await executeLocalAction(
    'saveLetter',
    ducRelogin.token,
    {
      title: 'Nháp riêng tư',
      content: 'Chưa gửi vội',
      scope: 'personal',
      isDraft: true,
    },
    storage
  );

  const sentPersonal = await executeLocalAction(
    'saveLetter',
    ducRelogin.token,
    {
      title: 'Nan đề gia đình khẩn thiết',
      content: 'Xin cả nhóm cầu nguyện cho ba mình 🙏',
      scope: 'personal',
      isUrgent: true,
      isDraft: false,
    },
    storage
  );

  const nhiState = await executeLocalAction('bootstrap', nhiLogin.token, {}, storage);
  assert.equal(
    nhiState.letters.some((l) => l.isDraft),
    false,
    'Drafts must never be visible to other users'
  );
  const nhiViewOfPersonal = nhiState.letters.find(
    (l) => l.letterId === sentPersonal.letterId
  );
  assert.ok(nhiViewOfPersonal);
  assert.equal(nhiViewOfPersonal.authorDisplay, 'Thành viên ẩn danh 🕊️');
  assert.equal(nhiViewOfPersonal.observerAuthor, null);
  assert.equal('authorId' in nhiViewOfPersonal, false);

  const adminState = await executeLocalAction('bootstrap', adminLogin.token, {}, storage);
  const adminViewOfPersonal = adminState.letters.find(
    (l) => l.letterId === sentPersonal.letterId
  );
  assert.equal(adminViewOfPersonal.observerAuthor.username, 'vochiduc');
  assert.equal(adminViewOfPersonal.observerAuthor.fullName, 'Võ Chí Đức');

  // 5. Story reaction & private encouragement from member to anonymous author
  await executeLocalAction(
    'toggleReaction',
    nhiLogin.token,
    { letterId: sentPersonal.letterId, icon: '🫂' },
    storage
  );
  await executeLocalAction(
    'sendEncouragement',
    nhiLogin.token,
    {
      letterId: sentPersonal.letterId,
      message: 'Mình đang cầu nguyện cho gia đình bạn nè 💪',
      hideSenderName: false,
    },
    storage
  );

  const ducStateAfter = await executeLocalAction('bootstrap', ducRelogin.token, {}, storage);
  const ducPersonalNotifs = ducStateAfter.notifications.personal;
  assert.ok(ducPersonalNotifs.some((n) => n.type === 'story_reaction'));
  assert.ok(ducPersonalNotifs.some((n) => n.type === 'private_encouragement'));

  // 6. Manual Check-in (must NOT auto-check-in on login)
  assert.equal(ducStateAfter.checkIns.length, 0);
  await executeLocalAction(
    'manualCheckIn',
    ducRelogin.token,
    { mood: '🌸 Bình an', note: 'Sẵn sàng!' },
    storage
  );
  const afterCheckIn = await executeLocalAction('bootstrap', ducRelogin.token, {}, storage);
  assert.equal(afterCheckIn.checkIns.length, 1);

  // 7. Chat KB Limit enforcement
  const oversizedBase64 = 'data:image/png;base64,' + 'A'.repeat(750 * 1024); // ~562 KB
  await assert.rejects(
    () =>
      executeLocalAction(
        'sendChatMessage',
        ducRelogin.token,
        { type: 'image', mediaBase64: oversizedBase64 },
        storage
      ),
    /vượt quá giới hạn/
  );

  const validSmallBase64 = 'data:image/png;base64,' + 'A'.repeat(20 * 1024); // ~15 KB
  const sentImg = await executeLocalAction(
    'sendChatMessage',
    ducRelogin.token,
    { type: 'image', mediaBase64: validSmallBase64 },
    storage
  );
  assert.ok(sentImg.msgId);

  // 8. Admin creates up to 10 core members max & edits password
  for (let i = 3; i <= 10; i++) {
    await executeLocalAction(
      'adminCreateUser',
      adminLogin.token,
      { fullName: `Thành viên ${i}`, username: `member${i}` },
      storage
    );
  }
  await assert.rejects(
    () =>
      executeLocalAction(
        'adminCreateUser',
        adminLogin.token,
        { fullName: 'Thành viên 11', username: 'member11' },
        storage
      ),
    /tối đa 10 thành viên/
  );

  await executeLocalAction(
    'adminUpdateUser',
    adminLogin.token,
    { userId: ducRelogin.user.userId, newPassword: 'reset999' },
    storage
  );
  const afterAdminReset = await executeLocalAction(
    'login',
    '',
    { username: 'vochiduc', password: 'reset999' },
    storage
  );
  assert.equal(afterAdminReset.user.userId, ducRelogin.user.userId);

  // 9. Toolbar unread badges & 99+ overflow cap
  assert.equal(formatBadgeCount(0), '');
  assert.equal(formatBadgeCount(-2), '');
  assert.equal(formatBadgeCount(1), '1');
  assert.equal(formatBadgeCount(99), '99');
  assert.equal(formatBadgeCount(100), '99+');
  assert.equal(formatBadgeCount(240), '99+');

  const sampleLetters = [
    { letterId: 'l_draft', isDraft: true, isMine: false },
    { letterId: 'l_mine', isDraft: false, isMine: true },
    { letterId: 'l_other_1', isDraft: false, isMine: false },
    { letterId: 'l_other_2', isDraft: false, isMine: false },
  ];
  const sampleMsgs = Array.from({ length: 105 }, (_, idx) => ({
    msgId: `m_${idx}`,
    isMine: idx < 5, // 5 mine, 100 from teammates
  }));

  let seen = loadSeenNavState('usr_vochiduc', storage);
  const initialUnread = computeUnreadNavCounts({
    letters: sampleLetters,
    chatMessages: sampleMsgs,
    seenState: seen,
  });
  assert.equal(initialUnread.mailbox, 2);
  assert.equal(initialUnread.chat, 100);
  assert.equal(formatBadgeCount(initialUnread.mailbox), '2');
  assert.equal(formatBadgeCount(initialUnread.chat), '99+');

  // Viewing mailbox clears mailbox badge and persists per user
  seen = markItemsAsSeen(
    seen,
    'letterIds',
    sampleLetters.filter((l) => !l.isDraft),
    (l) => l.letterId
  );
  saveSeenNavState(
    'usr_vochiduc',
    seen,
    sampleLetters.filter((l) => !l.isDraft).map((l) => l.letterId),
    sampleMsgs.map((m) => m.msgId),
    storage
  );
  const reloadedSeen = loadSeenNavState('usr_vochiduc', storage);
  const afterMailboxViewed = computeUnreadNavCounts({
    letters: sampleLetters,
    chatMessages: sampleMsgs,
    seenState: reloadedSeen,
  });
  assert.equal(afterMailboxViewed.mailbox, 0);
  assert.equal(afterMailboxViewed.chat, 100);

  // Viewing chat clears chat badge
  const seenAfterChat = markItemsAsSeen(reloadedSeen, 'chatIds', sampleMsgs, (m) => m.msgId);
  saveSeenNavState(
    'usr_vochiduc',
    seenAfterChat,
    sampleLetters.filter((l) => !l.isDraft).map((l) => l.letterId),
    sampleMsgs.map((m) => m.msgId),
    storage
  );
  const afterChatViewed = computeUnreadNavCounts({
    letters: sampleLetters,
    chatMessages: sampleMsgs,
    seenState: loadSeenNavState('usr_vochiduc', storage),
  });
  assert.equal(afterChatViewed.mailbox, 0);
  assert.equal(afterChatViewed.chat, 0);

  // Another user still has unseen items independently
  const otherUserUnread = computeUnreadNavCounts({
    letters: sampleLetters,
    chatMessages: sampleMsgs,
    seenState: loadSeenNavState('usr_tranlamphuongnhi', storage),
  });
  assert.equal(otherUserUnread.mailbox, 2);
  assert.equal(otherUserUnread.chat, 100);

  console.log('ALL CORE TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
