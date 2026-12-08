import { estimateDataUrlKb } from '../utils/imageCompress.js';
import { getTodayDateKey, validateNickname } from '../utils/text.js';

const DB_KEY = 'pray_team_local_db_v1';

export const ALLOWED_STORY_ICONS = ['❤️', '🙏', '🫂', '💪', '😭', '✨', '🕊️'];

function uid(prefix) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

function makeSvgDataUri(headline, subtitle, bgHex, fgHex) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="220" viewBox="0 0 360 220">` +
    `<rect width="360" height="220" rx="24" fill="${bgHex}" stroke="${fgHex}" stroke-width="4"/>` +
    `<text x="180" y="96" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="bold" fill="${fgHex}">${headline}</text>` +
    `<text x="180" y="142" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#34262B">${subtitle}</text>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function createInitialDb() {
  const now = new Date().toISOString();
  return {
    settings: {
      maxMembers: '10',
      maxImageKb: '500',
      maxMemeKb: '300',
      pinnedFocusTitle: 'Lời Mời Cầu Nguyện Hôm Nay 🌸',
      pinnedFocusBody:
        'Hãy mang mọi gánh nặng và lời tạ ơn đến với nhau trong sự bình an. Khi anh em đồng tâm cầu nguyện, điều kỳ diệu sẽ mở ra.',
      pinnedUpdatedAt: now,
    },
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
    letters: [
      {
        letterId: 'ltr_welcome',
        authorId: 'usr_admin',
        scope: 'group',
        title: 'Chào mừng Core Team đến với Ngôi Nhà Cầu Nguyện 🕊️',
        content:
          'Chào anh em Core Team! Đây là không gian riêng tư để chúng ta chia sẻ nan đề, cầu nguyện cho nhau và khích lệ nhau mỗi ngày.\n\n• Cần giữ kín tên? Chọn gửi vào mục Cá nhân (chỉ Người quan sát mới biết để chăm sóc thêm).\n• Chia sẻ công khai cùng team? Chọn mục Cả nhóm.\n\nNguyện sự bình an luôn ở cùng tất cả chúng ta!',
        tags: ['Đức tin', 'Định hướng'],
        isUrgent: false,
        status: 'active',
        isDraft: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    prayers: [],
    encouragements: [],
    comments: [],
    checkIns: [],
    chatMessages: [
      {
        msgId: 'msg_welcome',
        senderId: 'usr_admin',
        type: 'text',
        content: 'Chào mừng cả team vào phòng chat chung! Chúc mọi người một ngày bình an 🌸',
        mediaUrl: '',
        sizeKb: 0,
        replyToId: '',
        reactions: { '🙏': ['usr_admin'] },
        createdAt: now,
      },
    ],
    memes: [
      {
        memeId: 'meme_amen',
        title: 'Amen Đồng Tâm 🙏',
        mediaUrl: makeSvgDataUri('🙏 AMEN!', 'Cùng hiệp ý cầu nguyện', '#FDF1EE', '#C96D63'),
        sizeKb: 1,
        uploadedBy: 'usr_admin',
        createdAt: now,
      },
      {
        memeId: 'meme_hug',
        title: 'Gửi Cái Ôm Ấm Áp 🫂',
        mediaUrl: makeSvgDataUri('🫂 HUG!', 'Mạnh mẽ lên bạn ơi', '#F4F1FA', '#74649B'),
        sizeKb: 1,
        uploadedBy: 'usr_admin',
        createdAt: now,
      },
      {
        memeId: 'meme_peace',
        title: 'Bình An Nhé 🕊️',
        mediaUrl: makeSvgDataUri('🕊️ PEACE', 'Mọi sự rồi sẽ ổn thôi', '#EEF8F3', '#4B9377'),
        sizeKb: 1,
        uploadedBy: 'usr_admin',
        createdAt: now,
      },
      {
        memeId: 'meme_fighting',
        title: 'Cố Lên Team! 💪',
        mediaUrl: makeSvgDataUri('💪 CỐ LÊN!', 'Cả team luôn bên cạnh', '#FDF7F8', '#D66885'),
        sizeKb: 1,
        uploadedBy: 'usr_admin',
        createdAt: now,
      },
    ],
    notifications: [
      {
        notifId: 'ntf_welcome',
        recipientId: 'ALL',
        category: 'group',
        type: 'new_letter_group',
        title: 'Người quan sát vừa gửi thư Nhóm nhỏ',
        body: '"Chào mừng Core Team đến với Ngôi Nhà Cầu Nguyện 🕊️"',
        refLetterId: 'ltr_welcome',
        extra: {},
        readBy: [],
        createdAt: now,
      },
    ],
  };
}

function getStorage(customStorage) {
  return customStorage || globalThis.localStorage;
}

function loadDb(storage) {
  const store = getStorage(storage);
  const raw = store.getItem(DB_KEY);
  if (!raw) {
    const initial = createInitialDb();
    store.setItem(DB_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(raw);
  } catch {
    const initial = createInitialDb();
    store.setItem(DB_KEY, JSON.stringify(initial));
    return initial;
  }
}

function saveDb(db, storage) {
  getStorage(storage).setItem(DB_KEY, JSON.stringify(db));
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

function requireAuth(db, token) {
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  const sess = db.sessions.find((s) => s.token === token);
  if (!sess) throw new Error('Phiên đăng nhập không hợp lệ.');
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    db.sessions = db.sessions.filter((s) => s.token !== token);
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

function addNotification(db, opts) {
  db.notifications.push({
    notifId: uid('ntf'),
    recipientId: opts.recipientId,
    category: opts.category,
    type: opts.type,
    title: opts.title,
    body: opts.body,
    refLetterId: opts.refLetterId || '',
    extra: opts.extra || {},
    readBy: [],
    createdAt: new Date().toISOString(),
  });
}

function buildBootstrapState(db, me) {
  const isAdmin = me.role === 'admin';
  const activeUsers = db.users.filter((u) => u.isActive);
  const usersMap = Object.fromEntries(activeUsers.map((u) => [u.userId, u]));

  const members = activeUsers.map((u) => {
    const obj = {
      userId: u.userId,
      fullName: u.fullName,
      displayName: u.displayName || u.fullName,
      hasCustomNickname: !u.needsNicknameSetup,
      role: u.role,
      avatarColor: u.avatarColor || '#D66885',
      lastSeenAt: u.lastSeenAt || '',
      isActive: Boolean(u.isActive),
    };
    if (isAdmin || u.userId === me.userId) {
      obj.username = u.username;
      obj.needsNicknameSetup = Boolean(u.needsNicknameSetup);
      obj.isDefaultPassword = Boolean(u.isDefaultPassword);
      obj.createdAt = u.createdAt;
    }
    return obj;
  });

  const letters = [];
  for (const l of db.letters) {
    const isMine = l.authorId === me.userId;
    if (l.isDraft && !isMine) continue;

    const lPrayers = db.prayers.filter((p) => p.letterId === l.letterId);
    const hasPrayed = lPrayers.some((p) => p.userId === me.userId);

    const lReactions = db.encouragements.filter(
      (e) => e.letterId === l.letterId && e.type === 'reaction'
    );
    const reactionCounts = {};
    const myReactions = [];
    for (const r of lReactions) {
      reactionCounts[r.icon] = (reactionCounts[r.icon] || 0) + 1;
      if (r.senderId === me.userId && !myReactions.includes(r.icon)) {
        myReactions.push(r.icon);
      }
    }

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
            : pm.hideSenderName && !isAdmin
            ? 'Một thành viên ẩn danh 🕊️'
            : sender
            ? sender.displayName || sender.fullName
            : 'Thành viên',
        };
      });

    const comments = db.comments
      .filter((c) => c.letterId === l.letterId)
      .map((c) => {
        const cUser = usersMap[c.authorId];
        const hideAsAnonAuthor =
          l.scope === 'personal' && Boolean(c.asAnonymousAuthor) && c.authorId === l.authorId;
        return {
          id: c.id,
          content: c.content,
          createdAt: c.createdAt,
          isMine: c.authorId === me.userId,
          authorLabel: hideAsAnonAuthor
            ? 'Tác giả ẩn danh 🕊️'
            : cUser
            ? cUser.displayName || cUser.fullName
            : 'Thành viên cũ',
          authorAvatarColor: hideAsAnonAuthor
            ? '#74649B'
            : (cUser && cUser.avatarColor) || '#D66885',
          observerRealAuthor:
            isAdmin && hideAsAnonAuthor && cUser ? cUser.displayName || cUser.fullName : null,
        };
      });

    const authorUser = usersMap[l.authorId];
    const card = {
      letterId: l.letterId,
      scope: l.scope,
      title: l.title || '',
      content: l.content || '',
      tags: Array.isArray(l.tags) ? l.tags : [],
      isUrgent: Boolean(l.isUrgent),
      status: l.status === 'answered' ? 'answered' : 'active',
      isDraft: Boolean(l.isDraft),
      isMine,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt || l.createdAt,
      prayerCount: lPrayers.length,
      hasPrayed,
      reactionCounts,
      myReactions,
      privateEncouragements,
      comments,
    };

    if (l.scope === 'personal') {
      card.authorDisplay = 'Thành viên ẩn danh 🕊️';
      card.authorAvatarColor = '#74649B';
      card.observerAuthor =
        isAdmin && authorUser
          ? {
              displayName: authorUser.displayName || authorUser.fullName,
              fullName: authorUser.fullName,
              username: authorUser.username,
            }
          : null;
    } else {
      card.authorDisplay = authorUser ? authorUser.displayName || authorUser.fullName : 'Thành viên';
      card.authorAvatarColor = (authorUser && authorUser.avatarColor) || '#C96D63';
      card.observerAuthor = null;
    }

    letters.push(card);
  }

  letters.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const chatMessages = db.chatMessages.map((m) => {
    const sender = usersMap[m.senderId];
    return {
      msgId: m.msgId,
      senderId: m.senderId,
      senderDisplay: sender ? sender.displayName || sender.fullName : 'Thành viên',
      senderAvatarColor: (sender && sender.avatarColor) || '#D66885',
      isMine: m.senderId === me.userId,
      type: m.type || 'text',
      content: m.content || '',
      mediaUrl: m.mediaUrl || '',
      sizeKb: Number(m.sizeKb || 0),
      replyToId: m.replyToId || '',
      reactions: m.reactions || {},
      createdAt: m.createdAt,
    };
  });

  const personalNotifs = db.notifications
    .filter((n) => n.category === 'personal' && n.recipientId === me.userId)
    .map((n) => ({
      notifId: n.notifId,
      category: n.category,
      type: n.type,
      title: n.title,
      body: n.body,
      refLetterId: n.refLetterId || '',
      extra: n.extra || {},
      isRead: (n.readBy || []).includes(me.userId),
      createdAt: n.createdAt,
    }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 80);

  const groupNotifs = db.notifications
    .filter((n) => n.category === 'group' && n.recipientId === 'ALL')
    .map((n) => ({
      notifId: n.notifId,
      category: n.category,
      type: n.type,
      title: n.title,
      body: n.body,
      refLetterId: n.refLetterId || '',
      extra: n.extra || {},
      isRead: (n.readBy || []).includes(me.userId),
      createdAt: n.createdAt,
    }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 80);

  return {
    user: sanitizeSelfUser(me),
    settings: { ...db.settings },
    todayKey: getTodayDateKey(),
    members,
    letters,
    checkIns: [...db.checkIns],
    chatMessages,
    memes: [...db.memes],
    notifications: {
      personal: personalNotifs,
      group: groupNotifs,
    },
    unreadCounts: {
      personal: personalNotifs.filter((x) => !x.isRead).length,
      group: groupNotifs.filter((x) => !x.isRead).length,
    },
  };
}

export async function executeLocalAction(action, token, payload = {}, customStorage) {
  const db = loadDb(customStorage);

  if (action === 'health') {
    return { ok: true, service: 'LocalStorage Sanctuary Mode', version: '1.0.0' };
  }

  if (action === 'login') {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    if (!username || !password) {
      throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
    }
    const user = db.users.find((u) => u.username.toLowerCase() === username && u.isActive);
    if (!user) throw new Error('Tên đăng nhập không tồn tại hoặc tài khoản đã bị vô hiệu hóa.');
    if (user.password !== password) {
      throw new Error('Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.');
    }
    const now = new Date();
    const newToken = uid('tok');
    db.sessions.push({
      token: newToken,
      userId: user.userId,
      expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: now.toISOString(),
    });
    user.lastSeenAt = now.toISOString();
    saveDb(db, customStorage);
    return { ok: true, token: newToken, user: sanitizeSelfUser(user), settings: db.settings };
  }

  if (action === 'logout') {
    db.sessions = db.sessions.filter((s) => s.token !== token);
    saveDb(db, customStorage);
    return { ok: true, loggedOut: true };
  }

  const me = requireAuth(db, token);

  switch (action) {
    case 'getSession':
      return { ok: true, user: sanitizeSelfUser(me), settings: db.settings };

    case 'bootstrap':
    case 'pollState':
      return { ok: true, ...buildBootstrapState(db, me) };

    case 'completeOnboarding':
    case 'updateProfile': {
      const check = validateNickname(payload.displayName);
      if (!check.valid) throw new Error(check.error);
      me.displayName = check.value;
      me.needsNicknameSetup = false;
      if (payload.avatarColor) me.avatarColor = String(payload.avatarColor);
      saveDb(db, customStorage);
      return { ok: true, user: sanitizeSelfUser(me) };
    }

    case 'changePassword': {
      const currentPassword = String(payload.currentPassword || '');
      const newPassword = String(payload.newPassword || '');
      if (me.password !== currentPassword) throw new Error('Mật khẩu hiện tại không đúng.');
      if (newPassword.length < 4) throw new Error('Mật khẩu mới cần tối thiểu 4 ký tự.');
      me.password = newPassword;
      me.isDefaultPassword = newPassword === '123456';
      saveDb(db, customStorage);
      return { ok: true, user: sanitizeSelfUser(me) };
    }

    case 'saveLetter': {
      const content = String(payload.content || '').trim();
      if (!content) throw new Error('Nội dung thư nan đề không được để trống.');
      const title = String(payload.title || '').trim();
      const scope = payload.scope === 'personal' ? 'personal' : 'group';
      const isDraft = Boolean(payload.isDraft);
      const isUrgent = Boolean(payload.isUrgent);
      const tags = Array.isArray(payload.tags) ? payload.tags.slice(0, 5) : [];
      const now = new Date().toISOString();

      if (payload.letterId) {
        const existing = db.letters.find((l) => l.letterId === payload.letterId);
        if (!existing) throw new Error('Không tìm thấy thư để cập nhật.');
        if (existing.authorId !== me.userId && me.role !== 'admin') {
          throw new Error('Bạn không có quyền chỉnh sửa thư này.');
        }
        const wasDraft = Boolean(existing.isDraft);
        existing.scope = scope;
        existing.title = title;
        existing.content = content;
        existing.tags = tags;
        existing.isUrgent = isUrgent;
        existing.isDraft = isDraft;
        existing.updatedAt = now;

        if (wasDraft && !isDraft) {
          emitNewLetterNotification(db, me, existing.letterId, scope, title, isUrgent);
        }
        saveDb(db, customStorage);
        return { ok: true, letterId: existing.letterId };
      }

      const letterId = uid('ltr');
      db.letters.push({
        letterId,
        authorId: me.userId,
        scope,
        title,
        content,
        tags,
        isUrgent,
        status: 'active',
        isDraft,
        createdAt: now,
        updatedAt: now,
      });
      if (!isDraft) {
        emitNewLetterNotification(db, me, letterId, scope, title, isUrgent);
      }
      saveDb(db, customStorage);
      return { ok: true, letterId };
    }

    case 'deleteMyLetter':
    case 'adminDeleteLetter': {
      if (action === 'adminDeleteLetter') requireAdmin(me);
      const letter = db.letters.find((l) => l.letterId === payload.letterId);
      if (!letter) throw new Error('Không tìm thấy thư.');
      if (action !== 'adminDeleteLetter' && letter.authorId !== me.userId) {
        throw new Error('Bạn chỉ có thể xóa thư của chính mình.');
      }
      db.letters = db.letters.filter((l) => l.letterId !== payload.letterId);
      db.prayers = db.prayers.filter((p) => p.letterId !== payload.letterId);
      db.encouragements = db.encouragements.filter((e) => e.letterId !== payload.letterId);
      db.comments = db.comments.filter((c) => c.letterId !== payload.letterId);
      saveDb(db, customStorage);
      return { ok: true, deleted: true };
    }

    case 'markLetterAnswered': {
      const letter = db.letters.find((l) => l.letterId === payload.letterId);
      if (!letter) throw new Error('Không tìm thấy thư.');
      if (letter.authorId !== me.userId && me.role !== 'admin') {
        throw new Error('Chỉ tác giả hoặc Admin mới có quyền cập nhật trạng thái thư.');
      }
      letter.status = letter.status === 'answered' ? 'active' : 'answered';
      letter.updatedAt = new Date().toISOString();
      if (letter.status === 'answered') {
        const who =
          letter.scope === 'personal'
            ? 'Một thành viên ẩn danh 🕊️'
            : me.displayName || me.fullName;
        addNotification(db, {
          recipientId: 'ALL',
          category: 'group',
          type: 'prayer_answered',
          title: '✨ Tin vui Tạ Ơn — Chúa đã nhậm lời!',
          body: `${who} vừa cập nhật nan đề đã được giải đáp.`,
          refLetterId: letter.letterId,
        });
      }
      saveDb(db, customStorage);
      return { ok: true, status: letter.status };
    }

    case 'togglePrayer': {
      const letter = db.letters.find((l) => l.letterId === payload.letterId && !l.isDraft);
      if (!letter) throw new Error('Không tìm thấy thư.');
      const idx = db.prayers.findIndex(
        (p) => p.letterId === payload.letterId && p.userId === me.userId
      );
      if (idx !== -1) {
        db.prayers.splice(idx, 1);
        saveDb(db, customStorage);
        return { ok: true, prayed: false };
      }
      db.prayers.push({
        id: uid('pry'),
        letterId: letter.letterId,
        userId: me.userId,
        createdAt: new Date().toISOString(),
      });
      if (letter.authorId !== me.userId) {
        const actorLabel =
          letter.scope === 'personal' ? 'Một thành viên' : me.displayName || me.fullName;
        addNotification(db, {
          recipientId: letter.authorId,
          category: 'personal',
          type: 'prayed_for_you',
          title: '🙏 Có người vừa cầu nguyện cho bạn',
          body: `${actorLabel} đã bấm "Tôi đã cầu nguyện" cho ${
            letter.scope === 'personal' ? 'nan đề cá nhân của bạn.' : 'thư nhóm nhỏ của bạn.'
          }`,
          refLetterId: letter.letterId,
        });
      }
      saveDb(db, customStorage);
      return { ok: true, prayed: true };
    }

    case 'toggleReaction': {
      const icon = String(payload.icon || '').trim();
      if (!ALLOWED_STORY_ICONS.includes(icon)) {
        throw new Error('Icon khích lệ không hợp lệ.');
      }
      const letter = db.letters.find((l) => l.letterId === payload.letterId && !l.isDraft);
      if (!letter) throw new Error('Không tìm thấy thư.');
      const idx = db.encouragements.findIndex(
        (e) =>
          e.letterId === letter.letterId &&
          e.senderId === me.userId &&
          e.type === 'reaction' &&
          e.icon === icon
      );
      if (idx !== -1) {
        db.encouragements.splice(idx, 1);
        saveDb(db, customStorage);
        return { ok: true, active: false };
      }
      db.encouragements.push({
        id: uid('enc'),
        letterId: letter.letterId,
        senderId: me.userId,
        type: 'reaction',
        icon,
        message: '',
        hideSenderName: false,
        createdAt: new Date().toISOString(),
      });
      if (letter.authorId !== me.userId) {
        addNotification(db, {
          recipientId: letter.authorId,
          category: 'personal',
          type: 'story_reaction',
          title: `${icon} Lời khích lệ nhanh cho bạn`,
          body: `${me.displayName || me.fullName} đã thả icon ${icon} khích lệ cho nan đề của bạn.`,
          refLetterId: letter.letterId,
        });
      }
      saveDb(db, customStorage);
      return { ok: true, active: true };
    }

    case 'sendEncouragement': {
      const message = String(payload.message || '').trim();
      if (!message) throw new Error('Vui lòng nhập lời nhắn khích lệ.');
      const letter = db.letters.find((l) => l.letterId === payload.letterId && !l.isDraft);
      if (!letter) throw new Error('Không tìm thấy thư.');
      const hideSenderName = Boolean(payload.hideSenderName);

      db.encouragements.push({
        id: uid('enc'),
        letterId: letter.letterId,
        senderId: me.userId,
        type: 'private_msg',
        icon: '💌',
        message,
        hideSenderName,
        createdAt: new Date().toISOString(),
      });

      const senderLabel = hideSenderName
        ? 'Một thành viên ẩn danh 🕊️'
        : me.displayName || me.fullName;

      if (letter.authorId !== me.userId) {
        addNotification(db, {
          recipientId: letter.authorId,
          category: 'personal',
          type: 'private_encouragement',
          title: `💌 ${senderLabel} gửi tin nhắn khích lệ riêng`,
          body: `"${message}"`,
          refLetterId: letter.letterId,
        });
      }
      saveDb(db, customStorage);
      return { ok: true, sent: true };
    }

    case 'addComment': {
      const content = String(payload.content || '').trim();
      if (!content) throw new Error('Vui lòng nhập nội dung bình luận.');
      const letter = db.letters.find((l) => l.letterId === payload.letterId && !l.isDraft);
      if (!letter) throw new Error('Không tìm thấy thư.');
      const asAnonymousAuthor =
        letter.scope === 'personal' &&
        letter.authorId === me.userId &&
        Boolean(payload.asAnonymousAuthor);

      db.comments.push({
        id: uid('cmt'),
        letterId: letter.letterId,
        authorId: me.userId,
        content,
        asAnonymousAuthor,
        createdAt: new Date().toISOString(),
      });
      if (letter.authorId !== me.userId) {
        addNotification(db, {
          recipientId: letter.authorId,
          category: 'personal',
          type: 'letter_comment',
          title: '💬 Có lời khích lệ mới trên thư của bạn',
          body: `${me.displayName || me.fullName}: "${content}"`,
          refLetterId: letter.letterId,
        });
      }
      saveDb(db, customStorage);
      return { ok: true, added: true };
    }

    case 'manualCheckIn': {
      const mood = String(payload.mood || '🌸 Bình an').trim();
      const note = String(payload.note || '').trim().slice(0, 120);
      const dateKey = getTodayDateKey();
      const now = new Date().toISOString();
      const existing = db.checkIns.find(
        (ci) => ci.userId === me.userId && ci.dateKey === dateKey
      );
      me.lastSeenAt = now;
      if (existing) {
        existing.mood = mood;
        existing.note = note;
        existing.checkedInAt = now;
        saveDb(db, customStorage);
        return { ok: true, checkedIn: true, updated: true, dateKey };
      }
      db.checkIns.push({
        id: uid('chk'),
        userId: me.userId,
        dateKey,
        mood,
        note,
        checkedInAt: now,
      });
      addNotification(db, {
        recipientId: 'ALL',
        category: 'group',
        type: 'member_checkin',
        title: `✋ ${me.displayName || me.fullName} đã điểm danh hôm nay`,
        body: `Tâm trạng: ${mood}${note ? ` — "${note}"` : ''}`,
      });
      saveDb(db, customStorage);
      return { ok: true, checkedIn: true, updated: false, dateKey };
    }

    case 'sendChatMessage': {
      const type = String(payload.type || 'text');
      const content = String(payload.content || '').trim();
      const replyToId = String(payload.replyToId || '').trim();
      const maxImageKb = Number(db.settings.maxImageKb || 500);
      const maxMemeKb = Number(db.settings.maxMemeKb || 300);

      let mediaUrl = '';
      let sizeKb = 0;

      if (type === 'text') {
        if (!content) throw new Error('Tin nhắn không được để trống.');
      } else if (type === 'image') {
        if (!payload.mediaBase64) throw new Error('Thiếu dữ liệu hình ảnh.');
        sizeKb = estimateDataUrlKb(payload.mediaBase64);
        if (sizeKb > maxImageKb) {
          throw new Error(`Dung lượng ảnh (${sizeKb} KB) vượt quá giới hạn ${maxImageKb} KB.`);
        }
        mediaUrl = payload.mediaBase64;
      } else if (type === 'meme') {
        if (payload.memeId) {
          const meme = db.memes.find((m) => m.memeId === payload.memeId);
          if (!meme) throw new Error('Không tìm thấy meme.');
          mediaUrl = meme.mediaUrl;
          sizeKb = meme.sizeKb;
        } else if (payload.mediaBase64) {
          sizeKb = estimateDataUrlKb(payload.mediaBase64);
          if (sizeKb > maxMemeKb) {
            throw new Error(`Dung lượng meme (${sizeKb} KB) vượt quá giới hạn ${maxMemeKb} KB.`);
          }
          mediaUrl = payload.mediaBase64;
        } else {
          throw new Error('Thiếu dữ liệu meme.');
        }
      } else {
        throw new Error('Loại tin nhắn không hợp lệ.');
      }

      const msgId = uid('msg');
      const now = new Date().toISOString();
      db.chatMessages.push({
        msgId,
        senderId: me.userId,
        type,
        content,
        mediaUrl,
        sizeKb,
        replyToId,
        reactions: {},
        createdAt: now,
      });
      me.lastSeenAt = now;
      saveDb(db, customStorage);
      return { ok: true, msgId };
    }

    case 'toggleChatReaction': {
      const msg = db.chatMessages.find((m) => m.msgId === payload.msgId);
      if (!msg) throw new Error('Không tìm thấy tin nhắn.');
      const emoji = String(payload.emoji || '').trim();
      if (!emoji) throw new Error('Thiếu emoji.');
      msg.reactions = msg.reactions || {};
      const list = Array.isArray(msg.reactions[emoji]) ? [...msg.reactions[emoji]] : [];
      const idx = list.indexOf(me.userId);
      if (idx === -1) list.push(me.userId);
      else list.splice(idx, 1);
      if (list.length === 0) delete msg.reactions[emoji];
      else msg.reactions[emoji] = list;
      saveDb(db, customStorage);
      return { ok: true, reactions: msg.reactions };
    }

    case 'addMeme': {
      const maxMemeKb = Number(db.settings.maxMemeKb || 300);
      if (!payload.mediaBase64) throw new Error('Thiếu dữ liệu meme.');
      const sizeKb = estimateDataUrlKb(payload.mediaBase64);
      if (sizeKb > maxMemeKb) {
        throw new Error(`Dung lượng meme (${sizeKb} KB) vượt quá giới hạn ${maxMemeKb} KB.`);
      }
      const memeId = uid('meme');
      db.memes.push({
        memeId,
        title: String(payload.title || 'Meme nhóm').trim().slice(0, 40),
        mediaUrl: payload.mediaBase64,
        sizeKb,
        uploadedBy: me.userId,
        createdAt: new Date().toISOString(),
      });
      saveDb(db, customStorage);
      return { ok: true, memeId };
    }

    case 'markNotificationsRead': {
      const category = String(payload.category || 'all');
      const notifId = String(payload.notifId || '');
      let updated = 0;
      for (const n of db.notifications) {
        if (notifId && n.notifId !== notifId) continue;
        const isTarget =
          (n.category === 'personal' && n.recipientId === me.userId) ||
          (n.category === 'group' && n.recipientId === 'ALL');
        if (!isTarget) continue;
        if (category !== 'all' && n.category !== category) continue;
        n.readBy = n.readBy || [];
        if (!n.readBy.includes(me.userId)) {
          n.readBy.push(me.userId);
          updated++;
        }
      }
      saveDb(db, customStorage);
      return { ok: true, updated };
    }

    case 'adminCreateUser': {
      requireAdmin(me);
      const fullName = String(payload.fullName || '').trim();
      const username = String(payload.username || '').trim().toLowerCase();
      const password = String(payload.password || '123456');
      if (!fullName) throw new Error('Vui lòng nhập họ tên thành viên.');
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        throw new Error('Tên đăng nhập chỉ dùng chữ thường không dấu, số, ".", "_", "-" (3–32 ký tự).');
      }
      if (password.length < 4) throw new Error('Mật khẩu tối thiểu 4 ký tự.');
      const maxMembers = Number(db.settings.maxMembers || 10);
      const activeMembers = db.users.filter((u) => u.role === 'member' && u.isActive);
      if (activeMembers.length >= maxMembers) {
        throw new Error(`Đã đạt giới hạn tối đa ${maxMembers} thành viên Core Team.`);
      }
      if (db.users.some((u) => u.username.toLowerCase() === username)) {
        throw new Error(`Tên đăng nhập "${username}" đã tồn tại.`);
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
      saveDb(db, customStorage);
      return { ok: true, createdUserId: userId };
    }

    case 'adminUpdateUser': {
      requireAdmin(me);
      const target = db.users.find((u) => u.userId === payload.userId);
      if (!target) throw new Error('Không tìm thấy tài khoản.');
      if (payload.fullName !== undefined) {
        const fn = String(payload.fullName).trim();
        if (!fn) throw new Error('Họ tên không được để trống.');
        target.fullName = fn;
      }
      if (payload.username !== undefined) {
        const nextU = String(payload.username).trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,32}$/.test(nextU)) throw new Error('Tên đăng nhập mới không hợp lệ.');
        if (target.username === 'admin' && nextU !== 'admin') {
          throw new Error('Không thể đổi username của tài khoản admin gốc.');
        }
        if (db.users.some((u) => u.userId !== target.userId && u.username.toLowerCase() === nextU)) {
          throw new Error(`Tên đăng nhập "${nextU}" đã bị trùng.`);
        }
        target.username = nextU;
      }
      if (payload.displayName !== undefined) {
        const dn = String(payload.displayName).trim();
        if (dn === '') {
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
        if (np.length < 4) throw new Error('Mật khẩu mới tối thiểu 4 ký tự.');
        target.password = np;
        target.isDefaultPassword = np === '123456';
      }
      saveDb(db, customStorage);
      return { ok: true, updated: true };
    }

    case 'adminDeleteUser': {
      requireAdmin(me);
      const target = db.users.find((u) => u.userId === payload.userId);
      if (!target) throw new Error('Không tìm thấy tài khoản.');
      if (target.username === 'admin' || target.userId === me.userId) {
        throw new Error('Không thể xóa tài khoản admin gốc đang đăng nhập.');
      }
      db.users = db.users.filter((u) => u.userId !== payload.userId);
      db.sessions = db.sessions.filter((s) => s.userId !== payload.userId);
      saveDb(db, customStorage);
      return { ok: true, deleted: true };
    }

    case 'adminUpdateSettings': {
      requireAdmin(me);
      if (payload.maxImageKb !== undefined) {
        db.settings.maxImageKb = String(Math.max(50, Math.min(5000, Number(payload.maxImageKb))));
      }
      if (payload.maxMemeKb !== undefined) {
        db.settings.maxMemeKb = String(Math.max(50, Math.min(3000, Number(payload.maxMemeKb))));
      }
      if (payload.pinnedFocusTitle !== undefined) {
        db.settings.pinnedFocusTitle = String(payload.pinnedFocusTitle).trim();
      }
      if (payload.pinnedFocusBody !== undefined) {
        db.settings.pinnedFocusBody = String(payload.pinnedFocusBody).trim();
      }
      db.settings.pinnedUpdatedAt = new Date().toISOString();
      addNotification(db, {
        recipientId: 'ALL',
        category: 'group',
        type: 'admin_focus_updated',
        title: '📌 Người quan sát vừa cập nhật Tiêu điểm nhóm',
        body: db.settings.pinnedFocusTitle,
      });
      saveDb(db, customStorage);
      return { ok: true, settings: db.settings };
    }

    case 'adminDeleteChatMessage': {
      requireAdmin(me);
      db.chatMessages = db.chatMessages.filter((m) => m.msgId !== payload.msgId);
      saveDb(db, customStorage);
      return { ok: true, deleted: true };
    }

    case 'adminDeleteMeme': {
      requireAdmin(me);
      db.memes = db.memes.filter((m) => m.memeId !== payload.memeId);
      saveDb(db, customStorage);
      return { ok: true, deleted: true };
    }

    case 'adminCleanupDatabase': {
      requireAdmin(me);
      const olderThanDays = Math.max(0, Number(payload.olderThanDays || 30));
      const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
      let deletedCount = 0;

      if (payload.target === 'chat') {
        const before = db.chatMessages.length;
        db.chatMessages = db.chatMessages.filter((r) => new Date(r.createdAt).getTime() > cutoff);
        deletedCount = before - db.chatMessages.length;
      } else if (payload.target === 'notifications') {
        const before = db.notifications.length;
        db.notifications = db.notifications.filter((r) => new Date(r.createdAt).getTime() > cutoff);
        deletedCount = before - db.notifications.length;
      } else if (payload.target === 'answered_letters') {
        const removedIds = new Set();
        const before = db.letters.length;
        db.letters = db.letters.filter((r) => {
          const ts = new Date(r.updatedAt || r.createdAt).getTime();
          const remove = r.status === 'answered' && !r.isDraft && ts <= cutoff;
          if (remove) removedIds.add(r.letterId);
          return !remove;
        });
        deletedCount = before - db.letters.length;
        if (removedIds.size > 0) {
          db.prayers = db.prayers.filter((p) => !removedIds.has(p.letterId));
          db.encouragements = db.encouragements.filter((e) => !removedIds.has(e.letterId));
          db.comments = db.comments.filter((c) => !removedIds.has(c.letterId));
        }
      } else {
        throw new Error('Loại dữ liệu cần dọn không hợp lệ.');
      }
      saveDb(db, customStorage);
      return { ok: true, deletedCount };
    }

    default:
      throw new Error(`Hành động không được hỗ trợ: ${action}`);
  }
}

function emitNewLetterNotification(db, me, letterId, scope, title, isUrgent) {
  const prefix = isUrgent ? '🔥 [Khẩn thiết] ' : '';
  if (scope === 'personal') {
    addNotification(db, {
      recipientId: 'ALL',
      category: 'group',
      type: 'new_letter_personal',
      title: `${prefix}Thư nan đề Cá nhân (Ẩn danh) mới`,
      body: title
        ? `Một thành viên vừa gửi thư ẩn danh: "${title}"`
        : 'Một thành viên vừa gửi một thư nan đề ẩn danh vào Hộp thư Cá nhân.',
      refLetterId: letterId,
    });
  } else {
    const senderName = me.displayName || me.fullName;
    addNotification(db, {
      recipientId: 'ALL',
      category: 'group',
      type: 'new_letter_group',
      title: `${prefix}${senderName} vừa gửi thư Nhóm nhỏ`,
      body: title ? `"${title}"` : 'Hãy cùng đọc và hiệp ý cầu nguyện nhé.',
      refLetterId: letterId,
    });
  }
}

export function resetLocalDemoDb(customStorage) {
  getStorage(customStorage).removeItem(DB_KEY);
}
