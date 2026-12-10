import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Filter, Loader2, Search, Sparkles, X } from 'lucide-react';
import { callApi } from '../services/api.js';
import { formatDateVN } from '../utils/text.js';

export default function GlobalSearchModal({
  open,
  onClose,
  members,
  onOpenPostDetail,
}) {
  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    kind: 'all',
    status: '',
    subjectScope: '',
    anonymous: '',
    dateField: 'createdAt',
    dateFrom: '',
    dateTo: '',
    year: '',
    month: '',
    authorUserId: '',
    tag: '',
    onlyMine: false,
    onlyPrayed: false,
    onlyBookmarked: false,
    onlyUrgent: false,
  });
  const [sort, setSort] = useState('newest');
  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const isComposingRef = useRef(false);
  const seqRef = useRef(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const focusId = setTimeout(() => inputRef.current?.focus(), 80);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const executeSearch = useCallback(
    async (offset = 0, append = false) => {
      const seq = ++seqRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await callApi('searchPosts', {
          query: query.trim(),
          filters,
          sort,
          offset,
          limit: 15,
        });
        if (seq !== seqRef.current) return; // Discard out-of-order response
        setResults((prev) => (append ? [...prev, ...(res.results || [])] : res.results || []));
        setTotalCount(Number(res.totalCount || 0));
        setHasMore(Boolean(res.hasMore));
        setHasSearched(true);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(err.message || 'Không thể tìm kiếm lúc này.');
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    },
    [query, filters, sort]
  );

  // Debounce 380ms when typing outside IME composition
  useEffect(() => {
    if (!open) return undefined;
    if (isComposingRef.current) return undefined;
    const hasActiveFilter =
      query.trim() !== '' ||
      filters.kind !== 'all' ||
      filters.status !== '' ||
      filters.subjectScope !== '' ||
      filters.anonymous !== '' ||
      filters.dateFrom !== '' ||
      filters.dateTo !== '' ||
      filters.year !== '' ||
      filters.month !== '' ||
      filters.authorUserId !== '' ||
      filters.tag !== '' ||
      filters.onlyMine ||
      filters.onlyPrayed ||
      filters.onlyBookmarked ||
      filters.onlyUrgent;

    if (!hasActiveFilter) {
      setResults([]);
      setTotalCount(0);
      setHasSearched(false);
      return undefined;
    }

    const timer = setTimeout(() => {
      executeSearch(0, false);
    }, 380);
    return () => clearTimeout(timer);
  }, [open, query, filters, sort, executeSearch]);

  if (!open) return null;

  function clearAll() {
    setQuery('');
    setFilters({
      kind: 'all',
      status: '',
      subjectScope: '',
      anonymous: '',
      dateField: 'createdAt',
      dateFrom: '',
      dateTo: '',
      year: '',
      month: '',
      authorUserId: '',
      tag: '',
      onlyMine: false,
      onlyPrayed: false,
      onlyBookmarked: false,
      onlyUrgent: false,
    });
    setSort('newest');
    setResults([]);
    setTotalCount(0);
    setHasSearched(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm toàn lịch sử"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-2 pt-4 backdrop-blur-xs sm:p-6"
    >
      <div className="card-sanctuary flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl">
        {/* Header Search Input */}
        <div className="border-b border-[var(--border-soft)] bg-[var(--bg-soft)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-serif-letter text-base font-bold text-[var(--text-primary)]">
                🔍 Tìm kiếm thông minh toàn hành trình
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Tìm trong mọi năm được phép xem (có/không dấu, tiêu đề, cập nhật, cảm tạ, tác giả công khai)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng tìm kiếm"
              className="min-h-[40px] min-w-[40px] rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-card)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeSearch(0, false);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  setQuery(e.target.value);
                }}
                placeholder="Nhập từ khóa (vd: suc khoe gia dinh, tạ ơn...)"
                className="w-full min-w-0 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] py-2.5 pr-3 pl-10 text-sm outline-none focus:border-[var(--rose-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-2xl border px-3 py-2 text-xs font-semibold transition ${
                showFilters
                  ? 'border-[var(--rose-primary)] bg-[var(--rose-tint)] text-[var(--rose-primary)]'
                  : 'border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">Bộ lọc</span>
            </button>

            <button
              type="submit"
              className="btn-rose min-h-[42px] shrink-0 rounded-2xl px-4 py-2 text-xs font-semibold"
            >
              Tìm
            </button>
          </form>

          {/* Quick Kind Tabs */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'prayer', label: 'Nan đề' },
                { id: 'thanksgiving', label: 'Cảm tạ' },
                { id: 'answered', label: 'Được nhậm lời' },
              ].map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, kind: k.id }))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    filters.kind === k.id
                      ? 'bg-[var(--rose-primary)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={clearAll}
              className="text-[11px] font-semibold text-[var(--rose-primary)] hover:underline"
            >
              Xóa bộ lọc
            </button>
          </div>
        </div>

        {/* Advanced Filter Panel */}
        {showFilters && (
          <div className="border-b border-[var(--border-soft)] bg-[var(--bg-main)] p-4 text-xs space-y-3 overflow-y-auto max-h-64">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Loại ngày</label>
                <select
                  value={filters.dateField}
                  onChange={(e) => setFilters((f) => ({ ...f, dateField: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                >
                  <option value="createdAt">Ngày gửi</option>
                  <option value="updatedAt">Ngày cập nhật</option>
                  <option value="answeredAt">Ngày nhậm lời</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Từ ngày</label>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Đến ngày</label>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Phạm vi</label>
                <select
                  value={filters.subjectScope}
                  onChange={(e) => setFilters((f) => ({ ...f, subjectScope: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                >
                  <option value="">Tất cả</option>
                  <option value="personal">Cá nhân</option>
                  <option value="group">Nhóm nhỏ</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Ẩn danh</label>
                <select
                  value={filters.anonymous}
                  onChange={(e) => setFilters((f) => ({ ...f, anonymous: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                >
                  <option value="">Tất cả</option>
                  <option value="true">Chỉ bài ẩn danh</option>
                  <option value="false">Chỉ bài hiện tên</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  Tác giả công khai
                </label>
                <select
                  value={filters.authorUserId}
                  onChange={(e) => setFilters((f) => ({ ...f, authorUserId: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5"
                >
                  <option value="">Tất cả (không gồm ẩn danh)</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.onlyMine}
                  onChange={(e) => setFilters((f) => ({ ...f, onlyMine: e.target.checked }))}
                  className="accent-[var(--rose-primary)]"
                />
                <span>Bài của tôi</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.onlyPrayed}
                  onChange={(e) => setFilters((f) => ({ ...f, onlyPrayed: e.target.checked }))}
                  className="accent-[var(--rose-primary)]"
                />
                <span>Tôi đang hiệp ý</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.onlyBookmarked}
                  onChange={(e) => setFilters((f) => ({ ...f, onlyBookmarked: e.target.checked }))}
                  className="accent-[var(--rose-primary)]"
                />
                <span>Đã lưu sổ</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.onlyUrgent}
                  onChange={(e) => setFilters((f) => ({ ...f, onlyUrgent: e.target.checked }))}
                  className="accent-[var(--rose-primary)]"
                />
                <span>Khẩn cấp</span>
              </label>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="ml-auto rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1"
              >
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
                <option value="relevance">Liên quan nhất</option>
              </select>
            </div>
          </div>
        )}

        {/* Results Feed */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {loading && results.length === 0 && (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--rose-primary)]" />
              Đang tìm kiếm trong lịch sử...
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-[var(--rose-primary)]" />
              Gõ từ khóa hoặc mở <strong>Bộ lọc</strong> để tìm nan đề, lời cảm tạ và hành trình qua các năm.
            </div>
          )}

          {!loading && !error && hasSearched && results.length === 0 && (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
              Không tìm thấy kết quả phù hợp trong phạm vi bạn được phép xem.
            </div>
          )}

          {hasSearched && results.length > 0 && (
            <>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                Tìm thấy {totalCount} kết quả phù hợp
              </p>
              {results.map((item) => (
                <button
                  key={item.postId}
                  type="button"
                  onClick={() => {
                    onOpenPostDetail(item.postId);
                    onClose();
                  }}
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3.5 text-left transition hover:border-[var(--rose-primary)] hover:bg-[var(--bg-card)]"
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.postType === 'thanksgiving'
                            ? 'bg-[var(--group-bg)] text-[var(--group-accent)]'
                            : item.status === 'answered'
                            ? 'bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                            : 'bg-[var(--rose-tint)] text-[var(--rose-primary)]'
                        }`}
                      >
                        {item.postType === 'thanksgiving'
                          ? 'Cảm tạ'
                          : item.status === 'answered'
                          ? 'Được nhậm lời'
                          : item.status === 'waiting'
                          ? 'Chờ đợi'
                          : item.status === 'closed'
                          ? 'Khép lại'
                          : 'Đang cầu nguyện'}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {item.subjectScope === 'personal' ? 'Cá nhân' : 'Nhóm nhỏ'} •{' '}
                        {item.authorDisplay}
                      </span>
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Gửi {formatDateVN(item.createdAt)}
                      {item.answeredAt ? ` • Nhậm ${formatDateVN(item.answeredAt)}` : ''}
                    </span>
                  </div>

                  {item.title && (
                    <p className="font-serif-letter text-sm font-bold text-[var(--text-primary)]">
                      {item.title}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {item.searchSnippet || item.content}
                  </p>
                </button>
              ))}

              {hasMore && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => executeSearch(results.length, true)}
                  className="w-full rounded-2xl border border-[var(--border-strong)] py-2.5 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                >
                  {loading ? 'Đang tải thêm...' : 'Xem thêm kết quả'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
