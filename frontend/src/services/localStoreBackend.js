import {
  escapeCsvCellSafe,
  getTodayDateKey,
  normalizeVietnameseSearch,
  validateNickname,
} from '../utils/text.js';

const DB_KEY = 'pray_team_local_demo_v2';
export const APP_MIN_VERSION = '2.0.0';
export const REACTION_ICONS = ['❤️', '🙏', '🤗', '🙌', '🕊️', '🌸'];
const LEGACY_REACTION_MAP = {
  '🫂': '🤗',
  '💪': '🙌',
  '😭': '❤️',
  '✨': '🙌',
};

const SYNC_DOMAINS = [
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

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

function getStorage(customStorage) {
  return customStorage || globalThis.localStorage;
}

function makeRevisions() {
  const map = {};
  for (const d of SYNC_DOMAINS) map[d] = 1;
  return map;
}

function normalizeDateKey(val) {
  if (!val) return '';
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return str.slice(0, 10);
  }
}

function createInitialDb() {
  const now = new Date().toISOString();
  const todayKey = getTodayDateKey();
  return {
    settings: {
      maxMembers: '10',
      pinnedFocusTitle: 'Lời mời cầu nguyện hôm nay 🌸',
      pinnedFocusBody:
        'Cùng cầu nguyện – Cùng chờ đợi – Cùng cảm tạ. Đây là chế độ Local Demo tách biệt với dữ liệu thật.',
      pinnedUpdatedAt: now,
    },
    revisions: makeRevisions(),
    loginFailures: {}, // { username: { count, resetAt } }
    mutationLedger: {}, // { key: { payloadHash, response } }
    users: [
      {
        userId: 'usr_admin',
        username: 'admin',
        fullName: 'Người quan sát',
        password: '123456',
        displayName: 'Người quan sát',
        needsNicknameSetup: false,
        isDefaultPassword: true,
        role: 'admin',
        avatarColor: '#A67B38',
        createdAt: now,
        lastSeenAt: now,
        isActive: true,
      },
      {
        userId: 'usr_vochiduc',
        username: 'vochiduc',
        fullName: 'Võ Chí Đức',
        password: '123456',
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
        password: '123456',
        displayName: '',
        needsNicknameSetup: true,
        isDefaultPassword: true,
        role: 'member',
        avatarColor: '#74649B',
        createdAt: now,
        lastSeenAt: '',
        isActive: true,
      },
    ],
    sessions: [],
    devotions: [
      {
        devotionId: 'dev_demo_today',
        dateKey: todayKey,
        title: 'Cùng gánh lấy gánh nặng cho nhau (Dữ liệu Demo)',
        verseRef: 'Ga-la-ti 6:2 (VIE1925)',
        verseText:
          '[Demo] Admin có thể vào Hồ sơ → Quản trị Lời Chúa để nhập nguyên văn Kinh Thánh Bản Truyền Thống 1925 cho từng ngày.',
        translation: 'VIE1925',
        blessing: 'Chúc cả Core Team một ngày bình an, vững tin và luôn nâng đỡ nhau trong sự cầu nguyện.',
        sourceNote: 'Kinh Thánh Bản Truyền Thống 1925 · Demo Placeholder',
        publishStatus: 'published',
        authorId: 'usr_admin',
        createdAt: now,
        updatedAt: now,
      },
    ],
    letters: [
      {
        letterId: 'ltr_demo_prayer_1',
        authorId: 'usr_admin',
        scope: 'group',
        postType: 'prayer',
        anonymous: false,
        visibility: 'team',
        title: 'Cầu nguyện cho hành trình năm mới của Core Team 🕊️',
        content:
          'Xin Chúa ban sự khôn ngoan, sức mới và sự hiệp một cho tất cả anh chị em trong Core Team suốt năm nay.',
        tags: ['Đức tin', 'Nhóm nhỏ'],
        isUrgent: false,
        status: 'praying',
        isDraft: false,
        createdAt: now,
        updatedAt: now,
        answeredAt: '',
        closedAt: '',
        linkedPrayerId: '',
        linkedMilestoneId: '',
        revision: 1,
        deletedAt: '',
      },
    ],
    prayerUpdates: [],
    prayers: [],
    thanksParticipation: [],
    reactions: [],
    comments: [],
    encouragements: [],
    bookmarks: [],
    checkIns: [],
    yearSummaries: [],
    notifications: [],
    // Legacy Archive kept untouched and never exposed in active UI
    chatArchive: {
      chatMessages: [],
      memes: [],
    },
  };
}

function loadDb(customStorage) {
  const store = getStorage(customStorage);
  const raw = store.getItem(DB_KEY);
  if (!raw) {
    const init = createInitialDb();
    store.setItem(DB_KEY, JSON.stringify(init));
    return init;
  }
  try {
    return JSON.parse(raw);
  } catch {
    const init = createInitialDb();
    store.setItem(DB_KEY, JSON.stringify(init));
    return init;
  }
}

function saveDb(db, customStorage) {
  getStorage(customStorage).setItem(DB_KEY, JSON.stringify(db));
}

function bumpRev(db, domains) {
  const list = Array.isArray(domains) ? domains : [domains];
  db.revisions = db.revisions || makeRevisions();
  for (const d of list) {
    db.revisions[d] = (Number(db.revisions[d]) || 1) + 1;
  }
}

function sanitizeSelfUser(u) {
  return {
    userId: u.userId,
    username: u.username,
    fullName: u.fullName,
    displayName: u.displayName || '',
    effectiveName: u.displayName || u.fullName,
    needsNicknameSetup: Boolean(u.needsNicknameSetup),
    isDefaultPassword: Boolean(u.isDefaultPassword),
    role: u.role,
    avatarColor: u.avatarColor || '#D66885',
    lastSeenAt: u.lastSeenAt || '',
  };
}

function makeApiError(message, code = 'APP_ERROR') {
  return { ok: false, code, minAppVersion: APP_MIN_VERSION, error: message };
}

function requireAuth(db, token) {
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  const sess = db.sessions.find((s) => s.token === token && !s.revokedAt);
  if (!sess) throw new Error('Phiên đăng nhập không hợp lệ.');
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    sess.revokedAt = new Date().toISOString();
    throw new Error('Phiên đăng nhập đã hết hạn.');
  }
  const user = db.users.find((u) => u.userId === sess.userId && u.isActive);
  if (!user) throw new Error('Tài khoản không còn hoạt động.');
  return user;
}

function requireAdmin(me) {
  if (!me || me.role !== 'admin') {
    throw new Error('Chỉ tài khoản Admin (Người quan sát) mới có quyền thực hiện thao tác này.');
  }
}

function getPostType(l) {
  return l?.postType === 'thanksgiving' ? 'thanksgiving' : 'prayer';
}

function getSubjectScope(l) {
  return l?.scope === 'personal' ? 'personal' : 'group';
}

function isDraftPost(l) {
  return Boolean(l && (l.isDraft || l.visibility === 'draft'));
}

function isPostAnonymous(l) {
  if (l?.anonymous !== undefined) return Boolean(l.anonymous);
  return getSubjectScope(l) === 'personal';
}

function getPostStatus(l, postType) {
  const pt = postType || getPostType(l);
  if (pt === 'thanksgiving') return 'published';
  if (['waiting', 'answered', 'closed'].includes(l?.status)) return l.status;
  return 'praying';
}

function canReadPost(l, me) {
  if (!l || l.deletedAt) return false;
  if (isDraftPost(l)) return l.authorId === me.userId;
  if (l.visibility === 'self_only') return l.authorId === me.userId;
  return true;
}

function filterAccessiblePosts(db, me) {
  return db.letters.filter((l) => !isDraftPost(l) && canReadPost(l, me));
}

function buildMembersData(db, me) {
  const activeUsers = db.users.filter((u) => u.isActive);
  const usersMap = Object.fromEntries(activeUsers.map((u) => [u.userId, u]));
  const isAdmin = me.role === 'admin';
  const members = activeUsers.map((u) => {
    const obj = {
      userId: u.userId,
      fullName: u.fullName,
      displayName: u.displayName || u.fullName,
      hasCustomNickname: !u.needsNicknameSetup,
      role: u.role,
      avatarColor: u.avatarColor || '#D66885',
      lastSeenAt: u.lastSeenAt || '',
      isActive: true,
    };
    if (isAdmin || u.userId === me.userId) {
      obj.username = u.username;
      obj.needsNicknameSetup = Boolean(u.needsNicknameSetup);
      obj.isDefaultPassword = Boolean(u.isDefaultPassword);
      obj.createdAt = u.createdAt;
    }
    return obj;
  });
  return { usersMap, members };
}

function formatComments(comments, post, me, usersMap) {
  const postAnon = isPostAnonymous(post);
  return comments.map((c) => {
    const cUser = usersMap[c.authorId];
    const isMine = c.authorId === me.userId;
    const hideAnon = postAnon && Boolean(c.asAnonymousAuthor) && c.authorId === post.authorId;
    return {
      id: c.id,
      parentCommentId: c.parentCommentId || '',
      content: c.content,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt || c.createdAt,
      isMine,
      isAnonAuthorReply: hideAnon,
      authorLabel: hideAnon
        ? 'Tác giả ẩn danh 🕊️'
        : cUser
        ? cUser.displayName || cUser.fullName
        : 'Thành viên cũ',
      authorAvatarColor: hideAnon ? '#74649B' : (cUser && cUser.avatarColor) || '#D66885',
    };
  });
}

function hydratePosts(posts, db, me, usersMap, includeFull) {
  const myBookmarks = new Set(
    db.bookmarks.filter((b) => b.userId === me.userId).map((b) => b.postId)
  );
  const allPostsMap = Object.fromEntries(db.letters.map((l) => [l.letterId, l]));

  return posts.map((l) => {
    const pt = getPostType(l);
    const st = getPostStatus(l, pt);
    const sc = getSubjectScope(l);
    const isAnon = isPostAnonymous(l);
    const isMine = l.authorId === me.userId;

    const lPrayers = db.prayers.filter((p) => p.letterId === l.letterId);
    const lThanks = db.thanksParticipation.filter((t) => t.postId === l.letterId);
    const lReacts = db.reactions.filter((r) => r.postId === l.letterId);
    const reactionCounts = {};
    let myReaction = '';
    for (const r of lReacts) {
      const ic = LEGACY_REACTION_MAP[r.icon] || r.icon;
      reactionCounts[ic] = (reactionCounts[ic] || 0) + 1;
      if (r.userId === me.userId) myReaction = ic;
    }

    const activeComments = db.comments
      .filter((c) => c.letterId === l.letterId && !c.deletedAt)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const commentSlice = includeFull ? activeComments : activeComments.slice(-3);

    const privateEncouragements = db.encouragements
      .filter((e) => e.letterId === l.letterId && e.type === 'private_msg')
      .filter((pm) => isMine || pm.senderId === me.userId)
      .map((pm) => {
        const sender = usersMap[pm.senderId];
        const isSenderSelf = pm.senderId === me.userId;
        return {
          id: pm.id,
          message: pm.message,
          createdAt: pm.createdAt,
          isFromMe: isSenderSelf,
          senderLabel: isSenderSelf
            ? 'Bạn đã gửi'
            : pm.hideSenderName
            ? 'Một thành viên ẩn danh 🕊️'
            : sender
            ? sender.displayName || sender.fullName
            : 'Thành viên',
        };
      });

    const updates = db.prayerUpdates
      .filter((u) => u.postId === l.letterId)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

    let linkedPrayer = null;
    if (l.linkedPrayerId && allPostsMap[l.linkedPrayerId]) {
      const lp = allPostsMap[l.linkedPrayerId];
      if (!lp.deletedAt && !isDraftPost(lp) && canReadPost(lp, me)) {
        linkedPrayer = {
          postId: lp.letterId,
          title: lp.title || 'Nan đề gốc',
          createdAt: lp.createdAt,
          answeredAt: lp.answeredAt || '',
        };
      }
    }

    const linkedThanksgivings = db.letters
      .filter(
        (lt) =>
          !lt.deletedAt &&
          !isDraftPost(lt) &&
          lt.linkedPrayerId === l.letterId &&
          canReadPost(lt, me)
      )
      .map((lt) => ({
        postId: lt.letterId,
        title: lt.title || 'Lời cảm tạ liên kết',
        contentPreview: String(lt.content || '').slice(0, 180),
        createdAt: lt.createdAt,
        anonymous: isPostAnonymous(lt),
      }));

    const authorUser = usersMap[l.authorId];
    return {
      letterId: l.letterId,
      postId: l.letterId,
      postType: pt,
      subjectScope: sc,
      scope: sc,
      anonymous: isAnon,
      visibility: l.visibility || (isDraftPost(l) ? 'draft' : 'team'),
      title: l.title || '',
      content: l.content || '',
      tags: Array.isArray(l.tags) ? l.tags : [],
      isUrgent: Boolean(l.isUrgent),
      status: st,
      isDraft: isDraftPost(l),
      isMine,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt || l.createdAt,
      answeredAt: l.answeredAt || '',
      closedAt: l.closedAt || '',
      revision: Number(l.revision || 1),
      // STRICT ANONYMITY: No authorId, username, fullName, or observerAuthor when anonymous!
      authorDisplay: isAnon
        ? 'Thành viên ẩn danh 🕊️'
        : authorUser
        ? authorUser.displayName || authorUser.fullName
        : 'Thành viên',
      authorAvatarColor: isAnon ? '#74649B' : (authorUser && authorUser.avatarColor) || '#D66885',
      publicAuthorId: !isAnon ? l.authorId : '',
      prayerCount: lPrayers.length,
      hasPrayed: lPrayers.some((p) => p.userId === me.userId),
      thanksCount: lThanks.length,
      hasJoinedThanks: lThanks.some((t) => t.userId === me.userId),
      reactionCounts,
      myReaction,
      commentCount: activeComments.length,
      comments: formatComments(commentSlice, l, me, usersMap),
      hasMoreComments: !includeFull && activeComments.length > 3,
      privateEncouragements,
      updates,
      isBookmarked: myBookmarks.has(l.letterId),
      linkedPrayer,
      linkedThanksgivings,
    };
  });
}

function addNotification(db, opts) {
  if (opts.recipientId && opts.actorId && opts.recipientId === opts.actorId) return;
  if (opts.eventId) {
    const dup = db.notifications.some(
      (n) => n.eventId === opts.eventId && n.recipientId === opts.recipientId
    );
    if (dup) return;
  }
  db.notifications.push({
    notifId: uid('ntf'),
    recipientId: opts.recipientId,
    actorId: opts.actorId || '',
    category: opts.category,
    type: opts.type,
    title: opts.title,
    body: opts.body,
    refLetterId: opts.refLetterId || '',
    entityType: opts.entityType || '',
    eventId: opts.eventId || '',
    readBy: [],
    createdAt: new Date().toISOString(),
  });
}

function buildNotifications(db, me, limit = 30) {
  const all = [];
  const personal = [];
  const group = [];

  for (const n of db.notifications) {
    if (String(n.type || '').includes('chat')) continue;
    // Strict server-side self-notification filter
    if (n.actorId && n.actorId === me.userId) continue;
    const isForMe =
      (n.category === 'personal' && n.recipientId === me.userId) ||
      (n.category === 'group' && n.recipientId === 'ALL');
    if (!isForMe) continue;

    const item = {
      notifId: n.notifId,
      category: n.category,
      type: n.type,
      title: n.title,
      body: n.body,
      refLetterId: n.refLetterId || '',
      entityType: n.entityType || '',
      isRead: (n.readBy || []).includes(me.userId),
      createdAt: n.createdAt,
    };
    all.push(item);
    if (item.category === 'personal') personal.push(item);
    else group.push(item);
  }

  const byDate = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));
  all.sort(byDate);
  personal.sort(byDate);
  group.sort(byDate);

  return {
    items: {
      all: all.slice(0, limit),
      personal: personal.slice(0, limit),
      group: group.slice(0, limit),
    },
    unreadCounts: {
      all: all.filter((x) => !x.isRead).length,
      personal: personal.filter((x) => !x.isRead).length,
      group: group.filter((x) => !x.isRead).length,
    },
  };
}

function getTodayDevotion(db, todayKey) {
  const match = db.devotions.find(
    (d) => normalizeDateKey(d.dateKey) === todayKey && d.publishStatus === 'published'
  );
  if (match) {
    return {
      hasTodayDevotion: true,
      devotionId: match.devotionId,
      dateKey: todayKey,
      title: match.title,
      verseRef: match.verseRef,
      verseText: match.verseText,
      translation: 'VIE1925',
      blessing: match.blessing || '',
      sourceNote: match.sourceNote || '',
      updatedAt: match.updatedAt || '',
    };
  }
  return {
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
}

function computeStats(db, accessible, todayKey) {
  let openPrayers = 0;
  let answeredPrayers = 0;
  let thanksgivings = 0;
  for (const l of accessible) {
    const pt = getPostType(l);
    const st = getPostStatus(l, pt);
    if (pt === 'prayer') {
      if (st === 'praying' || st === 'waiting') openPrayers++;
      else if (st === 'answered') answeredPrayers++;
    } else {
      thanksgivings++;
    }
  }
  const checkedUsers = new Set(
    db.checkIns.filter((ci) => normalizeDateKey(ci.dateKey) === todayKey).map((ci) => ci.userId)
  );
  return {
    openPrayers,
    answeredPrayers,
    thanksgivings,
    checkedInToday: checkedUsers.size,
  };
}

function withIdempotency(db, me, action, payload, customStorage, fn) {
  const clientMutationId = String(payload?.clientMutationId || '').trim();
  const payloadCopy = { ...payload };
  delete payloadCopy.clientMutationId;
  const payloadHash = JSON.stringify(payloadCopy);
  const key = clientMutationId ? `${me.userId}:${action}:${clientMutationId}` : '';

  if (key && db.mutationLedger[key]) {
    if (db.mutationLedger[key].payloadHash !== payloadHash) {
      throw new Error('Yêu cầu trùng mã giao dịch nhưng khác nội dung (IDEMPOTENCY_CONFLICT).');
    }
    return { ok: true, ...db.mutationLedger[key].response };
  }

  const res = fn();
  if (key) {
    db.mutationLedger[key] = { payloadHash, response: res, createdAt: new Date().toISOString() };
  }
  saveDb(db, customStorage);
  return { ok: true, ...res };
}

export async function executeLocalAction(action, token, payload = {}, customStorage) {
  if (
    ['sendChatMessage', 'toggleChatReaction', 'addMeme', 'adminDeleteChatMessage', 'adminDeleteMeme'].includes(
      action
    )
  ) {
    return makeApiError(
      'Tính năng Chat tổng đã được đóng trong phiên bản mới. Vui lòng cập nhật ứng dụng.',
      'FEATURE_DISABLED'
    );
  }

  const db = loadDb(customStorage);

  try {
    if (action === 'health') {
      return {
        ok: true,
        service: 'Local Demo Sandbox v2',
        version: APP_MIN_VERSION,
        todayKey: getTodayDateKey(),
      };
    }

    if (action === 'login') {
      const username = String(payload.username || '').trim().toLowerCase();
      const password = String(payload.password || '');
      if (!username || !password) throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');

      const fail = db.loginFailures[username];
      if (fail && fail.count >= 5 && Date.now() < fail.resetAt) {
        throw new Error('Tài khoản tạm khóa đăng nhập trong 5 phút do nhập sai nhiều lần.');
      }

      const user = db.users.find((u) => u.username.toLowerCase() === username && u.isActive);
      if (!user || user.password !== password) {
        const nextCount = fail && Date.now() < fail.resetAt ? fail.count + 1 : 1;
        db.loginFailures[username] = { count: nextCount, resetAt: Date.now() + 5 * 60 * 1000 };
        saveDb(db, customStorage);
        throw new Error(
          !user
            ? 'Tên đăng nhập không tồn tại hoặc tài khoản đã bị vô hiệu hóa.'
            : 'Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.'
        );
      }

      delete db.loginFailures[username];
      const now = new Date();
      const newToken = uid('tok');
      db.sessions = db.sessions.filter(
        (s) => !s.revokedAt && new Date(s.expiresAt).getTime() >= now.getTime()
      );
      db.sessions.push({
        token: newToken,
        userId: user.userId,
        expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        createdAt: now.toISOString(),
        revokedAt: '',
      });
      user.lastSeenAt = now.toISOString();
      saveDb(db, customStorage);
      return {
        ok: true,
        token: newToken,
        user: sanitizeSelfUser(user),
        settings: db.settings,
        todayKey: getTodayDateKey(),
        pushConfig: buildLocalPushPublicConfig(),
      };
    }

    if (action === 'logout') {
      const sess = db.sessions.find((s) => s.token === token);
      if (sess) sess.revokedAt = new Date().toISOString();
      saveDb(db, customStorage);
      return { ok: true, loggedOut: true };
    }

    const me = requireAuth(db, token);
    const todayKey = getTodayDateKey();

    if (action === 'getSession') {
      return {
        ok: true,
        user: sanitizeSelfUser(me),
        settings: db.settings,
        todayKey,
        pushConfig: buildLocalPushPublicConfig(),
      };
    }

    if (action === 'bootstrap') {
      const limit = Math.min(30, Math.max(5, Number(payload.limit || 15)));
      const { usersMap, members } = buildMembersData(db, me);
      const accessible = filterAccessiblePosts(db, me).sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );
      const myDrafts = db.letters.filter(
        (l) => !l.deletedAt && isDraftPost(l) && l.authorId === me.userId
      );
      const notifData = buildNotifications(db, me, 30);
      return {
        ok: true,
        user: sanitizeSelfUser(me),
        settings: { ...db.settings },
        todayKey,
        revisions: { ...db.revisions },
        pushConfig: buildLocalPushPublicConfig(),
        members,
        dashboardStats: computeStats(db, accessible, todayKey),
        todayDevotion: getTodayDevotion(db, todayKey),
        posts: hydratePosts(accessible.slice(0, limit), db, me, usersMap, false),
        myDrafts: hydratePosts(myDrafts, db, me, usersMap, false),
        hasMorePosts: accessible.length > limit,
        checkIns: [...db.checkIns],
        notifications: notifData.items,
        unreadCounts: notifData.unreadCounts,
        myBookmarkIds: db.bookmarks.filter((b) => b.userId === me.userId).map((b) => b.postId),
      };
    }

    if (action === 'syncDelta') {
      const since = payload.sinceRevisions || {};
      const reconciledMutations = {};
      let hasReconciled = false;
      if (Array.isArray(payload.pendingClientMutations)) {
        for (const p of payload.pendingClientMutations.slice(0, 10)) {
          const cid = String(p?.clientMutationId || '').trim();
          const act = String(p?.action || '').trim();
          const hit = cid && act ? db.mutationLedger[`${me.userId}:${act}:${cid}`] : null;
          if (hit?.response) {
            const r = hit.response;
            reconciledMutations[cid] = {
              ok: true,
              serverId: String(
                r.createdCommentId ||
                  r.createdEncouragementId ||
                  r.createdUpdateId ||
                  r.post?.postId ||
                  ''
              ),
              postId: String(r.post?.postId || ''),
            };
            hasReconciled = true;
          }
        }
      }
      const changedDomains = SYNC_DOMAINS.filter(
        (d) => Number(since[d] || 0) !== Number(db.revisions[d] || 1)
      );
      if (changedDomains.length === 0) {
        return {
          ok: true,
          changed: false,
          revisions: { ...db.revisions },
          todayKey,
          ...(hasReconciled ? { reconciledMutations } : {}),
        };
      }
      const delta = {
        ok: true,
        changed: true,
        changedDomains,
        revisions: { ...db.revisions },
        todayKey,
        ...(hasReconciled ? { reconciledMutations } : {}),
      };
      const { usersMap, members } = buildMembersData(db, me);
      if (changedDomains.includes('settings')) delta.settings = { ...db.settings };
      if (changedDomains.includes('members')) delta.members = members;
      if (changedDomains.includes('devotions')) delta.todayDevotion = getTodayDevotion(db, todayKey);
      if (changedDomains.includes('checkIns')) delta.checkIns = [...db.checkIns];
      if (changedDomains.includes('notifications')) {
        const nd = buildNotifications(db, me, 30);
        delta.notifications = nd.items;
        delta.unreadCounts = nd.unreadCounts;
      }
      if (
        changedDomains.some((d) =>
          [
            'posts',
            'updates',
            'prayers',
            'thanksgiving',
            'reactions',
            'comments',
            'encouragements',
            'bookmarks',
          ].includes(d)
        )
      ) {
        const accessible = filterAccessiblePosts(db, me).sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt))
        );
        const limit = Math.min(30, Math.max(10, Number(payload.loadedPostLimit || 15)));
        delta.dashboardStats = computeStats(db, accessible, todayKey);
        delta.posts = hydratePosts(accessible.slice(0, limit), db, me, usersMap, false);
        delta.deletedPostIds = db.letters.filter((l) => l.deletedAt).map((l) => l.letterId);
        delta.myBookmarkIds = db.bookmarks
          .filter((b) => b.userId === me.userId)
          .map((b) => b.postId);
      }
      return delta;
    }

    if (action === 'getPosts') {
      const mode = String(payload.mode || 'prayer_feed');
      const { usersMap } = buildMembersData(db, me);
      const myBookmarks = new Set(db.bookmarks.filter((b) => b.userId === me.userId).map((b) => b.postId));
      const myPrayed = new Set(db.prayers.filter((p) => p.userId === me.userId).map((p) => p.letterId));
      const baseList =
        mode === 'my_drafts'
          ? db.letters.filter((l) => !l.deletedAt && isDraftPost(l) && l.authorId === me.userId)
          : filterAccessiblePosts(db, me);

      const filtered = baseList.filter((l) => {
        const pt = getPostType(l);
        const st = getPostStatus(l, pt);
        const sc = getSubjectScope(l);
        const isAnon = isPostAnonymous(l);

        if (mode === 'prayer_feed' && (pt !== 'prayer' || (st !== 'praying' && st !== 'waiting'))) return false;
        if (mode === 'journey_prayers' && pt !== 'prayer') return false;
        if (mode === 'journey_thanks' && pt !== 'thanksgiving') return false;
        if (mode === 'journey_answered' && (pt !== 'prayer' || st !== 'answered')) return false;
        if (mode === 'my_posts' && l.authorId !== me.userId) return false;
        if (mode === 'my_praying' && !myPrayed.has(l.letterId)) return false;
        if (mode === 'bookmarks' && !myBookmarks.has(l.letterId)) return false;

        if (payload.status && st !== payload.status) return false;
        if (payload.subjectScope && sc !== payload.subjectScope) return false;
        if (payload.anonymous === 'true' && !isAnon) return false;
        if (payload.anonymous === 'false' && isAnon) return false;
        if (payload.urgentOnly && !l.isUrgent) return false;
        if (payload.tag && !(l.tags || []).some((t) => t.toLowerCase() === payload.tag.toLowerCase())) {
          return false;
        }
        if (payload.year || payload.month) {
          const ref = mode === 'journey_answered' && l.answeredAt ? l.answeredAt : l.createdAt;
          const dk = normalizeDateKey(ref);
          if (payload.year && dk.slice(0, 4) !== String(payload.year)) return false;
          if (payload.month && dk.slice(5, 7) !== String(payload.month).padStart(2, '0')) return false;
        }
        return true;
      });

      filtered.sort((a, b) => {
        if (mode === 'prayer_feed' && Boolean(a.isUrgent) !== Boolean(b.isUrgent)) {
          return b.isUrgent ? 1 : -1;
        }
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });

      const limit = Math.min(30, Math.max(5, Number(payload.limit || 15)));
      let sliced = filtered;
      if (payload.cursor) {
        const idx = filtered.findIndex((l) => l.letterId === payload.cursor);
        if (idx !== -1) sliced = filtered.slice(idx + 1);
      }
      const pageItems = sliced.slice(0, limit);
      return {
        ok: true,
        posts: hydratePosts(pageItems, db, me, usersMap, false),
        totalCount: filtered.length,
        hasMore: sliced.length > pageItems.length,
        nextCursor: pageItems.length ? pageItems[pageItems.length - 1].letterId : '',
      };
    }

    if (action === 'getPostDetail') {
      const target = db.letters.find((l) => l.letterId === payload.postId && !l.deletedAt);
      if (!target || !canReadPost(target, me)) {
        throw new Error('Bài đăng không tồn tại hoặc bạn không có quyền xem.');
      }
      const { usersMap } = buildMembersData(db, me);
      return { ok: true, post: hydratePosts([target], db, me, usersMap, true)[0] };
    }

    if (action === 'getComments') {
      const target = db.letters.find((l) => l.letterId === payload.postId && !l.deletedAt);
      if (!target || !canReadPost(target, me)) throw new Error('Không tìm thấy bài đăng hợp lệ.');
      const { usersMap } = buildMembersData(db, me);
      const offset = Math.max(0, Number(payload.offset || 0));
      const limit = Math.min(50, Math.max(5, Number(payload.limit || 20)));
      const list = db.comments
        .filter((c) => c.letterId === target.letterId && !c.deletedAt)
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const formatted = formatComments(list, target, me, usersMap);
      return {
        ok: true,
        comments: formatted.slice(offset, offset + limit),
        totalCount: formatted.length,
        hasMore: offset + limit < formatted.length,
      };
    }

    if (action === 'searchPosts') {
      const rawQ = String(payload.query || '').trim();
      const normQ = normalizeVietnameseSearch(rawQ);
      const tokens = normQ ? normQ.split(/\s+/).filter(Boolean) : [];
      const f = payload.filters || {};
      const { usersMap } = buildMembersData(db, me);
      const myPrayed = new Set(db.prayers.filter((p) => p.userId === me.userId).map((p) => p.letterId));
      const myBookmarks = new Set(db.bookmarks.filter((b) => b.userId === me.userId).map((b) => b.postId));

      const matched = [];
      for (const l of filterAccessiblePosts(db, me)) {
        const pt = getPostType(l);
        const st = getPostStatus(l, pt);
        const sc = getSubjectScope(l);
        const isAnon = isPostAnonymous(l);

        if (f.kind === 'prayer' && pt !== 'prayer') continue;
        if (f.kind === 'thanksgiving' && pt !== 'thanksgiving') continue;
        if (f.kind === 'answered' && !(pt === 'prayer' && st === 'answered')) continue;
        if (f.status && st !== f.status) continue;
        if (f.subjectScope && sc !== f.subjectScope) continue;
        if (f.anonymous === 'true' && !isAnon) continue;
        if (f.anonymous === 'false' && isAnon) continue;
        if (f.onlyMine && l.authorId !== me.userId) continue;
        if (f.onlyPrayed && !myPrayed.has(l.letterId)) continue;
        if (f.onlyBookmarked && !myBookmarks.has(l.letterId)) continue;
        if (f.onlyUrgent && !l.isUrgent) continue;

        // Public author filter MUST NEVER match anonymous posts
        if (f.authorUserId && (isAnon || l.authorId !== f.authorUserId)) continue;

        if (f.tag) {
          const normTag = normalizeVietnameseSearch(f.tag);
          if (!(l.tags || []).some((t) => normalizeVietnameseSearch(t).includes(normTag))) continue;
        }

        const dateField = f.dateField || 'createdAt';
        const refIso =
          dateField === 'answeredAt'
            ? l.answeredAt || ''
            : dateField === 'updatedAt'
            ? l.updatedAt || l.createdAt
            : l.createdAt;
        if (f.dateFrom || f.dateTo || f.year || f.month) {
          if (!refIso) continue;
          const dk = normalizeDateKey(refIso);
          if (f.dateFrom && dk < f.dateFrom) continue;
          if (f.dateTo && dk > f.dateTo) continue;
          if (f.year && dk.slice(0, 4) !== String(f.year)) continue;
          if (f.month && dk.slice(5, 7) !== String(f.month).padStart(2, '0')) continue;
        }

        const updText = db.prayerUpdates
          .filter((u) => u.postId === l.letterId)
          .map((u) => u.content)
          .join(' ');
        const pubAuthor =
          !isAnon && usersMap[l.authorId]
            ? usersMap[l.authorId].displayName || usersMap[l.authorId].fullName
            : '';

        const normTitle = normalizeVietnameseSearch(l.title);
        const normBody = normalizeVietnameseSearch(l.content);
        const normUpd = normalizeVietnameseSearch(updText);
        const normTags = normalizeVietnameseSearch((l.tags || []).join(' '));
        const normAuthor = !isAnon ? normalizeVietnameseSearch(pubAuthor) : '';
        const combined = `${normTitle} ${normBody} ${normUpd} ${normTags} ${normAuthor}`;

        let score = 0;
        let okMatch = true;
        for (const tk of tokens) {
          if (!combined.includes(tk)) {
            okMatch = false;
            break;
          }
          if (normTitle.includes(tk)) score += 5;
          if (normTags.includes(tk)) score += 3;
          if (normBody.includes(tk)) score += 2;
          if (normUpd.includes(tk)) score += 1;
          if (normAuthor && normAuthor.includes(tk)) score += 2;
        }
        if (!okMatch) continue;
        matched.push({ raw: l, score, snippet: String(l.content || '').slice(0, 170) });
      }

      const sort = payload.sort || 'newest';
      matched.sort((a, b) => {
        if (sort === 'relevance' && tokens.length && a.score !== b.score) return b.score - a.score;
        if (sort === 'oldest') return String(a.raw.createdAt).localeCompare(String(b.raw.createdAt));
        return String(b.raw.createdAt).localeCompare(String(a.raw.createdAt));
      });

      const offset = Math.max(0, Number(payload.offset || 0));
      const limit = Math.min(25, Math.max(5, Number(payload.limit || 15)));
      const page = matched.slice(offset, offset + limit);
      const results = hydratePosts(
        page.map((x) => x.raw),
        db,
        me,
        usersMap,
        false
      ).map((item, idx) => ({ ...item, searchSnippet: page[idx].snippet }));

      return {
        ok: true,
        results,
        totalCount: matched.length,
        hasMore: offset + limit < matched.length,
      };
    }

    if (action === 'getYearSummary') {
      const targetYear = String(payload.year || todayKey.slice(0, 4));
      const accessible = filterAccessiblePosts(db, me);
      const accessibleIds = new Set(accessible.map((l) => l.letterId));
      const yearsSet = new Set([todayKey.slice(0, 4)]);
      let personalPrayers = 0;
      let groupPrayers = 0;
      let answeredInYear = 0;
      let independentThanks = 0;
      let linkedThanks = 0;

      for (const l of accessible) {
        const pt = getPostType(l);
        const st = getPostStatus(l, pt);
        const sc = getSubjectScope(l);
        const cy = normalizeDateKey(l.createdAt).slice(0, 4);
        if (cy) yearsSet.add(cy);
        if (l.answeredAt) yearsSet.add(normalizeDateKey(l.answeredAt).slice(0, 4));

        if (pt === 'prayer' && cy === targetYear) {
          if (sc === 'personal') personalPrayers++;
          else groupPrayers++;
        }
        if (pt === 'prayer' && st === 'answered' && l.answeredAt) {
          if (normalizeDateKey(l.answeredAt).slice(0, 4) === targetYear) answeredInYear++;
        }
        if (pt === 'thanksgiving' && cy === targetYear) {
          if (l.linkedPrayerId) linkedThanks++;
          else independentThanks++;
        }
      }

      const prayerParticipations = db.prayers.filter(
        (p) => accessibleIds.has(p.letterId) && normalizeDateKey(p.createdAt).slice(0, 4) === targetYear
      ).length;
      const thanksParticipations = db.thanksParticipation.filter(
        (t) => accessibleIds.has(t.postId) && normalizeDateKey(t.createdAt).slice(0, 4) === targetYear
      ).length;
      const companionDays = new Set(
        db.checkIns
          .map((ci) => normalizeDateKey(ci.dateKey))
          .filter((dk) => dk.slice(0, 4) === targetYear)
      ).size;

      const yrRow = db.yearSummaries.find((y) => String(y.year) === targetYear);
      const canSee = yrRow && (yrRow.publishStatus === 'published' || me.role === 'admin');

      return {
        ok: true,
        year: targetYear,
        availableYears: [...yearsSet].filter(Boolean).sort().reverse(),
        stats: {
          personalPrayers,
          groupPrayers,
          totalPrayersSubmitted: personalPrayers + groupPrayers,
          answeredInYear,
          independentThanks,
          linkedThanks,
          totalThanksgivings: independentThanks + linkedThanks,
          prayerParticipations,
          thanksParticipations,
          companionDays,
        },
        adminReflection: canSee ? { ...yrRow } : null,
      };
    }

    if (action === 'getDevotions') {
      const scope = payload.scope || 'history';
      if (scope === 'today') return { ok: true, devotion: getTodayDevotion(db, todayKey) };
      const isAdminAll = me.role === 'admin' && scope === 'admin_all';
      const visible = db.devotions
        .filter((d) => isAdminAll || (d.publishStatus === 'published' && normalizeDateKey(d.dateKey) <= todayKey))
        .sort((a, b) => normalizeDateKey(b.dateKey).localeCompare(normalizeDateKey(a.dateKey)));
      return { ok: true, devotions: visible };
    }

    if (action === 'getNotifications') {
      return { ok: true, ...buildNotifications(db, me, Number(payload.limit || 30)) };
    }

    if (action === 'adminGetFollowUpPosts') {
      requireAdmin(me);
      const staleDays = Math.max(1, Number(payload.staleDays || 30));
      const limit = Math.min(50, Math.max(1, Number(payload.limit || 30)));
      const cutoff = Date.now() - staleDays * 86400000;
      const { usersMap } = buildMembersData(db, me);
      const latestUpd = {};
      for (const u of db.prayerUpdates) {
        const ms = new Date(u.createdAt).getTime();
        if (!latestUpd[u.postId] || ms > latestUpd[u.postId]) latestUpd[u.postId] = ms;
      }
      const staleWithTouch = [];
      for (const l of filterAccessiblePosts(db, me)) {
        if (getPostType(l) !== 'prayer') continue;
        const st = getPostStatus(l, 'prayer');
        if (st !== 'praying' && st !== 'waiting') continue;
        const lastTouch = Math.max(new Date(l.createdAt).getTime() || 0, latestUpd[l.letterId] || 0);
        if (lastTouch <= cutoff) staleWithTouch.push({ row: l, touch: lastTouch });
      }
      staleWithTouch.sort((a, b) => a.touch - b.touch);
      const totalCount = staleWithTouch.length;
      const sliced = staleWithTouch.slice(0, limit).map((item) => item.row);
      return {
        ok: true,
        posts: hydratePosts(sliced, db, me, usersMap, false),
        totalCount,
        hasMore: totalCount > sliced.length,
      };
    }

    if (action === 'adminExportReport') {
      requireAdmin(me);
      const year = String(payload.year || todayKey.slice(0, 4));
      const { usersMap } = buildMembersData(db, me);
      const list = filterAccessiblePosts(db, me).filter(
        (l) => normalizeDateKey(l.createdAt).slice(0, 4) === year
      );
      const lines = ['ID,Loai,PhamVi,AnDanh,TacGiaCongKhai,TrangThai,TieuDe,NgayGui,NgayNhamLoi'];
      for (const l of list) {
        const isAnon = isPostAnonymous(l);
        const pub = isAnon
          ? 'Thành viên ẩn danh'
          : usersMap[l.authorId]?.displayName || usersMap[l.authorId]?.fullName || 'Thành viên';
        lines.push(
          [
            l.letterId,
            getPostType(l),
            getSubjectScope(l),
            isAnon ? 'true' : 'false',
            pub,
            getPostStatus(l),
            l.title || '',
            normalizeDateKey(l.createdAt),
            l.answeredAt ? normalizeDateKey(l.answeredAt) : '',
          ]
            .map(escapeCsvCellSafe)
            .join(',')
        );
      }
      return { ok: true, fileName: `pray_team_report_${year}.csv`, csvContent: lines.join('\r\n'), rowCount: list.length };
    }

    // Mutations (Idempotent)
    return withIdempotency(db, me, action, payload, customStorage, () => {
      switch (action) {
        case 'completeOnboarding':
        case 'updateProfile': {
          const check = validateNickname(payload.displayName);
          if (!check.valid) throw new Error(check.error);
          me.displayName = check.value;
          me.needsNicknameSetup = false;
          if (payload.avatarColor) me.avatarColor = String(payload.avatarColor);
          bumpRev(db, ['members', 'posts', 'comments']);
          return { user: sanitizeSelfUser(me), revisions: { ...db.revisions } };
        }

        case 'changePassword': {
          if (me.password !== String(payload.currentPassword || '')) {
            throw new Error('Mật khẩu hiện tại không đúng.');
          }
          const np = String(payload.newPassword || '');
          if (np.length < 6) throw new Error('Mật khẩu mới cần tối thiểu 6 ký tự.');
          const nowIso = new Date().toISOString();
          for (const s of db.sessions) {
            if (s.userId === me.userId) s.revokedAt = nowIso;
          }
          const newToken = uid('tok');
          db.sessions.push({
            token: newToken,
            userId: me.userId,
            expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
            createdAt: nowIso,
            revokedAt: '',
          });
          me.password = np;
          me.isDefaultPassword = np === '123456';
          return { user: sanitizeSelfUser(me), newToken };
        }

        case 'savePost':
        case 'saveLetter': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const postType = payload.postType === 'thanksgiving' ? 'thanksgiving' : 'prayer';
          const scope =
            payload.subjectScope === 'personal' || payload.scope === 'personal' ? 'personal' : 'group';
          const anonymous =
            payload.anonymous !== undefined ? Boolean(payload.anonymous) : scope === 'personal';
          const isDraft = Boolean(payload.isDraft);
          const content = String(payload.content || payload.body || '').trim();
          if (!content) throw new Error('Nội dung chia sẻ không được để trống.');
          const title = String(payload.title || '').trim().slice(0, 160);
          const tags = Array.isArray(payload.tags) ? payload.tags.slice(0, 5) : [];
          const isUrgent = postType === 'prayer' ? Boolean(payload.isUrgent) : false;
          const now = new Date().toISOString();

          let targetId = postId;
          if (postId) {
            const ex = db.letters.find((l) => l.letterId === postId && !l.deletedAt);
            if (!ex) throw new Error('Không tìm thấy bài viết.');
            if (ex.authorId !== me.userId && me.role !== 'admin') throw new Error('Không có quyền sửa.');
            const wasDraft = isDraftPost(ex);
            ex.scope = scope;
            ex.postType = ex.postType || postType;
            ex.anonymous = anonymous;
            ex.visibility = isDraft ? 'draft' : 'team';
            ex.isDraft = isDraft;
            ex.title = title;
            ex.content = content;
            ex.tags = tags;
            ex.isUrgent = isUrgent;
            ex.status = isDraft
              ? getPostStatus(ex)
              : ['waiting', 'answered', 'closed'].includes(ex.status)
              ? ex.status
              : ex.postType === 'thanksgiving'
              ? 'published'
              : 'praying';
            ex.updatedAt = now;
            ex.revision = Number(ex.revision || 1) + 1;
            if (wasDraft && !isDraft) {
              emitPubNotif(db, me, ex.letterId, ex.postType, scope, anonymous, title, isUrgent);
            }
          } else {
            targetId = uid('ltr');
            db.letters.push({
              letterId: targetId,
              authorId: me.userId,
              scope,
              postType,
              anonymous,
              visibility: isDraft ? 'draft' : 'team',
              title,
              content,
              tags,
              isUrgent,
              status: postType === 'thanksgiving' ? 'published' : 'praying',
              isDraft,
              createdAt: now,
              updatedAt: now,
              answeredAt: '',
              closedAt: '',
              linkedPrayerId: '',
              linkedMilestoneId: '',
              revision: 1,
              deletedAt: '',
            });
            if (!isDraft) {
              emitPubNotif(db, me, targetId, postType, scope, anonymous, title, isUrgent);
            }
          }

          bumpRev(db, ['posts', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          const item = db.letters.find((l) => l.letterId === targetId);
          return {
            post: hydratePosts([item], db, me, usersMap, true)[0],
            revisions: { ...db.revisions },
          };
        }

        case 'deletePost':
        case 'deleteMyLetter':
        case 'adminDeleteLetter':
        case 'adminDeletePost': {
          if (action.startsWith('admin')) requireAdmin(me);
          const postId = String(payload.postId || payload.letterId || '').trim();
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt);
          if (!post) throw new Error('Không tìm thấy bài viết.');
          if (!action.startsWith('admin') && post.authorId !== me.userId) {
            throw new Error('Bạn chỉ có thể xóa bài viết của chính mình.');
          }
          post.deletedAt = new Date().toISOString();
          post.visibility = 'deleted';
          post.revision = Number(post.revision || 1) + 1;
          db.bookmarks = db.bookmarks.filter((b) => b.postId !== postId);
          db.notifications = db.notifications.filter((n) => n.refLetterId !== postId);
          bumpRev(db, ['posts', 'bookmarks', 'notifications']);
          return { deletedPostId: postId, revisions: { ...db.revisions } };
        }

        case 'addPrayerUpdate': {
          const post = db.letters.find((l) => l.letterId === payload.postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy nan đề.');
          if (post.authorId !== me.userId) throw new Error('Chỉ tác giả mới có thể thêm cập nhật.');
          const content = String(payload.content || '').trim();
          if (!content) throw new Error('Vui lòng nhập nội dung cập nhật.');
          const now = new Date().toISOString();
          const updateId = uid('upd');
          db.prayerUpdates.push({
            updateId,
            postId: post.letterId,
            authorId: me.userId,
            eventType: 'progress',
            content,
            milestoneAt: now,
            createdAt: now,
            revision: 1,
          });
          post.updatedAt = now;
          post.revision = Number(post.revision || 1) + 1;
          bumpRev(db, ['posts', 'updates']);
          const { usersMap } = buildMembersData(db, me);
          return {
            post: hydratePosts([post], db, me, usersMap, true)[0],
            createdUpdateId: updateId,
            revisions: { ...db.revisions },
          };
        }

        case 'changePrayerStatus':
        case 'markLetterAnswered': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy nan đề.');
          if (getPostType(post) !== 'prayer') throw new Error('Chỉ nan đề mới có vòng đời trạng thái.');
          if (post.authorId !== me.userId) {
            throw new Error('Chỉ chính tác giả mới có quyền thay đổi trạng thái nan đề này.');
          }
          const curSt = getPostStatus(post, 'prayer');
          const nextSt =
            action === 'markLetterAnswered'
              ? curSt === 'answered'
                ? 'praying'
                : 'answered'
              : String(payload.status || '');
          if (!['praying', 'waiting', 'answered', 'closed'].includes(nextSt)) {
            throw new Error('Trạng thái nan đề không hợp lệ.');
          }
          const now = new Date().toISOString();
          let milestoneAt = now;
          if (nextSt === 'answered' && payload.answeredAt) {
            const d = new Date(payload.answeredAt);
            if (Number.isNaN(d.getTime()) || normalizeDateKey(d) > todayKey) {
              throw new Error('Ngày được nhậm lời không hợp lệ.');
            }
            milestoneAt = d.toISOString();
          }
          const eventType =
            nextSt === 'answered'
              ? 'answered'
              : nextSt === 'closed'
              ? 'closed'
              : ['answered', 'closed'].includes(curSt)
              ? 'reopened'
              : 'progress';
          const milestoneId = uid('upd');
          db.prayerUpdates.push({
            updateId: milestoneId,
            postId,
            authorId: me.userId,
            eventType,
            content:
              String(payload.note || '').trim() ||
              (eventType === 'answered'
                ? 'Chúa đã nhậm lời cầu nguyện!'
                : eventType === 'reopened'
                ? 'Mở lại nan đề để tiếp tục hiệp ý cầu nguyện.'
                : eventType === 'closed'
                ? 'Khép lại nan đề.'
                : 'Cập nhật trạng thái chờ đợi.'),
            milestoneAt,
            createdAt: now,
            revision: 1,
          });
          post.status = nextSt;
          post.updatedAt = now;
          post.revision = Number(post.revision || 1) + 1;
          if (nextSt === 'answered') post.answeredAt = milestoneAt;
          if (nextSt === 'closed') post.closedAt = now;

          let linkedThanksgivingId = '';
          if (nextSt === 'answered' && payload.publishThanksgiving?.content?.trim()) {
            const ptData = payload.publishThanksgiving;
            const dup = db.letters.some((l) => !l.deletedAt && l.linkedMilestoneId === milestoneId);
            if (!dup) {
              linkedThanksgivingId = uid('ltr');
              db.letters.push({
                letterId: linkedThanksgivingId,
                authorId: me.userId,
                scope: ptData.subjectScope || getSubjectScope(post),
                postType: 'thanksgiving',
                anonymous:
                  ptData.anonymous !== undefined ? Boolean(ptData.anonymous) : isPostAnonymous(post),
                visibility: 'team',
                title: String(ptData.title || `Cảm tạ Chúa: ${post.title || 'Lời cầu nguyện được nhậm'}`).trim(),
                content: String(ptData.content).trim(),
                tags: [...(post.tags || [])],
                isUrgent: false,
                status: 'published',
                isDraft: false,
                createdAt: now,
                updatedAt: now,
                answeredAt: '',
                closedAt: '',
                linkedPrayerId: postId,
                linkedMilestoneId: milestoneId,
                revision: 1,
                deletedAt: '',
              });
            }
          }

          if (nextSt === 'answered') {
            const who = isPostAnonymous(post)
              ? 'Một thành viên ẩn danh 🕊️'
              : me.displayName || me.fullName;
            const recSet = new Set([
              ...db.prayers.filter((p) => p.letterId === postId && p.userId !== me.userId).map((p) => p.userId),
              ...db.bookmarks.filter((b) => b.postId === postId && b.userId !== me.userId).map((b) => b.userId),
            ]);
            if (recSet.size > 0) {
              for (const rid of recSet) {
                addNotification(db, {
                  recipientId: rid,
                  actorId: me.userId,
                  category: 'personal',
                  type: 'prayer_answered',
                  title: '✨ Tin vui Tạ Ơn — Nan đề bạn theo dõi đã được nhậm lời!',
                  body: `${who} vừa chia sẻ nan đề đã được Chúa nhậm lời.`,
                  refLetterId: postId,
                  entityType: 'prayer',
                  eventId: `ans_${milestoneId}`,
                });
              }
            } else {
              addNotification(db, {
                recipientId: 'ALL',
                actorId: me.userId,
                category: 'group',
                type: 'prayer_answered',
                title: '✨ Tin vui Tạ Ơn — Chúa đã nhậm lời!',
                body: `${who} vừa cập nhật nan đề đã được giải đáp.`,
                refLetterId: postId,
                entityType: 'prayer',
                eventId: `ans_${milestoneId}`,
              });
            }
          }

          bumpRev(db, ['posts', 'updates', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          const linkedThanksRow = linkedThanksgivingId
            ? db.letters.find((l) => l.letterId === linkedThanksgivingId)
            : null;
          return {
            post: hydratePosts([post], db, me, usersMap, true)[0],
            linkedThanksgivingId,
            linkedThanksgivingPost: linkedThanksRow
              ? hydratePosts([linkedThanksRow], db, me, usersMap, true)[0]
              : null,
            revisions: { ...db.revisions },
          };
        }

        case 'togglePrayer': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy nan đề.');
          const idx = db.prayers.findIndex((p) => p.letterId === postId && p.userId === me.userId);
          const want = payload.desiredState !== undefined ? Boolean(payload.desiredState) : idx === -1;
          if (want && idx === -1) {
            db.prayers.push({ id: uid('pry'), letterId: postId, userId: me.userId, createdAt: new Date().toISOString() });
            if (post.authorId !== me.userId) {
              addNotification(db, {
                recipientId: post.authorId,
                actorId: me.userId,
                category: 'personal',
                type: 'prayed_for_you',
                title: '🙏 Có người vừa hiệp ý cầu nguyện cùng bạn',
                body: `${me.displayName || me.fullName} đã bấm hiệp ý cầu nguyện cho nan đề của bạn.`,
                refLetterId: postId,
                entityType: 'prayer',
                eventId: `pry_${postId}_${me.userId}`,
              });
            }
          } else if (!want && idx !== -1) {
            db.prayers.splice(idx, 1);
          }
          bumpRev(db, ['prayers', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          return { post: hydratePosts([post], db, me, usersMap, true)[0], revisions: { ...db.revisions } };
        }

        case 'toggleThanksgivingParticipation': {
          const postId = String(payload.postId || '').trim();
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy bài viết.');
          const idx = db.thanksParticipation.findIndex((t) => t.postId === postId && t.userId === me.userId);
          const want = payload.desiredState !== undefined ? Boolean(payload.desiredState) : idx === -1;
          if (want && idx === -1) {
            db.thanksParticipation.push({ id: uid('thx'), postId, userId: me.userId, createdAt: new Date().toISOString() });
            if (post.authorId !== me.userId) {
              addNotification(db, {
                recipientId: post.authorId,
                actorId: me.userId,
                category: 'personal',
                type: 'thanksgiving_joined',
                title: '🙌 Có người cùng cảm tạ Chúa với bạn',
                body: `${me.displayName || me.fullName} đã bấm "Cùng cảm tạ" trên bài chia sẻ của bạn.`,
                refLetterId: postId,
                entityType: getPostType(post),
                eventId: `thx_${postId}_${me.userId}`,
              });
            }
          } else if (!want && idx !== -1) {
            db.thanksParticipation.splice(idx, 1);
          }
          bumpRev(db, ['thanksgiving', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          return { post: hydratePosts([post], db, me, usersMap, true)[0], revisions: { ...db.revisions } };
        }

        case 'setReaction':
        case 'toggleReaction': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const rawIcon = String(payload.icon || '').trim();
          const mapped = LEGACY_REACTION_MAP[rawIcon] || rawIcon;
          if (mapped && !REACTION_ICONS.includes(mapped)) throw new Error('Biểu tượng cảm xúc không hợp lệ.');
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy bài viết.');
          const idx = db.reactions.findIndex((r) => r.postId === postId && r.userId === me.userId);
          const targetIcon =
            action === 'toggleReaction' && idx !== -1 && db.reactions[idx].icon === mapped ? '' : mapped;

          if (!targetIcon) {
            if (idx !== -1) db.reactions.splice(idx, 1);
          } else if (idx !== -1) {
            db.reactions[idx].icon = targetIcon;
            db.reactions[idx].updatedAt = new Date().toISOString();
          } else {
            db.reactions.push({ id: uid('rct'), postId, userId: me.userId, icon: targetIcon, updatedAt: new Date().toISOString() });
            if (post.authorId !== me.userId) {
              addNotification(db, {
                recipientId: post.authorId,
                actorId: me.userId,
                category: 'personal',
                type: 'post_reaction',
                title: `${targetIcon} Cảm xúc khích lệ mới`,
                body: `${me.displayName || me.fullName} đã bày tỏ cảm xúc ${targetIcon} với bài viết của bạn.`,
                refLetterId: postId,
                entityType: getPostType(post),
                eventId: `rct_${postId}_${me.userId}`,
              });
            }
          }
          bumpRev(db, ['reactions', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          return { post: hydratePosts([post], db, me, usersMap, true)[0], revisions: { ...db.revisions } };
        }

        case 'addComment': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const content = String(payload.content || '').trim();
          if (!content) throw new Error('Vui lòng nhập nội dung bình luận.');
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy bài viết.');
          let parentCommentId = String(payload.parentCommentId || '').trim();
          let parentComment = null;
          if (parentCommentId) {
            parentComment = db.comments.find((c) => c.id === parentCommentId && !c.deletedAt && c.letterId === postId);
            if (!parentComment) throw new Error('Bình luận được trả lời không tồn tại.');
            if (parentComment.parentCommentId) {
              parentCommentId = parentComment.parentCommentId;
              parentComment = db.comments.find((c) => c.id === parentCommentId);
            }
          }
          const useAnon = isPostAnonymous(post) && post.authorId === me.userId && Boolean(payload.asAnonymousAuthor);
          const commentId = uid('cmt');
          const now = new Date().toISOString();
          db.comments.push({
            id: commentId,
            letterId: postId,
            authorId: me.userId,
            content,
            asAnonymousAuthor: useAnon,
            parentCommentId,
            createdAt: now,
            updatedAt: now,
            deletedAt: '',
          });
          const actorDisplay = useAnon ? 'Tác giả ẩn danh 🕊️' : me.displayName || me.fullName;
          const notified = new Set();
          if (post.authorId !== me.userId) {
            notified.add(post.authorId);
            addNotification(db, {
              recipientId: post.authorId,
              actorId: me.userId,
              category: 'personal',
              type: 'letter_comment',
              title: '💬 Bình luận mới trên bài viết của bạn',
              body: `${actorDisplay}: "${content.slice(0, 120)}"`,
              refLetterId: postId,
              entityType: getPostType(post),
              eventId: `cmt_${commentId}`,
            });
          }
          if (parentComment && parentComment.authorId !== me.userId && !notified.has(parentComment.authorId)) {
            addNotification(db, {
              recipientId: parentComment.authorId,
              actorId: me.userId,
              category: 'personal',
              type: 'comment_reply',
              title: '↩️ Có phản hồi mới cho bình luận của bạn',
              body: `${actorDisplay}: "${content.slice(0, 120)}"`,
              refLetterId: postId,
              entityType: getPostType(post),
              eventId: `cmt_${commentId}`,
            });
          }
          bumpRev(db, ['comments', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          return {
            post: hydratePosts([post], db, me, usersMap, true)[0],
            createdCommentId: commentId,
            resolvedParentCommentId: parentCommentId,
            revisions: { ...db.revisions },
          };
        }

        case 'editComment': {
          const cmt = db.comments.find((c) => c.id === payload.commentId && !c.deletedAt);
          if (!cmt) throw new Error('Không tìm thấy bình luận.');
          if (cmt.authorId !== me.userId) throw new Error('Chỉ có thể sửa bình luận của bạn.');
          const content = String(payload.content || '').trim();
          if (!content) throw new Error('Nội dung không được trống.');
          cmt.content = content;
          cmt.updatedAt = new Date().toISOString();
          bumpRev(db, ['comments']);
          const post = db.letters.find((l) => l.letterId === cmt.letterId);
          const { usersMap } = buildMembersData(db, me);
          return { post: hydratePosts([post], db, me, usersMap, true)[0], revisions: { ...db.revisions } };
        }

        case 'deleteComment': {
          const cmt = db.comments.find((c) => c.id === payload.commentId && !c.deletedAt);
          if (!cmt) throw new Error('Không tìm thấy bình luận.');
          if (cmt.authorId !== me.userId && me.role !== 'admin') throw new Error('Không có quyền xóa.');
          cmt.deletedAt = new Date().toISOString();
          cmt.content = '';
          bumpRev(db, ['comments']);
          const post = db.letters.find((l) => l.letterId === cmt.letterId);
          const { usersMap } = buildMembersData(db, me);
          return { post: hydratePosts([post], db, me, usersMap, true)[0], revisions: { ...db.revisions } };
        }

        case 'sendEncouragement': {
          const postId = String(payload.postId || payload.letterId || '').trim();
          const message = String(payload.message || '').trim();
          if (!message) throw new Error('Vui lòng nhập lời nhắn khích lệ.');
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy bài viết.');
          const hideSenderName = Boolean(payload.hideSenderName);
          const encId = uid('enc');
          db.encouragements.push({
            id: encId,
            letterId: postId,
            senderId: me.userId,
            type: 'private_msg',
            icon: '💌',
            message,
            hideSenderName,
            createdAt: new Date().toISOString(),
          });
          if (post.authorId !== me.userId) {
            const label = hideSenderName ? 'Một thành viên ẩn danh 🕊️' : me.displayName || me.fullName;
            addNotification(db, {
              recipientId: post.authorId,
              actorId: me.userId,
              category: 'personal',
              type: 'private_encouragement',
              title: `💌 ${label} gửi lời khích lệ riêng`,
              body: `"${message.slice(0, 140)}"`,
              refLetterId: postId,
              entityType: getPostType(post),
              eventId: `enc_${encId}`,
            });
          }
          bumpRev(db, ['encouragements', 'notifications']);
          const { usersMap } = buildMembersData(db, me);
          return {
            post: hydratePosts([post], db, me, usersMap, true)[0],
            createdEncouragementId: encId,
            revisions: { ...db.revisions },
          };
        }

        case 'toggleBookmark': {
          const postId = String(payload.postId || '').trim();
          const post = db.letters.find((l) => l.letterId === postId && !l.deletedAt && !isDraftPost(l));
          if (!post) throw new Error('Không tìm thấy bài viết.');
          const idx = db.bookmarks.findIndex((b) => b.userId === me.userId && b.postId === postId);
          const want = payload.desiredState !== undefined ? Boolean(payload.desiredState) : idx === -1;
          if (want && idx === -1) {
            db.bookmarks.push({ id: uid('bmk'), userId: me.userId, postId, createdAt: new Date().toISOString() });
          } else if (!want && idx !== -1) {
            db.bookmarks.splice(idx, 1);
          }
          bumpRev(db, ['bookmarks']);
          return { postId, isBookmarked: want, revisions: { ...db.revisions } };
        }

        case 'manualCheckIn': {
          const mood = String(payload.mood || '🌸 Bình an').trim();
          const note = String(payload.note || '').trim().slice(0, 120);
          const now = new Date().toISOString();
          const existing = db.checkIns.find((c) => c.userId === me.userId && c.dateKey === todayKey);
          let isFirst = false;
          me.lastSeenAt = now;
          if (existing) {
            existing.mood = mood;
            existing.note = note;
            existing.checkedInAt = now;
          } else {
            isFirst = true;
            db.checkIns.push({ id: uid('chk'), userId: me.userId, dateKey: todayKey, mood, note, checkedInAt: now });
            addNotification(db, {
              recipientId: 'ALL',
              actorId: me.userId,
              category: 'group',
              type: 'member_checkin',
              title: `✋ ${me.displayName || me.fullName} vừa điểm danh hôm nay`,
              body: `Tâm trạng: ${mood}${note ? ` — "${note}"` : ''}`,
              entityType: 'checkin',
              eventId: `chk_${me.userId}_${todayKey}`,
            });
          }
          bumpRev(db, isFirst ? ['checkIns', 'notifications', 'members'] : ['checkIns', 'members']);
          return { checkedIn: true, updated: !isFirst, dateKey: todayKey, checkIns: [...db.checkIns], revisions: { ...db.revisions } };
        }

        case 'markNotificationsRead': {
          const cat = String(payload.category || 'all');
          const notifId = String(payload.notifId || '');
          let updated = 0;
          for (const n of db.notifications) {
            if (n.actorId && n.actorId === me.userId) continue;
            if (notifId && n.notifId !== notifId) continue;
            const isTarget =
              (n.category === 'personal' && n.recipientId === me.userId) ||
              (n.category === 'group' && n.recipientId === 'ALL');
            if (!isTarget) continue;
            if (cat !== 'all' && n.category !== cat) continue;
            n.readBy = n.readBy || [];
            if (!n.readBy.includes(me.userId)) {
              n.readBy.push(me.userId);
              updated++;
            }
          }
          const nd = buildNotifications(db, me, 30);
          return { updated, notifications: nd.items, unreadCounts: nd.unreadCounts };
        }

        case 'getPushSettings':
          return buildLocalPushSettingsResponse(db, me, payload);

        case 'registerPushDevice': {
          const nowIso = new Date().toISOString();
          const deviceId = String(payload.deviceId || 'local_dev_' + Date.now()).trim();
          const fcmToken = String(payload.fcmToken || 'local_demo_token_' + me.userId).trim();
          db.pushDevices = db.pushDevices || [];
          for (const d of db.pushDevices) {
            if (
              d.isActive &&
              ((d.fcmToken === fcmToken && (d.userId !== me.userId || d.deviceId !== deviceId)) ||
                (d.deviceId === deviceId && d.userId !== me.userId))
            ) {
              d.isActive = false;
              d.lastError = 'ACCOUNT_SWITCH_REVOKED';
              d.updatedAt = nowIso;
            }
          }
          let existing = db.pushDevices.find((d) => d.deviceId === deviceId && d.userId === me.userId);
          if (!existing) {
            existing = { deviceId, userId: me.userId, createdAt: nowIso };
            db.pushDevices.push(existing);
          }
          Object.assign(existing, {
            fcmToken,
            platform: String(payload.platform || 'web'),
            browser: String(payload.browser || 'Browser'),
            userAgentShort: String(payload.userAgentShort || ''),
            isPwa: Boolean(payload.isPwa),
            isActive: true,
            permissionState: String(payload.permissionState || 'granted'),
            lastActiveAt: nowIso,
            updatedAt: nowIso,
          });
          db.pushPreferences = db.pushPreferences || {};
          if (!db.pushPreferences[me.userId]) {
            db.pushPreferences[me.userId] = buildDefaultLocalPushPrefs(me.userId);
          } else if (payload.enableMaster === true) {
            db.pushPreferences[me.userId].pushEnabled = true;
          }
          return buildLocalPushSettingsResponse(db, me, { deviceId });
        }

        case 'unregisterPushDevice': {
          db.pushDevices = db.pushDevices || [];
          const deviceId = String(payload.deviceId || '').trim();
          const fcmToken = String(payload.fcmToken || '').trim();
          if (deviceId) {
            const target = db.pushDevices.find((d) => d.deviceId === deviceId);
            if (target && target.userId !== me.userId) {
              throw new Error('FORBIDDEN: Không có quyền thu hồi thiết bị của người khác.');
            }
          }
          for (const d of db.pushDevices) {
            if (d.userId !== me.userId || !d.isActive) continue;
            if ((!deviceId && !fcmToken) || d.deviceId === deviceId || (fcmToken && d.fcmToken === fcmToken)) {
              d.isActive = false;
              d.updatedAt = new Date().toISOString();
            }
          }
          return buildLocalPushSettingsResponse(db, me, { deviceId });
        }

        case 'savePushPreferences': {
          db.pushPreferences = db.pushPreferences || {};
          const cur = {
            ...buildDefaultLocalPushPrefs(me.userId),
            ...(db.pushPreferences[me.userId] || {}),
          };
          const next = {
            ...cur,
            ...payload,
            userId: me.userId,
            updatedAt: new Date().toISOString(),
          };
          db.pushPreferences[me.userId] = next;
          return { preferences: next };
        }

        case 'sendTestPush': {
          db.pushDevices = db.pushDevices || [];
          const targetDeviceId = String(payload.deviceId || '').trim();
          const active = db.pushDevices.filter(
            (d) =>
              d.userId === me.userId &&
              d.isActive &&
              (!targetDeviceId || d.deviceId === targetDeviceId)
          );
          if (active.length === 0) {
            throw new Error('Chưa có thiết bị bật thông báo trên tài khoản này.');
          }
          return {
            queued: true,
            queuedCount: active.length,
            pushQueued: true,
            eventId: 'test_' + Date.now(),
            localSimulated: true,
          };
        }

        case 'processPushOutbox':
          return { processed: 0, sent: 0, retrying: 0, permanentFailed: 0, localSimulated: true };

        case 'adminSaveDevotion': {
          requireAdmin(me);
          const dk = normalizeDateKey(payload.dateKey);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) throw new Error('Ngày hiển thị không hợp lệ.');
          const title = String(payload.title || '').trim();
          const verseRef = String(payload.verseRef || '').trim();
          const verseText = String(payload.verseText || '').trim();
          if (!title || !verseRef || !verseText) {
            throw new Error('Vui lòng nhập đủ Chủ đề, Địa chỉ câu và Nguyên văn VIE1925.');
          }
          const dup = db.devotions.find(
            (d) => normalizeDateKey(d.dateKey) === dk && (!payload.devotionId || d.devotionId !== payload.devotionId)
          );
          if (dup) throw new Error(`Đã có Lời Chúa cho ngày ${dk}.`);
          const now = new Date().toISOString();
          const status = payload.publishStatus === 'published' ? 'published' : 'draft';
          let devId = payload.devotionId;
          let wasPub = false;
          if (devId) {
            const cur = db.devotions.find((d) => d.devotionId === devId);
            if (!cur) throw new Error('Không tìm thấy Lời Chúa.');
            wasPub = cur.publishStatus === 'published';
            Object.assign(cur, {
              dateKey: dk,
              title,
              verseRef,
              verseText,
              blessing: String(payload.blessing || '').trim(),
              sourceNote: String(payload.sourceNote || '').trim(),
              publishStatus: status,
              updatedAt: now,
            });
          } else {
            devId = uid('dev');
            db.devotions.push({
              devotionId: devId,
              dateKey: dk,
              title,
              verseRef,
              verseText,
              translation: 'VIE1925',
              blessing: String(payload.blessing || '').trim(),
              sourceNote: String(payload.sourceNote || '').trim(),
              publishStatus: status,
              authorId: me.userId,
              createdAt: now,
              updatedAt: now,
            });
          }
          if (!wasPub && status === 'published' && dk === todayKey) {
            addNotification(db, {
              recipientId: 'ALL',
              actorId: me.userId,
              category: 'group',
              type: 'daily_devotion',
              title: `📖 Lời Chúa hôm nay (${verseRef})`,
              body: title,
              entityType: 'devotion',
              eventId: `dev_pub_${dk}`,
            });
          }
          bumpRev(db, ['devotions', 'notifications']);
          return { devotionId: devId, todayDevotion: getTodayDevotion(db, todayKey), revisions: { ...db.revisions } };
        }

        case 'adminDeleteDevotion': {
          requireAdmin(me);
          db.devotions = db.devotions.filter((d) => d.devotionId !== payload.devotionId);
          bumpRev(db, ['devotions']);
          return { deleted: true, revisions: { ...db.revisions } };
        }

        case 'adminSaveYearSummary': {
          requireAdmin(me);
          const yr = String(payload.year || todayKey.slice(0, 4));
          const cur = db.yearSummaries.find((y) => String(y.year) === yr);
          const now = new Date().toISOString();
          if (cur) {
            cur.closingReflection = String(payload.closingReflection || '').trim();
            cur.nextYearDirection = String(payload.nextYearDirection || '').trim();
            cur.publishStatus = payload.publishStatus === 'published' ? 'published' : 'draft';
            cur.updatedAt = now;
          } else {
            db.yearSummaries.push({
              year: yr,
              closingReflection: String(payload.closingReflection || '').trim(),
              nextYearDirection: String(payload.nextYearDirection || '').trim(),
              publishStatus: payload.publishStatus === 'published' ? 'published' : 'draft',
              updatedBy: me.userId,
              updatedAt: now,
            });
          }
          return { saved: true, year: yr };
        }

        case 'adminCreateUser': {
          requireAdmin(me);
          const fullName = String(payload.fullName || '').trim();
          const username = String(payload.username || '').trim().toLowerCase();
          const rawPwd = payload.password !== undefined ? String(payload.password) : '123456';
          const password = rawPwd === '' ? '123456' : rawPwd;
          if (!fullName) throw new Error('Vui lòng nhập họ tên.');
          if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error('Username không hợp lệ.');
          if (password.length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự.');
          const maxMembers = Number(db.settings.maxMembers || 10);
          const activeMembers = db.users.filter((u) => u.role === 'member' && u.isActive);
          if (activeMembers.length >= maxMembers) throw new Error(`Đã đạt giới hạn tối đa ${maxMembers} thành viên Core Team.`);
          if (db.users.some((u) => u.username.toLowerCase() === username)) {
            let suffix = 2;
            while (db.users.some((u) => u.username.toLowerCase() === `${username.slice(0, 32 - String(suffix).length)}${suffix}`)) {
              suffix += 1;
            }
            const alt = `${username.slice(0, 32 - String(suffix).length)}${suffix}`;
            throw new Error(`Tên đăng nhập "${username}" đã tồn tại. Gợi ý thử: ${alt}`);
          }
          const colors = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#8E7AB5'];
          const userId = uid('usr');
          db.users.push({
            userId,
            username,
            fullName,
            password,
            displayName: '',
            needsNicknameSetup: true,
            isDefaultPassword: password === '123456',
            role: 'member',
            avatarColor: colors[activeMembers.length % colors.length],
            createdAt: new Date().toISOString(),
            lastSeenAt: '',
            isActive: true,
          });
          bumpRev(db, ['members']);
          return { createdUserId: userId, revisions: { ...db.revisions } };
        }

        case 'adminUpdateUser': {
          requireAdmin(me);
          const target = db.users.find((u) => u.userId === payload.userId);
          if (!target) throw new Error('Không tìm thấy tài khoản.');
          let mustRevoke = false;
          if (payload.fullName !== undefined) {
            const fn = String(payload.fullName).trim();
            if (!fn) throw new Error('Họ tên không được để trống.');
            target.fullName = fn;
          }
          if (payload.username !== undefined) {
            const nextU = String(payload.username).trim().toLowerCase();
            if (!/^[a-z0-9._-]{3,32}$/.test(nextU)) throw new Error('Username không hợp lệ.');
            if (target.username === 'admin' && nextU !== 'admin') throw new Error('Không đổi username admin gốc.');
            if (db.users.some((u) => u.userId !== target.userId && u.username.toLowerCase() === nextU)) {
              throw new Error(`Tên đăng nhập "${nextU}" đã bị trùng.`);
            }
            target.username = nextU;
          }
          if (payload.displayName !== undefined) {
            const dn = String(payload.displayName).trim();
            if (!dn) {
              target.displayName = '';
              target.needsNicknameSetup = true;
            } else {
              const check = validateNickname(dn);
              if (!check.valid) throw new Error(check.error);
              target.displayName = check.value;
              target.needsNicknameSetup = false;
            }
          }
          if (payload.newPassword !== undefined && String(payload.newPassword) !== '') {
            const np = String(payload.newPassword);
            if (np.length < 6) throw new Error('Mật khẩu mới tối thiểu 6 ký tự.');
            target.password = np;
            target.isDefaultPassword = np === '123456';
            mustRevoke = true;
          }
          if (payload.isActive !== undefined && target.username !== 'admin') {
            target.isActive = Boolean(payload.isActive);
            if (!target.isActive) mustRevoke = true;
          }
          if (mustRevoke) {
            const nowIso = new Date().toISOString();
            for (const s of db.sessions) {
              if (s.userId === target.userId) s.revokedAt = nowIso;
            }
          }
          bumpRev(db, ['members', 'posts', 'comments']);
          return { updated: true, revisions: { ...db.revisions } };
        }

        case 'adminDeleteUser': {
          requireAdmin(me);
          const target = db.users.find((u) => u.userId === payload.userId);
          if (!target) throw new Error('Không tìm thấy tài khoản.');
          if (target.username === 'admin' || target.userId === me.userId) throw new Error('Không thể xóa admin gốc.');
          db.users = db.users.filter((u) => u.userId !== payload.userId);
          db.sessions = db.sessions.filter((s) => s.userId !== payload.userId);
          bumpRev(db, ['members']);
          return { deleted: true, revisions: { ...db.revisions } };
        }

        case 'adminUpdateSettings': {
          requireAdmin(me);
          if (payload.pinnedFocusTitle !== undefined) db.settings.pinnedFocusTitle = String(payload.pinnedFocusTitle).trim();
          if (payload.pinnedFocusBody !== undefined) db.settings.pinnedFocusBody = String(payload.pinnedFocusBody).trim();
          db.settings.pinnedUpdatedAt = new Date().toISOString();
          bumpRev(db, ['settings']);
          return { settings: { ...db.settings }, revisions: { ...db.revisions } };
        }

        case 'adminCleanupTechnicalLogs': {
          requireAdmin(me);
          const days = Math.max(7, Number(payload.olderThanDays || 90));
          const cutoff = Date.now() - days * 86400000;
          let deletedCount = 0;
          if (payload.target === 'notifications') {
            const b = db.notifications.length;
            db.notifications = db.notifications.filter((r) => new Date(r.createdAt).getTime() > cutoff);
            deletedCount = b - db.notifications.length;
            bumpRev(db, ['notifications']);
          } else if (payload.target === 'mutation_ledger') {
            for (const k of Object.keys(db.mutationLedger)) {
              if (new Date(db.mutationLedger[k].createdAt).getTime() <= cutoff) {
                delete db.mutationLedger[k];
                deletedCount++;
              }
            }
          } else {
            throw new Error('Chỉ cho phép dọn log kỹ thuật (thông báo cũ hoặc ledger giao dịch).');
          }
          return { deletedCount, revisions: { ...db.revisions } };
        }

        default:
          throw new Error(`Hành động không được hỗ trợ: ${action}`);
      }
    });
  } catch (err) {
    return makeApiError(err.message || String(err));
  }
}

function emitPubNotif(db, me, postId, postType, scope, anonymous, title, isUrgent) {
  const prefix = isUrgent ? '🔥 [Khẩn thiết] ' : '';
  const typeLabel = postType === 'thanksgiving' ? 'lời cảm tạ' : 'nan đề';
  const scopeLabel = scope === 'personal' ? 'Cá nhân' : 'Nhóm nhỏ';
  const who = anonymous ? 'Một thành viên ẩn danh' : me.displayName || me.fullName;
  addNotification(db, {
    recipientId: 'ALL',
    actorId: me.userId,
    category: 'group',
    type: postType === 'thanksgiving' ? 'new_thanksgiving' : 'new_prayer',
    title: `${prefix}${who} vừa gửi ${typeLabel} (${scopeLabel})`,
    body: title ? `"${title}"` : 'Hãy cùng đọc và hiệp ý nhé.',
    refLetterId: postId,
    entityType: postType,
    eventId: `pub_${postId}`,
  });
}

export function resetLocalDemoDb(customStorage) {
  getStorage(customStorage).removeItem(DB_KEY);
}

function buildDefaultLocalPushPrefs(userId) {
  return {
    userId: String(userId || ''),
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
    updatedAt: '',
  };
}

function buildLocalPushPublicConfig() {
  return {
    configured: false,
    serverReady: false,
    webConfig: null,
    vapidKey: '',
  };
}

function buildLocalPushSettingsResponse(db, me, payload = {}) {
  db.pushDevices = db.pushDevices || [];
  db.pushPreferences = db.pushPreferences || {};
  const prefs = {
    ...buildDefaultLocalPushPrefs(me.userId),
    ...(db.pushPreferences[me.userId] || {}),
  };
  const devices = db.pushDevices
    .filter((d) => d.userId === me.userId && d.isActive)
    .map((d) => ({
      deviceId: d.deviceId,
      platform: d.platform || 'web',
      browser: d.browser || 'Browser',
      userAgentShort: d.userAgentShort || '',
      isPwa: Boolean(d.isPwa),
      permissionState: d.permissionState || 'granted',
      lastActiveAt: d.lastActiveAt || '',
      createdAt: d.createdAt || '',
    }));
  return {
    config: buildLocalPushPublicConfig(),
    preferences: prefs,
    devices,
    currentDeviceId: String(payload?.deviceId || ''),
  };
}
