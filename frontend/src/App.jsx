import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarCheck2,
  Check,
  Hand,
  HandHeart,
  Home,
  LogOut,
  Moon,
  PenLine,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import {
  callApi,
  clearAllAccountScopedLocalData,
  clearLegacyInsecureStorage,
  createMutationId,
  getStoredTheme,
  getStoredToken,
  isProductionBuild,
  setStoredTheme,
  setStoredToken,
} from './services/api.js';
import { sliceGraphemes } from './utils/text.js';
import { formatBadgeCount } from './utils/unreadBadges.js';
import CheckInView from './components/CheckInView.jsx';
import ComposeView from './components/ComposeView.jsx';
import GlobalSearchModal from './components/GlobalSearchModal.jsx';
import HomeView from './components/HomeView.jsx';
import JourneyView from './components/JourneyView.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import NotificationDrawer from './components/NotificationDrawer.jsx';
import OnboardingNicknameModal from './components/OnboardingNicknameModal.jsx';
import PostDetailModal from './components/PostDetailModal.jsx';
import PrayerFeedView from './components/PrayerFeedView.jsx';
import ProfileAndAdminView from './components/ProfileAndAdminView.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'compose', label: 'Chia sẻ', icon: PenLine },
  { id: 'prayer', label: 'Cầu nguyện', icon: HandHeart },
  { id: 'journey', label: 'Hành trình', icon: BookOpen },
  { id: 'checkin', label: 'Điểm danh', icon: CalendarCheck2 },
  { id: 'profile', label: 'Hồ sơ', icon: User },
];

const DELTA_POLL_INTERVAL_MS = 6000;

function applyPostListPatch(list, postId, patchedPost, prependIfMissing = false) {
  if (!Array.isArray(list)) return [];
  if (patchedPost === null) {
    return list.filter((p) => p.postId !== postId);
  }
  let found = false;
  const next = list.map((p) => {
    if (p.postId === postId) {
      found = true;
      return patchedPost;
    }
    return p;
  });
  if (!found && prependIfMissing) {
    return [patchedPost, ...next];
  }
  return next;
}

function getLatestReactionsCounts(reactionCounts, oldReaction, newReaction) {
  const counts = { ...(reactionCounts || {}) };
  if (oldReaction && counts[oldReaction]) {
    counts[oldReaction] = Math.max(0, Number(counts[oldReaction]) - 1);
    if (counts[oldReaction] === 0) delete counts[oldReaction];
  }
  if (newReaction) {
    counts[newReaction] = Number(counts[newReaction] || 0) + 1;
  }
  return counts;
}

export default function App() {
  const [theme, setTheme] = useState(() => getStoredTheme());
  const [token, setToken] = useState(() => {
    clearLegacyInsecureStorage();
    return getStoredToken();
  });

  const [appState, setAppState] = useState(null);
  const [loadingBoot, setLoadingBoot] = useState(Boolean(getStoredToken()));
  const [bootError, setBootError] = useState('');

  const [activeNav, setActiveNav] = useState('home');
  const [journeyInitialTab, setJourneyInitialTab] = useState('prayers');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [detailPostId, setDetailPostId] = useState('');
  const [detailOpenAnswered, setDetailOpenAnswered] = useState(false);

  // Optimistic overlay map shared across Home, PrayerFeed, Journey & Profile lists
  const [postOverrides, setPostOverrides] = useState({});
  // Bumped only when list membership changes or remote sync brings post/bookmark/member updates
  const [feedRevisionKey, setFeedRevisionKey] = useState('init');

  // Pending indicators & connectivity
  const [checkInPending, setCheckInPending] = useState(false);
  const [refreshingSync, setRefreshingSync] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [syncWarning, setSyncWarning] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Concurrency guards
  const sessionGenRef = useRef(0);
  const stateRef = useRef(null);
  const overridesRef = useRef({});
  const mutationSeqRef = useRef({});
  const pollInFlightRef = useRef(false);
  const bootingTokenRef = useRef('');
  const errorStreakRef = useRef(0);
  const seenNotifIdsRef = useRef(new Set());
  const initialSeenLoadedRef = useRef(false);

  useEffect(() => {
    stateRef.current = appState;
  }, [appState]);

  useEffect(() => {
    overridesRef.current = postOverrides;
  }, [postOverrides]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    setStoredTheme(theme);
  }, [theme]);

  const showToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Listen for Service Worker updates (non-destructive banner)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (ev) => {
      if (ev.data?.type === 'SW_UPDATED') {
        setSwUpdateReady(true);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // Online / Offline listeners & Cmd/Ctrl+K search shortcut
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setSyncWarning(false);
    };
    const handleOffline = () => setIsOffline(true);
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (stateRef.current?.user) {
          e.preventDefault();
          setSearchOpen((v) => !v);
        }
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const seedSeenNotifications = useCallback((notificationsObj) => {
    const all = notificationsObj?.all || [];
    for (const n of all) {
      if (n.notifId) seenNotifIdsRef.current.add(n.notifId);
    }
    initialSeenLoadedRef.current = true;
  }, []);

  const notifyNewDeltaEvents = useCallback(
    (notificationsObj) => {
      const all = notificationsObj?.all || [];
      if (!initialSeenLoadedRef.current) {
        seedSeenNotifications(notificationsObj);
        return;
      }
      const freshUnread = all.filter(
        (n) => n.notifId && !seenNotifIdsRef.current.has(n.notifId) && !n.isRead
      );
      for (const n of all) {
        if (n.notifId) seenNotifIdsRef.current.add(n.notifId);
      }
      if (freshUnread.length === 1) {
        showToast(freshUnread[0].title, 'info');
      } else if (freshUnread.length > 1) {
        showToast(
          `${freshUnread[0].title} (+${freshUnread.length - 1} cập nhật mới)`,
          'info'
        );
      }
    },
    [seedSeenNotifications, showToast]
  );

  // Full bootstrap loader (login, initial boot, or explicit recovery)
  const loadBootstrap = useCallback(
    async (silent = false) => {
      if (!token) {
        setLoadingBoot(false);
        setAppState(null);
        return;
      }
      if (!silent && bootingTokenRef.current === token) {
        return;
      }
      bootingTokenRef.current = token;
      const genAtStart = sessionGenRef.current;
      const hadSession = Boolean(stateRef.current);
      if (!silent && !hadSession) setLoadingBoot(true);
      setBootError('');
      try {
        const res = await callApi('bootstrap', { limit: 15 }, { token, timeoutMs: 35000 });
        if (genAtStart !== sessionGenRef.current) return;
        seedSeenNotifications(res.notifications);
        setPostOverrides({});
        setAppState({
          ...res,
          theme,
        });
        setFeedRevisionKey(JSON.stringify(res.revisions || {}));
        errorStreakRef.current = 0;
        setSyncWarning(false);
      } catch (err) {
        if (genAtStart !== sessionGenRef.current) return;
        const msg = err.message || 'Không thể tải dữ liệu ứng dụng.';
        if (/Phiên đăng nhập|chưa đăng nhập|tạm ngưng/i.test(msg)) {
          const prevUid = stateRef.current?.user?.userId;
          setStoredToken('');
          setToken('');
          setAppState(null);
          if (prevUid) clearAllAccountScopedLocalData(prevUid);
          if (hadSession) showToast(msg, 'error');
        } else {
          setBootError(msg);
          if (silent) setSyncWarning(true);
        }
      } finally {
        if (bootingTokenRef.current === token) bootingTokenRef.current = '';
        if (genAtStart === sessionGenRef.current) setLoadingBoot(false);
      }
    },
    [token, theme, seedSeenNotifications, showToast]
  );

  useEffect(() => {
    if (token) {
      loadBootstrap(false);
    } else {
      setAppState(null);
      setLoadingBoot(false);
    }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Delta Sync Smart Polling (near-realtime without full bootstrap or page reset)
  const runDeltaSync = useCallback(
    async (manual = false) => {
      const cur = stateRef.current;
      if (!token || !cur?.user || pollInFlightRef.current) return;
      if (!manual && typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const genAtStart = sessionGenRef.current;
      pollInFlightRef.current = true;
      if (manual) setRefreshingSync(true);

      try {
        const res = await callApi(
          'syncDelta',
          { sinceRevisions: cur.revisions || {}, loadedPostLimit: 15 },
          { token, timeoutMs: 15000 }
        );
        if (genAtStart !== sessionGenRef.current) return;
        errorStreakRef.current = 0;
        setSyncWarning(false);

        if (res.changed) {
          if (res.notifications) {
            notifyNewDeltaEvents(res.notifications);
          }

          setAppState((prev) => {
            if (!prev) return prev;
            const nextPosts = res.posts || prev.posts;
            return {
              ...prev,
              todayKey: res.todayKey || prev.todayKey,
              revisions: res.revisions || prev.revisions,
              settings: res.settings || prev.settings,
              members: res.members || prev.members,
              todayDevotion: res.todayDevotion || prev.todayDevotion,
              checkIns: res.checkIns || prev.checkIns,
              notifications: res.notifications || prev.notifications,
              unreadCounts: res.unreadCounts || prev.unreadCounts,
              dashboardStats: res.dashboardStats || prev.dashboardStats,
              posts: nextPosts,
            };
          });

          // Clear stale overrides ONLY for posts updated remotely in delta payload
          if (res.posts || res.deletedPostIds) {
            setPostOverrides((prev) => {
              const copy = { ...prev };
              for (const p of res.posts || []) {
                copy[p.postId] = p;
              }
              for (const delId of res.deletedPostIds || []) {
                copy[delId] = null;
              }
              return copy;
            });
          }

          const dom = res.changedDomains || [];
          const feedDomains = ['posts', 'prayers', 'reactions', 'comments', 'bookmarks'];
          if (dom.some((d) => feedDomains.includes(d))) {
            setFeedRevisionKey(JSON.stringify(res.revisions || {}));
          }
        }
      } catch (err) {
        if (genAtStart !== sessionGenRef.current) return;
        const msg = err.message || '';
        if (/Phiên đăng nhập|chưa đăng nhập|tạm ngưng/i.test(msg)) {
          const prevUid = cur.user?.userId;
          sessionGenRef.current += 1;
          setStoredToken('');
          setToken('');
          setAppState(null);
          if (prevUid) clearAllAccountScopedLocalData(prevUid);
          showToast(msg, 'error');
        } else {
          errorStreakRef.current += 1;
          if (errorStreakRef.current >= 2) setSyncWarning(true);
          if (manual) showToast(msg || 'Không thể đồng bộ lúc này.', 'error');
        }
      } finally {
        pollInFlightRef.current = false;
        if (manual) setRefreshingSync(false);
      }
    },
    [token, notifyNewDeltaEvents, showToast]
  );

  // Foreground smart timer + immediate sync on focus / visibility / reconnect
  useEffect(() => {
    if (!token || !appState?.user) return undefined;
    let timerId = null;

    const scheduleNext = () => {
      const backoff =
        errorStreakRef.current > 0
          ? Math.min(20000, DELTA_POLL_INTERVAL_MS * Math.pow(2, errorStreakRef.current))
          : DELTA_POLL_INTERVAL_MS;
      timerId = setTimeout(async () => {
        await runDeltaSync(false);
        scheduleNext();
      }, backoff);
    };
    scheduleNext();

    const triggerNow = () => {
      if (document.visibilityState === 'visible') runDeltaSync(false);
    };
    window.addEventListener('focus', triggerNow);
    window.addEventListener('online', triggerNow);
    document.addEventListener('visibilitychange', triggerNow);

    return () => {
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('focus', triggerNow);
      window.removeEventListener('online', triggerNow);
      document.removeEventListener('visibilitychange', triggerNow);
    };
  }, [token, Boolean(appState?.user), runDeltaSync]);

  // Helpers to merge canonical server post into state & overrides without full bootstrap
  const applyPostCanonical = useCallback(
    (postId, postObj, revisions, structuralChange = false) => {
      setPostOverrides((prev) => ({ ...prev, [postId]: postObj }));
      setAppState((prev) => {
        if (!prev) return prev;
        let nextDrafts = prev.myDrafts || [];
        if (postObj === null) {
          nextDrafts = nextDrafts.filter((d) => d.postId !== postId);
        } else if (postObj.isDraft && postObj.isMine) {
          nextDrafts = applyPostListPatch(nextDrafts, postId, postObj, true);
        } else {
          nextDrafts = nextDrafts.filter((d) => d.postId !== postId);
        }
        return {
          ...prev,
          posts:
            postObj === null
              ? applyPostListPatch(prev.posts, postId, null, false)
              : postObj.isDraft
              ? applyPostListPatch(prev.posts, postId, null, false)
              : applyPostListPatch(prev.posts, postId, postObj, structuralChange),
          myDrafts: nextDrafts,
          revisions: revisions || prev.revisions,
        };
      });
      if (structuralChange) {
        setFeedRevisionKey(JSON.stringify(revisions || Date.now()));
      }
    },
    []
  );

  // Locate current snapshot of a post for instant Optimistic UI
  const findKnownPost = useCallback((postId) => {
    if (overridesRef.current[postId] !== undefined) return overridesRef.current[postId];
    return (
      stateRef.current?.posts?.find((p) => p.postId === postId) ||
      stateRef.current?.myDrafts?.find((p) => p.postId === postId) ||
      null
    );
  }, []);

  const nextSeq = (key) => {
    const val = (mutationSeqRef.current[key] || 0) + 1;
    mutationSeqRef.current[key] = val;
    return val;
  };

  // Manual Check-In (Optimistic UI + Idempotent Mutation)
  const handleManualCheckIn = useCallback(
    async (mood, note) => {
      const cur = stateRef.current;
      if (!cur?.user) return;
      const genAtStart = sessionGenRef.current;
      const seq = nextSeq('checkin');
      const prevCheckIns = cur.checkIns || [];
      const prevStats = cur.dashboardStats;
      const todayKey = cur.todayKey;

      const existingIdx = prevCheckIns.findIndex(
        (c) => c.userId === cur.user.userId && c.dateKey === todayKey
      );
      const optimisticItem = {
        checkInId: existingIdx >= 0 ? prevCheckIns[existingIdx].checkInId : `opt_${Date.now()}`,
        userId: cur.user.userId,
        dateKey: todayKey,
        mood,
        note: String(note || '').trim(),
        checkedInAt: new Date().toISOString(),
      };
      const optimisticList =
        existingIdx >= 0
          ? prevCheckIns.map((c, idx) => (idx === existingIdx ? optimisticItem : c))
          : [optimisticItem, ...prevCheckIns];

      setCheckInPending(true);
      setAppState((prev) =>
        prev
          ? {
              ...prev,
              checkIns: optimisticList,
              dashboardStats:
                existingIdx === -1 && prev.dashboardStats
                  ? {
                      ...prev.dashboardStats,
                      checkedInToday: Number(prev.dashboardStats.checkedInToday || 0) + 1,
                    }
                  : prev.dashboardStats,
            }
          : prev
      );

      try {
        const res = await callApi('manualCheckIn', {
          mood,
          note,
          clientMutationId: createMutationId(),
        });
        if (genAtStart !== sessionGenRef.current || mutationSeqRef.current.checkin !== seq) return;
        setAppState((prev) =>
          prev
            ? {
                ...prev,
                todayKey: res.dateKey || prev.todayKey,
                checkIns: res.checkIns || optimisticList,
                revisions: res.revisions || prev.revisions,
              }
            : prev
        );
        showToast(
          res.updated
            ? 'Đã cập nhật tâm trạng điểm danh hôm nay.'
            : 'Đã điểm danh hôm nay & đồng bộ với cả nhóm 🌸',
          'success'
        );
      } catch (err) {
        if (genAtStart !== sessionGenRef.current || mutationSeqRef.current.checkin !== seq) return;
        setAppState((prev) =>
          prev ? { ...prev, checkIns: prevCheckIns, dashboardStats: prevStats } : prev
        );
        showToast(err.message || 'Không thể điểm danh. Đã khôi phục trạng thái.', 'error');
      } finally {
        if (genAtStart === sessionGenRef.current) setCheckInPending(false);
      }
    },
    [showToast]
  );

  // Notifications Read (Optimistic UI)
  const handleMarkNotificationsRead = useCallback(
    async (category = 'all', notifId = '') => {
      const cur = stateRef.current;
      if (!cur) return;
      const genAtStart = sessionGenRef.current;
      const prevNotifs = cur.notifications;
      const prevCounts = cur.unreadCounts;

      const patchList = (arr) =>
        (arr || []).map((n) => {
          const match = notifId ? n.notifId === notifId : category === 'all' || n.category === category;
          return match ? { ...n, isRead: true } : n;
        });

      const nextAll = patchList(prevNotifs?.all);
      const nextPersonal = nextAll.filter((n) => n.category === 'personal');
      const nextGroup = nextAll.filter((n) => n.category === 'group');
      setAppState((prev) =>
        prev
          ? {
              ...prev,
              notifications: { all: nextAll, personal: nextPersonal, group: nextGroup },
              unreadCounts: {
                all: nextAll.filter((n) => !n.isRead).length,
                personal: nextPersonal.filter((n) => !n.isRead).length,
                group: nextGroup.filter((n) => !n.isRead).length,
              },
            }
          : prev
      );

      try {
        const res = await callApi('markNotificationsRead', {
          category,
          notifId,
          clientMutationId: createMutationId(),
        });
        if (genAtStart !== sessionGenRef.current) return;
        setAppState((prev) =>
          prev
            ? {
                ...prev,
                notifications: res.notifications || prev.notifications,
                unreadCounts: res.unreadCounts || prev.unreadCounts,
              }
            : prev
        );
      } catch {
        if (genAtStart !== sessionGenRef.current) return;
        setAppState((prev) =>
          prev ? { ...prev, notifications: prevNotifs, unreadCounts: prevCounts } : prev
        );
      }
    },
    []
  );

  // Post Actions Object (passed cleanly to HomeView, PrayerFeedView, JourneyView, ProfileAndAdminView, PostDetailModal)
  const postActions = useMemo(() => {
    const resolvePost = (p) => {
      if (!p) return null;
      const ov = postOverrides[p.postId];
      if (ov === null) return null;
      return ov || p;
    };

    const onTogglePrayer = async (postId, desiredState) => {
      const gen = sessionGenRef.current;
      const seq = nextSeq(`pray_${postId}`);
      const prevSnap = findKnownPost(postId);
      if (prevSnap) {
        const delta = Boolean(desiredState) === Boolean(prevSnap.hasPrayed) ? 0 : desiredState ? 1 : -1;
        const opt = {
          ...prevSnap,
          hasPrayed: Boolean(desiredState),
          prayerCount: Math.max(0, Number(prevSnap.prayerCount || 0) + delta),
        };
        applyPostCanonical(postId, opt, undefined, false);
      }
      try {
        const res = await callApi('togglePrayer', {
          postId,
          desiredState: Boolean(desiredState),
          clientMutationId: createMutationId(),
        });
        if (gen !== sessionGenRef.current || mutationSeqRef.current[`pray_${postId}`] !== seq) {
          return res.post;
        }
        if (res.post) applyPostCanonical(postId, res.post, res.revisions, false);
        return res.post;
      } catch (err) {
        if (gen === sessionGenRef.current && mutationSeqRef.current[`pray_${postId}`] === seq && prevSnap) {
          applyPostCanonical(postId, prevSnap, undefined, false);
        }
        showToast(err.message || 'Không thể cập nhật hiệp ý.', 'error');
        return null;
      }
    };

    const onToggleThanks = async (postId, desiredState) => {
      const gen = sessionGenRef.current;
      const seq = nextSeq(`thanks_${postId}`);
      const prevSnap = findKnownPost(postId);
      if (prevSnap) {
        const delta =
          Boolean(desiredState) === Boolean(prevSnap.hasJoinedThanks) ? 0 : desiredState ? 1 : -1;
        const opt = {
          ...prevSnap,
          hasJoinedThanks: Boolean(desiredState),
          thanksCount: Math.max(0, Number(prevSnap.thanksCount || 0) + delta),
        };
        applyPostCanonical(postId, opt, undefined, false);
      }
      try {
        const res = await callApi('toggleThanksgivingParticipation', {
          postId,
          desiredState: Boolean(desiredState),
          clientMutationId: createMutationId(),
        });
        if (gen !== sessionGenRef.current || mutationSeqRef.current[`thanks_${postId}`] !== seq) {
          return res.post;
        }
        if (res.post) applyPostCanonical(postId, res.post, res.revisions, false);
        return res.post;
      } catch (err) {
        if (gen === sessionGenRef.current && mutationSeqRef.current[`thanks_${postId}`] === seq && prevSnap) {
          applyPostCanonical(postId, prevSnap, undefined, false);
        }
        showToast(err.message || 'Không thể cập nhật cùng cảm tạ.', 'error');
        return null;
      }
    };

    const onSetReaction = async (postId, icon) => {
      const gen = sessionGenRef.current;
      const seq = nextSeq(`react_${postId}`);
      const prevSnap = findKnownPost(postId);
      if (prevSnap) {
        const opt = {
          ...prevSnap,
          myReaction: icon || '',
          reactionCounts: getLatestReactionsCounts(prevSnap.reactionCounts, prevSnap.myReaction, icon),
        };
        applyPostCanonical(postId, opt, undefined, false);
      }
      try {
        const res = await callApi('setReaction', {
          postId,
          icon: icon || '',
          clientMutationId: createMutationId(),
        });
        if (gen !== sessionGenRef.current || mutationSeqRef.current[`react_${postId}`] !== seq) {
          return res.post;
        }
        if (res.post) applyPostCanonical(postId, res.post, res.revisions, false);
        return res.post;
      } catch (err) {
        if (gen === sessionGenRef.current && mutationSeqRef.current[`react_${postId}`] === seq && prevSnap) {
          applyPostCanonical(postId, prevSnap, undefined, false);
        }
        showToast(err.message || 'Không thể thả cảm xúc.', 'error');
        return null;
      }
    };

    const onToggleBookmark = async (postId, desiredState) => {
      const gen = sessionGenRef.current;
      const seq = nextSeq(`bm_${postId}`);
      const prevSnap = findKnownPost(postId);
      if (prevSnap) {
        applyPostCanonical(postId, { ...prevSnap, isBookmarked: Boolean(desiredState) }, undefined, false);
      }
      try {
        const res = await callApi('toggleBookmark', {
          postId,
          desiredState: Boolean(desiredState),
          clientMutationId: createMutationId(),
        });
        if (gen !== sessionGenRef.current || mutationSeqRef.current[`bm_${postId}`] !== seq) return;
        showToast(
          res.isBookmarked ? 'Đã lưu vào Sổ cầu nguyện cá nhân 🔖' : 'Đã bỏ lưu khỏi Sổ cá nhân.',
          'info'
        );
        if (res.revisions) {
          setAppState((prev) => (prev ? { ...prev, revisions: res.revisions } : prev));
        }
      } catch (err) {
        if (gen === sessionGenRef.current && mutationSeqRef.current[`bm_${postId}`] === seq && prevSnap) {
          applyPostCanonical(postId, prevSnap, undefined, false);
        }
        showToast(err.message || 'Không thể lưu bài viết.', 'error');
      }
    };

    const onAddComment = async (postId, content, parentCommentId = '', asAnonymousAuthor = false) => {
      const me = stateRef.current?.user;
      const prevSnap = findKnownPost(postId);
      if (prevSnap && me) {
        const isAnonReply = Boolean(asAnonymousAuthor && prevSnap.anonymous && prevSnap.isMine);
        const tempCmt = {
          id: `opt_cmt_${Date.now()}`,
          parentCommentId: parentCommentId || '',
          content,
          authorLabel: isAnonReply
            ? 'Tác giả ẩn danh 🕊️'
            : me.displayName || me.fullName,
          authorAvatarColor: isAnonReply ? '#74649B' : me.avatarColor,
          isAnonAuthorReply: isAnonReply,
          isMine: true,
          createdAt: new Date().toISOString(),
        };
        applyPostCanonical(
          postId,
          {
            ...prevSnap,
            commentCount: Number(prevSnap.commentCount || 0) + 1,
            comments: [...(prevSnap.comments || []), tempCmt],
          },
          undefined,
          false
        );
      }
      try {
        const res = await callApi('addComment', {
          postId,
          content,
          parentCommentId,
          asAnonymousAuthor,
          clientMutationId: createMutationId(),
        });
        if (res.post) applyPostCanonical(postId, res.post, res.revisions, false);
        return res.post;
      } catch (err) {
        if (prevSnap) applyPostCanonical(postId, prevSnap, undefined, false);
        showToast(err.message || 'Không thể gửi bình luận.', 'error');
        throw err;
      }
    };

    const onEditComment = async (postId, commentId, content) => {
      try {
        const res = await callApi('editComment', {
          commentId,
          content,
          clientMutationId: createMutationId(),
        });
        const detail = await callApi('getPostDetail', { postId });
        if (detail.post) applyPostCanonical(postId, detail.post, res.revisions, false);
        return detail.post;
      } catch (err) {
        showToast(err.message || 'Không thể sửa bình luận.', 'error');
        return null;
      }
    };

    const onDeleteComment = async (postId, commentId) => {
      try {
        const res = await callApi('deleteComment', {
          commentId,
          clientMutationId: createMutationId(),
        });
        const detail = await callApi('getPostDetail', { postId });
        if (detail.post) applyPostCanonical(postId, detail.post, res.revisions, false);
        return detail.post;
      } catch (err) {
        showToast(err.message || 'Không thể xóa bình luận.', 'error');
        return null;
      }
    };

    const onSendEncouragement = async (postId, message, hideSenderName) => {
      try {
        await callApi('sendEncouragement', {
          postId,
          message,
          hideSenderName: Boolean(hideSenderName),
          clientMutationId: createMutationId(),
        });
        showToast('Đã gửi lời khích lệ riêng tư đến tác giả 💌', 'success');
        const detail = await callApi('getPostDetail', { postId });
        if (detail.post) applyPostCanonical(postId, detail.post, undefined, false);
        return detail.post;
      } catch (err) {
        showToast(err.message || 'Không thể gửi lời khích lệ.', 'error');
        throw err;
      }
    };

    const onAddPrayerUpdate = async (postId, content) => {
      try {
        const res = await callApi('addPrayerUpdate', {
          postId,
          content,
          clientMutationId: createMutationId(),
        });
        if (res.post) applyPostCanonical(postId, res.post, res.revisions, false);
        showToast('Đã cập nhật hành trình nan đề.', 'success');
        return res.post;
      } catch (err) {
        showToast(err.message || 'Không thể thêm nhật ký.', 'error');
        return null;
      }
    };

    const onChangePrayerStatus = async (postId, status, opts = {}) => {
      try {
        const res = await callApi('changePrayerStatus', {
          postId,
          status,
          ...opts,
          clientMutationId: createMutationId(),
        });
        if (res.post) {
          applyPostCanonical(postId, res.post, res.revisions, true);
          if (res.linkedThanksgivingId) {
            const linked = await callApi('getPostDetail', { postId: res.linkedThanksgivingId });
            if (linked.post) applyPostCanonical(linked.post.postId, linked.post, res.revisions, true);
          }
        }
        showToast(
          status === 'answered'
            ? 'Tạ ơn Chúa! Đã xác nhận nan đề được nhậm lời ✨'
            : 'Đã cập nhật trạng thái nan đề.',
          'success'
        );
        return res.post;
      } catch (err) {
        showToast(err.message || 'Không thể đổi trạng thái.', 'error');
        throw err;
      }
    };

    const onDeletePost = async (postId, postSnapArg = null) => {
      const prevSnap = findKnownPost(postId) || postSnapArg || null;
      const isAdminDeletingOther = Boolean(
        stateRef.current?.user?.role === 'admin' && prevSnap?.isMine !== true
      );
      applyPostCanonical(postId, null, undefined, true);
      try {
        const res = await callApi(isAdminDeletingOther ? 'adminDeletePost' : 'deletePost', {
          postId,
          clientMutationId: createMutationId(),
        });
        if (res.revisions) {
          setAppState((prev) => (prev ? { ...prev, revisions: res.revisions } : prev));
        }
        showToast('Đã xóa bài viết.', 'info');
      } catch (err) {
        if (prevSnap) applyPostCanonical(postId, prevSnap, undefined, true);
        showToast(err.message || 'Không thể xóa bài viết.', 'error');
      }
    };

    const onOpenDetail = (postId) => {
      setDetailOpenAnswered(false);
      setDetailPostId(postId);
    };

    const onOpenAnsweredModal = (post) => {
      setDetailOpenAnswered(true);
      setDetailPostId(post.postId);
    };

    return {
      resolvePost,
      onTogglePrayer,
      onToggleThanks,
      onSetReaction,
      onToggleBookmark,
      onAddComment,
      onEditComment,
      onDeleteComment,
      onSendEncouragement,
      onAddPrayerUpdate,
      onChangePrayerStatus,
      onDeletePost,
      onOpenDetail,
      onOpenAnsweredModal,
    };
  }, [postOverrides, findKnownPost, applyPostCanonical, showToast]);

  // Composer Save / Publish handler
  const handleSavePost = useCallback(
    async (payload) => {
      const res = await callApi('savePost', {
        ...payload,
        clientMutationId: createMutationId(),
      });
      if (res.post) {
        applyPostCanonical(res.post.postId, res.post, res.revisions, true);
        showToast(
          res.post.isDraft
            ? 'Đã lưu nháp riêng tư.'
            : res.post.postType === 'thanksgiving'
            ? 'Đã xuất bản lời cảm tạ mới ✨'
            : 'Đã gửi nan đề cầu nguyện đến Core Team 🙏',
          'success'
        );
      }
      return res.post;
    },
    [applyPostCanonical, showToast]
  );

  const handleNavigate = useCallback((dest, opts = {}) => {
    if (dest === 'journey' && opts.tab) {
      setJourneyInitialTab(opts.tab);
    }
    setActiveNav(dest);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  function handleLogout() {
    const uid = appState?.user?.userId;
    const prevTok = token;
    sessionGenRef.current += 1;
    bootingTokenRef.current = '';
    pollInFlightRef.current = false;
    stateRef.current = null;
    setStoredToken('');
    setToken('');
    setAppState(null);
    setBootError('');
    setPostOverrides({});
    setDrawerOpen(false);
    setSearchOpen(false);
    setDetailPostId('');
    setActiveNav('home');
    initialSeenLoadedRef.current = false;
    seenNotifIdsRef.current.clear();
    if (uid) clearAllAccountScopedLocalData(uid);
    if (prevTok) {
      callApi('logout', {}, { token: prevTok }).catch(() => {});
    }
  }

  function handleLoggedIn(loginPayload) {
    const newToken =
      typeof loginPayload === 'string'
        ? loginPayload
        : String(loginPayload?.token || '').trim();
    if (!newToken || newToken === '[object Object]') {
      showToast('Không nhận được phiên đăng nhập hợp lệ.', 'error');
      return;
    }
    sessionGenRef.current += 1;
    initialSeenLoadedRef.current = false;
    seenNotifIdsRef.current.clear();
    setStoredToken(newToken);
    setToken(newToken);
  }

  // Derived data for Home / Compose / Header
  const currentUser = appState?.user || null;
  const resolvedPosts = useMemo(() => {
    const list = appState?.posts || [];
    return list.map((p) => postActions.resolvePost(p)).filter(Boolean);
  }, [appState?.posts, postActions]);

  const myDrafts = appState?.myDrafts || [];
  const myPosts = useMemo(
    () => resolvedPosts.filter((p) => p.isMine),
    [resolvedPosts]
  );

  const myTodayCheckedIn = Boolean(
    currentUser &&
      (appState?.checkIns || []).some(
        (c) => c.userId === currentUser.userId && c.dateKey === appState?.todayKey
      )
  );

  if (!token) {
    return (
      <>
        <LoginScreen
          onLoggedIn={handleLoggedIn}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />
        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="pointer-events-none fixed right-3 bottom-4 z-50 flex max-w-xs flex-col gap-2 sm:right-5"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-start justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
                  t.type === 'error'
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                }`}
              >
                <span className="leading-snug">{t.message}</span>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  className="shrink-0 opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  if (loadingBoot && !appState) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-main)] p-6 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--rose-primary)] text-2xl text-white shadow-md">
          🌸
        </div>
        <p className="font-serif-letter text-lg font-bold text-[var(--text-primary)]">
          Pray For Our Team 2027
        </p>
        <p className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--rose-primary)]" />
          Đang đồng bộ không gian cầu nguyện...
        </p>
      </div>
    );
  }

  if (bootError && !appState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] p-5">
        <div className="card-sanctuary max-w-md space-y-4 rounded-3xl p-6 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="font-serif-letter text-lg font-bold text-[var(--text-primary)]">
            Không thể kết nối máy chủ Core Team
          </h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{bootError}</p>
          {isProductionBuild() && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Ứng dụng giữ nguyên dữ liệu máy chủ (không tự động chuyển sang chế độ giả lập để tránh mất dữ liệu).
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => loadBootstrap(false)}
              className="btn-rose rounded-2xl px-5 py-2.5 text-xs font-semibold"
            >
              Thử kết nối lại
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-2xl border border-[var(--border-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!appState || !currentUser) return null;

  const badgeText = formatBadgeCount(appState.unreadCounts?.all || 0);

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)]">
      {/* Nickname Onboarding Modal */}
      {currentUser.needsNicknameSetup && (
        <OnboardingNicknameModal
          user={currentUser}
          onCompleted={(updatedUser) => {
            setAppState((prev) =>
              prev ? { ...prev, user: updatedUser } : prev
            );
            loadBootstrap(true);
          }}
        />
      )}

      {/* Service Worker Update Banner */}
      {swUpdateReady && (
        <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3 bg-[var(--rose-primary)] px-4 py-2 text-xs font-semibold text-white">
          <span>✨ Đã có bản cập nhật mới cho ứng dụng.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-white px-3 py-1 text-[11px] font-bold text-[var(--rose-primary)]"
          >
            Tải lại ngay
          </button>
        </div>
      )}

      {/* Offline / Reconnecting Banner */}
      {(isOffline || syncWarning) && (
        <div className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-1.5 text-[11px] font-semibold text-amber-900">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isOffline
              ? 'Bạn đang ngoại tuyến. Một số thay đổi sẽ cần kết nối mạng để đồng bộ với cả nhóm.'
              : 'Kết nối đồng bộ tạm chậm, ứng dụng sẽ tự động thử lại...'}
          </span>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-soft)] bg-[var(--bg-card)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          {/* Left: Brand & Greeting */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--rose-primary)] text-base text-white shadow-xs">
              🌸
            </div>
            <div className="min-w-0">
              <p className="truncate font-serif-letter text-sm font-bold text-[var(--text-primary)]">
                Pray For Our Team
              </p>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {currentUser.displayName || currentUser.fullName}
              </p>
            </div>
          </button>

          {/* Right Action Bar */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('checkin')}
              title={myTodayCheckedIn ? 'Đã điểm danh hôm nay' : 'Bấm điểm danh hôm nay'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                myTodayCheckedIn
                  ? 'bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                  : 'border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
              }`}
            >
              {myTodayCheckedIn ? <Check className="h-3.5 w-3.5" /> : <Hand className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">
                {myTodayCheckedIn ? 'Đã điểm danh' : 'Điểm danh'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Tìm kiếm thông minh"
              title="Tìm kiếm thông minh (Ctrl+K)"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] sm:px-3"
            >
              <Search className="h-4 w-4" />
              <span className="hidden lg:inline">Tìm kiếm</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Thông báo"
              className="relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
            >
              <Bell className="h-4 w-4" />
              {badgeText && (
                <span className="absolute -top-1 -right-1 rounded-full bg-[var(--rose-primary)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {badgeText}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => runDeltaSync(true)}
              disabled={refreshingSync}
              aria-label="Làm mới đồng bộ"
              title="Đồng bộ ngay"
              className="hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] sm:inline-flex"
            >
              <RefreshCw className={`h-4 w-4 ${refreshingSync ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Chuyển chế độ Sáng/Tối"
              className="hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] md:inline-flex"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Shell: Desktop Sidebar + Main Content */}
      <div className="mx-auto flex max-w-6xl gap-6 px-3 pt-5 pb-24 sm:px-5 lg:pb-10">
        {/* Desktop Sidebar */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav
            aria-label="Điều hướng chính"
            className="card-sanctuary sticky top-20 space-y-1 rounded-3xl p-3"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? 'bg-[var(--rose-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="mt-4 rounded-2xl bg-[var(--bg-soft)] p-3 text-[11px] text-[var(--text-secondary)]">
              <p className="font-bold text-[var(--rose-primary)]">
                <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                Góc bình an 2027
              </p>
              <p className="mt-1 leading-relaxed">
                Đang cầu nguyện: <strong>{appState.dashboardStats?.openPrayers || 0}</strong> • Nhậm lời:{' '}
                <strong>{appState.dashboardStats?.answeredPrayers || 0}</strong>
              </p>
            </div>
          </nav>
        </aside>

        {/* Active View Content */}
        <main className="min-w-0 flex-1">
          {activeNav === 'home' && (
            <HomeView
              state={{ ...appState, posts: resolvedPosts }}
              onNavigate={handleNavigate}
              onManualCheckIn={handleManualCheckIn}
              postActions={postActions}
            />
          )}

          {activeNav === 'compose' && (
            <ComposeView
              currentUser={currentUser}
              myDrafts={myDrafts}
              myPosts={myPosts}
              onSavePost={handleSavePost}
              onDeletePost={postActions.onDeletePost}
              onOpenPostDetail={postActions.onOpenDetail}
              onAfterPublish={(savedPost) => {
                if (savedPost?.postType === 'thanksgiving') {
                  handleNavigate('journey', { tab: 'thanks' });
                } else {
                  handleNavigate('prayer');
                }
              }}
            />
          )}

          {activeNav === 'prayer' && (
            <PrayerFeedView
              currentUser={currentUser}
              revisionsKey={feedRevisionKey}
              onNavigateCompose={() => handleNavigate('compose')}
              postActions={postActions}
            />
          )}

          {activeNav === 'journey' && (
            <JourneyView
              currentUser={currentUser}
              revisionsKey={feedRevisionKey}
              initialTab={journeyInitialTab}
              postActions={postActions}
            />
          )}

          {activeNav === 'checkin' && (
            <CheckInView
              state={appState}
              onManualCheckIn={handleManualCheckIn}
              isPending={checkInPending}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileAndAdminView
              state={{ ...appState, theme }}
              postActions={postActions}
              onOpenPost={postActions.onOpenDetail}
              onThemeChange={setTheme}
              onReload={loadBootstrap}
              onNotifyToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation (6 concise tabs) */}
      <nav
        aria-label="Điều hướng di động"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-soft)] bg-[var(--bg-card)]/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[9.5px] leading-tight tracking-tight font-semibold transition sm:text-[10px] ${
                  active ? 'text-[var(--rose-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        notifications={appState.notifications}
        unreadCounts={appState.unreadCounts}
        onMarkRead={handleMarkNotificationsRead}
        onOpenPost={(postId, notifItem) => {
          setDrawerOpen(false);
          if (postId) {
            postActions.onOpenDetail(postId);
          } else if (notifItem?.entityType === 'checkin') {
            handleNavigate('checkin');
          } else if (notifItem?.entityType === 'devotion') {
            handleNavigate('home');
          }
        }}
      />

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        members={appState.members || []}
        onOpenPostDetail={(postId) => {
          setSearchOpen(false);
          postActions.onOpenDetail(postId);
        }}
      />

      {detailPostId && (
        <PostDetailModal
          postId={detailPostId}
          currentUser={currentUser}
          initialOpenAnswered={detailOpenAnswered}
          onClose={() => {
            setDetailPostId('');
            setDetailOpenAnswered(false);
          }}
          postActions={postActions}
          onOpenOtherPost={(otherId) => {
            setDetailOpenAnswered(false);
            setDetailPostId(otherId);
          }}
        />
      )}

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-3 bottom-20 z-50 flex max-w-xs flex-col gap-2 sm:right-5 lg:bottom-6"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
                t.type === 'error'
                  ? 'border-red-300 bg-red-50 text-red-800'
                  : t.type === 'success'
                  ? 'border-[var(--mint-border)] bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
              }`}
            >
              <span className="leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="shrink-0 opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
