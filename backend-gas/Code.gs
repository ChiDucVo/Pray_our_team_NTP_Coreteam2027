/**
 * Pray For Our Team — Google Apps Script Backend (clasp)
 * Database: Google Sheets (auto-created or bound)
 * Media Storage: Google Drive Folder (images & memes with strict KB validation)
 */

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
  ],
  Sessions: ['token', 'userId', 'expiresAt', 'createdAt'],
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
  ],
  LetterPrayers: ['id', 'letterId', 'userId', 'createdAt'],
  LetterEncouragements: [
    'id',
    'letterId',
    'senderId',
    'type',
    'icon',
    'message',
    'hideSenderName',
    'createdAt',
  ],
  LetterComments: ['id', 'letterId', 'authorId', 'content', 'asAnonymousAuthor', 'createdAt'],
  CheckIns: ['id', 'userId', 'dateKey', 'mood', 'note', 'checkedInAt'],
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
  ],
};

var ALLOWED_STORY_ICONS = ['❤️', '🙏', '🫂', '💪', '😭', '✨', '🕊️'];
var ALLOWED_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'health';
    if (action === 'health') {
      ensureDatabaseReady_();
      return jsonResponse_({
        ok: true,
        service: 'Pray For Our Team GAS Backend',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      });
    }
    return jsonResponse_({ ok: false, error: 'Unsupported GET action. Use POST.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  var body = {};
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    body = JSON.parse(raw);
  } catch (parseErr) {
    return jsonResponse_({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' });
  }

  var action = body.action || '';
  var token = body.token || '';
  var payload = body.payload || {};

  var readOnlyActions = {
    health: true,
    getSession: true,
    bootstrap: true,
    pollState: true,
  };

  var lock = null;
  try {
    ensureDatabaseReady_();
    if (!readOnlyActions[action]) {
      lock = LockService.getScriptLock();
      lock.waitLock(15000);
    }

    var result = dispatchAction_(action, token, payload);
    return jsonResponse_(Object.assign({ ok: true }, result));
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        // Ignore lock release errors
      }
    }
  }
}

function dispatchAction_(action, token, payload) {
  if (action === 'health') {
    return { status: 'healthy', timestamp: new Date().toISOString() };
  }
  if (action === 'login') {
    return handleLogin_(payload);
  }
  if (action === 'logout') {
    return handleLogout_(token);
  }

  var me = requireAuth_(token);

  switch (action) {
    case 'getSession':
      return { user: sanitizeSelfUser_(me), settings: getSettingsMap_() };
    case 'bootstrap':
    case 'pollState':
      return handleBootstrap_(me);
    case 'completeOnboarding':
      return handleCompleteOnboarding_(me, payload);
    case 'updateProfile':
      return handleUpdateProfile_(me, payload);
    case 'changePassword':
      return handleChangePassword_(me, payload);
    case 'saveLetter':
      return handleSaveLetter_(me, payload);
    case 'deleteMyLetter':
      return handleDeleteLetter_(me, payload, false);
    case 'markLetterAnswered':
      return handleMarkLetterAnswered_(me, payload);
    case 'togglePrayer':
      return handleTogglePrayer_(me, payload);
    case 'toggleReaction':
      return handleToggleReaction_(me, payload);
    case 'sendEncouragement':
      return handleSendEncouragement_(me, payload);
    case 'addComment':
      return handleAddComment_(me, payload);
    case 'manualCheckIn':
      return handleManualCheckIn_(me, payload);
    case 'sendChatMessage':
      return handleSendChatMessage_(me, payload);
    case 'toggleChatReaction':
      return handleToggleChatReaction_(me, payload);
    case 'addMeme':
      return handleAddMeme_(me, payload);
    case 'markNotificationsRead':
      return handleMarkNotificationsRead_(me, payload);

    // Admin ("Người quan sát") routes
    case 'adminCreateUser':
      requireAdmin_(me);
      return handleAdminCreateUser_(me, payload);
    case 'adminUpdateUser':
      requireAdmin_(me);
      return handleAdminUpdateUser_(me, payload);
    case 'adminDeleteUser':
      requireAdmin_(me);
      return handleAdminDeleteUser_(me, payload);
    case 'adminUpdateSettings':
      requireAdmin_(me);
      return handleAdminUpdateSettings_(me, payload);
    case 'adminDeleteLetter':
      requireAdmin_(me);
      return handleDeleteLetter_(me, payload, true);
    case 'adminDeleteChatMessage':
      requireAdmin_(me);
      return handleAdminDeleteChatMessage_(payload);
    case 'adminDeleteMeme':
      requireAdmin_(me);
      return handleAdminDeleteMeme_(payload);
    case 'adminCleanupDatabase':
      requireAdmin_(me);
      return handleAdminCleanupDatabase_(payload);
    default:
      throw new Error('Hành động không được hỗ trợ: ' + action);
  }
}

/* ========================================================================== */
/* Database Initialization & Seeding                                          */
/* ========================================================================== */

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      // Fall through if deleted/inaccessible
    }
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  var created = SpreadsheetApp.create('PrayForOurTeam_Database');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function getMediaFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      // Recreate if missing
    }
  }
  var folder = DriveApp.createFolder('PrayForOurTeam_Media');
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  return folder;
}

function ensureDatabaseReady_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('DB_INITIALIZED_V1') === 'true') {
    return;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (props.getProperty('DB_INITIALIZED_V1') === 'true') {
      return;
    }
    var ss = getSpreadsheet_();
    Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
      }
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(SHEET_SCHEMAS[sheetName]);
        sheet.setFrozenRows(1);
      }
    });

    // Remove default Sheet1 if empty and unused
    var defaultSheet = ss.getSheetByName('Sheet1');
    if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() <= 1) {
      try {
        ss.deleteSheet(defaultSheet);
      } catch (e) {
        // Ignore
      }
    }

    seedDefaultSettings_();
    seedInitialAccounts_();
    seedStarterMemes_();
    props.setProperty('DB_INITIALIZED_V1', 'true');
  } finally {
    lock.releaseLock();
  }
}

function seedDefaultSettings_() {
  var current = getSettingsMap_();
  var defaults = {
    maxMembers: '10',
    maxImageKb: '500',
    maxMemeKb: '300',
    pinnedFocusTitle: 'Lời Mời Cầu Nguyện Hôm Nay 🌸',
    pinnedFocusBody:
      'Hãy mang mọi gánh nặng và lời tạ ơn đến với nhau trong sự bình an. Khi 2-3 người đồng tâm cầu nguyện, điều kỳ diệu sẽ mở ra.',
    pinnedUpdatedAt: new Date().toISOString(),
  };
  Object.keys(defaults).forEach(function (k) {
    if (current[k] === undefined) {
      upsertSetting_(k, defaults[k]);
    }
  });
}

function seedInitialAccounts_() {
  var users = readTable_('Users');
  if (users.length > 0) return;

  var now = new Date().toISOString();
  var seedUsers = [
    {
      userId: 'usr_admin',
      username: 'admin',
      fullName: 'Người quan sát',
      passwordHash: hashPassword_('123456'),
      displayName: 'Người quan sát',
      needsNicknameSetup: false,
      isDefaultPassword: true,
      role: 'admin',
      avatarColor: '#A67B38',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
    },
    {
      userId: 'usr_vochiduc',
      username: 'vochiduc',
      fullName: 'Võ Chí Đức',
      passwordHash: hashPassword_('123456'),
      displayName: '',
      needsNicknameSetup: true,
      isDefaultPassword: true,
      role: 'member',
      avatarColor: '#D66885',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
    },
    {
      userId: 'usr_tranlamphuongnhi',
      username: 'tranlamphuongnhi',
      fullName: 'Trần Lâm Phương Nhi',
      passwordHash: hashPassword_('123456'),
      displayName: '',
      needsNicknameSetup: true,
      isDefaultPassword: true,
      role: 'member',
      avatarColor: '#74649B',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
    },
  ];

  seedUsers.forEach(function (u) {
    appendRecord_('Users', u);
  });
}

function seedStarterMemes_() {
  var existing = readTable_('Memes');
  if (existing.length > 0) return;
  var now = new Date().toISOString();
  var starterSvgMemes = [
    {
      memeId: 'meme_amen',
      title: 'Amen Đồng Tâm 🙏',
      mediaUrl: makeSvgDataUri_('🙏 AMEN!', 'Cùng hiệp ý cầu nguyện', '#FDF1EE', '#C96D63'),
      sizeKb: 1,
    },
    {
      memeId: 'meme_hug',
      title: 'Gửi Cái Ôm Ấm Áp 🫂',
      mediaUrl: makeSvgDataUri_('🫂 HUG!', 'Mạnh mẽ lên bạn ơi', '#F4F1FA', '#74649B'),
      sizeKb: 1,
    },
    {
      memeId: 'meme_peace',
      title: 'Bình An Nhé 🕊️',
      mediaUrl: makeSvgDataUri_('🕊️ PEACE', 'Mọi sự rồi sẽ ổn thôi', '#EEF8F3', '#4B9377'),
      sizeKb: 1,
    },
    {
      memeId: 'meme_fighting',
      title: 'Cố Lên Team! 💪',
      mediaUrl: makeSvgDataUri_('💪 CỐ LÊN!', 'Cả team luôn bên cạnh', '#FDF7F8', '#D66885'),
      sizeKb: 1,
    },
  ];
  starterSvgMemes.forEach(function (m) {
    appendRecord_('Memes', {
      memeId: m.memeId,
      title: m.title,
      driveFileId: '',
      mediaUrl: m.mediaUrl,
      sizeKb: m.sizeKb,
      uploadedBy: 'usr_admin',
      createdAt: now,
    });
  });
}

function makeSvgDataUri_(headline, subtitle, bgHex, fgHex) {
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="220" viewBox="0 0 360 220">' +
    '<rect width="360" height="220" rx="24" fill="' +
    bgHex +
    '" stroke="' +
    fgHex +
    '" stroke-width="4"/>' +
    '<text x="180" y="96" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="bold" fill="' +
    fgHex +
    '">' +
    headline +
    '</text>' +
    '<text x="180" y="142" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#34262B">' +
    subtitle +
    '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* ========================================================================== */
/* Auth, Onboarding & Profile                                                 */
/* ========================================================================== */

function handleLogin_(payload) {
  var username = String((payload && payload.username) || '')
    .trim()
    .toLowerCase();
  var password = String((payload && payload.password) || '');
  if (!username || !password) {
    throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
  }

  var users = readTable_('Users');
  var user = users.find(function (u) {
    return String(u.username || '').toLowerCase() === username;
  });

  if (!user || !toBool_(user.isActive)) {
    throw new Error('Tên đăng nhập không tồn tại hoặc tài khoản đã bị vô hiệu hóa.');
  }
  if (!verifyPassword_(password, user.passwordHash)) {
    throw new Error('Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.');
  }

  var now = new Date();
  var expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  var token = Utilities.getUuid() + '-' + Utilities.getUuid().slice(0, 8);

  // Prune expired sessions to keep Sessions sheet fast
  deleteRecordsWhere_('Sessions', function (s) {
    var exp = new Date(s.expiresAt).getTime();
    return isNaN(exp) || exp < now.getTime();
  });

  appendRecord_('Sessions', {
    token: token,
    userId: user.userId,
    expiresAt: expires.toISOString(),
    createdAt: now.toISOString(),
  });

  updateRecordById_('Users', 'userId', user.userId, { lastSeenAt: now.toISOString() });
  user.lastSeenAt = now.toISOString();

  return {
    token: token,
    user: sanitizeSelfUser_(user),
    settings: getSettingsMap_(),
  };
}

function handleLogout_(token) {
  if (token) {
    deleteRecordById_('Sessions', 'token', token);
  }
  return { loggedOut: true };
}

function handleCompleteOnboarding_(me, payload) {
  var displayName = normalizeDisplayName_(payload && payload.displayName);
  var avatarColor = String((payload && payload.avatarColor) || me.avatarColor || '#D66885');

  updateRecordById_('Users', 'userId', me.userId, {
    displayName: displayName,
    needsNicknameSetup: false,
    avatarColor: avatarColor,
  });

  var updated = findById_('Users', 'userId', me.userId);
  return { user: sanitizeSelfUser_(updated) };
}

function handleUpdateProfile_(me, payload) {
  var displayName = normalizeDisplayName_(payload && payload.displayName);
  var avatarColor = String((payload && payload.avatarColor) || me.avatarColor || '#D66885');

  updateRecordById_('Users', 'userId', me.userId, {
    displayName: displayName,
    needsNicknameSetup: false,
    avatarColor: avatarColor,
  });

  var updated = findById_('Users', 'userId', me.userId);
  return { user: sanitizeSelfUser_(updated) };
}

function handleChangePassword_(me, payload) {
  var currentPassword = String((payload && payload.currentPassword) || '');
  var newPassword = String((payload && payload.newPassword) || '');

  if (!verifyPassword_(currentPassword, me.passwordHash)) {
    throw new Error('Mật khẩu hiện tại không đúng.');
  }
  if (newPassword.length < 4) {
    throw new Error('Mật khẩu mới cần tối thiểu 4 ký tự.');
  }

  updateRecordById_('Users', 'userId', me.userId, {
    passwordHash: hashPassword_(newPassword),
    isDefaultPassword: newPassword === '123456',
  });

  var updated = findById_('Users', 'userId', me.userId);
  return { user: sanitizeSelfUser_(updated) };
}

/* ========================================================================== */
/* Bootstrap & State Synchronization (with Strict Anonymity Redaction)        */
/* ========================================================================== */

function handleBootstrap_(me) {
  var settings = getSettingsMap_();
  var users = readTable_('Users').filter(function (u) {
    return toBool_(u.isActive);
  });
  var usersMap = {};
  users.forEach(function (u) {
    usersMap[u.userId] = u;
  });

  var isAdmin = me.role === 'admin';
  var members = users.map(function (u) {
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
      isActive: toBool_(u.isActive),
    };
    if (isAdmin || u.userId === me.userId) {
      obj.username = String(u.username || '');
      obj.needsNicknameSetup = toBool_(u.needsNicknameSetup);
      obj.isDefaultPassword = toBool_(u.isDefaultPassword);
      obj.createdAt = String(u.createdAt || '');
    }
    return obj;
  });

  var rawLetters = readTable_('Letters');
  var rawPrayers = readTable_('LetterPrayers');
  var rawEncs = readTable_('LetterEncouragements');
  var rawComments = readTable_('LetterComments');

  var lettersById = {};
  rawLetters.forEach(function (l) {
    lettersById[l.letterId] = l;
  });

  // Group prayers by letterId
  var prayersByLetter = {};
  rawPrayers.forEach(function (p) {
    if (!prayersByLetter[p.letterId]) prayersByLetter[p.letterId] = [];
    prayersByLetter[p.letterId].push(p);
  });

  // Group encouragements by letterId
  var reactionsByLetter = {};
  var privateMsgsByLetter = {};
  rawEncs.forEach(function (enc) {
    if (enc.type === 'reaction') {
      if (!reactionsByLetter[enc.letterId]) reactionsByLetter[enc.letterId] = [];
      reactionsByLetter[enc.letterId].push(enc);
    } else if (enc.type === 'private_msg') {
      if (!privateMsgsByLetter[enc.letterId]) privateMsgsByLetter[enc.letterId] = [];
      privateMsgsByLetter[enc.letterId].push(enc);
    }
  });

  // Group comments by letterId
  var commentsByLetter = {};
  rawComments.forEach(function (c) {
    if (!commentsByLetter[c.letterId]) commentsByLetter[c.letterId] = [];
    commentsByLetter[c.letterId].push(c);
  });

  var visibleLetters = [];
  rawLetters.forEach(function (l) {
    var isDraft = toBool_(l.isDraft);
    var isMine = l.authorId === me.userId;
    if (isDraft && !isMine) {
      return; // Drafts are strictly private to the author
    }

    var scope = l.scope === 'personal' ? 'personal' : 'group';
    var lPrayers = prayersByLetter[l.letterId] || [];
    var hasPrayed = lPrayers.some(function (p) {
      return p.userId === me.userId;
    });

    // Aggregate Story-style icon counts (no identity exposed)
    var lReacts = reactionsByLetter[l.letterId] || [];
    var reactionCounts = {};
    var myReactions = [];
    lReacts.forEach(function (r) {
      reactionCounts[r.icon] = (reactionCounts[r.icon] || 0) + 1;
      if (r.senderId === me.userId && myReactions.indexOf(r.icon) === -1) {
        myReactions.push(r.icon);
      }
    });

    // Private encouragement messages visible ONLY to letter author or the sender of that encouragement
    var lPrivMsgs = (privateMsgsByLetter[l.letterId] || [])
      .filter(function (pm) {
        return isMine || pm.senderId === me.userId;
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
          senderLabel:
            isSenderSelf
              ? 'Bạn đã gửi'
              : hideName && !isAdmin
              ? 'Một thành viên ẩn danh 🕊️'
              : sender
              ? String(sender.displayName || sender.fullName || 'Thành viên')
              : 'Thành viên',
        };
      });

    // Comments with anonymity preservation
    var lComments = (commentsByLetter[l.letterId] || []).map(function (c) {
      var cUser = usersMap[c.authorId];
      var isCommentMine = c.authorId === me.userId;
      var hideAsAnonAuthor =
        scope === 'personal' && toBool_(c.asAnonymousAuthor) && c.authorId === l.authorId;
      return {
        id: String(c.id),
        content: String(c.content || ''),
        createdAt: String(c.createdAt || ''),
        isMine: isCommentMine,
        authorLabel: hideAsAnonAuthor
          ? 'Tác giả ẩn danh 🕊️'
          : cUser
          ? String(cUser.displayName || cUser.fullName || 'Thành viên')
          : 'Thành viên cũ',
        authorAvatarColor: hideAsAnonAuthor
          ? '#74649B'
          : String((cUser && cUser.avatarColor) || '#D66885'),
        observerRealAuthor:
          isAdmin && hideAsAnonAuthor && cUser
            ? String(cUser.displayName || cUser.fullName || '')
            : null,
      };
    });

    var authorUser = usersMap[l.authorId];
    var card = {
      letterId: String(l.letterId),
      scope: scope,
      title: String(l.title || ''),
      content: String(l.content || ''),
      tags: safeParseJson_(l.tagsJson, []),
      isUrgent: toBool_(l.isUrgent),
      status: l.status === 'answered' ? 'answered' : 'active',
      isDraft: isDraft,
      isMine: isMine,
      createdAt: String(l.createdAt || ''),
      updatedAt: String(l.updatedAt || l.createdAt || ''),
      prayerCount: lPrayers.length,
      hasPrayed: hasPrayed,
      reactionCounts: reactionCounts,
      myReactions: myReactions,
      privateEncouragements: lPrivMsgs,
      comments: lComments,
    };

    if (scope === 'personal') {
      // STRICT ANONYMITY: Never expose authorId/name to non-admin members
      card.authorDisplay = 'Thành viên ẩn danh 🕊️';
      card.authorAvatarColor = '#74649B';
      if (isAdmin && authorUser) {
        card.observerAuthor = {
          displayName: String(authorUser.displayName || authorUser.fullName || ''),
          fullName: String(authorUser.fullName || ''),
          username: String(authorUser.username || ''),
        };
      } else {
        card.observerAuthor = null;
      }
    } else {
      card.authorDisplay = authorUser
        ? String(authorUser.displayName || authorUser.fullName || 'Thành viên')
        : 'Thành viên';
      card.authorAvatarColor = String((authorUser && authorUser.avatarColor) || '#C96D63');
      card.observerAuthor = null;
    }

    visibleLetters.push(card);
  });

  visibleLetters.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  var checkIns = readTable_('CheckIns').map(function (ci) {
    return {
      id: String(ci.id),
      userId: String(ci.userId),
      dateKey: normalizeDateKey_(ci.dateKey),
      mood: String(ci.mood || ''),
      note: String(ci.note || ''),
      checkedInAt: String(ci.checkedInAt || ''),
    };
  });

  var chatMessages = readTable_('ChatMessages').map(function (m) {
    var sender = usersMap[m.senderId];
    return {
      msgId: String(m.msgId),
      senderId: String(m.senderId),
      senderDisplay: sender
        ? String(sender.displayName || sender.fullName || 'Thành viên')
        : 'Thành viên',
      senderAvatarColor: String((sender && sender.avatarColor) || '#D66885'),
      isMine: m.senderId === me.userId,
      type: String(m.type || 'text'),
      content: String(m.content || ''),
      mediaUrl: String(m.mediaUrl || ''),
      sizeKb: Number(m.sizeKb || 0),
      replyToId: String(m.replyToId || ''),
      reactions: safeParseJson_(m.reactionsJson, {}),
      createdAt: String(m.createdAt || ''),
    };
  });

  var memes = readTable_('Memes').map(function (mm) {
    return {
      memeId: String(mm.memeId),
      title: String(mm.title || ''),
      mediaUrl: String(mm.mediaUrl || ''),
      sizeKb: Number(mm.sizeKb || 0),
      createdAt: String(mm.createdAt || ''),
    };
  });

  var rawNotifs = readTable_('Notifications');
  var personalNotifs = [];
  var groupNotifs = [];

  rawNotifs.forEach(function (n) {
    var readBy = safeParseJson_(n.readByJson, []);
    var isRead = readBy.indexOf(me.userId) !== -1;
    var item = {
      notifId: String(n.notifId),
      category: String(n.category || ''),
      type: String(n.type || ''),
      title: String(n.title || ''),
      body: String(n.body || ''),
      refLetterId: String(n.refLetterId || ''),
      extra: safeParseJson_(n.extraJson, {}),
      isRead: isRead,
      createdAt: String(n.createdAt || ''),
    };
    if (n.category === 'personal' && n.recipientId === me.userId) {
      personalNotifs.push(item);
    } else if (n.category === 'group' && n.recipientId === 'ALL') {
      groupNotifs.push(item);
    }
  });

  personalNotifs.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  groupNotifs.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  return {
    user: sanitizeSelfUser_(me),
    settings: settings,
    todayKey: getTodayDateKey_(),
    members: members,
    letters: visibleLetters,
    checkIns: checkIns,
    chatMessages: chatMessages,
    memes: memes,
    notifications: {
      personal: personalNotifs.slice(0, 80),
      group: groupNotifs.slice(0, 80),
    },
    unreadCounts: {
      personal: personalNotifs.filter(function (x) {
        return !x.isRead;
      }).length,
      group: groupNotifs.filter(function (x) {
        return !x.isRead;
      }).length,
    },
  };
}

/* ========================================================================== */
/* Letters, Prayers, Story Reactions & Private Encouragements                 */
/* ========================================================================== */

function handleSaveLetter_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var content = String((payload && payload.content) || '').trim();
  var title = String((payload && payload.title) || '').trim();
  var scope = payload && payload.scope === 'personal' ? 'personal' : 'group';
  var isDraft = Boolean(payload && payload.isDraft);
  var isUrgent = Boolean(payload && payload.isUrgent);
  var tags = Array.isArray(payload && payload.tags) ? payload.tags.slice(0, 5) : [];

  if (!content) {
    throw new Error('Nội dung thư nan đề không được để trống.');
  }

  var now = new Date().toISOString();

  if (letterId) {
    var existing = findById_('Letters', 'letterId', letterId);
    if (!existing) throw new Error('Không tìm thấy thư để cập nhật.');
    if (existing.authorId !== me.userId && me.role !== 'admin') {
      throw new Error('Bạn không có quyền chỉnh sửa thư này.');
    }
    var wasDraft = toBool_(existing.isDraft);
    updateRecordById_('Letters', 'letterId', letterId, {
      scope: scope,
      title: title,
      content: content,
      tagsJson: JSON.stringify(tags),
      isUrgent: isUrgent,
      isDraft: isDraft,
      updatedAt: now,
    });
    if (wasDraft && !isDraft) {
      createNewLetterNotification_(me, letterId, scope, title, isUrgent);
    }
    return { letterId: letterId };
  }

  var newId = 'ltr_' + Utilities.getUuid().slice(0, 12);
  appendRecord_('Letters', {
    letterId: newId,
    authorId: me.userId,
    scope: scope,
    title: title,
    content: content,
    tagsJson: JSON.stringify(tags),
    isUrgent: isUrgent,
    status: 'active',
    isDraft: isDraft,
    createdAt: now,
    updatedAt: now,
  });

  if (!isDraft) {
    createNewLetterNotification_(me, newId, scope, title, isUrgent);
  }

  return { letterId: newId };
}

function createNewLetterNotification_(me, letterId, scope, title, isUrgent) {
  var urgentPrefix = isUrgent ? '🔥 [Khẩn thiết] ' : '';
  if (scope === 'personal') {
    createNotification_({
      recipientId: 'ALL',
      category: 'group',
      type: 'new_letter_personal',
      title: urgentPrefix + 'Thư nan đề Cá nhân (Ẩn danh) mới',
      body: title
        ? 'Một thành viên vừa gửi thư ẩn danh: "' + title + '"'
        : 'Một thành viên vừa gửi một thư nan đề ẩn danh vào Hộp thư Cá nhân.',
      refLetterId: letterId,
    });
  } else {
    var senderName = me.displayName || me.fullName;
    createNotification_({
      recipientId: 'ALL',
      category: 'group',
      type: 'new_letter_group',
      title: urgentPrefix + senderName + ' vừa gửi thư Nhóm nhỏ',
      body: title ? '"' + title + '"' : 'Hãy cùng đọc và hiệp ý cầu nguyện nhé.',
      refLetterId: letterId,
    });
  }
}

function handleDeleteLetter_(me, payload, isAdminAction) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter) throw new Error('Không tìm thấy thư.');
  if (!isAdminAction && letter.authorId !== me.userId) {
    throw new Error('Bạn chỉ có thể xóa thư của chính mình.');
  }
  deleteRecordById_('Letters', 'letterId', letterId);
  deleteRecordsWhere_('LetterPrayers', function (r) {
    return r.letterId === letterId;
  });
  deleteRecordsWhere_('LetterEncouragements', function (r) {
    return r.letterId === letterId;
  });
  deleteRecordsWhere_('LetterComments', function (r) {
    return r.letterId === letterId;
  });
  deleteRecordsWhere_('Notifications', function (r) {
    return r.refLetterId === letterId;
  });
  return { deleted: true };
}

function handleMarkLetterAnswered_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter) throw new Error('Không tìm thấy thư.');
  if (letter.authorId !== me.userId && me.role !== 'admin') {
    throw new Error('Chỉ tác giả hoặc Admin mới có quyền cập nhật trạng thái thư.');
  }
  var nextStatus = letter.status === 'answered' ? 'active' : 'answered';
  updateRecordById_('Letters', 'letterId', letterId, {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });

  if (nextStatus === 'answered') {
    var who =
      letter.scope === 'personal'
        ? 'Một thành viên ẩn danh 🕊️'
        : me.displayName || me.fullName;
    createNotification_({
      recipientId: 'ALL',
      category: 'group',
      type: 'prayer_answered',
      title: '✨ Tin vui Tạ Ơn — Chúa đã nhậm lời!',
      body: who + ' vừa cập nhật nan đề đã được giải đáp.',
      refLetterId: letterId,
    });
  }
  return { status: nextStatus };
}

function handleTogglePrayer_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter || toBool_(letter.isDraft)) throw new Error('Không tìm thấy thư.');

  var prayers = readTable_('LetterPrayers');
  var existing = prayers.find(function (p) {
    return p.letterId === letterId && p.userId === me.userId;
  });

  if (existing) {
    deleteRecordById_('LetterPrayers', 'id', existing.id);
    return { prayed: false };
  }

  appendRecord_('LetterPrayers', {
    id: 'pry_' + Utilities.getUuid().slice(0, 12),
    letterId: letterId,
    userId: me.userId,
    createdAt: new Date().toISOString(),
  });

  if (letter.authorId !== me.userId) {
    var actorLabel =
      letter.scope === 'personal'
        ? 'Một thành viên'
        : me.displayName || me.fullName;
    createNotification_({
      recipientId: letter.authorId,
      category: 'personal',
      type: 'prayed_for_you',
      title: '🙏 Có người vừa cầu nguyện cho bạn',
      body:
        actorLabel +
        ' đã bấm "Tôi đã cầu nguyện" cho ' +
        (letter.scope === 'personal' ? 'nan đề cá nhân của bạn.' : 'thư nhóm nhỏ của bạn.'),
      refLetterId: letterId,
    });
  }

  return { prayed: true };
}

function handleToggleReaction_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var icon = String((payload && payload.icon) || '').trim();
  if (ALLOWED_STORY_ICONS.indexOf(icon) === -1) {
    throw new Error('Icon khích lệ không hợp lệ.');
  }
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter || toBool_(letter.isDraft)) throw new Error('Không tìm thấy thư.');

  var encs = readTable_('LetterEncouragements');
  var existing = encs.find(function (e) {
    return (
      e.letterId === letterId &&
      e.senderId === me.userId &&
      e.type === 'reaction' &&
      e.icon === icon
    );
  });

  if (existing) {
    deleteRecordById_('LetterEncouragements', 'id', existing.id);
    return { active: false };
  }

  appendRecord_('LetterEncouragements', {
    id: 'enc_' + Utilities.getUuid().slice(0, 12),
    letterId: letterId,
    senderId: me.userId,
    type: 'reaction',
    icon: icon,
    message: '',
    hideSenderName: false,
    createdAt: new Date().toISOString(),
  });

  if (letter.authorId !== me.userId) {
    var senderLabel = me.displayName || me.fullName;
    createNotification_({
      recipientId: letter.authorId,
      category: 'personal',
      type: 'story_reaction',
      title: icon + ' Lời khích lệ nhanh cho bạn',
      body: senderLabel + ' đã thả icon ' + icon + ' khích lệ cho nan đề của bạn.',
      refLetterId: letterId,
    });
  }

  return { active: true };
}

function handleSendEncouragement_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var message = String((payload && payload.message) || '').trim();
  var hideSenderName = Boolean(payload && payload.hideSenderName);

  if (!message) throw new Error('Vui lòng nhập lời nhắn khích lệ.');
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter || toBool_(letter.isDraft)) throw new Error('Không tìm thấy thư.');

  appendRecord_('LetterEncouragements', {
    id: 'enc_' + Utilities.getUuid().slice(0, 12),
    letterId: letterId,
    senderId: me.userId,
    type: 'private_msg',
    icon: '💌',
    message: message,
    hideSenderName: hideSenderName,
    createdAt: new Date().toISOString(),
  });

  var senderLabel = hideSenderName
    ? 'Một thành viên ẩn danh 🕊️'
    : me.displayName || me.fullName;

  // Deliver privately to the letter's real author without ever exposing author identity to sender
  if (letter.authorId !== me.userId) {
    createNotification_({
      recipientId: letter.authorId,
      category: 'personal',
      type: 'private_encouragement',
      title: '💌 ' + senderLabel + ' gửi tin nhắn khích lệ riêng',
      body: '"' + message + '"',
      refLetterId: letterId,
    });
  }

  return { sent: true };
}

function handleAddComment_(me, payload) {
  var letterId = String((payload && payload.letterId) || '').trim();
  var content = String((payload && payload.content) || '').trim();
  var asAnonymousAuthor = Boolean(payload && payload.asAnonymousAuthor);

  if (!content) throw new Error('Vui lòng nhập nội dung bình luận.');
  var letter = findById_('Letters', 'letterId', letterId);
  if (!letter || toBool_(letter.isDraft)) throw new Error('Không tìm thấy thư.');

  var useAnonAuthor = letter.scope === 'personal' && letter.authorId === me.userId && asAnonymousAuthor;

  appendRecord_('LetterComments', {
    id: 'cmt_' + Utilities.getUuid().slice(0, 12),
    letterId: letterId,
    authorId: me.userId,
    content: content,
    asAnonymousAuthor: useAnonAuthor,
    createdAt: new Date().toISOString(),
  });

  if (letter.authorId !== me.userId) {
    createNotification_({
      recipientId: letter.authorId,
      category: 'personal',
      type: 'letter_comment',
      title: '💬 Có lời khích lệ mới trên thư của bạn',
      body: (me.displayName || me.fullName) + ': "' + content + '"',
      refLetterId: letterId,
    });
  }

  return { added: true };
}

/* ========================================================================== */
/* Manual Check-in                                                            */
/* ========================================================================== */

function handleManualCheckIn_(me, payload) {
  var mood = String((payload && payload.mood) || '🌸 Bình an').trim();
  var note = String((payload && payload.note) || '').trim().slice(0, 120);
  var dateKey = getTodayDateKey_();
  var now = new Date().toISOString();

  var checkIns = readTable_('CheckIns');
  var existing = checkIns.find(function (ci) {
    return ci.userId === me.userId && normalizeDateKey_(ci.dateKey) === dateKey;
  });

  if (existing) {
    updateRecordById_('CheckIns', 'id', existing.id, {
      dateKey: "'" + dateKey,
      mood: mood,
      note: note,
      checkedInAt: now,
    });
    updateRecordById_('Users', 'userId', me.userId, { lastSeenAt: now });
    return { checkedIn: true, updated: true, dateKey: dateKey };
  }

  appendRecord_('CheckIns', {
    id: 'chk_' + Utilities.getUuid().slice(0, 12),
    userId: me.userId,
    dateKey: "'" + dateKey,
    mood: mood,
    note: note,
    checkedInAt: now,
  });
  updateRecordById_('Users', 'userId', me.userId, { lastSeenAt: now });

  createNotification_({
    recipientId: 'ALL',
    category: 'group',
    type: 'member_checkin',
    title: '✋ ' + (me.displayName || me.fullName) + ' đã điểm danh hôm nay',
    body: 'Tâm trạng: ' + mood + (note ? ' — "' + note + '"' : ''),
    refLetterId: '',
  });

  return { checkedIn: true, updated: false, dateKey: dateKey };
}

/* ========================================================================== */
/* Group Chat & Drive Media (Strict KB Limit)                                 */
/* ========================================================================== */

function handleSendChatMessage_(me, payload) {
  var type = String((payload && payload.type) || 'text');
  var content = String((payload && payload.content) || '').trim();
  var replyToId = String((payload && payload.replyToId) || '').trim();
  var settings = getSettingsMap_();
  var maxImageKb = Number(settings.maxImageKb || 500);
  var maxMemeKb = Number(settings.maxMemeKb || 300);

  var driveFileId = '';
  var mediaUrl = '';
  var sizeKb = 0;

  if (type === 'text') {
    if (!content) throw new Error('Tin nhắn không được để trống.');
  } else if (type === 'image') {
    var uploadedImg = saveMediaToDrive_(
      payload.mediaBase64,
      payload.mimeType,
      payload.fileName || 'chat-image',
      maxImageKb
    );
    driveFileId = uploadedImg.fileId;
    mediaUrl = uploadedImg.mediaUrl;
    sizeKb = uploadedImg.sizeKb;
  } else if (type === 'meme') {
    if (payload.memeId) {
      var meme = findById_('Memes', 'memeId', payload.memeId);
      if (!meme) throw new Error('Không tìm thấy meme.');
      mediaUrl = meme.mediaUrl;
      driveFileId = meme.driveFileId || '';
      sizeKb = Number(meme.sizeKb || 0);
      if (!content) content = meme.title;
    } else if (payload.mediaBase64) {
      var uploadedMeme = saveMediaToDrive_(
        payload.mediaBase64,
        payload.mimeType,
        payload.fileName || 'chat-meme',
        maxMemeKb
      );
      driveFileId = uploadedMeme.fileId;
      mediaUrl = uploadedMeme.mediaUrl;
      sizeKb = uploadedMeme.sizeKb;
    } else {
      throw new Error('Thiếu dữ liệu meme.');
    }
  } else {
    throw new Error('Loại tin nhắn không hợp lệ.');
  }

  var msgId = 'msg_' + Utilities.getUuid().slice(0, 12);
  appendRecord_('ChatMessages', {
    msgId: msgId,
    senderId: me.userId,
    type: type,
    content: content,
    driveFileId: driveFileId,
    mediaUrl: mediaUrl,
    sizeKb: sizeKb,
    replyToId: replyToId,
    reactionsJson: '{}',
    createdAt: new Date().toISOString(),
  });

  updateRecordById_('Users', 'userId', me.userId, { lastSeenAt: new Date().toISOString() });
  return { msgId: msgId };
}

function handleToggleChatReaction_(me, payload) {
  var msgId = String((payload && payload.msgId) || '').trim();
  var emoji = String((payload && payload.emoji) || '').trim();
  if (!emoji) throw new Error('Thiếu emoji.');

  var msg = findById_('ChatMessages', 'msgId', msgId);
  if (!msg) throw new Error('Không tìm thấy tin nhắn.');

  var reactions = safeParseJson_(msg.reactionsJson, {});
  var list = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
  var idx = list.indexOf(me.userId);
  if (idx === -1) {
    list.push(me.userId);
  } else {
    list.splice(idx, 1);
  }
  if (list.length === 0) {
    delete reactions[emoji];
  } else {
    reactions[emoji] = list;
  }

  updateRecordById_('ChatMessages', 'msgId', msgId, {
    reactionsJson: JSON.stringify(reactions),
  });
  return { reactions: reactions };
}

function handleAddMeme_(me, payload) {
  var title = String((payload && payload.title) || 'Meme nhóm').trim().slice(0, 40);
  var settings = getSettingsMap_();
  var maxMemeKb = Number(settings.maxMemeKb || 300);

  var uploaded = saveMediaToDrive_(
    payload.mediaBase64,
    payload.mimeType,
    payload.fileName || 'team-meme',
    maxMemeKb
  );

  var memeId = 'meme_' + Utilities.getUuid().slice(0, 12);
  appendRecord_('Memes', {
    memeId: memeId,
    title: title,
    driveFileId: uploaded.fileId,
    mediaUrl: uploaded.mediaUrl,
    sizeKb: uploaded.sizeKb,
    uploadedBy: me.userId,
    createdAt: new Date().toISOString(),
  });

  return { memeId: memeId };
}

function saveMediaToDrive_(dataUriOrBase64, mimeType, fileName, maxKb) {
  var cleanMime = String(mimeType || '').toLowerCase();
  if (ALLOWED_IMAGE_MIMES.indexOf(cleanMime) === -1) {
    throw new Error('Chỉ hỗ trợ ảnh PNG, JPG, WEBP hoặc GIF.');
  }
  var base64Body = String(dataUriOrBase64 || '');
  var commaIdx = base64Body.indexOf(',');
  if (commaIdx !== -1) {
    base64Body = base64Body.slice(commaIdx + 1);
  }
  if (!base64Body) throw new Error('Dữ liệu ảnh trống.');

  var bytes = Utilities.base64Decode(base64Body);
  var sizeKb = Math.ceil(bytes.length / 1024);
  if (sizeKb > maxKb) {
    throw new Error(
      'Dung lượng tệp (' + sizeKb + ' KB) vượt quá giới hạn cho phép (' + maxKb + ' KB).'
    );
  }

  var folder = getMediaFolder_();
  var blob = Utilities.newBlob(bytes, cleanMime, fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  return {
    fileId: fileId,
    mediaUrl: 'https://lh3.googleusercontent.com/d/' + fileId,
    sizeKb: sizeKb,
  };
}

/* ========================================================================== */
/* Notifications                                                              */
/* ========================================================================== */

function createNotification_(opts) {
  appendRecord_('Notifications', {
    notifId: 'ntf_' + Utilities.getUuid().slice(0, 12),
    recipientId: opts.recipientId,
    category: opts.category,
    type: opts.type,
    title: opts.title,
    body: opts.body,
    refLetterId: opts.refLetterId || '',
    extraJson: JSON.stringify(opts.extra || {}),
    readByJson: '[]',
    createdAt: new Date().toISOString(),
  });
}

function handleMarkNotificationsRead_(me, payload) {
  var category = String((payload && payload.category) || 'all');
  var notifId = String((payload && payload.notifId) || '');
  var sheet = getSpreadsheet_().getSheetByName('Notifications');
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { updated: 0 };

  var headers = data[0];
  var colId = headers.indexOf('notifId');
  var colRecipient = headers.indexOf('recipientId');
  var colCat = headers.indexOf('category');
  var colReadBy = headers.indexOf('readByJson');
  var updatedCount = 0;

  for (var r = 1; r < data.length; r++) {
    var rowId = data[r][colId];
    var recipient = data[r][colRecipient];
    var rowCat = data[r][colCat];

    if (notifId && rowId !== notifId) continue;
    var isTarget =
      (rowCat === 'personal' && recipient === me.userId) ||
      (rowCat === 'group' && recipient === 'ALL');
    if (!isTarget) continue;
    if (category !== 'all' && rowCat !== category) continue;

    var readBy = safeParseJson_(data[r][colReadBy], []);
    if (readBy.indexOf(me.userId) === -1) {
      readBy.push(me.userId);
      sheet.getRange(r + 1, colReadBy + 1).setValue(JSON.stringify(readBy));
      updatedCount++;
    }
  }
  return { updated: updatedCount };
}

/* ========================================================================== */
/* Admin ("Người quan sát") Management & Database Cleanup                     */
/* ========================================================================== */

function handleAdminCreateUser_(me, payload) {
  var fullName = String((payload && payload.fullName) || '').trim();
  var rawUsername = String((payload && payload.username) || '')
    .trim()
    .toLowerCase();
  var password = String((payload && payload.password) || '123456');

  if (!fullName) throw new Error('Vui lòng nhập họ tên thành viên.');
  if (!rawUsername || !/^[a-z0-9._-]{3,32}$/.test(rawUsername)) {
    throw new Error('Tên đăng nhập chỉ dùng chữ thường không dấu, số, ".", "_", "-" (3–32 ký tự).');
  }
  if (password.length < 4) throw new Error('Mật khẩu tối thiểu 4 ký tự.');

  var settings = getSettingsMap_();
  var maxMembers = Number(settings.maxMembers || 10);
  var users = readTable_('Users');

  var activeMembers = users.filter(function (u) {
    return u.role === 'member' && toBool_(u.isActive);
  });
  if (activeMembers.length >= maxMembers) {
    throw new Error('Đã đạt giới hạn tối đa ' + maxMembers + ' thành viên Core Team.');
  }

  var dup = users.some(function (u) {
    return String(u.username || '').toLowerCase() === rawUsername;
  });
  if (dup) throw new Error('Tên đăng nhập "' + rawUsername + '" đã tồn tại.');

  var colors = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#8E7AB5'];
  var userId = 'usr_' + Utilities.getUuid().slice(0, 10);
  appendRecord_('Users', {
    userId: userId,
    username: rawUsername,
    fullName: fullName,
    passwordHash: hashPassword_(password),
    displayName: '',
    needsNicknameSetup: true,
    isDefaultPassword: password === '123456',
    role: 'member',
    avatarColor: colors[activeMembers.length % colors.length],
    createdAt: new Date().toISOString(),
    lastSeenAt: '',
    isActive: true,
  });

  return { createdUserId: userId };
}

function handleAdminUpdateUser_(me, payload) {
  var targetId = String((payload && payload.userId) || '').trim();
  var target = findById_('Users', 'userId', targetId);
  if (!target) throw new Error('Không tìm thấy tài khoản.');

  var patch = {};
  if (payload.fullName !== undefined) {
    var fn = String(payload.fullName).trim();
    if (!fn) throw new Error('Họ tên không được để trống.');
    patch.fullName = fn;
  }
  if (payload.username !== undefined) {
    var nextUsername = String(payload.username).trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(nextUsername)) {
      throw new Error('Tên đăng nhập mới không hợp lệ.');
    }
    if (target.username === 'admin' && nextUsername !== 'admin') {
      throw new Error('Không nên đổi username của tài khoản admin gốc.');
    }
    var dup = readTable_('Users').some(function (u) {
      return u.userId !== targetId && String(u.username || '').toLowerCase() === nextUsername;
    });
    if (dup) throw new Error('Tên đăng nhập "' + nextUsername + '" đã bị trùng.');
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
    if (np.length < 4) throw new Error('Mật khẩu mới tối thiểu 4 ký tự.');
    patch.passwordHash = hashPassword_(np);
    patch.isDefaultPassword = np === '123456';
  }
  if (payload.isActive !== undefined && target.username !== 'admin') {
    patch.isActive = Boolean(payload.isActive);
  }

  updateRecordById_('Users', 'userId', targetId, patch);
  return { updated: true };
}

function handleAdminDeleteUser_(me, payload) {
  var targetId = String((payload && payload.userId) || '').trim();
  var target = findById_('Users', 'userId', targetId);
  if (!target) throw new Error('Không tìm thấy tài khoản.');
  if (target.username === 'admin' || target.userId === me.userId) {
    throw new Error('Không thể tự xóa tài khoản admin gốc đang đăng nhập.');
  }

  deleteRecordById_('Users', 'userId', targetId);
  deleteRecordsWhere_('Sessions', function (s) {
    return s.userId === targetId;
  });
  return { deleted: true };
}

function handleAdminUpdateSettings_(me, payload) {
  if (payload.maxImageKb !== undefined) {
    var imgKb = Math.max(50, Math.min(5000, Number(payload.maxImageKb)));
    upsertSetting_('maxImageKb', String(imgKb));
  }
  if (payload.maxMemeKb !== undefined) {
    var memeKb = Math.max(50, Math.min(3000, Number(payload.maxMemeKb)));
    upsertSetting_('maxMemeKb', String(memeKb));
  }
  if (payload.pinnedFocusTitle !== undefined) {
    upsertSetting_('pinnedFocusTitle', String(payload.pinnedFocusTitle).trim());
  }
  if (payload.pinnedFocusBody !== undefined) {
    upsertSetting_('pinnedFocusBody', String(payload.pinnedFocusBody).trim());
  }
  upsertSetting_('pinnedUpdatedAt', new Date().toISOString());

  createNotification_({
    recipientId: 'ALL',
    category: 'group',
    type: 'admin_focus_updated',
    title: '📌 Người quan sát vừa cập nhật Tiêu điểm nhóm',
    body: String(payload.pinnedFocusTitle || getSettingsMap_().pinnedFocusTitle),
    refLetterId: '',
  });

  return { settings: getSettingsMap_() };
}

function handleAdminDeleteChatMessage_(payload) {
  var msgId = String((payload && payload.msgId) || '').trim();
  var msg = findById_('ChatMessages', 'msgId', msgId);
  if (!msg) throw new Error('Không tìm thấy tin nhắn.');
  if (msg.driveFileId) {
    trashDriveFileSafely_(msg.driveFileId);
  }
  deleteRecordById_('ChatMessages', 'msgId', msgId);
  return { deleted: true };
}

function handleAdminDeleteMeme_(payload) {
  var memeId = String((payload && payload.memeId) || '').trim();
  var meme = findById_('Memes', 'memeId', memeId);
  if (!meme) throw new Error('Không tìm thấy meme.');
  if (meme.driveFileId) {
    trashDriveFileSafely_(meme.driveFileId);
  }
  deleteRecordById_('Memes', 'memeId', memeId);
  return { deleted: true };
}

function handleAdminCleanupDatabase_(payload) {
  var target = String((payload && payload.target) || '');
  var olderThanDays = Math.max(0, Number((payload && payload.olderThanDays) || 30));
  var cutoffMs = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
  var deletedCount = 0;

  if (target === 'chat') {
    deletedCount = deleteRecordsWhere_('ChatMessages', function (row) {
      var ts = new Date(row.createdAt).getTime();
      var match = !isNaN(ts) && ts <= cutoffMs;
      if (match && row.driveFileId) trashDriveFileSafely_(row.driveFileId);
      return match;
    });
  } else if (target === 'notifications') {
    deletedCount = deleteRecordsWhere_('Notifications', function (row) {
      var ts = new Date(row.createdAt).getTime();
      return !isNaN(ts) && ts <= cutoffMs;
    });
  } else if (target === 'answered_letters') {
    var removedIds = {};
    deletedCount = deleteRecordsWhere_('Letters', function (row) {
      var ts = new Date(row.updatedAt || row.createdAt).getTime();
      var match = row.status === 'answered' && !toBool_(row.isDraft) && !isNaN(ts) && ts <= cutoffMs;
      if (match) removedIds[row.letterId] = true;
      return match;
    });
    if (deletedCount > 0) {
      deleteRecordsWhere_('LetterPrayers', function (r) {
        return Boolean(removedIds[r.letterId]);
      });
      deleteRecordsWhere_('LetterEncouragements', function (r) {
        return Boolean(removedIds[r.letterId]);
      });
      deleteRecordsWhere_('LetterComments', function (r) {
        return Boolean(removedIds[r.letterId]);
      });
    }
  } else {
    throw new Error('Loại dữ liệu cần dọn không hợp lệ.');
  }

  return { deletedCount: deletedCount };
}

/* ========================================================================== */
/* Low-level Sheet Helpers & Validation                                       */
/* ========================================================================== */

function requireAuth_(token) {
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  var session = findById_('Sessions', 'token', token);
  if (!session) throw new Error('Phiên đăng nhập không hợp lệ.');
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    deleteRecordById_('Sessions', 'token', token);
    throw new Error('Phiên đăng nhập đã hết hạn.');
  }
  var user = findById_('Users', 'userId', session.userId);
  if (!user || !toBool_(user.isActive)) {
    throw new Error('Tài khoản không còn hoạt động.');
  }
  return user;
}

function requireAdmin_(me) {
  if (!me || me.role !== 'admin') {
    throw new Error('Chỉ tài khoản Admin (Người quan sát) mới có quyền thực hiện thao tác này.');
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
    throw new Error('Biệt danh / tên hiển thị không được để trống.');
  }
  if (count >= 40) {
    throw new Error(
      'Tên hiển thị phải dưới 40 ký tự (tối đa 39 ký tự bao gồm cả icon/emoji). Hiện tại: ' + count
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

function hashPassword_(password) {
  var salt = Utilities.getUuid().slice(0, 12);
  return salt + '$' + sha256Hex_(salt + ':' + password);
}

function verifyPassword_(password, stored) {
  var parts = String(stored || '').split('$');
  if (parts.length !== 2) return false;
  return sha256Hex_(parts[0] + ':' + password) === parts[1];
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
  var str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    var d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    }
  }
  return str.slice(0, 10);
}

function getSettingsMap_() {
  var rows = readTable_('Settings');
  var map = {};
  rows.forEach(function (r) {
    map[String(r.key)] = r.value !== undefined && r.value !== null ? String(r.value) : '';
  });
  return map;
}

function upsertSetting_(key, value) {
  var sheet = getSpreadsheet_().getSheetByName('Settings');
  var data = sheet.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (data[r][0] === key) {
      sheet.getRange(r + 1, 2).setValue(String(value));
      return;
    }
  }
  sheet.appendRow([key, String(value)]);
}

function readTable_(sheetName) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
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
  return rows;
}

function findById_(sheetName, idField, idValue) {
  var rows = readTable_(sheetName);
  return (
    rows.find(function (r) {
      return String(r[idField]) === String(idValue);
    }) || null
  );
}

function appendRecord_(sheetName, record) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var row = headers.map(function (h) {
    return record[h] !== undefined ? record[h] : '';
  });
  sheet.appendRow(row);
}

function updateRecordById_(sheetName, idField, idValue, patch) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return false;
  var headers = values[0];
  var idCol = headers.indexOf(idField);
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idCol]) === String(idValue)) {
      Object.keys(patch).forEach(function (k) {
        var col = headers.indexOf(k);
        if (col !== -1) {
          sheet.getRange(r + 1, col + 1).setValue(patch[k]);
        }
      });
      return true;
    }
  }
  return false;
}

function deleteRecordById_(sheetName, idField, idValue) {
  return (
    deleteRecordsWhere_(sheetName, function (row) {
      return String(row[idField]) === String(idValue);
    }) > 0
  );
}

function deleteRecordsWhere_(sheetName, predicate) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return 0;
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var deleted = 0;

  // Delete bottom-up so row indices remain valid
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
  return deleted;
}

function trashDriveFileSafely_(fileId) {
  try {
    if (fileId) {
      DriveApp.getFileById(fileId).setTrashed(true);
    }
  } catch (e) {
    // Ignore if already deleted
  }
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
