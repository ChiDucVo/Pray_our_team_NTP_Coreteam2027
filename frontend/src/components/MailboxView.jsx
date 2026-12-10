import React, { useMemo, useState } from 'react';
import { Lock, PenLine, Search, Users } from 'lucide-react';
import LetterCard from './LetterCard.jsx';

export default function MailboxView({
  letters,
  currentUser,
  hideObserverNames,
  initialScope = 'personal',
  highlightLetterId = '',
  onNavigateCompose,
  letterActions,
}) {
  const [scopeTab, setScopeTab] = useState(initialScope);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'active' | 'urgent' | 'answered'
  const [query, setQuery] = useState('');

  // Keep synced when user clicks a notification or redirects after sending
  React.useEffect(() => {
    if (initialScope) setScopeTab(initialScope);
  }, [initialScope]);

  React.useEffect(() => {
    if (highlightLetterId) {
      setFilterMode('all');
      setQuery('');
    }
  }, [highlightLetterId]);

  const publicLetters = useMemo(() => letters.filter((l) => !l.isDraft), [letters]);
  const personalCount = publicLetters.filter((l) => l.scope === 'personal').length;
  const groupCount = publicLetters.filter((l) => l.scope === 'group').length;

  const filteredLetters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicLetters.filter((l) => {
      if (l.scope !== scopeTab) return false;
      if (filterMode === 'active' && l.status !== 'active') return false;
      if (filterMode === 'urgent' && (!l.isUrgent || l.status === 'answered')) return false;
      if (filterMode === 'answered' && l.status !== 'answered') return false;
      if (q) {
        const hay = `${l.title} ${l.content} ${(l.tags || []).join(' ')} ${
          l.scope === 'group' ? l.authorDisplay : ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publicLetters, scopeTab, filterMode, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            📬 Hộp Thư Nan Đề Chung
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Tất cả thành viên cùng đọc, cầu nguyện, thả icon nhanh hoặc gửi tin nhắn khích lệ riêng cho nhau.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateCompose}
          className="btn-rose inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold shadow-sm"
        >
          <PenLine className="h-4 w-4" />
          Tạo Thư Mới
        </button>
      </div>

      {/* 2 Main Scope Tabs: Cá nhân (Ẩn danh) & Nhóm nhỏ (Cả nhóm) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setScopeTab('personal')}
          className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition ${
            scopeTab === 'personal'
              ? 'border-[var(--personal-accent)] bg-[var(--personal-bg)] shadow-sm'
              : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:bg-[var(--personal-bg)]/50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--personal-accent)] text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--personal-accent)] sm:text-sm">
                Mục Cá Nhân
              </p>
              <p className="hidden text-[11px] text-[var(--text-secondary)] sm:block">
                Public thư • Ẩn danh tên người gửi
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 text-xs font-bold text-[var(--personal-accent)]">
            {personalCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setScopeTab('group')}
          className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition ${
            scopeTab === 'group'
              ? 'border-[var(--group-accent)] bg-[var(--group-bg)] shadow-sm'
              : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:bg-[var(--group-bg)]/50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--group-accent)] text-white">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--group-accent)] sm:text-sm">
                Mục Nhóm Nhỏ
              </p>
              <p className="hidden text-[11px] text-[var(--text-secondary)] sm:block">
                Public cả thư lẫn tên người gửi
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 text-xs font-bold text-[var(--group-accent)]">
            {groupCount}
          </span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'active', label: '🙏 Đang cầu nguyện' },
            { id: 'urgent', label: '🔥 Khẩn thiết' },
            { id: 'answered', label: '✨ Lời chứng (Đã nhậm lời)' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === f.id
                  ? 'bg-[var(--rose-primary)] text-white'
                  : 'border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo nội dung hoặc thẻ..."
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] py-2 pr-3 pl-8 text-xs outline-none focus:border-[var(--rose-primary)]"
          />
        </div>
      </div>

      {/* Letters Feed */}
      {filteredLetters.length === 0 ? (
        <div className="card-sanctuary rounded-3xl p-10 text-center">
          <div className="mb-2 text-3xl">{scopeTab === 'personal' ? '🕊️' : '💌'}</div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Chưa có lá thư nào ở mục này
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Hãy vào mục Tạo Thư để viết nan đề và gửi vào{' '}
            {scopeTab === 'personal' ? 'Mục Cá nhân (ẩn danh)' : 'Mục Cả nhóm'} nhé.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLetters.map((letter) => (
            <LetterCard
              key={letter.letterId}
              letter={letter}
              currentUser={currentUser}
              hideObserverNames={hideObserverNames}
              highlighted={highlightLetterId === letter.letterId}
              {...letterActions}
            />
          ))}
        </div>
      )}
    </div>
  );
}
