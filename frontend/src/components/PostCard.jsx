import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Flame,
  Heart,
  Link2,
  Lock,
  MailPlus,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { REACTION_ICONS } from '../services/localStoreBackend.js';
import { formatDateVN, formatRelativeTime } from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const STATUS_BADGES = {
  praying: { label: 'Đang cầu nguyện', bg: 'var(--rose-tint)', color: 'var(--rose-primary)' },
  waiting: { label: 'Tiếp tục chờ đợi', bg: 'var(--admin-bg)', color: 'var(--admin-accent)' },
  answered: { label: 'Đã được nhậm lời ✨', bg: 'var(--mint-bg)', color: 'var(--mint-accent)' },
  closed: { label: 'Khép lại', bg: 'var(--bg-soft)', color: 'var(--text-secondary)' },
  published: { label: 'Lời cảm tạ', bg: 'var(--group-bg)', color: 'var(--group-accent)' },
};

function SyncBadgeChip({ syncStatus, labelOverride = '' }) {
  if (!syncStatus) return null;
  if (syncStatus === 'queued' || syncStatus === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
        {labelOverride || 'Đang đồng bộ...'}
      </span>
    );
  }
  if (syncStatus === 'retrying') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
        {labelOverride || 'Đang thử lại...'}
      </span>
    );
  }
  if (syncStatus === 'sent') {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--mint-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--mint-accent)]">
        <Check className="h-2.5 w-2.5" />
        {labelOverride || 'Đã gửi'}
      </span>
    );
  }
  if (syncStatus === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-300">
        <AlertCircle className="h-2.5 w-2.5" />
        {labelOverride || 'Chưa gửi được'}
      </span>
    );
  }
  return null;
}

function PostCard({
  post,
  currentUser,
  compact = false,
  searchSnippet = '',
  defaultShowComments = false,
  deepLinkTarget = null,
  onTogglePrayer,
  onToggleThanks,
  onSetReaction,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onSendEncouragement,
  onToggleBookmark,
  onDeletePost,
  onRetryMutation,
  onCancelMutation,
  onOpenDetail,
  onOpenAnsweredModal,
}) {
  const [floatingIcons, setFloatingIcons] = useState([]);
  const [showReactionsBar, setShowReactionsBar] = useState(false);
  const [showEncourageBox, setShowEncourageBox] = useState(false);
  const [encText, setEncText] = useState('');
  const [encHideSender, setEncHideSender] = useState(false);
  const [showEncEmoji, setShowEncEmoji] = useState(false);

  const [showComments, setShowComments] = useState(
    Boolean(defaultShowComments || deepLinkTarget?.commentId || deepLinkTarget?.focus === 'comments')
  );
  const highlightCommentId = String(deepLinkTarget?.commentId || '');
  const highlightEncouragementId = String(deepLinkTarget?.encouragementId || '');

  useEffect(() => {
    if (deepLinkTarget?.commentId || deepLinkTarget?.focus === 'comments') {
      setShowComments(true);
    }
    if (typeof document === 'undefined') return undefined;
    const selector = deepLinkTarget?.commentId
      ? `[data-comment-id="${deepLinkTarget.commentId}"]`
      : deepLinkTarget?.encouragementId
      ? `[data-encouragement-id="${deepLinkTarget.encouragementId}"]`
      : '';
    if (!selector) return undefined;
    const timer = setTimeout(() => {
      try {
        const el = document.querySelector(selector);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {}
    }, 180);
    return () => clearTimeout(timer);
  }, [deepLinkTarget?.commentId, deepLinkTarget?.encouragementId, deepLinkTarget?.focus]);
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyAsAnonAuthor, setReplyAsAnonAuthor] = useState(true);
  const [editingCommentId, setEditingCommentId] = useState('');
  const [editingCommentText, setEditingCommentText] = useState('');

  // Isolated inline editor for failed optimistic comments / encouragements (never touches composer inputs!)
  const [failedEditState, setFailedEditState] = useState(null); // { mutationId, fieldKey, text }
  const [copiedId, setCopiedId] = useState('');
  const commentInputRef = useRef(null);

  const isPrayer = post.postType === 'prayer';
  const isAnswered = post.status === 'answered';
  const isOpenPrayer = isPrayer && (post.status === 'praying' || post.status === 'waiting');
  const isAdmin = currentUser?.role === 'admin';
  const canDelete = post.isMine || isAdmin;

  function triggerFloat(icon) {
    const id = Date.now() + Math.random();
    setFloatingIcons((prev) => [...prev, { id, icon }]);
    setTimeout(() => {
      setFloatingIcons((prev) => prev.filter((item) => item.id !== id));
    }, 1150);
  }

  function handleCopyText(id, text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(String(text || '')).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 1800);
  }

  function handlePrayOrThanks() {
    if (isOpenPrayer) {
      if (!post.hasPrayed) triggerFloat('🙏');
      onTogglePrayer(post.postId, !post.hasPrayed, post);
    } else {
      if (!post.hasJoinedThanks) triggerFloat('🙌');
      onToggleThanks(post.postId, !post.hasJoinedThanks, post);
    }
  }

  function handlePickReaction(icon) {
    const nextIcon = post.myReaction === icon ? '' : icon;
    if (nextIcon) triggerFloat(nextIcon);
    setShowReactionsBar(false);
    onSetReaction(post.postId, nextIcon, post);
  }

  function submitEncouragement(e) {
    e.preventDefault();
    const trimmed = encText.trim();
    if (!trimmed) return;
    const hideSender = Boolean(encHideSender);
    // Synchronous <100ms clear & close before background queue sync
    setEncText('');
    setShowEncEmoji(false);
    setShowEncourageBox(false);
    triggerFloat('💌');
    onSendEncouragement(post.postId, trimmed, hideSender, post);
  }

  function submitComment(e) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const parentId = replyTarget?.id || '';
    const useAnon = Boolean(post.anonymous && post.isMine ? replyAsAnonAuthor : false);

    // Clear input immediately and retain focus so user can type/send consecutive comments right away
    setCommentText('');
    setReplyTarget(null);
    setShowComments(true);
    onAddComment(post.postId, trimmed, parentId, useAnon, post);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        commentInputRef.current?.focus({ preventScroll: true });
      });
    }
  }

  function saveEditComment(e) {
    e.preventDefault();
    const trimmed = editingCommentText.trim();
    if (!trimmed) return;
    const cid = editingCommentId;
    setEditingCommentId('');
    setEditingCommentText('');
    onEditComment(post.postId, cid, trimmed, post);
  }

  function renderFailedControls({ mutationId, itemId, text, fieldKey, errorMsg }) {
    const isEditingThis = failedEditState?.mutationId === mutationId;
    return (
      <div className="mt-1.5 space-y-1.5 rounded-xl border border-red-200 bg-red-50/80 p-2 text-[11px] text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
        {errorMsg && <p className="font-medium leading-snug">⚠️ {errorMsg}</p>}
        {isEditingThis ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const nextVal = failedEditState.text.trim();
              if (!nextVal) return;
              onRetryMutation?.(mutationId, {
                payloadPatch: { [fieldKey]: nextVal },
                metaPatch: { [fieldKey]: nextVal },
              });
              setFailedEditState(null);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={failedEditState.text}
              onChange={(e) =>
                setFailedEditState((prev) => (prev ? { ...prev, text: e.target.value } : prev))
              }
              className="min-w-0 flex-1 rounded-lg border border-red-300 bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none"
            />
            <button
              type="submit"
              disabled={!failedEditState.text.trim()}
              className="btn-rose shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              Gửi lại
            </button>
            <button
              type="button"
              onClick={() => setFailedEditState(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-[11px] opacity-75 hover:opacity-100"
            >
              Hủy
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <button
              type="button"
              onClick={() => onRetryMutation?.(mutationId, null)}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-0.5 text-[10.5px] text-white hover:bg-red-700"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              Thử lại
            </button>
            {fieldKey && (
              <button
                type="button"
                onClick={() => setFailedEditState({ mutationId, fieldKey, text })}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Edit3 className="h-2.5 w-2.5" />
                Sửa
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCopyText(itemId, text)}
              className="inline-flex items-center gap-1 hover:underline"
            >
              <Copy className="h-2.5 w-2.5" />
              {copiedId === itemId ? 'Đã chép ✓' : 'Sao chép'}
            </button>
            <button
              type="button"
              onClick={() => onCancelMutation?.(mutationId)}
              className="inline-flex items-center gap-0.5 opacity-80 hover:underline"
            >
              <X className="h-2.5 w-2.5" />
              Hủy
            </button>
          </div>
        )}
      </div>
    );
  }

  const badge = STATUS_BADGES[post.status] || STATUS_BADGES.praying;
  const totalReactions = Object.values(post.reactionCounts || {}).reduce((a, b) => a + b, 0);
  const activeReactionEntries = Object.entries(post.reactionCounts || {}).filter(([, c]) => c > 0);

  // Organize 1-level replies cleanly under root comments
  const rootComments = (post.comments || []).filter((c) => !c.parentCommentId);
  const repliesByParent = {};
  for (const c of post.comments || []) {
    if (c.parentCommentId) {
      if (!repliesByParent[c.parentCommentId]) repliesByParent[c.parentCommentId] = [];
      repliesByParent[c.parentCommentId].push(c);
    }
  }

  return (
    <article
      id={`post-${post.postId}`}
      className="card-sanctuary relative overflow-hidden rounded-3xl p-4 transition sm:p-6"
    >
      {/* Floating feedback animation */}
      <div className="pointer-events-none absolute right-8 bottom-16 z-20 flex gap-2">
        {floatingIcons.map((f) => (
          <span key={f.id} className="animate-float-up text-2xl">
            {f.icon}
          </span>
        ))}
      </div>

      {/* Top Metadata Row */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-xs"
            style={{ backgroundColor: post.authorAvatarColor || 'var(--rose-primary)' }}
          >
            {post.anonymous ? '🕊️' : (post.authorDisplay?.[0] || '🌸').toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                {post.authorDisplay}
              </span>
              {post.isMine && (
                <span className="rounded-full bg-[var(--rose-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--rose-primary)]">
                  Của bạn
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {formatDateVN(post.createdAt)} • {formatRelativeTime(post.createdAt)}
              {post.answeredAt ? ` • Nhậm ${formatDateVN(post.answeredAt)}` : ''}
            </p>
          </div>
        </div>

        {/* Classification Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            style={{ backgroundColor: badge.bg, color: badge.color }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          >
            {isAnswered ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : post.status === 'waiting' ? (
              <Clock className="h-3 w-3" />
            ) : post.status === 'closed' ? (
              <XCircle className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            {badge.label}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              post.subjectScope === 'personal'
                ? 'bg-[var(--personal-bg)] text-[var(--personal-accent)]'
                : 'bg-[var(--group-bg)] text-[var(--group-accent)]'
            }`}
          >
            <Users className="h-3 w-3" />
            {post.subjectScope === 'personal' ? 'Cá nhân' : 'Nhóm nhỏ'}
          </span>

          {post.anonymous && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--personal-border)] bg-[var(--personal-bg)] px-2 py-1 text-[10px] font-semibold text-[var(--personal-accent)]">
              <Lock className="h-2.5 w-2.5" />
              Ẩn danh
            </span>
          )}

          {post.isUrgent && isOpenPrayer && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <Flame className="h-3 w-3" />
              Khẩn cấp
            </span>
          )}

          {post._syncBadge && (
            <SyncBadgeChip
              syncStatus={post._syncBadge.status}
              labelOverride={post._syncBadge.label}
            />
          )}
        </div>
      </div>

      {post._syncBadge?.status === 'failed' && post._syncBadge.mutationId && (
        <div className="mb-3 rounded-2xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          <p className="font-semibold">
            ⚠️ Bài đăng này chưa lưu được lên máy chủ: {post._syncBadge.error || 'Lỗi mạng'}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2 font-semibold">
            <button
              type="button"
              onClick={() => onRetryMutation?.(post._syncBadge.mutationId, null)}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] text-white hover:bg-red-700"
            >
              <RefreshCw className="h-3 w-3" />
              Thử lưu lại
            </button>
            <button
              type="button"
              onClick={() => handleCopyText(post.postId, `${post.title ? post.title + '\n' : ''}${post.content}`)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1 text-[11px]"
            >
              <Copy className="h-3 w-3" />
              {copiedId === post.postId ? 'Đã chép ✓' : 'Sao chép nội dung'}
            </button>
            <button
              type="button"
              onClick={() => onCancelMutation?.(post._syncBadge.mutationId)}
              className="rounded-lg px-2 py-1 text-[11px] opacity-80 hover:underline"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Title & Body */}
      {post.title && (
        <h3 className="font-serif-letter mb-1.5 text-base font-bold text-[var(--text-primary)] sm:text-lg">
          {post.title}
        </h3>
      )}

      <div
        className={`font-serif-letter whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--text-primary)] sm:text-[15px] ${
          compact ? 'line-clamp-4' : ''
        }`}
      >
        {searchSnippet || post.content}
      </div>

      {/* Tags */}
      {post.tags?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* Compact Timeline Preview & Two-way Linked Prayer/Thanksgiving */}
      {post.updates?.length > 0 && (
        <div className="mt-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/70 px-3 py-2 text-xs">
          <p className="font-semibold text-[var(--rose-primary)]">
            🕒 Cập nhật gần nhất ({formatDateVN(post.updates[post.updates.length - 1].createdAt)}):
          </p>
          <p className="mt-0.5 line-clamp-2 text-[var(--text-secondary)]">
            {post.updates[post.updates.length - 1].content}
          </p>
        </div>
      )}

      {(post.linkedPrayer || post.linkedThanksgivings?.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {post.linkedPrayer && (
            <button
              type="button"
              onClick={() => onOpenDetail(post.linkedPrayer.postId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mint-border)] bg-[var(--mint-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mint-accent)] hover:opacity-90"
            >
              <Link2 className="h-3.5 w-3.5" />
              Xem nan đề gốc: {post.linkedPrayer.title}
            </button>
          )}
          {post.linkedThanksgivings?.map((lt) => (
            <button
              key={lt.postId}
              type="button"
              onClick={() => onOpenDetail(lt.postId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--group-border)] bg-[var(--group-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--group-accent)] hover:opacity-90"
            >
              <Link2 className="h-3.5 w-3.5" />
              Lời cảm tạ liên kết: {lt.title}
            </button>
          ))}
        </div>
      )}

      {/* Interaction Summary Strip */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {isPrayer ? `🙏 ${post.prayerCount || 0} hiệp ý` : ''}
            {post.thanksCount > 0 ? `${isPrayer ? ' • ' : ''}🙌 ${post.thanksCount} cùng cảm tạ` : ''}
          </span>
          {activeReactionEntries.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[11px]">
              {activeReactionEntries.map(([ic, cnt]) => (
                <span key={ic}>
                  {ic} {cnt}
                </span>
              ))}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(post.postId)}
          className="text-xs font-semibold text-[var(--rose-primary)] hover:underline"
        >
          Xem hành trình & chi tiết →
        </button>
      </div>

      {/* Unified Action Buttons */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Primary Pray / Together Thanks CTA */}
          <button
            type="button"
            onClick={handlePrayOrThanks}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-semibold transition ${
              (isOpenPrayer ? post.hasPrayed : post.hasJoinedThanks)
                ? 'tab-active-rose'
                : 'border border-[var(--border-strong)] bg-[var(--bg-main)] text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                (isOpenPrayer ? post.hasPrayed : post.hasJoinedThanks) ? 'fill-current' : ''
              }`}
            />
            <span>
              {isOpenPrayer
                ? post.hasPrayed
                  ? 'Đang hiệp ý'
                  : '🙏 Hiệp ý cầu nguyện'
                : post.hasJoinedThanks
                ? 'Đã cùng cảm tạ'
                : '🙌 Cùng cảm tạ'}
            </span>
          </button>

          {/* Reaction Picker Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowReactionsBar((v) => !v)}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-2xl px-3 py-1.5 text-xs font-semibold transition ${
                post.myReaction ? 'tab-active-tint' : 'tab-inactive'
              }`}
            >
              <span>{post.myReaction || '❤️'}</span>
              <span>{post.myReaction ? 'Cảm xúc' : 'Thả tim'}</span>
              {totalReactions > 0 && <span className="opacity-80">({totalReactions})</span>}
            </button>

            {showReactionsBar && (
              <div className="card-sanctuary absolute bottom-11 left-0 z-30 flex items-center gap-1 rounded-full px-2.5 py-1.5 shadow-lg">
                {REACTION_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => handlePickReaction(icon)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-lg transition hover:scale-115 ${
                      post.myReaction === icon
                        ? 'bg-[var(--rose-tint)] ring-2 ring-[var(--rose-primary)]'
                        : 'hover:bg-[var(--bg-soft)]'
                    }`}
                    title={`Chọn ${icon}`}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Bình luận ({post.commentCount || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEncourageBox((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
          >
            <MailPlus className="h-3.5 w-3.5 text-[var(--rose-primary)]" />
            <span>Khích lệ riêng</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(post.postId, !post.isBookmarked, post)}
            aria-label={post.isBookmarked ? 'Bỏ lưu khỏi sổ cầu nguyện' : 'Lưu vào sổ cầu nguyện'}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-2xl px-2.5 py-1.5 text-xs font-semibold transition ${
              post.isBookmarked ? 'tab-active-tint' : 'tab-inactive'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${post.isBookmarked ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{post.isBookmarked ? 'Đã lưu' : 'Lưu bài'}</span>
          </button>
        </div>

        {/* Author Lifecycle & Management */}
        <div className="flex items-center gap-1.5">
          {post.isMine && isOpenPrayer && (
            <button
              type="button"
              onClick={() => onOpenAnsweredModal(post)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--mint-border)] bg-[var(--mint-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mint-accent)] hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Chúa đã nhậm lời
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeletePost(post.postId, post)}
              aria-label="Xóa bài viết"
              className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Private Encouragement Composer */}
      {showEncourageBox && (
        <div className="mt-3 rounded-2xl border border-[var(--rose-primary)]/40 bg-[var(--rose-tint)]/55 p-3.5">
          <p className="mb-2 text-xs text-[var(--text-secondary)]">
            💌 Lời khích lệ này được gửi riêng tới tác giả (không xuất hiện ở bình luận công khai hay tìm kiếm).
            {post.anonymous ? ' Danh tính tác giả vẫn được ẩn hoàn toàn.' : ''}
          </p>
          <form onSubmit={submitEncouragement} className="space-y-2">
            <div className="relative">
              <textarea
                rows={2}
                value={encText}
                onChange={(e) => setEncText(e.target.value)}
                placeholder="Viết vài lời khích lệ chân thành..."
                className="w-full min-w-0 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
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
                  className="rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!encText.trim()}
                  className="btn-rose inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gửi riêng
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Private Encouragements Visible ONLY to Author or Sender */}
      {post.privateEncouragements?.length > 0 && (
        <div className="mt-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
          <p className="mb-2 text-[11px] font-bold text-[var(--rose-primary)]">
            💌 Lời khích lệ riêng ({post.privateEncouragements.length}):
          </p>
          <div className="space-y-1.5">
            {post.privateEncouragements.map((pm) => (
              <div
                key={pm.id}
                data-encouragement-id={pm.id}
                className={`rounded-xl border bg-[var(--bg-card)] px-3 py-2 text-xs transition ${
                  highlightEncouragementId === pm.id || deepLinkTarget?.focus === 'encouragements'
                    ? 'ring-2 ring-[var(--rose-primary)] border-[var(--rose-primary)]'
                    : pm.syncStatus === 'failed'
                    ? 'border-red-300 dark:border-red-800'
                    : 'border-[var(--border-soft)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--text-primary)]">{pm.senderLabel}</span>
                    {pm.syncStatus && (
                      <SyncBadgeChip
                        syncStatus={pm.syncStatus}
                        labelOverride={
                          pm.syncStatus === 'queued' || pm.syncStatus === 'pending'
                            ? 'Đang đồng bộ...'
                            : pm.syncStatus === 'sent'
                            ? 'Đã gửi'
                            : undefined
                        }
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatRelativeTime(pm.createdAt)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-[var(--text-secondary)]">{pm.message}</p>
                {pm.syncStatus === 'failed' &&
                  pm.mutationId &&
                  renderFailedControls({
                    mutationId: pm.mutationId,
                    itemId: pm.id,
                    text: pm.message,
                    fieldKey: 'message',
                    errorMsg: pm.syncError || 'Không thể gửi lời khích lệ.',
                  })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Comments + 1-level Replies */}
      {showComments && (
        <div className="mt-3 space-y-2.5 border-t border-[var(--border-soft)] pt-3">
          {post.hasMoreComments && (
            <button
              type="button"
              onClick={() => onOpenDetail(post.postId)}
              className="text-xs font-semibold text-[var(--rose-primary)] hover:underline"
            >
              Xem tất cả {post.commentCount} bình luận...
            </button>
          )}

          {rootComments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Chưa có bình luận nào.</p>
          ) : (
            <div className="space-y-2">
              {rootComments.map((c) => (
                <div
                  key={c.id}
                  data-comment-id={c.id}
                  className={`space-y-1.5 ${
                    highlightCommentId === c.id
                      ? 'rounded-2xl ring-2 ring-[var(--rose-primary)] bg-[var(--rose-tint)]/25 p-1.5 transition'
                      : ''
                  }`}
                >
                  <div
                    className={`rounded-2xl border bg-[var(--bg-main)] px-3 py-2 text-xs ${
                      c.syncStatus === 'failed'
                        ? 'border-red-300 dark:border-red-800'
                        : 'border-[var(--border-soft)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[var(--text-primary)]">{c.authorLabel}</span>
                        {c.syncStatus && (
                          <SyncBadgeChip
                            syncStatus={c.syncStatus}
                            labelOverride={
                              c.syncStatus === 'queued' || c.syncStatus === 'pending'
                                ? 'Đang gửi...'
                                : undefined
                            }
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                        <span>{formatRelativeTime(c.createdAt)}</span>
                        {c.syncStatus !== 'failed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(c);
                              commentInputRef.current?.focus({ preventScroll: true });
                            }}
                            className="font-semibold text-[var(--rose-primary)] hover:underline"
                          >
                            Trả lời
                          </button>
                        )}
                        {c.isMine && c.syncStatus !== 'failed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.id);
                              setEditingCommentText(c.content);
                            }}
                            className="hover:underline"
                          >
                            Sửa
                          </button>
                        )}
                        {(c.isMine || isAdmin) && c.syncStatus !== 'failed' && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(post.postId, c.id, post, c.mutationId)}
                            className="text-red-500 hover:underline"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>

                    {editingCommentId === c.id ? (
                      <form onSubmit={saveEditComment} className="mt-1.5 flex gap-1.5">
                        <input
                          type="text"
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          className="min-w-0 flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-xs"
                        />
                        <button type="submit" className="btn-rose rounded-xl px-2.5 py-1 text-xs">
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCommentId('')}
                          className="px-2 text-xs text-[var(--text-muted)]"
                        >
                          Hủy
                        </button>
                      </form>
                    ) : (
                      <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-[var(--text-secondary)]">{c.content}</p>
                    )}

                    {c.syncStatus === 'failed' &&
                      c.mutationId &&
                      renderFailedControls({
                        mutationId: c.mutationId,
                        itemId: c.id,
                        text: c.content,
                        fieldKey: 'content',
                        errorMsg: c.syncError || 'Không thể gửi bình luận.',
                      })}

                    {c.editError &&
                      c.editMutationId &&
                      renderFailedControls({
                        mutationId: c.editMutationId,
                        itemId: `${c.id}_edit`,
                        text: c.failedEditText || c.content,
                        fieldKey: 'content',
                        errorMsg: c.editError,
                      })}

                    {c.deleteError &&
                      c.deleteMutationId &&
                      renderFailedControls({
                        mutationId: c.deleteMutationId,
                        itemId: `${c.id}_del`,
                        text: '',
                        fieldKey: '',
                        errorMsg: c.deleteError,
                      })}
                  </div>

                  {/* 1-level Replies */}
                  {(repliesByParent[c.id] || []).map((rep) => (
                    <div
                      key={rep.id}
                      data-comment-id={rep.id}
                      className={`ml-5 rounded-2xl border bg-[var(--bg-soft)]/60 px-3 py-2 text-xs ${
                        rep.syncStatus === 'failed'
                          ? 'border-red-300 dark:border-red-800'
                          : 'border-[var(--border-soft)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[var(--text-primary)]">{rep.authorLabel}</span>
                          {rep.syncStatus && (
                            <SyncBadgeChip
                              syncStatus={rep.syncStatus}
                              labelOverride={
                                rep.syncStatus === 'queued' || rep.syncStatus === 'pending'
                                  ? 'Đang gửi...'
                                  : undefined
                              }
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                          <span>{formatRelativeTime(rep.createdAt)}</span>
                          {(rep.isMine || isAdmin) && rep.syncStatus !== 'failed' && (
                            <button
                              type="button"
                              onClick={() => onDeleteComment(post.postId, rep.id, post, rep.mutationId)}
                              className="text-red-500 hover:underline"
                            >
                              Xóa
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-[var(--text-secondary)]">{rep.content}</p>
                      {rep.syncStatus === 'failed' &&
                        rep.mutationId &&
                        renderFailedControls({
                          mutationId: rep.mutationId,
                          itemId: rep.id,
                          text: rep.content,
                          fieldKey: 'content',
                          errorMsg: rep.syncError || 'Không thể gửi phản hồi.',
                        })}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Add Comment / Reply Form (ALWAYS NON-BLOCKING) */}
          <form onSubmit={submitComment} className="space-y-1.5">
            {replyTarget && (
              <div className="flex items-center justify-between rounded-xl bg-[var(--bg-soft)] px-3 py-1 text-[11px]">
                <span>
                  Đang trả lời <strong>{replyTarget.authorLabel}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="text-[var(--rose-primary)] hover:underline"
                >
                  Hủy trả lời
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={commentInputRef}
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={replyTarget ? 'Viết phản hồi...' : 'Viết bình luận khích lệ...'}
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="btn-rose min-h-[36px] shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                Gửi
              </button>
            </div>
            {post.anonymous && post.isMine && (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={replyAsAnonAuthor}
                  onChange={(e) => setReplyAsAnonAuthor(e.target.checked)}
                  className="accent-[var(--personal-accent)]"
                />
                <span>Hiển thị tôi là "Tác giả ẩn danh 🕊️" (không lộ danh tính)</span>
              </label>
            )}
          </form>
        </div>
      )}
    </article>
  );
}

export default React.memo(PostCard);
