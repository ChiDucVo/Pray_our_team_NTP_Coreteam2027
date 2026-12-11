import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, HeartHandshake, Loader2, Sparkles } from 'lucide-react';
import { callApi } from '../services/api.js';
import { getTodayDateKey } from '../utils/text.js';
import PostCard from './PostCard.jsx';

export default function JourneyView({
  currentUser,
  revisionsKey,
  initialTab = 'prayers',
  postActions,
}) {
  // 3 exact tabs: 'prayers' (Nan đề) | 'thanks' (Cảm tạ) | 'answered' (Được nhậm lời)
  const [tab, setTab] = useState(initialTab);
  const [year, setYear] = useState(getTodayDateKey().slice(0, 4));
  const [month, setMonth] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [anonFilter, setAnonFilter] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [posts, setPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState('');
  const [loading, setLoading] = useState(true);

  const [showYearSummary, setShowYearSummary] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const { resolvePost, getOptimisticPosts, onIngestServerPost, ...cardHandlers } = postActions || {};
  const loadedOnceRef = React.useRef(false);

  const loadJourneyPosts = useCallback(
    async (cursor = '', append = false) => {
      if (!append && !loadedOnceRef.current) setLoading(true);
      try {
        const mode =
          tab === 'thanks'
            ? 'journey_thanks'
            : tab === 'answered'
            ? 'journey_answered'
            : 'journey_prayers';
        const res = await callApi('getPosts', {
          mode,
          year: year === 'ALL' ? '' : year,
          month,
          subjectScope: scopeFilter,
          anonymous: anonFilter,
          cursor,
          limit: 15,
        });
        loadedOnceRef.current = true;
        let items = res.posts || [];
        if (onlyMine) items = items.filter((p) => p.isMine);
        setPosts((prev) => (append ? [...prev, ...items] : items));
        setTotalCount(Number(res.totalCount || 0));
        setHasMore(Boolean(res.hasMore));
        setNextCursor(res.nextCursor || '');
      } finally {
        setLoading(false);
      }
    },
    [tab, year, month, scopeFilter, anonFilter, onlyMine]
  );

  const loadYearSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const targetY = year === 'ALL' ? getTodayDateKey().slice(0, 4) : year;
      const res = await callApi('getYearSummary', { year: targetY });
      setSummaryData(res);
    } finally {
      setSummaryLoading(false);
    }
  }, [year]);

  useEffect(() => {
    loadedOnceRef.current = false;
    setLoading(true);
    loadJourneyPosts('', false);
  }, [loadJourneyPosts]);

  useEffect(() => {
    if (revisionsKey !== 'init') {
      loadJourneyPosts('', false);
    }
  }, [revisionsKey, loadJourneyPosts]);

  useEffect(() => {
    if (showYearSummary) loadYearSummary();
  }, [showYearSummary, loadYearSummary]);

  const yearsOptions = summaryData?.availableYears || [
    getTodayDateKey().slice(0, 4),
    String(Number(getTodayDateKey().slice(0, 4)) - 1),
    String(Number(getTodayDateKey().slice(0, 4)) - 2),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            📖 Hành Trình Cùng Chúa
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Lưu giữ bền vững mọi nan đề, lời cảm tạ và lời cầu nguyện được nhậm qua nhiều năm.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowYearSummary((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--rose-tint)] px-4 py-2 text-xs font-bold text-[var(--rose-primary)] hover:opacity-90"
        >
          <Award className="h-4 w-4" />
          {showYearSummary ? 'Ẩn tổng kết năm' : 'Một năm trong ân điển'}
        </button>
      </div>

      {/* Year Summary Card ("Một năm trong ân điển" — 04_admin_year.png) */}
      {showYearSummary && (
        <section className="card-sanctuary rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-[var(--rose-primary)]">
                {year === 'ALL' ? getTodayDateKey().slice(0, 4) : year}
              </span>
              <h3 className="font-serif-letter text-lg font-bold text-[var(--text-primary)]">
                Một năm trong ân điển
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Cùng cầu nguyện – Cùng chờ đợi – Cùng cảm tạ
              </p>
            </div>
            <button
              type="button"
              onClick={loadYearSummary}
              className="text-xs font-semibold text-[var(--rose-primary)] hover:underline"
            >
              Cập nhật số liệu
            </button>
          </div>

          {summaryLoading || !summaryData ? (
            <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tổng hợp hành trình năm...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--rose-primary)]">
                    {summaryData.stats.personalPrayers}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Nan đề cá nhân</p>
                </div>
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--group-accent)]">
                    {summaryData.stats.groupPrayers}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Nan đề nhóm</p>
                </div>
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--mint-accent)]">
                    {summaryData.stats.answeredInYear}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Nhậm lời trong năm</p>
                </div>
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--admin-accent)]">
                    {summaryData.stats.totalThanksgivings}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Lời cảm tạ ({summaryData.stats.linkedThanks} liên kết)
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--personal-accent)]">
                    {summaryData.stats.prayerParticipations}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Lượt hiệp ý</p>
                </div>
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3">
                  <p className="text-xl font-bold text-[var(--rose-primary)]">
                    {summaryData.stats.companionDays}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Ngày đồng hành (điểm danh)</p>
                </div>
              </div>

              {summaryData.adminReflection && summaryData.adminReflection.closingReflection && (
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-4 text-xs">
                  <p className="font-bold text-[var(--rose-primary)]">Lời chia sẻ cuối năm từ nhóm trưởng:</p>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--text-primary)]">
                    {summaryData.adminReflection.closingReflection}
                  </p>
                  {summaryData.adminReflection.nextYearDirection && (
                    <>
                      <p className="mt-2 font-bold text-[var(--rose-primary)]">Định hướng năm mới:</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[var(--text-secondary)]">
                        {summaryData.adminReflection.nextYearDirection}
                      </p>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* 3 Exact Journey Tabs: Nan đề | Cảm tạ | Được nhậm lời */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'prayers', label: 'Nan đề', icon: HeartHandshake },
          { id: 'thanks', label: 'Cảm tạ', icon: Sparkles },
          { id: 'answered', label: 'Được nhậm lời', icon: CheckCircle2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                active
                  ? 'border-[var(--rose-primary)] bg-[var(--rose-tint)] text-[var(--rose-primary)] shadow-xs'
                  : 'border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filters (Year / Month / Scope / Anonymous / Mine) */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold"
        >
          <option value="ALL">Mọi năm</option>
          {yearsOptions.map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </select>

        <select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5"
        >
          <option value="">Tất cả tháng</option>
          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
            <option key={m} value={m}>
              Tháng {Number(m)}
            </option>
          ))}
        </select>

        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5"
        >
          <option value="">Cá nhân & Nhóm</option>
          <option value="personal">Cá nhân</option>
          <option value="group">Nhóm nhỏ</option>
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

        <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5">
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setOnlyMine(e.target.checked)}
            className="accent-[var(--rose-primary)]"
          />
          <span>Của tôi</span>
        </label>

        <span className="ml-auto text-[var(--text-muted)]">{totalCount} bài</span>
      </div>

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
        const optMatches = getOptimisticPosts
          ? getOptimisticPosts(existingIds, (x) => {
              if (x.isDraft) return false;
              if (tab === 'thanks' && x.postType !== 'thanksgiving') return false;
              if (tab === 'prayers' && x.postType !== 'prayer') return false;
              if (tab === 'answered' && !(x.postType === 'prayer' && x.status === 'answered')) return false;
              if (year !== 'ALL' && String(x.createdAt || '').slice(0, 4) !== year) return false;
              if (month && String(x.createdAt || '').slice(5, 7) !== month) return false;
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
              Đang tải hành trình...
            </div>
          );
        }

        if (displayList.length === 0) {
          return (
            <div className="card-sanctuary rounded-3xl p-10 text-center text-xs text-[var(--text-secondary)]">
              Không có bài đăng nào khớp bộ lọc thời gian này.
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
                Đang tải thêm lịch sử từ máy chủ...
              </div>
            )}

            {hasMore && (
              <button
                type="button"
                onClick={() => loadJourneyPosts(nextCursor, true)}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] py-2.5 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
              >
                Xem thêm lịch sử
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}
