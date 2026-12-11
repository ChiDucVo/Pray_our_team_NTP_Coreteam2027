import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Flame, Heart, Loader2, PenLine, User } from 'lucide-react';
import { callApi } from '../services/api.js';
import {
  buildViewQueryKey,
  getCachedViewQuery,
  setCachedViewQuery,
} from '../services/viewCache.js';
import PostCard from './PostCard.jsx';

export default function PrayerFeedView({
  currentUser,
  revisionsKey,
  onNavigateCompose,
  postActions,
}) {
  const [subMode, setSubMode] = useState('prayer_feed'); // 'prayer_feed' | 'urgent' | 'my_posts' | 'my_praying' | 'bookmarks'
  const [scopeFilter, setScopeFilter] = useState('');
  const [anonFilter, setAnonFilter] = useState('');
  const [posts, setPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { resolvePost, getOptimisticPosts, getInstantSeedPosts, onIngestServerPost, ...cardHandlers } =
    postActions || {};
  const loadedOnceRef = React.useRef(false);

  const seedPredicate = useCallback(
    (p) => {
      if (p.postType !== 'prayer') return false;
      if (subMode === 'prayer_feed' && p.status !== 'praying' && p.status !== 'waiting') return false;
      if (subMode === 'urgent' && !p.isUrgent) return false;
      if (subMode === 'my_praying' && !p.hasPrayed) return false;
      if (subMode === 'my_posts' && !p.isMine) return false;
      if (subMode === 'bookmarks' && !p.isBookmarked) return false;
      if (scopeFilter && p.subjectScope !== scopeFilter) return false;
      if (anonFilter === 'true' && !p.anonymous) return false;
      if (anonFilter === 'false' && p.anonymous) return false;
      return true;
    },
    [subMode, scopeFilter, anonFilter]
  );

  const fetchFeed = useCallback(
    async (cursor = '', append = false, forceRemote = false) => {
      const apiMode = subMode === 'urgent' ? 'prayer_feed' : subMode;
      const cacheKey = buildViewQueryKey('prayer', {
        mode: apiMode,
        urgentOnly: subMode === 'urgent',
        subjectScope: scopeFilter,
        anonymous: anonFilter,
      });

      if (!append) {
        const cached = getCachedViewQuery(cacheKey);
        if (cached && cached.revKey === String(revisionsKey || '') && !forceRemote) {
          loadedOnceRef.current = true;
          setPosts(cached.data.posts);
          setTotalCount(cached.data.totalCount);
          setHasMore(cached.data.hasMore);
          setNextCursor(cached.data.nextCursor);
          setLoading(false);
          return;
        }
        if (cached?.data?.posts) {
          setPosts(cached.data.posts);
          setTotalCount(cached.data.totalCount);
          setHasMore(cached.data.hasMore);
          setNextCursor(cached.data.nextCursor);
        } else if (getInstantSeedPosts) {
          const seed = getInstantSeedPosts(seedPredicate, 15);
          if (seed.length > 0) setPosts(seed);
        }
        setLoading(true);
      }

      setError('');
      try {
        const res = await callApi('getPosts', {
          mode: apiMode,
          urgentOnly: subMode === 'urgent',
          subjectScope: scopeFilter,
          anonymous: anonFilter,
          cursor,
          limit: 15,
        });
        loadedOnceRef.current = true;
        const incoming = res.posts || [];
        if (onIngestServerPost) {
          for (const item of incoming) onIngestServerPost(item);
        }
        setPosts((prev) => {
          const next = append ? [...prev, ...incoming] : incoming;
          if (!append) {
            setCachedViewQuery(cacheKey, revisionsKey, {
              posts: next,
              totalCount: Number(res.totalCount || 0),
              hasMore: Boolean(res.hasMore),
              nextCursor: res.nextCursor || '',
            });
          }
          return next;
        });
        setTotalCount(Number(res.totalCount || 0));
        setHasMore(Boolean(res.hasMore));
        setNextCursor(res.nextCursor || '');
      } catch (err) {
        setError(err.message || 'Không thể tải danh sách cầu nguyện.');
      } finally {
        setLoading(false);
      }
    },
    [subMode, scopeFilter, anonFilter, revisionsKey, getInstantSeedPosts, seedPredicate, onIngestServerPost]
  );

  useEffect(() => {
    loadedOnceRef.current = false;
    fetchFeed('', false, false);
  }, [fetchFeed]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            🙏 Cầu Nguyện Chung
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Ưu tiên các nan đề đang mở, đang chờ đợi và khẩn cấp (không lẫn bài cảm tạ độc lập).
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateCompose}
          className="btn-rose inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold shadow-sm"
        >
          <PenLine className="h-4 w-4" />
          Gửi nan đề
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'prayer_feed', label: 'Đang mở', icon: Heart },
          { id: 'urgent', label: 'Khẩn cấp', icon: Flame },
          { id: 'my_praying', label: 'Tôi đang hiệp ý', icon: Heart },
          { id: 'my_posts', label: 'Của tôi', icon: User },
          { id: 'bookmarks', label: 'Sổ đã lưu', icon: Bookmark },
        ].map((t) => {
          const Icon = t.icon;
          const active = subMode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubMode(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active ? 'tab-active-rose' : 'tab-inactive'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scope & Anonymous Secondary Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-2">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5"
          >
            <option value="">Mọi phạm vi (Cá nhân & Nhóm)</option>
            <option value="personal">Chỉ Cá nhân</option>
            <option value="group">Chỉ Nhóm nhỏ</option>
          </select>

          <select
            value={anonFilter}
            onChange={(e) => setAnonFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5"
          >
            <option value="">Ẩn danh & Hiện tên</option>
            <option value="true">Chỉ ẩn danh</option>
            <option value="false">Chỉ hiện tên</option>
          </select>
        </div>

        <span className="font-medium text-[var(--text-muted)]">Tổng: {totalCount} bài</span>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {(() => {
        const existingIds = new Set();
        const resolvedServer = [];
        for (const p of posts) {
          const r = resolvePost ? resolvePost(p) : p;
          if (r) {
            existingIds.add(r.postId);
            resolvedServer.push(r);
          }
        }
        const optMatches =
          (subMode === 'prayer_feed' || subMode === 'urgent' || subMode === 'my_posts') && getOptimisticPosts
            ? getOptimisticPosts(existingIds, (x) => {
                if (x.isDraft || x.postType !== 'prayer') return false;
                if (subMode === 'urgent' && !x.isUrgent) return false;
                if (scopeFilter && x.subjectScope !== scopeFilter) return false;
                if (anonFilter === 'true' && !x.anonymous) return false;
                if (anonFilter === 'false' && x.anonymous) return false;
                return true;
              })
            : [];
        const displayList = [...optMatches, ...resolvedServer];

        if (loading && displayList.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--rose-primary)]" />
              Đang tải nan đề...
            </div>
          );
        }

        if (displayList.length === 0) {
          return (
            <div className="card-sanctuary rounded-3xl p-10 text-center">
              <div className="mb-2 text-3xl">🕊️</div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Chưa có bài nào trong mục này
              </p>
            </div>
          );
        }

        return (
          <div className="space-y-4">
            {displayList.map((resolved) => (
              <PostCard key={resolved.postId} post={resolved} currentUser={currentUser} {...cardHandlers} />
            ))}

            {loading && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--rose-primary)]" />
                Đang tải thêm nan đề từ máy chủ...
              </div>
            )}

            {hasMore && (
              <button
                type="button"
                onClick={() => fetchFeed(nextCursor, true)}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] py-2.5 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
              >
                Xem thêm nan đề cũ hơn
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}
