import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Hand,
  KeyRound,
  Mail,
  MessageSquareHeart,
  PenLine,
  Sparkles,
} from 'lucide-react';
import { formatTimeHM } from '../utils/text.js';
import LetterCard from './LetterCard.jsx';

const MOOD_OPTIONS = [
  '🌸 Bình an',
  '✨ Biết ơn',
  '💪 Cần thêm sức',
  '🙏 Đang cầu nguyện',
  '🌧️ Hơi mệt mỏi',
];

export default function HomeView({
  state,
  hideObserverNames,
  onNavigate,
  onManualCheckIn,
  letterActions,
}) {
  const { user, settings, members, checkIns, letters, todayKey } = state;
  const myTodayCheckIn = checkIns.find(
    (c) => c.userId === user.userId && c.dateKey === todayKey
  );

  const [selectedMood, setSelectedMood] = useState(myTodayCheckIn?.mood || MOOD_OPTIONS[0]);
  const [checkInNote, setCheckInNote] = useState(myTodayCheckIn?.note || '');
  const [checkingIn, setCheckingIn] = useState(false);
  const [dismissPwdHint, setDismissPwdHint] = useState(false);

  const todayCheckInMap = Object.fromEntries(
    checkIns.filter((c) => c.dateKey === todayKey).map((c) => [c.userId, c])
  );

  const checkedInCount = members.filter((m) => todayCheckInMap[m.userId]).length;
  const latestLetters = letters.filter((l) => !l.isDraft).slice(0, 2);

  async function submitQuickCheckIn(e) {
    e.preventDefault();
    setCheckingIn(true);
    try {
      await onManualCheckIn(selectedMood, checkInNote);
    } finally {
      setCheckingIn(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Gentle reminder if user is still on default password 123456 */}
      {user.isDefaultPassword && !dismissPwdHint && user.role !== 'admin' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-strong)] bg-[var(--rose-tint)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <KeyRound className="h-4 w-4 shrink-0 text-[var(--rose-primary)]" />
            <span>
              Bạn đang dùng mật khẩu mặc định <strong>123456</strong>. Bạn có thể giữ nguyên hoặc đổi sang mật khẩu riêng trong mục Hồ sơ.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="btn-rose rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              Đổi mật khẩu
            </button>
            <button
              type="button"
              onClick={() => setDismissPwdHint(true)}
              className="rounded-xl px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)]"
            >
              Để sau
            </button>
          </div>
        </div>
      )}

      {/* Hero Daily Focus Banner */}
      <section className="card-sanctuary relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div
          className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full opacity-35 blur-2xl"
          style={{ background: 'radial-gradient(circle, #E896AF 0%, transparent 70%)' }}
        />
        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rose-tint)] px-3 py-1 text-[11px] font-bold text-[var(--rose-primary)]">
              <Sparkles className="h-3.5 w-3.5" />
              Tiêu điểm Core Team hôm nay
            </span>
            <h2 className="font-serif-letter mt-2.5 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
              {settings.pinnedFocusTitle || 'Lời Mời Cầu Nguyện Hôm Nay 🌸'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {settings.pinnedFocusBody}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5 md:flex-col">
            <button
              type="button"
              onClick={() => onNavigate('compose')}
              className="btn-rose inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-sm"
            >
              <PenLine className="h-4 w-4" />
              Tạo Thư Nan Đề Mới
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onNavigate('mailbox')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
              >
                <Mail className="h-3.5 w-3.5 text-[var(--rose-primary)]" />
                Hộp thư ({letters.filter((l) => !l.isDraft).length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
              >
                <MessageSquareHeart className="h-3.5 w-3.5 text-[var(--rose-primary)]" />
                Chat tổng
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Manual Check-In Card + Core Team Presence Row */}
      <section className="card-sanctuary rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Hand className="h-4 w-4 text-[var(--rose-primary)]" />
              Điểm danh Core Team hôm nay ({checkedInCount}/{members.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Bấm điểm danh bằng tay để cả nhóm biết bạn đã có mặt và tâm trạng hôm nay của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('checkin')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rose-primary)] hover:underline"
          >
            Xem lịch sử 7 ngày
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Team Avatars Strip */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {members.map((m) => {
            const ci = todayCheckInMap[m.userId];
            return (
              <div
                key={m.userId}
                className={`flex items-center gap-2.5 rounded-2xl border p-2.5 transition ${
                  ci
                    ? 'border-[var(--mint-border)] bg-[var(--mint-bg)]/60'
                    : 'border-[var(--border-soft)] bg-[var(--bg-main)] opacity-75'
                }`}
              >
                <div
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: m.avatarColor }}
                >
                  {(m.displayName?.[0] || '🌸').toUpperCase()}
                  {ci && (
                    <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-card)] bg-[var(--mint-accent)]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {m.displayName}
                  </p>
                  <p className="truncate text-[10px] text-[var(--text-secondary)]">
                    {ci ? `${ci.mood} • ${formatTimeHM(ci.checkedInAt)}` : 'Chưa điểm danh'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Manual Check-In Form */}
        <form
          onSubmit={submitQuickCheckIn}
          className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3.5"
        >
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[var(--text-secondary)]">
              Tâm trạng hôm nay:
            </span>
            {MOOD_OPTIONS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => setSelectedMood(mood)}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  selectedMood === mood
                    ? 'bg-[var(--rose-primary)] font-semibold text-white'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                }`}
              >
                {mood}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={checkInNote}
              onChange={(e) => setCheckInNote(e.target.value)}
              maxLength={120}
              placeholder="Lời nhắn ngắn hôm nay (tùy chọn, vd: Sẵn sàng cầu nguyện cùng anh em...)"
              className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <button
              type="submit"
              disabled={checkingIn}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                myTodayCheckIn
                  ? 'border border-[var(--mint-border)] bg-[var(--mint-bg)] text-[var(--mint-accent)] hover:opacity-90'
                  : 'btn-rose'
              }`}
            >
              {myTodayCheckIn ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Cập nhật điểm danh
                </>
              ) : (
                <>
                  <Hand className="h-4 w-4" />
                  {checkingIn ? 'Đang điểm danh...' : 'Điểm danh hôm nay'}
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Recent Letters Preview */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            📬 Thư nan đề mới nhất trong Hộp thư
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('mailbox')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rose-primary)] hover:underline"
          >
            Mở toàn bộ Hộp thư
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {latestLetters.length === 0 ? (
          <div className="card-sanctuary rounded-3xl p-8 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Chưa có thư nan đề nào được gửi.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('compose')}
              className="btn-rose mt-3 rounded-2xl px-4 py-2 text-xs font-semibold"
            >
              Viết thư đầu tiên
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {latestLetters.map((letter) => (
              <LetterCard
                key={letter.letterId}
                letter={letter}
                currentUser={user}
                hideObserverNames={hideObserverNames}
                {...letterActions}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
