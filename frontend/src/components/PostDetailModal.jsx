import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { callApi } from '../services/api.js';
import { formatDateVN, getTodayDateKey } from '../utils/text.js';
import PostCard from './PostCard.jsx';

export default function PostDetailModal({
  postId,
  currentUser,
  onClose,
  postActions,
  onOpenOtherPost,
  initialOpenAnswered = false,
}) {
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [hasMoreComments, setHasMoreComments] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Author progress update
  const [updateText, setUpdateText] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Author status / answered modal form
  const [showAnsweredForm, setShowAnsweredForm] = useState(initialOpenAnswered);
  const [answeredDate, setAnsweredDate] = useState(getTodayDateKey());
  const [answeredNote, setAnsweredNote] = useState('');
  const [wantPublishThanks, setWantPublishThanks] = useState(false);
  const [thanksTitle, setThanksTitle] = useState('');
  const [thanksContent, setThanksContent] = useState('');
  const [thanksScope, setThanksScope] = useState('group');
  const [thanksAnon, setThanksAnon] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  async function loadDetail() {
    if (!postId) return;
    setLoading(true);
    setError('');
    try {
      const res = await callApi('getPostDetail', { postId });
      setPost(res.post);
      setComments(res.post.comments || []);
      setHasMoreComments((res.post.commentCount || 0) > (res.post.comments || []).length);
      if (res.post) {
        setThanksScope(res.post.subjectScope || 'group');
        setThanksAnon(Boolean(res.post.anonymous));
      }
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết bài viết.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setShowAnsweredForm(initialOpenAnswered);
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, initialOpenAnswered]);

  if (!postId) return null;

  async function loadMoreComments() {
    try {
      const res = await callApi('getComments', {
        postId,
        offset: comments.length,
        limit: 20,
      });
      setComments((prev) => [...prev, ...(res.comments || [])]);
      setHasMoreComments(Boolean(res.hasMore));
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitProgressUpdate(e) {
    e.preventDefault();
    if (!updateText.trim()) return;
    setSavingUpdate(true);
    try {
      const updated = await postActions.onAddPrayerUpdate(postId, updateText.trim());
      if (updated) setPost(updated);
      setUpdateText('');
    } finally {
      setSavingUpdate(false);
    }
  }

  async function handleStatusTransition(status, opts = {}) {
    setSavingStatus(true);
    setError('');
    try {
      const updated = await postActions.onChangePrayerStatus(postId, status, opts);
      if (updated) setPost(updated);
      setShowAnsweredForm(false);
    } catch (err) {
      setError(err.message || 'Không thể cập nhật trạng thái.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function submitAnsweredForm(e) {
    e.preventDefault();
    await handleStatusTransition('answered', {
      answeredAt: answeredDate,
      note: answeredNote.trim(),
      publishThanksgiving:
        wantPublishThanks && thanksContent.trim()
          ? {
              title: thanksTitle.trim(),
              content: thanksContent.trim(),
              subjectScope: thanksScope,
              anonymous: thanksAnon,
            }
          : null,
    });
  }

  const isPrayer = post?.postType === 'prayer';
  const isAuthor = Boolean(post?.isMine);
  const fullPost = post ? { ...post, comments, hasMoreComments: false } : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết bài đăng & hành trình"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 backdrop-blur-xs sm:p-4"
    >
      <div className="card-sanctuary flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-5 py-3.5">
          <h3 className="font-serif-letter text-base font-bold text-[var(--text-primary)]">
            Chi tiết & Hành trình cầu nguyện
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="min-h-[38px] min-w-[38px] rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--rose-primary)]" />
              Đang tải chi tiết & hành trình...
            </div>
          ) : error && !post ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              {error}
            </div>
          ) : (
            <>
              {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              {fullPost && (
                <PostCard
                  post={fullPost}
                  currentUser={currentUser}
                  onTogglePrayer={async (pid, desired) => {
                    const updated = await postActions.onTogglePrayer(pid, desired);
                    if (updated) setPost(updated);
                  }}
                  onToggleThanks={async (pid, desired) => {
                    const updated = await postActions.onToggleThanks(pid, desired);
                    if (updated) setPost(updated);
                  }}
                  onSetReaction={async (pid, icon) => {
                    const updated = await postActions.onSetReaction(pid, icon);
                    if (updated) setPost(updated);
                  }}
                  onAddComment={async (pid, content, parentId, asAnon) => {
                    const updated = await postActions.onAddComment(pid, content, parentId, asAnon);
                    if (updated) {
                      setPost(updated);
                      setComments(updated.comments || []);
                    }
                  }}
                  onEditComment={async (pid, cid, content) => {
                    const updated = await postActions.onEditComment(pid, cid, content);
                    if (updated) {
                      setPost(updated);
                      setComments(updated.comments || []);
                    }
                  }}
                  onDeleteComment={async (pid, cid) => {
                    const updated = await postActions.onDeleteComment(pid, cid);
                    if (updated) {
                      setPost(updated);
                      setComments(updated.comments || []);
                    }
                  }}
                  onSendEncouragement={async (pid, msg, hide) => {
                    const updated = await postActions.onSendEncouragement(pid, msg, hide);
                    if (updated) setPost(updated);
                  }}
                  onToggleBookmark={async (pid, desired) => {
                    await postActions.onToggleBookmark(pid, desired);
                    setPost((prev) => (prev ? { ...prev, isBookmarked: desired } : prev));
                  }}
                  onDeletePost={async (pid, pObj) => {
                    await postActions.onDeletePost(pid, pObj || post);
                    onClose();
                  }}
                  onOpenDetail={(otherId) => onOpenOtherPost(otherId)}
                  onOpenAnsweredModal={() => setShowAnsweredForm(true)}
                />
              )}

              {hasMoreComments && (
                <button
                  type="button"
                  onClick={loadMoreComments}
                  className="w-full rounded-2xl border border-[var(--border-soft)] py-2 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                >
                  Tải thêm bình luận cũ hơn
                </button>
              )}

              {/* Author Lifecycle Controls (Prayer Only) */}
              {isPrayer && isAuthor && (
                <section className="rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-soft)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[var(--text-primary)]">
                      Cập nhật trạng thái nan đề (Chỉ tác giả)
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {post.status !== 'praying' && (
                        <button
                          type="button"
                          disabled={savingStatus}
                          onClick={() => handleStatusTransition('praying')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rose-primary)]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          {post.status === 'answered' || post.status === 'closed'
                            ? 'Mở lại nan đề'
                            : 'Đang cầu nguyện'}
                        </button>
                      )}
                      {post.status === 'praying' && (
                        <button
                          type="button"
                          disabled={savingStatus}
                          onClick={() => handleStatusTransition('waiting')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--admin-accent)]"
                        >
                          <Clock className="h-3 w-3" />
                          Tiếp tục chờ đợi
                        </button>
                      )}
                      {post.status !== 'answered' && (
                        <button
                          type="button"
                          disabled={savingStatus}
                          onClick={() => setShowAnsweredForm((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--mint-border)] bg-[var(--mint-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mint-accent)]"
                        >
                          <Sparkles className="h-3 w-3" />
                          Chúa đã nhậm lời
                        </button>
                      )}
                      {post.status !== 'closed' && post.status !== 'answered' && (
                        <button
                          type="button"
                          disabled={savingStatus}
                          onClick={() => handleStatusTransition('closed')}
                          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                        >
                          Khép lại
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Answered Confirmation + Optional Linked Thanksgiving Form */}
                  {showAnsweredForm && post.status !== 'answered' && (
                    <form
                      onSubmit={submitAnsweredForm}
                      className="rounded-2xl border border-[var(--mint-border)] bg-[var(--bg-card)] p-4 space-y-3"
                    >
                      <h5 className="flex items-center gap-1.5 text-xs font-bold text-[var(--mint-accent)]">
                        <CheckCircle2 className="h-4 w-4" />
                        Xác nhận Chúa đã nhậm lời cầu nguyện
                      </h5>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold">Ngày được nhậm lời</label>
                          <input
                            type="date"
                            max={getTodayDateKey()}
                            value={answeredDate}
                            onChange={(e) => setAnsweredDate(e.target.value)}
                            className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold">Ghi chú mốc nhậm lời</label>
                          <input
                            type="text"
                            value={answeredNote}
                            onChange={(e) => setAnsweredNote(e.target.value)}
                            placeholder="Chúa đã mở đường..."
                            className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={wantPublishThanks}
                          onChange={(e) => setWantPublishThanks(e.target.checked)}
                          className="accent-[var(--rose-primary)]"
                        />
                        <span>Xuất bản thêm Lời cảm tạ liên kết để cả nhóm cùng tạ ơn (tùy chọn)</span>
                      </label>

                      {wantPublishThanks && (
                        <div className="space-y-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
                          <input
                            type="text"
                            value={thanksTitle}
                            onChange={(e) => setThanksTitle(e.target.value)}
                            placeholder="Tiêu đề lời cảm tạ (tùy chọn)..."
                            className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                          />
                          <textarea
                            rows={3}
                            value={thanksContent}
                            onChange={(e) => setThanksContent(e.target.value)}
                            placeholder="Chia sẻ điều bạn muốn cảm tạ Chúa (nội dung nan đề gốc vẫn giữ nguyên tách biệt)..."
                            required={wantPublishThanks}
                            className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-2.5 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            <select
                              value={thanksScope}
                              onChange={(e) => setThanksScope(e.target.value)}
                              className="rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-2 py-1"
                            >
                              <option value="personal">Phạm vi: Cá nhân</option>
                              <option value="group">Phạm vi: Nhóm nhỏ</option>
                            </select>
                            <label className="flex cursor-pointer items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={thanksAnon}
                                onChange={(e) => setThanksAnon(e.target.checked)}
                                className="accent-[var(--personal-accent)]"
                              />
                              <span>Ẩn danh bài cảm tạ</span>
                            </label>
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAnsweredForm(false)}
                          className="rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={savingStatus}
                          className="btn-rose rounded-xl px-4 py-1.5 text-xs font-semibold"
                        >
                          {savingStatus ? 'Đang lưu...' : 'Xác nhận đã nhậm lời ✨'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Add Progress Update */}
                  <form onSubmit={submitProgressUpdate} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={updateText}
                      onChange={(e) => setUpdateText(e.target.value)}
                      placeholder="Thêm nhật ký tiến triển mới cho nan đề này..."
                      className="min-w-0 flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                    <button
                      type="submit"
                      disabled={savingUpdate || !updateText.trim()}
                      className="btn-rose inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Cập nhật
                    </button>
                  </form>
                </section>
              )}

              {/* Vertical Prayer Timeline */}
              {isPrayer && (
                <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-4">
                  <h4 className="mb-3 text-xs font-bold text-[var(--text-primary)]">
                    📜 Hành trình nan đề theo thời gian
                  </h4>
                  <div className="relative space-y-4 border-l-2 border-[var(--border-strong)] pl-4">
                    <div className="relative">
                      <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-[var(--rose-primary)]" />
                      <p className="text-[11px] font-bold text-[var(--rose-primary)]">
                        {formatDateVN(post.createdAt)} • Gửi nan đề ban đầu
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {post.title || post.content.slice(0, 120)}
                      </p>
                    </div>

                    {(post.updates || []).map((upd) => {
                      const isAns = upd.eventType === 'answered';
                      return (
                        <div key={upd.updateId} className="relative">
                          <span
                            className={`absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full ${
                              isAns ? 'bg-[var(--mint-accent)]' : 'bg-[var(--rose-primary)]'
                            }`}
                          />
                          <p
                            className={`text-[11px] font-bold ${
                              isAns ? 'text-[var(--mint-accent)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatDateVN(upd.milestoneAt || upd.createdAt)} •{' '}
                            {isAns
                              ? 'Được nhậm lời ✨'
                              : upd.eventType === 'reopened'
                              ? 'Mở lại nan đề'
                              : upd.eventType === 'closed'
                              ? 'Khép lại'
                              : 'Cập nhật tiến triển'}
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                            {upd.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
