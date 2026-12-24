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
  getGasApiUrl,
  getStoredTheme,
  getStoredToken,
  isProductionBuild,
  setStoredTheme,
  setStoredToken,
} from './services/api.js';
import { sliceGraphemes } from './utils/text.js';
import { formatBadgeCount } from './utils/unreadBadges.js';
import {
  createMutationQueueManager,
  getOptimisticPostsFromQueue,
  isTempId,
  mergeServerPost,
  resolveCheckInsWithQueue,
  resolveMappedId,
  resolvePostWithQueue,
} from './services/mutationQueue.js';
import {
  clearViewQueryCache,
  selectInstantSeedPosts,
} from './services/viewCache.js';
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
import {
  getExistingPushTokenSilently,
  getOrCreatePushDeviceId,
  revokePushOnCurrentDevice,
  setCachedPushPublicConfig,
  syncAppBadge,
} from './services/firebasePush.js';

function parseDeepLinkFromLocation() {
  if (typeof window === 'undefined') return null;
  try {
    const sp = new URLSearchParams(window.location.search || '');
    const postId = sp.get('openPost') || sp.get('postId') || '';
    const commentId = sp.get('commentId') || '';
    const encouragementId = sp.get('encouragementId') || '';
    const focus = sp.get('focus') || '';
    const nav = sp.get('nav') || '';
    if (!postId && !commentId && !encouragementId && !focus && !nav) return null;
    return { postId, commentId, encouragementId, focus, nav };
  } catch {
    return null;
  }
}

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
  const [detailFocus, setDetailFocus] = useState(null);
  const [profileRequestedTab, setProfileRequestedTab] = useState('');
  const [detailOpenAnswered, setDetailOpenAnswered] = useState(false);

  // Canonical confirmed server posts & bounded async mutation queue
  const [canonicalPosts, setCanonicalPosts] = useState({});
  const [deletedPostIds, setDeletedPostIds] = useState(() => new Set());
  const [queueSnap, setQueueSnap] = useState({ items: [], idMap: {}, mutationServerIdMap: {} });
  // Bumped only when list membership changes or remote sync brings post/bookmark/member updates
  const [feedRevisionKey, setFeedRevisionKey] = useState('init');

  // Pending indicators & connectivity
  const [refreshingSync, setRefreshingSync] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [syncWarning, setSyncWarning] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Concurrency & session isolation guards
  const sessionGenRef = useRef(0);
  const tokenRef = useRef(token);
  const stateRef = useRef(null);
  const canonicalPostsRef = useRef({});
  const deletedPostIdsRef = useRef(new Set());
  const deletedCommentIdsRef = useRef(new Set());
  const detailPostIdRef = useRef('');
  const pollInFlightRef = useRef(false);
  const bootingTokenRef = useRef('');
  const errorStreakRef = useRef(0);
  const seenNotifIdsRef = useRef(new Set());
  const initialSeenLoadedRef = useRef(false);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    stateRef.current = appState;
  }, [appState]);

  useEffect(() => {
    canonicalPostsRef.current = canonicalPosts;
  }, [canonicalPosts]);

  useEffect(() => {
    deletedPostIdsRef.current = deletedPostIds;
  }, [deletedPostIds]);

  useEffect(() => {
    detailPostIdRef.current = detailPostId;
  }, [detailPostId]);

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

  // Listen for Service Worker updates, foreground Web Push, and notification deep-links
  const runDeltaSyncRef = useRef(null);
  const pendingDeepLinkRef = useRef(parseDeepLinkFromLocation());
  const applyDeepLinkRef = useRef(null);

  useEffect(() => {
    applyDeepLinkRef.current = (target) => {
      if (!target) return;
      if (!stateRef.current?.user) {
        pendingDeepLinkRef.current = target;
        return;
      }
      if (target.postId) {
        setDrawerOpen(false);
        setSearchOpen(false);
        setDetailOpenAnswered(false);
        setDetailPostId(target.postId);
        setDetailFocus({
          commentId: target.commentId || '',
          encouragementId: target.encouragementId || '',
          focus: target.focus || '',
        });
      } else if (target.focus === 'push_settings') {
        setActiveNav('profile');
        setProfileRequestedTab('push_notifications');
      } else if (target.nav) {
        setActiveNav(target.nav);
      } else if (target.focus === 'devotion') {
        setActiveNav('home');
      } else if (target.focus === 'checkin') {
        setActiveNav('checkin');
      }
    };
  });

  useEffect(() => {
    if (!appState?.user || !pendingDeepLinkRef.current) return;
    const pending = pendingDeepLinkRef.current;
    pendingDeepLinkRef.current = null;
    try {
      if (window.location.search) {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      }
    } catch {}
    applyDeepLinkRef.current?.(pending);
  }, [Boolean(appState?.user)]);

  useEffect(() => {
    if (!appState?.user) {
      syncAppBadge(0);
      return;
    }
    syncAppBadge(appState.unreadCounts?.all || 0);
  }, [Boolean(appState?.user), appState?.unreadCounts?.all]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'SW_UPDATED') {
        setSwUpdateReady(true);
      } else if (msg.type === 'FCM_PUSH_FOREGROUND') {
        if (tokenRef.current) {
          runDeltaSyncRef.current?.(false);
        }
      } else if (msg.type === 'NOTIFICATION_DEEP_LINK') {
        applyDeepLinkRef.current?.(msg.payload);
      } else if (msg.type === 'PUSH_SUBSCRIPTION_CHANGED') {
        if (tokenRef.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          callApi('getPushSettings', { deviceId: getOrCreatePushDeviceId() })
            .then(async (res) => {
              if (!res?.config?.configured || !res.config.webConfig || !res.config.vapidKey) return;
              const fcmToken = await getExistingPushTokenSilently({
                webConfig: res.config.webConfig,
                vapidKey: res.config.vapidKey,
              });
              if (fcmToken) {
                await callApi('registerPushDevice', {
                  fcmToken,
                  deviceId: getOrCreatePushDeviceId(),
                  permissionState: 'granted',
                });
              }
            })
            .catch(() => {});
        }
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

  // Merge confirmed post from server/detail/delta into canonical cache without overwriting optimistic queue
  const upsertServerPosts = useCallback((incomingList = [], revisions = null, bumpFeedKey = false) => {
    const cleanList = (Array.isArray(incomingList) ? incomingList : [incomingList]).filter(Boolean);
    if (cleanList.length === 0 && !revisions) return;

    if (cleanList.length > 0) {
      setCanonicalPosts((prev) => {
        const next = { ...prev };
        for (const p of cleanList) {
          if (!p?.postId) continue;
          next[p.postId] = mergeServerPost(next[p.postId], p, deletedCommentIdsRef.current);
        }
        canonicalPostsRef.current = next;
        return next;
      });
    }

    setAppState((prev) => {
      if (!prev) return prev;
      let nextPosts = prev.posts || [];
      let nextDrafts = prev.myDrafts || [];
      for (const p of cleanList) {
        if (!p?.postId) continue;
        const merged = mergeServerPost(canonicalPostsRef.current[p.postId], p, deletedCommentIdsRef.current);
        if (merged.isDraft && merged.isMine) {
          nextDrafts = applyPostListPatch(nextDrafts, merged.postId, merged, true);
          nextPosts = applyPostListPatch(nextPosts, merged.postId, null, false);
        } else {
          nextDrafts = nextDrafts.filter((d) => d.postId !== merged.postId);
          nextPosts = applyPostListPatch(nextPosts, merged.postId, merged, true);
        }
      }
      return {
        ...prev,
        posts: nextPosts,
        myDrafts: nextDrafts,
        revisions: revisions || prev.revisions,
      };
    });

    if (bumpFeedKey) {
      setFeedRevisionKey(JSON.stringify(revisions || Date.now()));
    }
  }, []);

  const queueManagerRef = useRef(null);
  if (!queueManagerRef.current) {
    queueManagerRef.current = createMutationQueueManager({
      maxConcurrent: 2,
      maxRetries: 2,
      executeRpc: async (action, payload, meta) => {
        if (meta.sessionGen !== sessionGenRef.current || !tokenRef.current) {
          const authErr = new Error('Phiên đăng nhập đã thay đổi.');
          authErr.code = 'UNAUTHORIZED';
          throw authErr;
        }
        return callApi(action, payload, {
          token: tokenRef.current,
          noAutoRetry: true,
          timeoutMs: 30000,
        });
      },
      onChange: (snap) => {
        setQueueSnap(snap);
      },
      onSettled: (item, res) => {
        if (item.sessionGen !== sessionGenRef.current) return;

        if (item.kind === 'comment_delete' && item.meta?.commentId) {
          const resolvedDelCmtId = resolveMappedId(
            item.meta.commentId,
            queueManagerRef.current?.getSnapshot().idMap || {}
          );
          deletedCommentIdsRef.current.add(resolvedDelCmtId);
        }

        if (item.kind === 'post_delete') {
          const delId = res.deletedPostId || item.targetPostId;
          setDeletedPostIds((prev) => {
            const next = new Set(prev);
            next.add(delId);
            deletedPostIdsRef.current = next;
            return next;
          });
          setAppState((prev) =>
            prev
              ? {
                  ...prev,
                  posts: applyPostListPatch(prev.posts, delId, null, false),
                  myDrafts: (prev.myDrafts || []).filter((d) => d.postId !== delId),
                  revisions: res.revisions || prev.revisions,
                }
              : prev
          );
          setFeedRevisionKey(JSON.stringify(res.revisions || Date.now()));
          showToast('Đã xóa bài viết.', 'info');
          return;
        }

        const incomingPosts = [];
        if (res.post) incomingPosts.push(res.post);
        if (res.linkedThanksgivingPost) incomingPosts.push(res.linkedThanksgivingPost);
        if (incomingPosts.length > 0) {
          const isStructural =
            item.kind === 'post_create' ||
            item.kind === 'post_update' ||
            item.kind === 'prayer_status_change' ||
            item.kind === 'bookmark_toggle';
          upsertServerPosts(incomingPosts, res.revisions, isStructural);
        } else if (res.revisions) {
          setAppState((prev) => (prev ? { ...prev, revisions: res.revisions } : prev));
        }

        if (item.tempId && res.post?.postId && detailPostIdRef.current === item.tempId) {
          setDetailPostId(res.post.postId);
        }

        if (item.kind === 'post_create') {
          showToast(
            res.post?.isDraft
              ? 'Đã lưu nháp riêng tư.'
              : res.post?.postType === 'thanksgiving'
              ? 'Đã xuất bản lời cảm tạ mới ✨'
              : 'Đã gửi nan đề cầu nguyện đến Core Team 🙏',
            'success'
          );
        } else if (item.kind === 'post_update') {
          showToast('Đã cập nhật bài chia sẻ.', 'success');
        } else if (item.kind === 'encouragement_add') {
          showToast('Đã gửi lời khích lệ riêng đến tác giả 💌', 'success');
        } else if (item.kind === 'prayer_update_add') {
          showToast('Đã cập nhật hành trình nan đề.', 'success');
        } else if (item.kind === 'prayer_status_change') {
          showToast(
            item.payload?.status === 'answered'
              ? 'Tạ ơn Chúa! Đã xác nhận nan đề được nhậm lời ✨'
              : 'Đã cập nhật trạng thái nan đề.',
            'success'
          );
        } else if (item.kind === 'bookmark_toggle') {
          showToast(
            res.isBookmarked ? 'Đã lưu vào Sổ cầu nguyện cá nhân 🔖' : 'Đã bỏ lưu khỏi Sổ cá nhân.',
            'info'
          );
        } else if (item.kind === 'checkin') {
          setAppState((prev) =>
            prev
              ? {
                  ...prev,
                  todayKey: res.dateKey || prev.todayKey,
                  checkIns: res.checkIns || prev.checkIns,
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
        }
      },
      onFailed: (item, err) => {
        if (item.sessionGen !== sessionGenRef.current) return;
        const textItems = new Set([
          'comment_add',
          'comment_edit',
          'comment_delete',
          'encouragement_add',
          'prayer_update_add',
          'post_create',
          'post_update',
        ]);
        if (textItems.has(item.kind)) {
          showToast(
            err?.message || 'Chưa đồng bộ được — nội dung vẫn được giữ để bạn thử lại.',
            'error'
          );
        } else {
          showToast(err?.message || 'Thao tác chưa thành công. Vui lòng thử lại.', 'error');
        }
      },
      onUnauthorized: (msg) => {
        const uid = stateRef.current?.user?.userId;
        sessionGenRef.current += 1;
        queueManagerRef.current?.clearSession(sessionGenRef.current);
        clearViewQueryCache(sessionGenRef.current);
        setStoredToken('');
        tokenRef.current = '';
        setToken('');
        setAppState(null);
        if (uid) clearAllAccountScopedLocalData(uid);
        showToast(msg || 'Phiên đăng nhập đã hết hạn.', 'error');
      },
    });
  }

  // Warn user on browser reload/close if unsynced queue items exist
  useEffect(() => {
    const uid = appState?.user?.userId;
    if (!uid) return undefined;
    const unsynced = queueSnap.items.filter(
      (x) => x.ownerUserId === uid && x.status !== 'sent'
    );
    if (unsynced.length === 0) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [appState?.user?.userId, queueSnap.items]);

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
        const nextCanon = {};
        for (const p of [...(res.posts || []), ...(res.myDrafts || [])]) {
          if (p?.postId) nextCanon[p.postId] = p;
        }
        canonicalPostsRef.current = nextCanon;
        setCanonicalPosts(nextCanon);
        deletedPostIdsRef.current = new Set();
        deletedCommentIdsRef.current = new Set();
        setDeletedPostIds(new Set());
        if (res?.pushConfig) {
          setCachedPushPublicConfig(getGasApiUrl(), res.pushConfig);
        }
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
          tokenRef.current = '';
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

  // Delta Sync Smart Polling (near-realtime without wiping active optimistic items)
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
        const snap = queueManagerRef.current?.getSnapshot();
        const unresolved = (snap?.items || [])
          .filter(
            (x) =>
              x.ownerUserId === cur.user.userId &&
              x.status !== 'sent' &&
              x.clientMutationId
          )
          .slice(-10)
          .map((x) => ({ clientMutationId: x.clientMutationId, action: x.action }));

        const res = await callApi(
          'syncDelta',
          {
            sinceRevisions: cur.revisions || {},
            loadedPostLimit: 15,
            ...(unresolved.length > 0 ? { pendingClientMutations: unresolved } : {}),
          },
          { token, timeoutMs: 15000 }
        );
        if (genAtStart !== sessionGenRef.current) return;
        errorStreakRef.current = 0;
        setSyncWarning(false);

        if (res.reconciledMutations) {
          queueManagerRef.current?.reconcileFromServer(res.reconciledMutations);
        }

        if (res.changed) {
          if (res.notifications) {
            notifyNewDeltaEvents(res.notifications);
          }

          if (res.deletedPostIds?.length) {
            setDeletedPostIds((prev) => {
              const next = new Set(prev);
              for (const delId of res.deletedPostIds) next.add(delId);
              deletedPostIdsRef.current = next;
              return next;
            });
          }

          if (res.posts?.length) {
            setCanonicalPosts((prev) => {
              const next = { ...prev };
              for (const p of res.posts) {
                next[p.postId] = mergeServerPost(next[p.postId], p, deletedCommentIdsRef.current);
              }
              canonicalPostsRef.current = next;
              return next;
            });
          }

          setAppState((prev) => {
            if (!prev) return prev;
            const delSet = new Set([...deletedPostIdsRef.current, ...(res.deletedPostIds || [])]);
            const nextPosts = (res.posts || prev.posts || []).filter((p) => !delSet.has(p.postId));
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

          const dom = res.changedDomains || [];
          const feedDomains = ['posts', 'prayers', 'reactions', 'comments', 'bookmarks', 'updates', 'thanksgiving'];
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
          queueManagerRef.current?.clearSession(sessionGenRef.current);
          setStoredToken('');
          tokenRef.current = '';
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
  runDeltaSyncRef.current = runDeltaSync;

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

  // Enqueue-safe helper: ensure paginated/search post is tracked in canonicalPostsRef before queuing
  const ensureCanonical = useCallback((postId, postSnap) => {
    if (!postId || isTempId(postId)) return;
    if (!canonicalPostsRef.current[postId] && postSnap) {
      canonicalPostsRef.current = { ...canonicalPostsRef.current, [postId]: postSnap };
    }
  }, []);

  // Manual Check-In (Instant non-blocking Optimistic UI + Scoped Queue)
  const handleManualCheckIn = useCallback((mood, note) => {
    const cur = stateRef.current;
    if (!cur?.user) return null;
    const mutId = createMutationId();
    return queueManagerRef.current?.enqueue({
      clientMutationId: mutId,
      ownerUserId: cur.user.userId,
      action: 'manualCheckIn',
      kind: 'checkin',
      scopeKey: 'checkin',
      tempId: `opt_ci_${mutId}`,
      payload: { mood, note },
      meta: { dateKey: cur.todayKey },
    });
  }, []);

  // Notifications Read (Instant Optimistic UI + Scoped Queue)
  const handleMarkNotificationsRead = useCallback((category = 'all', notifId = '') => {
    const cur = stateRef.current;
    if (!cur?.user) return;
    const prevNotifs = cur.notifications;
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

    queueManagerRef.current?.enqueue({
      clientMutationId: createMutationId(),
      ownerUserId: cur.user.userId,
      action: 'markNotificationsRead',
      kind: 'notif_read',
      scopeKey: 'notif',
      payload: { category, notifId },
    });
  }, []);

  // Stable Post Mutation Handlers (reference never changes across post state updates -> avoids sibling PostCard re-renders!)
  const postHandlers = useMemo(() => {
    const getUser = () => stateRef.current?.user;
    const findPendingCreateDep = (targetPostId) => {
      if (!isTempId(targetPostId)) return '';
      const snap = queueManagerRef.current?.getSnapshot();
      const hit = snap?.items.find(
        (x) => x.kind === 'post_create' && x.tempId === targetPostId && x.status !== 'sent'
      );
      return hit?.id || '';
    };

    const onIngestServerPost = (serverPost) => {
      if (serverPost?.postId) upsertServerPosts([serverPost], null, false);
    };

    const onTogglePrayer = (postId, desiredState, postSnap = null) => {
      const me = getUser();
      if (!me) return;
      ensureCanonical(postId, postSnap);
      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'togglePrayer',
        kind: 'prayer_toggle',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, desiredState: Boolean(desiredState) },
      });
    };

    const onToggleThanks = (postId, desiredState, postSnap = null) => {
      const me = getUser();
      if (!me) return;
      ensureCanonical(postId, postSnap);
      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'toggleThanksgivingParticipation',
        kind: 'thanks_toggle',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, desiredState: Boolean(desiredState) },
      });
    };

    const onSetReaction = (postId, icon, postSnap = null) => {
      const me = getUser();
      if (!me) return;
      ensureCanonical(postId, postSnap);
      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'setReaction',
        kind: 'reaction_set',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, icon: icon || '' },
      });
    };

    const onToggleBookmark = (postId, desiredState, postSnap = null) => {
      const me = getUser();
      if (!me) return;
      ensureCanonical(postId, postSnap);
      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'toggleBookmark',
        kind: 'bookmark_toggle',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, desiredState: Boolean(desiredState) },
      });
    };

    const onAddComment = (
      postId,
      content,
      parentCommentId = '',
      asAnonymousAuthor = false,
      postSnap = null
    ) => {
      const me = getUser();
      if (!me) return null;
      ensureCanonical(postId, postSnap);
      const snapPost = canonicalPostsRef.current[postId] || postSnap || {};
      const snapQueue = queueManagerRef.current?.getSnapshot();

      let depId = '';
      if (parentCommentId && isTempId(parentCommentId)) {
        const parentMut = snapQueue?.items.find(
          (x) => x.kind === 'comment_add' && x.tempId === parentCommentId
        );
        if (parentMut && parentMut.status !== 'sent') depId = parentMut.id;
      } else {
        depId = findPendingCreateDep(postId);
      }

      const clientMutationId = createMutationId();
      const tempId = `opt_cmt_${clientMutationId}`;
      const isAnonReply = Boolean(asAnonymousAuthor && snapPost.anonymous && snapPost.isMine);

      return queueManagerRef.current?.enqueue({
        clientMutationId,
        ownerUserId: me.userId,
        action: 'addComment',
        kind: 'comment_add',
        targetPostId: postId,
        tempId,
        dependsOnMutationId: depId,
        payload: { postId, content, parentCommentId, asAnonymousAuthor },
        meta: {
          content,
          parentCommentId: parentCommentId || '',
          authorLabel: isAnonReply ? 'Tác giả ẩn danh 🕊️' : me.displayName || me.fullName,
          authorAvatarColor: isAnonReply ? '#74649B' : me.avatarColor || '#D66885',
          isAnonAuthorReply: isAnonReply,
        },
      });
    };

    const onEditComment = (postId, commentId, content, postSnap = null) => {
      const me = getUser();
      if (!me) return null;
      ensureCanonical(postId, postSnap);
      const snapQueue = queueManagerRef.current?.getSnapshot();

      // If user edits a failed local comment that never reached GAS, retry that root item cleanly
      const failedAdd = snapQueue?.items.find(
        (x) => x.kind === 'comment_add' && x.tempId === commentId && x.status === 'failed'
      );
      if (failedAdd) {
        return queueManagerRef.current?.retryItem(failedAdd.id, {
          clientMutationId: createMutationId(),
          payloadPatch: { content },
          metaPatch: { content },
        });
      }

      const pendingAdd = isTempId(commentId)
        ? snapQueue?.items.find(
            (x) => x.kind === 'comment_add' && x.tempId === commentId && x.status !== 'sent'
          )
        : null;

      return queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'editComment',
        kind: 'comment_edit',
        targetPostId: postId,
        dependsOnMutationId: pendingAdd?.id || findPendingCreateDep(postId),
        payload: { commentId, content },
        meta: { commentId, content },
      });
    };

    const onDeleteComment = (postId, commentId, postSnap = null, mutationId = '') => {
      const me = getUser();
      if (!me) return;
      ensureCanonical(postId, postSnap);
      const snapQueue = queueManagerRef.current?.getSnapshot();

      const localAdd = snapQueue?.items.find(
        (x) =>
          x.kind === 'comment_add' &&
          (x.id === mutationId || x.tempId === commentId) &&
          (x.status === 'failed' || x.status === 'queued')
      );
      if (localAdd) {
        queueManagerRef.current?.cancelItem(localAdd.id);
        return;
      }

      const pendingAdd = isTempId(commentId)
        ? snapQueue?.items.find(
            (x) => x.kind === 'comment_add' && x.tempId === commentId && x.status !== 'sent'
          )
        : null;

      const resolvedCmtId = resolveMappedId(commentId, snapQueue?.idMap || {});
      if (!isTempId(resolvedCmtId)) {
        deletedCommentIdsRef.current.add(resolvedCmtId);
      }

      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: 'deleteComment',
        kind: 'comment_delete',
        targetPostId: postId,
        dependsOnMutationId: pendingAdd?.id || findPendingCreateDep(postId),
        payload: { commentId },
        meta: { commentId },
      });
    };

    const onSendEncouragement = (postId, message, hideSenderName, postSnap = null) => {
      const me = getUser();
      if (!me) return null;
      ensureCanonical(postId, postSnap);
      const clientMutationId = createMutationId();
      const tempId = `opt_enc_${clientMutationId}`;
      return queueManagerRef.current?.enqueue({
        clientMutationId,
        ownerUserId: me.userId,
        action: 'sendEncouragement',
        kind: 'encouragement_add',
        targetPostId: postId,
        tempId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, message, hideSenderName: Boolean(hideSenderName) },
        meta: { message, hideSenderName: Boolean(hideSenderName) },
      });
    };

    const onAddPrayerUpdate = (postId, content, postSnap = null) => {
      const me = getUser();
      if (!me) return null;
      ensureCanonical(postId, postSnap);
      const clientMutationId = createMutationId();
      const tempId = `opt_upd_${clientMutationId}`;
      return queueManagerRef.current?.enqueue({
        clientMutationId,
        ownerUserId: me.userId,
        action: 'addPrayerUpdate',
        kind: 'prayer_update_add',
        targetPostId: postId,
        tempId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, content },
        meta: { content },
      });
    };

    const onChangePrayerStatus = (postId, status, opts = {}, postSnap = null) => {
      const me = getUser();
      if (!me) return null;
      ensureCanonical(postId, postSnap);
      const snapPost = canonicalPostsRef.current[postId] || postSnap || {};
      const clientMutationId = createMutationId();
      let tempThanksPostId = '';
      let optimisticThanksPost = null;

      if (status === 'answered' && opts.publishThanksgiving?.content?.trim()) {
        const pt = opts.publishThanksgiving;
        const isAnon = pt.anonymous !== undefined ? Boolean(pt.anonymous) : Boolean(snapPost.anonymous);
        const scope = pt.subjectScope || snapPost.subjectScope || 'group';
        tempThanksPostId = `opt_thx_${clientMutationId}`;
        optimisticThanksPost = {
          postId: tempThanksPostId,
          postType: 'thanksgiving',
          subjectScope: scope,
          anonymous: isAnon,
          isDraft: false,
          isMine: true,
          status: 'published',
          title: pt.title || `Cảm tạ Chúa: ${snapPost.title || 'Lời cầu nguyện được nhậm'}`,
          content: pt.content.trim(),
          tags: snapPost.tags || [],
          isUrgent: false,
          authorDisplay: isAnon ? 'Thành viên ẩn danh 🕊️' : me.displayName || me.fullName,
          authorAvatarColor: isAnon ? '#74649B' : me.avatarColor || '#D66885',
          prayerCount: 0,
          thanksCount: 0,
          hasPrayed: false,
          hasJoinedThanks: false,
          reactionCounts: {},
          myReaction: '',
          commentCount: 0,
          comments: [],
          privateEncouragements: [],
          updates: [],
          isBookmarked: false,
          linkedPrayer: {
            postId,
            title: snapPost.title || 'Nan đề gốc',
          },
          createdAt: new Date().toISOString(),
        };
      }

      return queueManagerRef.current?.enqueue({
        clientMutationId,
        ownerUserId: me.userId,
        action: 'changePrayerStatus',
        kind: 'prayer_status_change',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId, status, ...opts },
        meta: {
          note: opts.note || '',
          tempThanksPostId,
          optimisticThanksPost,
        },
      });
    };

    const onDeletePost = (postId, postSnapArg = null) => {
      const me = getUser();
      if (!me) return;
      const snapQueue = queueManagerRef.current?.getSnapshot();
      const localCreate = snapQueue?.items.find(
        (x) =>
          x.kind === 'post_create' &&
          (x.tempId === postId || x.id === postId) &&
          (x.status === 'failed' || x.status === 'queued')
      );
      if (localCreate) {
        queueManagerRef.current?.cancelItem(localCreate.id);
        return;
      }

      ensureCanonical(postId, postSnapArg);
      const prevSnap = canonicalPostsRef.current[postId] || postSnapArg || null;
      const isAdminDeletingOther = Boolean(me.role === 'admin' && prevSnap?.isMine !== true);

      queueManagerRef.current?.enqueue({
        clientMutationId: createMutationId(),
        ownerUserId: me.userId,
        action: isAdminDeletingOther ? 'adminDeletePost' : 'deletePost',
        kind: 'post_delete',
        targetPostId: postId,
        dependsOnMutationId: findPendingCreateDep(postId),
        payload: { postId },
      });
    };

    const onRetryMutation = (mutationId, editedTextPatch = null) => {
      if (!mutationId) return null;
      if (editedTextPatch && typeof editedTextPatch === 'object') {
        const nextMutId = createMutationId();
        return queueManagerRef.current?.retryItem(mutationId, {
          clientMutationId: nextMutId,
          ...editedTextPatch,
        });
      }
      // Retry unchanged: pass null so queue reuses exact clientMutationId for GAS idempotency!
      return queueManagerRef.current?.retryItem(mutationId, null);
    };

    const onCancelMutation = (mutationId) => {
      if (!mutationId) return false;
      return queueManagerRef.current?.cancelItem(mutationId);
    };

    const onOpenDetail = (postId) => {
      setDetailOpenAnswered(false);
      setDetailPostId(postId);
    };

    const onOpenAnsweredModal = (post) => {
      setDetailOpenAnswered(true);
      setDetailPostId(post.postId);
    };

    const getInstantSeedPosts = (predicate, limit = 15) =>
      selectInstantSeedPosts(canonicalPostsRef.current, predicate, limit);

    return {
      onIngestServerPost,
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
      onRetryMutation,
      onCancelMutation,
      onOpenDetail,
      onOpenAnsweredModal,
      getInstantSeedPosts,
    };
  }, [ensureCanonical, upsertServerPosts]);

  // Dynamic Post Resolver & Optimistic Post Projector (kept separate from postHandlers so siblings stay memoized!)
  const resolvePost = useCallback(
    (p) => {
      if (!p) return null;
      const realId = resolveMappedId(p.postId, queueSnap.idMap);
      if (deletedPostIds.has(realId) || deletedPostIds.has(p.postId)) return null;
      const base = canonicalPosts[realId] || canonicalPosts[p.postId] || p;
      return resolvePostWithQueue(base, queueSnap.items, queueSnap.idMap, appState?.user?.userId || '');
    },
    [canonicalPosts, deletedPostIds, queueSnap, appState?.user?.userId]
  );

  const getOptimisticPosts = useCallback(
    (existingPostIds, matcher = null) =>
      getOptimisticPostsFromQueue(
        queueSnap.items,
        queueSnap.idMap,
        appState?.user?.userId || '',
        existingPostIds,
        matcher
      ),
    [queueSnap, appState?.user?.userId]
  );

  const postActions = useMemo(
    () => ({
      ...postHandlers,
      resolvePost,
      getOptimisticPosts,
    }),
    [postHandlers, resolvePost, getOptimisticPosts]
  );

  // Non-blocking Composer Save / Publish handler (<50ms instant transition + background queue sync)
  const handleSavePost = useCallback((payload) => {
    const me = stateRef.current?.user;
    if (!me) return null;
    const now = new Date().toISOString();
    const clientMutationId = createMutationId();

    if (payload.postId) {
      const existing = canonicalPostsRef.current[payload.postId] || {};
      queueManagerRef.current?.enqueue({
        clientMutationId,
        ownerUserId: me.userId,
        action: 'savePost',
        kind: 'post_update',
        targetPostId: payload.postId,
        payload,
        meta: {
          patch: {
            postType: payload.postType || existing.postType,
            subjectScope: payload.subjectScope || existing.subjectScope,
            anonymous: Boolean(payload.anonymous),
            isDraft: Boolean(payload.isDraft),
            status: payload.isDraft ? 'draft' : 'published',
            title: payload.title || '',
            content: payload.content || '',
            tags: payload.tags || [],
            isUrgent: Boolean(payload.isUrgent),
            updatedAt: now,
          },
        },
      });
      return { ...existing, ...payload };
    }

    const tempPostId = `opt_post_${clientMutationId}`;
    const isAnon = Boolean(payload.anonymous);
    const optimisticPost = {
      postId: tempPostId,
      postType: payload.postType || 'prayer',
      subjectScope: payload.subjectScope || 'personal',
      anonymous: isAnon,
      isDraft: Boolean(payload.isDraft),
      isMine: true,
      status: payload.isDraft ? 'draft' : payload.postType === 'thanksgiving' ? 'published' : 'praying',
      title: payload.title || '',
      content: payload.content || '',
      tags: payload.tags || [],
      isUrgent: payload.postType === 'prayer' ? Boolean(payload.isUrgent) : false,
      authorDisplay: isAnon ? 'Thành viên ẩn danh 🕊️' : me.displayName || me.fullName,
      authorAvatarColor: isAnon ? '#74649B' : me.avatarColor || '#D66885',
      prayerCount: 0,
      thanksCount: 0,
      hasPrayed: false,
      hasJoinedThanks: false,
      reactionCounts: {},
      myReaction: '',
      commentCount: 0,
      comments: [],
      privateEncouragements: [],
      updates: [],
      isBookmarked: false,
      createdAt: now,
      updatedAt: now,
    };

    queueManagerRef.current?.enqueue({
      clientMutationId,
      ownerUserId: me.userId,
      action: 'savePost',
      kind: 'post_create',
      targetPostId: tempPostId,
      tempId: tempPostId,
      payload,
      meta: { optimisticPost },
    });
    return optimisticPost;
  }, []);

  const handleNavigate = useCallback((dest, opts = {}) => {
    if (dest === 'journey' && opts.tab) {
      setJourneyInitialTab(opts.tab);
    }
    setActiveNav(dest);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  function handleLogout() {
    const uid = appState?.user?.userId;
    const unsynced = queueManagerRef.current?.hasUnsynced(uid);
    if (unsynced && unsynced.total > 0) {
      const ok = window.confirm(
        `Bạn còn ${unsynced.total} thao tác đang đồng bộ hoặc chưa gửi xong (${unsynced.failedCount} lỗi). Để bảo mật tài khoản, dữ liệu tạm chưa lưu sẽ bị hủy khi đăng xuất. Bạn có chắc muốn đăng xuất ngay?`
      );
      if (!ok) return;
    }

    const prevTok = token;
    const deviceId = getOrCreatePushDeviceId();
    syncAppBadge(0);
    revokePushOnCurrentDevice().catch(() => {});
    const nextGen = sessionGenRef.current + 1;
    sessionGenRef.current = nextGen;
    if (loginPayload && typeof loginPayload === 'object' && loginPayload.pushConfig) {
      setCachedPushPublicConfig(getGasApiUrl(), loginPayload.pushConfig);
    }
    queueManagerRef.current?.clearSession(nextGen);
    clearViewQueryCache(nextGen);
    bootingTokenRef.current = '';
    pollInFlightRef.current = false;
    stateRef.current = null;
    canonicalPostsRef.current = {};
    deletedPostIdsRef.current = new Set();
    deletedCommentIdsRef.current = new Set();
    setStoredToken('');
    tokenRef.current = '';
    setToken('');
    setAppState(null);
    setBootError('');
    setCanonicalPosts({});
    setDeletedPostIds(new Set());
    setDrawerOpen(false);
    setSearchOpen(false);
    setDetailPostId('');
    setActiveNav('home');
    initialSeenLoadedRef.current = false;
    seenNotifIdsRef.current.clear();
    if (uid) clearAllAccountScopedLocalData(uid);
    if (prevTok) {
      callApi('logout', { deviceId }, { token: prevTok }).catch(() => {});
    }
  }

  const handlePasswordTokenRotated = useCallback((newToken, updatedUser) => {
    if (newToken) {
      setStoredToken(newToken);
      tokenRef.current = newToken;
      setToken(newToken);
    }
    if (updatedUser) {
      setAppState((prev) => (prev ? { ...prev, user: updatedUser } : prev));
    }
  }, []);

  function handleLoggedIn(loginPayload) {
    const newToken =
      typeof loginPayload === 'string'
        ? loginPayload
        : String(loginPayload?.token || '').trim();
    if (!newToken || newToken === '[object Object]') {
      showToast('Không nhận được phiên đăng nhập hợp lệ.', 'error');
      return;
    }
    const nextGen = sessionGenRef.current + 1;
    sessionGenRef.current = nextGen;
    if (loginPayload && typeof loginPayload === 'object' && loginPayload.pushConfig) {
      setCachedPushPublicConfig(getGasApiUrl(), loginPayload.pushConfig);
    }
    queueManagerRef.current?.clearSession(nextGen);
    clearViewQueryCache(nextGen);
    canonicalPostsRef.current = {};
    setCanonicalPosts({});
    deletedPostIdsRef.current = new Set();
    deletedCommentIdsRef.current = new Set();
    setDeletedPostIds(new Set());
    initialSeenLoadedRef.current = false;
    seenNotifIdsRef.current.clear();
    tokenRef.current = newToken;
    setStoredToken(newToken);
    setToken(newToken);
  }

  // Derived data for Home / Compose / Header (merged with optimistic queue items)
  const currentUser = appState?.user || null;
  const resolvedPosts = useMemo(() => {
    const list = appState?.posts || [];
    const uid = currentUser?.userId || '';
    const existingIds = new Set();
    const mapped = [];
    for (const p of list) {
      const r = resolvePost(p);
      if (r) {
        existingIds.add(resolveMappedId(r.postId, queueSnap.idMap));
        mapped.push(r);
      }
    }
    const extraOpt = getOptimisticPostsFromQueue(
      queueSnap.items,
      queueSnap.idMap,
      uid,
      existingIds,
      (postObj) => !postObj.isDraft
    );
    return [...extraOpt, ...mapped];
  }, [appState?.posts, resolvePost, queueSnap, currentUser?.userId]);

  const myDrafts = useMemo(() => {
    const list = appState?.myDrafts || [];
    const uid = currentUser?.userId || '';
    const existingIds = new Set();
    const mapped = [];
    for (const d of list) {
      const r = resolvePost(d);
      if (r && r.isDraft) {
        existingIds.add(resolveMappedId(r.postId, queueSnap.idMap));
        mapped.push(r);
      }
    }
    const extraOptDrafts = getOptimisticPostsFromQueue(
      queueSnap.items,
      queueSnap.idMap,
      uid,
      existingIds,
      (postObj) => Boolean(postObj.isDraft)
    );
    return [...extraOptDrafts, ...mapped];
  }, [appState?.myDrafts, resolvePost, queueSnap, currentUser?.userId]);

  const myPosts = useMemo(
    () => resolvedPosts.filter((p) => p.isMine),
    [resolvedPosts]
  );

  const checkInResolution = useMemo(
    () =>
      resolveCheckInsWithQueue(
        appState?.checkIns || [],
        queueSnap.items,
        appState?.todayKey,
        currentUser?.userId || ''
      ),
    [appState?.checkIns, queueSnap.items, appState?.todayKey, currentUser?.userId]
  );

  const queueCounts = useMemo(() => {
    const uid = currentUser?.userId;
    if (!uid) return { syncing: 0, failed: 0 };
    let syncing = 0;
    let failed = 0;
    for (const item of queueSnap.items) {
      if (item.ownerUserId !== uid) continue;
      if (item.status === 'failed') failed += 1;
      else if (item.status === 'queued' || item.status === 'pending' || item.status === 'retrying') {
        syncing += 1;
      }
    }
    return { syncing, failed };
  }, [queueSnap.items, currentUser?.userId]);

  const myTodayCheckedIn = Boolean(
    currentUser &&
      checkInResolution.checkIns.some(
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
            {(queueCounts.syncing > 0 || queueCounts.failed > 0) && (
              <span
                aria-live="polite"
                className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold sm:inline-flex ${
                  queueCounts.failed > 0
                    ? 'border border-red-200 bg-red-50 text-red-700'
                    : 'border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--rose-primary)]'
                }`}
              >
                {queueCounts.failed > 0
                  ? `⚠️ ${queueCounts.failed} mục chưa đồng bộ`
                  : `⏳ Đang đồng bộ (${queueCounts.syncing})`}
              </span>
            )}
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
                <span className="tab-active-rose absolute -top-1 -right-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">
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
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active ? 'tab-active-rose' : 'tab-inactive'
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
              state={{
                ...appState,
                posts: resolvedPosts,
                checkIns: checkInResolution.checkIns,
                checkInMutation: checkInResolution.checkInMutation,
              }}
              onNavigate={handleNavigate}
              onManualCheckIn={handleManualCheckIn}
              onRetryMutation={postHandlers.onRetryMutation}
              postActions={postHandlers}
            />
          )}

          {activeNav === 'compose' && (
            <ComposeView
              currentUser={currentUser}
              myDrafts={myDrafts}
              myPosts={myPosts}
              onSavePost={handleSavePost}
              onDeletePost={postHandlers.onDeletePost}
              onRetryMutation={postHandlers.onRetryMutation}
              onCancelMutation={postHandlers.onCancelMutation}
              onOpenPostDetail={postHandlers.onOpenDetail}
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
              state={{ ...appState, checkIns: checkInResolution.checkIns }}
              onManualCheckIn={handleManualCheckIn}
              checkInMutation={checkInResolution.checkInMutation}
              onRetryMutation={postHandlers.onRetryMutation}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileAndAdminView
              state={{ ...appState, theme }}
              postActions={postActions}
              onOpenPost={postActions.onOpenDetail}
              onThemeChange={setTheme}
              onReload={loadBootstrap}
              onPasswordUpdated={handlePasswordTokenRotated}
              onNotifyToast={showToast}
              requestedSectionTab={profileRequestedTab}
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
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[9.5px] leading-tight tracking-tight font-semibold transition sm:text-[10px] ${
                  active
                    ? 'bg-[var(--active-tint-bg)] text-[var(--active-tint-fg)] shadow-inner'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-soft)]'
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
            setDetailOpenAnswered(false);
            setDetailPostId(postId);
            setDetailFocus({
              commentId: notifItem?.commentId || '',
              encouragementId: notifItem?.encouragementId || '',
              focus: notifItem?.focus || '',
            });
          } else if (notifItem?.entityType === 'checkin' || notifItem?.type === 'member_checkin') {
            handleNavigate('checkin');
          } else if (notifItem?.entityType === 'devotion' || notifItem?.type === 'daily_devotion') {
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
          deepLinkTarget={detailFocus}
          onClose={() => {
            setDetailPostId('');
            setDetailOpenAnswered(false);
            setDetailFocus(null);
          }}
          postActions={postActions}
          onOpenOtherPost={(otherId) => {
            setDetailOpenAnswered(false);
            setDetailFocus(null);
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
