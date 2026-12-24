/**
 * Pray For Our Team 2027 — Google Apps Script Backend (v2.0)
 * Core Architecture: Google Sheets + CacheService + Narrow ScriptLock + Delta Sync + Idempotent Mutations
 * Legacy ChatMessages & Memes remain archived on Sheets/Drive without active reads/writes.
 */

var APP_MIN_VERSION = '2.0.0';
var DEFAULT_PAGE_SIZE = 15;
var COMMENT_PAGE_SIZE = 20;
var NOTIF_PAGE_SIZE = 30;
var REACTION_ICONS = ['❤️', '🙏', '🤗', '🙌', '🕊️', '🌸'];
var LEGACY_REACTION_MAP = {
  '🫂': '🤗',
  '💪': '🙌',
  '😭': '❤️',
  '✨': '🙌',
};

var SHEET_SCHEMAS = {
  Users: [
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
    'passwordAlgoVersion',
  ],
  Sessions: ['token', 'userId', 'expiresAt', 'createdAt', 'revokedAt'],
  Settings: ['key', 'value'],
  Letters: [
    'letterId',
    'authorId',
    'scope',
    'title',
    'content',
    'tagsJson',
    'isUrgent',
    'status',
    'isDraft',
    'createdAt',
    'updatedAt',
    'postType',
    'anonymous',
    'visibility',
    'answeredAt',
    'closedAt',
    'linkedPrayerId',
    'linkedMilestoneId',
    'revision',
    'searchNorm',
    'deletedAt',
  ],
  PrayerUpdates: [
    'updateId',
    'postId',
    'authorId',
    'eventType',
    'content',
    'milestoneAt',
    'createdAt',
    'revision',
  ],
  LetterPrayers: ['id', 'letterId', 'userId', 'createdAt', 'revision'],
  ThanksgivingParticipation: ['id', 'postId', 'userId', 'createdAt', 'revision'],
  PostReactions: ['id', 'postId', 'userId', 'icon', 'updatedAt', 'revision'],
  LetterComments: [
    'id',
    'letterId',
    'authorId',
    'content',
    'asAnonymousAuthor',
    'createdAt',
    'parentCommentId',
    'updatedAt',
    'deletedAt',
    'revision',
  ],
  LetterEncouragements: [
    'id',
    'letterId',
    'senderId',
    'type',
    'icon',
    'message',
    'hideSenderName',
    'createdAt',
    'revision',
  ],
  Bookmarks: ['id', 'userId', 'postId', 'createdAt', 'revision'],
  CheckIns: ['id', 'userId', 'dateKey', 'mood', 'note', 'checkedInAt', 'revision'],
  DailyDevotions: [
    'devotionId',
    'dateKey',
    'title',
    'verseRef',
    'verseText',
    'translation',
    'blessing',
    'sourceNote',
    'publishStatus',
    'authorId',
    'createdAt',
    'updatedAt',
    'revision',
  ],
  YearSummaries: [
    'year',
    'closingReflection',
    'nextYearDirection',
    'publishStatus',
    'updatedBy',
    'updatedAt',
    'revision',
  ],
  Notifications: [
    'notifId',
    'recipientId',
    'category',
    'type',
    'title',
    'body',
    'refLetterId',
    'extraJson',
    'readByJson',
    'createdAt',
    'actorId',
    'eventId',
    'entityType',
    'revision',
  ],
  MutationLedger: ['mutationKey', 'payloadHash', 'responseJson', 'createdAt'],
  SyncRevisions: ['domain', 'revision', 'updatedAt'],
  PushDevices: [
    'deviceId',
    'userId',
    'sessionTokenHash',
    'fcmToken',
    'platform',
    'browser',
    'userAgentShort',
    'isPwa',
    'isActive',
    'permissionState',
    'failCount',
    'lastError',
    'lastActiveAt',
    'createdAt',
    'updatedAt',
  ],
  PushPreferences: [
    'userId',
    'pushEnabled',
    'prefNewPrayer',
    'prefNewThanksgiving',
    'prefPrayerAnswered',
    'prefCommentReply',
    'prefReaction',
    'prefPrayerJoined',
    'prefPrivateEncouragement',
    'prefDailyDevotion',
    'prefCheckIn',
    'dndEnabled',
    'dndStart',
    'dndEnd',
    'updatedAt',
  ],
  PushOutbox: [
    'outboxId',
    'eventId',
    'notifId',
    'recipientId',
    'deviceId',
    'type',
    'category',
    'title',
    'body',
    'deepLinkUrl',
    'postId',
    'commentId',
    'encouragementId',
    'focus',
    'collapseTag',
    'status',
    'retryCount',
    'nextAttemptAt',
    'expiresAt',
    'dedupKey',
    'lockedUntil',
    'lastError',
    'fcmMessageId',
    'createdAt',
    'sentAt',
  ],
  // Legacy Archive Sheets (untouched in normal flows)
  ChatMessages: [
    'msgId',
    'senderId',
    'type',
    'content',
    'driveFileId',
    'mediaUrl',
    'sizeKb',
    'replyToId',
    'reactionsJson',
    'createdAt',
  ],
  Memes: ['memeId', 'title', 'driveFileId', 'mediaUrl', 'sizeKb', 'uploadedBy', 'createdAt'],
};

var ACTIVE_SHEETS = [
  'Users',
  'Sessions',
  'Settings',
  'Letters',
  'PrayerUpdates',
  'LetterPrayers',
  'ThanksgivingParticipation',
  'PostReactions',
  'LetterComments',
  'LetterEncouragements',
  'Bookmarks',
  'CheckIns',
  'DailyDevotions',
  'YearSummaries',
  'Notifications',
  'MutationLedger',
  'SyncRevisions',
  'PushDevices',
  'PushPreferences',
  'PushOutbox',
];

var SYNC_DOMAINS = [
  'posts',
  'updates',
  'prayers',
  'thanksgiving',
  'reactions',
  'comments',
  'encouragements',
  'bookmarks',
  'checkIns',
  'devotions',
  'notifications',
  'members',
  'settings',
];

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'health';
    if (action === 'health') {
      ensureSchemaV2Ready_();
      return jsonResponse_({
        ok: true,
        service: 'Pray For Our Team GAS Backend',
        version: APP_MIN_VERSION,
        todayKey: getTodayDateKey_(),
        timestamp: new Date().toISOString(),
      });
    }
    return jsonResponse_({ ok: false, code: 'BAD_REQUEST', error: 'Use POST.' });
  } catch (err) {
    return jsonResponse_({ ok: false, code: 'INTERNAL_ERROR', error: err.message || String(err) });
  }
}

function doPost(e) {
  var body = {};
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    body = JSON.parse(raw);
  } catch (parseErr) {
    return jsonResponse_({ ok: false, code: 'INVALID_JSON', error: 'Dữ liệu JSON không hợp lệ.' });
  }

  var action = String(body.action || '');
  var token = String(body.token || '');
  var payload = body.payload || {};

  // Legacy Chat Cutover (Mục 03)
  var disabledChatActions = {
    sendChatMessage: true,
    toggleChatReaction: true,
    addMeme: true,
    adminDeleteChatMessage: true,
    adminDeleteMeme: true,
  };
  if (disabledChatActions[action]) {
    return jsonResponse_({
      ok: false,
      code: 'FEATURE_DISABLED',
      minAppVersion: APP_MIN_VERSION,
      error: 'Tính năng Chat tổng đã được đóng trong phiên bản mới. Vui lòng cập nhật ứng dụng.',
    });
  }

  var ctx = createRequestContext_();
  try {
    ensureSchemaV2Ready_();
    var result = dispatchAction_(ctx, action, token, payload);
    return jsonResponse_(Object.assign({ ok: true, minAppVersion: APP_MIN_VERSION }, result));
  } catch (err) {
    var code = err.code || 'APP_ERROR';
    return jsonResponse_({
      ok: false,
      code: code,
      error: err.message || String(err),
    });
  }
}

function createRequestContext_() {
  return {
    ss: null,
    sheets: {},
    tables: {},
    settings: null,
    revisions: null,
  };
}

function makeError_(message, code) {
  var err = new Error(message);
  err.code = code || 'APP_ERROR';
  return err;
}

function dispatchAction_(ctx, action, token, payload) {
  if (action === 'health') {
    return { status: 'healthy', todayKey: getTodayDateKey_(), timestamp: new Date().toISOString() };
  }
  if (action === 'login') {
    return handleLogin_(ctx, payload);
  }
  if (action === 'logout') {
    return handleLogout_(ctx, token, payload);
  }

  var me = requireAuth_(ctx, token);

  switch (action) {
    case 'getSession':
      return {
        user: sanitizeSelfUser_(me),
        settings: getSettingsMap_(ctx),
        todayKey: getTodayDateKey_(),
        pushConfig: getPushPublicConfig_(),
      };
    case 'bootstrap':
      return handleBootstrap_(ctx, me, payload);
    case 'syncDelta':
      return handleSyncDelta_(ctx, me, payload);
    case 'getPosts':
      return handleGetPosts_(ctx, me, payload);
    case 'getPostDetail':
      return handleGetPostDetail_(ctx, me, payload);
    case 'getComments':
      return handleGetComments_(ctx, me, payload);
    case 'searchPosts':
      return handleSearchPosts_(ctx, me, payload);
    case 'getYearSummary':
      return handleGetYearSummary_(ctx, me, payload);
    case 'getDevotions':
      return handleGetDevotions_(ctx, me, payload);
    case 'getNotifications':
      return handleGetNotifications_(ctx, me, payload);

    // Mutations (idempotent & narrow lock)
    case 'completeOnboarding':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleUpdateProfile_(ctx, me, payload, true);
      });
    case 'updateProfile':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleUpdateProfile_(ctx, me, payload, false);
      });
    case 'changePassword':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleChangePassword_(ctx, me, payload);
      });
    case 'savePost':
    case 'saveLetter':
      return withIdempotentLock_(ctx, me, 'savePost', payload, function () {
        return handleSavePost_(ctx, me, payload);
      });
    case 'deletePost':
    case 'deleteMyLetter':
      return withIdempotentLock_(ctx, me, 'deletePost', payload, function () {
        return handleDeletePost_(ctx, me, payload, false);
      });
    case 'addPrayerUpdate':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAddPrayerUpdate_(ctx, me, payload);
      });
    case 'changePrayerStatus':
    case 'markLetterAnswered':
      return withIdempotentLock_(ctx, me, 'changePrayerStatus', payload, function () {
        return handleChangePrayerStatus_(ctx, me, payload, action === 'markLetterAnswered');
      });
    case 'togglePrayer':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleTogglePrayer_(ctx, me, payload);
      });
    case 'toggleThanksgivingParticipation':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleToggleThanksgivingParticipation_(ctx, me, payload);
      });
    case 'setReaction':
    case 'toggleReaction':
      return withIdempotentLock_(ctx, me, 'setReaction', payload, function () {
        return handleSetReaction_(ctx, me, payload, action === 'toggleReaction');
      });
    case 'addComment':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAddComment_(ctx, me, payload);
      });
    case 'editComment':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleEditComment_(ctx, me, payload);
      });
    case 'deleteComment':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleDeleteComment_(ctx, me, payload);
      });
    case 'sendEncouragement':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleSendEncouragement_(ctx, me, payload);
      });
    case 'toggleBookmark':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleToggleBookmark_(ctx, me, payload);
      });
    case 'manualCheckIn':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleManualCheckIn_(ctx, me, payload);
      });
    case 'markNotificationsRead':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleMarkNotificationsRead_(ctx, me, payload);
      });
    case 'getPushSettings':
      return handleGetPushSettings_(ctx, me, payload);
    case 'registerPushDevice':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleRegisterPushDevice_(ctx, me, token, payload);
      });
    case 'unregisterPushDevice':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleUnregisterPushDevice_(ctx, me, token, payload);
      });
    case 'savePushPreferences':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleSavePushPreferences_(ctx, me, payload);
      });
    case 'sendTestPush':
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleSendTestPush_(ctx, me, payload);
      });
    case 'processPushOutbox':
      return handleProcessPushOutbox_(ctx, me, payload);

    // Admin endpoints (server-enforced role check)
    case 'adminSaveDevotion':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminSaveDevotion_(ctx, me, payload);
      });
    case 'adminDeleteDevotion':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminDeleteDevotion_(ctx, payload);
      });
    case 'adminSaveYearSummary':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminSaveYearSummary_(ctx, me, payload);
      });
    case 'adminGetFollowUpPosts':
      requireAdmin_(me);
      return handleAdminGetFollowUpPosts_(ctx, me, payload);
    case 'adminExportReport':
      requireAdmin_(me);
      return handleAdminExportReport_(ctx, me, payload);
    case 'adminCreateUser':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminCreateUser_(ctx, payload);
      });
    case 'adminUpdateUser':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminUpdateUser_(ctx, payload);
      });
    case 'adminDeleteUser':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminDeleteUser_(ctx, me, payload);
      });
    case 'adminUpdateSettings':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminUpdateSettings_(ctx, payload);
      });
    case 'adminDeleteLetter':
    case 'adminDeletePost':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, 'adminDeletePost', payload, function () {
        return handleDeletePost_(ctx, me, payload, true);
      });
    case 'adminCleanupTechnicalLogs':
      requireAdmin_(me);
      return withIdempotentLock_(ctx, me, action, payload, function () {
        return handleAdminCleanupTechnicalLogs_(ctx, payload);
      });
default:
      throw makeError_('Hành động không được hỗ trợ: ' + action, 'UNKNOWN_ACTION');
  }
}

/* ========================================================================== */
/* Lock, Idempotency & Revision Helpers                                       */
/* ========================================================================== */

function finalizeLockedMutationResult_(ctx, me, res) {
  if (res && res._deferHydratePostId) {
    var pid = String(res._deferHydratePostId);
    var extra = res._extra || {};
    var hydratedRes = buildSinglePostMutationResult_(ctx, me, pid);
    Object.keys(extra).forEach(function (k) {
      hydratedRes[k] = extra[k];
    });
    if (extra.linkedThanksgivingId) {
      hydratedRes.linkedThanksgivingPost = buildSinglePostMutationResult_(
        ctx,
        me,
        String(extra.linkedThanksgivingId)
      ).post;
    }
    if (ctx && ctx.hasQueuedPush) hydratedRes.pushQueued = true;
    return hydratedRes;
  }
  if (res && typeof res === 'object' && ctx && ctx.hasQueuedPush && res.pushQueued === undefined) {
    res.pushQueued = true;
  }
  return res;
}

function withIdempotentLock_(ctx, me, action, payload, fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (lockErr) {
    throw makeError_(
      'Hệ thống đang bận xử lý nhiều thao tác cùng lúc. Vui lòng thử lại.',
      'BUSY'
    );
  }

  var lockedResult = null;
  try {
    // Invalidate memoized mutable tables inside lock so we read latest committed state
    ctx.tables = {};
    ctx.revisions = null;

    var clientMutationId = String((payload && payload.clientMutationId) || '').trim();
    var mutationKey = clientMutationId ? me.userId + ':' + action + ':' + clientMutationId : '';
    var payloadCopy = Object.assign({}, payload || {});
    delete payloadCopy.clientMutationId;
    var payloadHash = sha256Hex_(JSON.stringify(payloadCopy));

    var mutCacheKey = mutationKey ? 'MUT_' + sha256Hex_(mutationKey).slice(0, 28) : '';
    var cache = CacheService.getScriptCache();

    if (mutationKey) {
      var cachedMut = cache.get(mutCacheKey);
      if (cachedMut) {
        var parsedMut = safeParseJson_(cachedMut, null);
        if (parsedMut) {
          if (String(parsedMut.payloadHash) !== payloadHash) {
            throw makeError_(
              'Yêu cầu trùng mã giao dịch nhưng khác nội dung.',
              'IDEMPOTENCY_CONFLICT'
            );
          }
          lockedResult = parsedMut.response || {};
        }
      }

      if (!lockedResult) {
        var existing = findById_(ctx, 'MutationLedger', 'mutationKey', mutationKey);
        if (existing) {
          if (String(existing.payloadHash) !== payloadHash) {
            throw makeError_(
              'Yêu cầu trùng mã giao dịch nhưng khác nội dung.',
              'IDEMPOTENCY_CONFLICT'
            );
          }
          lockedResult = safeParseJson_(existing.responseJson, {});
        }
      }
    }

    if (!lockedResult) {
      lockedResult = fn();

      if (mutationKey) {
        var respStr = JSON.stringify(lockedResult);
        try {
          if (respStr.length < 85000) {
            cache.put(
              mutCacheKey,
              JSON.stringify({ payloadHash: payloadHash, response: lockedResult }),
              1800
            );
          }
        } catch (ce) {}
        appendRecord_(ctx, 'MutationLedger', {
          mutationKey: mutationKey,
          payloadHash: payloadHash,
          responseJson: respStr,
          createdAt: new Date().toISOString(),
        });
      }

      SpreadsheetApp.flush();
    }
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {
      // Ignore
    }
  }

  return finalizeLockedMutationResult_(ctx, me, lockedResult);
}

function getRevisionsMap_(ctx) {
  if (ctx.revisions) return ctx.revisions;
  var cache = CacheService.getScriptCache();
  var cached = cache.get('SYNC_REVISIONS_V2');
  if (cached) {
    var parsed = safeParseJson_(cached, null);
    if (parsed) {
      ctx.revisions = parsed;
      return parsed;
    }
  }

  var rows = readTable_(ctx, 'SyncRevisions');
  var map = {};
  SYNC_DOMAINS.forEach(function (d) {
    map[d] = 1;
  });
  rows.forEach(function (r) {
    map[String(r.domain)] = Number(r.revision || 1);
  });

  try {
    cache.put('SYNC_REVISIONS_V2', JSON.stringify(map), 30);
  } catch (e) {
    // Ignore cache size error
  }
  ctx.revisions = map;
  return map;
}

function bumpRevision_(ctx, domains) {
  var list = Array.isArray(domains) ? domains : [domains];
  var sheet = getSpreadsheet_(ctx).getSheetByName('SyncRevisions');
  var values = sheet.getDataRange().getValues();
  var now = new Date().toISOString();
  var rowByDomain = {};
  for (var r = 1; r < values.length; r++) {
    rowByDomain[String(values[r][0])] = { rowNum: r + 1, rev: Number(values[r][1] || 1) };
  }

  var map = getRevisionsMap_(ctx);
  list.forEach(function (domain) {
    var nextRev = (map[domain] || 1) + 1;
    map[domain] = nextRev;
    if (rowByDomain[domain]) {
      sheet.getRange(rowByDomain[domain].rowNum, 2, 1, 2).setValues([[nextRev, now]]);
    } else {
      sheet.appendRow([domain, nextRev, now]);
    }
  });

  ctx.revisions = map;
  ctx.tables.SyncRevisions = null;
  var cache = CacheService.getScriptCache();
  try {
    cache.put('SYNC_REVISIONS_V2', JSON.stringify(map), 30);
    if (list.indexOf('settings') !== -1) cache.remove('SETTINGS_V2');
    if (list.indexOf('members') !== -1) bumpAuthEpoch_();
    if (list.indexOf('devotions') !== -1) {
      cache.remove('DEVOTION_TODAY_' + getTodayDateKey_());
    }
  } catch (e) {
    // Ignore
  }
  return map;
}

/* ========================================================================== */
/* Database Setup & Additive Schema Check                                     */
/* ========================================================================== */

function getSpreadsheet_(ctx) {
  if (ctx && ctx.ss) return ctx.ss;
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  var ss = null;
  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
    } catch (e) {
      ss = null;
    }
  }
  if (!ss) {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      props.setProperty('SPREADSHEET_ID', active.getId());
      ss = active;
    } else {
      ss = SpreadsheetApp.create('PrayForOurTeam_Database');
      props.setProperty('SPREADSHEET_ID', ss.getId());
    }
  }
  if (ctx) ctx.ss = ss;
  return ss;
}

function ensureSchemaV2Ready_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA_V2_READY') === 'true') {
    return;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (props.getProperty('SCHEMA_V2_READY') === 'true') {
      return;
    }
    migrateSchemaV2Internal_(false);
    props.setProperty('SCHEMA_V2_READY', 'true');
  } finally {
    lock.releaseLock();
  }
}

/* ========================================================================== */
/* Auth, Security & Profile                                                   */
/* ========================================================================== */

function handleLogin_(ctx, payload) {
  var username = String((payload && payload.username) || '')
    .trim()
    .toLowerCase();
  var password = String((payload && payload.password) || '');
  if (!username || !password) {
    throw makeError_('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.', 'VALIDATION_ERROR');
  }

  // Brute-force protection per username (5 attempts / 5 min)
  var cache = CacheService.getScriptCache();
  var rateKey = 'LOGIN_FAIL_' + sha256Hex_(username).slice(0, 16);
  var failCount = Number(cache.get(rateKey) || 0);
  if (failCount >= 5) {
    throw makeError_(
      'Tài khoản tạm khóa đăng nhập trong 5 phút do nhập sai nhiều lần.',
      'RATE_LIMITED'
    );
  }

  // Always read latest committed Users rows on login so password changes/resets and new accounts apply immediately
  var users = readTable_(ctx, 'Users', true);
  var user = users.find(function (u) {
    return String(u.username || '').toLowerCase() === username;
  });

  if (!user || !toBool_(user.isActive)) {
    cache.put(rateKey, String(failCount + 1), 300);
    throw makeError_('Tên đăng nhập không tồn tại hoặc tài khoản đã bị vô hiệu hóa.', 'AUTH_FAILED');
  }

  if (!verifyPassword_(password, user.passwordHash)) {
    cache.put(rateKey, String(failCount + 1), 300);
    throw makeError_('Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.', 'AUTH_FAILED');
  }

  cache.remove(rateKey);

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (lockErr) {
    throw makeError_(
      'Hệ thống đang bận đăng nhập đồng thời. Vui lòng thử lại sau vài giây.',
      'BUSY'
    );
  }
  try {
    var now = new Date();
    var expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    var token = Utilities.getUuid() + '-' + Utilities.getUuid().slice(0, 12);

    var expIso = expires.toISOString();
    var nowIso = now.toISOString();
    appendRecord_(ctx, 'Sessions', {
      token: token,
      userId: user.userId,
      expiresAt: expIso,
      createdAt: nowIso,
      revokedAt: '',
    });

    var userPatch = {};
    var lastSeenMs = user.lastSeenAt ? new Date(user.lastSeenAt).getTime() : 0;
    if (!lastSeenMs || isNaN(lastSeenMs) || now.getTime() - lastSeenMs > 3600000) {
      userPatch.lastSeenAt = nowIso;
    }
    // Upgrade legacy v1 hash to iterated v2 hash seamlessly without changing user's password
    var upgradedHash = false;
    if (String(user.passwordAlgoVersion || '1') !== '2') {
      userPatch.passwordHash = hashPasswordV2_(password);
      userPatch.passwordAlgoVersion = '2';
      upgradedHash = true;
    }
    if (Object.keys(userPatch).length > 0) {
      updateRecordById_(ctx, 'Users', 'userId', user.userId, userPatch);
      if (userPatch.lastSeenAt) user.lastSeenAt = userPatch.lastSeenAt;
      if (upgradedHash) bumpAuthEpoch_();
      invalidateUsersTableCache_(ctx);
    }
    try {
      CacheService.getScriptCache().put(
        'SESS_' + getAuthEpoch_() + '_' + sha256Hex_(token).slice(0, 24),
        JSON.stringify({ user: user, expiresAt: expIso }),
        180
      );
    } catch (e) {}
    SpreadsheetApp.flush();

    return {
      token: token,
      user: sanitizeSelfUser_(user),
      settings: getSettingsMap_(ctx),
      todayKey: getTodayDateKey_(),
      pushConfig: getPushPublicConfig_(),
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {
      // Ignore
    }
  }
}

function handleLogout_(ctx, token, payload) {
  if (!token) return { loggedOut: true };
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(8000);
    try {
      CacheService.getScriptCache().remove(
        'SESS_' + getAuthEpoch_() + '_' + sha256Hex_(token).slice(0, 24)
      );
    } catch (e) {}
    updateRecordById_(ctx, 'Sessions', 'token', token, {
      revokedAt: new Date().toISOString(),
    });
    deactivatePushDevicesForSession_(ctx, token, payload);
    SpreadsheetApp.flush();
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {
      // Ignore
    }
  }
  return { loggedOut: true };
}

function handleUpdateProfile_(ctx, me, payload, isOnboarding) {
  var displayName = normalizeDisplayName_(payload && payload.displayName);
  var avatarColor = String((payload && payload.avatarColor) || me.avatarColor || '#D66885');
  updateRecordById_(ctx, 'Users', 'userId', me.userId, {
    displayName: displayName,
    needsNicknameSetup: false,
    avatarColor: avatarColor,
  });
  bumpRevision_(ctx, ['members', 'posts', 'comments']);
  var updated = findById_(ctx, 'Users', 'userId', me.userId);
  return {
    user: sanitizeSelfUser_(updated),
    revisions: getRevisionsMap_(ctx),
    onboardingCompleted: isOnboarding,
  };
}

function handleChangePassword_(ctx, me, payload) {
  var currentPassword = String((payload && payload.currentPassword) || '');
  var newPassword = String((payload && payload.newPassword) || '');
  if (!verifyPassword_(currentPassword, me.passwordHash)) {
    throw makeError_('Mật khẩu hiện tại không đúng.', 'AUTH_FAILED');
  }
  if (newPassword.length < 6) {
    throw makeError_('Mật khẩu mới cần tối thiểu 6 ký tự.', 'VALIDATION_ERROR');
  }

  var now = new Date();
  // Revoke all old sessions for this user and issue a fresh token for current device
  revokeAllUserSessions_(ctx, me.userId);

  var newToken = Utilities.getUuid() + '-' + Utilities.getUuid().slice(0, 12);
  appendRecord_(ctx, 'Sessions', {
    token: newToken,
    userId: me.userId,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: now.toISOString(),
    revokedAt: '',
  });

  updateRecordById_(ctx, 'Users', 'userId', me.userId, {
    passwordHash: hashPasswordV2_(newPassword),
    passwordAlgoVersion: '2',
    isDefaultPassword: newPassword === '123456',
  });
  invalidateUsersTableCache_(ctx);
  bumpRevision_(ctx, ['members']);

  var updated = findById_(ctx, 'Users', 'userId', me.userId);
  return { user: sanitizeSelfUser_(updated), newToken: newToken };
}

function revokeAllUserSessions_(ctx, userId) {
  var nowIso = new Date().toISOString();
  var sheet = getSpreadsheet_(ctx).getSheetByName('Sessions');
  if (sheet && sheet.getLastRow() > 1) {
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var colUser = headers.indexOf('userId');
    var colRevoked = headers.indexOf('revokedAt');
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][colUser]) === String(userId) && !values[r][colRevoked]) {
        sheet.getRange(r + 1, colRevoked + 1).setValue(nowIso);
      }
    }
    ctx.tables.Sessions = null;
  }
  deactivateUserPushDevices_(ctx, userId);
  bumpAuthEpoch_();
}

/* ========================================================================== */
/* Bootstrap & Lightweight Delta Sync                                         */
/* ========================================================================== */

function handleBootstrap_(ctx, me, payload) {
  var pageSize = Math.min(30, Math.max(5, Number((payload && payload.limit) || DEFAULT_PAGE_SIZE)));
  var todayKey = getTodayDateKey_();
  var revisions = getRevisionsMap_(ctx);
  var settings = getSettingsMap_(ctx);
  var membersData = buildMembersData_(ctx, me);
  var usersMap = membersData.usersMap;

  var allLetters = readTable_(ctx, 'Letters');
  var prayers = readTable_(ctx, 'LetterPrayers');
  var thanksPart = readTable_(ctx, 'ThanksgivingParticipation');
  var reactions = readTable_(ctx, 'PostReactions');
  var comments = readTable_(ctx, 'LetterComments');
  var encouragements = readTable_(ctx, 'LetterEncouragements');
  var updates = readTable_(ctx, 'PrayerUpdates');
  var bookmarks = readTable_(ctx, 'Bookmarks');

  var accessible = filterAccessiblePosts_(allLetters, me);
  accessible.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  // Dashboard counts across authorized published posts (distinct IDs)
  var stats = computeDashboardStats_(accessible, ctx, todayKey);
  var pagedPosts = accessible.slice(0, pageSize);

  var hydrated = hydratePosts_(
    pagedPosts,
    me,
    usersMap,
    {
      prayers: prayers,
      thanksPart: thanksPart,
      reactions: reactions,
      comments: comments,
      encouragements: encouragements,
      updates: updates,
      bookmarks: bookmarks,
      allLetters: allLetters,
    },
    false
  );

  // Also include author's drafts separately (small subset)
  var myDrafts = allLetters.filter(function (l) {
    return !l.deletedAt && isDraftPost_(l) && l.authorId === me.userId;
  });
  var hydratedDrafts = hydratePosts_(
    myDrafts,
    me,
    usersMap,
    {
      prayers: prayers,
      thanksPart: thanksPart,
      reactions: reactions,
      comments: comments,
      encouragements: encouragements,
      updates: updates,
      bookmarks: bookmarks,
      allLetters: allLetters,
    },
    false
  );

  var checkIns = buildRecentCheckIns_(ctx, 7);
  var todayDevotion = getTodayPublishedDevotion_(ctx, todayKey);
  var notifData = buildNotificationsForUser_(ctx, me, NOTIF_PAGE_SIZE);

  return {
    user: sanitizeSelfUser_(me),
    settings: settings,
    todayKey: todayKey,
    revisions: revisions,
    pushConfig: getPushPublicConfig_(),
    members: membersData.members,
    dashboardStats: stats,
    todayDevotion: todayDevotion,
    posts: hydrated,
    myDrafts: hydratedDrafts,
    hasMorePosts: accessible.length > pageSize,
    nextCursor: pagedPosts.length > 0 ? pagedPosts[pagedPosts.length - 1].createdAt : '',
    checkIns: checkIns,
    notifications: notifData.items,
    unreadCounts: notifData.unreadCounts,
    myBookmarkIds: bookmarks
      .filter(function (b) {
        return b.userId === me.userId;
      })
      .map(function (b) {
        return String(b.postId);
      }),
  };
}

function resolvePendingClientMutations_(ctx, me, pendingList) {
  if (!Array.isArray(pendingList) || pendingList.length === 0) return null;
  var out = {};
  var hasAny = false;
  var missed = [];
  var cache = CacheService.getScriptCache();

  pendingList.slice(0, 10).forEach(function (entry) {
    var cid = String((entry && entry.clientMutationId) || '').trim();
    var act = String((entry && entry.action) || '').trim();
    if (!cid || !act) return;
    var mKey = me.userId + ':' + act + ':' + cid;
    var cKey = 'MUT_' + sha256Hex_(mKey).slice(0, 28);
    var cached = cache.get(cKey);
    if (cached) {
      var parsed = safeParseJson_(cached, null);
      if (parsed && parsed.response) {
        var r = parsed.response;
        var ex = r._extra || {};
        out[cid] = {
          ok: true,
          serverId: String(
            ex.createdCommentId ||
              ex.createdEncouragementId ||
              ex.createdUpdateId ||
              (r.post && r.post.postId) ||
              r._deferHydratePostId ||
              ''
          ),
          postId: String(r._deferHydratePostId || (r.post && r.post.postId) || ''),
        };
        hasAny = true;
        return;
      }
    }
    missed.push({ cid: cid, mKey: mKey });
  });

  if (missed.length > 0) {
    var ledger = readTable_(ctx, 'MutationLedger');
    var ledgerByKey = {};
    ledger.forEach(function (row) {
      ledgerByKey[String(row.mutationKey)] = row;
    });
    missed.forEach(function (m) {
      var found = ledgerByKey[m.mKey];
      if (!found) return;
      var resp = safeParseJson_(found.responseJson, null);
      if (!resp) return;
      var ex = resp._extra || {};
      out[m.cid] = {
        ok: true,
        serverId: String(
          ex.createdCommentId ||
            ex.createdEncouragementId ||
            ex.createdUpdateId ||
            (resp.post && resp.post.postId) ||
            resp._deferHydratePostId ||
            ''
        ),
        postId: String(resp._deferHydratePostId || (resp.post && resp.post.postId) || ''),
      };
      hasAny = true;
    });
  }

  return hasAny ? out : null;
}

function handleSyncDelta_(ctx, me, payload) {
  var since = (payload && payload.sinceRevisions) || {};
  var current = getRevisionsMap_(ctx);
  var todayKey = getTodayDateKey_();
  var reconciledMutations = resolvePendingClientMutations_(
    ctx,
    me,
    payload && payload.pendingClientMutations
  );

  var changedDomains = [];
  SYNC_DOMAINS.forEach(function (d) {
    if (Number(since[d] || 0) !== Number(current[d] || 1)) {
      changedDomains.push(d);
    }
  });

  if (changedDomains.length === 0) {
    var idleRes = {
      changed: false,
      revisions: current,
      todayKey: todayKey,
    };
    if (reconciledMutations) idleRes.reconciledMutations = reconciledMutations;
    return idleRes;
  }

  var delta = {
    changed: true,
    changedDomains: changedDomains,
    revisions: current,
    todayKey: todayKey,
  };
  if (reconciledMutations) delta.reconciledMutations = reconciledMutations;

  var needUsers =
    changedDomains.indexOf('members') !== -1 ||
    changedDomains.indexOf('posts') !== -1 ||
    changedDomains.indexOf('comments') !== -1 ||
    changedDomains.indexOf('encouragements') !== -1;

  var membersData = needUsers ? buildMembersData_(ctx, me) : null;

  if (changedDomains.indexOf('settings') !== -1) {
    delta.settings = getSettingsMap_(ctx);
  }
  if (changedDomains.indexOf('members') !== -1) {
    delta.members = membersData.members;
  }
  if (changedDomains.indexOf('devotions') !== -1) {
    delta.todayDevotion = getTodayPublishedDevotion_(ctx, todayKey);
  }
  if (changedDomains.indexOf('checkIns') !== -1) {
    delta.checkIns = buildRecentCheckIns_(ctx, 7);
  }
  if (changedDomains.indexOf('notifications') !== -1) {
    var notifData = buildNotificationsForUser_(ctx, me, NOTIF_PAGE_SIZE);
    delta.notifications = notifData.items;
    delta.unreadCounts = notifData.unreadCounts;
  }

  var postRelatedChanged =
    changedDomains.indexOf('posts') !== -1 ||
    changedDomains.indexOf('updates') !== -1 ||
    changedDomains.indexOf('prayers') !== -1 ||
    changedDomains.indexOf('thanksgiving') !== -1 ||
    changedDomains.indexOf('reactions') !== -1 ||
    changedDomains.indexOf('comments') !== -1 ||
    changedDomains.indexOf('encouragements') !== -1 ||
    changedDomains.indexOf('bookmarks') !== -1;

  if (postRelatedChanged) {
    var allLetters = readTable_(ctx, 'Letters');
    var accessible = filterAccessiblePosts_(allLetters, me);
    accessible.sort(function (a, b) {
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

    delta.dashboardStats = computeDashboardStats_(accessible, ctx, todayKey);

    var limit = Math.min(30, Math.max(10, Number((payload && payload.loadedPostLimit) || DEFAULT_PAGE_SIZE)));
    var hydrated = hydratePosts_(
      accessible.slice(0, limit),
      me,
      membersData.usersMap,
      {
        prayers: readTable_(ctx, 'LetterPrayers'),
        thanksPart: readTable_(ctx, 'ThanksgivingParticipation'),
        reactions: readTable_(ctx, 'PostReactions'),
        comments: readTable_(ctx, 'LetterComments'),
        encouragements: readTable_(ctx, 'LetterEncouragements'),
        updates: readTable_(ctx, 'PrayerUpdates'),
        bookmarks: readTable_(ctx, 'Bookmarks'),
        allLetters: allLetters,
      },
      false
    );

    delta.posts = hydrated;
    delta.deletedPostIds = allLetters
      .filter(function (l) {
        return Boolean(l.deletedAt);
      })
      .map(function (l) {
        return String(l.letterId);
      });
    delta.myBookmarkIds = readTable_(ctx, 'Bookmarks')
      .filter(function (b) {
        return b.userId === me.userId;
      })
      .map(function (b) {
        return String(b.postId);
      });
  }

  return delta;
}

/* ========================================================================== */
/* Posts, Journey, Detail, Comments & Global Smart Search                     */
/* ========================================================================== */

function handleGetPosts_(ctx, me, payload) {
  var mode = String((payload && payload.mode) || 'prayer_feed');
  var year = payload && payload.year ? String(payload.year) : '';
  var month = payload && payload.month ? String(payload.month) : '';
  var subjectScope = payload && payload.subjectScope ? String(payload.subjectScope) : '';
  var anonFilter = payload && payload.anonymous !== undefined && payload.anonymous !== '' ? String(payload.anonymous) : '';
  var urgentOnly = Boolean(payload && payload.urgentOnly);
  var statusFilter = payload && payload.status ? String(payload.status) : '';
  var tagFilter = String((payload && payload.tag) || '').trim().toLowerCase();
  var cursor = String((payload && payload.cursor) || '');
  var limit = Math.min(30, Math.max(5, Number((payload && payload.limit) || DEFAULT_PAGE_SIZE)));

  var revs = getRevisionsMap_(ctx);
  var postRevStamp = [
    revs.posts || 1,
    revs.updates || 1,
    revs.prayers || 1,
    revs.thanksgiving || 1,
    revs.reactions || 1,
    revs.comments || 1,
    revs.encouragements || 1,
    revs.bookmarks || 1,
    revs.members || 1,
  ].join('.');
  var postsCacheKey =
    'GETP_' +
    sha256Hex_(
      [
        me.userId,
        me.role,
        mode,
        year,
        month,
        subjectScope,
        anonFilter,
        urgentOnly ? '1' : '0',
        statusFilter,
        tagFilter,
        cursor,
        String(limit),
      ].join('|') +
        '#' +
        postRevStamp
    ).slice(0, 48);
  try {
    var cachedPostsJson = CacheService.getScriptCache().get(postsCacheKey);
    if (cachedPostsJson) {
      var cachedPostsRes = safeParseJson_(cachedPostsJson, null);
      if (cachedPostsRes && Array.isArray(cachedPostsRes.posts)) {
        return cachedPostsRes;
      }
    }
  } catch (e) {}

  var membersData = buildMembersData_(ctx, me);
  var allLetters = readTable_(ctx, 'Letters');
  var bookmarks = readTable_(ctx, 'Bookmarks');
  var prayers = readTable_(ctx, 'LetterPrayers');

  var myBookmarkSet = {};
  bookmarks.forEach(function (b) {
    if (b.userId === me.userId) myBookmarkSet[String(b.postId)] = true;
  });
  var myPrayedSet = {};
  prayers.forEach(function (p) {
    if (p.userId === me.userId) myPrayedSet[String(p.letterId)] = true;
  });

  var baseList =
    mode === 'my_drafts'
      ? allLetters.filter(function (l) {
          return !l.deletedAt && isDraftPost_(l) && l.authorId === me.userId;
        })
      : filterAccessiblePosts_(allLetters, me);

  var filtered = baseList.filter(function (l) {
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    var sc = getSubjectScope_(l);
    var isAnon = isPostAnonymous_(l);

    if (mode === 'prayer_feed') {
      if (pt !== 'prayer') return false;
      if (st !== 'praying' && st !== 'waiting') return false;
    } else if (mode === 'journey_prayers') {
      if (pt !== 'prayer') return false;
    } else if (mode === 'journey_thanks') {
      if (pt !== 'thanksgiving') return false;
    } else if (mode === 'journey_answered') {
      if (pt !== 'prayer' || st !== 'answered') return false;
    } else if (mode === 'my_posts') {
      if (l.authorId !== me.userId) return false;
    } else if (mode === 'my_praying') {
      if (!myPrayedSet[String(l.letterId)]) return false;
    } else if (mode === 'bookmarks') {
      if (!myBookmarkSet[String(l.letterId)]) return false;
    }

    if (statusFilter && st !== statusFilter) return false;
    if (subjectScope && sc !== subjectScope) return false;
    if (anonFilter === 'true' && !isAnon) return false;
    if (anonFilter === 'false' && isAnon) return false;
    if (urgentOnly && !toBool_(l.isUrgent)) return false;

    if (tagFilter) {
      var tags = safeParseJson_(l.tagsJson, []).map(function (t) {
        return String(t).toLowerCase();
      });
      if (tags.indexOf(tagFilter) === -1) return false;
    }

    if (year || month) {
      var dateRef =
        mode === 'journey_answered' && l.answeredAt
          ? String(l.answeredAt)
          : String(l.createdAt || '');
      var ym = extractVietnamYearMonth_(dateRef);
      if (year && ym.year !== year) return false;
      if (month && ym.month !== String(month).padStart(2, '0')) return false;
    }

    return true;
  });

  filtered.sort(function (a, b) {
    if (mode === 'prayer_feed') {
      var ua = toBool_(a.isUrgent) ? 1 : 0;
      var ub = toBool_(b.isUrgent) ? 1 : 0;
      if (ua !== ub) return ub - ua;
    }
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  var totalCount = filtered.length;
  var sliced = filtered;
  if (cursor) {
    var cursorIdx = filtered.findIndex(function (l) {
      return String(l.letterId) === cursor;
    });
    if (cursorIdx !== -1) {
      sliced = filtered.slice(cursorIdx + 1);
    }
  }

  var pageItems = sliced.slice(0, limit);
  var hydrated = hydratePosts_(
    pageItems,
    me,
    membersData.usersMap,
    {
      prayers: prayers,
      thanksPart: readTable_(ctx, 'ThanksgivingParticipation'),
      reactions: readTable_(ctx, 'PostReactions'),
      comments: readTable_(ctx, 'LetterComments'),
      encouragements: readTable_(ctx, 'LetterEncouragements'),
      updates: readTable_(ctx, 'PrayerUpdates'),
      bookmarks: bookmarks,
      allLetters: allLetters,
    },
    false
  );

  var result = {
    posts: hydrated,
    totalCount: totalCount,
    hasMore: sliced.length > pageItems.length,
    nextCursor: pageItems.length > 0 ? String(pageItems[pageItems.length - 1].letterId) : '',
  };
  try {
    var serializedPosts = JSON.stringify(result);
    if (serializedPosts.length < 90000) {
      CacheService.getScriptCache().put(postsCacheKey, serializedPosts, 120);
    }
  } catch (ce) {}
  return result;
}

function handleGetPostDetail_(ctx, me, payload) {
  var postId = String((payload && payload.postId) || '').trim();
  if (!postId) throw makeError_('Thiếu mã bài đăng.', 'VALIDATION_ERROR');

  var allLetters = readTable_(ctx, 'Letters');
  var target = allLetters.find(function (l) {
    return String(l.letterId) === postId && !l.deletedAt;
  });
  if (!target || !canUserReadPost_(target, me)) {
    throw makeError_('Bài đăng không tồn tại hoặc bạn không có quyền xem.', 'FORBIDDEN_OR_NOT_FOUND');
  }

  var membersData = buildMembersData_(ctx, me);
  var hydrated = hydratePosts_(
    [target],
    me,
    membersData.usersMap,
    {
      prayers: readTable_(ctx, 'LetterPrayers'),
      thanksPart: readTable_(ctx, 'ThanksgivingParticipation'),
      reactions: readTable_(ctx, 'PostReactions'),
      comments: readTable_(ctx, 'LetterComments'),
      encouragements: readTable_(ctx, 'LetterEncouragements'),
      updates: readTable_(ctx, 'PrayerUpdates'),
      bookmarks: readTable_(ctx, 'Bookmarks'),
      allLetters: allLetters,
    },
    true
  );

  return { post: hydrated[0] };
}

function handleGetComments_(ctx, me, payload) {
  var postId = String((payload && payload.postId) || '').trim();
  var offset = Math.max(0, Number((payload && payload.offset) || 0));
  var limit = Math.min(50, Math.max(5, Number((payload && payload.limit) || COMMENT_PAGE_SIZE)));

  var target = findById_(ctx, 'Letters', 'letterId', postId);
  if (!target || target.deletedAt || !canUserReadPost_(target, me)) {
    throw makeError_('Không tìm thấy bài đăng hợp lệ.', 'FORBIDDEN_OR_NOT_FOUND');
  }

  var membersData = buildMembersData_(ctx, me);
  var allComments = readTable_(ctx, 'LetterComments').filter(function (c) {
    return String(c.letterId) === postId && !c.deletedAt;
  });
  allComments.sort(function (a, b) {
    return String(a.createdAt).localeCompare(String(b.createdAt));
  });

  var formatted = formatCommentsForPost_(allComments, target, me, membersData.usersMap);
  return {
    comments: formatted.slice(offset, offset + limit),
    totalCount: formatted.length,
    hasMore: offset + limit < formatted.length,
  };
}

function handleSearchPosts_(ctx, me, payload) {
  var rawQuery = String((payload && payload.query) || '').trim();
  var normQuery = normalizeVietnameseSearch_(rawQuery);
  var tokens = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

  var filters = (payload && payload.filters) || {};
  var tabKind = String(filters.kind || 'all'); // 'all' | 'prayer' | 'thanksgiving' | 'answered'
  var statusFilter = String(filters.status || '');
  var subjectScope = String(filters.subjectScope || '');
  var anonFilter = filters.anonymous !== undefined && filters.anonymous !== '' ? String(filters.anonymous) : '';
  var onlyMine = Boolean(filters.onlyMine);
  var onlyPrayed = Boolean(filters.onlyPrayed);
  var onlyBookmarked = Boolean(filters.onlyBookmarked);
  var onlyUrgent = Boolean(filters.onlyUrgent);
  var tagFilter = normalizeVietnameseSearch_(String(filters.tag || ''));
  var authorFilterId = String(filters.authorUserId || '').trim();
  var dateField = String(filters.dateField || 'createdAt'); // 'createdAt' | 'updatedAt' | 'answeredAt'
  var dateFrom = String(filters.dateFrom || '').trim(); // YYYY-MM-DD
  var dateTo = String(filters.dateTo || '').trim();
  var monthFilter = String(filters.month || '').trim();
  var yearFilter = String(filters.year || '').trim();
  var sortMode = String((payload && payload.sort) || 'newest'); // 'relevance' | 'newest' | 'oldest'
  var offset = Math.max(0, Number((payload && payload.offset) || 0));
  var limit = Math.min(25, Math.max(5, Number((payload && payload.limit) || DEFAULT_PAGE_SIZE)));

  var membersData = buildMembersData_(ctx, me);
  var usersMap = membersData.usersMap;
  var allLetters = readTable_(ctx, 'Letters');
  var updates = readTable_(ctx, 'PrayerUpdates');
  var prayers = readTable_(ctx, 'LetterPrayers');
  var bookmarks = readTable_(ctx, 'Bookmarks');

  var updatesByPost = {};
  updates.forEach(function (u) {
    if (!updatesByPost[u.postId]) updatesByPost[u.postId] = [];
    updatesByPost[u.postId].push(u);
  });

  var myPrayed = {};
  prayers.forEach(function (p) {
    if (p.userId === me.userId) myPrayed[String(p.letterId)] = true;
  });

  var myBookmarked = {};
  bookmarks.forEach(function (b) {
    if (b.userId === me.userId) myBookmarked[String(b.postId)] = true;
  });

  // Security: Only authorized published posts enter search
  var authorized = filterAccessiblePosts_(allLetters, me);
  var matched = [];

  authorized.forEach(function (l) {
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    var sc = getSubjectScope_(l);
    var isAnon = isPostAnonymous_(l);

    if (tabKind === 'prayer' && pt !== 'prayer') return;
    if (tabKind === 'thanksgiving' && pt !== 'thanksgiving') return;
    if (tabKind === 'answered' && !(pt === 'prayer' && st === 'answered')) return;

    if (statusFilter && st !== statusFilter) return;
    if (subjectScope && sc !== subjectScope) return;
    if (anonFilter === 'true' && !isAnon) return;
    if (anonFilter === 'false' && isAnon) return;
    if (onlyMine && l.authorId !== me.userId) return;
    if (onlyPrayed && !myPrayed[String(l.letterId)]) return;
    if (onlyBookmarked && !myBookmarked[String(l.letterId)]) return;
    if (onlyUrgent && !toBool_(l.isUrgent)) return;

    // Crucial privacy guard: public author filter MUST NEVER match anonymous posts
    if (authorFilterId) {
      if (isAnon || l.authorId !== authorFilterId) return;
    }

    var tags = safeParseJson_(l.tagsJson, []);
    if (tagFilter) {
      var hasTag = tags.some(function (t) {
        return normalizeVietnameseSearch_(t).indexOf(tagFilter) !== -1;
      });
      if (!hasTag) return;
    }

    // Date filter based on selected dateField
    var targetIso =
      dateField === 'answeredAt'
        ? String(l.answeredAt || '')
        : dateField === 'updatedAt'
        ? String(l.updatedAt || l.createdAt || '')
        : String(l.createdAt || '');

    if (dateFrom || dateTo || yearFilter || monthFilter) {
      if (!targetIso) return;
      var targetDateKey = normalizeDateKey_(targetIso);
      if (dateFrom && targetDateKey < dateFrom) return;
      if (dateTo && targetDateKey > dateTo) return;
      if (yearFilter && targetDateKey.slice(0, 4) !== yearFilter) return;
      if (monthFilter && targetDateKey.slice(5, 7) !== monthFilter.padStart(2, '0')) return;
    }

    // Build searchable text ONLY from permitted fields (NO author identity if anonymous!)
    var titleStr = String(l.title || '');
    var contentStr = String(l.content || '');
    var postUpdates = updatesByPost[l.letterId] || [];
    var updatesText = postUpdates
      .map(function (u) {
        return String(u.content || '');
      })
      .join(' ');
    var publicAuthorName =
      !isAnon && usersMap[l.authorId]
        ? String(usersMap[l.authorId].displayName || usersMap[l.authorId].fullName || '')
        : '';

    var normTitle = normalizeVietnameseSearch_(titleStr);
    var normBody = normalizeVietnameseSearch_(contentStr);
    var normUpdates = normalizeVietnameseSearch_(updatesText);
    var normTags = normalizeVietnameseSearch_(tags.join(' '));
    var normAuthor = !isAnon ? normalizeVietnameseSearch_(publicAuthorName) : '';

    var combined = [normTitle, normBody, normUpdates, normTags, normAuthor].join(' ');
    var score = 0;
    if (tokens.length > 0) {
      for (var i = 0; i < tokens.length; i++) {
        var tk = tokens[i];
        if (combined.indexOf(tk) === -1) return;
        if (normTitle.indexOf(tk) !== -1) score += 5;
        if (normTags.indexOf(tk) !== -1) score += 3;
        if (normBody.indexOf(tk) !== -1) score += 2;
        if (normUpdates.indexOf(tk) !== -1) score += 1;
        if (normAuthor && normAuthor.indexOf(tk) !== -1) score += 2;
      }
    }

    matched.push({
      raw: l,
      score: score,
      snippet: buildSearchSnippet_(contentStr, updatesText, rawQuery),
    });
  });

  matched.sort(function (a, b) {
    if (sortMode === 'relevance' && tokens.length > 0 && a.score !== b.score) {
      return b.score - a.score;
    }
    if (sortMode === 'oldest') {
      return String(a.raw.createdAt).localeCompare(String(b.raw.createdAt));
    }
    return String(b.raw.createdAt).localeCompare(String(a.raw.createdAt));
  });

  var totalCount = matched.length;
  var pageRows = matched.slice(offset, offset + limit);
  var hydrated = hydratePosts_(
    pageRows.map(function (m) {
      return m.raw;
    }),
    me,
    usersMap,
    {
      prayers: prayers,
      thanksPart: readTable_(ctx, 'ThanksgivingParticipation'),
      reactions: readTable_(ctx, 'PostReactions'),
      comments: readTable_(ctx, 'LetterComments'),
      encouragements: readTable_(ctx, 'LetterEncouragements'),
      updates: updates,
      bookmarks: bookmarks,
      allLetters: allLetters,
    },
    false
  );

  for (var idx = 0; idx < hydrated.length; idx++) {
    hydrated[idx].searchSnippet = pageRows[idx].snippet;
  }

  return {
    results: hydrated,
    totalCount: totalCount,
    hasMore: offset + limit < totalCount,
  };
}

function handleGetYearSummary_(ctx, me, payload) {
  var targetYear = String((payload && payload.year) || getTodayDateKey_().slice(0, 4));
  var revs = getRevisionsMap_(ctx);
  var ysumRevStamp = [
    revs.posts || 1,
    revs.prayers || 1,
    revs.thanksgiving || 1,
    revs.checkIns || 1,
  ].join('.');
  var ysumCacheKey =
    'YSUM_' +
    sha256Hex_(me.userId + ':' + me.role + '|' + targetYear + '#' + ysumRevStamp).slice(0, 48);
  try {
    var cachedYsumJson = CacheService.getScriptCache().get(ysumCacheKey);
    if (cachedYsumJson) {
      var cachedYsum = safeParseJson_(cachedYsumJson, null);
      if (cachedYsum && cachedYsum.stats) {
        return cachedYsum;
      }
    }
  } catch (e) {}

  var allLetters = readTable_(ctx, 'Letters');
  var accessible = filterAccessiblePosts_(allLetters, me);
  var prayers = readTable_(ctx, 'LetterPrayers');
  var thanksPart = readTable_(ctx, 'ThanksgivingParticipation');
  var checkIns = readTable_(ctx, 'CheckIns');
  var summaries = readTable_(ctx, 'YearSummaries');

  var accessibleIds = {};
  var personalPrayers = 0;
  var groupPrayers = 0;
  var answeredInYear = 0;
  var independentThanks = 0;
  var linkedThanks = 0;
  var availableYearsSet = {};

  accessible.forEach(function (l) {
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    var sc = getSubjectScope_(l);
    var cYear = normalizeDateKey_(l.createdAt).slice(0, 4);
    if (cYear) availableYearsSet[cYear] = true;
    if (l.answeredAt) {
      var aYear = normalizeDateKey_(l.answeredAt).slice(0, 4);
      if (aYear) availableYearsSet[aYear] = true;
    }

    accessibleIds[String(l.letterId)] = true;

    if (pt === 'prayer' && cYear === targetYear) {
      if (sc === 'personal') personalPrayers++;
      else groupPrayers++;
    }
    if (pt === 'prayer' && st === 'answered' && l.answeredAt) {
      if (normalizeDateKey_(l.answeredAt).slice(0, 4) === targetYear) {
        answeredInYear++;
      }
    }
    if (pt === 'thanksgiving' && cYear === targetYear) {
      if (l.linkedPrayerId) linkedThanks++;
      else independentThanks++;
    }
  });

  var prayerInteractionsInYear = 0;
  prayers.forEach(function (p) {
    if (!accessibleIds[String(p.letterId)]) return;
    if (normalizeDateKey_(p.createdAt).slice(0, 4) === targetYear) {
      prayerInteractionsInYear++;
    }
  });

  var thanksInteractionsInYear = 0;
  thanksPart.forEach(function (t) {
    if (!accessibleIds[String(t.postId)]) return;
    if (normalizeDateKey_(t.createdAt).slice(0, 4) === targetYear) {
      thanksInteractionsInYear++;
    }
  });

  var distinctCheckInDays = {};
  checkIns.forEach(function (ci) {
    var dk = normalizeDateKey_(ci.dateKey);
    if (dk.slice(0, 4) === targetYear) {
      distinctCheckInDays[dk] = true;
    }
  });

  var yearRow = summaries.find(function (s) {
    return String(s.year) === targetYear;
  });
  var canSeeReflection =
    yearRow && (yearRow.publishStatus === 'published' || me.role === 'admin');

  var currentYear = getTodayDateKey_().slice(0, 4);
  availableYearsSet[currentYear] = true;
  var availableYears = Object.keys(availableYearsSet).sort().reverse();

  var summaryResult = {
    year: targetYear,
    availableYears: availableYears,
    stats: {
      personalPrayers: personalPrayers,
      groupPrayers: groupPrayers,
      totalPrayersSubmitted: personalPrayers + groupPrayers,
      answeredInYear: answeredInYear,
      independentThanks: independentThanks,
      linkedThanks: linkedThanks,
      totalThanksgivings: independentThanks + linkedThanks,
      prayerParticipations: prayerInteractionsInYear,
      thanksParticipations: thanksInteractionsInYear,
      companionDays: Object.keys(distinctCheckInDays).length,
    },
    adminReflection: canSeeReflection
      ? {
          year: String(yearRow.year),
          closingReflection: String(yearRow.closingReflection || ''),
          nextYearDirection: String(yearRow.nextYearDirection || ''),
          publishStatus: String(yearRow.publishStatus || 'draft'),
          updatedAt: String(yearRow.updatedAt || ''),
        }
      : null,
  };
  try {
    var serializedSummary = JSON.stringify(summaryResult);
    if (serializedSummary.length < 90000) {
      CacheService.getScriptCache().put(ysumCacheKey, serializedSummary, 120);
    }
  } catch (ce) {}
  return summaryResult;
}

/* ========================================================================== */
/* Post Mutations (Prayers, Thanksgivings, Lifecycle, Updates, Interactions)  */
/* ========================================================================== */

function handleSavePost_(ctx, me, payload) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var postType = payload && payload.postType === 'thanksgiving' ? 'thanksgiving' : 'prayer';
  var subjectScope = payload && (payload.subjectScope === 'personal' || payload.scope === 'personal') ? 'personal' : 'group';
  var anonymous = payload && payload.anonymous !== undefined ? Boolean(payload.anonymous) : subjectScope === 'personal';
  var isDraft = Boolean(payload && payload.isDraft);
  var visibility = isDraft ? 'draft' : 'team';
  var title = String((payload && payload.title) || '').trim().slice(0, 160);
  var content = String((payload && (payload.content || payload.body)) || '').trim();
  var isUrgent = postType === 'prayer' ? Boolean(payload && payload.isUrgent) : false;
  var tags = Array.isArray(payload && payload.tags)
    ? payload.tags
        .map(function (t) {
          return String(t).trim().slice(0, 30);
        })
        .filter(Boolean)
        .slice(0, 5)
    : [];

  if (!content) {
    throw makeError_('Nội dung chia sẻ không được để trống.', 'VALIDATION_ERROR');
  }
  if (content.length > 5000) {
    throw makeError_('Nội dung tối đa 5.000 ký tự.', 'VALIDATION_ERROR');
  }

  var now = new Date().toISOString();
  var searchNorm = normalizeVietnameseSearch_(title + ' ' + content + ' ' + tags.join(' '));

  if (postId) {
    var existing = findById_(ctx, 'Letters', 'letterId', postId);
    if (!existing || existing.deletedAt) throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
    if (existing.authorId !== me.userId && me.role !== 'admin') {
      throw makeError_('Bạn không có quyền chỉnh sửa bài này.', 'FORBIDDEN');
    }
    var wasDraft = isDraftPost_(existing);
    var nextStatus = isDraft
      ? getPostStatus_(existing, postType)
      : existing.status === 'answered' || existing.status === 'closed' || existing.status === 'waiting'
      ? existing.status
      : postType === 'thanksgiving'
      ? 'published'
      : 'praying';

    updateRecordById_(ctx, 'Letters', 'letterId', postId, {
      scope: subjectScope,
      title: title,
      content: content,
      tagsJson: JSON.stringify(tags),
      isUrgent: isUrgent,
      status: nextStatus,
      isDraft: isDraft,
      updatedAt: now,
      postType: existing.postType || postType,
      anonymous: anonymous,
      visibility: visibility,
      revision: Number(existing.revision || 1) + 1,
      searchNorm: searchNorm,
    });

    if (wasDraft && !isDraft) {
      emitPostPublishedNotification_(ctx, me, postId, existing.postType || postType, subjectScope, anonymous, title, isUrgent);
    }

    bumpRevision_(ctx, ['posts', 'notifications']);
    return { _deferHydratePostId: postId };
  }

  var newId = 'ltr_' + Utilities.getUuid().slice(0, 12);
  var initialStatus = postType === 'thanksgiving' ? 'published' : 'praying';

  appendRecord_(ctx, 'Letters', {
    letterId: newId,
    authorId: me.userId,
    scope: subjectScope,
    title: title,
    content: content,
    tagsJson: JSON.stringify(tags),
    isUrgent: isUrgent,
    status: initialStatus,
    isDraft: isDraft,
    createdAt: now,
    updatedAt: now,
    postType: postType,
    anonymous: anonymous,
    visibility: visibility,
    answeredAt: '',
    closedAt: '',
    linkedPrayerId: '',
    linkedMilestoneId: '',
    revision: 1,
    searchNorm: searchNorm,
    deletedAt: '',
  });

  if (!isDraft) {
    emitPostPublishedNotification_(ctx, me, newId, postType, subjectScope, anonymous, title, isUrgent);
  }

  bumpRevision_(ctx, ['posts', 'notifications']);
  return { _deferHydratePostId: newId };
}

function handleDeletePost_(ctx, me, payload, isAdminAction) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt) throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  if (!isAdminAction && post.authorId !== me.userId) {
    throw makeError_('Bạn chỉ có thể xóa bài viết của chính mình.', 'FORBIDDEN');
  }

  // Soft delete (tombstone) so syncDelta notifies connected clients cleanly
  updateRecordById_(ctx, 'Letters', 'letterId', postId, {
    deletedAt: new Date().toISOString(),
    visibility: 'deleted',
    revision: Number(post.revision || 1) + 1,
  });
  deleteRecordsWhere_(ctx, 'Bookmarks', function (b) {
    return b.postId === postId;
  });
  deleteRecordsWhere_(ctx, 'Notifications', function (n) {
    return n.refLetterId === postId;
  });

  bumpRevision_(ctx, ['posts', 'bookmarks', 'notifications']);
  return { deletedPostId: postId, revisions: getRevisionsMap_(ctx) };
}

function handleAddPrayerUpdate_(ctx, me, payload) {
  var postId = String((payload && payload.postId) || '').trim();
  var content = String((payload && payload.content) || '').trim();
  if (!content) throw makeError_('Vui lòng nhập nội dung cập nhật tiến triển.', 'VALIDATION_ERROR');

  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post)) {
    throw makeError_('Không tìm thấy nan đề hợp lệ.', 'NOT_FOUND');
  }
  if (post.authorId !== me.userId) {
    throw makeError_('Chỉ tác giả mới có thể thêm nhật ký cập nhật nan đề này.', 'FORBIDDEN');
  }

  var now = new Date().toISOString();
  var updateId = 'upd_' + Utilities.getUuid().slice(0, 12);
  appendRecord_(ctx, 'PrayerUpdates', {
    updateId: updateId,
    postId: postId,
    authorId: me.userId,
    eventType: 'progress',
    content: content,
    milestoneAt: now,
    createdAt: now,
    revision: 1,
  });

  updateRecordById_(ctx, 'Letters', 'letterId', postId, {
    updatedAt: now,
    revision: Number(post.revision || 1) + 1,
  });

  bumpRevision_(ctx, ['posts', 'updates']);
  return { _deferHydratePostId: postId, _extra: { createdUpdateId: updateId } };
}

function handleChangePrayerStatus_(ctx, me, payload, isLegacyToggle) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post)) {
    throw makeError_('Không tìm thấy nan đề.', 'NOT_FOUND');
  }
  if (getPostType_(post) !== 'prayer') {
    throw makeError_('Chỉ nan đề mới có vòng đời trạng thái.', 'VALIDATION_ERROR');
  }
  // Rule Mục 07 & 14: Admin CANNOT mark another person's prayer answered!
  if (post.authorId !== me.userId) {
    throw makeError_('Chỉ chính tác giả mới có quyền thay đổi trạng thái nan đề này.', 'FORBIDDEN');
  }

  var currentStatus = getPostStatus_(post, 'prayer');
  var nextStatus = isLegacyToggle
    ? currentStatus === 'answered'
      ? 'praying'
      : 'answered'
    : String((payload && payload.status) || '');

  if (['praying', 'waiting', 'answered', 'closed'].indexOf(nextStatus) === -1) {
    throw makeError_('Trạng thái nan đề không hợp lệ.', 'VALIDATION_ERROR');
  }

  var note = String((payload && payload.note) || '').trim();
  var now = new Date().toISOString();
  var answeredAtInput = String((payload && payload.answeredAt) || '').trim();
  var milestoneAt = now;
  if (nextStatus === 'answered' && answeredAtInput) {
    var parsedDate = new Date(answeredAtInput);
    if (isNaN(parsedDate.getTime()) || normalizeDateKey_(parsedDate) > getTodayDateKey_()) {
      throw makeError_('Ngày được nhậm lời không hợp lệ hoặc nằm ở tương lai.', 'VALIDATION_ERROR');
    }
    milestoneAt = parsedDate.toISOString();
  }

  var eventType =
    nextStatus === 'answered'
      ? 'answered'
      : nextStatus === 'closed'
      ? 'closed'
      : currentStatus === 'answered' || currentStatus === 'closed'
      ? 'reopened'
      : 'progress';

  var milestoneId = 'upd_' + Utilities.getUuid().slice(0, 12);
  var defaultNotes = {
    answered: 'Chúa đã nhậm lời cầu nguyện!',
    closed: 'Khép lại nan đề này.',
    reopened: 'Mở lại nan đề để tiếp tục hiệp ý cầu nguyện.',
    progress:
      nextStatus === 'waiting'
        ? 'Chuyển sang trạng thái tiếp tục chờ đợi.'
        : 'Đang hiệp ý cầu nguyện.',
  };

  appendRecord_(ctx, 'PrayerUpdates', {
    updateId: milestoneId,
    postId: postId,
    authorId: me.userId,
    eventType: eventType,
    content: note || defaultNotes[eventType],
    milestoneAt: milestoneAt,
    createdAt: now,
    revision: 1,
  });

  var patch = {
    status: nextStatus,
    updatedAt: now,
    revision: Number(post.revision || 1) + 1,
  };
  if (nextStatus === 'answered') {
    patch.answeredAt = milestoneAt;
  } else if (nextStatus === 'closed') {
    patch.closedAt = now;
  }
  updateRecordById_(ctx, 'Letters', 'letterId', postId, patch);

  var linkedThanksgivingId = '';
  // Optional linked thanksgiving published by author (max 1 per answered milestone)
  var publishThanks = payload && payload.publishThanksgiving;
  if (nextStatus === 'answered' && publishThanks && String(publishThanks.content || '').trim()) {
    var alreadyLinked = readTable_(ctx, 'Letters').some(function (l) {
      return !l.deletedAt && l.linkedMilestoneId === milestoneId;
    });
    if (!alreadyLinked) {
      linkedThanksgivingId = 'ltr_' + Utilities.getUuid().slice(0, 12);
      var tTitle = String(publishThanks.title || ('Cảm tạ Chúa: ' + (post.title || 'Lời cầu nguyện được nhậm'))).trim().slice(0, 160);
      var tContent = String(publishThanks.content).trim();
      var tAnon =
        publishThanks.anonymous !== undefined
          ? Boolean(publishThanks.anonymous)
          : isPostAnonymous_(post);
      var tScope =
        publishThanks.subjectScope === 'personal' || publishThanks.subjectScope === 'group'
          ? publishThanks.subjectScope
          : getSubjectScope_(post);
      appendRecord_(ctx, 'Letters', {
        letterId: linkedThanksgivingId,
        authorId: me.userId,
        scope: tScope,
        title: tTitle,
        content: tContent,
        tagsJson: post.tagsJson || '[]',
        isUrgent: false,
        status: 'published',
        isDraft: false,
        createdAt: now,
        updatedAt: now,
        postType: 'thanksgiving',
        anonymous: tAnon,
        visibility: 'team',
        answeredAt: '',
        closedAt: '',
        linkedPrayerId: postId,
        linkedMilestoneId: milestoneId,
        revision: 1,
        searchNorm: normalizeVietnameseSearch_(tTitle + ' ' + tContent),
        deletedAt: '',
      });
    }
  }

  // Notify people who prayed for or bookmarked this prayer (excluding self, deduped!)
  if (nextStatus === 'answered') {
    var who = isPostAnonymous_(post)
      ? 'Một thành viên ẩn danh 🕊️'
      : String(me.displayName || me.fullName);
    var recipients = {};
    readTable_(ctx, 'LetterPrayers').forEach(function (p) {
      if (String(p.letterId) === postId && p.userId !== me.userId) recipients[p.userId] = true;
    });
    readTable_(ctx, 'Bookmarks').forEach(function (b) {
      if (String(b.postId) === postId && b.userId !== me.userId) recipients[b.userId] = true;
    });

    var recipientIds = Object.keys(recipients);
    if (recipientIds.length > 0) {
      recipientIds.forEach(function (rid) {
        createNotification_(ctx, {
          recipientId: rid,
          actorId: me.userId,
          category: 'personal',
          type: 'prayer_answered',
          title: '✨ Tin vui Tạ Ơn — Nan đề bạn theo dõi đã được nhậm lời!',
          body: who + ' vừa chia sẻ nan đề đã được Chúa nhậm lời.',
          refLetterId: postId,
          entityType: 'prayer',
          eventId: 'ans_' + milestoneId,
        });
      });
    } else {
      // Group broadcast if nobody specifically tracked it yet (still excludes actorId!)
      createNotification_(ctx, {
        recipientId: 'ALL',
        actorId: me.userId,
        category: 'group',
        type: 'prayer_answered',
        title: '✨ Tin vui Tạ Ơn — Chúa đã nhậm lời!',
        body: who + ' vừa cập nhật nan đề đã được giải đáp.',
        refLetterId: postId,
        entityType: 'prayer',
        eventId: 'ans_' + milestoneId,
      });
    }
  }

  bumpRevision_(ctx, ['posts', 'updates', 'notifications']);
  return { _deferHydratePostId: postId, _extra: { linkedThanksgivingId: linkedThanksgivingId } };
}

function handleTogglePrayer_(ctx, me, payload) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy nan đề.', 'NOT_FOUND');
  }
  if (getPostType_(post) !== 'prayer') {
    throw makeError_('Bài cảm tạ sử dụng nút "Cùng cảm tạ".', 'VALIDATION_ERROR');
  }

  var existing = readTable_(ctx, 'LetterPrayers').find(function (p) {
    return String(p.letterId) === postId && p.userId === me.userId;
  });

  var hasDesired = payload && payload.desiredState !== undefined;
  var wantPray = hasDesired ? Boolean(payload.desiredState) : !Boolean(existing);

  if (wantPray && !existing) {
    appendRecord_(ctx, 'LetterPrayers', {
      id: 'pry_' + Utilities.getUuid().slice(0, 12),
      letterId: postId,
      userId: me.userId,
      createdAt: new Date().toISOString(),
      revision: 1,
    });

    if (post.authorId !== me.userId) {
      createNotification_(ctx, {
        recipientId: post.authorId,
        actorId: me.userId,
        category: 'personal',
        type: 'prayed_for_you',
        title: '🙏 Có người vừa hiệp ý cầu nguyện cùng bạn',
        body: String(me.displayName || me.fullName) + ' đã bấm hiệp ý cầu nguyện cho nan đề của bạn.',
        refLetterId: postId,
        entityType: 'prayer',
        eventId: 'pry_' + postId + '_' + me.userId,
        extra: {
          anonymous: isPostAnonymous_(post),
          focus: 'post',
          postType: getPostType_(post),
        },
      });
    }
  } else if (!wantPray && existing) {
    deleteRecordById_(ctx, 'LetterPrayers', 'id', existing.id);
  }

  bumpRevision_(ctx, ['prayers', 'notifications']);
  return { _deferHydratePostId: postId };
}

function handleToggleThanksgivingParticipation_(ctx, me, payload) {
  var postId = String((payload && payload.postId) || '').trim();
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  }

  var existing = readTable_(ctx, 'ThanksgivingParticipation').find(function (t) {
    return String(t.postId) === postId && t.userId === me.userId;
  });
  var hasDesired = payload && payload.desiredState !== undefined;
  var wantThanks = hasDesired ? Boolean(payload.desiredState) : !Boolean(existing);

  if (wantThanks && !existing) {
    appendRecord_(ctx, 'ThanksgivingParticipation', {
      id: 'thx_' + Utilities.getUuid().slice(0, 12),
      postId: postId,
      userId: me.userId,
      createdAt: new Date().toISOString(),
      revision: 1,
    });

    if (post.authorId !== me.userId) {
      createNotification_(ctx, {
        recipientId: post.authorId,
        actorId: me.userId,
        category: 'personal',
        type: 'thanksgiving_joined',
        title: '🙌 Có người cùng cảm tạ Chúa với bạn',
        body: String(me.displayName || me.fullName) + ' đã bấm "Cùng cảm tạ" trên bài chia sẻ của bạn.',
        refLetterId: postId,
        entityType: getPostType_(post),
        eventId: 'thx_' + postId + '_' + me.userId,
        extra: {
          anonymous: isPostAnonymous_(post),
          focus: 'post',
          postType: getPostType_(post),
        },
      });
    }
  } else if (!wantThanks && existing) {
    deleteRecordById_(ctx, 'ThanksgivingParticipation', 'id', existing.id);
  }

  bumpRevision_(ctx, ['thanksgiving', 'notifications']);
  return { _deferHydratePostId: postId };
}

function handleSetReaction_(ctx, me, payload, isLegacyToggle) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var rawIcon = String((payload && payload.icon) || '').trim();
  var mappedIcon = LEGACY_REACTION_MAP[rawIcon] || rawIcon;

  if (mappedIcon && REACTION_ICONS.indexOf(mappedIcon) === -1) {
    throw makeError_('Biểu tượng cảm xúc không hợp lệ.', 'VALIDATION_ERROR');
  }

  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  }

  var existing = readTable_(ctx, 'PostReactions').find(function (r) {
    return String(r.postId) === postId && r.userId === me.userId;
  });

  var targetIcon = mappedIcon;
  if (isLegacyToggle && existing && existing.icon === mappedIcon) {
    targetIcon = ''; // Toggle off if same icon in legacy call
  }

  var now = new Date().toISOString();
  if (!targetIcon) {
    if (existing) {
      deleteRecordById_(ctx, 'PostReactions', 'id', existing.id);
    }
  } else if (existing) {
    if (existing.icon !== targetIcon) {
      updateRecordById_(ctx, 'PostReactions', 'id', existing.id, {
        icon: targetIcon,
        updatedAt: now,
        revision: Number(existing.revision || 1) + 1,
      });
    }
  } else {
    appendRecord_(ctx, 'PostReactions', {
      id: 'rct_' + Utilities.getUuid().slice(0, 12),
      postId: postId,
      userId: me.userId,
      icon: targetIcon,
      updatedAt: now,
      revision: 1,
    });
    if (post.authorId !== me.userId) {
      createNotification_(ctx, {
        recipientId: post.authorId,
        actorId: me.userId,
        category: 'personal',
        type: 'post_reaction',
        title: targetIcon + ' Cảm xúc khích lệ mới',
        body: String(me.displayName || me.fullName) + ' đã bày tỏ cảm xúc ' + targetIcon + ' với bài viết của bạn.',
        refLetterId: postId,
        entityType: getPostType_(post),
        eventId: 'rct_' + postId + '_' + me.userId,
      });
    }
  }

  bumpRevision_(ctx, ['reactions', 'notifications']);
  return { _deferHydratePostId: postId };
}

function handleAddComment_(ctx, me, payload) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var content = String((payload && payload.content) || '').trim();
  var parentCommentId = String((payload && payload.parentCommentId) || '').trim();
  var asAnonymousAuthor = Boolean(payload && payload.asAnonymousAuthor);

  if (!content) throw makeError_('Vui lòng nhập nội dung bình luận.', 'VALIDATION_ERROR');
  if (content.length > 1500) throw makeError_('Bình luận tối đa 1.500 ký tự.', 'VALIDATION_ERROR');

  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  }

  var parentComment = null;
  if (parentCommentId) {
    parentComment = findById_(ctx, 'LetterComments', 'id', parentCommentId);
    if (!parentComment || parentComment.deletedAt || String(parentComment.letterId) !== postId) {
      throw makeError_('Bình luận được trả lời không tồn tại.', 'NOT_FOUND');
    }
    // Enforce max 1 level of reply
    if (parentComment.parentCommentId) {
      parentCommentId = String(parentComment.parentCommentId);
      parentComment = findById_(ctx, 'LetterComments', 'id', parentCommentId);
    }
  }

  var useAnonAuthor = isPostAnonymous_(post) && post.authorId === me.userId && asAnonymousAuthor;
  var commentId = 'cmt_' + Utilities.getUuid().slice(0, 12);
  var now = new Date().toISOString();

  appendRecord_(ctx, 'LetterComments', {
    id: commentId,
    letterId: postId,
    authorId: me.userId,
    content: content,
    asAnonymousAuthor: useAnonAuthor,
    createdAt: now,
    parentCommentId: parentCommentId,
    updatedAt: now,
    deletedAt: '',
    revision: 1,
  });

  var actorDisplay = useAnonAuthor
    ? 'Tác giả ẩn danh 🕊️'
    : String(me.displayName || me.fullName);

  // Notify post author & parent comment author cleanly (deduped, never notify self!)
  var notified = {};
  if (post.authorId !== me.userId) {
    notified[post.authorId] = true;
    createNotification_(ctx, {
      recipientId: post.authorId,
      actorId: me.userId,
      category: 'personal',
      type: 'letter_comment',
      title: '💬 Bình luận mới trên bài viết của bạn',
      body: actorDisplay + ': "' + content.slice(0, 120) + '"',
      refLetterId: postId,
      entityType: getPostType_(post),
      eventId: 'cmt_' + commentId,
      extra: {
        commentId: commentId,
        parentCommentId: parentCommentId,
        anonymous: isPostAnonymous_(post),
        isAnonAuthorReply: Boolean(useAnonAuthor),
        focus: 'comments',
      },
    });
  }
  if (parentComment && parentComment.authorId !== me.userId && !notified[parentComment.authorId]) {
    createNotification_(ctx, {
      recipientId: parentComment.authorId,
      actorId: me.userId,
      category: 'personal',
      type: 'comment_reply',
      title: '↩️ Có phản hồi mới cho bình luận của bạn',
      body: actorDisplay + ': "' + content.slice(0, 120) + '"',
      refLetterId: postId,
      entityType: getPostType_(post),
      eventId: 'cmt_' + commentId,
      extra: {
        commentId: commentId,
        parentCommentId: parentCommentId,
        anonymous: isPostAnonymous_(post),
        isAnonAuthorReply: Boolean(useAnonAuthor),
        focus: 'comments',
      },
    });
  }

  bumpRevision_(ctx, ['comments', 'notifications']);
  return {
    _deferHydratePostId: postId,
    _extra: {
      createdCommentId: commentId,
      resolvedParentCommentId: parentCommentId,
    },
  };
}

function handleEditComment_(ctx, me, payload) {
  var commentId = String((payload && payload.commentId) || '').trim();
  var content = String((payload && payload.content) || '').trim();
  if (!content) throw makeError_('Nội dung bình luận không được trống.', 'VALIDATION_ERROR');

  var cmt = findById_(ctx, 'LetterComments', 'id', commentId);
  if (!cmt || cmt.deletedAt) throw makeError_('Không tìm thấy bình luận.', 'NOT_FOUND');
  if (cmt.authorId !== me.userId) {
    throw makeError_('Bạn chỉ có thể sửa bình luận của mình.', 'FORBIDDEN');
  }

  updateRecordById_(ctx, 'LetterComments', 'id', commentId, {
    content: content,
    updatedAt: new Date().toISOString(),
    revision: Number(cmt.revision || 1) + 1,
  });

  bumpRevision_(ctx, ['comments']);
  return { _deferHydratePostId: String(cmt.letterId) };
}

function handleDeleteComment_(ctx, me, payload) {
  var commentId = String((payload && payload.commentId) || '').trim();
  var cmt = findById_(ctx, 'LetterComments', 'id', commentId);
  if (!cmt || cmt.deletedAt) throw makeError_('Không tìm thấy bình luận.', 'NOT_FOUND');
  if (cmt.authorId !== me.userId && me.role !== 'admin') {
    throw makeError_('Bạn không có quyền xóa bình luận này.', 'FORBIDDEN');
  }

  updateRecordById_(ctx, 'LetterComments', 'id', commentId, {
    deletedAt: new Date().toISOString(),
    content: '',
    revision: Number(cmt.revision || 1) + 1,
  });

  bumpRevision_(ctx, ['comments']);
  return { _deferHydratePostId: String(cmt.letterId) };
}

function handleSendEncouragement_(ctx, me, payload) {
  var postId = String((payload && (payload.postId || payload.letterId)) || '').trim();
  var message = String((payload && payload.message) || '').trim();
  var hideSenderName = Boolean(payload && payload.hideSenderName);

  if (!message) throw makeError_('Vui lòng nhập lời nhắn khích lệ.', 'VALIDATION_ERROR');
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  }

  var encId = 'enc_' + Utilities.getUuid().slice(0, 12);
  appendRecord_(ctx, 'LetterEncouragements', {
    id: encId,
    letterId: postId,
    senderId: me.userId,
    type: 'private_msg',
    icon: '💌',
    message: message,
    hideSenderName: hideSenderName,
    createdAt: new Date().toISOString(),
    revision: 1,
  });

  if (post.authorId !== me.userId) {
    var senderLabel = hideSenderName
      ? 'Một thành viên ẩn danh 🕊️'
      : String(me.displayName || me.fullName);
    createNotification_(ctx, {
      recipientId: post.authorId,
      actorId: me.userId,
      category: 'personal',
      type: 'private_encouragement',
      title: '💌 ' + senderLabel + ' gửi lời khích lệ riêng',
      body: '"' + message.slice(0, 140) + '"',
      refLetterId: postId,
      entityType: getPostType_(post),
      eventId: 'enc_' + encId,
      extra: {
        encouragementId: encId,
        anonymous: Boolean(hideSenderName || isPostAnonymous_(post)),
        focus: 'encouragements',
      },
    });
  }

  bumpRevision_(ctx, ['encouragements', 'notifications']);
  return { _deferHydratePostId: postId, _extra: { createdEncouragementId: encId } };
}

function handleToggleBookmark_(ctx, me, payload) {
  var postId = String((payload && payload.postId) || '').trim();
  var post = findById_(ctx, 'Letters', 'letterId', postId);
  if (!post || post.deletedAt || isDraftPost_(post) || !canUserReadPost_(post, me)) {
    throw makeError_('Không tìm thấy bài viết.', 'NOT_FOUND');
  }

  var existing = readTable_(ctx, 'Bookmarks').find(function (b) {
    return b.userId === me.userId && String(b.postId) === postId;
  });

  var hasDesired = payload && payload.desiredState !== undefined;
  var wantSave = hasDesired ? Boolean(payload.desiredState) : !Boolean(existing);

  if (wantSave && !existing) {
    appendRecord_(ctx, 'Bookmarks', {
      id: 'bmk_' + Utilities.getUuid().slice(0, 12),
      userId: me.userId,
      postId: postId,
      createdAt: new Date().toISOString(),
      revision: 1,
    });
  } else if (!wantSave && existing) {
    deleteRecordById_(ctx, 'Bookmarks', 'id', existing.id);
  }

  // Bookmarks are strictly private — NEVER emit notifications!
  bumpRevision_(ctx, ['bookmarks']);
  return {
    postId: postId,
    isBookmarked: wantSave,
    revisions: getRevisionsMap_(ctx),
  };
}

/* ========================================================================== */
/* Manual Check-in (Strict Asia/Ho_Chi_Minh + Single Record per Day)          */
/* ========================================================================== */

function handleManualCheckIn_(ctx, me, payload) {
  var mood = String((payload && payload.mood) || '🌸 Bình an').trim();
  var note = String((payload && payload.note) || '').trim().slice(0, 120);
  var dateKey = getTodayDateKey_();
  var now = new Date().toISOString();

  var checkIns = readTable_(ctx, 'CheckIns');
  var existing = checkIns.find(function (ci) {
    return ci.userId === me.userId && normalizeDateKey_(ci.dateKey) === dateKey;
  });

  var isFirstToday = false;
  if (existing) {
    updateRecordById_(ctx, 'CheckIns', 'id', existing.id, {
      dateKey: "'" + dateKey,
      mood: mood,
      note: note,
      checkedInAt: now,
      revision: Number(existing.revision || 1) + 1,
    });
  } else {
    isFirstToday = true;
    appendRecord_(ctx, 'CheckIns', {
      id: 'chk_' + Utilities.getUuid().slice(0, 12),
      userId: me.userId,
      dateKey: "'" + dateKey,
      mood: mood,
      note: note,
      checkedInAt: now,
      revision: 1,
    });
    // Notify ONLY on first check-in today (and NEVER to actor themselves via actorId filtering)
    createNotification_(ctx, {
      recipientId: 'ALL',
      actorId: me.userId,
      category: 'group',
      type: 'member_checkin',
      title: '✋ ' + String(me.displayName || me.fullName) + ' vừa điểm danh hôm nay',
      body: 'Tâm trạng: ' + mood + (note ? ' — "' + note + '"' : ''),
      refLetterId: '',
      entityType: 'checkin',
      eventId: 'chk_' + me.userId + '_' + dateKey,
    });
  }

  updateRecordById_(ctx, 'Users', 'userId', me.userId, { lastSeenAt: now });
  bumpRevision_(ctx, isFirstToday ? ['checkIns', 'notifications', 'members'] : ['checkIns', 'members']);

  return {
    checkedIn: true,
    updated: !isFirstToday,
    dateKey: dateKey,
    checkIns: buildRecentCheckIns_(ctx, 7),
    revisions: getRevisionsMap_(ctx),
  };
}

/* ========================================================================== */
/* Daily Devotions (VIE1925)                                                  */
/* ========================================================================== */

function getTodayPublishedDevotion_(ctx, todayKey) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'DEVOTION_TODAY_' + todayKey;
  var cached = cache.get(cacheKey);
  if (cached) {
    return safeParseJson_(cached, null);
  }

  var rows = readTable_(ctx, 'DailyDevotions');
  var match = rows.find(function (d) {
    return normalizeDateKey_(d.dateKey) === todayKey && d.publishStatus === 'published';
  });

  var result = match
    ? {
        hasTodayDevotion: true,
        devotionId: String(match.devotionId),
        dateKey: todayKey,
        title: String(match.title || ''),
        verseRef: String(match.verseRef || ''),
        verseText: String(match.verseText || ''),
        translation: 'VIE1925',
        blessing: String(match.blessing || ''),
        sourceNote: String(match.sourceNote || ''),
        updatedAt: String(match.updatedAt || ''),
      }
    : {
        hasTodayDevotion: false,
        dateKey: todayKey,
        title: 'Lời mời cầu nguyện hôm nay 🌸',
        verseRef: '',
        verseText: '',
        translation: 'VIE1925',
        blessing:
          'Chưa có nội dung Lời Chúa mới cho ngày hôm nay. Hãy cùng giữ lòng bình an, chia sẻ nan đề và hiệp ý cầu nguyện cho nhau nhé.',
        sourceNote: '',
      };

  try {
    cache.put(cacheKey, JSON.stringify(result), 60);
  } catch (e) {
    // Ignore
  }
  return result;
}

function handleGetDevotions_(ctx, me, payload) {
  var scope = String((payload && payload.scope) || 'history');
  var todayKey = getTodayDateKey_();
  if (scope === 'today') {
    return { devotion: getTodayPublishedDevotion_(ctx, todayKey) };
  }

  var rows = readTable_(ctx, 'DailyDevotions');
  var isAdmin = me.role === 'admin' && scope === 'admin_all';
  var visible = rows.filter(function (d) {
    if (isAdmin) return true;
    return d.publishStatus === 'published' && normalizeDateKey_(d.dateKey) <= todayKey;
  });

  visible.sort(function (a, b) {
    return normalizeDateKey_(b.dateKey).localeCompare(normalizeDateKey_(a.dateKey));
  });

  return {
    devotions: visible.map(function (d) {
      return {
        devotionId: String(d.devotionId),
        dateKey: normalizeDateKey_(d.dateKey),
        title: String(d.title || ''),
        verseRef: String(d.verseRef || ''),
        verseText: String(d.verseText || ''),
        translation: 'VIE1925',
        blessing: String(d.blessing || ''),
        sourceNote: String(d.sourceNote || ''),
        publishStatus: String(d.publishStatus || 'draft'),
        updatedAt: String(d.updatedAt || ''),
      };
    }),
  };
}

function handleAdminSaveDevotion_(ctx, me, payload) {
  var dateKey = normalizeDateKey_(payload && payload.dateKey);
  var devotionId = String((payload && payload.devotionId) || '').trim();
  var title = String((payload && payload.title) || '').trim();
  var verseRef = String((payload && payload.verseRef) || '').trim();
  var verseText = String((payload && payload.verseText) || '').trim();
  var blessing = String((payload && payload.blessing) || '').trim();
  var sourceNote = String((payload && payload.sourceNote) || '').trim();
  var publishStatus = payload && payload.publishStatus === 'published' ? 'published' : 'draft';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw makeError_('Ngày hiển thị không hợp lệ (YYYY-MM-DD).', 'VALIDATION_ERROR');
  }
  if (!title || !verseRef || !verseText) {
    throw makeError_('Vui lòng nhập đủ Chủ đề/Tiêu đề, Địa chỉ câu Kinh Thánh và Nguyên văn VIE1925.', 'VALIDATION_ERROR');
  }

  var rows = readTable_(ctx, 'DailyDevotions');
  var sameDateExisting = rows.find(function (d) {
    return normalizeDateKey_(d.dateKey) === dateKey && (!devotionId || d.devotionId !== devotionId);
  });
  if (sameDateExisting) {
    throw makeError_(
      'Đã có Lời Chúa cho ngày ' + dateKey + '. Hãy chỉnh sửa bản hiện có cho ngày này.',
      'DUPLICATE_DATE'
    );
  }

  var now = new Date().toISOString();
  var wasPublishedToday = false;
  var todayKey = getTodayDateKey_();

  if (devotionId) {
    var cur = findById_(ctx, 'DailyDevotions', 'devotionId', devotionId);
    if (!cur) throw makeError_('Không tìm thấy Lời Chúa cần sửa.', 'NOT_FOUND');
    wasPublishedToday = cur.publishStatus === 'published';
    updateRecordById_(ctx, 'DailyDevotions', 'devotionId', devotionId, {
      dateKey: "'" + dateKey,
      title: title,
      verseRef: verseRef,
      verseText: verseText,
      translation: 'VIE1925',
      blessing: blessing,
      sourceNote: sourceNote,
      publishStatus: publishStatus,
      updatedAt: now,
      revision: Number(cur.revision || 1) + 1,
    });
  } else {
    devotionId = 'dev_' + Utilities.getUuid().slice(0, 12);
    appendRecord_(ctx, 'DailyDevotions', {
      devotionId: devotionId,
      dateKey: "'" + dateKey,
      title: title,
      verseRef: verseRef,
      verseText: verseText,
      translation: 'VIE1925',
      blessing: blessing,
      sourceNote: sourceNote,
      publishStatus: publishStatus,
      authorId: me.userId,
      createdAt: now,
      updatedAt: now,
      revision: 1,
    });
  }

  // Notify group ONLY when newly published for today (not on every minor edit)
  if (!wasPublishedToday && publishStatus === 'published' && dateKey === todayKey) {
    createNotification_(ctx, {
      recipientId: 'ALL',
      actorId: me.userId,
      category: 'group',
      type: 'daily_devotion',
      title: '📖 Lời Chúa hôm nay (' + verseRef + ')',
      body: title,
      refLetterId: '',
      entityType: 'devotion',
      eventId: 'dev_pub_' + dateKey,
      extra: {
        devotionId: devotionId,
        dateKey: dateKey,
        focus: 'devotion',
      },
    });
  }

  bumpRevision_(ctx, ['devotions', 'notifications']);
  return {
    devotionId: devotionId,
    todayDevotion: getTodayPublishedDevotion_(ctx, todayKey),
    revisions: getRevisionsMap_(ctx),
  };
}

function handleAdminDeleteDevotion_(ctx, payload) {
  var devotionId = String((payload && payload.devotionId) || '').trim();
  var deleted = deleteRecordById_(ctx, 'DailyDevotions', 'devotionId', devotionId);
  if (!deleted) throw makeError_('Không tìm thấy bản ghi Lời Chúa.', 'NOT_FOUND');
  bumpRevision_(ctx, ['devotions']);
  return { deleted: true, revisions: getRevisionsMap_(ctx) };
}

function handleAdminSaveYearSummary_(ctx, me, payload) {
  var year = String((payload && payload.year) || getTodayDateKey_().slice(0, 4)).trim();
  var closingReflection = String((payload && payload.closingReflection) || '').trim();
  var nextYearDirection = String((payload && payload.nextYearDirection) || '').trim();
  var publishStatus = payload && payload.publishStatus === 'published' ? 'published' : 'draft';
  var now = new Date().toISOString();

  var existing = findById_(ctx, 'YearSummaries', 'year', year);
  if (existing) {
    updateRecordById_(ctx, 'YearSummaries', 'year', year, {
      closingReflection: closingReflection,
      nextYearDirection: nextYearDirection,
      publishStatus: publishStatus,
      updatedBy: me.userId,
      updatedAt: now,
      revision: Number(existing.revision || 1) + 1,
    });
  } else {
    appendRecord_(ctx, 'YearSummaries', {
      year: "'" + year,
      closingReflection: closingReflection,
      nextYearDirection: nextYearDirection,
      publishStatus: publishStatus,
      updatedBy: me.userId,
      updatedAt: now,
      revision: 1,
    });
  }

  bumpRevision_(ctx, ['posts']);
  return { saved: true, year: year };
}

function handleAdminGetFollowUpPosts_(ctx, me, payload) {
  var staleDays = Math.max(1, Number((payload && payload.staleDays) || 30));
  var limit = Math.min(50, Math.max(1, Number((payload && payload.limit) || 30)));
  var cutoffMs = Date.now() - staleDays * 24 * 60 * 60 * 1000;
  var membersData = buildMembersData_(ctx, me);
  var allLetters = readTable_(ctx, 'Letters');
  var updates = readTable_(ctx, 'PrayerUpdates');

  var latestUpdateMsByPost = {};
  updates.forEach(function (u) {
    var ms = new Date(u.createdAt).getTime();
    if (!isNaN(ms) && (!latestUpdateMsByPost[u.postId] || ms > latestUpdateMsByPost[u.postId])) {
      latestUpdateMsByPost[u.postId] = ms;
    }
  });

  // Note: Reactions/hearts do NOT count as author status updates (Mục 14)
  var staleWithTouch = [];
  filterAccessiblePosts_(allLetters, me).forEach(function (l) {
    if (getPostType_(l) !== 'prayer') return;
    var st = getPostStatus_(l, 'prayer');
    if (st !== 'praying' && st !== 'waiting') return;
    var lastAuthorTouch = Math.max(
      new Date(l.createdAt).getTime() || 0,
      latestUpdateMsByPost[l.letterId] || 0
    );
    if (lastAuthorTouch <= cutoffMs) {
      staleWithTouch.push({ row: l, touch: lastAuthorTouch });
    }
  });

  // Prioritize the oldest untouched open prayers first and paginate cleanly
  staleWithTouch.sort(function (a, b) {
    return a.touch - b.touch;
  });
  var totalCount = staleWithTouch.length;
  var slicedStale = staleWithTouch.slice(0, limit).map(function (item) {
    return item.row;
  });

  return {
    posts: hydratePosts_(
      slicedStale,
      me,
      membersData.usersMap,
      {
        prayers: readTable_(ctx, 'LetterPrayers'),
        thanksPart: readTable_(ctx, 'ThanksgivingParticipation'),
        reactions: readTable_(ctx, 'PostReactions'),
        comments: readTable_(ctx, 'LetterComments'),
        encouragements: readTable_(ctx, 'LetterEncouragements'),
        updates: updates,
        bookmarks: readTable_(ctx, 'Bookmarks'),
        allLetters: allLetters,
      },
      false
    ),
    totalCount: totalCount,
    hasMore: totalCount > slicedStale.length,
  };
}

function handleAdminExportReport_(ctx, me, payload) {
  var year = String((payload && payload.year) || getTodayDateKey_().slice(0, 4));
  var membersData = buildMembersData_(ctx, me);
  var allLetters = readTable_(ctx, 'Letters');
  var accessible = filterAccessiblePosts_(allLetters, me).filter(function (l) {
    return normalizeDateKey_(l.createdAt).slice(0, 4) === year;
  });

  var headers = ['ID', 'Loai', 'PhamVi', 'AnDanh', 'TacGiaCongKhai', 'TrangThai', 'TieuDe', 'NgayGui', 'NgayNhamLoi'];
  var lines = [headers.join(',')];

  accessible.forEach(function (l) {
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    var sc = getSubjectScope_(l);
    var isAnon = isPostAnonymous_(l);
    var authorPublic = isAnon
      ? 'Thành viên ẩn danh'
      : membersData.usersMap[l.authorId]
      ? String(membersData.usersMap[l.authorId].displayName || membersData.usersMap[l.authorId].fullName)
      : 'Thành viên';

    var row = [
      String(l.letterId),
      pt,
      sc,
      isAnon ? 'true' : 'false',
      authorPublic,
      st,
      String(l.title || ''),
      normalizeDateKey_(l.createdAt),
      l.answeredAt ? normalizeDateKey_(l.answeredAt) : '',
    ].map(escapeCsvCellSafe_);

    lines.push(row.join(','));
  });

  return {
    fileName: 'pray_team_report_' + year + '.csv',
    csvContent: lines.join('\r\n'),
    rowCount: accessible.length,
  };
}

/* ========================================================================== */
/* Notifications v2 (No Self-Notifications + EventId Dedup)                   */
/* ========================================================================== */

function createNotification_(ctx, opts) {
  // Never create notification if recipient equals actor
  if (opts.recipientId && opts.actorId && opts.recipientId === opts.actorId) {
    return;
  }

  var eventId = String(opts.eventId || '');
  var cache = CacheService.getScriptCache();
  var evtCacheKey = eventId
    ? 'NEVT_' + sha256Hex_(eventId + '_' + opts.recipientId).slice(0, 24)
    : '';
  if (eventId) {
    if (evtCacheKey && cache.get(evtCacheKey)) return;
    var needsSheetCheck =
      eventId.indexOf('chk_') === 0 ||
      eventId.indexOf('dev_pub_') === 0 ||
      eventId.indexOf('pub_') === 0 ||
      eventId.indexOf('ans_') === 0;
    if (needsSheetCheck) {
      var existing = readTable_(ctx, 'Notifications').some(function (n) {
        return String(n.eventId) === eventId && String(n.recipientId) === String(opts.recipientId);
      });
      if (existing) {
        try {
          if (evtCacheKey) cache.put(evtCacheKey, '1', 3600);
        } catch (ce) {}
        return;
      }
    }
  }
  try {
    if (evtCacheKey) cache.put(evtCacheKey, '1', 3600);
  } catch (ce2) {}

  var createdAt = new Date().toISOString();
  var notifId = 'ntf_' + Utilities.getUuid().slice(0, 12);
  appendRecord_(ctx, 'Notifications', {
    notifId: notifId,
    recipientId: opts.recipientId,
    category: opts.category,
    type: opts.type,
    title: opts.title,
    body: opts.body,
    refLetterId: opts.refLetterId || '',
    extraJson: JSON.stringify(opts.extra || {}),
    readByJson: '[]',
    createdAt: createdAt,
    actorId: opts.actorId || '',
    eventId: eventId,
    entityType: opts.entityType || '',
    revision: 1,
  });

  enqueuePushForNotification_(ctx, opts, notifId, createdAt);
}

function buildNotificationsForUser_(ctx, me, limit) {
  var raw = readTable_(ctx, 'Notifications');
  var personal = [];
  var group = [];
  var all = [];

  raw.forEach(function (n) {
    var type = String(n.type || '');
    // Hide legacy chat notifications from active v2 flow
    if (type.indexOf('chat') !== -1) return;

    // Server-side self-notification filter (including ALL broadcasts & Admin!)
    if (n.actorId && String(n.actorId) === me.userId) {
      return;
    }

    var isForMe =
      (n.category === 'personal' && String(n.recipientId) === me.userId) ||
      (n.category === 'group' && String(n.recipientId) === 'ALL');
    if (!isForMe) return;

    var readBy = safeParseJson_(n.readByJson, []);
    var extra = safeParseJson_(n.extraJson, {});
    var item = {
      notifId: String(n.notifId),
      category: String(n.category),
      type: type,
      title: String(n.title || ''),
      body: String(n.body || ''),
      refLetterId: String(n.refLetterId || ''),
      entityType: String(n.entityType || ''),
      isRead: readBy.indexOf(me.userId) !== -1,
      createdAt: String(n.createdAt || ''),
    };
    if (extra.commentId) item.commentId = String(extra.commentId);
    if (extra.parentCommentId) item.parentCommentId = String(extra.parentCommentId);
    if (extra.encouragementId) item.encouragementId = String(extra.encouragementId);
    if (extra.focus) item.focus = String(extra.focus);
    if (extra.devotionId) item.devotionId = String(extra.devotionId);

    // Note: actorId is NEVER returned to frontend!
    all.push(item);
    if (item.category === 'personal') personal.push(item);
    else group.push(item);
  });

  var sortDesc = function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  };
  all.sort(sortDesc);
  personal.sort(sortDesc);
  group.sort(sortDesc);

  return {
    items: {
      all: all.slice(0, limit),
      personal: personal.slice(0, limit),
      group: group.slice(0, limit),
    },
    unreadCounts: {
      all: all.filter(function (x) {
        return !x.isRead;
      }).length,
      personal: personal.filter(function (x) {
        return !x.isRead;
      }).length,
      group: group.filter(function (x) {
        return !x.isRead;
      }).length,
    },
  };
}

function handleGetNotifications_(ctx, me, payload) {
  var limit = Math.min(80, Math.max(10, Number((payload && payload.limit) || NOTIF_PAGE_SIZE)));
  var data = buildNotificationsForUser_(ctx, me, limit);
  return {
    notifications: data.items,
    unreadCounts: data.unreadCounts,
  };
}

function handleMarkNotificationsRead_(ctx, me, payload) {
  var category = String((payload && payload.category) || 'all');
  var notifId = String((payload && payload.notifId) || '');
  var sheet = getSpreadsheet_(ctx).getSheetByName('Notifications');
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { updated: 0 };

  var headers = data[0];
  var colId = headers.indexOf('notifId');
  var colRecipient = headers.indexOf('recipientId');
  var colCat = headers.indexOf('category');
  var colActor = headers.indexOf('actorId');
  var colReadBy = headers.indexOf('readByJson');
  var updatedCount = 0;

  var colValues = [];
  for (var r = 1; r < data.length; r++) {
    var rowId = String(data[r][colId]);
    var recipient = String(data[r][colRecipient]);
    var rowCat = String(data[r][colCat]);
    var actorId = colActor !== -1 ? String(data[r][colActor] || '') : '';
    var rawReadBy = data[r][colReadBy];

    var skip = (actorId && actorId === me.userId) || (notifId && rowId !== notifId);
    if (!skip) {
      var isTarget =
        (rowCat === 'personal' && recipient === me.userId) ||
        (rowCat === 'group' && recipient === 'ALL');
      if (isTarget && (category === 'all' || rowCat === category)) {
        var readBy = safeParseJson_(rawReadBy, []);
        if (readBy.indexOf(me.userId) === -1) {
          readBy.push(me.userId);
          rawReadBy = JSON.stringify(readBy);
          data[r][colReadBy] = rawReadBy;
          updatedCount++;
        }
      }
    }
    colValues.push([rawReadBy]);
  }

  if (updatedCount > 0) {
    sheet.getRange(2, colReadBy + 1, colValues.length, 1).setValues(colValues);
    try {
      var nRev = getRevisionsMap_(ctx).notifications || 1;
      CacheService.getScriptCache().remove('TBL_Notifications_' + nRev);
    } catch (e) {}
  }

  var rebuiltNotifs = [];
  for (var ni = 1; ni < data.length; ni++) {
    var nObj = {};
    var nEmpty = true;
    for (var nj = 0; nj < headers.length; nj++) {
      var nVal = data[ni][nj];
      if (nVal !== '' && nVal !== null && nVal !== undefined) nEmpty = false;
      nObj[headers[nj]] = nVal instanceof Date ? nVal.toISOString() : nVal;
    }
    if (!nEmpty) rebuiltNotifs.push(nObj);
  }
  ctx.tables.Notifications = rebuiltNotifs;
  var notifData = buildNotificationsForUser_(ctx, me, NOTIF_PAGE_SIZE);
  return {
    updated: updatedCount,
    notifications: notifData.items,
    unreadCounts: notifData.unreadCounts,
  };
}

/* ========================================================================== */
/* Admin User, Settings & Safe Technical Cleanup                              */
/* ========================================================================== */

function handleAdminCreateUser_(ctx, payload) {
  var fullName = String((payload && payload.fullName) || '').trim();
  var rawUsername = String((payload && payload.username) || '')
    .trim()
    .toLowerCase();
  var rawPwd = payload && payload.password !== undefined ? String(payload.password) : '123456';
  var password = rawPwd === '' ? '123456' : rawPwd;

  if (!fullName) throw makeError_('Vui lòng nhập họ tên thành viên.', 'VALIDATION_ERROR');
  if (!rawUsername || !/^[a-z0-9._-]{3,32}$/.test(rawUsername)) {
    throw makeError_(
      'Tên đăng nhập chỉ dùng chữ thường không dấu, số, ".", "_", "-" (3–32 ký tự).',
      'VALIDATION_ERROR'
    );
  }
  if (password.length < 6) throw makeError_('Mật khẩu tối thiểu 6 ký tự.', 'VALIDATION_ERROR');

  var settings = getSettingsMap_(ctx);
  var maxMembers = Number(settings.maxMembers || 10);
  // Read latest Users rows under ScriptLock to guarantee duplicate-username safety
  var users = readTable_(ctx, 'Users', true);

  var activeMembers = users.filter(function (u) {
    return u.role === 'member' && toBool_(u.isActive);
  });
  if (activeMembers.length >= maxMembers) {
    throw makeError_('Đã đạt giới hạn tối đa ' + maxMembers + ' thành viên Core Team.', 'LIMIT_REACHED');
  }

  var dup = users.some(function (u) {
    return String(u.username || '').toLowerCase() === rawUsername;
  });
  if (dup) {
    var suggestedSuffix = suggestUniqueUsername_(rawUsername, users);
    throw makeError_(
      'Tên đăng nhập "' + rawUsername + '" đã tồn tại. Gợi ý thử: ' + suggestedSuffix,
      'DUPLICATE_USER'
    );
  }

  var colors = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#8E7AB5'];
  var userId = 'usr_' + Utilities.getUuid().slice(0, 10);
  appendRecord_(ctx, 'Users', {
    userId: userId,
    username: rawUsername,
    fullName: fullName,
    passwordHash: hashPasswordV2_(password),
    displayName: '',
    needsNicknameSetup: true,
    isDefaultPassword: password === '123456',
    role: 'member',
    avatarColor: colors[activeMembers.length % colors.length],
    createdAt: new Date().toISOString(),
    lastSeenAt: '',
    isActive: true,
    passwordAlgoVersion: '2',
  });

  bumpRevision_(ctx, ['members']);
  var createdUser = findById_(ctx, 'Users', 'userId', userId);
  return {
    createdUserId: userId,
    user: createdUser ? sanitizeSelfUser_(createdUser) : null,
    revisions: getRevisionsMap_(ctx),
  };
}

function suggestUniqueUsername_(baseUsername, users) {
  var taken = {};
  (users || []).forEach(function (u) {
    taken[String(u.username || '').toLowerCase()] = true;
  });
  for (var i = 2; i <= 99; i++) {
    var suf = String(i);
    var cand = baseUsername.slice(0, 32 - suf.length) + suf;
    if (!taken[cand]) return cand;
  }
  return baseUsername.slice(0, 27) + String(Date.now()).slice(-4);
}

function handleAdminUpdateUser_(ctx, payload) {
  var targetId = String((payload && payload.userId) || '').trim();
  var target = findById_(ctx, 'Users', 'userId', targetId);
  if (!target) throw makeError_('Không tìm thấy tài khoản.', 'NOT_FOUND');

  var patch = {};
  var mustRevokeSessions = false;

  if (payload.fullName !== undefined) {
    var fn = String(payload.fullName).trim();
    if (!fn) throw makeError_('Họ tên không được để trống.', 'VALIDATION_ERROR');
    patch.fullName = fn;
  }
  if (payload.username !== undefined) {
    var nextUsername = String(payload.username).trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(nextUsername)) {
      throw makeError_('Tên đăng nhập mới không hợp lệ.', 'VALIDATION_ERROR');
    }
    if (target.username === 'admin' && nextUsername !== 'admin') {
      throw makeError_('Không thể đổi username của tài khoản admin gốc.', 'FORBIDDEN');
    }
    var dup = readTable_(ctx, 'Users').some(function (u) {
      return u.userId !== targetId && String(u.username || '').toLowerCase() === nextUsername;
    });
    if (dup) throw makeError_('Tên đăng nhập "' + nextUsername + '" đã bị trùng.', 'DUPLICATE_USER');
    patch.username = nextUsername;
  }
  if (payload.displayName !== undefined) {
    var dn = String(payload.displayName).trim();
    if (dn === '') {
      patch.displayName = '';
      patch.needsNicknameSetup = true;
    } else {
      patch.displayName = normalizeDisplayName_(dn);
      patch.needsNicknameSetup = false;
    }
  }
  if (payload.newPassword !== undefined && String(payload.newPassword) !== '') {
    var np = String(payload.newPassword);
    if (np.length < 6) throw makeError_('Mật khẩu mới tối thiểu 6 ký tự.', 'VALIDATION_ERROR');
    patch.passwordHash = hashPasswordV2_(np);
    patch.passwordAlgoVersion = '2';
    patch.isDefaultPassword = np === '123456';
    mustRevokeSessions = true;
  }
  if (payload.isActive !== undefined && target.username !== 'admin') {
    patch.isActive = Boolean(payload.isActive);
    if (!patch.isActive) mustRevokeSessions = true;
  }

  updateRecordById_(ctx, 'Users', 'userId', targetId, patch);
  if (mustRevokeSessions) {
    revokeAllUserSessions_(ctx, targetId);
  }
  bumpRevision_(ctx, ['members', 'posts', 'comments']);
  return { updated: true, revisions: getRevisionsMap_(ctx) };
}

function handleAdminDeleteUser_(ctx, me, payload) {
  var targetId = String((payload && payload.userId) || '').trim();
  var target = findById_(ctx, 'Users', 'userId', targetId);
  if (!target) throw makeError_('Không tìm thấy tài khoản.', 'NOT_FOUND');
  if (target.username === 'admin' || target.userId === me.userId) {
    throw makeError_('Không thể xóa tài khoản admin gốc đang đăng nhập.', 'FORBIDDEN');
  }

  deleteRecordById_(ctx, 'Users', 'userId', targetId);
  revokeAllUserSessions_(ctx, targetId);
  bumpRevision_(ctx, ['members']);
  return { deleted: true, revisions: getRevisionsMap_(ctx) };
}

function handleAdminUpdateSettings_(ctx, payload) {
  if (payload.pinnedFocusTitle !== undefined) {
    upsertSetting_(ctx, 'pinnedFocusTitle', String(payload.pinnedFocusTitle).trim());
  }
  if (payload.pinnedFocusBody !== undefined) {
    upsertSetting_(ctx, 'pinnedFocusBody', String(payload.pinnedFocusBody).trim());
  }
  upsertSetting_(ctx, 'pinnedUpdatedAt', new Date().toISOString());
  bumpRevision_(ctx, ['settings']);
  return { settings: getSettingsMap_(ctx), revisions: getRevisionsMap_(ctx) };
}

function handleAdminCleanupTechnicalLogs_(ctx, payload) {
  var target = String((payload && payload.target) || '');
  var olderThanDays = Math.max(7, Number((payload && payload.olderThanDays) || 90));
  var cutoffMs = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
  var deletedCount = 0;

  // NEVER delete prayers, thanksgivings, answered prayers, comments, or interactions!
  if (target === 'notifications') {
    deletedCount = deleteRecordsWhere_(ctx, 'Notifications', function (row) {
      var ts = new Date(row.createdAt).getTime();
      return !isNaN(ts) && ts <= cutoffMs;
    });
    bumpRevision_(ctx, ['notifications']);
  } else if (target === 'mutation_ledger') {
    deletedCount = deleteRecordsWhere_(ctx, 'MutationLedger', function (row) {
      var ts = new Date(row.createdAt).getTime();
      return !isNaN(ts) && ts <= cutoffMs;
    });
  } else {
    throw makeError_(
      'Chỉ cho phép dọn log kỹ thuật (thông báo cũ hoặc ledger giao dịch); không xóa dữ liệu cầu nguyện/cảm tạ.',
      'VALIDATION_ERROR'
    );
  }

  return { deletedCount: deletedCount, revisions: getRevisionsMap_(ctx) };
}

/* ========================================================================== */
/* Hydration, Permissions & Shared Helpers                                    */
/* ========================================================================== */

function buildMembersData_(ctx, me) {
  var users = readTable_(ctx, 'Users').filter(function (u) {
    return toBool_(u.isActive);
  });
  var usersMap = {};
  var isAdmin = me.role === 'admin';
  var members = users.map(function (u) {
    usersMap[String(u.userId)] = u;
    var fullName = String(u.fullName || '');
    var displayName = String(u.displayName || '');
    var obj = {
      userId: String(u.userId),
      fullName: fullName,
      displayName: displayName || fullName,
      hasCustomNickname: !toBool_(u.needsNicknameSetup),
      role: String(u.role || 'member'),
      avatarColor: String(u.avatarColor || '#D66885'),
      lastSeenAt: String(u.lastSeenAt || ''),
      isActive: true,
    };
    if (isAdmin || u.userId === me.userId) {
      obj.username = String(u.username || '');
      obj.needsNicknameSetup = toBool_(u.needsNicknameSetup);
      obj.isDefaultPassword = toBool_(u.isDefaultPassword);
      obj.createdAt = String(u.createdAt || '');
    }
    return obj;
  });
  return { usersMap: usersMap, members: members };
}

function getPostType_(l) {
  return l && l.postType === 'thanksgiving' ? 'thanksgiving' : 'prayer';
}

function getSubjectScope_(l) {
  return l && l.scope === 'personal' ? 'personal' : 'group';
}

function isDraftPost_(l) {
  return Boolean(l && (toBool_(l.isDraft) || l.visibility === 'draft'));
}

function isPostAnonymous_(l) {
  if (!l) return true;
  if (l.anonymous !== undefined && l.anonymous !== '') {
    return toBool_(l.anonymous);
  }
  // Backward compatibility for legacy records without explicit anonymous column
  return getSubjectScope_(l) === 'personal';
}

function getPostStatus_(l, postType) {
  var pt = postType || getPostType_(l);
  var raw = String((l && l.status) || '');
  if (pt === 'thanksgiving') return 'published';
  if (raw === 'waiting' || raw === 'answered' || raw === 'closed') return raw;
  return 'praying';
}

function canUserReadPost_(l, me) {
  if (!l || l.deletedAt) return false;
  if (isDraftPost_(l)) return String(l.authorId) === me.userId;
  if (l.visibility === 'self_only') return String(l.authorId) === me.userId;
  return true;
}

function filterAccessiblePosts_(allLetters, me) {
  return allLetters.filter(function (l) {
    return !isDraftPost_(l) && canUserReadPost_(l, me);
  });
}

function computeDashboardStats_(accessiblePosts, ctx, todayKey) {
  var openPrayers = 0;
  var answeredPrayers = 0;
  var thanksgivings = 0;

  accessiblePosts.forEach(function (l) {
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    if (pt === 'prayer') {
      if (st === 'praying' || st === 'waiting') openPrayers++;
      else if (st === 'answered') answeredPrayers++;
    } else {
      thanksgivings++;
    }
  });

  var todayCheckedInUsers = {};
  readTable_(ctx, 'CheckIns').forEach(function (ci) {
    if (normalizeDateKey_(ci.dateKey) === todayKey) {
      todayCheckedInUsers[String(ci.userId)] = true;
    }
  });

  return {
    openPrayers: openPrayers,
    answeredPrayers: answeredPrayers,
    thanksgivings: thanksgivings,
    checkedInToday: Object.keys(todayCheckedInUsers).length,
  };
}

function buildSinglePostMutationResult_(ctx, me, postId) {
  var allLetters = readTable_(ctx, 'Letters');
  var target = allLetters.find(function (l) {
    return String(l.letterId) === postId && !l.deletedAt;
  });
  var membersData = buildMembersData_(ctx, me);
  var pt = target ? getPostType_(target) : 'prayer';
  var st = target ? getPostStatus_(target, pt) : 'praying';
  var needFullPostsMap = target && (target.linkedPrayerId || (pt === 'prayer' && st === 'answered'));
  var postsMap = {};
  if (needFullPostsMap) {
    postsMap = indexById_(allLetters, 'letterId');
  } else if (target) {
    postsMap[postId] = target;
  }
  var hydrated = target
    ? hydratePosts_(
        [target],
        me,
        membersData.usersMap,
        {
          prayers: pt === 'prayer' ? readTable_(ctx, 'LetterPrayers') : [],
          thanksPart: pt === 'thanksgiving' || st === 'answered' ? readTable_(ctx, 'ThanksgivingParticipation') : [],
          reactions: readTable_(ctx, 'PostReactions'),
          comments: readTable_(ctx, 'LetterComments'),
          encouragements: readTable_(ctx, 'LetterEncouragements'),
          updates: pt === 'prayer' ? readTable_(ctx, 'PrayerUpdates') : [],
          bookmarks: readTable_(ctx, 'Bookmarks'),
          allPostsMap: postsMap,
        },
        true
      )
    : [];
  return {
    post: hydrated[0] || null,
    revisions: getRevisionsMap_(ctx),
  };
}

function hydratePosts_(posts, me, usersMap, tables, includeFullDetails) {
  if (!posts || posts.length === 0) return [];
  var pagePostIdSet = {};
  var neededParentIdSet = {};
  for (var pi = 0; pi < posts.length; pi++) {
    var pItem = posts[pi];
    if (!pItem) continue;
    pagePostIdSet[String(pItem.letterId)] = true;
    if (pItem.linkedPrayerId) neededParentIdSet[String(pItem.linkedPrayerId)] = true;
  }

  var prayersByPost = groupForPostIds_(tables.prayers, 'letterId', pagePostIdSet);
  var thanksByPost = groupForPostIds_(tables.thanksPart, 'postId', pagePostIdSet);
  var reactionsByPost = groupForPostIds_(tables.reactions, 'postId', pagePostIdSet);
  var commentsByPost = groupForPostIds_(tables.comments, 'letterId', pagePostIdSet);
  var encsByPost = groupForPostIds_(tables.encouragements, 'letterId', pagePostIdSet);
  var updatesByPost = groupForPostIds_(tables.updates, 'postId', pagePostIdSet);

  var myBookmarkSet = {};
  (tables.bookmarks || []).forEach(function (b) {
    if (b.userId === me.userId && pagePostIdSet[String(b.postId)]) myBookmarkSet[String(b.postId)] = true;
  });

  var linkedThanksByPrayer = {};
  var parentPostsById = {};
  if (Array.isArray(tables.allLetters)) {
    for (var ai = 0; ai < tables.allLetters.length; ai++) {
      var item = tables.allLetters[ai];
      var itemId = String(item.letterId);
      if (neededParentIdSet[itemId]) {
        parentPostsById[itemId] = item;
      }
      if (
        item.linkedPrayerId &&
        pagePostIdSet[String(item.linkedPrayerId)] &&
        !item.deletedAt &&
        !isDraftPost_(item) &&
        canUserReadPost_(item, me)
      ) {
        var lpid = String(item.linkedPrayerId);
        if (!linkedThanksByPrayer[lpid]) linkedThanksByPrayer[lpid] = [];
        linkedThanksByPrayer[lpid].push(item);
      }
    }
  } else if (tables.allPostsMap) {
    parentPostsById = tables.allPostsMap;
    Object.keys(tables.allPostsMap).forEach(function (pid) {
      var item = tables.allPostsMap[pid];
      if (
        item.linkedPrayerId &&
        pagePostIdSet[String(item.linkedPrayerId)] &&
        !item.deletedAt &&
        !isDraftPost_(item) &&
        canUserReadPost_(item, me)
      ) {
        var lpid = String(item.linkedPrayerId);
        if (!linkedThanksByPrayer[lpid]) linkedThanksByPrayer[lpid] = [];
        linkedThanksByPrayer[lpid].push(item);
      }
    });
  }

  return posts.map(function (l) {
    var postId = String(l.letterId);
    var pt = getPostType_(l);
    var st = getPostStatus_(l, pt);
    var sc = getSubjectScope_(l);
    var isAnon = isPostAnonymous_(l);
    var isMine = String(l.authorId) === me.userId;

    var lPrayers = prayersByPost[postId] || [];
    var hasPrayed = lPrayers.some(function (p) {
      return p.userId === me.userId;
    });

    var lThanks = thanksByPost[postId] || [];
    var hasJoinedThanks = lThanks.some(function (t) {
      return t.userId === me.userId;
    });

    var lReacts = reactionsByPost[postId] || [];
    var reactionCounts = {};
    var myReaction = '';
    lReacts.forEach(function (r) {
      var ic = LEGACY_REACTION_MAP[r.icon] || String(r.icon);
      reactionCounts[ic] = (reactionCounts[ic] || 0) + 1;
      if (r.userId === me.userId) myReaction = ic;
    });

    var activeComments = (commentsByPost[postId] || []).filter(function (c) {
      return !c.deletedAt;
    });
    var commentSlice = includeFullDetails ? activeComments : activeComments.slice(-3);
    var formattedComments = formatCommentsForPost_(commentSlice, l, me, usersMap);

    // Private encouragements ONLY visible to author OR sender; NEVER leak authorId!
    var lPrivMsgs = (encsByPost[postId] || [])
      .filter(function (pm) {
        return pm.type === 'private_msg' && (isMine || pm.senderId === me.userId);
      })
      .map(function (pm) {
        var sender = usersMap[pm.senderId];
        var isSenderSelf = pm.senderId === me.userId;
        var hideName = toBool_(pm.hideSenderName);
        return {
          id: String(pm.id),
          message: String(pm.message || ''),
          createdAt: String(pm.createdAt || ''),
          isFromMe: isSenderSelf,
          senderLabel: isSenderSelf
            ? 'Bạn đã gửi'
            : hideName
            ? 'Một thành viên ẩn danh 🕊️'
            : sender
            ? String(sender.displayName || sender.fullName || 'Thành viên')
            : 'Thành viên',
        };
      });

    var postUpdates = (updatesByPost[postId] || [])
      .map(function (u) {
        return {
          updateId: String(u.updateId),
          eventType: String(u.eventType || 'progress'),
          content: String(u.content || ''),
          milestoneAt: String(u.milestoneAt || u.createdAt || ''),
          createdAt: String(u.createdAt || ''),
        };
      })
      .sort(function (a, b) {
        return String(a.createdAt).localeCompare(String(b.createdAt));
      });

    // Safe two-way links ONLY if user has permission to read linked post (NO author leak!)
    var linkedPrayerSummary = null;
    var lpidKey = l.linkedPrayerId ? String(l.linkedPrayerId) : '';
    if (lpidKey && parentPostsById[lpidKey]) {
      var lp = parentPostsById[lpidKey];
      if (!lp.deletedAt && !isDraftPost_(lp) && canUserReadPost_(lp, me)) {
        linkedPrayerSummary = {
          postId: String(lp.letterId),
          title: String(lp.title || 'Nan đề gốc'),
          createdAt: String(lp.createdAt || ''),
          answeredAt: String(lp.answeredAt || ''),
        };
      }
    }

    var linkedThanksList = (linkedThanksByPrayer[postId] || []).map(function (lt) {
      return {
        postId: String(lt.letterId),
        title: String(lt.title || 'Lời cảm tạ liên kết'),
        contentPreview: String(lt.content || '').slice(0, 180),
        createdAt: String(lt.createdAt || ''),
        anonymous: isPostAnonymous_(lt),
      };
    });

    var authorUser = usersMap[l.authorId];
    return {
      letterId: postId,
      postId: postId,
      postType: pt,
      subjectScope: sc,
      scope: sc,
      anonymous: isAnon,
      visibility: String(l.visibility || (isDraftPost_(l) ? 'draft' : 'team')),
      title: String(l.title || ''),
      content: String(l.content || ''),
      tags: safeParseJson_(l.tagsJson, []),
      isUrgent: toBool_(l.isUrgent),
      status: st,
      isDraft: isDraftPost_(l),
      isMine: isMine,
      createdAt: String(l.createdAt || ''),
      updatedAt: String(l.updatedAt || l.createdAt || ''),
      answeredAt: String(l.answeredAt || ''),
      closedAt: String(l.closedAt || ''),
      revision: Number(l.revision || 1),
      // STRICT ANONYMITY: No authorId, username, fullName, or observerAuthor EVER returned when anonymous!
      authorDisplay: isAnon
        ? 'Thành viên ẩn danh 🕊️'
        : authorUser
        ? String(authorUser.displayName || authorUser.fullName || 'Thành viên')
        : 'Thành viên',
      authorAvatarColor: isAnon
        ? '#74649B'
        : String((authorUser && authorUser.avatarColor) || '#D66885'),
      publicAuthorId: !isAnon ? String(l.authorId) : '',
      prayerCount: lPrayers.length,
      hasPrayed: hasPrayed,
      thanksCount: lThanks.length,
      hasJoinedThanks: hasJoinedThanks,
      reactionCounts: reactionCounts,
      myReaction: myReaction,
      commentCount: activeComments.length,
      comments: formattedComments,
      hasMoreComments: !includeFullDetails && activeComments.length > 3,
      privateEncouragements: lPrivMsgs,
      updates: postUpdates,
      isBookmarked: Boolean(myBookmarkSet[postId]),
      linkedPrayer: linkedPrayerSummary,
      linkedThanksgivings: linkedThanksList,
    };
  });
}

function formatCommentsForPost_(comments, post, me, usersMap) {
  var postIsAnon = isPostAnonymous_(post);
  return comments.map(function (c) {
    var cUser = usersMap[c.authorId];
    var isCommentMine = String(c.authorId) === me.userId;
    var hideAsAnonAuthor =
      postIsAnon && toBool_(c.asAnonymousAuthor) && String(c.authorId) === String(post.authorId);
    return {
      id: String(c.id),
      parentCommentId: String(c.parentCommentId || ''),
      content: String(c.content || ''),
      createdAt: String(c.createdAt || ''),
      updatedAt: String(c.updatedAt || c.createdAt || ''),
      isMine: isCommentMine,
      isAnonAuthorReply: hideAsAnonAuthor,
      authorLabel: hideAsAnonAuthor
        ? 'Tác giả ẩn danh 🕊️'
        : cUser
        ? String(cUser.displayName || cUser.fullName || 'Thành viên')
        : 'Thành viên cũ',
      authorAvatarColor: hideAsAnonAuthor
        ? '#74649B'
        : String((cUser && cUser.avatarColor) || '#D66885'),
    };
  });
}

function emitPostPublishedNotification_(ctx, me, postId, postType, scope, anonymous, title, isUrgent) {
  var urgentPrefix = isUrgent ? '🔥 [Khẩn thiết] ' : '';
  var typeLabel = postType === 'thanksgiving' ? 'lời cảm tạ' : 'nan đề';
  var scopeLabel = scope === 'personal' ? 'Cá nhân' : 'Nhóm nhỏ';
  var senderLabel = anonymous ? 'Một thành viên ẩn danh' : String(me.displayName || me.fullName);

  createNotification_(ctx, {
    recipientId: 'ALL',
    actorId: me.userId,
    category: 'group',
    type: postType === 'thanksgiving' ? 'new_thanksgiving' : 'new_prayer',
    title: urgentPrefix + senderLabel + ' vừa gửi ' + typeLabel + ' (' + scopeLabel + ')',
    body: title ? '"' + title + '"' : 'Hãy cùng đọc và hiệp ý nhé.',
    refLetterId: postId,
    entityType: postType,
    eventId: 'pub_' + postId,
    extra: {
      anonymous: Boolean(anonymous),
      isUrgent: Boolean(isUrgent),
      postType: postType,
      scope: scope,
      focus: 'post',
    },
  });
}

function buildRecentCheckIns_(ctx, daysBack) {
  var cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysBack);
  var cutoffKey = Utilities.formatDate(cutoff, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');

  return readTable_(ctx, 'CheckIns')
    .filter(function (ci) {
      return normalizeDateKey_(ci.dateKey) >= cutoffKey;
    })
    .map(function (ci) {
      return {
        id: String(ci.id),
        userId: String(ci.userId),
        dateKey: normalizeDateKey_(ci.dateKey),
        mood: String(ci.mood || ''),
        note: String(ci.note || ''),
        checkedInAt: String(ci.checkedInAt || ''),
      };
    });
}

function getAuthEpoch_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get('AUTH_EPOCH_V2');
  if (c) return c;
  var p = PropertiesService.getScriptProperties().getProperty('AUTH_EPOCH_V2') || '1';
  try {
    cache.put('AUTH_EPOCH_V2', p, 300);
  } catch (e) {}
  return p;
}

function bumpAuthEpoch_() {
  var props = PropertiesService.getScriptProperties();
  var next = String(Number(props.getProperty('AUTH_EPOCH_V2') || '1') + 1);
  props.setProperty('AUTH_EPOCH_V2', next);
  try {
    CacheService.getScriptCache().put('AUTH_EPOCH_V2', next, 300);
  } catch (e) {}
  return next;
}

function requireAuth_(ctx, token) {
  if (!token) throw makeError_('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'UNAUTHORIZED');
  var cache = CacheService.getScriptCache();
  var epoch = getAuthEpoch_();
  var cacheKey = 'SESS_' + epoch + '_' + sha256Hex_(token).slice(0, 24);
  var cachedRaw = cache.get(cacheKey);
  if (cachedRaw) {
    var parsed = safeParseJson_(cachedRaw, null);
    if (parsed && parsed.user && parsed.expiresAt) {
      if (new Date(parsed.expiresAt).getTime() >= Date.now() && toBool_(parsed.user.isActive)) {
        return parsed.user;
      }
    }
  }

  var session = findById_(ctx, 'Sessions', 'token', token);
  if (!session || session.revokedAt) {
    throw makeError_('Phiên đăng nhập không hợp lệ.', 'UNAUTHORIZED');
  }
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    throw makeError_('Phiên đăng nhập đã hết hạn.', 'UNAUTHORIZED');
  }
  var user = findById_(ctx, 'Users', 'userId', session.userId);
  if (!user || !toBool_(user.isActive)) {
    throw makeError_('Tài khoản không còn hoạt động.', 'UNAUTHORIZED');
  }
  try {
    cache.put(cacheKey, JSON.stringify({ user: user, expiresAt: session.expiresAt }), 180);
  } catch (e) {}
  return user;
}

function requireAdmin_(me) {
  if (!me || me.role !== 'admin') {
    throw makeError_(
      'Chỉ tài khoản Admin (Người quan sát) mới có quyền thực hiện thao tác này.',
      'FORBIDDEN'
    );
  }
}

function sanitizeSelfUser_(u) {
  var fullName = String(u.fullName || '');
  var displayName = String(u.displayName || '');
  return {
    userId: String(u.userId),
    username: String(u.username || ''),
    fullName: fullName,
    displayName: displayName,
    effectiveName: displayName || fullName,
    needsNicknameSetup: toBool_(u.needsNicknameSetup),
    isDefaultPassword: toBool_(u.isDefaultPassword),
    role: String(u.role || 'member'),
    avatarColor: String(u.avatarColor || '#D66885'),
    lastSeenAt: String(u.lastSeenAt || ''),
  };
}

function normalizeDisplayName_(raw) {
  var cleaned = String(raw || '').trim();
  var count = countGraphemes_(cleaned);
  if (count < 1) {
    throw makeError_('Biệt danh / tên hiển thị không được để trống.', 'VALIDATION_ERROR');
  }
  if (count >= 40) {
    throw makeError_(
      'Tên hiển thị phải dưới 40 ký tự (tối đa 39 ký tự bao gồm cả icon/emoji). Hiện tại: ' + count,
      'VALIDATION_ERROR'
    );
  }
  return cleaned;
}

function countGraphemes_(str) {
  var value = String(str || '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    var seg = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    var count = 0;
    var iter = seg.segment(value)[Symbol.iterator]();
    while (!iter.next().done) count++;
    return count;
  }
  return Array.from(value).length;
}

function normalizeVietnameseSearch_(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSearchSnippet_(content, updatesText, rawQuery) {
  var combined = content + (updatesText ? ' • Cập nhật: ' + updatesText : '');
  if (!rawQuery) return combined.slice(0, 160);
  var normCombined = normalizeVietnameseSearch_(combined);
  var normQ = normalizeVietnameseSearch_(rawQuery.split(/\s+/)[0] || '');
  var idx = normQ ? normCombined.indexOf(normQ) : -1;
  if (idx <= 30) return combined.slice(0, 170);
  var start = Math.max(0, idx - 35);
  return (start > 0 ? '...' : '') + combined.slice(start, start + 170);
}

function escapeCsvCellSafe_(val) {
  var s = String(val === null || val === undefined ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return '"' + s.replace(/"/g, '""') + '"';
}

function hashPasswordV2_(password) {
  var salt = Utilities.getUuid().slice(0, 16);
  return 'v2$' + salt + '$' + stretchedHash_(salt, password);
}

function verifyPassword_(password, stored) {
  var s = String(stored || '');
  if (s.indexOf('v2$') === 0) {
    var partsV2 = s.split('$');
    if (partsV2.length !== 3) return false;
    return stretchedHash_(partsV2[1], password) === partsV2[2];
  }
  var parts = s.split('$');
  if (parts.length !== 2) return false;
  return sha256Hex_(parts[0] + ':' + password) === parts[1];
}

function stretchedHash_(salt, password) {
  var acc = salt + ':' + password;
  for (var i = 0; i < 64; i++) {
    acc = sha256Hex_(acc + ':' + salt);
  }
  return acc;
}

function sha256Hex_(input) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return raw
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function getTodayDateKey_() {
  return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
}

function normalizeDateKey_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  }
  var str = String(val).trim().replace(/^'+/, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    var d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    }
  }
  return str.slice(0, 10);
}

function extractVietnamYearMonth_(isoOrDate) {
  var dk = normalizeDateKey_(isoOrDate);
  return {
    year: dk.slice(0, 4),
    month: dk.slice(5, 7),
  };
}

function getSettingsMap_(ctx) {
  if (ctx && ctx.settings) return ctx.settings;
  var cache = CacheService.getScriptCache();
  var cached = cache.get('SETTINGS_V2');
  if (cached) {
    var parsed = safeParseJson_(cached, null);
    if (parsed) {
      if (ctx) ctx.settings = parsed;
      return parsed;
    }
  }
  var rows = readTable_(ctx, 'Settings');
  var map = {};
  rows.forEach(function (r) {
    map[String(r.key)] = r.value !== undefined && r.value !== null ? String(r.value) : '';
  });
  try {
    cache.put('SETTINGS_V2', JSON.stringify(map), 120);
  } catch (e) {
    // Ignore
  }
  if (ctx) ctx.settings = map;
  return map;
}

function upsertSetting_(ctx, key, value) {
  var sheet = getSpreadsheet_(ctx).getSheetByName('Settings');
  var data = sheet.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]) === String(key)) {
      sheet.getRange(r + 1, 2).setValue(String(value));
      ctx.tables.Settings = null;
      ctx.settings = null;
      return;
    }
  }
  sheet.appendRow([String(key), String(value)]);
  ctx.tables.Settings = null;
  ctx.settings = null;
}

function getSheetCached_(ctx, sheetName) {
  if (ctx && ctx.sheets && ctx.sheets[sheetName]) return ctx.sheets[sheetName];
  var sh = getSpreadsheet_(ctx).getSheetByName(sheetName);
  if (ctx && ctx.sheets && sh) ctx.sheets[sheetName] = sh;
  return sh;
}

var REV_CACHED_TABLES_ = {
  Users: 'members',
  DailyDevotions: 'devotions',
  Bookmarks: 'bookmarks',
  CheckIns: 'checkIns',
  Notifications: 'notifications',
  LetterPrayers: 'prayers',
  ThanksgivingParticipation: 'thanksgiving',
  PostReactions: 'reactions',
  PrayerUpdates: 'updates',
  YearSummaries: 'posts',
};

function invalidateUsersTableCache_(ctx) {
  try {
    var stamp = String((getRevisionsMap_(ctx).members || 1));
    CacheService.getScriptCache().remove('TBL_Users_' + stamp);
  } catch (e) {}
}

function readTable_(ctx, sheetName, noCache) {
  if (!noCache && ctx && ctx.tables && ctx.tables[sheetName]) {
    return ctx.tables[sheetName];
  }
  var revDomain = !noCache ? REV_CACHED_TABLES_[sheetName] : '';
  var tblCacheKey = '';
  if (revDomain) {
    var stamp = revDomain === 'authEpoch' ? getAuthEpoch_() : String((getRevisionsMap_(ctx)[revDomain] || 1));
    tblCacheKey = 'TBL_' + sheetName + '_' + stamp;
    try {
      var cached = CacheService.getScriptCache().get(tblCacheKey);
      if (cached) {
        var parsedRows = safeParseJson_(cached, null);
        if (Array.isArray(parsedRows)) {
          if (ctx && ctx.tables) ctx.tables[sheetName] = parsedRows;
          return parsedRows;
        }
      }
    } catch (ce) {}
  }

  var sheet = getSheetCached_(ctx, sheetName);
  if (!sheet) {
    if (ctx && ctx.tables) ctx.tables[sheetName] = [];
    return [];
  }
  var values = sheet.getDataRange().getValues();
  if (!values || values.length <= 1) {
    if (ctx && ctx.tables) ctx.tables[sheetName] = [];
    return [];
  }
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    var empty = true;
    for (var j = 0; j < headers.length; j++) {
      var val = values[i][j];
      if (val !== '' && val !== null && val !== undefined) empty = false;
      obj[headers[j]] = val instanceof Date ? val.toISOString() : val;
    }
    if (!empty) rows.push(obj);
  }
  if (ctx && ctx.tables) ctx.tables[sheetName] = rows;
  if (tblCacheKey) {
    try {
      var serialized = JSON.stringify(rows);
      if (serialized.length < 90000) {
        CacheService.getScriptCache().put(tblCacheKey, serialized, 120);
      }
    } catch (ce2) {}
  }
  return rows;
}

function findById_(ctx, sheetName, idField, idValue) {
  var rows = readTable_(ctx, sheetName);
  return (
    rows.find(function (r) {
      return String(r[idField]) === String(idValue);
    }) || null
  );
}

function appendRecord_(ctx, sheetName, record) {
  var sheet = getSheetCached_(ctx, sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var objCopy = {};
  var row = headers.map(function (h) {
    var v = record[h] !== undefined ? record[h] : '';
    var clean = typeof v === 'string' && v.charAt(0) === "'" ? v.slice(1) : v;
    objCopy[h] = clean instanceof Date ? clean.toISOString() : clean;
    return v;
  });
  sheet.appendRow(row);
  if (ctx && ctx.tables && Array.isArray(ctx.tables[sheetName])) {
    ctx.tables[sheetName].push(objCopy);
  }
}

function updateRecordById_(ctx, sheetName, idField, idValue, patch) {
  var sheet = getSheetCached_(ctx, sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return false;
  var headers = values[0];
  var idCol = headers.indexOf(idField);
  var matched = false;
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idCol]) === String(idValue)) {
      var updatedRow = values[r].slice();
      Object.keys(patch).forEach(function (k) {
        var col = headers.indexOf(k);
        if (col !== -1) {
          var v = patch[k];
          updatedRow[col] = v;
        }
      });
      sheet.getRange(r + 1, 1, 1, headers.length).setValues([updatedRow]);
      values[r] = updatedRow;
      matched = true;
      break;
    }
  }
  if (!matched) return false;
  if (ctx && ctx.tables) {
    var rebuilt = [];
    for (var i = 1; i < values.length; i++) {
      var obj = {};
      var empty = true;
      for (var j = 0; j < headers.length; j++) {
        var val = values[i][j];
        if (val !== '' && val !== null && val !== undefined) empty = false;
        var clean = typeof val === 'string' && val.charAt(0) === "'" ? val.slice(1) : val;
        obj[headers[j]] = clean instanceof Date ? clean.toISOString() : clean;
      }
      if (!empty) rebuilt.push(obj);
    }
    ctx.tables[sheetName] = rebuilt;
  }
  return true;
}

function deleteRecordById_(ctx, sheetName, idField, idValue) {
  return (
    deleteRecordsWhere_(ctx, sheetName, function (row) {
      return String(row[idField]) === String(idValue);
    }) > 0
  );
}

function deleteRecordsWhere_(ctx, sheetName, predicate) {
  var sheet = getSpreadsheet_(ctx).getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return 0;
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var deleted = 0;

  for (var r = values.length - 1; r >= 1; r--) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var val = values[r][j];
      obj[headers[j]] = val instanceof Date ? val.toISOString() : val;
    }
    if (predicate(obj)) {
      sheet.deleteRow(r + 1);
      deleted++;
    }
  }
  if (ctx && ctx.tables) ctx.tables[sheetName] = null;
  return deleted;
}

function groupBy_(rows, keyField) {
  var map = {};
  (rows || []).forEach(function (r) {
    var k = String(r[keyField] || '');
    if (!map[k]) map[k] = [];
    map[k].push(r);
  });
  return map;
}

function groupForPostIds_(rows, keyField, idSet) {
  var map = {};
  if (!rows || !rows.length) return map;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var k = String(r[keyField] || '');
    if (!idSet[k]) continue;
    if (!map[k]) map[k] = [];
    map[k].push(r);
  }
  return map;
}

function indexById_(rows, idField) {
  var map = {};
  (rows || []).forEach(function (r) {
    map[String(r[idField])] = r;
  });
  return map;
}

function toBool_(val) {
  return val === true || val === 'true' || val === 'TRUE' || val === 1;
}

function safeParseJson_(str, fallback) {
  try {
    if (!str) return fallback;
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/* ========================================================================== */
/* Mobile Web Push Notifications (FCM HTTP v1 + Non-Blocking Outbox V2.1.0)  */
/* ========================================================================== */

var PUSH_DEFAULT_PREFS = {
  pushEnabled: true,
  prefNewPrayer: true,
  prefNewThanksgiving: true,
  prefPrayerAnswered: true,
  prefCommentReply: true,
  prefReaction: true,
  prefPrayerJoined: true,
  prefPrivateEncouragement: true,
  prefDailyDevotion: false,
  prefCheckIn: false,
  dndEnabled: false,
  dndStart: '22:00',
  dndEnd: '07:00',
};

var PUSH_OUTBOX_TTL_MS = 12 * 60 * 60 * 1000;
var PUSH_MAX_RETRIES = 4;
var PUSH_MAX_BATCH = 15;
var PUSH_REACTION_COOLDOWN_MS = 45 * 1000;

function toBoolWithDefault_(val, defVal) {
  if (val === '' || val === null || val === undefined) return Boolean(defVal);
  return toBool_(val);
}

function getPushPublicConfig_() {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('FCM_WEB_API_KEY') || '').trim();
  var authDomain = String(props.getProperty('FCM_WEB_AUTH_DOMAIN') || '').trim();
  var projectId = String(props.getProperty('FCM_PROJECT_ID') || '').trim();
  var storageBucket = String(props.getProperty('FCM_WEB_STORAGE_BUCKET') || '').trim();
  var senderId = String(props.getProperty('FCM_WEB_MESSAGING_SENDER_ID') || '').trim();
  var appId = String(props.getProperty('FCM_WEB_APP_ID') || '').trim();
  var vapidKey = String(props.getProperty('FCM_VAPID_KEY') || '').trim();
  var priv = getPushPrivateConfig_();

  var hasWebConfig = Boolean(apiKey && projectId && senderId && appId);
  return {
    configured: Boolean(hasWebConfig && vapidKey),
    serverReady: Boolean(
      priv.projectId && ((priv.clientEmail && priv.privateKey) || priv.useScriptOAuth)
    ),
    webConfig: hasWebConfig
      ? {
          apiKey: apiKey,
          authDomain: authDomain || projectId + '.firebaseapp.com',
          projectId: projectId,
          storageBucket: storageBucket || projectId + '.firebasestorage.app',
          messagingSenderId: senderId,
          appId: appId,
        }
      : null,
    vapidKey: vapidKey,
  };
}

function getPushPrivateConfig_() {
  var props = PropertiesService.getScriptProperties();
  var rawKey = String(props.getProperty('FCM_SA_PRIVATE_KEY') || '').trim();
  if (rawKey.indexOf('\\n') !== -1) {
    rawKey = rawKey.replace(/\\n/g, '\n');
  }
  return {
    projectId: String(props.getProperty('FCM_PROJECT_ID') || '').trim(),
    clientEmail: String(props.getProperty('FCM_SA_CLIENT_EMAIL') || '').trim(),
    privateKey: rawKey,
    useScriptOAuth: String(props.getProperty('FCM_USE_SCRIPT_OAUTH') || '') === 'true',
  };
}

function buildDefaultPushPrefsObj_(userId) {
  return {
    userId: String(userId || ''),
    pushEnabled: PUSH_DEFAULT_PREFS.pushEnabled,
    prefNewPrayer: PUSH_DEFAULT_PREFS.prefNewPrayer,
    prefNewThanksgiving: PUSH_DEFAULT_PREFS.prefNewThanksgiving,
    prefPrayerAnswered: PUSH_DEFAULT_PREFS.prefPrayerAnswered,
    prefCommentReply: PUSH_DEFAULT_PREFS.prefCommentReply,
    prefReaction: PUSH_DEFAULT_PREFS.prefReaction,
    prefPrayerJoined: PUSH_DEFAULT_PREFS.prefPrayerJoined,
    prefPrivateEncouragement: PUSH_DEFAULT_PREFS.prefPrivateEncouragement,
    prefDailyDevotion: PUSH_DEFAULT_PREFS.prefDailyDevotion,
    prefCheckIn: PUSH_DEFAULT_PREFS.prefCheckIn,
    dndEnabled: PUSH_DEFAULT_PREFS.dndEnabled,
    dndStart: PUSH_DEFAULT_PREFS.dndStart,
    dndEnd: PUSH_DEFAULT_PREFS.dndEnd,
    updatedAt: '',
  };
}

function normalizePushPrefRow_(row, userId) {
  if (!row) return buildDefaultPushPrefsObj_(userId);
  return {
    userId: String(row.userId || userId || ''),
    pushEnabled: toBoolWithDefault_(row.pushEnabled, PUSH_DEFAULT_PREFS.pushEnabled),
    prefNewPrayer: toBoolWithDefault_(row.prefNewPrayer, PUSH_DEFAULT_PREFS.prefNewPrayer),
    prefNewThanksgiving: toBoolWithDefault_(
      row.prefNewThanksgiving,
      PUSH_DEFAULT_PREFS.prefNewThanksgiving
    ),
    prefPrayerAnswered: toBoolWithDefault_(
      row.prefPrayerAnswered,
      PUSH_DEFAULT_PREFS.prefPrayerAnswered
    ),
    prefCommentReply: toBoolWithDefault_(
      row.prefCommentReply,
      PUSH_DEFAULT_PREFS.prefCommentReply
    ),
    prefReaction: toBoolWithDefault_(row.prefReaction, PUSH_DEFAULT_PREFS.prefReaction),
    prefPrayerJoined: toBoolWithDefault_(
      row.prefPrayerJoined,
      PUSH_DEFAULT_PREFS.prefPrayerJoined
    ),
    prefPrivateEncouragement: toBoolWithDefault_(
      row.prefPrivateEncouragement,
      PUSH_DEFAULT_PREFS.prefPrivateEncouragement
    ),
    prefDailyDevotion: toBoolWithDefault_(
      row.prefDailyDevotion,
      PUSH_DEFAULT_PREFS.prefDailyDevotion
    ),
    prefCheckIn: toBoolWithDefault_(row.prefCheckIn, PUSH_DEFAULT_PREFS.prefCheckIn),
    dndEnabled: toBoolWithDefault_(row.dndEnabled, PUSH_DEFAULT_PREFS.dndEnabled),
    dndStart: validateHhMmOrDefault_(row.dndStart, PUSH_DEFAULT_PREFS.dndStart),
    dndEnd: validateHhMmOrDefault_(row.dndEnd, PUSH_DEFAULT_PREFS.dndEnd),
    updatedAt: String(row.updatedAt || ''),
  };
}

function validateHhMmOrDefault_(val, defVal) {
  var s = String(val || '').trim();
  if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(s)) return s;
  return defVal;
}

function getPushPrefsForUser_(ctx, userId) {
  var rows = readTable_(ctx, 'PushPreferences');
  var row = rows.find(function (r) {
    return String(r.userId) === String(userId);
  });
  return normalizePushPrefRow_(row, userId);
}

function mapNotifTypeToPrefKey_(type) {
  switch (String(type || '')) {
    case 'new_prayer':
      return 'prefNewPrayer';
    case 'new_thanksgiving':
      return 'prefNewThanksgiving';
    case 'prayer_answered':
      return 'prefPrayerAnswered';
    case 'letter_comment':
    case 'comment_reply':
      return 'prefCommentReply';
    case 'post_reaction':
      return 'prefReaction';
    case 'prayed_for_you':
    case 'thanksgiving_joined':
      return 'prefPrayerJoined';
    case 'private_encouragement':
      return 'prefPrivateEncouragement';
    case 'daily_devotion':
      return 'prefDailyDevotion';
    case 'member_checkin':
      return 'prefCheckIn';
    case 'test_push':
      return '_always_allow';
    default:
      return '';
  }
}

function getVietnamHhMm_(dateObj) {
  var formatted = Utilities.formatDate(
    dateObj || new Date(),
    'Asia/Ho_Chi_Minh',
    'yyyy-MM-dd HH:mm:ss'
  );
  var match = String(formatted).match(/(\d{2}):(\d{2})(?::\d{2})?$/);
  return match ? match[1] + ':' + match[2] : '12:00';
}

function parseHhMmToMinutes_(hhMm) {
  var m = String(hhMm || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function isWithinDndWindow_(prefs, dateObj) {
  if (!prefs || !prefs.dndEnabled) return false;
  var startMin = parseHhMmToMinutes_(prefs.dndStart || '22:00');
  var endMin = parseHhMmToMinutes_(prefs.dndEnd || '07:00');
  if (startMin < 0 || endMin < 0 || startMin === endMin) return false;
  var curMin = parseHhMmToMinutes_(getVietnamHhMm_(dateObj || new Date()));
  if (curMin < 0) return false;
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}

function buildNotificationDeepLinkUrl_(opts, extra) {
  var params = [];
  if (opts && opts.refLetterId) {
    params.push('openPost=' + encodeURIComponent(String(opts.refLetterId)));
  }
  if (extra && extra.commentId) {
    params.push('commentId=' + encodeURIComponent(String(extra.commentId)));
  }
  if (extra && extra.encouragementId) {
    params.push('encouragementId=' + encodeURIComponent(String(extra.encouragementId)));
  }
  if (extra && extra.focus) {
    params.push('focus=' + encodeURIComponent(String(extra.focus)));
  }
  if (opts && opts.type === 'daily_devotion') {
    params.push('nav=home');
  } else if (opts && opts.type === 'member_checkin') {
    params.push('nav=checkin');
  }
  return './' + (params.length ? '?' + params.join('&') : '');
}

function buildSafePushPayload_(ctx, opts, notifId) {
  var extra = (opts && opts.extra) || {};
  var type = String((opts && opts.type) || '');
  var postId = String((opts && opts.refLetterId) || '');
  var isAnonPost = Boolean(extra.anonymous);
  if (postId && extra.anonymous === undefined) {
    var postRow = findById_(ctx, 'Letters', 'letterId', postId);
    if (postRow) isAnonPost = isPostAnonymous_(postRow);
  }
  var hideActor = Boolean(isAnonPost || extra.isAnonAuthorReply || extra.hideActorName);
  var safeActorName = '';
  if (!hideActor && opts && opts.actorId) {
    var actor = findById_(ctx, 'Users', 'userId', String(opts.actorId));
    if (actor) safeActorName = String(actor.displayName || actor.fullName || '').trim();
  }

  var title = '🔔 Pray For Our Team';
  var body = 'Bạn có một cập nhật mới trong Core Team.';
  switch (type) {
    case 'new_prayer':
      title = extra.isUrgent ? '🚨 Nan đề khẩn thiết mới' : '🙏 Nan đề mới trong Core Team';
      body = hideActor
        ? 'Có một nan đề ẩn danh mới cần cả nhóm hiệp ý cầu nguyện.'
        : (safeActorName || 'Một thành viên') + ' vừa chia sẻ một nan đề mới. Nhấn để hiệp ý.';
      break;
    case 'new_thanksgiving':
      title = '🌸 Tâm tình & cảm tạ mới';
      body = hideActor
        ? 'Một thành viên ẩn danh vừa chia sẻ lời cảm tạ mới.'
        : (safeActorName || 'Một thành viên') + ' vừa chia sẻ lời tâm tình & cảm tạ mới.';
      break;
    case 'prayer_answered':
      title = '✨ Một nan đề vừa được nhậm lời';
      body = 'Hãy mở ứng dụng để cùng tạ ơn Chúa với cả nhóm.';
      break;
    case 'prayed_for_you':
      title = '🙏 Có người vừa hiệp ý cầu nguyện';
      body = 'Một thành viên vừa bấm hiệp ý cầu nguyện cho nan đề của bạn.';
      break;
    case 'thanksgiving_joined':
      title = '🙌 Có người vừa cùng cảm tạ Chúa';
      body = 'Một thành viên vừa đồng lòng cảm tạ cùng bạn.';
      break;
    case 'post_reaction':
      title = '💖 Có tương tác mới trên bài viết';
      body = 'Một thành viên vừa thả cảm xúc cho bài viết của bạn.';
      break;
    case 'letter_comment':
      title = '💬 Có bình luận mới';
      body = 'Bạn có một bình luận mới trên bài chia sẻ. Nhấn để xem chi tiết.';
      break;
    case 'comment_reply':
      title = '↩️ Có phản hồi bình luận mới';
      body = 'Có phản hồi mới dành cho bình luận của bạn. Nhấn để xem chi tiết.';
      break;
    case 'private_encouragement':
      title = '💌 Bạn có lời khích lệ riêng mới';
      body = 'Có người vừa gửi lời động viên riêng cho bạn. Mở ứng dụng để đọc.';
      break;
    case 'daily_devotion':
      title = '📖 Lời Chúa hôm nay';
      body = 'Bài suy ngẫm Lời Chúa hằng ngày đã sẵn sàng.';
      break;
    case 'member_checkin':
      title = '✋ Cập nhật điểm danh Core Team';
      body = 'Có thành viên vừa điểm danh hôm nay. Nhấn để xem.';
      break;
    case 'test_push':
      title = String(opts.title || '🔔 Thông báo thử nghiệm');
      body = String(
        opts.body || 'Thiết bị của bạn đã kết nối thành công thông báo Pray For Our Team.'
      );
      break;
  }

  var collapseTag = '';
  if (type === 'post_reaction' && postId) {
    collapseTag = 'react_' + postId;
  } else if (type === 'member_checkin') {
    collapseTag = 'checkin_' + getTodayDateKey_();
  } else if (type === 'daily_devotion') {
    collapseTag = 'devotion_' + getTodayDateKey_();
  } else {
    collapseTag = (type || 'notif') + '_' + (postId || notifId);
  }

  return {
    title: title,
    body: body,
    deepLinkUrl: buildNotificationDeepLinkUrl_(opts, extra),
    postId: postId,
    commentId: String(extra.commentId || ''),
    encouragementId: String(extra.encouragementId || ''),
    focus: String(extra.focus || ''),
    collapseTag: collapseTag,
  };
}

function enqueuePushForNotification_(ctx, opts, notifId, createdAt) {
  if (!opts || !opts.type) return 0;
  var type = String(opts.type);
  if (type.indexOf('chat') !== -1) return 0;
  var prefKey = mapNotifTypeToPrefKey_(type);
  if (!prefKey) return 0;

  var allDevices = readTable_(ctx, 'PushDevices');
  var activeDevices = allDevices.filter(function (d) {
    if (!toBool_(d.isActive) || !d.fcmToken) return false;
    if (opts.targetDeviceId && String(d.deviceId) !== String(opts.targetDeviceId)) return false;
    return true;
  });
  if (activeDevices.length === 0) return 0;

  var devicesByUser = {};
  activeDevices.forEach(function (d) {
    var uid = String(d.userId || '');
    if (!uid) return;
    if (!devicesByUser[uid]) devicesByUser[uid] = [];
    devicesByUser[uid].push(d);
  });

  var recipientIds = [];
  if (opts.category === 'personal' || type === 'test_push') {
    if (opts.recipientId && String(opts.recipientId) !== String(opts.actorId || '')) {
      recipientIds.push(String(opts.recipientId));
    }
  } else if (String(opts.recipientId) === 'ALL') {
    readTable_(ctx, 'Users').forEach(function (u) {
      if (!toBool_(u.isActive)) return;
      if (opts.actorId && String(u.userId) === String(opts.actorId)) return;
      if (devicesByUser[String(u.userId)]) recipientIds.push(String(u.userId));
    });
  }
  if (recipientIds.length === 0) return 0;

  var prefRows = readTable_(ctx, 'PushPreferences');
  var prefByUser = {};
  prefRows.forEach(function (r) {
    prefByUser[String(r.userId)] = normalizePushPrefRow_(r, r.userId);
  });

  var existingOutbox = readTable_(ctx, 'PushOutbox');
  var dedupSet = {};
  var reactionRecentSet = {};
  var nowDate = createdAt ? new Date(createdAt) : new Date();
  var nowMs = nowDate.getTime();
  existingOutbox.forEach(function (row) {
    if (row.dedupKey) dedupSet[String(row.dedupKey)] = true;
    if (type === 'post_reaction' && row.collapseTag) {
      var st = String(row.status || '');
      var rowTs = new Date(row.sentAt || row.createdAt || 0).getTime();
      var isUnfinished = st === 'pending' || st === 'retrying';
      var isRecent = !isNaN(rowTs) && nowMs - rowTs < PUSH_REACTION_COOLDOWN_MS;
      if (isUnfinished || isRecent) {
        reactionRecentSet[String(row.recipientId) + ':' + String(row.deviceId) + ':' + String(row.collapseTag)] = true;
      }
    }
  });

  var safePayload = buildSafePushPayload_(ctx, opts, notifId);
  var eventKey = String(opts.eventId || notifId);
  var expiresIso = new Date(nowMs + PUSH_OUTBOX_TTL_MS).toISOString();
  var enqueuedCount = 0;

  recipientIds.forEach(function (recId) {
    var prefs = prefByUser[recId] || buildDefaultPushPrefsObj_(recId);
    if (type !== 'test_push') {
      if (!prefs.pushEnabled) return;
      if (prefKey !== '_always_allow' && !prefs[prefKey]) return;
      if (isWithinDndWindow_(prefs, nowDate)) return;
    }
    var userDevs = devicesByUser[recId] || [];
    userDevs.forEach(function (dev) {
      var dedupKey = sha256Hex_(eventKey + ':' + recId + ':' + String(dev.deviceId)).slice(0, 32);
      if (dedupSet[dedupKey]) return;
      if (type === 'post_reaction' && safePayload.collapseTag) {
        var rKey = recId + ':' + String(dev.deviceId) + ':' + safePayload.collapseTag;
        if (reactionRecentSet[rKey]) return;
        reactionRecentSet[rKey] = true;
      }
      dedupSet[dedupKey] = true;
      appendRecord_(ctx, 'PushOutbox', {
        outboxId: 'pob_' + Utilities.getUuid().slice(0, 12),
        eventId: eventKey,
        notifId: notifId,
        recipientId: recId,
        deviceId: String(dev.deviceId),
        type: type,
        category: String(opts.category || 'group'),
        title: safePayload.title,
        body: safePayload.body,
        deepLinkUrl: safePayload.deepLinkUrl,
        postId: safePayload.postId,
        commentId: safePayload.commentId,
        encouragementId: safePayload.encouragementId,
        focus: safePayload.focus,
        collapseTag: safePayload.collapseTag,
        status: 'pending',
        retryCount: 0,
        nextAttemptAt: nowDate.toISOString(),
        expiresAt: expiresIso,
        dedupKey: dedupKey,
        lockedUntil: '',
        lastError: '',
        fcmMessageId: '',
        createdAt: nowDate.toISOString(),
        sentAt: '',
      });
      enqueuedCount += 1;
    });
  });

  if (enqueuedCount > 0) {
    ctx.hasQueuedPush = true;
  }
  return enqueuedCount;
}

function handleGetPushSettings_(ctx, me, payload) {
  var pubConfig = getPushPublicConfig_();
  var prefs = getPushPrefsForUser_(ctx, me.userId);
  var devices = readTable_(ctx, 'PushDevices')
    .filter(function (d) {
      return String(d.userId) === String(me.userId) && toBool_(d.isActive);
    })
    .map(function (d) {
      return {
        deviceId: String(d.deviceId),
        platform: String(d.platform || 'web'),
        browser: String(d.browser || 'Browser'),
        userAgentShort: String(d.userAgentShort || ''),
        isPwa: toBool_(d.isPwa),
        permissionState: String(d.permissionState || 'granted'),
        lastActiveAt: String(d.lastActiveAt || ''),
        createdAt: String(d.createdAt || ''),
      };
    });
  return {
    config: pubConfig,
    preferences: prefs,
    devices: devices,
    currentDeviceId: String((payload && payload.deviceId) || ''),
  };
}

function handleRegisterPushDevice_(ctx, me, token, payload) {
  var fcmToken = String((payload && payload.fcmToken) || '').trim();
  var deviceId = String((payload && payload.deviceId) || '').trim();
  if (!fcmToken || fcmToken.length > 1024) {
    throw makeError_('Token thông báo thiết bị không hợp lệ.', 'VALIDATION_ERROR');
  }
  if (!deviceId || deviceId.length > 128) {
    throw makeError_('Mã thiết bị không hợp lệ.', 'VALIDATION_ERROR');
  }

  var nowIso = new Date().toISOString();
  var tokenHash = token ? sha256Hex_(token) : '';
  // Strict account isolation: deactivate any existing binding on other accounts or old fcmToken collisions
  updatePushDeviceRecordsWhere_(
    ctx,
    function (d) {
      if (!toBool_(d.isActive)) return false;
      var sameTokenDifferentOwner =
        String(d.fcmToken) === fcmToken &&
        (String(d.userId) !== String(me.userId) || String(d.deviceId) !== deviceId);
      var sameDeviceDifferentOwner =
        String(d.deviceId) === deviceId && String(d.userId) !== String(me.userId);
      return sameTokenDifferentOwner || sameDeviceDifferentOwner;
    },
    {
      isActive: false,
      lastError: 'ACCOUNT_SWITCH_REVOKED',
      updatedAt: nowIso,
    }
  );

  var allDevices = readTable_(ctx, 'PushDevices', true);
  var existingSameDevice = allDevices.find(function (d) {
    return String(d.deviceId) === deviceId && String(d.userId) === String(me.userId);
  });

  var deviceRecord = {
    deviceId: deviceId,
    userId: me.userId,
    sessionTokenHash: tokenHash,
    fcmToken: fcmToken,
    platform: String((payload && payload.platform) || 'web').slice(0, 40),
    browser: String((payload && payload.browser) || 'Browser').slice(0, 60),
    userAgentShort: String((payload && payload.userAgentShort) || '').slice(0, 120),
    isPwa: Boolean(payload && payload.isPwa),
    isActive: true,
    permissionState: String((payload && payload.permissionState) || 'granted').slice(0, 32),
    failCount: 0,
    lastError: '',
    lastActiveAt: nowIso,
    updatedAt: nowIso,
  };

  if (existingSameDevice) {
    updatePushDeviceRecordsWhere_(
      ctx,
      function (d) {
        return String(d.deviceId) === deviceId && String(d.userId) === String(me.userId);
      },
      deviceRecord
    );
  } else {
    deviceRecord.createdAt = nowIso;
    appendRecord_(ctx, 'PushDevices', deviceRecord);
  }

  // Ensure preference row exists without silently flipping previously customized prefs
  var existingPrefs = readTable_(ctx, 'PushPreferences').find(function (r) {
    return String(r.userId) === String(me.userId);
  });
  if (!existingPrefs) {
    var defPrefs = buildDefaultPushPrefsObj_(me.userId);
    defPrefs.updatedAt = nowIso;
    appendRecord_(ctx, 'PushPreferences', defPrefs);
  } else if (payload && payload.enableMaster === true) {
    updateRecordById_(ctx, 'PushPreferences', 'userId', me.userId, {
      pushEnabled: true,
      updatedAt: nowIso,
    });
  }

  try {
    ensurePushFallbackTrigger_(false);
  } catch (trigErr) {}

  return handleGetPushSettings_(ctx, me, { deviceId: deviceId });
}

function handleUnregisterPushDevice_(ctx, me, token, payload) {
  var deviceId = String((payload && payload.deviceId) || '').trim();
  var fcmToken = String((payload && payload.fcmToken) || '').trim();
  var nowIso = new Date().toISOString();
  var devices = readTable_(ctx, 'PushDevices');

  if (deviceId) {
    var ownedOrShared = devices.filter(function (d) {
      return String(d.deviceId) === deviceId && toBool_(d.isActive);
    });
    if (
      ownedOrShared.length > 0 &&
      !ownedOrShared.some(function (d) {
        return String(d.userId) === String(me.userId);
      })
    ) {
      throw makeError_('Bạn không có quyền thu hồi thiết bị của tài khoản khác.', 'FORBIDDEN');
    }
    if (ownedOrShared.length === 0) {
      var anyMatch = devices.find(function (d) {
        return String(d.deviceId) === deviceId;
      });
      if (anyMatch && String(anyMatch.userId) !== String(me.userId)) {
        throw makeError_('Bạn không có quyền thu hồi thiết bị của tài khoản khác.', 'FORBIDDEN');
      }
    }
  }

  updatePushDeviceRecordsWhere_(
    ctx,
    function (d) {
      if (!toBool_(d.isActive)) return false;
      if (String(d.userId) !== String(me.userId)) return false;
      var matchDevice = deviceId && String(d.deviceId) === deviceId;
      var matchToken = fcmToken && String(d.fcmToken) === fcmToken;
      var matchSession =
        !deviceId && !fcmToken && token && String(d.sessionTokenHash) === sha256Hex_(token);
      return Boolean(matchDevice || matchToken || matchSession);
    },
    {
      isActive: false,
      lastError: 'USER_UNREGISTERED',
      updatedAt: nowIso,
    }
  );

  return handleGetPushSettings_(ctx, me, { deviceId: deviceId });
}

function handleSavePushPreferences_(ctx, me, payload) {
  var cur = getPushPrefsForUser_(ctx, me.userId);
  var nowIso = new Date().toISOString();
  var dndStart = payload && payload.dndStart !== undefined ? String(payload.dndStart).trim() : cur.dndStart;
  var dndEnd = payload && payload.dndEnd !== undefined ? String(payload.dndEnd).trim() : cur.dndEnd;
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(dndStart) || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(dndEnd)) {
    throw makeError_('Khung giờ Không làm phiền phải theo định dạng HH:MM (vd 22:00).', 'VALIDATION_ERROR');
  }

  var nextPrefs = {
    userId: me.userId,
    pushEnabled:
      payload && payload.pushEnabled !== undefined ? Boolean(payload.pushEnabled) : cur.pushEnabled,
    prefNewPrayer:
      payload && payload.prefNewPrayer !== undefined
        ? Boolean(payload.prefNewPrayer)
        : cur.prefNewPrayer,
    prefNewThanksgiving:
      payload && payload.prefNewThanksgiving !== undefined
        ? Boolean(payload.prefNewThanksgiving)
        : cur.prefNewThanksgiving,
    prefPrayerAnswered:
      payload && payload.prefPrayerAnswered !== undefined
        ? Boolean(payload.prefPrayerAnswered)
        : cur.prefPrayerAnswered,
    prefCommentReply:
      payload && payload.prefCommentReply !== undefined
        ? Boolean(payload.prefCommentReply)
        : cur.prefCommentReply,
    prefReaction:
      payload && payload.prefReaction !== undefined
        ? Boolean(payload.prefReaction)
        : cur.prefReaction,
    prefPrayerJoined:
      payload && payload.prefPrayerJoined !== undefined
        ? Boolean(payload.prefPrayerJoined)
        : cur.prefPrayerJoined,
    prefPrivateEncouragement:
      payload && payload.prefPrivateEncouragement !== undefined
        ? Boolean(payload.prefPrivateEncouragement)
        : cur.prefPrivateEncouragement,
    prefDailyDevotion:
      payload && payload.prefDailyDevotion !== undefined
        ? Boolean(payload.prefDailyDevotion)
        : cur.prefDailyDevotion,
    prefCheckIn:
      payload && payload.prefCheckIn !== undefined ? Boolean(payload.prefCheckIn) : cur.prefCheckIn,
    dndEnabled:
      payload && payload.dndEnabled !== undefined ? Boolean(payload.dndEnabled) : cur.dndEnabled,
    dndStart: dndStart,
    dndEnd: dndEnd,
    updatedAt: nowIso,
  };

  var existing = readTable_(ctx, 'PushPreferences').find(function (r) {
    return String(r.userId) === String(me.userId);
  });
  if (existing) {
    updateRecordById_(ctx, 'PushPreferences', 'userId', me.userId, nextPrefs);
  } else {
    appendRecord_(ctx, 'PushPreferences', nextPrefs);
  }
  return { preferences: nextPrefs };
}

function handleSendTestPush_(ctx, me, payload) {
  var targetDeviceId = String((payload && payload.deviceId) || '').trim();
  var devices = readTable_(ctx, 'PushDevices');
  if (targetDeviceId) {
    var activeOther = devices.find(function (d) {
      return (
        String(d.deviceId) === targetDeviceId &&
        toBool_(d.isActive) &&
        String(d.userId) !== String(me.userId)
      );
    });
    if (activeOther) {
      throw makeError_(
        'Không được phép gửi thông báo thử đến thiết bị của người khác.',
        'FORBIDDEN'
      );
    }
    var ownMatch = devices.find(function (d) {
      return String(d.deviceId) === targetDeviceId && String(d.userId) === String(me.userId);
    });
    var anyOtherMatch = devices.find(function (d) {
      return String(d.deviceId) === targetDeviceId;
    });
    if (!ownMatch && anyOtherMatch) {
      throw makeError_(
        'Không được phép gửi thông báo thử đến thiết bị của người khác.',
        'FORBIDDEN'
      );
    }
    if (!anyOtherMatch) {
      throw makeError_('Không tìm thấy thiết bị đã đăng ký.', 'NOT_FOUND');
    }
  }

  var myActive = devices.filter(function (d) {
    return (
      String(d.userId) === String(me.userId) &&
      toBool_(d.isActive) &&
      d.fcmToken &&
      (!targetDeviceId || String(d.deviceId) === targetDeviceId)
    );
  });
  if (myActive.length === 0) {
    throw makeError_(
      'Chưa có thiết bị nào bật thông báo cho tài khoản này. Vui lòng bật thông báo trước khi gửi thử.',
      'VALIDATION_ERROR'
    );
  }

  var nowIso = new Date().toISOString();
  var evtId = 'test_' + Utilities.getUuid().slice(0, 12);
  var queued = enqueuePushForNotification_(
    ctx,
    {
      recipientId: me.userId,
      targetDeviceId: targetDeviceId,
      category: 'personal',
      type: 'test_push',
      title: '🔔 Thông báo thử Pray For Our Team',
      body:
        'Kết nối thành công cho ' +
        String(me.displayName || me.fullName) +
        ' (' +
        getVietnamHhMm_(new Date()) +
        ').',
      refLetterId: '',
      eventId: evtId,
      extra: { focus: 'home' },
    },
    'ntf_' + evtId,
    nowIso
  );

  return {
    queued: queued > 0,
    queuedCount: queued,
    pushQueued: queued > 0,
    eventId: evtId,
  };
}

function updatePushDeviceRecordsWhere_(ctx, predicateFn, patchObj) {
  var sheet = getSpreadsheet_(ctx).getSheetByName('PushDevices');
  if (!sheet || sheet.getLastRow() <= 1) return 0;
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) {
    return String(h);
  });
  var updated = 0;
  for (var r = 1; r < values.length; r++) {
    var rowArr = values[r];
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c];
    }
    if (!predicateFn(obj)) continue;
    var rowChanged = false;
    Object.keys(patchObj).forEach(function (k) {
      var colIdx = headers.indexOf(k);
      if (colIdx !== -1) {
        rowArr[colIdx] = patchObj[k];
        rowChanged = true;
      }
    });
    if (rowChanged) {
      sheet.getRange(r + 1, 1, 1, headers.length).setValues([rowArr]);
      updated += 1;
    }
  }
  ctx.tables.PushDevices = null;
  return updated;
}

function deactivateUserPushDevices_(ctx, userId) {
  var nowIso = new Date().toISOString();
  updatePushDeviceRecordsWhere_(
    ctx,
    function (d) {
      return String(d.userId) === String(userId) && toBool_(d.isActive);
    },
    {
      isActive: false,
      lastError: 'SESSION_REVOKED',
      updatedAt: nowIso,
    }
  );
}

function deactivatePushDevicesForSession_(ctx, token, payload) {
  var tokenHash = token ? sha256Hex_(token) : '';
  var deviceId = String((payload && payload.deviceId) || '').trim();
  var fcmToken = String((payload && payload.fcmToken) || '').trim();
  var nowIso = new Date().toISOString();
  updatePushDeviceRecordsWhere_(
    ctx,
    function (d) {
      if (!toBool_(d.isActive)) return false;
      var bySession = tokenHash && String(d.sessionTokenHash) === tokenHash;
      var byDeviceAndSession =
        deviceId && String(d.deviceId) === deviceId && (!d.sessionTokenHash || bySession);
      var byFcmAndSession =
        fcmToken && String(d.fcmToken) === fcmToken && (!d.sessionTokenHash || bySession);
      return Boolean(bySession || byDeviceAndSession || byFcmAndSession);
    },
    {
      isActive: false,
      lastError: 'LOGOUT_REVOKED',
      updatedAt: nowIso,
    }
  );
}

function base64UrlEncodeUtf8_(text) {
  return Utilities.base64EncodeWebSafe(text, Utilities.Charset.UTF_8).replace(/=+$/, '');
}

function getFcmAccessToken_(ctx) {
  var priv = getPushPrivateConfig_();
  if (!priv.projectId) return '';

  if (priv.clientEmail && priv.privateKey) {
    var cache = CacheService.getScriptCache();
    var cacheKey = 'FCM_OAUTH_' + sha256Hex_(priv.projectId + ':' + priv.clientEmail).slice(0, 16);
    var cached = cache.get(cacheKey);
    if (cached) return cached;

    var iat = Math.floor(Date.now() / 1000);
    var exp = iat + 3600;
    var header = base64UrlEncodeUtf8_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    var claimSet = base64UrlEncodeUtf8_(
      JSON.stringify({
        iss: priv.clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        exp: exp,
        iat: iat,
      })
    );
    var signingInput = header + '.' + claimSet;
    var signatureBytes = Utilities.computeRsaSha256Signature(signingInput, priv.privateKey);
    var signatureB64 = Utilities.base64EncodeWebSafe(signatureBytes).replace(/=+$/, '');
    var jwt = signingInput + '.' + signatureB64;

    var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
      method: 'post',
      payload: {
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      },
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    var parsed = safeParseJson_(resp.getContentText(), {});
    if (code >= 200 && code < 300 && parsed.access_token) {
      try {
        cache.put(cacheKey, String(parsed.access_token), 3000);
      } catch (ce) {}
      return String(parsed.access_token);
    }
    Logger.log('FCM OAuth token error HTTP ' + code + ': ' + resp.getContentText().slice(0, 200));
    return '';
  }

  if (priv.useScriptOAuth) {
    try {
      return ScriptApp.getOAuthToken();
    } catch (e) {
      return '';
    }
  }
  return '';
}

function buildFcmMessageRequest_(projectId, accessToken, claim) {
  var dataMap = {
    outboxId: String(claim.outboxId || ''),
    notifId: String(claim.notifId || ''),
    type: String(claim.type || ''),
    title: String(claim.title || ''),
    body: String(claim.body || ''),
    deepLinkUrl: String(claim.deepLinkUrl || './'),
    postId: String(claim.postId || ''),
    commentId: String(claim.commentId || ''),
    encouragementId: String(claim.encouragementId || ''),
    focus: String(claim.focus || ''),
    collapseTag: String(claim.collapseTag || ''),
    createdAt: String(claim.createdAt || ''),
  };

  return {
    url: 'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(projectId) + '/messages:send',
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + accessToken,
    },
    payload: JSON.stringify({
      message: {
        token: claim.fcmToken,
        data: dataMap,
        webpush: {
          headers: {
            TTL: '3600',
            Urgency: 'high',
          },
        },
        android: {
          priority: 'high',
          collapse_key: claim.collapseTag ? String(claim.collapseTag).slice(0, 64) : undefined,
        },
      },
    }),
    muteHttpExceptions: true,
  };
}

function handleProcessPushOutbox_(ctx, me, payload) {
  var delayMs = Number((payload && payload.delayMs) || 0);
  if (delayMs > 0) {
    Utilities.sleep(Math.min(8000, Math.max(0, Math.round(delayMs))));
  }
  return processPushOutboxBatch_(ctx, {
    maxBatch: PUSH_MAX_BATCH,
    triggerSource: 'client',
    actorUserId: me.userId,
  });
}

function runScheduledPushOutbox() {
  var ctx = createRequestContext_();
  return processPushOutboxBatch_(ctx, {
    maxBatch: 20,
    triggerSource: 'trigger',
  });
}

function ensurePushFallbackTrigger_(forceReinstall) {
  try {
    var existing = ScriptApp.getProjectTriggers();
    var hasTrigger = false;
    existing.forEach(function (t) {
      if (t.getHandlerFunction() === 'runScheduledPushOutbox') {
        if (forceReinstall) {
          ScriptApp.deleteTrigger(t);
        } else {
          hasTrigger = true;
        }
      }
    });
    if (!hasTrigger) {
      ScriptApp.newTrigger('runScheduledPushOutbox').timeBased().everyMinutes(1).create();
    }
    return { ok: true, created: !hasTrigger };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

function processPushOutboxBatch_(ctx, opts) {
  var maxBatch = Math.min(25, Math.max(1, Number((opts && opts.maxBatch) || PUSH_MAX_BATCH)));
  var claims = [];
  var skippedExpired = 0;
  var skippedCancelled = 0;

  // Phase 1: Brief lock to claim due outbox rows cleanly (ZERO HTTP calls inside lock!)
  var lock1 = LockService.getScriptLock();
  lock1.waitLock(12000);
  try {
    var nowMs = Date.now();
    var nowIso = new Date(nowMs).toISOString();
    var leaseIso = new Date(nowMs + 120 * 1000).toISOString();
    var outbox = readTable_(ctx, 'PushOutbox', true);
    var devices = readTable_(ctx, 'PushDevices', true);
    var devMap = {};
    devices.forEach(function (d) {
      var key = String(d.deviceId) + '::' + String(d.userId);
      if (toBool_(d.isActive) || !devMap[key]) {
        devMap[key] = d;
      }
    });

    for (var i = 0; i < outbox.length; i++) {
      var row = outbox[i];
      var st = String(row.status || '');
      if (st !== 'pending' && st !== 'retrying') continue;

      var expMs = row.expiresAt ? new Date(row.expiresAt).getTime() : 0;
      if (expMs && !isNaN(expMs) && expMs <= nowMs) {
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', row.outboxId, {
          status: 'expired',
          lockedUntil: '',
          lastError: 'TTL_EXPIRED',
        });
        skippedExpired += 1;
        continue;
      }

      var lockedUntilMs = row.lockedUntil ? new Date(row.lockedUntil).getTime() : 0;
      if (lockedUntilMs && !isNaN(lockedUntilMs) && lockedUntilMs > nowMs) {
        continue;
      }

      var nextAttemptMs = row.nextAttemptAt ? new Date(row.nextAttemptAt).getTime() : 0;
      if (nextAttemptMs && !isNaN(nextAttemptMs) && nextAttemptMs > nowMs) {
        continue;
      }

      var dev = devMap[String(row.deviceId) + '::' + String(row.recipientId)];
      if (!dev || !toBool_(dev.isActive) || !dev.fcmToken) {
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', row.outboxId, {
          status: 'cancelled',
          lockedUntil: '',
          lastError: 'DEVICE_INACTIVE',
        });
        skippedCancelled += 1;
        continue;
      }

      updateRecordById_(ctx, 'PushOutbox', 'outboxId', row.outboxId, {
        lockedUntil: leaseIso,
      });
      claims.push({
        outboxId: String(row.outboxId),
        notifId: String(row.notifId || ''),
        recipientId: String(row.recipientId || ''),
        deviceId: String(row.deviceId),
        fcmToken: String(dev.fcmToken),
        type: String(row.type || ''),
        title: String(row.title || ''),
        body: String(row.body || ''),
        deepLinkUrl: String(row.deepLinkUrl || './'),
        postId: String(row.postId || ''),
        commentId: String(row.commentId || ''),
        encouragementId: String(row.encouragementId || ''),
        focus: String(row.focus || ''),
        collapseTag: String(row.collapseTag || ''),
        retryCount: Number(row.retryCount || 0),
        createdAt: String(row.createdAt || ''),
        deviceFailCount: Number(dev.failCount || 0),
      });

      if (claims.length >= maxBatch) break;
    }
    SpreadsheetApp.flush();
  } finally {
    try {
      lock1.releaseLock();
    } catch (e) {}
  }

  if (claims.length === 0) {
    return {
      processed: 0,
      sent: 0,
      retrying: 0,
      permanentFailed: 0,
      expired: skippedExpired,
      cancelled: skippedCancelled,
    };
  }

  // Phase 2: Execute FCM HTTP v1 calls completely OUTSIDE any ScriptLock!
  var priv = getPushPrivateConfig_();
  var accessToken = '';
  var tokenError = '';
  try {
    accessToken = getFcmAccessToken_(ctx);
  } catch (tokErr) {
    tokenError = String(tokErr && tokErr.message ? tokErr.message : tokErr).slice(0, 180);
  }

  var results = [];
  if (!accessToken || !priv.projectId) {
    var cfgErr = tokenError || 'FCM_CREDENTIALS_NOT_CONFIGURED';
    claims.forEach(function (c) {
      results.push({ claim: c, code: 0, bodyText: cfgErr, permanent: false });
    });
  } else {
    var reqs = claims.map(function (c) {
      return buildFcmMessageRequest_(priv.projectId, accessToken, c);
    });
    var responses;
    try {
      responses = UrlFetchApp.fetchAll(reqs);
    } catch (batchErr) {
      responses = claims.map(function () {
        return null;
      });
    }
    for (var j = 0; j < claims.length; j++) {
      var resObj = responses[j];
      if (!resObj) {
        results.push({
          claim: claims[j],
          code: 500,
          bodyText: 'URLFETCH_BATCH_ERROR',
          permanent: false,
        });
      } else {
        var rCode = Number(resObj.getResponseCode());
        var rText = String(resObj.getContentText() || '');
        var isDeadToken =
          rCode === 404 ||
          rText.indexOf('UNREGISTERED') !== -1 ||
          rText.indexOf('Requested entity was not found') !== -1 ||
          rText.indexOf('registration-token-not-registered') !== -1;
        results.push({
          claim: claims[j],
          code: rCode,
          bodyText: rText,
          permanent: isDeadToken || (rCode === 400 && rText.indexOf('INVALID_ARGUMENT') !== -1),
        });
      }
    }
  }

  // Phase 3: Brief lock to record delivery outcomes, exponential backoff retries & dead-token cleanup
  var sentCount = 0;
  var retryingCount = 0;
  var permFailCount = 0;
  var lock3 = LockService.getScriptLock();
  lock3.waitLock(12000);
  try {
    var doneMs = Date.now();
    var doneIso = new Date(doneMs).toISOString();

    results.forEach(function (r) {
      var c = r.claim;
      if (r.code >= 200 && r.code < 300) {
        var parsedOk = safeParseJson_(r.bodyText, {});
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', c.outboxId, {
          status: 'sent',
          sentAt: doneIso,
          fcmMessageId: String(parsedOk.name || ''),
          lockedUntil: '',
          lastError: '',
        });
        sentCount += 1;
        return;
      }

      var errSummary = ('HTTP ' + r.code + ' ' + r.bodyText).slice(0, 200);
      if (r.permanent) {
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', c.outboxId, {
          status: 'failed_permanent',
          lockedUntil: '',
          lastError: errSummary,
        });
        updatePushDeviceRecordsWhere_(
          ctx,
          function (d) {
            return (
              String(d.deviceId) === String(c.deviceId) &&
              String(d.userId) === String(c.recipientId)
            );
          },
          {
            isActive: false,
            lastError: 'UNREGISTERED',
            failCount: c.deviceFailCount + 1,
            updatedAt: doneIso,
          }
        );
        permFailCount += 1;
        return;
      }

      var nextRetries = c.retryCount + 1;
      if (nextRetries > PUSH_MAX_RETRIES) {
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', c.outboxId, {
          status: 'failed_permanent',
          retryCount: nextRetries,
          lockedUntil: '',
          lastError: errSummary,
        });
        var nextFailCount = c.deviceFailCount + 1;
        var devPatch = { failCount: nextFailCount, lastError: errSummary, updatedAt: doneIso };
        if (nextFailCount >= 10) devPatch.isActive = false;
        updatePushDeviceRecordsWhere_(
          ctx,
          function (d) {
            return (
              String(d.deviceId) === String(c.deviceId) &&
              String(d.userId) === String(c.recipientId)
            );
          },
          devPatch
        );
        permFailCount += 1;
      } else {
        var backoffSec = Math.min(1800, 15 * Math.pow(3, c.retryCount));
        updateRecordById_(ctx, 'PushOutbox', 'outboxId', c.outboxId, {
          status: 'retrying',
          retryCount: nextRetries,
          nextAttemptAt: new Date(doneMs + backoffSec * 1000).toISOString(),
          lockedUntil: '',
          lastError: errSummary,
        });
        retryingCount += 1;
      }
    });
    SpreadsheetApp.flush();
  } finally {
    try {
      lock3.releaseLock();
    } catch (e) {}
  }

  return {
    processed: claims.length,
    sent: sentCount,
    retrying: retryingCount,
    permanentFailed: permFailCount,
    expired: skippedExpired,
    cancelled: skippedCancelled,
  };
}
