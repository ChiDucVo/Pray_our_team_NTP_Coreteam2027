import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executeLocalAction, resetLocalDemoDb } from '../src/services/localStoreBackend.js';
import { createGasTestSandbox } from './gasTestSandbox.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(String(k), String(v)),
    removeItem: (k) => map.delete(String(k)),
  };
}

function bootstrapPushSandbox(extraProps = {}) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const sb = createGasTestSandbox({
    FCM_PROJECT_ID: 'pray-team-test-2027',
    FCM_WEB_API_KEY: 'AIzaSyTestPublicWebApiKeyOnly',
    FCM_WEB_AUTH_DOMAIN: 'pray-team-test-2027.firebaseapp.com',
    FCM_WEB_STORAGE_BUCKET: 'pray-team-test-2027.firebasestorage.app',
    FCM_WEB_MESSAGING_SENDER_ID: '123456789012',
    FCM_WEB_APP_ID: '1:123456789012:web:abcdef123456',
    FCM_VAPID_KEY: 'BTestVapidPublicKeyForStagingVerificationOnly',
    FCM_SA_CLIENT_EMAIL: 'firebase-adminsdk-test@pray-team-test-2027.iam.gserviceaccount.com',
    FCM_SA_PRIVATE_KEY: privateKey,
    ...extraProps,
  });

  sb.sandbox.runMigrationExecute();

  const adminLogin = sb.callDoPost('login', '', { username: 'admin', password: '123456' });
  const ducLogin = sb.callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  const nhiLogin = sb.callDoPost('login', '', {
    username: 'tranlamphuongnhi',
    password: '123456',
  });

  assert.equal(adminLogin.ok, true);
  assert.equal(ducLogin.ok, true);
  assert.equal(nhiLogin.ok, true);

  return {
    ...sb,
    publicKey,
    tokens: {
      admin: adminLogin.token,
      duc: ducLogin.token,
      nhi: nhiLogin.token,
    },
    users: {
      admin: adminLogin.user,
      duc: ducLogin.user,
      nhi: nhiLogin.user,
    },
  };
}

function getSheetRows(sb, sheetName) {
  const sh = sb.activeSs.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return [];
  const vals = sh.getDataRange().getValues();
  const headers = vals[0];
  return vals.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

describe('V2.1.0 Mobile Web Push Notifications Suite', () => {
  it('1. Additive schema migration creates empty Push sheets with zero historical push backfill', () => {
    const sb = createGasTestSandbox();
    sb.sandbox.runMigrationExecute();

    // Seed historical Notifications row BEFORE re-running migration check
    const notifSheet = sb.activeSs.getSheetByName('Notifications');
    const headers = notifSheet.getDataRange().getValues()[0];
    const row = headers.map((h) => {
      if (h === 'notifId') return 'ntf_hist_001';
      if (h === 'recipientId') return 'ALL';
      if (h === 'category') return 'group';
      if (h === 'type') return 'new_prayer';
      if (h === 'title') return 'Old Historical Prayer';
      if (h === 'createdAt') return '2026-01-01T00:00:00.000Z';
      return '';
    });
    notifSheet.appendRow(row);

    const migReport = sb.sandbox.runMigrationExecute();
    assert.equal(migReport.pushSchemaReady, true);
    assert.equal(migReport.historicalPushBackfilled, 0);

    // Push sheets exist and PushOutbox contains 0 historical rows
    assert.ok(sb.activeSs.getSheetByName('PushDevices'));
    assert.ok(sb.activeSs.getSheetByName('PushPreferences'));
    assert.ok(sb.activeSs.getSheetByName('PushOutbox'));
    assert.equal(getSheetRows(sb, 'PushOutbox').length, 0);

    // Ensure bootstrap & syncDelta do NOT bloat with push tables
    const login = sb.callDoPost('login', '', { username: 'vochiduc', password: '123456' });
    const boot = sb.callDoPost('bootstrap', login.token, {});
    assert.equal(boot.ok, true);
    assert.equal(boot.pushDevices, undefined);
    assert.equal(boot.pushOutbox, undefined);
    assert.equal(boot.PushDevices, undefined);
  });

  it('2. Defaults turn Daily Devotion and Check-in OFF; settings never leak FCM private credentials', () => {
    const sb = bootstrapPushSandbox();
    const res = sb.callDoPost('getPushSettings', sb.tokens.duc, { deviceId: 'dev_duc_1' });
    assert.equal(res.ok, true);
    assert.equal(res.config.configured, true);
    assert.equal(res.config.serverReady, true);
    assert.equal(res.preferences.prefDailyDevotion, false);
    assert.equal(res.preferences.prefCheckIn, false);
    assert.equal(res.preferences.prefNewPrayer, true);
    assert.equal(res.preferences.prefPrivateEncouragement, true);

    const serialized = JSON.stringify(res);
    assert.equal(serialized.includes('BEGIN PRIVATE KEY'), false);
    assert.equal(serialized.includes('firebase-adminsdk-test'), false);
  });

  it('3. Enqueues all supported event notifications strictly excluding self and honoring default OFF toggles', () => {
    const sb = bootstrapPushSandbox();

    // Register devices for Duc & Nhi
    sb.callDoPost('registerPushDevice', sb.tokens.duc, {
      deviceId: 'dev_duc_phone',
      fcmToken: 'fcm_tok_duc_1',
      platform: 'android',
      browser: 'Chrome Android',
      isPwa: true,
    });
    sb.callDoPost('registerPushDevice', sb.tokens.nhi, {
      deviceId: 'dev_nhi_phone',
      fcmToken: 'fcm_tok_nhi_1',
      platform: 'ios',
      browser: 'Safari PWA (iOS)',
      isPwa: true,
    });

    // A) Duc submits an anonymous prayer -> Nhi queued, Duc NOT self-notified; NO UrlFetch inside savePost lock
    const pRes = sb.callDoPost('savePost', sb.tokens.duc, {
      clientMutationId: 'mut_p1',
      postType: 'prayer',
      subjectScope: 'personal',
      anonymous: true,
      title: 'Bệnh tình gia đình rất riêng tư',
      content: 'Chi tiết riêng tư cần cầu nguyện không nên hiện trên màn hình khóa.',
      tags: ['Sức khỏe'],
      isUrgent: true,
      isDraft: false,
    });
    assert.equal(pRes.ok, true);
    assert.equal(pRes.pushQueued, true);
    assert.equal(sb.fetchCalls.length, 0);

    // Check-in by Duc while Nhi has prefCheckIn=false -> NO push for Nhi
    const chk1 = sb.callDoPost('manualCheckIn', sb.tokens.duc, {
      clientMutationId: 'mut_chk1',
      mood: 'Bình an 🌸',
      note: 'Hôm nay bình an',
    });
    assert.equal(chk1.ok, true);

    // Daily devotion by Admin while both have prefDailyDevotion=false -> NO push queued
    const devRes = sb.callDoPost('adminSaveDevotion', sb.tokens.admin, {
      dateKey: sb.callDoPost('getSession', sb.tokens.admin, {}).todayKey,
      title: 'Lời Chúa hôm nay',
      verseRef: 'Thi-thiên 23:1',
      verseText: 'Đức Giê-hô-va là Đấng chăn giữ tôi.',
      publishStatus: 'published',
    });
    assert.equal(devRes.ok, true);

    // Opt-in Check-in & Devotion for Nhi, check Nhi's check-in notification triggers after enabling
    sb.callDoPost('savePushPreferences', sb.tokens.nhi, {
      prefCheckIn: true,
      prefDailyDevotion: true,
    });

    // Admin checks in -> NOW Nhi gets member_checkin push
    sb.callDoPost('manualCheckIn', sb.tokens.admin, {
      clientMutationId: 'mut_chk_admin',
      mood: 'Vui mừng',
      note: 'Sẵn sàng',
    });

    // B) Thanksgiving post by Nhi -> Duc queued
    const thRes = sb.callDoPost('savePost', sb.tokens.nhi, {
      clientMutationId: 'mut_th1',
      postType: 'thanksgiving',
      subjectScope: 'group',
      anonymous: false,
      title: 'Tạ ơn Chúa cho kỳ thi tốt đẹp',
      content: 'Cảm tạ Chúa.',
      tags: ['Học tập'],
      isDraft: false,
    });
    assert.equal(thRes.ok, true);

    // C) Nhi prays, reacts, comments on Duc's anonymous prayer -> Duc queued
    const prayerId = pRes.post.postId;
    sb.callDoPost('togglePrayer', sb.tokens.nhi, {
      clientMutationId: 'mut_pry1',
      postId: prayerId,
      desiredState: true,
    });
    sb.callDoPost('setReaction', sb.tokens.nhi, {
      clientMutationId: 'mut_rct1',
      postId: prayerId,
      icon: '🙏',
    });
    const cmtRes = sb.callDoPost('addComment', sb.tokens.nhi, {
      clientMutationId: 'mut_cmt1',
      postId: prayerId,
      content: 'Em đang cầu nguyện cho anh nha.',
    });
    assert.equal(cmtRes.ok, true);
    const parentCommentId = cmtRes.createdCommentId;

    // Duc (anonymous author) replies -> Nhi gets comment_reply without revealing Duc's real identity
    const repRes = sb.callDoPost('addComment', sb.tokens.duc, {
      clientMutationId: 'mut_rep1',
      postId: prayerId,
      parentCommentId,
      asAnonymousAuthor: true,
      content: 'Cảm ơn em rất nhiều.',
    });
    assert.equal(repRes.ok, true);

    // Private encouragement by Nhi -> ONLY Duc receives it (strict privacy!)
    const encRes = sb.callDoPost('sendEncouragement', sb.tokens.nhi, {
      clientMutationId: 'mut_enc1',
      postId: prayerId,
      message: 'Tin nhắn riêng tư bí mật chỉ tác giả được đọc!',
      hideSenderName: true,
    });
    assert.equal(encRes.ok, true);

    // Prayer answered -> Nhi receives prayer_answered
    sb.callDoPost('changePrayerStatus', sb.tokens.duc, {
      clientMutationId: 'mut_ans1',
      postId: prayerId,
      status: 'answered',
      answeredNote: 'Chúa đã nhậm lời!',
      answeredDate: '2026-12-22',
    });

    const outbox = getSheetRows(sb, 'PushOutbox');
    const typesByRec = (uid) =>
      outbox.filter((r) => r.recipientId === uid).map((r) => r.type);

    // Duc never self-notified; Duc receives Nhi's events
    assert.ok(typesByRec(sb.users.duc.userId).includes('new_thanksgiving'));
    assert.ok(typesByRec(sb.users.duc.userId).includes('prayed_for_you'));
    assert.ok(typesByRec(sb.users.duc.userId).includes('post_reaction'));
    assert.ok(typesByRec(sb.users.duc.userId).includes('letter_comment'));
    assert.ok(typesByRec(sb.users.duc.userId).includes('private_encouragement'));
    assert.equal(typesByRec(sb.users.duc.userId).includes('new_prayer'), false);

    // Nhi receives Duc's events + Admin check-in (after opt-in), NOT Duc's pre-opt-in check-in or pre-opt-in devotion
    assert.ok(typesByRec(sb.users.nhi.userId).includes('new_prayer'));
    assert.ok(typesByRec(sb.users.nhi.userId).includes('comment_reply'));
    assert.ok(typesByRec(sb.users.nhi.userId).includes('prayer_answered'));
    assert.ok(typesByRec(sb.users.nhi.userId).includes('member_checkin'));
    assert.equal(
      outbox.filter((r) => r.type === 'private_encouragement' && r.recipientId !== sb.users.duc.userId)
        .length,
      0
    );

    // Lock-screen privacy: anonymous author name AND sensitive bodies NEVER appear in PushOutbox
    for (const r of outbox) {
      assert.equal(r.body.includes('Tin nhắn riêng tư bí mật'), false);
      assert.equal(r.body.includes('Chi tiết riêng tư cần cầu nguyện'), false);
      assert.equal(r.deepLinkUrl.includes('vochiduc'), false);
      if (r.type === 'new_prayer' || r.type === 'comment_reply') {
        assert.equal(r.title.includes('Võ Chí Đức'), false);
        assert.equal(r.body.includes('Võ Chí Đức'), false);
      }
    }

    // Comment deep-link metadata is safe and present
    const cmtPush = outbox.find((r) => r.type === 'letter_comment');
    assert.ok(cmtPush.commentId);
    assert.ok(cmtPush.deepLinkUrl.includes(`openPost=${prayerId}`));
    assert.ok(cmtPush.deepLinkUrl.includes(`commentId=${cmtPush.commentId}`));

    const encPush = outbox.find((r) => r.type === 'private_encouragement');
    assert.ok(encPush.encouragementId);
    assert.equal(encPush.focus, 'encouragements');
  });

  it('4. Verifies non-blocking RS256 JWT + FCM v1 delivery OUTSIDE ScriptLock, 404 UNREGISTERED cleanup, and retry backoff', () => {
    const sb = bootstrapPushSandbox();
    sb.callDoPost('registerPushDevice', sb.tokens.duc, {
      deviceId: 'dev_good',
      fcmToken: 'tok_good',
    });
    sb.callDoPost('registerPushDevice', sb.tokens.nhi, {
      deviceId: 'dev_dead',
      fcmToken: 'tok_dead_404',
    });
    // Also add 2nd device for Nhi that simulates transient 503
    sb.callDoPost('registerPushDevice', sb.tokens.nhi, {
      deviceId: 'dev_retry',
      fcmToken: 'tok_retry_503',
    });

    // Duc posts public group prayer -> enqueues for BOTH of Nhi's devices (multi-device!)
    sb.callDoPost('savePost', sb.tokens.duc, {
      clientMutationId: 'mut_multi',
      postType: 'prayer',
      subjectScope: 'group',
      anonymous: false,
      title: 'Cầu nguyện cho kế hoạch quý mới',
      content: 'Nội dung.',
      tags: ['Công việc'],
      isDraft: false,
    });

    // Add a group thanksgiving -> ALSO test success token + JWT verification
    sb.callDoPost('savePost', sb.tokens.nhi, {
      clientMutationId: 'mut_good_tx',
      postType: 'thanksgiving',
      subjectScope: 'group',
      anonymous: false,
      title: 'Tạ ơn cùng cả nhóm',
      content: 'Cảm tạ.',
      tags: [],
      isDraft: false,
    });

    // Mock OAuth JWT signature verifier + selective FCM HTTP responses
    let verifiedJwt = false;
    sb.setFetchHandler((url, reqOpts) => {
      if (url.includes('oauth2.googleapis.com/token')) {
        const assertion = String(reqOpts.payload?.assertion || '');
        const parts = assertion.split('.');
        assert.equal(parts.length, 3);
        const verifier = crypto.createVerify('RSA-SHA256');
        verifier.update(`${parts[0]}.${parts[1]}`);
        const sigBuf = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        verifiedJwt = verifier.verify(sb.publicKey, sigBuf);
        return {
          code: 200,
          text: JSON.stringify({ access_token: 'real_signed_access_tok', expires_in: 3600 }),
        };
      }
      if (url.includes('fcm.googleapis.com/v1/projects/pray-team-test-2027/messages:send')) {
        const body = JSON.parse(reqOpts.payload);
        const tok = body.message.token;
        if (tok === 'tok_dead_404') {
          return {
            code: 404,
            text: JSON.stringify({
              error: {
                code: 404,
                message: 'Requested entity was not found.',
                status: 'NOT_FOUND',
              },
            }),
          };
        }
        if (tok === 'tok_retry_503') {
          return {
            code: 503,
            text: JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE' } }),
          };
        }
        return {
          code: 200,
          text: JSON.stringify({ name: 'projects/pray-team-test-2027/messages/fcm_ok_123' }),
        };
      }
      return { code: 500, text: 'Unexpected URL' };
    });

    const dispatchRes = sb.callDoPost('processPushOutbox', sb.tokens.admin, {});
    assert.equal(dispatchRes.ok, true);
    assert.equal(verifiedJwt, true, 'OAuth JWT must be validly signed with RS256');
    assert.equal(dispatchRes.sent, 1);
    assert.equal(dispatchRes.retrying, 1);
    assert.equal(dispatchRes.permanentFailed, 1);

    // STRICT CHECK: ZERO HTTP calls made while ScriptLock was held!
    assert.ok(sb.fetchCalls.length >= 2);
    for (const fc of sb.fetchCalls) {
      assert.equal(
        fc.lockDepthAtCall,
        0,
        `UrlFetchApp (${fc.url}) MUST NEVER be called while ScriptLock is active!`
      );
    }

    // Verify 404 UNREGISTERED deactivated `dev_dead` automatically, while `dev_retry` stayed active & backed off
    const devs = getSheetRows(sb, 'PushDevices');
    const deadDev = devs.find((d) => d.deviceId === 'dev_dead');
    const retryDev = devs.find((d) => d.deviceId === 'dev_retry');
    assert.equal(deadDev.isActive, false);
    assert.equal(deadDev.lastError, 'UNREGISTERED');
    assert.equal(retryDev.isActive, true);

    const outbox = getSheetRows(sb, 'PushOutbox');
    const retryRow = outbox.find((r) => r.deviceId === 'dev_retry');
    assert.equal(retryRow.status, 'retrying');
    assert.equal(Number(retryRow.retryCount), 1);
    assert.ok(new Date(retryRow.nextAttemptAt).getTime() > Date.now());

    // Calling processPushOutbox immediately before backoff expires does NOT re-send retryRow yet
    const immediateSecondRun = sb.callDoPost('processPushOutbox', sb.tokens.admin, {});
    assert.equal(immediateSecondRun.processed, 0);
  });

  it('5. Suppresses rapid reaction spam via collapseTag cooldown while preserving notification history', () => {
    const sb = bootstrapPushSandbox();
    sb.callDoPost('registerPushDevice', sb.tokens.duc, {
      deviceId: 'dev_duc',
      fcmToken: 'tok_duc_rct',
    });

    const pRes = sb.callDoPost('savePost', sb.tokens.duc, {
      clientMutationId: 'mut_p_rct',
      postType: 'prayer',
      subjectScope: 'group',
      anonymous: false,
      title: 'Bài test reaction',
      content: 'Nội dung',
      isDraft: false,
    });
    const postId = pRes.post.postId;

    // Nhi reacts, then Admin also reacts quickly to same post
    sb.callDoPost('setReaction', sb.tokens.nhi, {
      clientMutationId: 'mut_r1',
      postId,
      icon: '❤️',
    });
    sb.callDoPost('setReaction', sb.tokens.admin, {
      clientMutationId: 'mut_r2',
      postId,
      icon: '🙏',
    });

    const notifs = getSheetRows(sb, 'Notifications').filter(
      (n) => n.type === 'post_reaction' && n.refLetterId === postId
    );
    const reactionPushes = getSheetRows(sb, 'PushOutbox').filter(
      (r) => r.type === 'post_reaction' && r.postId === postId
    );
    assert.equal(notifs.length, 2, 'In-app notification history keeps both reactions');
    assert.equal(reactionPushes.length, 1, 'PushOutbox collapses back-to-back reactions per post/device');
    assert.equal(reactionPushes[0].collapseTag, `react_${postId}`);
  });

  it('6. Enforces Quiet Hours (DND), RBAC on test/unregister, and cross-user isolation on account switch/logout/password reset', () => {
    const sb = bootstrapPushSandbox();
    sb.callDoPost('registerPushDevice', sb.tokens.duc, {
      deviceId: 'shared_browser_dev',
      fcmToken: 'shared_fcm_token_abc',
    });

    // RBAC: Nhi CANNOT send test push to Duc's device or unregister Duc's device
    const badTest = sb.callDoPost('sendTestPush', sb.tokens.nhi, {
      deviceId: 'shared_browser_dev',
    });
    assert.equal(badTest.ok, false);
    assert.equal(badTest.code, 'FORBIDDEN');

    const badUnreg = sb.callDoPost('unregisterPushDevice', sb.tokens.nhi, {
      deviceId: 'shared_browser_dev',
    });
    assert.equal(badUnreg.ok, false);
    assert.equal(badUnreg.code, 'FORBIDDEN');

    // Account switch on SAME fcmToken: Nhi logs in on same device & registers same fcmToken -> revokes Duc's binding
    sb.callDoPost('registerPushDevice', sb.tokens.nhi, {
      deviceId: 'shared_browser_dev',
      fcmToken: 'shared_fcm_token_abc',
    });
    const devsAfterSwitch = getSheetRows(sb, 'PushDevices');
    const activeRows = devsAfterSwitch.filter((d) => d.isActive === true);
    assert.equal(activeRows.length, 1);
    assert.equal(activeRows[0].userId, sb.users.nhi.userId);

    // DND check directly around Asia/Ho_Chi_Minh overnight & active window
    assert.equal(
      sb.sandbox.isWithinDndWindow_(
        { dndEnabled: true, dndStart: '22:00', dndEnd: '07:00' },
        new Date('2026-12-22T16:30:00.000Z') // 23:30 VN time
      ),
      true
    );
    assert.equal(
      sb.sandbox.isWithinDndWindow_(
        { dndEnabled: true, dndStart: '22:00', dndEnd: '07:00' },
        new Date('2026-12-22T05:00:00.000Z') // 12:00 VN time
      ),
      false
    );

    // Active window matching current time suppresses push enqueue while keeping Notification
    const vnNow = sb.sandbox.getVietnamHhMm_(new Date());
    const [hh, mm] = vnNow.split(':').map(Number);
    const totalMin = hh * 60 + mm;
    const fmt = (m) => {
      const wrapped = ((m % 1440) + 1440) % 1440;
      return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
    };
    sb.callDoPost('savePushPreferences', sb.tokens.nhi, {
      dndEnabled: true,
      dndStart: fmt(totalMin - 20),
      dndEnd: fmt(totalMin + 40),
    });

    sb.callDoPost('savePost', sb.tokens.duc, {
      clientMutationId: 'mut_dnd_skip',
      postType: 'prayer',
      subjectScope: 'group',
      anonymous: false,
      title: 'Test DND quiet hours',
      content: 'Nội dung',
      isDraft: false,
    });
    assert.equal(
      getSheetRows(sb, 'PushOutbox').filter((r) => r.recipientId === sb.users.nhi.userId).length,
      0
    );

    // Logout revokes Nhi's device cleanly
    sb.callDoPost('logout', sb.tokens.nhi, { deviceId: 'shared_browser_dev' });
    assert.equal(getSheetRows(sb, 'PushDevices').filter((d) => d.isActive === true).length, 0);

    // Register Duc device again -> changePassword revokes ALL push devices for Duc
    const ducLogin2 = sb.callDoPost('login', '', { username: 'vochiduc', password: '123456' });
    sb.callDoPost('registerPushDevice', ducLogin2.token, {
      deviceId: 'dev_duc_pw',
      fcmToken: 'tok_duc_pw',
    });
    const pwRes = sb.callDoPost('changePassword', ducLogin2.token, {
      currentPassword: '123456',
      newPassword: 'ducnewpassword',
    });
    assert.equal(pwRes.ok, true);
    assert.equal(getSheetRows(sb, 'PushDevices').filter((d) => d.isActive === true).length, 0);
  });

  it('7. Local Demo parity handles device registration, defaults, RBAC, and test push without backend', async () => {
    const storage = createMemoryStorage();
    resetLocalDemoDb(storage);
    const ducLogin = await executeLocalAction('login', '', { username: 'vochiduc', password: '123456' }, storage);
    const nhiLogin = await executeLocalAction('login', '', { username: 'tranlamphuongnhi', password: '123456' }, storage);
    assert.equal(ducLogin.ok, true);

    const regRes = await executeLocalAction(
      'registerPushDevice',
      ducLogin.token,
      { deviceId: 'local_d1', fcmToken: 'local_tok_1', platform: 'desktop', browser: 'Chrome' },
      storage
    );
    assert.equal(regRes.ok, true);
    assert.equal(regRes.devices.length, 1);
    assert.equal(regRes.preferences.prefCheckIn, false);
    assert.equal(regRes.preferences.prefDailyDevotion, false);

    const testPushRes = await executeLocalAction('sendTestPush', ducLogin.token, { deviceId: 'local_d1' }, storage);
    assert.equal(testPushRes.ok, true);
    assert.equal(testPushRes.localSimulated, true);

    const forbidUnreg = await executeLocalAction(
      'unregisterPushDevice',
      nhiLogin.token,
      { deviceId: 'local_d1' },
      storage
    );
    assert.equal(forbidUnreg.ok, false);
  });

  it('8. Single unified Service Worker integrity check (no conflicting firebase-messaging-sw.js)', () => {
    const swPath = path.resolve(__dirname, '..', 'public', 'sw.js');
    const conflictingSwPath = path.resolve(__dirname, '..', 'public', 'firebase-messaging-sw.js');
    assert.equal(fs.existsSync(swPath), true);
    assert.equal(fs.existsSync(conflictingSwPath), false);
    const swSource = fs.readFileSync(swPath, 'utf8');
    assert.ok(swSource.includes("addEventListener('push'"));
    assert.ok(swSource.includes("addEventListener('notificationclick'"));
    assert.ok(swSource.includes('FCM_PUSH_FOREGROUND'));
    assert.ok(swSource.includes('NOTIFICATION_DEEP_LINK'));
    assert.ok(swSource.includes('./icon-192.png'));
    assert.equal(swSource.includes('favicon.svg'), false);
    assert.equal(swSource.includes('firebase-messaging-sw'), false);
    assert.equal(fs.existsSync(path.resolve(__dirname, '..', 'public', 'icon-192.png')), true);
    assert.equal(fs.existsSync(path.resolve(__dirname, '..', 'public', 'apple-touch-icon.png')), true);
  });

  it('9. Login and bootstrap preload non-secret pushConfig without leaking private credentials', () => {
    const sb = bootstrapPushSandbox();
    const loginRes = sb.callDoPost('login', '', { username: 'vochiduc', password: '123456' });
    assert.equal(loginRes.ok, true);
    assert.equal(loginRes.pushConfig?.configured, true);
    assert.equal(loginRes.pushConfig?.webConfig?.projectId, 'pray-team-test-2027');
    assert.ok(loginRes.pushConfig?.vapidKey);

    const bootRes = sb.callDoPost('bootstrap', loginRes.token, {});
    assert.equal(bootRes.ok, true);
    assert.equal(bootRes.pushConfig?.configured, true);
    assert.equal(bootRes.pushConfig?.webConfig?.appId, '1:123456789012:web:abcdef123456');

    const serialized = JSON.stringify({ loginRes, bootRes });
    assert.equal(serialized.includes('BEGIN PRIVATE KEY'), false);
    assert.equal(serialized.includes('firebase-adminsdk-test'), false);
  });

  it('10. Samsung Chrome/Internet detection, in-app WebView block, per-URL cache, and loading guard work', async () => {
    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;
    const prevNotification = globalThis.Notification;
    try {
      const storage = createMemoryStorage();
      const fp = await import('../src/services/firebasePush.js');

      const mockEnv = (ua, extraWin = {}) => {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: {
            localStorage: storage,
            PushManager: function () {},
            matchMedia: () => ({ matches: false }),
            ...extraWin,
          },
        });
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: {
            userAgent: ua,
            platform: 'Linux armv81',
            maxTouchPoints: 5,
            serviceWorker: {},
          },
        });
        Object.defineProperty(globalThis, 'Notification', {
          configurable: true,
          value: { permission: 'default' },
        });
      };

      // Samsung Galaxy Chrome Android
      mockEnv(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
      );
      const chromeCaps = fp.detectPushCapabilities();
      assert.equal(chromeCaps.supported, true);
      assert.equal(chromeCaps.inAppBrowserBlocked, false);
      assert.equal(chromeCaps.browser, 'Chrome Android');

      // Samsung Internet Browser
      mockEnv(
        'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36'
      );
      const samsungCaps = fp.detectPushCapabilities();
      assert.equal(samsungCaps.supported, true);
      assert.equal(samsungCaps.browser, 'Samsung Internet');

      // Android Messenger / Zalo / WebView
      mockEnv(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
      );
      const wvCaps = fp.detectPushCapabilities();
      assert.equal(wvCaps.supported, false);
      assert.equal(wvCaps.inAppBrowserBlocked, true);

      // Per-GAS-URL cache isolation & invalidation
      const sampleCfg = {
        configured: true,
        serverReady: true,
        webConfig: { projectId: 'p1', apiKey: 'k1', senderId: 's1', messagingSenderId: 's1', appId: 'a1' },
        vapidKey: 'VAPID_1',
      };
      fp.setCachedPushPublicConfig('https://script.google.com/macros/s/PROD/exec', sampleCfg);
      assert.equal(
        fp.getCachedPushPublicConfig('https://script.google.com/macros/s/PROD/exec')?.vapidKey,
        'VAPID_1'
      );
      assert.equal(
        fp.getCachedPushPublicConfig('https://script.google.com/macros/s/STAGING/exec'),
        null
      );
      fp.setCachedPushPublicConfig('https://script.google.com/macros/s/PROD/exec', { configured: false });
      assert.equal(
        fp.getCachedPushPublicConfig('https://script.google.com/macros/s/PROD/exec'),
        null
      );

      // NotificationSettingsPanel prevents click before initial config finishes loading
      const panelSrc = fs.readFileSync(
        path.resolve(__dirname, '..', 'src', 'components', 'NotificationSettingsPanel.jsx'),
        'utf8'
      );
      assert.ok(panelSrc.includes('waitingInitialConfig'));
      assert.ok(panelSrc.includes('disabled={subscribing || !caps.supported || waitingInitialConfig}'));
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNavigator });
      Object.defineProperty(globalThis, 'Notification', { configurable: true, value: prevNotification });
    }
  });
});
