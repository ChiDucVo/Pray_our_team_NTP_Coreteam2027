import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Hand,
  HeartHandshake,
  PenLine,
  Sparkles,
} from 'lucide-react';
import { formatDateVN, formatTimeHM } from '../utils/text.js';
import PostCard from './PostCard.jsx';

const MOOD_OPTIONS = [
  '🌸 Bình an',
  '✨ Biết ơn',
  '💪 Cần thêm sức',
  '🙏 Đang cầu nguyện',
  '🌧️ Hơi mệt mỏi',
];

export default function HomeView({
  state,
  onNavigate,
  onManualCheckIn,
  onRetryMutation,
  postActions,
}) {
  const { user, todayDevotion, dashboardStats, members, checkIns, posts, todayKey, checkInMutation } = state;
  const myTodayCheckIn = checkIns.find(
    (c) => c.userId === user.userId && c.dateKey === todayKey
  );

  const [selectedMood, setSelectedMood] = useState(myTodayCheckIn?.mood || MOOD_OPTIONS[0]);
  const [checkInNote, setCheckInNote] = useState(myTodayCheckIn?.note || '');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty && myTodayCheckIn) {
      setSelectedMood(myTodayCheckIn.mood || MOOD_OPTIONS[0]);
      setCheckInNote(myTodayCheckIn.note || '');
    }
  }, [myTodayCheckIn?.mood, myTodayCheckIn?.note, dirty]);

  const todayCheckInMap = Object.fromEntries(
    checkIns.filter((c) => c.dateKey === todayKey).map((c) => [c.userId, c])
  );
  const checkedInCount = members.filter((m) => todayCheckInMap[m.userId]).length;

  const urgentOrOpenPrayers = posts
    .filter((p) => p.postType === 'prayer' && (p.status === 'praying' || p.status === 'waiting'))
    .sort((a, b) => (b.isUrgent ? 1 : 0) - (a.isUrgent ? 1 : 0))
    .slice(0, 2);

  const recentThanksOrAnswered = posts
    .filter((p) => p.postType === 'thanksgiving' || (p.postType === 'prayer' && p.status === 'answered'))
    .slice(0, 2);

  function submitQuickCheckIn(e) {
    e.preventDefault();
    setDirty(false);
    onManualCheckIn(selectedMood, checkInNote);
  }

  return (
    <div className="space-y-6">
      {/* Daily Devotion Card (Lời Chúa mỗi ngày — VIE1925) */}
      <section className="card-sanctuary relative overflow-hidden rounded-3xl p-5 sm:p-7">
        <div
          className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full opacity-35 blur-2xl"
          style={{ background: 'radial-gradient(circle, #E896AF 0%, transparent 70%)' }}
        />
        <div className="relative space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rose-tint)] px-3 py-1 text-[11px] font-bold text-[var(--rose-primary)]">
              <BookOpen className="h-3.5 w-3.5" />
              Lời Chúa mỗi ngày • {formatDateVN(todayDevotion?.dateKey || todayKey)}
            </span>
            {todayDevotion?.hasTodayDevotion && (
              <span className="rounded-full border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                Kinh Thánh Bản Truyền Thống 1925 · VIE1925
              </span>
            )}
          </div>

          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
            {todayDevotion?.title || 'Lời mời cầu nguyện hôm nay 🌸'}
          </h2>

          {todayDevotion?.hasTodayDevotion && todayDevotion.verseText ? (
            <blockquote className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-4">
              <p className="font-serif-letter text-[15px] leading-relaxed italic text-[var(--text-primary)]">
                “{todayDevotion.verseText}”
              </p>
              <footer className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--rose-primary)]">
                <span>{todayDevotion.verseRef} · VIE1925</span>
                {todayDevotion.sourceNote && (
                  <span className="font-normal text-[11px] text-[var(--text-muted)]">
                    {todayDevotion.sourceNote}
                  </span>
                )}
              </footer>
            </blockquote>
          ) : (
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Chưa có nội dung Lời Chúa mới cho ngày hôm nay ({formatDateVN(todayKey)}).
            </p>
          )}

          {todayDevotion?.blessing && (
            <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-3">
              <p className="text-[11px] font-bold text-[var(--rose-primary)]">
                Lời chúc / chia sẻ từ nhóm trưởng:
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {todayDevotion.blessing}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 3 Quick Overview Cards + Main CTA */}
      <section className="space-y-3">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('prayer')}
            className="card-sanctuary rounded-2xl p-3.5 text-left transition hover:border-[var(--rose-primary)] sm:p-4"
          >
            <p className="text-xl font-bold text-[var(--rose-primary)] sm:text-2xl">
              {dashboardStats?.openPrayers || 0}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-secondary)] sm:text-xs">
              Đang cầu nguyện
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('journey', { tab: 'answered' })}
            className="card-sanctuary rounded-2xl p-3.5 text-left transition hover:border-[var(--mint-accent)] sm:p-4"
          >
            <p className="text-xl font-bold text-[var(--mint-accent)] sm:text-2xl">
              {dashboardStats?.answeredPrayers || 0}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-secondary)] sm:text-xs">
              Đã nhậm lời
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('checkin')}
            className="card-sanctuary rounded-2xl p-3.5 text-left transition hover:border-[var(--rose-primary)] sm:p-4"
          >
            <p className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
              {checkedInCount}/{members.length}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-secondary)] sm:text-xs">
              Điểm danh hôm nay
            </p>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('compose')}
          className="btn-rose flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold shadow-sm"
        >
          <PenLine className="h-4 w-4" />
          + Gửi nan đề / lời cảm tạ mới
        </button>
      </section>

      {/* Manual Check-In Card */}
      <section className="card-sanctuary rounded-3xl p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)] sm:text-base">
            <Hand className="h-4 w-4 text-[var(--rose-primary)]" />
            Điểm danh hôm nay ({checkedInCount}/{members.length})
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('checkin')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rose-primary)] hover:underline"
          >
            Xem lịch sử
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {members.map((m) => {
            const ci = todayCheckInMap[m.userId];
            return (
              <div
                key={m.userId}
                className={`flex items-center gap-2 rounded-2xl border p-2 transition ${
                  ci
                    ? 'border-[var(--mint-border)] bg-[var(--mint-bg)]/60'
                    : 'border-[var(--border-soft)] bg-[var(--bg-main)] opacity-75'
                }`}
              >
                <div
                  className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: m.avatarColor }}
                >
                  {(m.displayName?.[0] || '🌸').toUpperCase()}
                  {ci && (
                    <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-card)] bg-[var(--mint-accent)]" />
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

        <form
          onSubmit={submitQuickCheckIn}
          className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3"
        >
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {MOOD_OPTIONS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => {
                  setSelectedMood(mood);
                  setDirty(true);
                }}
                className={`rounded-full px-2.5 py-1 text-xs transition ${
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
              onChange={(e) => {
                setCheckInNote(e.target.value);
                setDirty(true);
              }}
              maxLength={120}
              placeholder="Lời nhắn ngắn hôm nay (tùy chọn)..."
              className="min-w-0 flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <button
              type="submit"
              className={`inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                myTodayCheckIn
                  ? 'border border-[var(--mint-border)] bg-[var(--mint-bg)] text-[var(--mint-accent)]'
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
                  Điểm danh hôm nay
                </>
              )}
            </button>
          </div>
          {checkInMutation && checkInMutation.status !== 'sent' && (
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>
                {checkInMutation.status === 'failed'
                  ? `⚠️ Chưa lưu điểm danh: ${checkInMutation.lastError}`
                  : checkInMutation.status === 'retrying'
                  ? '🔄 Đang thử đồng bộ điểm danh lại...'
                  : '⏳ Đang đồng bộ điểm danh ở chế độ nền...'}
              </span>
              {checkInMutation.status === 'failed' && onRetryMutation && (
                <button
                  type="button"
                  onClick={() => onRetryMutation(checkInMutation.id, null)}
                  className="font-semibold text-[var(--rose-primary)] hover:underline"
                >
                  Thử lại
                </button>
              )}
            </div>
          )}
        </form>
      </section>

      {/* Open / Urgent Prayers Highlight */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-base font-bold text-[var(--text-primary)]">
            <HeartHandshake className="h-4 w-4 text-[var(--rose-primary)]" />
            Nan đề cần hiệp ý gần đây
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('prayer')}
            className="text-xs font-semibold text-[var(--rose-primary)] hover:underline"
          >
            Xem tất cả →
          </button>
        </div>

        {urgentOrOpenPrayers.length === 0 ? (
          <div className="card-sanctuary rounded-3xl p-6 text-center text-xs text-[var(--text-secondary)]">
            Chưa có nan đề nào đang mở. Hãy nhấn nút <strong>+ Gửi nan đề / lời cảm tạ</strong> để chia sẻ nhé!
          </div>
        ) : (
          <div className="space-y-4">
            {urgentOrOpenPrayers.map((p) => (
              <PostCard key={p.postId} post={p} currentUser={user} compact {...postActions} />
            ))}
          </div>
        )}
      </section>

      {/* Recent Thanksgiving & Answered Prayers */}
      {recentThanksOrAnswered.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-base font-bold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--mint-accent)]" />
              Cảm tạ & Lời cầu nguyện được nhậm gần đây
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('journey', { tab: 'thanks' })}
              className="text-xs font-semibold text-[var(--rose-primary)] hover:underline"
            >
              Xem hành trình →
            </button>
          </div>
          <div className="space-y-4">
            {recentThanksOrAnswered.map((p) => (
              <PostCard key={p.postId} post={p} currentUser={user} compact {...postActions} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
