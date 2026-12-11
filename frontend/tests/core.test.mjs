import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clearAllAccountScopedLocalData,
  clearLegacyInsecureStorage,
  createMutationId,
  getStoredToken,
  isProductionBuild,
  setDevGasApiUrl,
  setStoredToken,
} from '../src/services/api.js';
import {
  executeLocalAction,
  resetLocalDemoDb,
} from '../src/services/localStoreBackend.js';
import {
  countGraphemes,
  escapeCsvCellSafe,
  getLast7DateKeys,
  getTodayDateKey,
  MAX_NICKNAME_GRAPHEMES,
  normalizeVietnameseSearch,
  sliceGraphemes,
  slugifyVietnameseUsername,
  suggestAvailableUsername,
  validateNickname,
  validateSimplePassword,
} from '../src/utils/text.js';
import { formatBadgeCount } from '../src/utils/unreadBadges.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
    clear() {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
  };
}

test('Nickname grapheme counting enforces < 40 characters including emojis', () => {
  const exact39 = `${'A'.repeat(37)}🙏🌸`;
  assert.equal(countGraphemes(exact39), MAX_NICKNAME_GRAPHEMES);
  assert.equal(validateNickname(exact39).valid, true);

  const over40 = `${'A'.repeat(38)}🙏🌸`;
  assert.equal(countGraphemes(over40), 40);
  assert.equal(validateNickname(over40).valid, false);
  assert.equal(validateNickname('   ').valid, false);
  assert.equal(sliceGraphemes('🙏🌸Võ Chí Đức', 2), '🙏🌸');
});

test('Vietnamese search normalization and safe CSV escaping work accurately', () => {
  assert.equal(normalizeVietnameseSearch('  Đức   Tin & Công Việc  '), 'duc tin & cong viec');
  assert.equal(slugifyVietnameseUsername('Võ Chí Đức'), 'vochiduc');
  assert.equal(slugifyVietnameseUsername('Trần Lâm Phương Nhi'), 'tranlamphuongnhi');
  assert.equal(slugifyVietnameseUsername('Nguyễn Minh Anh'), 'nguyenminhanh');
  assert.equal(slugifyVietnameseUsername('Võ Đức Thành'), 'voducthanh');
  assert.equal(escapeCsvCellSafe('=HYPERLINK("http://evil")'), '"\'=HYPERLINK(""http://evil"")"');
  assert.equal(escapeCsvCellSafe('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(escapeCsvCellSafe('@cmd'), '"\'@cmd"');
  assert.equal(escapeCsvCellSafe('Bình thường'), '"Bình thường"');
});

test('Simple password policy (>=6 chars) and duplicate username suffix suggestions work accurately', () => {
  for (const okPwd of ['123456', '12345678', 'phuongnhi', 'coreteam2027']) {
    assert.equal(validateSimplePassword(okPwd).valid, true, `Should accept "${okPwd}"`);
  }
  for (const badPwd of ['', '123', '12345', 'abcde']) {
    assert.equal(validateSimplePassword(badPwd).valid, false, `Should reject "${badPwd}"`);
  }

  const dup = suggestAvailableUsername('nguyenminhanh', [
    { username: 'nguyenminhanh' },
    { username: 'nguyenminhanh2' },
  ]);
  assert.equal(dup.isDuplicate, true);
  assert.equal(dup.suggestion, 'nguyenminhanh3');

  const uniq = suggestAvailableUsername('voducthanh', [{ username: 'vochiduc' }]);
  assert.equal(uniq.isDuplicate, false);
  assert.equal(uniq.suggestion, 'voducthanh');
});

test('Badge formatting and Vietnam TZ date keys behave cleanly', () => {
  assert.equal(formatBadgeCount(0), '');
  assert.equal(formatBadgeCount(7), '7');
  assert.equal(formatBadgeCount(120), '99+');

  const today = getTodayDateKey();
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  const last7 = getLast7DateKeys();
  assert.equal(last7.length, 7);
});

test('Legacy chat endpoints are cleanly disabled while archiving historical data', async () => {
  const storage = createMemoryStorage();
  storage.setItem(
    'pray_team_local_db_v1',
    JSON.stringify({
      chatMessages: [{ msgId: 'old_1', content: 'Tin nhắn lịch sử' }],
      memes: [{ memeId: 'm_1', title: 'Old meme' }],
    })
  );
  resetLocalDemoDb(storage);

  const loginRes = await executeLocalAction(
    'login',
    '',
    { username: 'admin', password: '123456' },
    storage
  );
  assert.equal(loginRes.ok, true);
  assert.equal(loginRes.user.role, 'admin');

  const disabledActions = [
    'sendChatMessage',
    'toggleChatReaction',
    'addMeme',
    'adminDeleteChatMessage',
    'adminDeleteMeme',
  ];
  for (const act of disabledActions) {
    const res = await executeLocalAction(act, loginRes.token, {}, storage);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'FEATURE_DISABLED');
  }

  const boot = await executeLocalAction('bootstrap', loginRes.token, { limit: 15 }, storage);
  assert.equal(boot.ok, true);
  assert.equal('chatMessages' in boot, false);
  assert.equal('memes' in boot, false);
});

test('Storage hygiene wipes legacy credential caches without leaving plaintext passwords', () => {
  const mem = createMemoryStorage();
  globalThis.window = {
    location: { search: '' },
    localStorage: mem,
  };
  globalThis.localStorage = mem;

  mem.setItem('pray_team_remembered_account', JSON.stringify({ username: 'admin', password: '123' }));
  mem.setItem('pray_team_gas_url_override', 'https://evil.example.com/exec');
  clearLegacyInsecureStorage();
  assert.equal(mem.getItem('pray_team_remembered_account'), null);

  setStoredToken('tok_abc');
  assert.equal(getStoredToken(), 'tok_abc');
  assert.equal(isProductionBuild(), false);
  setDevGasApiUrl('https://script.google.com/macros/s/test/exec');
  clearAllAccountScopedLocalData('usr_1');
  assert.equal(getStoredToken(), '');
  assert.match(createMutationId(), /^mut_/);

  delete globalThis.window;
  delete globalThis.localStorage;
});
