import React, { useEffect, useState } from 'react';
import {
  Edit3,
  EyeOff,
  Flame,
  History,
  Info,
  Lock,
  Save,
  Send,
  Smile,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  clearComposerDraftLocal,
  loadComposerDraftLocal,
  saveComposerDraftLocal,
} from '../services/api.js';
import { formatDateVN, formatRelativeTime } from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const TAG_SUGGESTIONS = ['Gia đình', 'Sức khỏe', 'Công việc / Học tập', 'Đức tin', 'Tài chính', 'Tạ ơn'];
const QUICK_ICONS = ['🙏', '🕊️', '💖', '🌿', '✨', '💪', '🫂', '🙌'];

export default function ComposeView({
  currentUser,
  myDrafts,
  myPosts,
  onSavePost,
  onDeletePost,
  onRetryMutation,
  onCancelMutation,
  onOpenPostDetail,
  onAfterPublish,
}) {
  const [subTab, setSubTab] = useState('compose'); // 'compose' | 'drafts' | 'mine'
  const [editingPostId, setEditingPostId] = useState('');
  const [postType, setPostType] = useState('prayer'); // 'prayer' | 'thanksgiving'
  const [subjectScope, setSubjectScope] = useState('personal'); // 'personal' | 'group'
  const [anonymous, setAnonymous] = useState(true);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState([]);
  const [isUrgent, setIsUrgent] = useState(false);

  const [showEmoji, setShowEmoji] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Restore unsaved local draft for current user on mount (Mục 06 & 21)
  useEffect(() => {
    const saved = loadComposerDraftLocal(currentUser?.userId);
    if (saved && !editingPostId && (saved.title || saved.content)) {
      setPostType(saved.postType || 'prayer');
      setSubjectScope(saved.subjectScope || 'personal');
      setAnonymous(saved.anonymous !== undefined ? saved.anonymous : true);
      setTitle(saved.title || '');
      setContent(saved.content || '');
      setTags(Array.isArray(saved.tags) ? saved.tags : []);
      setIsUrgent(Boolean(saved.isUrgent));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.userId]);

  // Persist local draft while typing (unless editing an existing server item)
  useEffect(() => {
    if (!currentUser?.userId || editingPostId) return;
    if (!title && !content && tags.length === 0) {
      clearComposerDraftLocal(currentUser.userId);
      return;
    }
    saveComposerDraftLocal(currentUser.userId, {
      postType,
      subjectScope,
      anonymous,
      title,
      content,
      tags,
      isUrgent,
    });
  }, [currentUser?.userId, editingPostId, postType, subjectScope, anonymous, title, content, tags, isUrgent]);

  function toggleTag(tag) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev
    );
  }

  function resetForm() {
    setEditingPostId('');
    setPostType('prayer');
    setSubjectScope('personal');
    setAnonymous(true);
    setTitle('');
    setContent('');
    setTags([]);
    setIsUrgent(false);
    clearComposerDraftLocal(currentUser?.userId);
  }

  function loadIntoEditor(item) {
    setEditingPostId(item.postId);
    setPostType(item.postType || 'prayer');
    setSubjectScope(item.subjectScope || 'personal');
    setAnonymous(Boolean(item.anonymous));
    setTitle(item.title || '');
    setContent(item.content || '');
    setTags(item.tags || []);
    setIsUrgent(Boolean(item.isUrgent));
    setSubTab('compose');
    setFeedback('');
  }

  function submitPost(isDraft) {
    if (!content.trim()) {
      setFeedback('Vui lòng viết nội dung trước khi lưu hoặc gửi.');
      return;
    }
    setFeedback('');
    const payload = {
      postId: editingPostId || undefined,
      postType,
      subjectScope,
      anonymous,
      isDraft,
      title: title.trim(),
      content: content.trim(),
      tags,
      isUrgent: postType === 'prayer' ? isUrgent : false,
    };
    // Instant non-blocking reset & transition while queue persists to GAS in background
    const optimisticPost = onSavePost(payload);
    resetForm();
    if (isDraft) {
      setFeedback('Đang lưu bản nháp riêng tư — chỉ mình bạn thấy.');
      setSubTab('drafts');
    } else {
      onAfterPublish(optimisticPost);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            ✍️ Chia Sẻ Cùng Nhau
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Gửi nan đề cầu nguyện hoặc lời cảm tạ Chúa cùng Core Team.
          </p>
        </div>

        <div className="flex rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-1">
          {[
            { id: 'compose', label: 'Soạn mới', icon: Edit3 },
            { id: 'drafts', label: `Nháp (${myDrafts.length})`, icon: Lock },
            { id: 'mine', label: `Đã gửi (${myPosts.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === t.id
                    ? 'bg-[var(--rose-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--rose-tint)] px-4 py-2.5 text-xs font-medium text-[var(--rose-primary)]">
          {feedback}
        </div>
      )}

      {subTab === 'compose' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPost(false);
          }}
          className="card-sanctuary rounded-3xl p-4 space-y-4 sm:p-6"
        >
          {editingPostId && (
            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-soft)] px-3.5 py-2 text-xs">
              <span>Đang chỉnh sửa bản nháp / bài đã lưu</span>
              <button
                type="button"
                onClick={resetForm}
                className="font-semibold text-[var(--rose-primary)] hover:underline"
              >
                Soạn bài mới tinh
              </button>
            </div>
          )}

          {/* Post Type: Gửi nan đề vs Gửi lời cảm tạ */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPostType('prayer')}
              className={`rounded-2xl border-2 p-3 text-left transition ${
                postType === 'prayer'
                  ? 'border-[var(--rose-primary)] bg-[var(--rose-tint)]'
                  : 'border-[var(--border-soft)] bg-[var(--bg-main)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              <p className="text-xs font-bold text-[var(--rose-primary)] sm:text-sm">🙏 Gửi nan đề</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Điều cần cả nhóm hiệp ý cầu nguyện</p>
            </button>

            <button
              type="button"
              onClick={() => setPostType('thanksgiving')}
              className={`rounded-2xl border-2 p-3 text-left transition ${
                postType === 'thanksgiving'
                  ? 'border-[var(--group-accent)] bg-[var(--group-bg)]'
                  : 'border-[var(--border-soft)] bg-[var(--bg-main)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              <p className="text-xs font-bold text-[var(--group-accent)] sm:text-sm">✨ Gửi lời cảm tạ</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Điều biết ơn Chúa & làm chứng</p>
            </button>
          </div>

          {/* Independent Scope & Anonymous Controls */}
          <div className="grid gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3.5 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Nội dung hướng về:
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSubjectScope('personal')}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    subjectScope === 'personal'
                      ? 'bg-[var(--personal-accent)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  Cá nhân
                </button>
                <button
                  type="button"
                  onClick={() => setSubjectScope('group')}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    subjectScope === 'group'
                      ? 'bg-[var(--group-accent)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  Nhóm nhỏ
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Hiển thị danh tính (độc lập):
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAnonymous(true)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    anonymous
                      ? 'bg-[var(--personal-accent)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Ẩn danh
                </button>
                <button
                  type="button"
                  onClick={() => setAnonymous(false)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    !anonymous
                      ? 'bg-[var(--rose-primary)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Hiện tên tôi
                </button>
              </div>
            </div>
          </div>

          {/* Explicit Core Team Visibility Notice (Mục 3 xác nhận) */}
          <div className="flex items-start gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rose-primary)]" />
            <p>
              Bài đăng sau khi xuất bản sẽ được chia sẻ trong <strong>Core Team</strong> để mọi thành viên đã đăng nhập cùng đọc và cầu nguyện/cảm tạ.{' '}
              {anonymous
                ? 'Danh tính của bạn được ẩn hoàn toàn trên giao diện, tìm kiếm và xuất báo cáo (kể cả với Admin).'
                : 'Biệt danh của bạn sẽ hiển thị cùng bài đăng.'}
            </p>
          </div>

          {/* Title & Body */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Tiêu đề ngắn (tùy chọn)
            </label>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                postType === 'prayer'
                  ? 'Ví dụ: Xin cầu nguyện cho sức khỏe gia đình...'
                  : 'Ví dụ: Tạ ơn Chúa đã gìn giữ suốt tuần qua...'
              }
              className="font-serif-letter w-full min-w-0 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-4 py-2.5 text-sm font-medium outline-none focus:border-[var(--rose-primary)]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Nội dung</label>
              <div className="relative flex flex-wrap items-center gap-1">
                {QUICK_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setContent((prev) => prev + ic)}
                    className="rounded-lg px-1.5 py-0.5 text-sm hover:bg-[var(--rose-tint)]"
                  >
                    {ic}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowEmoji((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--rose-primary)]"
                >
                  <Smile className="h-3.5 w-3.5" />
                  Emoji
                </button>
                {showEmoji && (
                  <EmojiPickerPopover
                    align="right"
                    onSelect={(em) => setContent((prev) => prev + em)}
                    onClose={() => setShowEmoji(false)}
                  />
                )}
              </div>
            </div>

            <textarea
              rows={6}
              maxLength={5000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Hãy chia sẻ điều bạn đang muốn cả nhóm hiệp ý..."
              className="font-serif-letter w-full min-w-0 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-4 text-[15px] leading-relaxed outline-none focus:border-[var(--rose-primary)]"
            />
          </div>

          {/* Tags & Urgent */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Chủ đề (≤5):</span>
              {TAG_SUGGESTIONS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    tags.includes(tag)
                      ? 'bg-[var(--rose-primary)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>

            {postType === 'prayer' && (
              <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:text-rose-300">
                <input
                  type="checkbox"
                  checked={isUrgent}
                  onChange={(e) => setIsUrgent(e.target.checked)}
                  className="accent-rose-600"
                />
                <Flame className="h-3.5 w-3.5" />
                Khẩn cấp
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={!content.trim()}
              onClick={() => submitPost(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-soft)]"
            >
              <Save className="h-4 w-4 text-[var(--text-secondary)]" />
              Lưu bản nháp
            </button>

            <button
              type="submit"
              disabled={!content.trim()}
              className="btn-rose inline-flex min-h-[42px] items-center gap-2 rounded-2xl px-5 py-2 text-xs font-semibold shadow-sm"
            >
              <Send className="h-4 w-4" />
              {postType === 'prayer' ? 'Gửi nan đề' : 'Gửi lời cảm tạ'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'drafts' && (
        <div className="space-y-3">
          {myDrafts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-muted)]">
              Bạn chưa có bản nháp nào.
            </div>
          ) : (
            myDrafts.map((d) => (
              <div key={d.postId} className="card-sanctuary rounded-2xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="rounded-full bg-[var(--personal-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--personal-accent)]">
                      {d.postType === 'thanksgiving' ? 'Nháp cảm tạ' : 'Nháp nan đề'} • Chỉ mình bạn thấy
                    </span>
                    <p className="font-serif-letter mt-1 text-sm font-bold">
                      {d.title || 'Bản nháp chưa đặt tiêu đề'}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{d.content}</p>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      Cập nhật: {formatRelativeTime(d.updatedAt)}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadIntoEditor(d)}
                      className="btn-rose rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      Viết tiếp
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePost(d.postId, d)}
                      className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'mine' && (
        <div className="space-y-3">
          {myPosts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-muted)]">
              Bạn chưa xuất bản bài chia sẻ nào.
            </div>
          ) : (
            myPosts.map((p) => (
              <div key={p.postId} className="card-sanctuary rounded-2xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-[var(--rose-tint)] px-2 py-0.5 text-[var(--rose-primary)]">
                        {p.postType === 'thanksgiving' ? 'Cảm tạ' : 'Nan đề'}
                      </span>
                      <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {p.subjectScope === 'personal' ? 'Cá nhân' : 'Nhóm nhỏ'} •{' '}
                        {p.anonymous ? 'Ẩn danh' : 'Hiện tên'}
                      </span>
                      <span className="text-[var(--text-muted)]">{formatDateVN(p.createdAt)}</span>
                      {p._syncBadge && (
                        <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[var(--text-secondary)]">
                          {p._syncBadge.label}
                        </span>
                      )}
                    </div>
                    {p.title && <p className="font-serif-letter mt-1 text-sm font-bold">{p.title}</p>}
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{p.content}</p>
                    <p className="mt-1.5 text-[11px] font-semibold text-[var(--rose-primary)]">
                      {p.postType === 'prayer' ? `🙏 ${p.prayerCount} hiệp ý` : `🙌 ${p.thanksCount} cùng cảm tạ`} •{' '}
                      💬 {p.commentCount} • 💌 {p.privateEncouragements?.length || 0} khích lệ riêng
                    </p>
                    {p._syncBadge?.status === 'failed' && p._syncBadge.mutationId && (
                      <div className="mt-1.5 flex gap-2 text-[11px] font-semibold text-red-600">
                        <button
                          type="button"
                          onClick={() => onRetryMutation?.(p._syncBadge.mutationId, null)}
                          className="hover:underline"
                        >
                          Thử gửi lại
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelMutation?.(p._syncBadge.mutationId)}
                          className="opacity-75 hover:underline"
                        >
                          Hủy
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenPostDetail(p.postId)}
                      className="rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                    >
                      Chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePost(p.postId, p)}
                      className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
