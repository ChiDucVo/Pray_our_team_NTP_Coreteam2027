import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Eye,
  EyeOff,
  Hand,
  HeartHandshake,
  Home,
  Mail,
  MessageSquareHeart,
  Moon,
  PenLine,
  RefreshCw,
  Shield,
  Sun,
  UserCircle2,
} from 'lucide-react';
import CheckInView from './components/CheckInView.jsx';
import ComposeLetterView from './components/ComposeLetterView.jsx';
import GroupChatView from './components/GroupChatView.jsx';
import HomeView from './components/HomeView.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import MailboxView from './components/MailboxView.jsx';
import NotificationDrawer from './components/NotificationDrawer.jsx';
import OnboardingNicknameModal from './components/OnboardingNicknameModal.jsx';
import ProfileAndAdminView from './components/ProfileAndAdminView.jsx';
import {
  callApi,
  getGasApiUrl,
  getStoredTheme,
  getStoredToken,
  setStoredTheme,
  setStoredToken,
} from './services/api.js';
import {
  computeUnreadNavCounts,
  createEmptySeenState,
  formatBadgeCount,
  loadSeenNavState,
  markItemsAsSeen,
  saveSeenNavState,
} from './utils/unreadBadges.js';

export default function App() {
  const [theme, setTheme] = useState(getStoredTheme);
  const [booting, setBooting] = useState(true);
  const [appState, setAppState] = useState(null);
  const [activeNav, setActiveNav] = useState('home'); // 'home' | 'compose' | 'mailbox' | 'chat' | 'checkin' | 'profile' | 'admin'
  const [mailboxScope, setMailboxScope] = useState('personal');
  const [highlightLetterId, setHighlightLetterId] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [hideObserverNames, setHideObserverNames] = useState(false);
  const [toast, setToast] = useState('');
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [seenNavState, setSeenNavState] = useState(() => ({
    userId: '',
    state: createEmptySeenState(),
  }));

  const fetchSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);
  const pollingInFlightRef = useRef(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    setStoredTheme(theme);
  }, [theme]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  const refreshState = useCallback(async (quiet = true, { fromPoll = false } = {}) => {
    if (!getStoredToken()) {
      setAppState(null);
      setBooting(false);
      return;
    }
    if (fromPoll && pollingInFlightRef.current) {
      return;
    }
    const seq = ++fetchSeqRef.current;
    if (fromPoll) pollingInFlightRef.current = true;
    try {
      const res = await callApi('bootstrap');
      if (seq >= appliedSeqRef.current) {
        appliedSeqRef.current = seq;
        setAppState(res);
      }
    } catch (err) {
      if (!quiet) showToast(err.message);
      if (String(err.message).includes('Phiên đăng nhập')) {
        setStoredToken('');
        setAppState(null);
      }
    } finally {
      if (fromPoll) pollingInFlightRef.current = false;
      setBooting(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshState(true);
  }, [refreshState]);

  // Smart Polling: 2.5s in Chat, 6s on other views (check-ins, letters, comments), paused when tab hidden
  useEffect(() => {
    if (!appState?.user) return undefined;
    const intervalMs = activeNav === 'chat' ? 2500 : 6000;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshState(true, { fromPoll: true });
      }
    }, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshState(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [appState?.user, activeNav, refreshState]);

  // Immediately sync fresh data whenever user switches tabs
  useEffect(() => {
    if (appState?.user) {
      refreshState(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNav]);

  async function handleManualRefresh() {
    setManualRefreshing(true);
    try {
      await refreshState(false);
      showToast('Đã đồng bộ dữ liệu mới nhất ✨');
    } finally {
      setManualRefreshing(false);
    }
  }

  const currentUserId = appState?.user?.userId || '';
  const needsNicknameSetup = Boolean(appState?.user?.needsNicknameSetup);

  useEffect(() => {
    setSeenNavState({
      userId: currentUserId,
      state: loadSeenNavState(currentUserId),
    });
  }, [currentUserId]);

  const markCurrentNavSeen = useCallback(() => {
    if (!currentUserId || needsNicknameSetup) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (activeNav !== 'mailbox' && activeNav !== 'chat') return;

    const allLetters = (appState?.letters || []).filter((l) => !l.isDraft);
    const allChat = appState?.chatMessages || [];
    const activeLetterIds = allLetters.map((l) => l.letterId);
    const activeChatIds = allChat.map((m) => m.msgId);

    setSeenNavState((prev) => {
      const baseState =
        prev.userId === currentUserId ? prev.state : loadSeenNavState(currentUserId);
      const nextState =
        activeNav === 'mailbox'
          ? markItemsAsSeen(baseState, 'letterIds', allLetters, (l) => l.letterId)
          : markItemsAsSeen(baseState, 'chatIds', allChat, (m) => m.msgId);

      if (!nextState) return prev;
      saveSeenNavState(currentUserId, nextState, activeLetterIds, activeChatIds);
      return { userId: currentUserId, state: nextState };
    });
  }, [currentUserId, needsNicknameSetup, activeNav, appState?.letters, appState?.chatMessages]);

  useEffect(() => {
    markCurrentNavSeen();
    if (activeNav !== 'mailbox' && activeNav !== 'chat') return undefined;
    document.addEventListener('visibilitychange', markCurrentNavSeen);
    return () => document.removeEventListener('visibilitychange', markCurrentNavSeen);
  }, [activeNav, markCurrentNavSeen]);

  async function handleLoggedIn(loginRes) {
    setStoredToken(loginRes.token);
    await refreshState(false);
  }

  async function handleLogout() {
    try {
      await callApi('logout');
    } catch {
      // Ignore logout network error
    }
    setStoredToken('');
    setAppState(null);
    setActiveNav('home');
  }

  async function handleManualCheckIn(mood, note) {
    try {
      await callApi('manualCheckIn', { mood, note });
      await refreshState(true);
      showToast('Đã ghi nhận điểm danh hôm nay của bạn 🌸');
    } catch (err) {
      showToast(err.message || 'Không thể điểm danh lúc này.');
    }
  }

  const letterActions = {
    onTogglePrayer: async (letterId) => {
      try {
        await callApi('togglePrayer', { letterId });
        await refreshState(true);
      } catch (err) {
        showToast(err.message || 'Không thể cập nhật trạng thái cầu nguyện.');
      }
    },
    onToggleReaction: async (letterId, icon) => {
      try {
        await callApi('toggleReaction', { letterId, icon });
        await refreshState(true);
      } catch (err) {
        showToast(err.message || 'Không thể thả icon khích lệ.');
      }
    },
    onSendEncouragement: async (letterId, message, hideSenderName) => {
      try {
        await callApi('sendEncouragement', { letterId, message, hideSenderName });
        await refreshState(true);
        showToast('Đã gửi tin nhắn khích lệ riêng tới tác giả 💌');
      } catch (err) {
        showToast(err.message || 'Không thể gửi tin nhắn khích lệ.');
        throw err;
      }
    },
    onAddComment: async (letterId, content, asAnonymousAuthor) => {
      try {
        await callApi('addComment', { letterId, content, asAnonymousAuthor });
        await refreshState(true);
      } catch (err) {
        showToast(err.message || 'Không thể gửi bình luận.');
        throw err;
      }
    },
    onMarkAnswered: async (letterId) => {
      try {
        const res = await callApi('markLetterAnswered', { letterId });
        await refreshState(true);
        showToast(
          res.status === 'answered'
            ? 'Tạ ơn Chúa! Đã chuyển nan đề sang mục Lời chứng ✨'
            : 'Đã mở lại trạng thái cầu nguyện.'
        );
      } catch (err) {
        showToast(err.message || 'Không thể cập nhật trạng thái thư.');
      }
    },
    onDeleteLetter: async (letterId) => {
      if (!window.confirm('Bạn có chắc muốn xóa lá thư này?')) return;
      try {
        const action = appState?.user?.role === 'admin' ? 'adminDeleteLetter' : 'deleteMyLetter';
        await callApi(action, { letterId });
        await refreshState(true);
        showToast('Đã xóa lá thư.');
      } catch (err) {
        showToast(err.message || 'Không thể xóa lá thư.');
      }
    },
  };

  async function handleMarkNotificationsRead(category, notifId = '') {
    try {
      await callApi('markNotificationsRead', { category, notifId });
      await refreshState(true);
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật thông báo.');
    }
  }

  function handleOpenLetterFromNotification(letterId) {
    const target = appState?.letters?.find((l) => l.letterId === letterId);
    if (target) {
      setMailboxScope(target.scope);
    }
    setHighlightLetterId(letterId);
    setActiveNav('mailbox');
    setNotifOpen(false);
    setTimeout(() => {
      document.getElementById(`letter-${letterId}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 150);
  }

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-[var(--rose-tint)] text-[var(--rose-primary)]">
          <HeartHandshake className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium text-[var(--text-secondary)]">
          Đang mở Ngôi Nhà Cầu Nguyện...
        </p>
      </div>
    );
  }

  if (!appState?.user) {
    return (
      <LoginScreen
        onLoggedIn={handleLoggedIn}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
    );
  }

  const { user, settings, letters, chatMessages, memes, notifications, unreadCounts, checkIns, todayKey } =
    appState;
  const totalUnread = (unreadCounts?.personal || 0) + (unreadCounts?.group || 0);
  const myCheckedInToday = checkIns.some(
    (c) => c.userId === user.userId && c.dateKey === todayKey
  );
  const isAdmin = user.role === 'admin';
  const myLetters = letters.filter((l) => l.isMine);

  const effectiveSeenState =
    seenNavState.userId === user.userId ? seenNavState.state : loadSeenNavState(user.userId);
  const rawNavUnread = computeUnreadNavCounts({
    letters,
    chatMessages,
    seenState: effectiveSeenState,
  });
  const isTabVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  const navBadges = {
    mailbox:
      activeNav === 'mailbox' && !needsNicknameSetup && isTabVisible ? 0 : rawNavUnread.mailbox,
    chat: activeNav === 'chat' && !needsNicknameSetup && isTabVisible ? 0 : rawNavUnread.chat,
  };

  const navItems = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'compose', label: 'Tạo thư', icon: PenLine },
    {
      id: 'mailbox',
      label: 'Hộp thư',
      icon: Mail,
      badge: formatBadgeCount(navBadges.mailbox),
    },
    {
      id: 'chat',
      label: 'Chat tổng',
      icon: MessageSquareHeart,
      badge: formatBadgeCount(navBadges.chat),
    },
    { id: 'checkin', label: 'Điểm danh', icon: Hand },
    ...(isAdmin
      ? [{ id: 'admin', label: 'Admin', icon: Shield }]
      : [{ id: 'profile', label: 'Hồ sơ', icon: UserCircle2 }]),
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      {/* First-time Onboarding Modal (< 40 chars nickname + emoji/icon) */}
      {user.needsNicknameSetup && (
        <OnboardingNicknameModal
          user={user}
          onCompleted={() => {
            refreshState(true);
            showToast('Chào mừng bạn gia nhập Ngôi Nhà Cầu Nguyện 🌸');
          }}
        />
      )}

      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--border-soft)] bg-[var(--bg-card)] px-4 py-5 md:flex">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--rose-tint)] text-[var(--rose-primary)]">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-serif-letter text-base font-bold leading-tight text-[var(--text-primary)]">
              Pray For Our Team
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)]">Core Team 2027 🌸</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[var(--rose-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--rose-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge && (
                  <span
                    data-testid={`nav-badge-${item.id}`}
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none tabular-nums ${
                      active
                        ? 'bg-white/25 text-white ring-1 ring-white/40'
                        : 'bg-[var(--rose-primary)] text-white shadow-xs'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveNav('profile')}
              className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeNav === 'profile'
                  ? 'bg-[var(--rose-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--rose-primary)]'
              }`}
            >
              <UserCircle2 className="h-4 w-4 shrink-0" />
              <span>Hồ sơ cá nhân</span>
            </button>
          )}
        </nav>

        {/* User Footer Card */}
        <div className="mt-4 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: user.avatarColor }}
            >
              {(user.effectiveName?.[0] || '🌸').toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                {user.effectiveName}
              </p>
              <p className="truncate text-[10px] text-[var(--text-muted)]">
                @{user.username} • {getGasApiUrl() ? 'GAS Live' : 'Local Demo'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="md:pl-64">
        {/* Top Bar (with Notification Bell Button on first screen & everywhere) */}
        <header className="sticky top-0 z-20 border-b border-[var(--border-soft)] bg-[var(--bg-card)]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--rose-tint)] text-[var(--rose-primary)] md:hidden">
                <HeartHandshake className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[var(--text-primary)] sm:text-sm">
                  Xin chào, {user.effectiveName}
                </p>
                <p className="hidden text-[11px] text-[var(--text-secondary)] sm:block">
                  {myCheckedInToday
                    ? '✅ Bạn đã điểm danh hôm nay'
                    : '🌸 Đừng quên điểm danh & gửi nan đề hôm nay nhé'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Admin privacy toggle for team screen sharing */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setHideObserverNames((v) => !v)}
                  title="Ẩn/hiện tên người gửi thư ẩn danh khi họp nhóm hoặc share màn hình"
                  className={`hidden items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition sm:inline-flex ${
                    hideObserverNames
                      ? 'border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-secondary)]'
                      : 'border-[var(--admin-border)] bg-[var(--admin-bg)] text-[var(--admin-accent)]'
                  }`}
                >
                  {hideObserverNames ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{hideObserverNames ? 'Đang ẩn tên' : 'Người quan sát'}</span>
                </button>
              )}

              {/* Quick Check-in Status Pill */}
              <button
                type="button"
                onClick={() => setActiveNav('checkin')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  myCheckedInToday
                    ? 'bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                    : 'bg-[var(--rose-tint)] text-[var(--rose-primary)] hover:opacity-90'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {myCheckedInToday ? 'Đã điểm danh' : 'Điểm danh'}
                </span>
              </button>

              {/* Manual Sync / Refresh Button */}
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={manualRefreshing}
                className="rounded-full border border-[var(--border-soft)] bg-[var(--bg-main)] p-2 text-[var(--text-secondary)] hover:text-[var(--rose-primary)] disabled:opacity-60"
                title="Làm mới / Đồng bộ ngay"
              >
                <RefreshCw className={`h-4 w-4 ${manualRefreshing ? 'animate-spin' : ''}`} />
              </button>

              {/* Theme toggle */}
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="rounded-full border border-[var(--border-soft)] bg-[var(--bg-main)] p-2 text-[var(--text-secondary)] hover:text-[var(--rose-primary)]"
                title="Đổi giao diện Sáng / Đêm"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Notification Button 🔔 (Opens 2 tabs: Cá nhân & Cả nhóm) */}
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className="relative flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--rose-tint)] px-3 py-1.5 text-xs font-bold text-[var(--rose-primary)] transition hover:opacity-90"
                aria-label="Thông báo"
              >
                <Bell className="h-4 w-4" />
                <span className="hidden sm:inline">Thông báo</span>
                {totalUnread > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--rose-primary)] px-1.5 text-[10px] font-bold leading-none text-white tabular-nums">
                    {formatBadgeCount(totalUnread)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-6">
          {activeNav === 'home' && (
            <HomeView
              state={appState}
              hideObserverNames={hideObserverNames}
              onNavigate={(dest) => setActiveNav(dest)}
              onManualCheckIn={handleManualCheckIn}
              letterActions={letterActions}
            />
          )}

          {activeNav === 'compose' && (
            <ComposeLetterView
              myLetters={myLetters}
              onSaveLetter={async (payload) => {
                await callApi('saveLetter', payload);
                await refreshState(true);
              }}
              onDeleteLetter={letterActions.onDeleteLetter}
              onLetterSentRedirect={(scope) => {
                setMailboxScope(scope);
                setActiveNav('mailbox');
                showToast(
                  scope === 'personal'
                    ? 'Đã gửi thư vào Hộp thư Cá nhân (Ẩn danh) 🕊️'
                    : 'Đã gửi thư vào Hộp thư Nhóm nhỏ 💌'
                );
              }}
            />
          )}

          {activeNav === 'mailbox' && (
            <MailboxView
              letters={letters}
              currentUser={user}
              hideObserverNames={hideObserverNames}
              initialScope={mailboxScope}
              highlightLetterId={highlightLetterId}
              onNavigateCompose={() => setActiveNav('compose')}
              letterActions={letterActions}
            />
          )}

          {activeNav === 'chat' && (
            <GroupChatView
              messages={chatMessages}
              memes={memes}
              currentUser={user}
              settings={settings}
              onSendMessage={async (payload) => {
                await callApi('sendChatMessage', payload);
                await refreshState(true);
              }}
              onToggleReaction={async (msgId, emoji) => {
                try {
                  await callApi('toggleChatReaction', { msgId, emoji });
                  await refreshState(true);
                } catch (err) {
                  showToast(err.message || 'Không thể thả reaction.');
                }
              }}
              onAddMeme={async (payload) => {
                await callApi('addMeme', payload);
                await refreshState(true);
                showToast('Đã thêm meme mới vào kho chung 😄');
              }}
              onAdminDeleteMessage={async (msgId) => {
                try {
                  await callApi('adminDeleteChatMessage', { msgId });
                  await refreshState(true);
                } catch (err) {
                  showToast(err.message || 'Không thể xóa tin nhắn.');
                }
              }}
              onAdminDeleteMeme={async (memeId) => {
                try {
                  await callApi('adminDeleteMeme', { memeId });
                  await refreshState(true);
                } catch (err) {
                  showToast(err.message || 'Không thể xóa meme.');
                }
              }}
            />
          )}

          {activeNav === 'checkin' && (
            <CheckInView state={appState} onManualCheckIn={handleManualCheckIn} />
          )}

          {(activeNav === 'profile' || activeNav === 'admin') && (
            <ProfileAndAdminView
              state={appState}
              initialSection={activeNav}
              onProfileUpdated={() => refreshState(true)}
              onDataChanged={() => refreshState(true)}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-soft)] bg-[var(--bg-card)]/95 px-1 py-1.5 backdrop-blur-md md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold transition ${
                active ? 'text-[var(--rose-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-4 w-4" />
                {item.badge && (
                  <span
                    data-testid={`mobile-nav-badge-${item.id}`}
                    className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--rose-primary)] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-[var(--bg-card)] tabular-nums"
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Notification Drawer (Cá nhân & Cả nhóm) */}
      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        unreadCounts={unreadCounts}
        onMarkRead={handleMarkNotificationsRead}
        onOpenLetter={handleOpenLetterFromNotification}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-main)] shadow-lg md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
