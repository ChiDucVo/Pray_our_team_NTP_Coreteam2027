import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flame,
  Heart,
  Lock,
  MailPlus,
  MessageCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ALLOWED_STORY_ICONS } from '../services/localStoreBackend.js';
import { formatRelativeTime } from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

export default function LetterCard({
  letter,
  currentUser,
  hideObserverNames,
  highlighted,
  onTogglePrayer,
  onToggleReaction,
  onSendEncouragement,
  onAddComment,
  onMarkAnswered,
  onDeleteLetter,
}) {
  const [floatingIcons, setFloatingIcons] = useState([]);
  const [showEncourageBox, setShowEncourageBox] = useState(false);
  const [encText, setEncText] = useState('');
  const [encHideSender, setEncHideSender] = useState(false);
  const [showEncEmoji, setShowEncEmoji] = useState(false);
  const [encSending, setEncSending] = useState(false);

  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyAsAnonAuthor, setReplyAsAnonAuthor] = useState(true);
  const [commentSending, setCommentSending] = useState(false);

  const isPersonal = letter.scope === 'personal';
  const isAnswered = letter.status === 'answered';
  const isAdmin = currentUser?.role === 'admin';
  const canManage = letter.isMine || isAdmin;

  function triggerFloat(icon) {
    const id = Date.now() + Math.random();
    setFloatingIcons((prev) => [...prev, { id, icon }]);
    setTimeout(() => {
      setFloatingIcons((prev) => prev.filter((item) => item.id !== id));
    }, 1300);
  }

  async function handlePrayClick() {
    if (!letter.hasPrayed) triggerFloat('🩷');
    await onTogglePrayer(letter.letterId);
  }

  async function handleStoryIconClick(icon) {
    const already = letter.myReactions?.includes(icon);
    if (!already) triggerFloat(icon);
    await onToggleReaction(letter.letterId, icon);
  }

  async function submitEncouragement(e) {
    e.preventDefault();
    if (!encText.trim()) return;
    setEncSending(true);
    try {
      await onSendEncouragement(letter.letterId, encText.trim(), encHideSender);
      setEncText('');
      setShowEncourageBox(false);
      triggerFloat('💌');
    } finally {
      setEncSending(false);
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setCommentSending(true);
    try {
      await onAddComment(letter.letterId, commentText.trim(), isPersonal && letter.isMine ? replyAsAnonAuthor : false);
      setCommentText('');
    } finally {
      setCommentSending(false);
    }
  }

  const accentStyle = isPersonal
    ? {
        borderColor: highlighted ? 'var(--rose-primary)' : 'var(--personal-border)',
        badgeBg: 'var(--personal-bg)',
        badgeColor: 'var(--personal-accent)',
      }
    : {
        borderColor: highlighted ? 'var(--rose-primary)' : 'var(--group-border)',
        badgeBg: 'var(--group-bg)',
        badgeColor: 'var(--group-accent)',
      };

  return (
    <article
      id={`letter-${letter.letterId}`}
      style={{ borderColor: accentStyle.borderColor }}
      className={`card-sanctuary relative overflow-hidden rounded-3xl p-5 transition sm:p-6 ${
        highlighted ? 'ring-2 ring-[var(--rose-primary)]' : ''
      } ${letter.isUrgent && !isAnswered ? 'shadow-md' : ''}`}
    >
      {/* Floating heart / story reaction animation */}
      <div className="pointer-events-none absolute right-8 bottom-16 z-20 flex gap-2">
        {floatingIcons.map((f) => (
          <span key={f.id} className="animate-float-up text-2xl">
            {f.icon}
          </span>
        ))}
      </div>

      {/* Top metadata row */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-sm"
            style={{ backgroundColor: letter.authorAvatarColor || 'var(--rose-primary)' }}
          >
            {isPersonal ? '🕊️' : (letter.authorDisplay?.[0] || '🌸').toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {letter.authorDisplay}
              </span>
              {letter.isMine && (
                <span className="rounded-full bg-[var(--rose-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--rose-primary)]">
                  Thư của bạn
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {formatRelativeTime(letter.createdAt)}
            </p>
          </div>
        </div>

        {/* Scope & Status Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            style={{ backgroundColor: accentStyle.badgeBg, color: accentStyle.badgeColor }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          >
            {isPersonal ? <Lock className="h-3 w-3" /> : <Users className="h-3 w-3" />}
            {isPersonal ? 'Cá nhân (Ẩn danh)' : 'Nhóm nhỏ'}
          </span>

          {letter.isUrgent && !isAnswered && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <Flame className="h-3 w-3" />
              Khẩn thiết
            </span>
          )}

          {isAnswered && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--mint-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--mint-accent)]">
              <CheckCircle2 className="h-3 w-3" />
              Đã được nhậm lời ✨
            </span>
          )}
        </div>
      </div>

      {/* Observer Reveal Banner (STRICTLY Admin only, toggleable for meetings) */}
      {isPersonal && isAdmin && letter.observerAuthor && !hideObserverNames && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-xs text-[var(--admin-accent)]">
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span>
            <strong>Góc nhìn Người quan sát:</strong> Gửi bởi{' '}
            <strong>{letter.observerAuthor.displayName}</strong> (@{letter.observerAuthor.username} —{' '}
            {letter.observerAuthor.fullName})
          </span>
        </div>
      )}

      {/* Letter Title & Body */}
      {letter.title && (
        <h3 className="font-serif-letter mb-2 text-lg font-bold text-[var(--text-primary)]">
          {letter.title}
        </h3>
      )}

      <div className="font-serif-letter whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--text-primary)]">
        {letter.content}
      </div>

      {/* Tags */}
      {letter.tags?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {letter.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* Story-style Quick Encouragement Reaction Bar (Available to ALL members + Admin) */}
      <div className="mt-4 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/70 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Thả icon khích lệ nhanh cho tác giả:
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {ALLOWED_STORY_ICONS.map((icon) => {
              const count = letter.reactionCounts?.[icon] || 0;
              const active = letter.myReactions?.includes(icon);
              return (
                <button
                  key={icon}
                  type="button"
                  onClick={() => handleStoryIconClick(icon)}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs transition hover:scale-105 ${
                    active
                      ? 'bg-[var(--rose-tint)] font-bold text-[var(--rose-primary)] ring-1 ring-[var(--rose-primary)]'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                  }`}
                >
                  <span>{icon}</span>
                  {count > 0 && <span className="text-[11px]">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Action Bar */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrayClick}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold transition ${
              letter.hasPrayed
                ? 'bg-[var(--rose-primary)] text-white shadow-sm'
                : 'border border-[var(--border-strong)] bg-[var(--bg-main)] text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${letter.hasPrayed ? 'fill-current' : ''}`} />
            <span>{letter.hasPrayed ? 'Đã cầu nguyện' : '🙏 Tôi đã cầu nguyện'}</span>
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">
              {letter.prayerCount || 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowEncourageBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
          >
            <MailPlus className="h-3.5 w-3.5 text-[var(--rose-primary)]" />
            <span>Khích lệ riêng</span>
          </button>

          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-soft)]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Bình luận ({letter.comments?.length || 0})</span>
          </button>
        </div>

        {/* Author / Admin Controls */}
        {canManage && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onMarkAnswered(letter.letterId)}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                isAnswered
                  ? 'bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                  : 'border border-[var(--mint-border)] bg-[var(--bg-main)] text-[var(--mint-accent)] hover:bg-[var(--mint-bg)]'
              }`}
              title="Cập nhật trạng thái đã nhậm lời"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isAnswered ? 'Mở lại nan đề' : 'Đã nhậm lời'}
            </button>
            <button
              type="button"
              onClick={() => onDeleteLetter(letter.letterId)}
              className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-red-50 hover:text-red-600"
              title="Xóa thư"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Private Encouragement Composer & Thread */}
      {showEncourageBox && (
        <div className="mt-3 rounded-2xl border border-[var(--rose-primary)]/40 bg-[var(--rose-tint)]/55 p-3.5">
          <div className="mb-2 flex items-start gap-2 text-xs text-[var(--text-secondary)]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rose-primary)]" />
            <p>
              Lời nhắn này chỉ gửi riêng đến <strong>Thông báo Cá nhân</strong> của người viết thư.
              {isPersonal
                ? ' Với thư Cá nhân, danh tính của tác giả vẫn được giữ ẩn danh hoàn toàn với bạn.'
                : ''}
            </p>
          </div>
          <form onSubmit={submitEncouragement} className="space-y-2.5">
            <div className="relative">
              <textarea
                rows={2}
                value={encText}
                onChange={(e) => setEncText(e.target.value)}
                placeholder="Viết vài lời nâng đỡ, câu Kinh Thánh hoặc chia sẻ chân thành gửi riêng đến bạn ấy..."
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowEncEmoji((v) => !v)}
                className="absolute right-2 bottom-2 rounded-lg bg-[var(--bg-soft)] px-2 py-0.5 text-xs hover:bg-[var(--rose-tint)]"
              >
                😊 Icon
              </button>
              {showEncEmoji && (
                <EmojiPickerPopover
                  align="right"
                  onSelect={(em) => setEncText((prev) => prev + em)}
                  onClose={() => setShowEncEmoji(false)}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={encHideSender}
                  onChange={(e) => setEncHideSender(e.target.checked)}
                  className="accent-[var(--rose-primary)]"
                />
                <span>Gửi khích lệ ẩn danh tên của tôi</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowEncourageBox(false)}
                  className="rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-card)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={encSending || !encText.trim()}
                  className="btn-rose inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Send className="h-3.5 w-3.5" />
                  {encSending ? 'Đang gửi...' : 'Gửi riêng'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Private Encouragements Visible ONLY to Author or Sender */}
      {letter.privateEncouragements?.length > 0 && (
        <div className="mt-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
          <p className="mb-2 text-[11px] font-bold text-[var(--rose-primary)]">
            💌 Tin nhắn khích lệ riêng ({letter.privateEncouragements.length}):
          </p>
          <div className="space-y-1.5">
            {letter.privateEncouragements.map((pm) => (
              <div
                key={pm.id}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{pm.senderLabel}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatRelativeTime(pm.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-[var(--text-secondary)]">{pm.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Public Comments Section */}
      {showComments && (
        <div className="mt-3 space-y-2.5 border-t border-[var(--border-soft)] pt-3">
          {letter.comments?.length > 0 ? (
            <div className="space-y-2">
              {letter.comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {c.authorLabel}
                      {c.observerRealAuthor && !hideObserverNames && (
                        <span className="ml-1.5 text-[10px] font-normal text-[var(--admin-accent)]">
                          (👁️ {c.observerRealAuthor})
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {formatRelativeTime(c.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{c.content}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Chưa có bình luận khích lệ nào.</p>
          )}

          <form onSubmit={submitComment} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Viết bình luận khích lệ công khai..."
                className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <button
                type="submit"
                disabled={commentSending || !commentText.trim()}
                className="btn-rose rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                Gửi
              </button>
            </div>
            {isPersonal && letter.isMine && (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={replyAsAnonAuthor}
                  onChange={(e) => setReplyAsAnonAuthor(e.target.checked)}
                  className="accent-[var(--personal-accent)]"
                />
                <span>Hiển thị tên tôi là "Tác giả ẩn danh 🕊️" khi trả lời trên thư này</span>
              </label>
            )}
          </form>
        </div>
      )}
    </article>
  );
}
